import type { Env, FineTaxState } from "../../types";
import { retrieve } from "../../rag/retriever";
import { searchTaxWeb } from "../../tools/webSearch";

const EXPANSION: Record<string, string> = {
  tax_calculation: "slab rates rebate 87A standard deduction cess",
  regime_comparison: "115BAC new regime old regime 87A standard deduction 80C 80D slab rates",
};

const WANTS_REALTIME = /\b(latest|recent|update|circular|notification|press release|news|budget|change|amendment|current|today|cbdt circular|gst council)\b/i;

/** Node 3: Statutory Research Agent (hybrid exact-section + BM25 + dense RRF over D1 + Web Search). */
export function makeResearcher(env: Env) {
  return async (state: FineTaxState): Promise<Partial<FineTaxState>> => {
    const expansion = state.intent ? (EXPANSION[state.intent] ?? "") : "";
    const gstBoost = /\bgst\b/i.test(state.redactedMessage) && state.intent === "tax_calculation" ? " IGST CGST SGST intra-state inter-state" : "";
    const query = `${state.redactedMessage} ${expansion}${gstBoost}`.trim();

    // 1. D1 Hybrid RAG retrieval (Exact + BM25 + Cosine + CRAG)
    const { chunks, cragConfidence, debug } = await retrieve(env, query, { fy: state.fy, jurisdiction: state.jurisdiction, k: 5 });

    // 2. Real-time Web Search trigger if user asks for recent updates/circulars or CRAG confidence is insufficient
    let webResults = state.webResults;
    if (WANTS_REALTIME.test(state.redactedMessage) || chunks.length === 0 || cragConfidence === "INSUFFICIENT") {
      try {
        const web = await searchTaxWeb(state.redactedMessage);
        webResults = web.results;
      } catch {
        /* fail gracefully: statutory chunks remain available */
      }
    }

    return {
      retrieved: chunks,
      webResults,
      retrievalDebug: debug,
      neurons: state.neurons + debug.embedNeurons,
      tokens: state.tokens + debug.embedTokens,
    };
  };
}
