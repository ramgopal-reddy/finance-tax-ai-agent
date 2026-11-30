import type { Env, FineTaxState, RetrievedChunk } from "../../types";
import { retrieve } from "../../rag/retriever";
import { searchRealtimeTaxData } from "../../tools/geminiSearch";
import { generateEmbeddingVector } from "../../utils/llm";

const EXPANSION: Record<string, string> = {
  tax_calculation: "slab rates rebate 87A standard deduction cess",
  regime_comparison: "115BAC new regime old regime 87A standard deduction 80C 80D slab rates",
  compliance_checklist: "statutory checklist documentation deadlines Section 80-IAC DPIIT Form 16",
};

// Statutory trigger: only retrieve regulatory documents if query requires specific statutory baseline rules
const REQUIRES_STATUTORY_RAG = /\b(section\s*\d+|sec\.?\s*\d+|115bac|87a|80c|80d|80ccd|10\(13a\)|24b|80-iac|54[a-z]?|111a|112a?|slab|slabs|deduction|exemption|rebate|presumptive|44ada?|tds|tcs|pmla|gaar|checklist)\b/i;

// Real-time external search trigger: live market rates, recent budget circulars, startup/unicorn government schemes, real-time instruments
const REQUIRES_REALTIME_SEARCH = /\b(latest|recent|update|circular|notification|press release|news|budget|change|amendment|current|today|cbdt|gst council|unicorn|startup policy|dpiit scheme|market rate|interest rate|repo rate|las interest)\b/i;

/** Node 3: Stage 4 Conditional RAG & Real-Time External Tool Routing */
export function makeResearcher(env: Env) {
  return async (state: FineTaxState): Promise<Partial<FineTaxState>> => {
    const userId = state.userId || "user_default";
    const sessionId = state.sessionId;
    const taskKey = `${userId}:${sessionId}`;

    let embedNeurons = 0;
    let embedTokens = 0;

    // 1. Vectorize Memory Recall: Aggressively recall past decisions & entity states for user_id
    const recalledMemories: string[] = [...(state.longTermMemories || [])];
    try {
      if (env.VECTORIZE) {
        // Query Vectorize if binding is provisioned
        const userQueryVector = await generateEmbeddingVector(env, state.redactedMessage);
        const vecMatches = await env.VECTORIZE.query(userQueryVector, {
          topK: 3,
          namespace: userId,
        });
        if (vecMatches?.matches) {
          for (const m of vecMatches.matches) {
            if (m.metadata?.fact_content) recalledMemories.push(String(m.metadata.fact_content));
          }
        }
      } else {
        // Fallback: Query D1 long_term_memories table
        const d1Rows = await env.DB.prepare(
          `SELECT fact_content FROM long_term_memories WHERE user_id = ? ORDER BY created_at DESC LIMIT 3`
        ).bind(userId).all<{ fact_content: string }>();
        if (d1Rows?.results) {
          for (const row of d1Rows.results) {
            if (row.fact_content && !recalledMemories.includes(row.fact_content)) {
              recalledMemories.push(row.fact_content);
            }
          }
        }
      }
    } catch {
      /* ignore non-blocking memory recall errors */
    }

    // 2. Conditional RAG Gate: Do NOT inject static RAG documents by default
    let retrievedChunks: RetrievedChunk[] = [];
    let retrievalDebug: Record<string, unknown> | undefined = undefined;

    const needsStatutoryRag =
      REQUIRES_STATUTORY_RAG.test(state.redactedMessage) ||
      state.intent === "tax_calculation" ||
      state.intent === "regime_comparison" ||
      state.intent === "compliance_checklist";

    if (needsStatutoryRag) {
      const expansion = state.intent ? (EXPANSION[state.intent] ?? "") : "";
      const gstBoost = /\bgst\b/i.test(state.redactedMessage) ? " IGST CGST SGST" : "";
      const query = `${state.redactedMessage} ${expansion}${gstBoost}`.trim();

      const { chunks, debug } = await retrieve(env, query, { fy: state.fy, jurisdiction: state.jurisdiction, k: 4 });
      retrievedChunks = chunks;
      retrievalDebug = debug;
      embedNeurons += debug.embedNeurons;
      embedTokens += debug.embedTokens;
    }

    // 3. External Search & Real-Time Tool Calling (via Gemini Search Grounding / webSearch)
    let webResults = state.webResults;
    const needsRealtime = REQUIRES_REALTIME_SEARCH.test(state.redactedMessage) || (needsStatutoryRag && retrievedChunks.length === 0);

    if (needsRealtime || !webResults || webResults.length === 0) {
      try {
        const web = await searchRealtimeTaxData(state.redactedMessage, {
          apiKey: env.GEMINI_API_KEY,
          maxResults: 3,
        });
        if (web.results && web.results.length > 0) {
          webResults = web.results;
        }
      } catch {
        /* fail gracefully */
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
          current_stage: "researcher",
          status: "IN_PROGRESS",
          rag_triggered: needsStatutoryRag,
          chunks_count: retrievedChunks.length,
          web_results_count: webResults?.length || 0,
          last_updated: Date.now(),
        }),
        { expirationTtl: 3600 }
      );
    } catch {
      /* ignore */
    }

    return {
      retrieved: retrievedChunks,
      webResults,
      longTermMemories: recalledMemories,
      retrievalDebug,
      neurons: state.neurons + embedNeurons,
      tokens: state.tokens + embedTokens,
    };
  };
}
