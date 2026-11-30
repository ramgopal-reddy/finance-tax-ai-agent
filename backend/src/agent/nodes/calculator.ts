import type { Env, ExtractedParams, FilingContext, FineTaxState, ToolCall } from "../../types";
import { TOOL_SCHEMAS, computeAutomatedFiling, computeStartupTax, executeTool, inr } from "../../tools/taxCalculator";
import { chat, parseJsonLoose } from "../../utils/llm";

const MAX_STEPS = 3;

// ---------- deterministic parameter extraction (cheap, reliable for numbers) ----------
const UNIT: Record<string, number> = { lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, l: 1e5, crore: 1e7, crores: 1e7, cr: 1e7, k: 1e3, thousand: 1e3 };
const AMOUNT_RE = /(?:₹|rs\.?|inr)?\s*(?<![\d,A-Za-z(])(\d[\d,]*(?:\.\d+)?)(?!\d)\s*(lakhs?|lacs?|crores?|cr|thousand|k|l)?(?![A-Za-z])/gi;

interface Amt {
  value: number;
  start: number;
  end: number;
  used: boolean;
}

function findAmounts(text: string): Amt[] {
  const out: Amt[] = [];
  for (const m of text.matchAll(AMOUNT_RE)) {
    const raw = m[1].replace(/,/g, "");
    const unit = m[2]?.toLowerCase();
    const value = Math.round(parseFloat(raw) * (unit ? UNIT[unit] : 1));
    const start = (m.index ?? 0) + (m[0].length - m[0].trimStart().length);
    const end = (m.index ?? 0) + m[0].length;
    const after = text.slice(end, end + 4);
    const before = text.slice(Math.max(0, start - 4), start).toLowerCase();
    if (/^\s*%/.test(after) || /^\s*percent/i.test(text.slice(end, end + 10))) continue; // rates, not amounts
    if (/^[-–]\d{2}\b/.test(after) || /(fy|ay)\s*$/.test(before)) continue; // fiscal-year labels
    if (!Number.isFinite(value)) continue;
    out.push({ value, start, end, used: false });
  }
  return out;
}

function takeLabeled(text: string, amts: Amt[], label: RegExp): number | undefined {
  const lre = new RegExp(label.source, "gi");
  for (const m of text.matchAll(lre)) {
    const ls = m.index ?? 0;
    const le = ls + m[0].length;
    const before = amts.filter((a) => !a.used && a.end <= ls && /^\s*(?:in|under|of|for|towards|on|from|as|into)?\s*(?:sec(?:tion)?\.?\s*)?$/i.test(text.slice(a.end, ls))).pop();
    if (before) {
      before.used = true;
      return before.value;
    }
    const after = amts.find((a) => !a.used && a.start >= le && /^\s*(?:of|:|=|is|-|worth)?\s*$/i.test(text.slice(le, a.start)));
    if (after) {
      after.used = true;
      return after.value;
    }
  }
  return undefined;
}

export function extractParams(text: string): ExtractedParams {
  const amts = findAmounts(text);
  const p: ExtractedParams = {};
  p.deductions_80c = takeLabeled(text, amts, /\b80\s?C\b(?!CD)/);
  p.deductions_80d = takeLabeled(text, amts, /\b(?:80\s?D|health(?:\s+insurance)?|medical)\b/);
  p.deductions_80ccd1b = takeLabeled(text, amts, /\b80\s?CCD\s?\(?1B\)?\b/);
  p.employer_nps_80ccd2 = takeLabeled(text, amts, /\b(?:80\s?CCD\s?\(?2\)?|employer\s+nps)\b/);
  p.hra_exempt = takeLabeled(text, amts, /\bHRA(?:\s+exempt(?:ion)?)?\b/);
  p.stcg_equity = takeLabeled(text, amts, /\b(?:stcg|short[\s-]*term\s+capital\s+gains?)\b/);
  p.ltcg_equity = takeLabeled(text, amts, /\b(?:ltcg|long[\s-]*term\s+capital\s+gains?)\b/);
  p.savings_interest = takeLabeled(text, amts, /\b(?:savings?\s+(?:bank\s+)?interest)\b/);
  p.fd_rd_interest = takeLabeled(text, amts, /\b(?:fd|rd|fixed\s+deposit)\s+interest\b/);
  p.dividend_income = takeLabeled(text, amts, /\bdividends?\b/);
  p.tds_paid = takeLabeled(text, amts, /\btds\b/);
  p.advance_tax_paid = takeLabeled(text, amts, /\badvance\s+tax\b/);

  const ctx = /(salary|income|ctc|package|earn|turnover|gross|annual|make|paid|revenue|sales)/i;
  const rest = amts.filter((a) => !a.used && a.value >= 10000);
  const withCtx = rest.find((a) => ctx.test(text.slice(Math.max(0, a.start - 28), a.start)) || ctx.test(text.slice(a.end, a.end + 18)));
  const gross = withCtx ?? [...rest].sort((a, b) => b.value - a.value)[0];
  if (gross) p.gross_income = gross.value;

  const lower = text.toLowerCase();
  if (/(business|self[- ]employed|freelanc|professional|proprietor|trader|consultant)/.test(lower) && !/salar/.test(lower)) p.is_salaried = false;
  else p.is_salaried = true;

  p.wants_gst = /\bgst\b/i.test(text) && !/(income[\s-]?tax|salary|regime|80c|80d|87a)/i.test(text);
  const rate = text.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)/i);
  if (rate) p.gst_rate = parseFloat(rate[1]);
  if (/inter-?\s?state|igst/i.test(text)) p.is_interstate = true;
  else if (/intra-?\s?state|cgst|sgst/i.test(text)) p.is_interstate = false;
  else p.is_interstate = false;
  if (p.wants_gst && p.gross_income) p.gst_turnover = p.gross_income;

  const loanMatch = /(?:home|housing|property)\s*loan|mortgage/i.test(text);
  if (loanMatch) {
    p.loan_principal = takeLabeled(text, amts, /\b(?:home\s*loan|housing\s*loan|loan\s*amount|principal|borrowed|mortgage)\b/);
    if (!p.loan_principal && amts.length > 0) {
      const candidate = amts.find((a) => !a.used && a.value >= 100000);
      if (candidate) {
        candidate.used = true;
        p.loan_principal = candidate.value;
      }
    }
    const rateMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)(?:\s*(?:interest|roi|rate|p\.?a\.?))?/i) ||
                      text.match(/(?:interest|roi|rate|at)\s*(?:of|is|:)?\s*(\d+(?:\.\d+)?)\s*(?:%|percent)?/i);
    if (rateMatch) {
      p.loan_interest_rate = parseFloat(rateMatch[1]);
    }
    const tenureYearMatch = text.match(/(\d+)\s*(?:years?|yrs?)/i);
    const tenureMonthMatch = text.match(/(\d+)\s*(?:months?|mos?)/i);
    if (tenureYearMatch) {
      p.loan_tenure_years = parseInt(tenureYearMatch[1], 10);
    } else if (tenureMonthMatch) {
      p.loan_tenure_years = Math.round(parseInt(tenureMonthMatch[1], 10) / 12);
    }
  }

  return Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined)) as ExtractedParams;
}

