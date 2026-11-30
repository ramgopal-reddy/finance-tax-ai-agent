import type { CompensationTier, EntityType, Env, FineTaxState, Intent, PlanStep, ResponseStyle, UserProfileV2 } from "../../types";
import { SafeCache, faqKey } from "../../utils/cache";
import { MODEL_SMALL_FAST, chatWithModel, generateEmbeddingVector, parseJsonLoose } from "../../utils/llm";

export const INTENTS: Intent[] = ["statutory_qa", "tax_calculation", "regime_comparison", "compliance_checklist"];

const HAS_AMOUNT = /(₹|rs\.?|inr)\s*\d|\d[\d,]*\s*(lakh|lac|crore|cr\b|k\b|l\b)|\b\d{5,}\b/i;

/** Rule-based classifier (free). Returns null confidence when nothing matches clearly. */
export function classifyHeuristic(text: string): { intent: Intent; confidence: number } {
  const t = text.toLowerCase();
  const amount = HAS_AMOUNT.test(text);
  if (/\b(compare|comparison|versus|vs\.?|old vs new|old or new|new or old|better regime|switch (to|regime))\b/.test(t) && (amount || /regime/.test(t)))
    return { intent: "regime_comparison", confidence: amount ? 0.95 : 0.8 };
  if (/\b(calculate|compute|work out|how much (income )?tax|my tax|tax (on|payable|liability)|gst liability|liability on|what would i pay|what will i pay|file itr|itr form|filing summary|ais|form 16)\b/.test(t) && amount)
    return { intent: "tax_calculation", confidence: 0.92 };
  if (amount && /\b(tax|regime|gst|deduction|exemption)\b/.test(t) && !/^\s*(what|which|when|who|why|does|is|are|can|how)\b/.test(t))
    return { intent: "tax_calculation", confidence: 0.8 };
  if (/\b(checklist|documents? (required|needed)|steps? (to|for)|how (do|can|to) (i )?(register|file|apply|opt)|eligib|compliance|deadline|due date|what (do|should) i (need|file)|80-iac|dpiit)\b/.test(t))
    return { intent: "compliance_checklist", confidence: 0.85 };
  if (/\b(what|which|when|who|does|is|are|limit|rate|section|sec\.?|rebate|deduction|exemption|threshold|allowed|applicable|holiday|exemption)\b/.test(t))
    return { intent: "statutory_qa", confidence: 0.75 };
  return { intent: "statutory_qa", confidence: 0.5 };
}

export function planFor(intent: Intent): PlanStep[] {
  switch (intent) {
    case "tax_calculation":
    case "regime_comparison":
      return ["researcher", "calculator", "synthesize", "auditor"];
    default:
      return ["researcher", "synthesize", "auditor"];
  }
}

/** Detect entity type and compensation tier from user message & prior context */
export function detectEntityAndTier(text: string): { entityType?: EntityType; tier?: CompensationTier } {
  const t = text.toLowerCase();
  let entityType: EntityType | undefined;
  let tier: CompensationTier | undefined;

  if (/\b(startup|founder|co-founder|incorporat(ed|ion)|dpiit|angel tax|seed round|safe note)\b/.test(t)) {
    entityType = "Startup Founder/Entity";
    tier = "DPIIT-Recognized Startup";
  } else if (/\b(esop|esops|rsu|stock options?|equity grant|vesting|cliff)\b/.test(t)) {
    entityType = "Equity/Stock-Based Employee";
  } else if (/\b(freelanc(er|ing)|contractor|consultant|44ada?)\b/.test(t)) {
    entityType = "Freelancer/Contractor";
  } else if (/\b(hnwi|investor|family office|las|loan against shares|buy borrow die)\b/.test(t)) {
    entityType = "HNWI/Investor";
  } else if (/\b(salaried|salary|ctc|package|employer|form 16)\b/.test(t)) {
    entityType = "Salaried/Package Employee";
  }

  // Detect compensation tier from amount mentioned (avoid false-positive on section numbers like 80-IAC)
  const amtMatch = text.match(/(?:₹|rs\.?|inr)\s*(\d+(?:\.\d+)?)\s*(lakhs?|lac|crores?|cr|k)?/i) ||
                   text.match(/\b(\d+(?:\.\d+)?)\s*(lakhs?|lac|crores?|cr|k)\b/i);
  if (amtMatch) {
    const num = parseFloat(amtMatch[1]);
    const unit = (amtMatch[2] || "").toLowerCase();
    let val = num;
    if (unit.startsWith("l")) val = num * 100000;
    else if (unit.startsWith("c")) val = num * 10000000;
    else if (unit.startsWith("k")) val = num * 1000;
    else if (num < 100) val = num * 100000; // heuristic: 18 -> 18 Lakhs

    if (val < 1000000) tier = "<10L";
    else if (val <= 2000000) tier = "10L-20L";
    else tier = ">20L";
  }

  return { entityType, tier };
}

