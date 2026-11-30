import type { Env, FineTaxState, ToolCall } from "../../types";
import { chat } from "../../utils/llm";
import { SafeCache, faqKey } from "../../utils/cache";
import { inr } from "../../tools/taxCalculator";
import { isCacheable } from "./supervisor";
import { summariseCalls } from "./calculator";

export const BYPASS = "[bypass-audit]";
const PASS_THRESHOLD = 0.8;
export const DISCLAIMER = "\n\n### 5. Statutory Disclaimer\n_Informational and educational analysis only. This does not constitute legal or chartered accountancy tax advice. Verify figures against official Income-tax Act provisions or consult a licensed tax professional._";

// ---------- citation handling ----------
const norm = (s: string) => s.toUpperCase().replace(/\s+/g, "");

export function extractCitationIds(text: string): { bracketed: string[]; all: string[] } {
  const bracketed: string[] = [];
  for (const m of text.matchAll(/\[\s*Sec(?:tion)?s?\.?\s*([^\]]+?)\s*\]/gi)) {
    for (const part of m[1].split(/\s*(?:,|&|\band\b)\s*/i)) if (part.trim()) bracketed.push(part.trim());
  }
  const bare: string[] = [];
  for (const m of text.matchAll(/\b(?:section|sec\.?)\s*((?:CGST-|IGST-)?\d+[A-Za-z]*(?:\([0-9A-Za-z]+\))*)/gi)) bare.push(m[1]);
  return { bracketed, all: [...new Set([...bracketed, ...bare].map((x) => x.trim()))] };
}

export function isValidCitation(mention: string, retrievedIds: string[]): boolean {
  const m = norm(mention);
  return retrievedIds.some((raw) => {
    const id = norm(raw);
    return id === m || id.endsWith("-" + m) || m.startsWith(id + "(") || id.startsWith(m + "(");
  });
}

// ---------- arithmetic consistency ----------
function keyFigures(calls: ToolCall[]): number[] {
  const out: number[] = [];
  for (const c of calls.filter((x) => x.ok)) {
    const o = c.observation as any;
    if (c.tool === "compare_tax_regimes") {
      out.push(o.new_regime.total_tax, o.old_regime.total_tax);
      if (o.savings > 0) out.push(o.savings);
    } else if (c.tool === "calculate_gst_liability") {
      out.push(o.total_gst);
    } else if (c.tool === "calculate_hra_exemption") {
      out.push(o.hra_exempt);
    } else if (c.tool === "calculate_home_loan") {
      if (o.monthly_emi) out.push(o.monthly_emi);
      if (o.total_interest) out.push(o.total_interest);
      if (o.total_payment) out.push(o.total_payment);
    } else {
      if (o.total_tax !== undefined) out.push(o.total_tax);
      if (o.taxable_income > 0) out.push(o.taxable_income);
      if (o.rebate_87a > 0) out.push(o.rebate_87a);
    }
  }
  return [...new Set(out)];
}

function figurePresent(answer: string, n: number): boolean {
  if (n === 0) return /(₹\s?0(?![\d,])|\bnil\b|\bzero\b|\bno (income )?tax\b)/i.test(answer);
  const digits = answer.replace(/(?<=\d),(?=\d)/g, "");
  return digits.includes(String(Math.round(n)));
}

export function scoreDraft(state: FineTaxState, draft: string) {
  const ids = [...new Set(state.retrieved.map((c) => c.section_id))];
  const { all } = extractCitationIds(draft);
  const invalid = all.filter((c) => !isValidCitation(c, ids));
  const valid = all.filter((c) => isValidCitation(c, ids));
  const isCalc = state.intent === "tax_calculation" || state.intent === "regime_comparison";
  let citation: number;
  if (all.length) {
    citation = valid.length / all.length;
    // Penalize invalid/hallucinated citations to drive hallucination rate down
    if (invalid.length > 0) {
      citation = Math.max(0, citation - 0.25 * invalid.length);
    }
  } else if (!ids.length) {
    citation = 0.8;
  } else {
    citation = isCalc ? 0.75 : 0.4;
  }

  const figs = keyFigures(state.toolCalls);
  const missing = figs.filter((f) => !figurePresent(draft, f));
  const arithmetic = figs.length ? (figs.length - missing.length) / figs.length : 1;
  const faithfulness = Math.round((0.5 * citation + 0.5 * arithmetic) * 100) / 100;
  return { faithfulness, citation, arithmetic, invalid, valid, missing };
}

