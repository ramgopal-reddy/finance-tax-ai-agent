import { getAgentByName, routeAgentRequest } from "agents";
import type { AgentRpc, Env, TurnInput } from "./types";
import { seedKnowledgeBase, kbStatus } from "./rag/seeder";
import { runEval } from "./eval/runner";
import { SafeCache } from "./utils/cache";
import { MODEL_SMALL_FAST, chatWithModel, parseJsonLoose } from "./utils/llm";
import {
  ensureAuthSchema,
  ensureRedesignedSchema,
  ensureMasterTestUser,
  MASTER_TEST_USER_ID,
  DEFAULT_TEST_EMAIL,
  hashPassword,
  verifyPassword,
  createJwt,
  verifyJwt,
  getUserDailyUsage,
  recordUserDailyUsage,
  type AuthTokenPayload,
  type UserRecord,
} from "./utils/auth";

export { FineTaxAgent } from "./agent/FineTaxAgent";

const DAILY_NEURON_SOFT_CAP = 9000; // free tier = 10,000 Neurons/day; stop early instead of failing mid-turn
const SESSION_RE = /^[A-Za-z0-9_-]{3,64}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const JWT_DEFAULT_SECRET = "finetax-zero-credit-card-free-tier-hmac-jwt-secret-2026";

const DEFAULT_ALLOWED_ORIGINS = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "https://finetax.pages.dev",
];

const agentStub = async (env: Env, name: string) => (await getAgentByName(env.FineTaxAgent, name)) as unknown as AgentRpc;

function isOriginAllowed(origin: string | null, env: Env): boolean {
  if (!origin) return true; // Direct non-browser requests (curl, server-to-server)
  const configured = (env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((o) => o.trim().toLowerCase())
    .filter(Boolean);
  const allowList = [...DEFAULT_ALLOWED_ORIGINS, ...configured];
  const norm = origin.trim().toLowerCase();
  if (allowList.includes(norm)) return true;
  // Allow any localhost/127.0.0.1 port for developer flexibility
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(norm)) return true;
  return false;
}

function getCorsHeaders(origin: string | null, env: Env): Record<string, string> {
  const allowed = isOriginAllowed(origin, env);
  if (!origin || !allowed) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Secret, x-secret",
    "Access-Control-Max-Age": "86400",
  };
}

const json = (data: unknown, status = 200, extraHeaders: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...extraHeaders,
    },
  });

async function body<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}

async function neuronsToday(env: Env): Promise<number> {
  const r = await env.DB.prepare(`SELECT COALESCE(SUM(neurons_est),0) AS n FROM audit_logs WHERE date(ts/1000,'unixepoch') = date('now')`).first<{ n: number }>();
  return r?.n ?? 0;
}