/** Only generic, number-free questions are cacheable (no user figures, no PII). */
export function isCacheable(state: Pick<FineTaxState, "intent" | "redactions" | "redactedMessage">): boolean {
  return (
    (state.intent === "statutory_qa" || state.intent === "compliance_checklist") &&
    state.redactions.length === 0 &&
    !HAS_AMOUNT.test(state.redactedMessage)
  );
}

export interface CachedAnswer {
  answer: string;
  citations: string[];
  faithfulness: number;
}

/** Extract atomic domain facts from query context */
export function extractDomainFacts(text: string, entityType?: EntityType, tier?: CompensationTier): string[] {
  const facts: string[] = [];
  const t = text.toLowerCase();

  if (entityType && tier) {
    facts.push(`Entity confirmed as ${entityType} in ${tier} tier.`);
  }

  if (/\b(tech machine|computer|hardware|server|laptop|equipment|machinery|asset purchase)\b/.test(t)) {
    facts.push("User is acquiring tech machinery/IT hardware and optimizing depreciation under Sec. 32 and GST ITC.");
  }
  if (/\b(r&d|research and development|scientific research|35\(2ab\)|35ad)\b/.test(t)) {
    facts.push("User is exploring R&D tax incentives and weighted scientific research deductions under Sec. 35.");
  }
  if (/\b(startup|dpiit|80-iac|tax holiday|angel tax)\b/.test(t)) {
    facts.push("User is operating or planning a startup seeking Section 80-IAC tax holiday and DPIIT benefits.");
  }
  if (/\b(esop|rsu|stock option|capital gains?|equity grant|vesting)\b/.test(t)) {
    facts.push("User is managing stock options/ESOPs with potential Section 111A/112A capital gains impact.");
  }
  if (/\b(consulting|freelanc|contractor|44ada?)\b/.test(t)) {
    facts.push("User is evaluating Section 44ADA presumptive taxation for professional/consulting receipts.");
  }
  if (/\b(nps|80ccd\(2\)|superannuation|corporate nps)\b/.test(t)) {
    facts.push("User is optimizing employer NPS contributions under Section 80CCD(2).");
  }

  return facts;
}