// ---------- deterministic computation block (math the LLM can never get wrong) ----------
export function computationBlock(calls: ToolCall[]): string {
  const parts: string[] = [];
  for (const c of calls.filter((x) => x.ok)) {
    const o = c.observation as any;
    if (c.tool === "compare_tax_regimes") {
      const n = o.new_regime;
      const d = o.old_regime;
      parts.push(
        `| Parameter | New Regime (Sec. 115BAC) | Old Regime (Regular) |\n|---|---:|---:|\n| Taxable income | ${inr(n.taxable_income)} | ${inr(d.taxable_income)} |\n| Slab tax | ${inr(n.slab_tax)} | ${inr(d.slab_tax)} |\n| Sec. 87A rebate / relief | ${inr(n.rebate_87a + n.marginal_relief)} | ${inr(d.rebate_87a + d.marginal_relief)} |\n| Cess (4%) | ${inr(n.cess)} | ${inr(d.cess)} |\n| **Total tax** | **${inr(n.total_tax)}** | **${inr(d.total_tax)}** |\n\n**Recommendation: ${o.better_regime === "new" ? "New" : "Old"} Tax Regime is cheaper by ${inr(o.savings)}.**`,
      );
    } else if (c.tool === "calculate_gst_liability") {
      parts.push(`- Turnover ${inr(o.turnover)} at ${o.gst_rate_pct}% → **GST ${inr(o.total_gst)}**` + (o.is_interstate ? ` (IGST ${inr(o.igst)})` : ` (CGST ${inr(o.cgst)} + SGST ${inr(o.sgst)})`));
    } else if (c.tool === "calculate_hra_exemption") {
      parts.push(`- HRA exempt **${inr(o.hra_exempt)}**, taxable HRA ${inr(o.taxable_hra)}`);
    } else if (c.tool === "calculate_home_loan") {
      parts.push(
        `| Metric | Value |\n|---|---:|\n| Loan Principal | ${inr(o.principal)} |\n| Interest Rate | ${o.annual_interest_rate}% |\n| Tenure | ${o.tenure_years} years (${o.tenure_months} months) |\n| **Monthly EMI** | **${inr(o.monthly_emi)}** |\n| Total Interest | ${inr(o.total_interest)} |\n| Total Payment | ${inr(o.total_payment)} |`,
      );
    } else {
      parts.push(
        `- ${o.regime === "new" ? "New" : "Old"} Regime: taxable income ${inr(o.taxable_income)}, slab tax ${inr(o.slab_tax)}, Sec. 87A rebate ${inr(o.rebate_87a)}${o.marginal_relief ? `, marginal relief ${inr(o.marginal_relief)}` : ""}, cess ${inr(o.cess)} → **total tax ${inr(o.total_tax)}**`,
      );
    }
  }
  const warn = [...new Set(calls.filter((x) => x.ok).flatMap((x) => ((x.observation as any)?.warnings ?? (x.observation as any)?.new_regime?.warnings ?? []) as string[]))];
  return parts.length ? `${parts.join("\n\n")}${warn.length ? `\n\n_Note: ${warn.join(" ")}_` : ""}` : "";
}

// ---------- Standardized 5-Part Response Schema Enforcer (Decoupled Stage B) ----------
export function ensureFivePartSchema(draft: string, state: FineTaxState, validIds: string[]): string {
  const okCalls = state.toolCalls.filter((c) => c.ok);
  const comp = okCalls.length ? computationBlock(state.toolCalls) : "No numerical computation required for this statutory query.";

  if (draft.includes("### 1. Executive Verdict")) {
    let result = draft;
    // Embed authoritative computation in Part 3
    if (okCalls.length && !result.includes("| Taxable income |") && !result.includes("| Monthly EMI |") && !result.includes("Turnover ₹")) {
      if (result.includes("### 3. Authoritative Computation (Deterministic Engine)")) {
        result = result.replace(
          /### 3\. Authoritative Computation \(Deterministic Engine\)[\s\S]*?(?=### 4\. Compliance|$)/,
          `### 3. Authoritative Computation (Deterministic Engine)\n\n${comp}\n\n`,
        );
      }
    }
    // Ensure Part 5 Disclaimer
    if (!result.includes("### 5. Statutory Disclaimer")) {
      result = `${result.trim()}${DISCLAIMER}`;
    }
    return result;
  }

  // Decoupled Format Pass: convert free-form draft into strict 5-part structure
  const paragraphs = draft.split(/\n\n+/).map((p) => p.trim()).filter(Boolean);
  const firstPara = paragraphs[0] || "Statutory inquiry evaluated against current Finance Act provisions.";
  const remaining = paragraphs.slice(1).join("\n\n");

  const provisoMatrix = validIds.length
    ? `| Section ID | Applicability & Statutory Conditions |\n|---|---|\n` +
      validIds.map((id) => `| **[Sec. ${id}]** | Statutory provisions and threshold limits for FY ${state.fy}. |`).join("\n")
    : remaining || "Provisions evaluated based on retrieved Income-tax Act / GST statutes.";

  const checklist = `- [x] Evaluated applicable tax provisions and slabs for FY ${state.fy}.\n- [ ] Retain computation worksheets and investment receipts for assessment under Section 143(1).\n- [ ] Ensure timely return filing before statutory due date under Section 139(1).`;

  return [
    `### 1. Executive Verdict & Applicability`,
    firstPara,
    ``,
    `### 2. Statutory Citation & Proviso Matrix`,
    provisoMatrix,
    ``,
    `### 3. Authoritative Computation (Deterministic Engine)`,
    comp,
    ``,
    `### 4. Compliance & Risk Checklist`,
    checklist,
    ``,
    DISCLAIMER.trim(),
  ].join("\n");
}