// ---------- ReAct plumbing ----------
function argsFor(tool: string, p: ExtractedParams, fy: string, calls: ToolCall[]): Record<string, unknown> {
  const hra = calls.find((c) => c.ok && c.tool === "calculate_hra_exemption");
  const hraExempt = p.hra_exempt ?? (hra ? (hra.observation as { hra_exempt: number }).hra_exempt : undefined);
  const base = { gross_income: p.gross_income, is_salaried: p.is_salaried ?? true, fy };
  switch (tool) {
    case "calculate_income_tax_new_regime":
      return base;
    case "calculate_income_tax_old_regime":
    case "compare_tax_regimes":
      return { ...base, deductions_80c: p.deductions_80c ?? 0, deductions_80d: p.deductions_80d ?? 0, hra_exempt: hraExempt ?? 0, deductions_80ccd1b: p.deductions_80ccd1b ?? 0 };
    case "calculate_gst_liability":
      return { turnover: p.gst_turnover ?? p.gross_income, gst_rate: p.gst_rate, is_interstate: p.is_interstate ?? false };
    case "calculate_home_loan":
      return {
        principal: p.loan_principal ?? p.gross_income,
        annual_interest_rate: p.loan_interest_rate,
        tenure_years: p.loan_tenure_years,
      };
    default:
      return {};
  }
}

const strip = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

function requiredTool(state: FineTaxState, p: ExtractedParams): string {
  if (p.loan_principal !== undefined || /(?:home|housing)\s*loan|mortgage/i.test(state.redactedMessage)) return "calculate_home_loan";
  if (state.intent === "regime_comparison") return "compare_tax_regimes";
  if (p.wants_gst) return "calculate_gst_liability";
  return "calculate_income_tax_new_regime";
}