/** Node 2: Supervisor / Planner (Stage 2: Profile & Entity Resolution + Stage 3: Dual-Tier Memory) */
export function makeSupervisor(env: Env) {
  return async (state: FineTaxState): Promise<Partial<FineTaxState>> => {
    const userId = state.userId || "user_default";
    const sessionId = state.sessionId;
    const taskKey = `${userId}:${sessionId}`;

    let neurons = state.neurons;
    let tokens = state.tokens;
    let llmCalls = state.llmCalls;

    // ------------------------------------------------------------
    // STAGE 2: Profile, Entity & Session Resolution
    // ------------------------------------------------------------
    let entityType: EntityType = "Salaried/Package Employee";
    let compensationTier: CompensationTier = "10L-20L";
    let responseStyle: ResponseStyle = {
      tone: "professional",
      verbosity: "comprehensive",
      formatting: "bulleted_breakdowns",
    };

    // 1. Query D1 user_profiles_v2
    try {
      const p = await env.DB.prepare(
        `SELECT user_id, entity_type, compensation_tier, response_style, profile_json FROM user_profiles_v2 WHERE user_id = ?`
      ).bind(userId).first<any>();

      if (p) {
        if (p.entity_type) entityType = p.entity_type as EntityType;
        if (p.compensation_tier) compensationTier = p.compensation_tier as CompensationTier;
        if (p.response_style) {
          try {
            responseStyle = JSON.parse(p.response_style);
          } catch {
            /* use default */
          }
        }
      }
    } catch {
      /* table might be newly created or not yet queried */
    }

    // 2. Dynamic Entity & Tier override from current user message
    const detected = detectEntityAndTier(state.redactedMessage);
    if (detected.entityType) entityType = detected.entityType;
    if (detected.tier) compensationTier = detected.tier;

    // 3. Query historical facts from long_term_memories
    const longTermMemories: string[] = [];
    try {
      const memRows = await env.DB.prepare(
        `SELECT fact_content FROM long_term_memories WHERE user_id = ? ORDER BY created_at DESC LIMIT 5`
      ).bind(userId).all<{ fact_content: string }>();

      if (memRows?.results) {
        for (const row of memRows.results) {
          if (row.fact_content) longTermMemories.push(row.fact_content);
        }
      }
    } catch {
      /* ignore */
    }

    // ------------------------------------------------------------
    // STAGE 3: Dual-Tier Memory Extraction & Routing
    // ------------------------------------------------------------
    // Extract domain & entity facts from current user turn
    const extractedFacts = extractDomainFacts(
      state.redactedMessage,
      detected.entityType ? entityType : undefined,
      detected.tier ? compensationTier : undefined
    );

    for (const factContent of extractedFacts) {
      if (!longTermMemories.includes(factContent)) {
        longTermMemories.push(factContent);
        try {
          const memId = "ltm-" + crypto.randomUUID().slice(0, 8);
          const emb = await generateEmbeddingVector(env, factContent);
          await env.DB.prepare(
            `INSERT INTO long_term_memories (id, user_id, fact_type, fact_content, embedding, created_at) VALUES (?, ?, ?, ?, ?, ?)`
          ).bind(memId, userId, "PERSISTENT_ENTITY_FACT", factContent, JSON.stringify(emb), Date.now()).run();
        } catch {
          /* ignore non-blocking persistence error */
        }
      }
    }

    if (detected.entityType || detected.tier) {
      try {
        await env.DB.prepare(
          `INSERT INTO user_profiles_v2 (user_id, session_id, jurisdiction, entity_type, compensation_tier, response_style, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id) DO UPDATE SET
             entity_type = excluded.entity_type,
             compensation_tier = excluded.compensation_tier,
             updated_at = excluded.updated_at`
        ).bind(userId, sessionId, state.jurisdiction, entityType, compensationTier, JSON.stringify(responseStyle), Date.now()).run();
      } catch {
        /* ignore */
      }
    }

    // Update ephemeral active-chat variables in KV (SHORT_TERM_MEMORY)
    try {
      await env.CACHE.put(
        `SHORT_TERM_MEMORY:${taskKey}`,
        JSON.stringify({
          entityType,
          compensationTier,
          lastMessage: state.redactedMessage.slice(0, 500),
          recentFacts: extractedFacts,
          filingContext: state.filingContext,
          startupContext: state.startupContext,
          updatedAt: Date.now(),
        }),
        { expirationTtl: 1800 } // 30 mins TTL
      );
    } catch {
      /* ignore */
    }

    // ------------------------------------------------------------
    // Intent Classification & Routing
    // ------------------------------------------------------------
    let { intent, confidence } = classifyHeuristic(state.redactedMessage);

    // Follow-up on a remembered scenario vs conceptual continuation
    const isFollowUpScenario =
      !!state.prior?.gross_income &&
      /\b(what if|suppose|instead|add|increase|invest|claim)\b/i.test(state.redactedMessage) &&
      /\b(80c|80d|80ccd|nps|hra|regime|tax|slab|option)\b/i.test(state.redactedMessage);

    if (isFollowUpScenario) {
      intent = HAS_AMOUNT.test(state.redactedMessage) ? "tax_calculation" : (state.intent || "regime_comparison");
      confidence = 0.85;
    } else if (state.isEllipticalFollowup) {
      // If user message contains explicit calculation figures or regime comparison requests
      if (HAS_AMOUNT.test(state.redactedMessage) || /\b(calculate|compute|compare|which regime|switch)\b/i.test(state.redactedMessage)) {
        intent = HAS_AMOUNT.test(state.redactedMessage) ? "tax_calculation" : (state.intent || "regime_comparison");
        confidence = 0.85;
      } else {
        // Conceptual follow-up ("what is R&D Incentives mentioned above?", "explain Sec. 35", "clarify")
        intent = "statutory_qa";
        confidence = 0.9;
      }
    }

    if (confidence < 0.6) {
      try {
        const r = await chatWithModel(
          env,
          MODEL_SMALL_FAST,
          [
            {
              role: "system",
              content:
                'Classify the financial advisory query into one of: "statutory_qa", "tax_calculation", "regime_comparison", "compliance_checklist". Reply with JSON: {"intent": "..."}.',
            },
            { role: "user", content: state.redactedMessage.slice(0, 500) },
          ],
          { maxTokens: 40, temperature: 0 }
        );
        neurons += r.neurons;
        tokens += r.inTokens + r.outTokens;
        llmCalls += 1;
        const parsed = parseJsonLoose<{ intent?: string }>(r.text);
        if (parsed?.intent && (INTENTS as string[]).includes(parsed.intent)) {
          intent = parsed.intent as Intent;
          confidence = 0.75;
        }
      } catch {
        /* keep heuristic result */
      }
    }

    // Update ACTIVE_TASK_STATE in KV
    try {
      await env.CACHE.put(
        `ACTIVE_TASK_STATE:${taskKey}`,
        JSON.stringify({
          task_key: taskKey,
          user_id: userId,
          session_id: sessionId,
          current_stage: "supervisor",
          status: "IN_PROGRESS",
          detected_entity: entityType,
          compensation_tier: compensationTier,
          intent,
          last_updated: Date.now(),
        }),
        { expirationTtl: 3600 }
      );
    } catch {
      /* ignore */
    }

    const base: Partial<FineTaxState> = {
      intent,
      intentConfidence: confidence,
      plan: planFor(intent),
      entityType,
      compensationTier,
      responseStyle,
      longTermMemories,
      detectedEntityTier: `${entityType} (${compensationTier})`,
      neurons,
      tokens,
      llmCalls,
    };

    const probe = { intent, redactions: state.redactions, redactedMessage: state.redactedMessage };
    if (isCacheable(probe)) {
      const key = await faqKey(state.redactedMessage, state.fy, state.jurisdiction);
      const hit = await new SafeCache(env).getJSON<CachedAnswer>(key);
      if (hit?.answer) {
        return {
          ...base,
          cacheHit: true,
          draft: hit.answer,
          citations: hit.citations ?? [],
          faithfulness: hit.faithfulness ?? 1,
          finalAnswer: hit.answer,
        };
      }
    }

    return base;
  };
}
