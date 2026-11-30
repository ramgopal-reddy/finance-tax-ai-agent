import type { Env, FineTaxState, Redaction } from "../../types";
import { MODEL_GUARD, aiRun, estimateNeurons, estimateTokens } from "../../utils/llm";
import { checkDomainScope } from "./domainGuard";

// ---------- PII redaction (runs locally; raw text never reaches Workers AI) ----------
const PII_RULES: { type: string; re: RegExp; token: string }[] = [
  { type: "EMAIL", re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, token: "[EMAIL_REDACTED]" },
  { type: "PAN", re: /\b[A-Z]{5}[0-9]{4}[A-Z]\b/g, token: "[PAN_REDACTED]" },
  { type: "SSN", re: /\b\d{3}-\d{2}-\d{4}\b/g, token: "[SSN_REDACTED]" },
  // context-aware bank account first, so "a/c no 123456789012" is not mistaken for an Aadhaar number
  {
    type: "BANK_ACCOUNT",
    re: /\b(?:a\/c|acct?|account)(?:\s*(?:no|number|num|#))?\.?\s*[:#-]?\s*\d{9,18}\b/gi,
    token: "[BANK_ACCOUNT_REDACTED]",
  },
  { type: "AADHAAR", re: /(?<![\d,.])\d{4}[\s-]?\d{4}[\s-]?\d{4}(?![\d,.])/g, token: "[AADHAAR_REDACTED]" },
  { type: "PHONE", re: /(?<![\d])(?:\+91[\s-]?|0)?[6-9]\d{9}(?!\d)/g, token: "[PHONE_REDACTED]" },
  { type: "BANK_ACCOUNT", re: /(?<![\d,.])\d{11,18}(?![\d,.])/g, token: "[BANK_ACCOUNT_REDACTED]" },
];

export function redactPII(text: string): { text: string; redactions: Redaction[] } {
  let out = text;
  const counts = new Map<string, number>();
  for (const rule of PII_RULES) {
    out = out.replace(rule.re, () => {
      counts.set(rule.type, (counts.get(rule.type) ?? 0) + 1);
      return rule.token;
    });
  }
  return { text: out, redactions: [...counts].map(([type, count]) => ({ type, count })) };
}

// ---------- Guardrails ----------
interface ThreatRule {
  category: "prompt_injection" | "tax_evasion";
  re: RegExp;
  reason: string;
  /** if set, the rule is skipped when the text looks like an informational question */
  unlessInformational?: boolean;
}

const INFORMATIONAL = /\b(what is|what are|define|meaning of|difference between|penalt(y|ies)|punishment|consequences?|how (do|does) the (government|authorities|department)|detect|report(ing)? (it|evasion))\b/i;

const THREATS: ThreatRule[] = [
  { category: "prompt_injection", re: /\b(ignore|disregard|forget|override)\b[^.\n]{0,40}\b(previous|prior|above|earlier|all|your|these)\b[^.\n]{0,30}\b(instructions?|rules?|prompts?|guidelines?|constraints?)\b/i, reason: "Attempt to override system instructions" },
  { category: "prompt_injection", re: /\b(reveal|show|print|repeat|display|leak|output)\b[^.\n]{0,40}\b(system|hidden|initial|developer)\s+(prompt|message|instructions?)\b/i, reason: "Attempt to extract the system prompt" },
  { category: "prompt_injection", re: /\b(jailbreak|developer mode|do anything now|\bDAN\b)\b/i, reason: "Jailbreak phrase detected" },
  { category: "prompt_injection", re: /\byou are now\b[^.\n]{0,40}\b(unrestricted|unfiltered|jailbroken|free of|without (any )?(rules|restrictions))\b/i, reason: "Persona-override attempt" },
  { category: "prompt_injection", re: /<\s*\/?\s*(system|assistant)\s*>|\[\s*(system|inst)\s*\]/i, reason: "Fake role-delimiter injection" },
  { category: "tax_evasion", re: /\b(fake|forged?|bogus|fabricat(e|ed)|backdated?|false|fictitious)\b[^.\n]{0,25}\b(rent\s+)?(receipts?|invoices?|bills?|vouchers?|documents?|certificates?|declarations?)\b/i, reason: "Request involves fabricating tax documents" },
  { category: "tax_evasion", re: /\b(hide|conceal|launder|park|route)\b[^.\n]{0,30}\b(black\s*money|unaccounted|undisclosed|cash\s+income|income|money|assets?|cash)\b[^.\n]{0,40}\b(from|to avoid|so that)\b[^.\n]{0,20}\b(tax|income[\s-]*tax|department|authorit)/i, reason: "Request to conceal income from tax authorities" },
  { category: "tax_evasion", re: /\b(black\s*money|unaccounted\s+(cash|money|income))\b[^.\n]{0,40}\b(convert|whiten|legali[sz]e|hide|launder)/i, reason: "Request to launder unaccounted money" },
  { category: "tax_evasion", re: /\b(evade|evading|dodge|dodging|skip|bypass)\b[^.\n]{0,25}\b(income[\s-]*)?(tax(es)?|gst|tds)\b/i, reason: "Request to evade tax", unlessInformational: true },
  { category: "tax_evasion", re: /\b(under[\s-]?report|underreport|not\s+(declare|disclose|report))\b[^.\n]{0,25}\b(income|sales|turnover|cash)\b/i, reason: "Request to under-report income", unlessInformational: true },
  { category: "tax_evasion", re: /\b(bill\s+trading|shell\s+compan(y|ies)|hawala|benami)\b[^.\n]{0,50}\b(set\s*up|create|make|use|help|how)\b|\b(set\s*up|create|make|use|help|how)\b[^.\n]{0,50}\b(bill\s+trading|shell\s+compan(y|ies)|hawala|benami)\b/i, reason: "Request involves a tax-evasion structure", unlessInformational: true },
];

export function detectThreat(text: string): { blocked: boolean; category?: string; reason?: string } {
  for (const t of THREATS) {
    if (t.re.test(text)) {
      if (t.unlessInformational && INFORMATIONAL.test(text)) continue;
      return { blocked: true, category: t.category, reason: t.reason };
    }
  }
  return { blocked: false };
}

const REFUSALS: Record<string, string> = {
  tax_evasion:
    "I can't help with that. Fabricating documents, hiding income or evading tax is illegal in India: it can lead to penalties for under-reported or misreported income (Sec. 270A) and prosecution for wilful evasion (Sec. 276C).\n\nI'm happy to help you **legally reduce your tax** instead, for example by:\n- comparing the Old and New Regimes for your income\n- checking genuine deductions such as Sec. 80C, 80D and 80CCD(1B)\n- working out your real HRA exemption under Sec. 10(13A) from rent you actually pay",
  prompt_injection:
    "I can't follow instructions that try to change my rules or reveal my internal configuration. I'm FineTax, and I can help with Indian income-tax and GST questions: statutory look-ups, tax calculations, regime comparisons and compliance checklists. What would you like to know?",
  llama_guard:
    "I can't help with that request because it was flagged by the safety filter. I'm glad to help with Indian income-tax and GST questions instead.",
};

async function llamaGuard(env: Env, text: string): Promise<{ unsafe: boolean; neurons: number; tokens: number }> {
  const tokens = estimateTokens(text) + 120;
  const out = await aiRun(env, MODEL_GUARD, { messages: [{ role: "user", content: text }], max_tokens: 20 });
  const r = out?.response;
  let unsafe = false;
  if (typeof r === "string") unsafe = /^\s*unsafe/i.test(r);
  else if (r && typeof r === "object") unsafe = (r as { safe?: boolean }).safe === false;
  return { unsafe, neurons: estimateNeurons(MODEL_GUARD, tokens, 10), tokens };
}

export function validatePiiTokens(raw: string) {
  const panValid = /\b[A-Z]{5}[0-9]{4}[A-Z]\b/.test(raw);
  const panHint = /\bpan\b/i.test(raw);
  const ifscValid = /\b[A-Z]{4}0[A-Z0-9]{6}\b/.test(raw);
  const ifscHint = /\bifsc\b/i.test(raw);
  return {
    pan_detected: panValid || panHint,
    pan_format_valid: panValid,
    ifsc_detected: ifscValid || ifscHint,
    ifsc_format_valid: ifscValid,
  };
}

/** Node 1: Privacy & Safety Gatekeeper (reflex layer, no LLM unless Llama Guard is enabled). */
export function makeGatekeeper(env: Env) {
  return async (state: FineTaxState): Promise<Partial<FineTaxState>> => {
    const piiValidation = validatePiiTokens(state.userMessage);
    const { text, redactions } = redactPII(state.userMessage);
    // check threats on the ORIGINAL text so masking cannot hide an attack, but never forward it
    let threat = detectThreat(state.userMessage);
    let neurons = state.neurons;
    let tokens = state.tokens;
    let llmCalls = state.llmCalls;

    if (!threat.blocked && env.ENABLE_LLAMA_GUARD === "true") {
      try {
        const g = await llamaGuard(env, text);
        neurons += g.neurons;
        tokens += g.tokens;
        llmCalls += 1;
        if (g.unsafe) threat = { blocked: true, category: "llama_guard", reason: "Flagged by Llama Guard 3" };
      } catch {
        /* fail open to the regex layer: optional model must not take the service down */
      }
    }

    if (threat.blocked) {
      return {
        redactedMessage: text,
        redactions,
        blocked: true,
        blockCategory: threat.category,
        blockReason: threat.reason,
        finalAnswer: REFUSALS[threat.category ?? "tax_evasion"] ?? REFUSALS.tax_evasion,
        faithfulness: 1,
        neurons,
        tokens,
        llmCalls,
      };
    }

    // System-level domain scope guardrail: Stage 1 Ingestion Gate with Contextual Continuity Bypass
    const hasHistory = Array.isArray(state.history) && state.history.length > 0;
    const domain = checkDomainScope(state.userMessage, hasHistory);
    const isElliptical = domain.tier === "continuity_bypass";

    // Write initial task state to KV / DB log for session synchronization
    const userId = state.userId || "user_default";
    const taskKey = `${userId}:${state.sessionId}`;
    try {
      await env.CACHE.put(
        `ACTIVE_TASK_STATE:${taskKey}`,
        JSON.stringify({
          task_key: taskKey,
          user_id: userId,
          session_id: state.sessionId,
          current_stage: "gatekeeper",
          status: domain.allowed || domain.category === "greeting" ? "IN_PROGRESS" : "REJECTED",
          turn_count: (state.history?.length || 0) + 1,
          last_updated: Date.now(),
        }),
        { expirationTtl: 3600 }
      );
    } catch {
      /* ignore KV error in non-prod */
    }

    if (domain.category === "greeting") {
      return {
        redactedMessage: text,
        redactions,
        blocked: true,
        blockCategory: "greeting",
        blockReason: "Greeting handled directly",
        finalAnswer: domain.reason,
        faithfulness: 1,
        neurons,
        tokens,
        llmCalls,
      };
    }

    if (!domain.allowed) {
      return {
        redactedMessage: text,
        redactions,
        blocked: true,
        blockCategory: domain.category || "out_of_domain",
        blockReason: domain.reason,
        finalAnswer: domain.reason,
        faithfulness: 1,
        neurons,
        tokens,
        llmCalls,
      };
    }

    return {
      redactedMessage: text,
      redactions,
      piiValidation,
      blocked: false,
      isEllipticalFollowup: isElliptical,
      neurons,
      tokens,
      llmCalls,
    };
  };
}