function satisfied(state: FineTaxState, calls: ToolCall[], p: ExtractedParams): boolean {
  const need = requiredTool(state, p);
  if (need === "calculate_home_loan") return calls.some((c) => c.ok && c.tool === "calculate_home_loan");
  if (state.intent === "regime_comparison") return calls.some((c) => c.ok && c.tool === need);
  return calls.some((c) => c.ok && ["calculate_income_tax_new_regime", "calculate_income_tax_old_regime", "compare_tax_regimes", "calculate_gst_liability", "calculate_home_loan"].includes(c.tool));
}

function compactObservation(c: ToolCall): string {
  if (!c.ok) return `${c.tool} FAILED: ${c.error}`;
  const o = c.observation as any;
  if (c.tool === "calculate_home_loan") return `${c.tool}: emi=${o.monthly_emi}, sec24b=${o.tax_deduction_sec24b}, sec80c=${o.tax_deduction_sec80c}`;
  if (c.tool === "compare_tax_regimes") return `${c.tool}: new=${o.new_regime.total_tax}, old=${o.old_regime.total_tax}, better=${o.better_regime}`;
  if (c.tool === "calculate_gst_liability") return `${c.tool}: gst=${o.total_gst}`;
  if (c.tool === "calculate_hra_exemption") return `${c.tool}: exempt=${o.hra_exempt}`;
  return `${c.tool}: taxable=${o.taxable_income}, total_tax=${o.total_tax}`;
}