async function metrics(env: Env) {
  const fy = env.DEFAULT_FY || "2025-26";
  const live = `session_id NOT LIKE 'eval-%'`;
  const [totals, today, fb, lastEval, kb, kvWrites] = await Promise.all([
    env.DB.prepare(
      `SELECT COUNT(*) AS turns, ROUND(AVG(latency_ms)) AS avg_latency_ms, ROUND(AVG(faithfulness),3) AS avg_faithfulness,
              SUM(blocked) AS blocked, SUM(pii_count) AS pii_masked, SUM(CASE WHEN revision_count>0 THEN 1 ELSE 0 END) AS revised,
              SUM(cache_hit) AS cache_hits, ROUND(SUM(tokens_est)) AS tokens
         FROM audit_logs WHERE ${live}`,
    ).first<Record<string, number>>(),
    neuronsToday(env),
    env.DB.prepare(`SELECT SUM(CASE WHEN rating=1 THEN 1 ELSE 0 END) AS up, SUM(CASE WHEN rating=-1 THEN 1 ELSE 0 END) AS down FROM feedback`).first<{ up: number | null; down: number | null }>(),
    env.DB.prepare(`SELECT id, ts, pass_rate, avg_latency_ms, total_neurons FROM eval_runs ORDER BY ts DESC LIMIT 1`).first(),
    kbStatus(env, fy),
    new SafeCache(env).todaysWrites(),
  ]);
  const up = fb?.up ?? 0;
  const down = fb?.down ?? 0;
  const intents = await env.DB.prepare(`SELECT intent, COUNT(*) AS n FROM audit_logs WHERE ${live} AND intent IS NOT NULL GROUP BY intent`).all<{ intent: string; n: number }>();
  return {
    turns: totals?.turns ?? 0,
    avg_latency_ms: totals?.avg_latency_ms ?? 0,
    avg_faithfulness: totals?.avg_faithfulness ?? null,
    guardrail_blocks: totals?.blocked ?? 0,
    pii_items_masked: totals?.pii_masked ?? 0,
    self_critique_revisions: totals?.revised ?? 0,
    kv_cache_hits: totals?.cache_hits ?? 0,
    tokens_est_total: totals?.tokens ?? 0,
    intents: Object.fromEntries((intents.results ?? []).map((r) => [r.intent, r.n])),
    neurons_today: Math.round(today * 100) / 100,
    neuron_budget_pct: Math.round((today / 10000) * 1000) / 10,
    kv_writes_today: kvWrites,
    feedback: { thumbs_up: up, thumbs_down: down, approval_pct: up + down ? Math.round((up / (up + down)) * 1000) / 10 : null },
    knowledge_base: kb,
    last_eval: lastEval ?? null,
  };
}

async function getAuthenticatedUser(request: Request, env: Env): Promise<{ user: UserRecord; token: AuthTokenPayload } | null> {
  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  const secret = env.JWT_SECRET?.trim() || JWT_DEFAULT_SECRET;
  const payload = await verifyJwt(token, secret);
  if (!payload) return null;
  await ensureAuthSchema(env);
  const user = await env.DB.prepare(
    `SELECT id, email, password_hash, salt, daily_neuron_quota, daily_token_quota, created_at FROM users WHERE id = ?`
  ).bind(payload.sub).first<UserRecord>();
  if (!user) return null;
  return { user, token: payload };
}

/**
 * Get the active authenticated user, or fall back to the single master test user.
 * Guarantees that token consumption and quotas are attributed to the master test user.
 */
async function getEffectiveUser(request: Request, env: Env): Promise<{ user: UserRecord; token?: AuthTokenPayload; isMasterTestUser: boolean }> {
  const auth = await getAuthenticatedUser(request, env);
  if (auth) return { ...auth, isMasterTestUser: auth.user.id === MASTER_TEST_USER_ID };
  const masterTestUser = await ensureMasterTestUser(env);
  return { user: masterTestUser, isMasterTestUser: true };
}