// ---------- synthesizer ----------
const FORMAT_HINT: Record<string, string> = {
  statutory_qa: "Answer directly, cite key conditions and provisos from the statutes.",
  compliance_checklist: "Provide actionable compliance steps and risk checks.",
  tax_calculation: "Summarise the computed tax outcome and mention rebate, standard deduction, and cess rules.",
  regime_comparison: "State clearly which regime is cheaper and by how much based on tool results.",
};

function contextBlock(state: FineTaxState): string {
  if (!state.retrieved.length) return "(no statutes retrieved)";
  return state.retrieved
    .map((c) => `<source id="${c.section_id}">[Sec. ${c.section_id}] ${c.heading_path.split(" > ")[0]}: ${c.text.slice(0, 650)}</source>`)
    .join("\n\n");
}

export function makeSynthesizer(env: Env) {
  return async (state: FineTaxState): Promise<Partial<FineTaxState>> => {
    const isCalc = state.intent === "tax_calculation" || state.intent === "regime_comparison";
    const okCalls = state.toolCalls.filter((c) => c.ok);

    if (isCalc && !okCalls.length) {
      const failed = state.toolCalls.find((c) => !c.ok);
      const msg = failed
        ? `I couldn't run the calculation because the inputs were not valid (${failed.error}). Please restate your annual income and any deductions.`
        : state.intent === "regime_comparison"
          ? "To compare the two regimes I need your **annual gross income** (e.g. ₹14,50,000) and, if any, your Sec. 80C, 80D, 80CCD(1B) and HRA figures. Please share them and I'll run the numbers."
          : "To calculate your tax I need your **annual gross income** (or turnover for GST), and whether you are salaried. Please share the amount, for example \"salary ₹12,00,000\".";
      return { draft: msg, auditNotes: [...state.auditNotes, BYPASS] };
    }
    if (!state.retrieved.length && !okCalls.length) {
      return {
        draft: "The statutory knowledge base is empty or nothing relevant was found. Click **Seed Knowledge Base** in the top bar (one time) and ask again.",
        auditNotes: [...state.auditNotes, BYPASS],
      };
    }

    const system = `You are FineTax, an authoritative Indian income-tax and GST legal assistant for FY ${state.fy}.
Core Directives to eliminate hallucinations:
1. STRICT NEGATIVE GROUNDING: Use ONLY the statutory facts in STATUTES and numerical figures in TOOL RESULTS.
2. CITATION ANCHORING: Every statutory claim must be cited inline as [Sec. X], strictly using section IDs from the <source id="X"> tags of STATUTES. Never cite sections not provided.
3. DETERMINISTIC FIGURES: Copy all rupee numbers directly from TOOL RESULTS; never calculate or invent numbers yourself.
4. Answer the user's conceptual or statutory question authoritatively using the retrieved STATUTES. When the user asks about a financial asset, concept, or vehicle (e.g. stocks, equity, trusts, money laundering), explain what it is and detail its statutory tax/legal treatment using the provided citations. Only output "INSUFFICIENT_EVIDENCE" if the question requires a specific statutory rule that is completely absent from the context.
5. STANDARDIZED 5-PART STRUCTURE: You MUST format your response into these exact 5 markdown sections:
### 1. Executive Verdict & Applicability
(Direct answer in 1-2 clear sentences stating applicability, recommended regime, or tax outcome)
### 2. Statutory Citation & Proviso Matrix
(Cite the exact applicable [Sec. X] with their conditions and provisos from the provided statutes)
### 3. Authoritative Computation (Deterministic Engine)
(Summarise the mathematical findings from TOOL RESULTS; if no calculation was required, state "No numerical computation required for this statutory query.")
### 4. Compliance & Risk Checklist
(2-3 actionable checklist items formatted with - [x] or - [ ])
### 5. Statutory Disclaimer
(Note the informational nature of the analysis)
Be concise, authoritative, and strictly factual. ${FORMAT_HINT[state.intent ?? "statutory_qa"] ?? ""}`;

    const recent = state.history.slice(-4).map((m) => `${m.role}: ${m.content.slice(0, 200)}`).join("\n");
    const toolText = okCalls.length ? summariseCalls(state.toolCalls) : "(none)";
    let user = `${recent ? `RECENT CONVERSATION:\n${recent}\n\n` : ""}STATUTES:\n${contextBlock(state)}\n\nTOOL RESULTS:\n${toolText}\n\nQUESTION: ${state.redactedMessage}`;
    if (state.critique && state.draft) {
      user += `\n\nPREVIOUS DRAFT:\n${state.draft}\n\nFIX THESE PROBLEMS AND REWRITE:\n${state.critique}`;
    }

    const r = await chat(env, [{ role: "system", content: system }, { role: "user", content: user }], { maxTokens: 650, temperature: 0.1 });
    return {
      draft: r.text,
      prevDraft: state.critique ? state.draft : undefined,
      prevScore: state.critique ? state.faithfulness : undefined,
      neurons: state.neurons + r.neurons,
      tokens: state.tokens + r.inTokens + r.outTokens,
      llmCalls: state.llmCalls + 1,
    };
  };
}