/** Node 4: Tax Computation Agent. Bounded Thought -> Action -> Observation loop over deterministic tools. */
export function makeCalculator(env: Env) {
  return async (state: FineTaxState): Promise<Partial<FineTaxState>> => {
    // A message that states its own income starts a fresh scenario; otherwise it is a follow-up on the remembered one.
    const fresh = extractParams(state.redactedMessage);
    const isFresh = fresh.gross_income !== undefined || fresh.gst_turnover !== undefined || fresh.loan_principal !== undefined;
    const extracted: ExtractedParams = isFresh ? fresh : { ...(state.prior ?? {}), ...fresh };
    // a one-off GST question must not inherit income-tax params and vice versa
    if (extracted.wants_gst === undefined) extracted.wants_gst = false;

    const calls: ToolCall[] = [];
    let neurons = state.neurons;
    let tokens = state.tokens;
    let llmCalls = state.llmCalls;
    const notes: string[] = [];

    // 1. Run deterministic Automated Filing (Use Case 1) if structured filingContext is active
    let filingSummary = state.filingSummary;
    let reconciliationAlerts = state.reconciliationAlerts;
    const fc: FilingContext | undefined = state.filingContext;
    if (fc && (fc.gross_salary_income || fc.pension_income || fc.other_sources_income || fc.capital_gains_stcg || fc.capital_gains_ltcg || (fc.custom_items && fc.custom_items.length > 0))) {
      const filingOut = computeAutomatedFiling(fc);
      filingSummary = filingOut.summary;
      reconciliationAlerts = filingOut.alerts;
      calls.push({
        step: 1,
        thought: "Computed deterministic AY 2026-27 New Tax Regime Filing & AIS Reconciliation from structured FilingContext.",
        tool: "compute_automated_filing",
        args: fc as unknown as Record<string, unknown>,
        ok: true,
        observation: filingOut.summary,
        forced: true,
        math_trace: filingOut.summary.math_trace,
      });
    }

    // 2. Run deterministic Startup & Founder engine if structured startupContext is active
    let startupSummary = state.startupSummary;
    if (state.startupContext && (state.startupContext.annual_revenue || state.startupContext.net_profit || state.startupContext.rd_expenditure || state.startupContext.tech_capex || state.startupContext.founder_salary)) {
      startupSummary = computeStartupTax(state.startupContext);
      calls.push({
        step: calls.length + 1,
        thought: "Computed deterministic Startup & Founder tax optimization (80-IAC, 115BAA, Sec 35(2AB), Sec 32, ESOP 192(1C)).",
        tool: "compute_startup_tax",
        args: state.startupContext as unknown as Record<string, unknown>,
        ok: true,
        observation: startupSummary,
        forced: true,
        math_trace: startupSummary.math_trace,
      });
    }

    // 3. Run Capital Gains tool if STCG/LTCG extracted from natural language
    if (extracted.stcg_equity || extracted.ltcg_equity || extracted.ltcg_other) {
      const cgRes = executeTool("compute_capital_gains", {
        stcg_equity: extracted.stcg_equity ?? 0,
        ltcg_equity: extracted.ltcg_equity ?? 0,
        ltcg_other: extracted.ltcg_other ?? 0,
      });
      calls.push({
        step: calls.length + 1,
        thought: "Computed special-rate Capital Gains tax (Sec 111A / 112A / 112).",
        tool: "compute_capital_gains",
        args: cgRes.args,
        ok: cgRes.ok,
        observation: cgRes.observation,
        error: cgRes.error,
        forced: true,
        math_trace: cgRes.math_trace,
      });
    }

    const needGross = extracted.gross_income === undefined && extracted.gst_turnover === undefined && extracted.loan_principal === undefined;
    if (needGross) {
      if (calls.length === 0) {
        notes.push("No income/turnover amount found in the question; asked the user for it.");
      }
      return {
        extracted,
        toolCalls: calls,
        filingSummary,
        reconciliationAlerts,
        startupSummary,
        auditNotes: [...state.auditNotes, ...notes],
      };
    }

    const toolList = TOOL_SCHEMAS.map((t) => `- ${t.name}(${Object.keys(t.parameters.properties).join(", ")}): ${t.description}`).join("\n");
    const system = `You are the Tax Computation Agent for FY ${state.fy}. Solve the task with the tools below, one tool per turn.
Reply with JSON only: {"thought":"<short reason>","action":"<tool name or finish>","args":{...}}.
Use finish once the needed figures are computed. Never calculate numbers yourself.
TOOLS:
${toolList}`;

    const runTool = (tool: string, thought: string, rawArgs: Record<string, unknown>, forced = false) => {
      const res = executeTool(tool, rawArgs);
      calls.push({ step: calls.length + 1, thought, tool, args: res.args, ok: res.ok, observation: res.ok ? res.observation : null, error: res.error, forced, math_trace: res.math_trace });
    };

    for (let step = 1; step <= MAX_STEPS; step++) {
      let action: string | undefined;
      let thought = "";
      let llmArgs: Record<string, unknown> = {};
      try {
        const obs = calls.length ? calls.map(compactObservation).join("\n") : "none yet";
        const r = await chat(
          env,
          [
            { role: "system", content: system },
            { role: "user", content: `QUESTION: ${state.redactedMessage.slice(0, 400)}\nUSER PARAMS: ${JSON.stringify(strip(extracted as Record<string, unknown>))}\nOBSERVATIONS:\n${obs}` },
          ],
          { maxTokens: 160, temperature: 0 },
        );
        neurons += r.neurons;
        tokens += r.inTokens + r.outTokens;
        llmCalls += 1;
        const parsed = parseJsonLoose<{ thought?: string; action?: string; args?: Record<string, unknown> }>(r.text);
        action = parsed?.action;
        thought = parsed?.thought ?? "";
        llmArgs = parsed?.args ?? {};
      } catch {
        /* handled by fallback below */
      }

      if (action === "finish") break;
      const known = TOOL_SCHEMAS.some((t) => t.name === action);
      if (!known) {
        if (step === 1) {
          const fallback = requiredTool(state, extracted);
          runTool(fallback, "Fallback: LLM output unusable, following the planner's deterministic plan.", strip(argsFor(fallback, extracted, state.fy, calls)), true);
        }
        break;
      }
      // Deterministic extraction wins over LLM-supplied numbers (guards against misread figures)
      const merged = { ...llmArgs, ...strip(argsFor(action!, extracted, state.fy, calls)) };
      const dup = calls.some((c) => c.tool === action && JSON.stringify(c.args) === JSON.stringify(executeTool(action!, merged).args));
      if (dup) break;
      runTool(action!, thought || `Call ${action}`, merged);
      if (satisfied(state, calls, extracted) && !/\b(hra|rent)\b/i.test(state.redactedMessage)) break; // observation is sufficient
    }

    // Planner guard: the intent's required computation must exist even if the LLM skipped it
    if (!satisfied(state, calls, extracted)) {
      const need = requiredTool(state, extracted);
      runTool(need, "Planner guard: required computation was missing, running it deterministically.", strip(argsFor(need, extracted, state.fy, calls)), true);
    }
    if (state.intent === "regime_comparison" && !calls.some((c) => c.ok && c.tool === "compare_tax_regimes")) {
      runTool("compare_tax_regimes", "Planner guard: regime comparison requires both regimes.", strip(argsFor("compare_tax_regimes", extracted, state.fy, calls)), true);
    }
    if (extracted.loan_principal && !calls.some((c) => c.ok && c.tool === "calculate_home_loan")) {
      runTool("calculate_home_loan", "Planner guard: home loan parameters detected, running calculate_home_loan deterministically.", strip(argsFor("calculate_home_loan", extracted, state.fy, calls)), true);
    }

    const failed = calls.filter((c) => !c.ok);
    if (failed.length) notes.push(...failed.map((c) => `Tool ${c.tool} rejected input: ${c.error}`));

    // Update ACTIVE_TASK_STATE in KV
    const userId = state.userId || "user_default";
    const taskKey = `${userId}:${state.sessionId}`;
    try {
      await env.CACHE.put(
        `ACTIVE_TASK_STATE:${taskKey}`,
        JSON.stringify({
          task_key: taskKey,
          user_id: userId,
          session_id: state.sessionId,
          current_stage: "calculator",
          status: "IN_PROGRESS",
          tool_calls_count: calls.length,
          extracted_gross: extracted.gross_income,
          last_updated: Date.now(),
        }),
        { expirationTtl: 3600 }
      );
    } catch {
      /* ignore */
    }

    return {
      extracted,
      toolCalls: calls,
      filingSummary,
      reconciliationAlerts,
      startupSummary,
      neurons,
      tokens,
      llmCalls,
      auditNotes: [...state.auditNotes, ...notes],
    };
  };
}

