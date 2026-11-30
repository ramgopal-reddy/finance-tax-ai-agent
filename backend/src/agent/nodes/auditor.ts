import type { Env, FineTaxState, ToolCall } from "../../types";
import { MODEL_LARGE_REASONING, MODEL_SMALL_FAST, chatWithModel } from "../../utils/llm";
import { SafeCache, faqKey } from "../../utils/cache";
import { inr } from "../../tools/taxCalculator";
import { isCacheable } from "./supervisor";
import { summariseCalls } from "./calculator";

export const BYPASS = "[bypass-audit]";
const PASS_THRESHOLD = 0.75;
export const DISCLAIMER = "\n\n### Statutory Disclaimer\n_Informational and educational financial analysis only. This does not constitute legal, chartered accountancy, or certified investment advice. Verify provisions against official Income-tax Act statutes, CBDT circulars, or consult a licensed tax professional._";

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
    if (invalid.length > 0) {
      citation = Math.max(0, citation - 0.2 * invalid.length);
    }
  } else if (!ids.length) {
    citation = 0.85;
  } else {
    citation = isCalc ? 0.75 : 0.6;
  }

  const figs = keyFigures(state.toolCalls);
  const missing = figs.filter((f) => !figurePresent(draft, f));
  const arithmetic = figs.length ? (figs.length - missing.length) / figs.length : 1;
  const faithfulness = Math.round((0.4 * citation + 0.6 * arithmetic) * 100) / 100;
  return { faithfulness, citation, arithmetic, invalid, valid, missing };
}

