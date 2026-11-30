import { Agent, type Connection, type WSMessage } from "agents";
import type { AgentTrace, Env, ExtractedParams, FilingContext, FineTaxState, StageItem, StartupContext, TurnInput, TurnResult } from "../types";
import { recordUserDailyUsage } from "../utils/auth";
import { END, StateGraph, type Checkpoint } from "./graph";
import { makeGatekeeper } from "./nodes/gatekeeper";
import { makeSupervisor } from "./nodes/supervisor";
import { makeResearcher } from "./nodes/researcher";
import { makeCalculator } from "./nodes/calculator";
import { computationBlock, makeAuditor, makeSynthesizer } from "./nodes/auditor";

export const STAGE_META: Record<string, { label: string; spinner: string; verb: string; glyph: string; stepNumber: string; keywords: string[] }> = {
  gatekeeper: {
    stepNumber: "01 / 06",
    glyph: "🛡️",
    verb: "Shielding",
    label: "PII Cryptographic Guard",
    spinner: "Masking PAN, Aadhaar & Financial Data…",
    keywords: [
      "Client-side Token Sanitization",
      "Masking PAN, Aadhaar & Financial Data",
      "Validating Input Threat Guardrails",
    ],
  },
  supervisor: {
    stepNumber: "02 / 06",
    glyph: "⚡",
    verb: "Deliberating",
    label: "Intent & Graph Router",
    spinner: "Deliberating Execution Route…",
    keywords: [
      "Semantic Query Decomposition",
      "Checking KV Semantic FAQ Cache",
      "Routing to Autonomous Financial Agent",
    ],
  },
  researcher: {
    stepNumber: "03 / 06",
    glyph: "🔍",
    verb: "Deciphering",
    label: "Statutory & RAG Retrieval",
    spinner: "Deciphering Legal RRF Statutes…",
    keywords: [
      "Querying Dense Vector Embeddings",
      "Scanning Tax Codes & Official Circulars",
      "RRF Reciprocal Rank Fusion Ranking",
    ],
  },
  calculator: {
    stepNumber: "04 / 06",
    glyph: "🧮",
    verb: "Calculating",
    label: "Deterministic Financial Engine",
    spinner: "Running Exact Calculation Tools…",
    keywords: [
      "Computing Section 115BAC Slabs",
      "Evaluating Chapter VI-A Deductions",
      "Resolving Section 87A & 4% Cess Delta",
    ],
  },
  synthesize: {
    stepNumber: "05 / 06",
    glyph: "✍️",
    verb: "Synthesizing",
    label: "Context-Grounded Natural Drafting",
    spinner: "Drafting Verified Tax Advisory…",
    keywords: [
      "Synthesizing Statutory Explanations",
      "Context-grounded Natural Language Drafting",
      "Binding Concrete Citation Footnotes",
    ],
  },
  auditor: {
    stepNumber: "06 / 06",
    glyph: "⚖️",
    verb: "Auditing",
    label: "Reward-Shaped Self-Critique",
    spinner: "Auditing Math & Legal Citations…",
    keywords: [
      "Reward-shaped Self-Critique",
      "Strict Arithmetic & Deduction Validation",
      "Legal Citation Hallucination Check",
    ],
  },
};

/** Tier-1 short-term memory lives in this Durable Object's SQLite; the state also carries follow-up parameters. */
interface MemoryState {
  turns: number;
  piiMasked: number;
  lastIntent: string | null;
  prior: ExtractedParams;
  filingContext?: FilingContext;
  startupContext?: StartupContext;
}

/** Explicit typed state graph. Nodes patch FineTaxState; edges decide what runs next. */
export function buildFineTaxGraph(env: Env) {
  return new StateGraph<FineTaxState>()
    .addNode("gatekeeper", makeGatekeeper(env))
    .addNode("supervisor", makeSupervisor(env))
    .addNode("researcher", makeResearcher(env))
    .addNode("calculator", makeCalculator(env))
    .addNode("synthesize", makeSynthesizer(env))
    .addNode("auditor", makeAuditor(env))
    .setEntryPoint("gatekeeper")
    .addConditionalEdges("gatekeeper", (s) => (s.blocked ? END : "supervisor"))
    .addConditionalEdges("supervisor", (s) => (s.cacheHit ? END : "researcher"))
    .addConditionalEdges("researcher", (s) => (s.plan.includes("calculator") ? "calculator" : "synthesize"))
    .addEdge("calculator", "synthesize")
    .addEdge("synthesize", "auditor")
    .addConditionalEdges("auditor", (s) => (s.needsRevision ? "synthesize" : END)) // reward-shaped self-critique: at most one loop
    .compile({ maxSteps: 10 });
}