export function summariseCalls(calls: ToolCall[]): string {
  return calls
    .filter((c) => c.ok)
    .map((c) => {
      const o = c.observation as any;
      if (c.tool === "compute_automated_filing")
        return `compute_automated_filing: AY ${o.assessment_year}, gross ${inr(o.gross_total_income)}, deductions ${inr(o.total_allowable_deductions)}, net taxable ${inr(o.net_taxable_income)}, 87A rebate ${inr(o.section_87a_rebate_applied)}, marginal relief ${inr(o.marginal_relief_applied)}, gross tax ${inr(o.gross_tax_liability)}, credits ${inr(o.total_tax_credits)}, net payable/refund ${inr(o.net_tax_payable_or_refund)}, ITR form ${o.recommended_itr_form}.`;
      if (c.tool === "compute_startup_tax")
        return `compute_startup_tax: ${o.entity_structure}, revenue ${inr(o.annual_revenue)}, profit ${inr(o.net_profit)}, R&D 35(2AB) ${inr(o.rd_deduction_35_2ab)}, tech dep 32(1)(ii) ${inr(o.tech_depreciation_sec32)}, GST ITC ${inr(o.gst_itc_credit)}, tax without 80-IAC ${inr(o.corporate_tax_without_80iac)}, with 80-IAC ${inr(o.corporate_tax_with_80iac)}, founder personal tax ${inr(o.founder_personal_tax)}.`;
      if (c.tool === "compute_capital_gains")
        return `compute_capital_gains: STCG 111A tax ${inr(o.stcg_tax)}, LTCG 112A tax ${inr(o.ltcg_equity_tax)}, LTCG other tax ${inr(o.ltcg_other_tax)}, total CG tax ${inr(o.total_capital_gains_tax)}.`;
      if (c.tool === "calculate_home_loan")
        return `calculate_home_loan: principal ${inr(o.principal)}, tenure ${o.tenure_years} yrs, rate ${o.annual_interest_rate}%, monthly EMI ${inr(o.monthly_emi)}, total interest ${inr(o.total_interest)}, Section 24(b) deduction ${inr(o.tax_deduction_sec24b)}, Section 80C deduction ${inr(o.tax_deduction_sec80c)}.`;
      if (c.tool === "compare_tax_regimes")
        return `compare_tax_regimes: NEW regime taxable ${inr(o.new_regime.taxable_income)}, total tax ${inr(o.new_regime.total_tax)}; OLD regime taxable ${inr(o.old_regime.taxable_income)}, total tax ${inr(o.old_regime.total_tax)}; better=${o.better_regime}; saving ${inr(o.savings)}.`;
      if (c.tool === "calculate_gst_liability") return `calculate_gst_liability: GST ${inr(o.total_gst)} (CGST ${inr(o.cgst)}, SGST ${inr(o.sgst)}, IGST ${inr(o.igst)}) on turnover ${inr(o.turnover)} at ${o.gst_rate_pct}%.`;
      if (c.tool === "calculate_hra_exemption") return `calculate_hra_exemption: exempt ${inr(o.hra_exempt)}, taxable HRA ${inr(o.taxable_hra)}.`;
      return `${c.tool}: gross ${inr(o.gross_income)}, taxable ${inr(o.taxable_income)}, slab tax ${inr(o.slab_tax)}, 87A rebate ${inr(o.rebate_87a)}, marginal relief ${inr(o.marginal_relief)}, cess ${inr(o.cess)}, TOTAL TAX ${inr(o.total_tax)}.`;
    })
    .join("\n");
}
