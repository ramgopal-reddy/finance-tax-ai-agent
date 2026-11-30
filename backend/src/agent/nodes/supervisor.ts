import type { Env, FineTaxState, Intent, PlanStep } from "../../types";
import { SafeCache, faqKey } from "../../utils/cache";
import { chat, parseJsonLoose } from "../../utils/llm";

export const INTENTS: Intent[] = ["statutory_qa", "tax_calculation", "regime_comparison", "compliance_checklist"];

const HAS_AMOUNT = /(₹|rs\.?|inr)\s*\d|\d[\d,]*\s*(lakh|lac|crore|cr\b|k\b|l\b)|\b\d{5,}\b/i;

/** Rule-based classifier (free). Returns null confidence when nothing matches clearly. */
export function classifyHeuristic(text: string): { intent: Intent; confidence: number } {
  const t = text.toLowerCase();
  const amount = HAS_AMOUNT.test(text);
  if (/\b(compare|comparison|versus|vs\.?|which (regime|one|is better)|old or new|new or old|better regime|switch (to|regime))\b/.test(t) && (amount || /regime/.test(t)))
    return { intent: "regime_comparison", confidence: amount ? 0.95 : 0.8 };
  if (/\b(calculate|compute|work out|how much (income )?tax|my tax|tax (on|payable|liability)|gst liability|liability on|what would i pay|what will i pay)\b/.test(t) && amount)
    return { intent: "tax_calculation", confidence: 0.92 };
  if (amount && /\b(tax|regime|gst)\b/.test(t) && !/^\s*(what|which|when|who|why|does|is|are|can|how)\b/.test(t))
    return { intent: "tax_calculation", confidence: 0.8 };
  if (/\b(checklist|documents? (required|needed)|steps? (to|for)|how (do|can|to) (i )?(register|file|apply|opt)|eligib|compliance|deadline|due date|what (do|should) i (need|file))\b/.test(t))
    return { intent: "compliance_checklist", confidence: 0.85 };
  if (/\b(what|which|when|who|does|is|are|limit|rate|section|sec\.?|rebate|deduction|exemption|threshold|allowed|applicable)\b/.test(t))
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

/** Node 2: Supervisor / Planner (intent classification, plan, KV cache lookup). */
export function makeSupervisor(env: Env) {
  return async (state: FineTaxState): Promise<Partial<FineTaxState>> => {
    let { intent, confidence } = classifyHeuristic(state.redactedMessage);
    let neurons = state.neurons;
    let tokens = state.tokens;
    let llmCalls = state.llmCalls;

    // follow-up on a remembered scenario, e.g. "what if I put 50k in NPS 80CCD(1B)?"
    const isFollowUp =
      !!state.prior?.gross_income &&
      /\b(what if|suppose|instead|add|increase|invest|claim)\b/i.test(state.redactedMessage) &&
      /\b(80c|80d|80ccd|nps|hra|regime|tax)\b/i.test(state.redactedMessage);
    if (isFollowUp) {
      intent = "regime_comparison";
      confidence = 0.75;
    }

    if (confidence < 0.6) {
      try {
        const r = await chat(
          env,
          [
            {
              role: "system",
              content:
                'Classify the Indian tax question. Reply with JSON only: {"intent":"statutory_qa|tax_calculation|regime_comparison|compliance_checklist"}.',
            },
            { role: "user", content: state.redactedMessage.slice(0, 500) },
          ],
          { maxTokens: 30, temperature: 0 },
        );
        neurons += r.neurons;
        tokens += r.inTokens + r.outTokens;
        llmCalls += 1;
        const parsed = parseJsonLoose<{ intent?: string }>(r.text);
        if (parsed?.intent && (INTENTS as string[]).includes(parsed.intent)) {
          intent = parsed.intent as Intent;
          confidence = 0.7;
        }
      } catch {
        /* keep heuristic result */
      }
    }

    const base: Partial<FineTaxState> = { intent, intentConfidence: confidence, plan: planFor(intent), neurons, tokens, llmCalls };
    const probe = { intent, redactions: state.redactions, redactedMessage: state.redactedMessage };
    if (isCacheable(probe)) {
      const key = await faqKey(state.redactedMessage, state.fy, state.jurisdiction);
      const hit = await new SafeCache(env).getJSON<CachedAnswer>(key);
      if (hit?.answer) {
        return { ...base, cacheHit: true, finalAnswer: hit.answer, citations: hit.citations, faithfulness: hit.faithfulness, plan: [] };
      }
    }
    return base;
  };
}