const PRIOR_KEYS: (keyof ExtractedParams)[] = ["gross_income", "is_salaried", "deductions_80c", "deductions_80d", "deductions_80ccd1b", "hra_exempt"];

export class FineTaxAgent extends Agent<Env, MemoryState> {
  initialState: MemoryState = { turns: 0, piiMasked: 0, lastIntent: null, prior: {} };
  private schemaReady = false;

  private ensureSchema() {
    if (this.schemaReady) return;
    this.sql`CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY, role TEXT NOT NULL, content TEXT NOT NULL, trace_json TEXT, ts INTEGER NOT NULL)`;
    this.sql`CREATE TABLE IF NOT EXISTS agent_state (
      run_id TEXT NOT NULL, step INTEGER NOT NULL, node TEXT NOT NULL, state_json TEXT NOT NULL, ts INTEGER NOT NULL,
      PRIMARY KEY (run_id, step))`;
    this.schemaReady = true;
  }

  // ---------------------------------------------------------------- public RPC surface
  async runTurn(input: TurnInput): Promise<TurnResult> {
    this.ensureSchema();
    const t0 = Date.now();
    const message = String(input.message ?? "").trim().slice(0, 1500);
    const fy = (input.fy || this.env.DEFAULT_FY || "2025-26").trim();
    const sessionId = this.name;
    const runId = crypto.randomUUID();

    const history = input.stateless
      ? []
      : this.sql<{ role: string; content: string }>`SELECT role, content FROM messages ORDER BY ts DESC, rowid DESC LIMIT 4`.reverse();

    const initial: FineTaxState = {
      sessionId,
      userId: input.userId || "user_default",
      fy,
      jurisdiction: "IN",
      userMessage: message,
      redactedMessage: "",
      redactions: [],
      blocked: false,
      plan: [],
      cacheHit: false,
      history,
      prior: input.stateless ? {} : this.state.prior,
      filingContext: input.filingContext ?? (input.stateless ? undefined : this.state.filingContext),
      startupContext: input.startupContext ?? (input.stateless ? undefined : this.state.startupContext),
      retrieved: [],
      toolCalls: [],
      needsRevision: false,
      revisionCount: 0,
      auditNotes: [],
      citations: [],
      path: [],
      timings: {},
      llmCalls: 0,
      tokens: 0,
      neurons: 0,
      errors: [],
    };

    const stages: StageItem[] = [];
    const graph = buildFineTaxGraph(this.env);
    const { state } = await graph.invoke(initial, {
      enableSyncDelay: this.env.STAGE_SYNC_DELAY_ENABLED !== "false",
      onNodeStart: (node, step) => {
        const nodeKey = node.replace(/\(error\)/g, "");
        const meta = STAGE_META[nodeKey] ?? { label: node, spinner: "Thinking…" };
        const stageItem: StageItem = {
          step,
          node,
          label: meta.label,
          spinner: meta.spinner,
          verb: meta.verb,
          glyph: meta.glyph,
          stepNumber: meta.stepNumber,
          keywords: meta.keywords,
        };
        input.onStageStart?.(stageItem);
      },
      onCheckpoint: (cp) => {
        const nodeKey = cp.node.replace(/\(error\)/g, "");
        const meta = STAGE_META[nodeKey] ?? { label: cp.node, spinner: "Thinking…" };
        const stageItem: StageItem = {
          step: cp.step,
          node: cp.node,
          label: meta.label,
          spinner: meta.spinner,
          verb: meta.verb,
          glyph: meta.glyph,
          stepNumber: meta.stepNumber,
          keywords: meta.keywords,
          durationMs: cp.durationMs,
        };
        stages.push(stageItem);
        input.onStage?.(stageItem);
        this.checkpoint(runId, cp);
      },
    });

    let answer = state.finalAnswer;
    if (!answer) {
      // graceful degradation: a model/DB outage must never produce a wrong or empty answer
      const block = computationBlock(state.toolCalls);
      answer = block
        ? `I couldn't reach the language model just now, but the deterministic tax engine did compute your figures:\n\n### 3. Authoritative Computation (Deterministic Engine)\n\n${block}`
        : "Sorry, something went wrong while handling that request. Please try again in a moment.";
    }

    const latencyMs = Date.now() - t0;
    const trace: AgentTrace = {
      intent: state.intent,
      intentConfidence: state.intentConfidence,
      redactedMessage: state.redactions.length ? state.redactedMessage : undefined,
      redactions: state.redactions,
      blocked: state.blocked,
      blockCategory: state.blockCategory,
      path: state.path,
      plan: state.plan,
      stages,
      retrieved: state.retrieved.map(({ chunk_id, section_id, heading_path, rrf_score, ranks, dense_sim }) => ({ chunk_id, section_id, heading_path, rrf_score, ranks, dense_sim })),
      webResults: state.webResults,
      toolCalls: state.toolCalls,
      faithfulness: state.faithfulness,
      auditNotes: state.auditNotes.filter((n) => n !== "[bypass-audit]"),
      revisionCount: state.revisionCount,
      cacheHit: state.cacheHit,
      latencyMs,
      timings: state.timings,
      llmCalls: state.llmCalls,
      tokens: state.tokens,
      neurons: Math.round(state.neurons * 100) / 100,
      errors: state.errors,
    };
    const messageId = crypto.randomUUID();

    if (!input.stateless) {
      const now = Date.now();
      // Privacy: only the REDACTED user text is ever persisted.
      this.sql`INSERT INTO messages (id, role, content, trace_json, ts) VALUES (${crypto.randomUUID()}, 'user', ${state.redactedMessage || "[blocked]"}, NULL, ${now})`;
      this.sql`INSERT INTO messages (id, role, content, trace_json, ts) VALUES (${messageId}, 'assistant', ${answer}, ${JSON.stringify({ trace, citations: state.citations })}, ${now + 1})`;
      const prior: ExtractedParams = {};
      if (state.extracted) for (const k of PRIOR_KEYS) if (state.extracted[k] !== undefined) (prior as Record<string, unknown>)[k] = state.extracted[k];
      this.setState({
        turns: this.state.turns + 1,
        piiMasked: this.state.piiMasked + state.redactions.reduce((n, r) => n + r.count, 0),
        lastIntent: state.intent ?? this.state.lastIntent,
        prior: Object.keys(prior).length ? prior : this.state.prior,
        filingContext: state.filingContext ?? this.state.filingContext,
        startupContext: state.startupContext ?? this.state.startupContext,
      });
    }
    this.pruneCheckpoints();
    await this.persistLongTerm(state, answer, latencyMs, trace, !!input.stateless);

    return {
      messageId,
      sessionId,
      answer,
      citations: state.citations,
      trace,
      response_text: answer,
      detected_entity_tier: state.detectedEntityTier || "Salaried/Package Employee",
      recommended_followups: state.recommendedFollowups || [],
      sources_used: state.sourcesUsed || state.citations.map((c) => "Sec. " + c),
      filing_summary: state.filingSummary,
      reconciliation_alerts: state.reconciliationAlerts,
      startup_summary: state.startupSummary,
      pii_validation: state.piiValidation,
    };
  }