// ---------- auditor (critic + explainability) ----------
export function makeAuditor(env: Env) {
  return async (state: FineTaxState): Promise<Partial<FineTaxState>> => {
    let draft = state.draft ?? "";
    const notes = [...state.auditNotes];
    const ids = [...new Set(state.retrieved.map((c) => c.section_id))];
    const bypass = notes.includes(BYPASS);
    const isCalc = state.intent === "tax_calculation" || state.intent === "regime_comparison";

    let s = scoreDraft(state, draft);
    // on the revision pass, keep whichever draft scored higher (the reward signal)
    if (state.revisionCount > 0 && state.prevDraft !== undefined && state.prevScore !== undefined && state.prevScore > s.faithfulness) {
      notes.push(`Revision scored ${s.faithfulness} < original ${state.prevScore}; kept the original draft.`);
      draft = state.prevDraft;
      s = scoreDraft(state, draft);
    }

    if (!bypass && s.faithfulness < PASS_THRESHOLD && state.revisionCount < 1) {
      const issues: string[] = [];
      if (s.invalid.length) issues.push(`These section references are NOT in the STATUTES and must be removed or replaced: ${s.invalid.join(", ")}. Valid ids: ${ids.join(", ") || "none"}.`);
      if (s.valid.length === 0 && ids.length) issues.push(`Cite the relevant statutes inline like [Sec. ${ids[0]}].`);
      if (s.missing.length) issues.push(`Include these exact tool figures: ${s.missing.map((m) => inr(m)).join(", ")}.`);
      notes.push(`Auditor score ${s.faithfulness} < ${PASS_THRESHOLD}: requesting one corrective pass (${issues.length} issue(s)).`);
      return {
        needsRevision: true,
        critique: issues.join("\n") || "Ground every claim in the provided statutes and cite them.",
        revisionCount: state.revisionCount + 1,
        faithfulness: s.faithfulness,
        auditNotes: notes,
      };
    }

    // finalise: strip any citation that is not grounded in retrieved statutes
    let final = draft;
    if (!bypass) {
      for (const bad of s.invalid) {
        const esc = bad.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        final = final.replace(new RegExp(`\\[\\s*Sec(?:tion)?s?\\.?\\s*${esc}\\s*\\]`, "gi"), "");
        final = final.replace(new RegExp(`\\b(?:section|sec\\.?)\\s*${esc}\\b`, "gi"), "");
      }
      if (s.invalid.length) notes.push(`Removed ungrounded citation(s): ${s.invalid.join(", ")}.`);
      notes.push(`Faithfulness ${s.faithfulness} (citations ${s.citation.toFixed(2)}, arithmetic ${s.arithmetic.toFixed(2)}).`);
      if (isCalc && s.missing.length) notes.push("Prose omitted some tool figures; the deterministic computation block is authoritative.");
    }

    const citations = [...new Set(state.retrieved.map((c) => c.section_id))].filter((id) => s.valid.some((v) => isValidCitation(v, [id])));
    const faithfulness = bypass ? 1 : s.faithfulness;

    // Enforce standardized 5-part schema on final answer
    if (!bypass) {
      final = ensureFivePartSchema(final, state, citations);
    }

    if (!bypass && faithfulness >= PASS_THRESHOLD && isCacheable(state) && !state.cacheHit && !final.includes("INSUFFICIENT_EVIDENCE")) {
      const key = await faqKey(state.redactedMessage, state.fy, state.jurisdiction);
      await new SafeCache(env).putJSON(key, { answer: final, citations, faithfulness }, 6 * 3600);
    }

    return { needsRevision: false, finalAnswer: final, citations, faithfulness, auditNotes: notes };
  };
}