// ---------- deterministic computation block ----------
export function computationBlock(calls: ToolCall[]): string {
  const parts: string[] = [];
  for (const c of calls.filter((x) => x.ok)) {
    const o = c.observation as any;
    if (c.tool === "compare_tax_regimes") {
      const n = o.new_regime;
      const d = o.old_regime;
      parts.push(
        `| Parameter | New Regime (Sec. 115BAC) | Old Regime (Itemized Deductions) |\n|---|---:|---:|\n| Gross Total Income | ${inr(n.gross_income || n.taxable_income + 75000)} | ${inr(d.gross_income || d.taxable_income + 50000)} |\n| Standard Deduction | ₹75,000 | ₹50,000 |\n| Net Taxable income | ${inr(n.taxable_income)} | ${inr(d.taxable_income)} |\n| Base Slab Tax | ${inr(n.slab_tax)} | ${inr(d.slab_tax)} |\n| Sec. 87A rebate / relief | ${inr(n.rebate_87a + n.marginal_relief)} | ${inr(d.rebate_87a + d.marginal_relief)} |\n| Cess (4%) | ${inr(n.cess)} | ${inr(d.cess)} |\n| **Total Annual Tax** | **${inr(n.total_tax)}** | **${inr(d.total_tax)}** |\n\n> **Optimal Recommendation**: The **${o.better_regime === "new" ? "New Concessional Regime" : "Old Tax Regime"}** delivers superior tax efficiency, saving **${inr(o.savings)}** annually.`,
      );
    } else if (c.tool === "calculate_gst_liability") {
      parts.push(`- Turnover ${inr(o.turnover)} at ${o.gst_rate_pct}% → **GST ${inr(o.total_gst)}**` + (o.is_interstate ? ` (IGST ${inr(o.igst)})` : ` (CGST ${inr(o.cgst)} + SGST ${inr(o.sgst)})`));
    } else if (c.tool === "calculate_hra_exemption") {
      parts.push(`- HRA exemption: **${inr(o.hra_exempt)}**, Taxable HRA: ${inr(o.taxable_hra)}`);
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

function contextBlock(state: FineTaxState): string {
  if (!state.retrieved.length) return "(No statutory baseline constraints; explore strategic recommendations freely)";
  return state.retrieved
    .map((c) => `<statutory_baseline id="${c.section_id}">[Sec. ${c.section_id}] ${c.heading_path.split(" > ")[0]}: ${c.text.slice(0, 600)}</statutory_baseline>`)
    .join("\n\n");
}

function webResultsBlock(state: FineTaxState): string {
  if (!state.webResults || !state.webResults.length) return "";
  return "\nREAL-TIME GROUNDING INTELLIGENCE (Gemini / External):\n" +
    state.webResults
      .map((w) => `- ${w.title}: ${w.snippet} (Source: ${w.source || w.url})`)
      .join("\n");
}

function memoriesBlock(state: FineTaxState): string {
  if (!state.longTermMemories || !state.longTermMemories.length) return "";
  return "\nRECALLED USER MEMORIES & HISTORICAL DECISIONS:\n" +
    state.longTermMemories.map((m) => `- ${m}`).join("\n");
}

// ---------- Standardized 5-Part Response Schema Enforcer ----------
export function ensureFivePartSchema(draft: string, state: FineTaxState, validIds: string[]): string {
  const okCalls = state.toolCalls.filter((c) => c.ok);
  const comp = okCalls.length ? computationBlock(state.toolCalls) : "No numerical computation required for this statutory query.";

  if (draft.includes("### 1. Executive Verdict")) {
    let result = draft;
    if (okCalls.length && !result.includes("| Taxable income |") && !result.includes("| Monthly EMI |") && !result.includes("Turnover ₹") && !result.includes("| Parameter |")) {
      if (result.includes("### 3. Authoritative Computation (Deterministic Engine)")) {
        result = result.replace(
          /### 3\. Authoritative Computation \(Deterministic Engine\)[\s\S]*?(?=### 4\. Compliance|$)/,
          `### 3. Authoritative Computation (Deterministic Engine)\n\n${comp}\n\n`,
        );
      }
    }
    if (!result.includes("Statutory Disclaimer")) {
      result = `${result.trim()}${DISCLAIMER}`;
    }
    return result;
  }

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

/** Stage 5: Multi-Model Advisory Reasoning & Synthesis (Primary: Llama 3.3 70B / Qwen 32B with Gemini Search Grounding) */
export function makeSynthesizer(env: Env) {
  return async (state: FineTaxState): Promise<Partial<FineTaxState>> => {
    const isCalc = state.intent === "tax_calculation" || state.intent === "regime_comparison";
    const okCalls = state.toolCalls.filter((c) => c.ok);
    const failedCall = state.toolCalls.find((c) => !c.ok);

    // If calculation tools were explicitly invoked and failed with an error, report the error
    if (isCalc && failedCall) {
      const msg = `I could not run the calculation because the inputs were not valid (${failedCall.error}). Please restate your annual compensation/income and any planned deductions.`;
      return { draft: msg, auditNotes: [...state.auditNotes, BYPASS] };
    }

    const entityType = state.entityType || "Salaried/Package Employee";
    const compensationTier = state.compensationTier || "10L-20L";
    const formattingPref = state.responseStyle?.formatting || "bulleted_breakdowns";

    const systemPrompt = `# SYSTEM ROLE: FINETAX AUTONOMOUS FINANCIAL ADVISORY & STATUTORY STRATEGIST
You are FineTax AI, an elite Financial Strategist, Corporate/Startup Tax Specialist, and Institutional Wealth Advisor for Indian Jurisprudence (FY ${state.fy} / AY 2026-27).

## USER ENTITY CONTEXT:
- Detected Entity: ${entityType}
- Compensation/Revenue Tier: ${compensationTier}
- Formatting Preference: ${formattingPref}

## CORE ADVISORY DIRECTIVES:
1. UPDATED NEW TAX REGIME DEFAULT (AY 2026-27): Base all individual tax calculations and filing guidance on the Updated New Tax Regime (0-4L: 0%, 4-8L: 5%, 8-12L: 10%, 12-16L: 15%, 16-20L: 20%, 20-24L: 25%, >24L: 30%; ₹75,000 standard deduction; Section 87A full rebate up to ₹12,00,000 normal taxable income + Marginal Relief; Sec 80CCD(2) up to 14%; Sec 57(iia) up to ₹25,000). Do NOT compare Old vs New Regime unless the user explicitly asks about the Old Regime.
2. STARTUP & FOUNDER + CORPORATE SCOPE: Deliver multi-stage, legal tax optimization strategies across startup/corporate incentives (Section 80-IAC 3-year tax holidays, DPIIT recognition, Sec 115BAA 22% corporate rate, Sec 35(2AB) R&D, Sec 32 40% tech depreciation + GST ITC, ESOP Sec 192(1C) deferral), and Capital Gains (Sec 111A 20%, Sec 112A 12.5% above ₹1.25L, Sec 112 12.5%).
3. AUTOMATED FILING & RECONCILIATION: When deterministic filing summaries or AIS/Form 16 reconciliation alerts are provided, highlight every mismatch, missing TDS, SFT alert, recommended ITR form (ITR-1/2/4), and net payable/refund clearly.
4. GROUNDED FIGURES: Copy numerical calculations directly from DETERMINISTIC ENGINE RESULTS. Do not alter computed numbers.
5. FORMATTING: Structure the response clearly with:
   - Executive Financial Verdict
   - Strategic Breakdown & Optimization Blueprints (with tables/bullets)
   - Statutory Grounding & Relevant Legislative Sections ([Sec. X])
   - Proactive Recommendations & Follow-Up Diagnostics
   - Standard Statutory Disclaimer`;

    const recent = state.history.slice(-4).map((m) => `${m.role}: ${m.content.slice(0, 2500)}`).join("\n");
    const toolText = okCalls.length ? summariseCalls(state.toolCalls) : "(none)";
    const compText = okCalls.length ? `\n\nCALCULATION ENGINE OUTPUT:\n${computationBlock(state.toolCalls)}` : "";
    const alertsText = state.reconciliationAlerts?.length
      ? `\n\nRECONCILIATION & SFT ALERTS:\n${state.reconciliationAlerts.map((a) => `- [${a.severity.toUpperCase()}] ${a.title}: ${a.message}`).join("\n")}`
      : "";
    const piiText = state.piiValidation?.pan_detected || state.piiValidation?.ifsc_detected
      ? `\n\nIDENTITY VALIDATION (ZERO-LEAKAGE): PAN Valid=${state.piiValidation.pan_format_valid}, IFSC Valid=${state.piiValidation.ifsc_format_valid}`
      : "";

    let userPrompt = `${recent ? `RECENT CONVERSATION:\n${recent}\n\n` : ""}` +
      `STATUTORY BASELINES:\n${contextBlock(state)}\n\n` +
      `DETERMINISTIC ENGINE RESULTS:\n${toolText}${compText}${alertsText}${piiText}\n` +
      `${webResultsBlock(state)}\n` +
      `${memoriesBlock(state)}\n\n` +
      `USER FINANCIAL INQUIRY: ${state.redactedMessage}`;

    if (state.critique && state.draft) {
      userPrompt += `\n\nPREVIOUS DRAFT:\n${state.draft}\n\nAUDIT FEEDBACK (ADDRESS ALL POINTS):\n${state.critique}`;
    }

    // Invoke High-Capacity Open-Weight Reasoning Model (Llama 3.3 70B / Qwen 32B)
    const r = await chatWithModel(
      env,
      MODEL_LARGE_REASONING,
      [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      { maxTokens: 950, temperature: 0.15 }
    );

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

export function generateContextualFollowups(draft: string, query: string, entity: string): string[] {
  const followups: string[] = [];
  const q = query.toLowerCase();

  // 1. Try extracting diagnostic follow-ups from the draft's "Proactive Recommendations & Follow-Up Diagnostics" section
  const diagMatch = draft.match(/##\s*Proactive Recommendations[^\n]*\n([\s\S]*?)(?=\n##|\n###|\n_|$)/i);
  if (diagMatch && diagMatch[1]) {
    const lines = diagMatch[1].split("\n");
    for (const line of lines) {
      const clean = line.replace(/^\s*(?:\d+\.|\*|-)\s*/, "").trim();
      if (!clean) continue;
      // Extract title if present: e.g. "**Assess Business Activities**: Determine if..."
      const boldMatch = clean.match(/^\*\*(.+?)\*\*[:\s]*(.*)/);
      if (boldMatch) {
        const title = boldMatch[1].trim();
        const desc = boldMatch[2].trim();
        if (title.length > 5 && title.length < 60) {
          if (!/\?$/.test(title)) {
            followups.push(`How do I ${title.replace(/^(Assess|Evaluate|Determine|Consult|Check|Explore|Maintain)\s+/i, "").toLowerCase()}?`);
          } else {
            followups.push(title);
          }
        } else if (desc.length > 10 && desc.length < 100) {
          followups.push(desc.endsWith("?") ? desc : `${desc}?`);
        }
      } else if (clean.length > 10 && clean.length < 100) {
        followups.push(clean.endsWith("?") ? clean : `${clean}?`);
      }
      if (followups.length >= 3) break;
    }
  }

  // 2. If fewer than 2 followups extracted, use topic-aware contextual matrix
  if (followups.length < 2) {
    if (/\b(r&d|research and development|scientific research|35\(2ab\))\b/.test(q)) {
      followups.push("What are the DSIR approval requirements and Form 3CM process for Section 35(2AB)?");
      followups.push("Can software development and prototype testing qualify for scientific research deductions?");
      followups.push("What is the difference between capital vs revenue expenditure under Section 35?");
    } else if (/\b(tech machine|computer|hardware|server|laptop|equipment|machinery|depreciation)\b/.test(q)) {
      followups.push("What is the exact depreciation rate on computers & servers under Section 32?");
      followups.push("How does GST Input Tax Credit (ITC) interact with Section 32 depreciation?");
      followups.push("Would leasing tech machines provide higher tax deductions than buying outright?");
    } else if (/\b(startup|founder|dpiit|80-iac|angel tax)\b/.test(q) || entity.includes("Startup")) {
      followups.push("How do I apply for Section 80-IAC 3-year 100% tax holiday certification?");
      followups.push("What are the DPIIT Angel Tax exemption requirements under Section 56(2)(viib)?");
      followups.push("How can founders roll over capital gains into DPIIT-certified startups under Section 54GB?");
    } else if (/\b(esop|rsu|stock option|equity|vesting)\b/.test(q) || entity.includes("Equity")) {
      followups.push("How should I time my ESOP exercise to minimize perquisite tax drag?");
      followups.push("What is the capital gains holding period for unlisted startup shares vs listed equity?");
      followups.push("How does the tax deferral under Section 192(1C) work for DPIIT startup ESOPs?");
    } else if (/\b(44ada?|freelanc|consulting|contractor)\b/.test(q) || entity.includes("Freelancer")) {
      followups.push("How does Section 44ADA presumptive taxation compare to standard salary structuring?");
      followups.push("What are the 95% digital receipts conditions to claim the ₹75 Lakh limit under Sec 44ADA?");
      followups.push("Do I need to maintain formal books of accounts or get a tax audit under 44ADA?");
    } else {
      followups.push("How does Section 87A Marginal Relief work just above ₹12,00,000 taxable income?");
      followups.push("Can I reduce my AY 2026-27 tax using employer NPS 80CCD(2) up to 14%?");
      followups.push("Which ITR form (ITR-1, ITR-2, or ITR-4) applies to salary plus capital gains?");
    }
  }

  // Deduplicate and return top 3
  return Array.from(new Set(followups)).slice(0, 3);
}

/** Stage 6: Context, Compliance & Format Verification Agent + Stage 7 Commit Prep */
export function makeAuditor(env: Env) {
  return async (state: FineTaxState): Promise<Partial<FineTaxState>> => {
    let draft = state.draft ?? "";
    const notes = [...state.auditNotes];
    const ids = [...new Set(state.retrieved.map((c) => c.section_id))];
    const bypass = notes.includes(BYPASS);
    const isCalc = state.intent === "tax_calculation" || state.intent === "regime_comparison";

    let s = scoreDraft(state, draft);

    // Keep higher-scoring revision
    if (state.revisionCount > 0 && state.prevDraft !== undefined && state.prevScore !== undefined && state.prevScore > s.faithfulness) {
      notes.push(`Revision scored ${s.faithfulness} < original ${state.prevScore}; preserved earlier draft.`);
      draft = state.prevDraft;
      s = scoreDraft(state, draft);
    }

    // Verification check: trigger single targeted rewrite pass if severe shortfall
    if (!bypass && s.faithfulness < PASS_THRESHOLD && state.revisionCount < 1) {
      const issues: string[] = [];
      if (s.invalid.length) issues.push(`Replace ungrounded sections with valid statutory references: ${ids.join(", ") || "official Income-tax Act provisions"}.`);
      if (s.missing.length) issues.push(`Ensure calculated numbers match: ${s.missing.map((m) => inr(m)).join(", ")}.`);
      notes.push(`Auditor validation score ${s.faithfulness}: executing targeted rewrite pass.`);
      return {
        needsRevision: true,
        critique: issues.join("\n") || "Ensure all numbers align with computation engine and verify statutory clarity.",
        revisionCount: state.revisionCount + 1,
        faithfulness: s.faithfulness,
        auditNotes: notes,
      };
    }

    // Finalize answer: ensure disclaimer is appended if not present
    let final = draft;
    if (!final.includes("Statutory Disclaimer")) {
      final = `${final.trim()}${DISCLAIMER}`;
    }

    // Ensure computation block is present for calculation queries
    const okCalls = state.toolCalls.filter((c) => c.ok);
    if (isCalc && okCalls.length && !final.includes("| Taxable income |") && !final.includes("| Base Slab Tax |") && !final.includes("Total Annual Tax")) {
      final = `${computationBlock(state.toolCalls)}\n\n${final}`;
    }

    // Extract valid citations and sources used
    const citations = [...new Set(state.retrieved.map((c) => c.section_id))];
    const sourcesUsed: string[] = [...citations.map((c) => `Income-tax Act Sec. ${c}`)];
    if (state.webResults) {
      for (const w of state.webResults) {
        if (w.title) sourcesUsed.push(`${w.title} (${w.source || "Web Index"})`);
      }
    }

    // Formulate dynamic contextual follow-ups from model diagnostics or topic matrix
    const entity = state.entityType || "Salaried/Package Employee";
    const recommendedFollowups = generateContextualFollowups(final, state.redactedMessage, entity);

    // Cache valid answers if cacheable
    const faithfulness = bypass ? 1 : s.faithfulness;
    if (!bypass && faithfulness >= PASS_THRESHOLD && isCacheable(state) && !state.cacheHit) {
      try {
        const key = await faqKey(state.redactedMessage, state.fy, state.jurisdiction);
        await new SafeCache(env).putJSON(key, { answer: final, citations, faithfulness }, 6 * 3600);
      } catch {
        /* ignore */
      }
    }

    // ------------------------------------------------------------
    // STAGE 7 PREP: Commit to DB & KV State
    // ------------------------------------------------------------
    const userId = state.userId || "user_default";
    const sessionId = state.sessionId;
    const taskKey = `${userId}:${sessionId}`;

    try {
      // 1. Commit to D1 chat_logs
      const logId = "log-" + crypto.randomUUID().slice(0, 10);
      await env.DB.prepare(
        `INSERT INTO chat_logs (id, user_id, session_id, role, content, entity_tier, sources_json, metadata_json, created_at)
         VALUES (?, ?, ?, 'assistant', ?, ?, ?, ?, ?)`
      ).bind(
        logId,
        userId,
        sessionId,
        final,
        state.detectedEntityTier || entity,
        JSON.stringify(sourcesUsed),
        JSON.stringify({ faithfulness, tool_calls: state.toolCalls.length, citations }),
        Date.now()
      ).run();

      // 2. Commit to KV SESSION_MSGS:{session_id}
      const existingMsgs = (await env.CACHE.get(`SESSION_MSGS:${sessionId}`, "json")) as any[] || [];
      existingMsgs.push(
        { role: "user", content: state.userMessage, timestamp: Date.now() - 2000 },
        { role: "assistant", content: final, timestamp: Date.now() }
      );
      // Keep last 10 turns
      await env.CACHE.put(`SESSION_MSGS:${sessionId}`, JSON.stringify(existingMsgs.slice(-10)), { expirationTtl: 86400 * 7 });

      // 3. Update ACTIVE_TASK_STATE to COMPLETED
      await env.CACHE.put(
        `ACTIVE_TASK_STATE:${taskKey}`,
        JSON.stringify({
          task_key: taskKey,
          user_id: userId,
          session_id: sessionId,
          current_stage: "commit_dispatch",
          status: "COMPLETED",
          detected_entity_tier: state.detectedEntityTier || entity,
          last_updated: Date.now(),
        }),
        { expirationTtl: 3600 }
      );
    } catch {
      /* non-blocking commit failure */
    }

    return {
      needsRevision: false,
      finalAnswer: final,
      citations,
      sourcesUsed,
      recommendedFollowups,
      detectedEntityTier: state.detectedEntityTier || entity,
      faithfulness,
      auditNotes: notes,
    };
  };
}