  async getHistory(limit = 40) {
    this.ensureSchema();
    const rows = this.sql<{ id: string; role: string; content: string; trace_json: string | null; ts: number }>`
      SELECT id, role, content, trace_json, ts FROM (SELECT * FROM messages ORDER BY ts DESC, rowid DESC LIMIT ${limit}) ORDER BY ts ASC`;
    return rows.map((r) => ({ id: r.id, role: r.role, content: r.content, ts: r.ts, ...(r.trace_json ? JSON.parse(r.trace_json) : {}) }));
  }

  async getMemory() {
    this.ensureSchema();
    return { ...this.state };
  }

  async resetMemory() {
    this.ensureSchema();
    this.sql`DELETE FROM messages`;
    this.sql`DELETE FROM agent_state`;
    this.setState(this.initialState);
    try {
      await this.env.DB.prepare(`DELETE FROM user_profiles WHERE session_id = ?`).bind(this.name).run();
    } catch {
      /* best effort */
    }
    return { ok: true };
  }

  // ---------------------------------------------------------------- Agents SDK entry points
  async onRequest(request: Request): Promise<Response> {
    if (request.method === "POST") {
      const url = new URL(request.url);
      const isStream = url.pathname.endsWith("/stream") || request.headers.get("accept")?.includes("text/event-stream");
      const body = (await request.json().catch(() => ({}))) as TurnInput;
      if (!body.message) return Response.json({ error: "message is required" }, { status: 400 });

      if (isStream) {
        const { readable, writable } = new TransformStream();
        const writer = writable.getWriter();
        const encoder = new TextEncoder();

        (async () => {
          try {
            await writer.write(
              encoder.encode(
                `event: stage\ndata: ${JSON.stringify({
                  step: 0,
                  node: "init",
                  label: "Edge Session Verified",
                  spinner: "Bootstrapping…",
                  verb: "Bootstrapping",
                  glyph: "⚡",
                  stepNumber: "00 / 06",
                })}\n\n`
              )
            );

            const result = await this.runTurn({
              ...body,
              onStageStart: async (stageItem) => {
                try {
                  await writer.write(encoder.encode(`event: stage\ndata: ${JSON.stringify(stageItem)}\n\n`));
                } catch {
                  /* writer may be closed if client disconnected */
                }
              },
              onStage: async (stageItem) => {
                try {
                  await writer.write(encoder.encode(`event: stage\ndata: ${JSON.stringify(stageItem)}\n\n`));
                } catch {
                  /* writer may be closed if client disconnected */
                }
              },
            });

            await writer.write(encoder.encode(`event: done\ndata: ${JSON.stringify(result)}\n\n`));
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            try {
              await writer.write(encoder.encode(`event: error\ndata: ${JSON.stringify({ error: msg })}\n\n`));
            } catch {
              /* ignore */
            }
          } finally {
            try {
              await writer.close();
            } catch {
              /* ignore */
            }
          }
        })();

        return new Response(readable, {
          headers: {
            "content-type": "text/event-stream; charset=utf-8",
            "cache-control": "no-cache, no-transform",
            "connection": "keep-alive",
            "x-accel-buffering": "no",
          },
        });
      }

      return Response.json(await this.runTurn(body));
    }
    return Response.json(await this.getHistory());
  }