async function handleApi(request: Request, env: Env, url: URL): Promise<Response> {
  const path = url.pathname;
  const fy = env.DEFAULT_FY || "2025-26";
  const secret = env.JWT_SECRET?.trim() || JWT_DEFAULT_SECRET;

  if (path === "/api/health") return json({ ok: true, fy, llama_guard: env.ENABLE_LLAMA_GUARD === "true", ai_gateway: !!env.AI_GATEWAY_ID, auth: "native_d1_jwt" });

  if (path === "/api/status" && request.method === "GET") {
    const [kb, used] = await Promise.all([kbStatus(env, fy), neuronsToday(env)]);
    return json({ fy, knowledge_base: kb, seeded: kb.chunks > 0 && kb.embedded === kb.chunks, neurons_today: Math.round(used * 100) / 100 });
  }

  // ------------------------------------------------------------ Authentication Endpoints (Zero Credit Card)
  if (path === "/api/auth/signup" && request.method === "POST") {
    await ensureAuthSchema(env);
    const { email, password } = await body<{ email?: string; password?: string }>(request);
    const cleanEmail = (email || "").trim().toLowerCase();
    if (!cleanEmail || !EMAIL_RE.test(cleanEmail)) return json({ error: "valid email address is required" }, 400);
    if (!password || password.length < 8) return json({ error: "password must be at least 8 characters" }, 400);

    const testEmail = (env.TEST_USER_EMAIL || DEFAULT_TEST_EMAIL).trim().toLowerCase();
    if (cleanEmail === testEmail) {
      const masterUser = await ensureMasterTestUser(env);
      const token = await createJwt({ sub: masterUser.id, email: masterUser.email }, secret);
      const usage = await getUserDailyUsage(env, masterUser.id, masterUser.daily_neuron_quota, masterUser.daily_token_quota);
      return json({
        ok: true,
        token,
        user: { id: masterUser.id, email: masterUser.email, quota: { daily_neurons: masterUser.daily_neuron_quota, daily_tokens: masterUser.daily_token_quota } },
        usage,
      }, 201);
    }

    const existing = await env.DB.prepare(`SELECT id FROM users WHERE email = ?`).bind(cleanEmail).first<{ id: string }>();
    if (existing) return json({ error: "account with this email already exists" }, 409);

    const userId = "u-" + crypto.randomUUID().slice(0, 12);
    const { hash, salt } = await hashPassword(password);
    const now = Date.now();
    await env.DB.prepare(
      `INSERT INTO users (id, email, password_hash, salt, daily_neuron_quota, daily_token_quota, created_at) VALUES (?, ?, ?, ?, 500.0, 25000, ?)`
    ).bind(userId, cleanEmail, hash, salt, now).run();

    const token = await createJwt({ sub: userId, email: cleanEmail }, secret);
    const usage = await getUserDailyUsage(env, userId, 500.0, 25000);
    return json({
      ok: true,
      token,
      user: { id: userId, email: cleanEmail, quota: { daily_neurons: 500.0, daily_tokens: 25000 } },
      usage,
    }, 201);
  }

  if (path === "/api/auth/login" && request.method === "POST") {
    await ensureAuthSchema(env);
    const { email, password } = await body<{ email?: string; password?: string }>(request);
    const cleanEmail = (email || "").trim().toLowerCase();
    if (!cleanEmail || !password) return json({ error: "email and password are required" }, 400);

    const testEmail = (env.TEST_USER_EMAIL || DEFAULT_TEST_EMAIL).trim().toLowerCase();
    const testPassword = env.TEST_USER_PASSWORD || "dev-local-test-pass";
    if (cleanEmail === testEmail && password === testPassword) {
      const masterUser = await ensureMasterTestUser(env);
      const token = await createJwt({ sub: masterUser.id, email: masterUser.email }, secret);
      const usage = await getUserDailyUsage(env, masterUser.id, masterUser.daily_neuron_quota, masterUser.daily_token_quota);
      return json({
        ok: true,
        token,
        user: { id: masterUser.id, email: masterUser.email, quota: { daily_neurons: masterUser.daily_neuron_quota, daily_tokens: masterUser.daily_token_quota } },
        usage,
      });
    }

    const user = await env.DB.prepare(
      `SELECT id, email, password_hash, salt, daily_neuron_quota, daily_token_quota, created_at FROM users WHERE email = ?`
    ).bind(cleanEmail).first<UserRecord>();

    if (!user || !(await verifyPassword(password, user.password_hash, user.salt))) {
      return json({ error: "invalid email or password" }, 401);
    }

    const token = await createJwt({ sub: user.id, email: user.email }, secret);
    const usage = await getUserDailyUsage(env, user.id, user.daily_neuron_quota, user.daily_token_quota);
    return json({
      ok: true,
      token,
      user: { id: user.id, email: user.email, quota: { daily_neurons: user.daily_neuron_quota, daily_tokens: user.daily_token_quota } },
      usage,
    });
  }

  if (path === "/api/auth/me" && request.method === "GET") {
    const effective = await getEffectiveUser(request, env);
    const usage = await getUserDailyUsage(env, effective.user.id, effective.user.daily_neuron_quota, effective.user.daily_token_quota);
    return json({
      ok: true,
      user: { id: effective.user.id, email: effective.user.email, quota: { daily_neurons: effective.user.daily_neuron_quota, daily_tokens: effective.user.daily_token_quota } },
      usage,
      isMasterTestUser: effective.isMasterTestUser,
    });
  }

  if (path === "/api/seed" && request.method === "POST") {
    const { force } = await body<{ force?: boolean }>(request);
    return json(await seedKnowledgeBase(env, { force: !!force }));
  }

  // ------------------------------------------------------------ Protected Agent Endpoints
  const chatPathMatch = path.match(/^\/api\/chats\/([A-Za-z0-9_-]{3,64})(\/stream)?$/);

  if ((path === "/api/chat" || path === "/api/chat/stream" || chatPathMatch) && request.method === "POST") {
    const masterTestUser = await ensureMasterTestUser(env);
    const effective = await getEffectiveUser(request, env);
    const quotaUser = effective.user || masterTestUser;

    // Enforce quota against the authenticated user's D1 daily_neuron_quota
    const userUsage = await getUserDailyUsage(env, quotaUser.id, quotaUser.daily_neuron_quota, quotaUser.daily_token_quota);
    if (userUsage.remainingNeurons <= 0 || userUsage.remainingTokens <= 0) {
      return json({
        error: `Daily user quota exceeded (Limit: ${quotaUser.daily_neuron_quota} Neurons / ${quotaUser.daily_token_quota} tokens). Quota resets at 00:00 UTC.`,
        code: "user_quota_exceeded",
        usage: userUsage,
      }, 429);
    }

    const b = await body<TurnInput & { sessionId?: string; userId?: string }>(request);
    const pathSessionId = chatPathMatch?.[1];
    const targetSessionId =
      pathSessionId && SESSION_RE.test(pathSessionId)
        ? pathSessionId
        : b.sessionId && SESSION_RE.test(b.sessionId)
          ? b.sessionId
          : effective.user.id;
    if (!b.message || typeof b.message !== "string" || !b.message.trim()) return json({ error: "message is required" }, 400);
    if (b.message.length > 1500) return json({ error: "message too long (max 1500 characters)" }, 413);
    if ((await neuronsToday(env)) >= DAILY_NEURON_SOFT_CAP) {
      return json({ error: "Daily Workers AI free-tier budget (10,000 Neurons) is almost used up. Try again after 00:00 UTC.", code: "neuron_budget" }, 429);
    }

    const isSse = request.headers.get("accept")?.includes("text/event-stream") || path === "/api/chat/stream" || Boolean(chatPathMatch?.[2]);
    const stub = await agentStub(env, targetSessionId);

    if (isSse) {
      const doRes = await stub.fetch(
        new Request("https://agent/stream", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Accept": "text/event-stream",
          },
          body: JSON.stringify({
            message: b.message,
            fy: b.fy || fy,
            userId: effective.user.id,
            sessionId: targetSessionId,
            filingContext: b.filingContext,
            startupContext: b.startupContext,
          }),
        })
      );

      return new Response(doRes.body, {
        status: doRes.status,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          "Connection": "keep-alive",
          "X-Accel-Buffering": "no",
          ...getCorsHeaders(request.headers.get("Origin"), env),
        },
      });
    }

    const result = await stub.runTurn({
      message: b.message,
      fy: b.fy || fy,
      userId: effective.user.id,
      sessionId: targetSessionId,
      filingContext: b.filingContext,
      startupContext: b.startupContext,
    });

    // Deduct tokens and neurons from master test user
    await recordUserDailyUsage(env, masterTestUser.id, result.trace.neurons, result.trace.tokens);
    const updatedUsage = await getUserDailyUsage(env, masterTestUser.id, masterTestUser.daily_neuron_quota, masterTestUser.daily_token_quota);

    return json({ ...result, userUsage: updatedUsage });
  }

  // ------------------------------------------------------------ Redesign: Profile & Task State Endpoints
  if (path === "/api/profile" && request.method === "GET") {
    await ensureRedesignedSchema(env);
    const effective = await getEffectiveUser(request, env);
    const profile = await env.DB.prepare(
      `SELECT user_id, session_id, jurisdiction, entity_type, compensation_tier, response_style, profile_json, updated_at FROM user_profiles_v2 WHERE user_id = ?`
    ).bind(effective.user.id).first<any>();

    if (profile) {
      let responseStyle = { tone: "professional", verbosity: "comprehensive", formatting: "bulleted_breakdowns" };
      try {
        responseStyle = JSON.parse(profile.response_style);
      } catch {
        /* fallback */
      }
      return json({
        ok: true,
        profile: {
          userId: profile.user_id,
          jurisdiction: profile.jurisdiction,
          entityType: profile.entity_type,
          compensationTier: profile.compensation_tier,
          responseStyle,
          updatedAt: profile.updated_at,
        },
      });
    }

    return json({
      ok: true,
      profile: {
        userId: effective.user.id,
        jurisdiction: "IN",
        entityType: "Salaried/Package Employee",
        compensationTier: "10L-20L",
        responseStyle: { tone: "professional", verbosity: "comprehensive", formatting: "bulleted_breakdowns" },
        updatedAt: Date.now(),
      },
    });
  }

  if (path === "/api/profile" && request.method === "POST") {
    await ensureRedesignedSchema(env);
    const effective = await getEffectiveUser(request, env);
    const b = await body<{ entityType?: string; compensationTier?: string; responseStyle?: any; jurisdiction?: string }>(request);
    const entityType = b.entityType || "Salaried/Package Employee";
    const compensationTier = b.compensationTier || "10L-20L";
    const jurisdiction = b.jurisdiction || "IN";
    const styleJson = JSON.stringify(b.responseStyle || { tone: "professional", verbosity: "comprehensive", formatting: "bulleted_breakdowns" });
    const now = Date.now();

    await env.DB.prepare(
      `INSERT INTO user_profiles_v2 (user_id, session_id, jurisdiction, entity_type, compensation_tier, response_style, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         jurisdiction = excluded.jurisdiction,
         entity_type = excluded.entity_type,
         compensation_tier = excluded.compensation_tier,
         response_style = excluded.response_style,
         updated_at = excluded.updated_at`
    ).bind(effective.user.id, effective.user.id, jurisdiction, entityType, compensationTier, styleJson, now).run();

    return json({ ok: true, message: "Profile updated successfully" });
  }

  if (path === "/api/task/state" && request.method === "GET") {
    const effective = await getEffectiveUser(request, env);
    const sid = url.searchParams.get("session") || effective.user.id;
    const taskKey = `${effective.user.id}:${sid}`;
    const kvState = await env.CACHE.get(`ACTIVE_TASK_STATE:${taskKey}`, "json");
    if (kvState) return json({ ok: true, source: "kv", state: kvState });

    return json({
      ok: true,
      source: "default",
      state: {
        task_key: taskKey,
        user_id: effective.user.id,
        session_id: sid,
        status: "IDLE",
        last_updated: Date.now(),
      },
    });
  }

  if (chatPathMatch && !chatPathMatch[2] && request.method === "GET") {
    const sid = chatPathMatch[1];
    const stub = await agentStub(env, sid);
    return json({ sessionId: sid, messages: await stub.getHistory(), memory: await stub.getMemory() });
  }

  if (chatPathMatch && !chatPathMatch[2] && request.method === "DELETE") {
    const sid = chatPathMatch[1];
    const stub = await agentStub(env, sid);
    return json(await stub.resetMemory());
  }

  if (path === "/api/history" && request.method === "GET") {
    const effective = await getEffectiveUser(request, env);
    const sid = url.searchParams.get("session") || effective.user.id;
    if (!SESSION_RE.test(sid)) return json({ error: "invalid session" }, 400);
    const stub = await agentStub(env, sid);
    return json({ messages: await stub.getHistory(), memory: await stub.getMemory() });
  }

  if (path === "/api/reset" && request.method === "POST") {
    const effective = await getEffectiveUser(request, env);
    const { sessionId } = await body<{ sessionId?: string }>(request);
    const sid = sessionId && SESSION_RE.test(sessionId) ? sessionId : effective.user.id;
    const stub = await agentStub(env, sid);
    return json(await stub.resetMemory());
  }

  if (path === "/api/feedback" && request.method === "POST") {
    const effective = await getEffectiveUser(request, env);
    const b = await body<{ sessionId?: string; messageId?: string; rating?: number; comment?: string; faithfulness?: number }>(request);
    const sid = b.sessionId && SESSION_RE.test(b.sessionId) ? b.sessionId : effective.user.id;
    if (!b.messageId || (b.rating !== 1 && b.rating !== -1)) return json({ error: "messageId and rating (1 or -1) are required" }, 400);
    await env.DB.prepare(`INSERT INTO feedback (id, session_id, message_id, rating, comment, faithfulness, ts) VALUES (?,?,?,?,?,?,?)`)
      .bind(crypto.randomUUID(), sid, b.messageId, b.rating, (b.comment ?? "").slice(0, 500) || null, b.faithfulness ?? null, Date.now())
      .run();
    return json({ ok: true });
  }

  if (path === "/api/eval/run" && request.method === "POST") {
    const last = await env.DB.prepare(`SELECT ts FROM eval_runs ORDER BY ts DESC LIMIT 1`).first<{ ts: number }>();
    if (last && Date.now() - last.ts < 60_000) return json({ error: "An evaluation ran less than 60 s ago; wait a moment (protects the free Neuron quota)." }, 429);
    if ((await neuronsToday(env)) >= DAILY_NEURON_SOFT_CAP - 600) return json({ error: "Not enough free-tier Neurons left today for a full evaluation run.", code: "neuron_budget" }, 429);
    return json(await runEval(env, fy));
  }

  if (path === "/api/eval/latest" && request.method === "GET") {
    const r = await env.DB.prepare(`SELECT summary_json, cases_json FROM eval_runs ORDER BY ts DESC LIMIT 1`).first<{ summary_json: string; cases_json: string }>();
    return r ? json({ summary: JSON.parse(r.summary_json), results: JSON.parse(r.cases_json) }) : json({ summary: null, results: [] });
  }

  if (path === "/api/metrics" && request.method === "GET") return json(await metrics(env));

  if (path === "/api/section" && request.method === "GET") {
    const rawId = url.searchParams.get("id") ?? "";
    const cleanId = rawId.replace(/[\[\]§\s]/g, "");
    let row = await env.DB.prepare(
      `SELECT act, chapter, section_id, title, effective_date, full_text FROM statutes WHERE fiscal_year = ? AND (section_id = ? OR section_id = ? OR section_id LIKE ?) COLLATE NOCASE`
    ).bind(fy, cleanId, rawId, `%${cleanId}%`).first();

    if (!row && cleanId.length > 0) {
      // Dynamic AI Fallback: synthesize full statutory clause and CBDT rules dynamically
      try {
        const prompt = `You are a Senior Indian Tax Statutory Counsel. Provide the exact statutory provisions, key clauses, eligibility conditions, deductions/rates, and official CBDT guidelines for Income Tax Section "${cleanId}" (FY ${fy} / AY 2026-27). Reply strictly with a JSON object: {"act": "Income-tax Act, 1961", "chapter": "Statutory Provisions", "section_id": "${cleanId}", "title": "...", "effective_date": "FY ${fy} / AY 2026-27", "full_text": "..."}`;
        const res = await chatWithModel(
          env,
          MODEL_SMALL_FAST,
          [
            { role: "system", content: "You are an official Indian Income Tax statutory drafting system. Output strictly valid JSON." },
            { role: "user", content: prompt },
          ],
          { maxTokens: 800, temperature: 0.1 }
        );
        const parsed = parseJsonLoose<{ act?: string; chapter?: string; section_id?: string; title?: string; effective_date?: string; full_text?: string; provisions?: string; text?: string; content?: string }>(res.text);
        const fullText = parsed?.full_text || parsed?.provisions || parsed?.text || parsed?.content || (res.text && res.text.length > 30 ? res.text.replace(/```(?:json)?/gi, "").trim() : "");
        if (fullText && fullText.length > 30) {
          row = {
            act: parsed?.act || "Income-tax Act, 1961",
            chapter: parsed?.chapter || "Statutory Provisions",
            section_id: cleanId,
            title: parsed?.title || `Section ${cleanId}`,
            effective_date: parsed?.effective_date || `FY ${fy} / AY 2026-27`,
            full_text: fullText,
          };
          // Cache in D1 for future lookups
          try {
            await env.DB.prepare(
              `INSERT OR REPLACE INTO statutes (id, jurisdiction, fiscal_year, act, chapter, section_id, title, effective_date, full_text)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
            ).bind(`IN:${fy}:${cleanId}`, "IN", fy, (row as any).act, (row as any).chapter, cleanId, (row as any).title, (row as any).effective_date, fullText).run();
          } catch {
            /* ignore non-blocking cache write */
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return json({ error: "section not found", details: msg }, 404);
      }
    }

    return row ? json(row) : json({ error: "section not found" }, 404);
  }

  if (path === "/api/slabs" && request.method === "GET") {
    const cache = new SafeCache(env);
    const cached = await cache.getJSON<unknown>(`slabs:IN:${fy}`);
    if (cached) return json({ source: "kv", slabs: cached });
    const { results } = await env.DB.prepare(`SELECT regime, lower_bound, upper_bound, rate_pct FROM tax_slabs WHERE fiscal_year = ? ORDER BY regime, lower_bound`).bind(fy).all();
    return json({ source: "d1", slabs: results });
  }

  if (path === "/api/templates" && request.method === "GET") {
    return json({
      ok: true,
      domains: [
        {
          id: "tax_saving",
          label: "AY 2026-27 New Regime & Filing",
          description: "Updated New Tax Regime (₹12L 87A rebate), Marginal Relief, Capital Gains, and Form 16/AIS reconciliation.",
          templates: [
            {
              id: "ts-new-regime-12l",
              title: "AY 2026-27 Zero-Tax & Marginal Relief",
              prompt: "Calculate my AY 2026-27 New Tax Regime liability on ₹13,50,000 salary plus ₹1,56,284 STCG from stocks, including ₹75,000 standard deduction and marginal relief.",
              tags: ["115BAC", "87A", "111A"],
            },
            {
              id: "ts-deduction-gap",
              title: "Real-Time Deduction Gap Finder (Scenario 1)",
              prompt: "I have ₹70,000 in EPF and ₹15,000 in health insurance. Calculate my exact deduction gap across 80C, 80D, and 80CCD(1B) to reach minimum tax liability.",
              tags: ["Gap Finder", "80C", "NPS"],
            },
            {
              id: "ts-87a-max",
              title: "Zero-Tax Structuring up to ₹12.75L / ₹7.75L",
              prompt: "How can I structure a salaried package combining Section 87A rebate, standard deduction ₹75,000, and corporate NPS 80CCD(2) to pay zero tax?",
              tags: ["Zero-Tax", "87A", "80CCD(2)"],
            },
          ],
        },
        {
          id: "salary_esop",
          label: "Salary & What-If Planning",
          description: "CTC restructuring, HRA Sec. 10(13A), what-if loan vs investment scenarios, and startup ESOP taxation.",
          templates: [
            {
              id: "se-ctc-opt",
              title: "Salary Structure Optimizer (Scenario 2)",
              prompt: "Analyze a ₹24,00,000 CTC and suggest the optimal salary breakup (Basic 40-50%, HRA, 14% NPS Sec 80CCD(2), meal card, car lease) to maximize take-home pay.",
              tags: ["CTC Breakup", "80CCD(2)", "Perquisites"],
            },
            {
              id: "se-what-if-loan",
              title: "What-If: Home Loan (Sec 24b) vs Equity Prepayment",
              prompt: "What if I take a ₹50 Lakhs home loan at 8.5%? Calculate the tax benefit under Section 24(b) vs investing the surplus in index funds.",
              tags: ["What-If", "Sec 24(b)", "Prepayment"],
            },
          ],
        },
        {
          id: "fraud_protection",
          label: "Anti-Fraud & Legal Protection",
          description: "Institutional stock loans (Buy-Borrow-Die), spotting illegal tax evasion scams, and money laundering (PMLA) penalties.",
          templates: [
            {
              id: "fp-stock-loans",
              title: "Buy, Borrow, Die: How the Rich Use Stock Loans (LAS) Legally",
              prompt: "Explain how HNIs and promoters legally use Loan Against Shares (LAS) to generate liquidity without triggering Section 112A capital gains tax, including RBI 50% LTV rules and margin call risks.",
              tags: ["Stock Loans", "LAS", "Wealth"],
            },
            {
              id: "fp-80g-hra-fraud",
              title: "Spotting Bogus 80G Donations & Fake HRA Receipt Fraud",
              prompt: "How do fraudsters execute bogus Section 80G political donation kickback scams and fake HRA rent receipt schemes, and how does CBDT AIS/TIS automated cross-matching detect them?",
              tags: ["Fraud Red Flags", "AIS/TIS", "Sec 270A"],
            },
          ],
        },
      ],
    });
  }

  return json({ error: "not found" }, 404);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get("origin");

    // 1. CORS Preflight
    if (request.method === "OPTIONS") {
      if (!isOriginAllowed(origin, env)) {
        return new Response("CORS origin not allowed", { status: 403 });
      }
      return new Response(null, {
        status: 204,
        headers: getCorsHeaders(origin, env),
      });
    }

    // 2. Origin Whitelist Check (for web browser requests)
    if (origin && !isOriginAllowed(origin, env)) {
      return json({ error: "CORS forbidden: origin not allowed", code: "cors_forbidden" }, 403);
    }

    const corsHeaders = getCorsHeaders(origin, env);

    const withCors = (res: Response): Response => {
      const h = new Headers(res.headers);
      for (const [k, v] of Object.entries(corsHeaders)) {
        h.set(k, v);
      }
      return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
    };

    // 3. Root Endpoint: Pure JSON API Status
    if (url.pathname === "/" || url.pathname === "") {
      return withCors(
        json({
          status: "online",
          service: "FineTax AI Core API",
          version: "1.0.0",
          mode: "headless-api",
          endpoints: [
            "/api/health",
            "/api/chat",
            "/api/auth/signup",
            "/api/auth/login",
            "/api/auth/me",
            "/api/profile",
            "/api/task/state",
            "/api/slabs",
            "/api/status",
          ],
        })
      );
    }

    // 4. Public Health Endpoint (exempt from X-Secret)
    if (url.pathname === "/api/health") {
      const fy = env.DEFAULT_FY || "2025-26";
      return withCors(
        json({
          ok: true,
          fy,
          llama_guard: env.ENABLE_LLAMA_GUARD === "true",
          ai_gateway: !!env.AI_GATEWAY_ID,
          auth: "native_d1_jwt",
        })
      );
    }

    // 5. X-Secret Security Gate for all protected API routes
    const secretHeader = request.headers.get("x-secret") || request.headers.get("X-Secret");
    const requiredSecret = env.API_SECRET?.trim();
    if (requiredSecret && (!secretHeader || secretHeader !== requiredSecret)) {
      return withCors(
        json(
          {
            error: "Unauthorized: Invalid or missing X-Secret header",
            code: "invalid_secret",
          },
          401
        )
      );
    }

    try {
      // Agents SDK routing (WebSocket / HTTP): /agents/fine-tax-agent/<session>
      const routed = await routeAgentRequest(request, env);
      if (routed) return withCors(routed);
      if (url.pathname.startsWith("/api/")) {
        const apiRes = await handleApi(request, env, url);
        return withCors(apiRes);
      }
      return withCors(json({ error: "Endpoint not found" }, 404));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return withCors(json({ error: "internal_error", detail: msg }, 500));
    }
  },
} satisfies ExportedHandler<Env>;