  async onMessage(connection: Connection, message: WSMessage) {
    try {
      const data = JSON.parse(String(message)) as { type?: string; message?: string; fy?: string };
      if (data.type === "chat" && data.message) {
        connection.send(JSON.stringify({ type: "result", ...(await this.runTurn({ message: data.message, fy: data.fy })) }));
      } else if (data.type === "history") {
        connection.send(JSON.stringify({ type: "history", messages: await this.getHistory() }));
      }
    } catch (e) {
      connection.send(JSON.stringify({ type: "error", error: e instanceof Error ? e.message : String(e) }));
    }
  }

  // ---------------------------------------------------------------- persistence helpers
  /** LangGraph-style checkpoint after every node (slimmed so rows stay small). */
  private checkpoint(runId: string, cp: Checkpoint<FineTaxState>) {
    const s = cp.state;
    const slim = {
      path: s.path,
      intent: s.intent,
      blocked: s.blocked,
      cacheHit: s.cacheHit,
      redactions: s.redactions,
      retrieved: s.retrieved.map((c) => c.chunk_id),
      tools: s.toolCalls.map((t) => ({ tool: t.tool, ok: t.ok })),
      faithfulness: s.faithfulness,
      revisionCount: s.revisionCount,
      durationMs: cp.durationMs,
    };
    this.sql`INSERT OR REPLACE INTO agent_state (run_id, step, node, state_json, ts) VALUES (${runId}, ${cp.step}, ${cp.node}, ${JSON.stringify(slim)}, ${Date.now()})`;
  }

  private pruneCheckpoints() {
    this.sql`DELETE FROM agent_state WHERE run_id NOT IN (SELECT run_id FROM agent_state GROUP BY run_id ORDER BY MAX(ts) DESC LIMIT 10)`;
  }

  /** Tier-2 long-term memory in D1: audit trail + non-PII profile. Failures never break the user's answer. */
  private async persistLongTerm(state: FineTaxState, answer: string, latencyMs: number, trace: AgentTrace, stateless: boolean) {
    try {
      const piiCount = state.redactions.reduce((n, r) => n + r.count, 0);
      await this.env.DB.prepare(
        `INSERT INTO audit_logs (id, session_id, ts, intent, blocked, block_reason, pii_count, pii_types, graph_path, faithfulness, revision_count, cache_hit, latency_ms, neurons_est, tokens_est, citations, question_redacted, answer_excerpt)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      )
        .bind(
          crypto.randomUUID(), state.sessionId, Date.now(), state.intent ?? null, state.blocked ? 1 : 0, state.blockReason ?? null, piiCount,
          state.redactions.map((r) => r.type).join(","), state.path.join(">"), trace.faithfulness ?? null, state.revisionCount, state.cacheHit ? 1 : 0,
          latencyMs, trace.neurons, state.tokens, JSON.stringify(state.citations), state.redactedMessage.slice(0, 500), answer.slice(0, 300),
        )
        .run();
      if (!stateless && state.userId) {
        try {
          await recordUserDailyUsage(this.env, state.userId, trace.neurons, state.tokens);
        } catch {
          /* ignore */
        }
      }
      if (!stateless && state.extracted && Object.keys(state.extracted).length) {
        const profile = { ...state.extracted, last_intent: state.intent };
        await this.env.DB.prepare(
          `INSERT INTO user_profiles (session_id, fiscal_year, profile_json, updated_at) VALUES (?,?,?,?)
           ON CONFLICT(session_id) DO UPDATE SET fiscal_year = excluded.fiscal_year, profile_json = excluded.profile_json, updated_at = excluded.updated_at`,
        )
          .bind(state.sessionId, state.fy, JSON.stringify(profile), Date.now())
          .run();
      }
    } catch {
      /* D1 unavailable: skip long-term write */
    }
  }
}
