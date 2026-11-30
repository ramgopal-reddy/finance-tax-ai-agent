/**
 * Deterministic tax engines for FY 2025-26 (AY 2026-27), India.
 * The LLM never performs bracket arithmetic: it only chooses a tool and arguments.
 */
import type { FilingContext, FilingSummary, ReconciliationAlert, StartupContext, StartupSummary } from "../types";

export const SUPPORTED_FY = "2025-26";

type Slab = [lower: number, upper: number, rate: number];

export const NEW_REGIME_SLABS: Slab[] = [
  [0, 400000, 0],
  [400000, 800000, 0.05],
  [800000, 1200000, 0.1],
  [1200000, 1600000, 0.15],
  [1600000, 2000000, 0.2],
  [2000000, 2400000, 0.25],
  [2400000, Infinity, 0.3],
];

export const OLD_REGIME_SLABS: Slab[] = [
  [0, 250000, 0],
  [250000, 500000, 0.05],
  [500000, 1000000, 0.2],
  [1000000, Infinity, 0.3],
];

const CESS_RATE = 0.04;
const NEW_STD_DEDUCTION = 75000;
const OLD_STD_DEDUCTION = 50000;
const NEW_REBATE_LIMIT = 1200000;
const NEW_REBATE_MAX = 60000;
const OLD_REBATE_LIMIT = 500000;
const OLD_REBATE_MAX = 12500;
const CAP_80C = 150000;
const CAP_80D = 100000;
const CAP_80CCD1B = 50000;

/** Indian digit grouping: 1450000 -> 14,50,000 */
export function inr(n: number): string {
  const neg = n < 0;
  const [intPart, dec] = Math.abs(n).toFixed(Number.isInteger(n) ? 0 : 2).split(".");
  let out = intPart;
  if (intPart.length > 3) {
    const last3 = intPart.slice(-3);
    const rest = intPart.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
    out = `${rest},${last3}`;
  }
  return `${neg ? "-" : ""}₹${out}${dec ? "." + dec : ""}`;
}

function slabTax(taxable: number, slabs: Slab[]) {
  let tax = 0;
  const breakdown: { range: string; rate_pct: number; taxable_in_slab: number; tax: number }[] = [];
  for (const [lo, hi, rate] of slabs) {
    if (taxable <= lo) break;
    const part = Math.min(taxable, hi) - lo;
    const t = part * rate;
    tax += t;
    breakdown.push({
      range: hi === Infinity ? `above ${inr(lo)}` : `${inr(lo)} - ${inr(hi)}`,
      rate_pct: rate * 100,
      taxable_in_slab: part,
      tax: t,
    });
  }
  return { tax, breakdown };
}

/** Section 288A: total income rounded to the nearest multiple of ₹10. */
const round10 = (n: number) => Math.round(n / 10) * 10;

function requireFy(fy: string | undefined) {
  const f = (fy ?? SUPPORTED_FY).trim();
  if (f !== SUPPORTED_FY) throw new Error(`Only FY ${SUPPORTED_FY} is supported (got "${f}").`);
}

export interface RegimeResult {
  regime: "new" | "old";
  fy: string;
  gross_income: number;
  total_deductions: number;
  taxable_income: number;
  slab_tax: number;
  rebate_87a: number;
  marginal_relief: number;
  tax_after_rebate: number;
  cess: number;
  total_tax: number;
  effective_rate_pct: number;
  breakdown: { range: string; rate_pct: number; taxable_in_slab: number; tax: number }[];
  warnings: string[];
  math_trace: string[];
}

function finish(
  regime: "new" | "old",
  gross: number,
  deductionsTotal: number,
  taxableRaw: number,
  slabs: Slab[],
  rebateLimit: number,
  rebateMax: number,
  allowMarginalRelief: boolean,
  trace: string[],
): RegimeResult {
  const taxable = round10(Math.max(0, taxableRaw));
  trace.push(`Taxable income = ${inr(taxableRaw < 0 ? 0 : taxableRaw)} (rounded to nearest ₹10 under s.288A: ${inr(taxable)})`);
  const { tax: slabTaxVal, breakdown } = slabTax(taxable, slabs);
  for (const b of breakdown) {
    trace.push(`Slab ${b.range} @ ${b.rate_pct}% on ${inr(b.taxable_in_slab)} = ${inr(b.tax)}`);
  }
  const slabTotal = Math.round(slabTaxVal);
  trace.push(`Tax on slabs = ${inr(slabTotal)}`);

  let rebate = 0;
  let relief = 0;
  if (taxable <= rebateLimit) {
    rebate = Math.min(slabTotal, rebateMax);
    if (rebate > 0) trace.push(`Sec. 87A rebate = min(${inr(slabTotal)}, ${inr(rebateMax)}) = ${inr(rebate)} (taxable income ≤ ${inr(rebateLimit)})`);
    else trace.push(`Sec. 87A: taxable income ≤ ${inr(rebateLimit)} but slab tax is nil`);
  } else if (allowMarginalRelief) {
    const excess = taxable - rebateLimit;
    if (slabTotal > excess) {
      relief = slabTotal - excess;
      trace.push(`Marginal relief = ${inr(slabTotal)} - (${inr(taxable)} - ${inr(rebateLimit)}) = ${inr(relief)}`);
    }
  }
  const afterRebate = slabTotal - rebate - relief;
  const cess = Math.round(afterRebate * CESS_RATE);
  const total = afterRebate + cess;
  trace.push(`Cess 4% on ${inr(afterRebate)} = ${inr(cess)}`);
  trace.push(`TOTAL TAX = ${inr(afterRebate)} + ${inr(cess)} = ${inr(total)}`);

  const warnings: string[] = ["Surcharge (income above ₹50 lakh) and special-rate capital gains are not modelled."];
  if (taxable > 5000000) warnings.push("Taxable income exceeds ₹50 lakh: surcharge applies and is NOT included in this figure.");
  if (regime === "old") warnings.push("Old-regime slabs assume an individual below 60 years of age.");

  return {
    regime,
    fy: SUPPORTED_FY,
    gross_income: gross,
    total_deductions: deductionsTotal,
    taxable_income: taxable,
    slab_tax: slabTotal,
    rebate_87a: rebate,
    marginal_relief: relief,
    tax_after_rebate: afterRebate,
    cess,
    total_tax: total,
    effective_rate_pct: gross > 0 ? Math.round((total / gross) * 10000) / 100 : 0,
    breakdown,
    warnings,
    math_trace: trace,
  };
}

export function calculateIncomeTaxNewRegime(gross_income: number, is_salaried: boolean, fy: string = SUPPORTED_FY): RegimeResult {
  requireFy(fy);
  const trace: string[] = [];
  const std = is_salaried ? NEW_STD_DEDUCTION : 0;
  trace.push(`New regime: gross ${inr(gross_income)} - standard deduction ${inr(std)}`);
  return finish("new", gross_income, std, gross_income - std, NEW_REGIME_SLABS, NEW_REBATE_LIMIT, NEW_REBATE_MAX, true, trace);
}

export function calculateIncomeTaxOldRegime(
  gross_income: number,
  deductions_80c: number,
  deductions_80d: number,
  hra_exempt: number,
  is_salaried: boolean,
  fy: string = SUPPORTED_FY,
  deductions_80ccd1b = 0,
): RegimeResult {
  requireFy(fy);
  const trace: string[] = [];
  const std = is_salaried ? OLD_STD_DEDUCTION : 0;
  const c80c = Math.min(Math.max(0, deductions_80c), CAP_80C);
  const c80d = Math.min(Math.max(0, deductions_80d), CAP_80D);
  const c1b = Math.min(Math.max(0, deductions_80ccd1b), CAP_80CCD1B);
  const hra = Math.max(0, hra_exempt);
  const total = std + c80c + c80d + c1b + hra;
  trace.push(
    `Old regime: gross ${inr(gross_income)} - std ${inr(std)} - 80C ${inr(c80c)}${deductions_80c > CAP_80C ? " (capped)" : ""} - 80D ${inr(c80d)} - 80CCD(1B) ${inr(c1b)} - HRA exempt ${inr(hra)} = ${inr(gross_income - total)}`,
  );
  return finish("old", gross_income, total, gross_income - total, OLD_REGIME_SLABS, OLD_REBATE_LIMIT, OLD_REBATE_MAX, false, trace);
}

export function compareTaxRegimes(
  gross_income: number,
  deductions_80c: number,
  deductions_80d: number,
  hra_exempt: number,
  is_salaried: boolean,
  fy: string = SUPPORTED_FY,
  deductions_80ccd1b = 0,
) {
  const n = calculateIncomeTaxNewRegime(gross_income, is_salaried, fy);
  const o = calculateIncomeTaxOldRegime(gross_income, deductions_80c, deductions_80d, hra_exempt, is_salaried, fy, deductions_80ccd1b);
  const better = n.total_tax <= o.total_tax ? "new" : "old";
  const savings = Math.abs(n.total_tax - o.total_tax);
  return {
    new_regime: n,
    old_regime: o,
    better_regime: better as "new" | "old",
    savings,
    math_trace: [
      `New regime total = ${inr(n.total_tax)}`,
      `Old regime total = ${inr(o.total_tax)}`,
      `${better === "new" ? "New" : "Old"} regime is cheaper by ${inr(savings)}`,
    ],
  };
}

// ---------- Use Case 1 & 2: Capital Gains, Automated Filing (AY 2026-27), & Startup Engine ----------

export function computeCapitalGains(stcgEquity = 0, ltcgEquity = 0, ltcgOther = 0) {
  const stcg = Math.max(0, stcgEquity);
  const ltcgEq = Math.max(0, ltcgEquity);
  const ltcgOth = Math.max(0, ltcgOther);

  const stcgTax = Math.round(stcg * 0.2); // Sec 111A: 20%
  const ltcgEqExempt = Math.min(ltcgEq, 125000); // Sec 112A: ₹1.25L annual exemption
  const ltcgEqTaxable = Math.max(0, ltcgEq - 125000);
  const ltcgEqTax = Math.round(ltcgEqTaxable * 0.125); // Sec 112A: 12.5%
  const ltcgOthTax = Math.round(ltcgOth * 0.125); // Sec 112: 12.5%

  const totalTax = stcgTax + ltcgEqTax + ltcgOthTax;
  const trace = [
    `Capital Gains: STCG Equity (Sec 111A @ 20% on ${inr(stcg)}) = ${inr(stcgTax)}`,
    `LTCG Equity (Sec 112A @ 12.5% above ${inr(125000)} exemption on ${inr(ltcgEqTaxable)}) = ${inr(ltcgEqTax)}`,
    `LTCG Other Assets (Sec 112 @ 12.5% on ${inr(ltcgOth)}) = ${inr(ltcgOthTax)}`,
    `Total Special-Rate Capital Gains Tax = ${inr(totalTax)} (Note: Sec. 87A rebate does not apply to special-rate gains)`,
  ];

  return {
    stcg_equity: stcg,
    ltcg_equity: ltcgEq,
    ltcg_equity_exempt: ltcgEqExempt,
    ltcg_other: ltcgOth,
    stcg_tax: stcgTax,
    ltcg_equity_tax: ltcgEqTax,
    ltcg_other_tax: ltcgOthTax,
    total_capital_gains_tax: totalTax,
    math_trace: trace,
  };
}

function computeNewRegimeSurcharge(taxableIncome: number, baseTax: number): number {
  if (taxableIncome > 20000000) return Math.round(baseTax * 0.25); // Capped at 25% under New Regime
  if (taxableIncome > 10000000) return Math.round(baseTax * 0.15);
  if (taxableIncome > 5000000) return Math.round(baseTax * 0.1);
  return 0;
}

export function computeAutomatedFiling(ctx: FilingContext): { summary: FilingSummary; alerts: ReconciliationAlert[] } {
  const trace: string[] = [];
  const alerts: ReconciliationAlert[] = [];

  const isSalariedOrPensioner = ctx.employment_type === "Salaried" || ctx.employment_type === "Pensioner" || ctx.employment_type === undefined;
  const customIncome = (ctx.custom_items || []).filter((i) => i.category === "income").reduce((s, i) => s + Math.max(0, i.amount), 0);
  const customDeduction = (ctx.custom_items || []).filter((i) => i.category === "deduction").reduce((s, i) => s + Math.max(0, i.amount), 0);
  const customCredit = (ctx.custom_items || []).filter((i) => i.category === "tax_credit").reduce((s, i) => s + Math.max(0, i.amount), 0);

  const salary = Math.max(0, ctx.gross_salary_income || 0);
  const pension = Math.max(0, ctx.pension_income || 0);
  const savingsInt = Math.max(0, ctx.savings_interest || 0);
  const fdRdInt = Math.max(0, ctx.fd_rd_interest || 0);
  const dividends = Math.max(0, ctx.dividend_income || 0);
  const otherSources = Math.max(0, ctx.other_sources_income || 0) + customIncome;
  const stcg = Math.max(0, ctx.capital_gains_stcg || 0);
  const ltcgEq = Math.max(0, ctx.capital_gains_ltcg || 0);
  const ltcgOther = Math.max(0, ctx.capital_gains_ltcg_other || 0);

  const normalIncome = salary + pension + savingsInt + fdRdInt + dividends + otherSources;
  const totalCapitalGains = stcg + ltcgEq + ltcgOther;
  const grossTotalIncome = normalIncome + totalCapitalGains;

  // Allowed New Regime Deductions
  const stdDed = (ctx.standard_deduction_applicable ?? isSalariedOrPensioner) && (salary > 0 || pension > 0) ? Math.min(NEW_STD_DEDUCTION, salary + pension) : 0;
  const nps80ccd2 = Math.max(0, ctx.employer_nps_contribution || 0);
  const agniveer80cch = Math.max(0, ctx.agniveer_corpus_contribution || 0);
  const familyPensionDed = Math.min(25000, Math.max(0, ctx.family_pension_deduction || 0));
  const totalAllowableDeductions = stdDed + nps80ccd2 + agniveer80cch + familyPensionDed + customDeduction;

  const netNormalTaxable = round10(Math.max(0, normalIncome - totalAllowableDeductions));
  const netTaxableIncome = round10(netNormalTaxable + totalCapitalGains);

  trace.push(`Gross Total Income = ${inr(grossTotalIncome)} (Normal: ${inr(normalIncome)}, Capital Gains: ${inr(totalCapitalGains)})`);
  trace.push(`Allowable New Regime Deductions = ${inr(totalAllowableDeductions)} (Std Ded: ${inr(stdDed)}, 80CCD(2): ${inr(nps80ccd2)}, 57(iia): ${inr(familyPensionDed)})`);
  trace.push(`Net Taxable Income = ${inr(netTaxableIncome)} (Normal Slab Base: ${inr(netNormalTaxable)})`);

  // Normal Slab Tax (AY 2026-27)
  const { tax: slabTaxRaw, breakdown } = slabTax(netNormalTaxable, NEW_REGIME_SLABS);
  const normalSlabTax = Math.round(slabTaxRaw);
  let rebate87A = 0;
  let marginalRelief = 0;

  if (ctx.residential_status !== "NRI" && netNormalTaxable <= NEW_REBATE_LIMIT) {
    rebate87A = Math.min(normalSlabTax, NEW_REBATE_MAX);
    trace.push(`Sec. 87A Rebate (AY 2026-27 <= ₹12L) = ${inr(rebate87A)}`);
  } else if (ctx.residential_status !== "NRI" && netNormalTaxable > NEW_REBATE_LIMIT) {
    const excess = netNormalTaxable - NEW_REBATE_LIMIT;
    if (normalSlabTax > excess) {
      marginalRelief = normalSlabTax - excess;
      trace.push(`Marginal Relief above ₹12L = ${inr(marginalRelief)}`);
    }
  }

  const normalTaxAfterRebate = Math.max(0, normalSlabTax - rebate87A - marginalRelief);
  const cg = computeCapitalGains(stcg, ltcgEq, ltcgOther);
  if (totalCapitalGains > 0) trace.push(...cg.math_trace);

  const taxBeforeSurcharge = normalTaxAfterRebate + cg.total_capital_gains_tax;
  const surcharge = computeNewRegimeSurcharge(netTaxableIncome, taxBeforeSurcharge);
  const cess = Math.round((taxBeforeSurcharge + surcharge) * CESS_RATE);
  const grossTaxLiability = taxBeforeSurcharge + surcharge + cess;

  const tdsSalary = Math.max(0, ctx.tds_salary || 0);
  const tdsNonSalary = Math.max(0, ctx.tds_non_salary || 0);
  const tcs = Math.max(0, ctx.tcs_collected || 0);
  const advTax = Math.max(0, ctx.advance_tax_paid || 0);
  const totalTaxCredits = tdsSalary + tdsNonSalary + tcs + advTax + customCredit;
  const netPayableOrRefund = grossTaxLiability - totalTaxCredits;

  trace.push(`Gross Tax Liability = ${inr(taxBeforeSurcharge)} + Surcharge ${inr(surcharge)} + 4% Cess ${inr(cess)} = ${inr(grossTaxLiability)}`);
  trace.push(`Total Tax Credits = ${inr(totalTaxCredits)} | ${netPayableOrRefund >= 0 ? "Net Tax Payable" : "Refund Due"} = ${inr(Math.abs(netPayableOrRefund))}`);

  // Reconciliation & Discrepancy Alerts
  if (ctx.ais_reported_salary !== undefined && Math.abs(ctx.ais_reported_salary - salary) > 1000) {
    const delta = ctx.ais_reported_salary - salary;
    alerts.push({
      severity: "warning",
      category: "AIS_VS_FORM16",
      title: "Form 16 vs AIS Salary Mismatch",
      message: `AIS reports ${inr(ctx.ais_reported_salary)} vs Form 16/entered ${inr(salary)} (delta ${inr(delta)}). Reconcile before filing to avoid Sec. 143(1) notice.`,
      delta_amount: delta,
    });
  }
  if (ctx.ais_reported_tds !== undefined && ctx.ais_reported_tds < tdsSalary + tdsNonSalary) {
    const diff = tdsSalary + tdsNonSalary - ctx.ais_reported_tds;
    alerts.push({
      severity: "critical",
      category: "MISSING_TDS",
      title: "Missing TDS Credit in Form 26AS / AIS",
      message: `Claimed TDS (${inr(tdsSalary + tdsNonSalary)}) exceeds 26AS/AIS reflected TDS (${inr(ctx.ais_reported_tds)}) by ${inr(diff)}. Ask deductor to revise TDS return.`,
      delta_amount: diff,
    });
  }
  for (const sft of ctx.high_value_sft_flags || []) {
    alerts.push({
      severity: "info",
      category: "SFT_REPORTING",
      title: `High-Value SFT Alert (${sft.type.replace(/_/g, " ").toUpperCase()})`,
      message: `Reported ${inr(sft.amount)} transaction${sft.description ? ` (${sft.description})` : ""}. Ensure source of funds aligns with declared income.`,
      delta_amount: sft.amount,
    });
  }
  if (ctx.aadhaar_linked_status === false) {
    alerts.push({
      severity: "critical",
      category: "COMPLIANCE",
      title: "PAN-Aadhaar Linkage Required",
      message: "Unlinked PAN becomes inoperative under Sec. 139AA, blocking refunds and triggering higher TDS.",
    });
  }
  if (netPayableOrRefund > 10000 && advTax === 0) {
    alerts.push({
      severity: "warning",
      category: "COMPLIANCE",
      title: "Potential Sec. 234B / 234C Advance Tax Interest",
      message: `Net tax liability exceeds ₹10,000 (${inr(netPayableOrRefund)}) with ₹0 advance tax recorded.`,
    });
  }

  let recommendedItr: FilingSummary["recommended_itr_form"] = "ITR-1 (Sahaj)";
  if (ctx.employment_type === "Freelancer-Consultant" || ctx.employment_type === "Business") {
    recommendedItr = totalCapitalGains > 0 || grossTotalIncome > 5000000 ? "ITR-2" : "ITR-4 (Sugam)";
  } else if (totalCapitalGains > 0 || grossTotalIncome > 5000000 || ctx.residential_status === "NRI" || ctx.residential_status === "RNOR") {
    recommendedItr = "ITR-2";
  }

  const checklist: string[] = [
    `Verify PAN-Aadhaar linkage and pre-validate refund bank account on e-Filing portal.`,
    `Cross-check Form 16 Part A/B against AIS and Form 26AS (${alerts.length} discrepancy alert(s) detected).`,
    netPayableOrRefund > 0
      ? `Pay Self-Assessment Tax of ${inr(netPayableOrRefund)} via Challan 280 (Minor Head 300) before filing.`
      : `Confirm pre-validated bank account for refund of ${inr(Math.abs(netPayableOrRefund))}.`,
    `Prepare and submit ${recommendedItr} for AY ${ctx.assessment_year || "2026-27"} under New Tax Regime (default).`,
    `Complete e-Verification within 30 days of filing via Aadhaar OTP or NetBanking EVC.`,
  ];

  return {
    summary: {
      assessment_year: ctx.assessment_year || "2026-27",
      gross_total_income: grossTotalIncome,
      total_allowable_deductions: totalAllowableDeductions,
      net_taxable_income: netTaxableIncome,
      slab_wise_tax_breakdown: breakdown,
      normal_slab_tax: normalTaxAfterRebate,
      capital_gains_tax: cg.total_capital_gains_tax,
      section_87a_rebate_applied: rebate87A,
      marginal_relief_applied: marginalRelief,
      surcharge_and_cess: surcharge + cess,
      gross_tax_liability: grossTaxLiability,
      total_tax_credits: totalTaxCredits,
      net_tax_payable_or_refund: netPayableOrRefund,
      effective_tax_rate: grossTotalIncome > 0 ? Math.round((grossTaxLiability / grossTotalIncome) * 10000) / 100 : 0,
      recommended_itr_form: recommendedItr,
      step_by_step_filing_checklist: checklist,
      math_trace: trace,
    },
    alerts,
  };
}

export function computeStartupTax(ctx: StartupContext): StartupSummary {
  const structure = ctx.entity_structure || "PvtLtd";
  const revenue = Math.max(0, ctx.annual_revenue || 0);
  const netProfit = Math.max(0, ctx.net_profit || 0);
  const rdSpend = Math.max(0, ctx.rd_expenditure || 0);
  const techCapex = Math.max(0, ctx.tech_capex || 0);
  const techGst = Math.max(0, ctx.tech_gst_paid || Math.round(techCapex * 0.18));
  const founderSalary = Math.max(0, ctx.founder_salary || 0);
  const esopPerquisite = Math.max(0, (ctx.esop_fmv || 0) - (ctx.esop_exercise_price || 0));

  const rdDeduction = rdSpend;
  const techDepreciation = Math.round(techCapex * 0.4);
  const taxableCompanyProfit = Math.max(0, netProfit - rdDeduction - techDepreciation);

  const corpRate = structure === "PvtLtd" ? 0.25168 : structure === "LLP" ? 0.312 : 0.3;
  const taxWithout80iac = structure === "SoleProp"
    ? calculateIncomeTaxNewRegime(taxableCompanyProfit, false).total_tax
    : Math.round(taxableCompanyProfit * corpRate);
  const taxWith80iac = ctx.dpiit_recognized && ctx.sec_80iac_approved && structure !== "SoleProp" ? 0 : taxWithout80iac;
  const taxSaved80iac = taxWithout80iac - taxWith80iac;

  const founderPersonal = founderSalary > 0 ? calculateIncomeTaxNewRegime(founderSalary, structure === "PvtLtd").total_tax : 0;
  const esopDeferred = Boolean(ctx.dpiit_recognized && ctx.sec_80iac_approved);

  const trace = [
    `Startup Entity: ${structure} | Revenue: ${inr(revenue)} | Pre-Tax Profit: ${inr(netProfit)}`,
    `Sec. 35(2AB) R&D Deduction: ${inr(rdDeduction)} | Sec. 32(1)(ii) 40% IT Depreciation: ${inr(techDepreciation)}`,
    `GST Input Tax Credit (ITC) on Tech Capex: ${inr(techGst)}`,
    `Taxable Profit after R&D & Depreciation: ${inr(taxableCompanyProfit)}`,
    `Corporate Tax (without 80-IAC): ${inr(taxWithout80iac)} | With Sec. 80-IAC Holiday: ${inr(taxWith80iac)} (Saved: ${inr(taxSaved80iac)})`,
    `Founder Salary (${inr(founderSalary)}) Personal Tax (AY 2026-27 New Regime): ${inr(founderPersonal)}`,
  ];
  if (esopPerquisite > 0) {
    trace.push(`ESOP Perquisite Spread: ${inr(esopPerquisite)} (${esopDeferred ? "Eligible for 48-month TDS deferral under Sec. 192(1C)" : "Taxable at exercise"})`);
  }

  const recommendations: string[] = [];
  if (!ctx.dpiit_recognized && structure !== "SoleProp") {
    recommendations.push("Obtain DPIIT Startup Recognition to unlock Section 80-IAC 3-year 100% tax holiday and Section 192(1C) ESOP tax deferral.");
  }
  if (techCapex > 0) {
    recommendations.push(`Claim ${inr(techGst)} as GST Input Tax Credit (ITC) and ${inr(techDepreciation)} as 40% WDV depreciation under Sec. 32(1)(ii).`);
  }
  if (rdSpend > 0) {
    recommendations.push("Maintain Form 3CM / Form 3CL DSIR documentation to substantiate 100% R&D deduction under Sec. 35(2AB).");
  }
  if (founderSalary > 1275000) {
    recommendations.push("Founder salary exceeds ₹12.75L zero-tax New Regime threshold; evaluate employer NPS 80CCD(2) (up to 14%) or retained startup equity.");
  }

  return {
    entity_structure: structure,
    annual_revenue: revenue,
    net_profit: netProfit,
    corporate_tax_without_80iac: taxWithout80iac,
    corporate_tax_with_80iac: taxWith80iac,
    tax_saved_80iac: taxSaved80iac,
    rd_deduction_35_2ab: rdDeduction,
    tech_depreciation_sec32: techDepreciation,
    gst_itc_credit: techGst,
    esop_perquisite_value: esopPerquisite,
    esop_tax_deferred_192_1c: esopDeferred,
    founder_personal_tax: founderPersonal,
    recommendations,
    math_trace: trace,
  };
}

export function calculateGstLiability(turnover: number, gst_rate: number, is_interstate: boolean) {
  const gst = Math.round(turnover * gst_rate) / 100;
  const half = Math.round((gst / 2) * 100) / 100;
  const trace = [`GST = ${inr(turnover)} × ${gst_rate}% = ${inr(gst)}`];
  if (is_interstate) trace.push(`Inter-state supply: IGST = ${inr(gst)}`);
  else trace.push(`Intra-state supply: CGST = SGST = ${inr(half)}`);
  return {
    turnover,
    gst_rate_pct: gst_rate,
    is_interstate,
    total_gst: gst,
    igst: is_interstate ? gst : 0,
    cgst: is_interstate ? 0 : half,
    sgst: is_interstate ? 0 : half,
    invoice_total: turnover + gst,
    math_trace: trace,
  };
}

/** Rule 2A: HRA exemption = least of actual HRA, rent - 10% salary, 50%/40% of salary. */
export function calculateHraExemption(basic_salary: number, hra_received: number, rent_paid: number, is_metro: boolean) {
  const a = hra_received;
  const b = Math.max(0, rent_paid - 0.1 * basic_salary);
  const c = (is_metro ? 0.5 : 0.4) * basic_salary;
  const exempt = Math.round(Math.min(a, b, c));
  return {
    hra_exempt: exempt,
    taxable_hra: Math.max(0, hra_received - exempt),
    components: { actual_hra: a, rent_minus_10pct: b, pct_of_salary: c },
    math_trace: [
      `(a) actual HRA = ${inr(a)}`,
      `(b) rent paid - 10% of salary = ${inr(b)}`,
      `(c) ${is_metro ? "50%" : "40%"} of salary = ${inr(c)}`,
      `Exempt = least of (a),(b),(c) = ${inr(exempt)}`,
    ],
  };
}

export interface HomeLoanResult {
  principal: number;
  annual_interest_rate: number;
  tenure_years: number;
  tenure_months: number;
  monthly_emi: number;
  total_payment: number;
  total_interest: number;
  year1_interest: number;
  year1_principal: number;
  tax_deduction_sec24b: number;
  tax_deduction_sec80c: number;
  tax_savings_at_30pct: number;
  prepayment_1_extra_emi_annual_savings: {
    interest_saved: number;
    tenure_reduced_months: number;
  };
  math_trace: string[];
}

export function calculateHomeLoan(
  principal: number,
  annual_rate_pct: number,
  tenure_years: number,
): HomeLoanResult {
  const p = Math.max(0, principal);
  const r = annual_rate_pct / 12 / 100;
  const n = Math.max(1, Math.round(tenure_years * 12));

  let emi = 0;
  if (r === 0) {
    emi = p / n;
  } else {
    emi = (p * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
  }
  emi = Math.round(emi);

  // Amortization for Year 1 (12 months)
  let balance = p;
  let year1Interest = 0;
  let year1Principal = 0;
  for (let m = 1; m <= 12 && m <= n; m++) {
    const interestMonth = balance * r;
    const principalMonth = emi - interestMonth;
    year1Interest += interestMonth;
    year1Principal += principalMonth;
    balance -= principalMonth;
  }
  year1Interest = Math.round(year1Interest);
  year1Principal = Math.round(year1Principal);

  const totalPayment = emi * n;
  const totalInterest = Math.max(0, totalPayment - p);

  // Section 24(b) deduction for self-occupied property is capped at ₹2,00,000
  const sec24b = Math.min(200000, year1Interest);
  // Section 80C principal deduction is capped at ₹1,50,000
  const sec80c = Math.min(150000, year1Principal);
  const taxSavings30 = Math.round((sec24b + sec80c) * 0.312); // 30% slab + 4% cess

  // Prepayment simulation: 1 extra EMI paid once a year
  let prepayBalance = p;
  let prepayInterest = 0;
  let prepayMonths = 0;
  while (prepayBalance > 0 && prepayMonths < n) {
    prepayMonths++;
    const intM = prepayBalance * r;
    prepayInterest += intM;
    let prinM = emi - intM;
    if (prepayMonths % 12 === 0) {
      prinM += emi;
    }
    prepayBalance -= prinM;
    if (prepayBalance <= 0) break;
  }
  const interestSaved = Math.max(0, Math.round(totalInterest - prepayInterest));
  const monthsReduced = Math.max(0, n - prepayMonths);

  return {
    principal: p,
    annual_interest_rate: annual_rate_pct,
    tenure_years,
    tenure_months: n,
    monthly_emi: emi,
    total_payment: totalPayment,
    total_interest: totalInterest,
    year1_interest: year1Interest,
    year1_principal: year1Principal,
    tax_deduction_sec24b: sec24b,
    tax_deduction_sec80c: sec80c,
    tax_savings_at_30pct: taxSavings30,
    prepayment_1_extra_emi_annual_savings: {
      interest_saved: interestSaved,
      tenure_reduced_months: monthsReduced,
    },
    math_trace: [
      `Loan Principal: ${inr(p)} at ${annual_rate_pct}% for ${tenure_years} years (${n} months)`,
      `Monthly EMI: ${inr(emi)}`,
      `Total Interest Payable: ${inr(totalInterest)} (Total Outflow: ${inr(totalPayment)})`,
      `Year-1 Interest Paid: ${inr(year1Interest)} | Year-1 Principal Repaid: ${inr(year1Principal)}`,
      `Sec. 24(b) Max Interest Deduction: ${inr(sec24b)} (Capped at ₹2,00,000)`,
      `Sec. 80C Principal Repayment Deduction: ${inr(sec80c)} (Within ₹1,50,000 ceiling)`,
      `Estimated Annual Tax Shield: ${inr(taxSavings30)} (at 30% slab + 4% cess)`,
      `Prepayment Benefit (1 Extra EMI/yr): Saves ${inr(interestSaved)} and cuts tenure by ${Math.floor(monthsReduced / 12)} yrs ${monthsReduced % 12} mos`,
    ],
  };
}

// ---------- JSON tool schemas + validation ----------

export interface ToolSchema {
  name: string;
  description: string;
  parameters: {
    type: "object";
    properties: Record<string, { type: "number" | "boolean" | "string"; description: string }>;
    required: string[];
    additionalProperties: false;
  };
}

export const TOOL_SCHEMAS: ToolSchema[] = [
  {
    name: "calculate_income_tax_new_regime",
    description: "Income tax under the New Regime (s.115BAC) incl. 87A rebate, marginal relief and 4% cess.",
    parameters: {
      type: "object",
      properties: {
        gross_income: { type: "number", description: "Annual gross income in INR" },
        is_salaried: { type: "boolean", description: "true if salary/pension income (std deduction applies)" },
        fy: { type: "string", description: "Fiscal year, e.g. 2025-26" },
      },
      required: ["gross_income", "is_salaried"],
      additionalProperties: false,
    },
  },
  {
    name: "calculate_income_tax_old_regime",
    description: "Income tax under the Old Regime with 80C/80D/80CCD(1B)/HRA deductions, 87A rebate and cess.",
    parameters: {
      type: "object",
      properties: {
        gross_income: { type: "number", description: "Annual gross income in INR" },
        deductions_80c: { type: "number", description: "Section 80C investments (capped at 150000)" },
        deductions_80d: { type: "number", description: "Section 80D premium (capped at 100000)" },
        hra_exempt: { type: "number", description: "HRA exemption under 10(13A)" },
        deductions_80ccd1b: { type: "number", description: "Extra NPS under 80CCD(1B) (capped at 50000)" },
        is_salaried: { type: "boolean", description: "true if salary/pension income" },
        fy: { type: "string", description: "Fiscal year, e.g. 2025-26" },
      },
      required: ["gross_income", "is_salaried"],
      additionalProperties: false,
    },
  },
  {
    name: "compare_tax_regimes",
    description: "Compute both regimes side by side and name the cheaper one.",
    parameters: {
      type: "object",
      properties: {
        gross_income: { type: "number", description: "Annual gross income in INR" },
        deductions_80c: { type: "number", description: "Section 80C investments" },
        deductions_80d: { type: "number", description: "Section 80D premium" },
        hra_exempt: { type: "number", description: "HRA exemption under 10(13A)" },
        deductions_80ccd1b: { type: "number", description: "Extra NPS under 80CCD(1B)" },
        is_salaried: { type: "boolean", description: "true if salary/pension income" },
        fy: { type: "string", description: "Fiscal year, e.g. 2025-26" },
      },
      required: ["gross_income", "is_salaried"],
      additionalProperties: false,
    },
  },
  {
    name: "calculate_gst_liability",
    description: "GST on a turnover at a given rate, split into CGST+SGST (intra-state) or IGST (inter-state).",
    parameters: {
      type: "object",
      properties: {
        turnover: { type: "number", description: "Taxable value of supplies in INR" },
        gst_rate: { type: "number", description: "GST rate in percent, e.g. 18" },
        is_interstate: { type: "boolean", description: "true for inter-state supply" },
      },
      required: ["turnover", "gst_rate", "is_interstate"],
      additionalProperties: false,
    },
  },
  {
    name: "calculate_hra_exemption",
    description: "HRA exemption under s.10(13A) (least of three limbs).",
    parameters: {
      type: "object",
      properties: {
        basic_salary: { type: "number", description: "Annual basic + DA in INR" },
        hra_received: { type: "number", description: "Annual HRA received in INR" },
        rent_paid: { type: "number", description: "Annual rent paid in INR" },
        is_metro: { type: "boolean", description: "true for Delhi, Mumbai, Kolkata, Chennai" },
      },
      required: ["basic_salary", "hra_received", "rent_paid", "is_metro"],
      additionalProperties: false,
    },
  },
  {
    name: "calculate_home_loan",
    description: "Home loan EMI, amortization, Sec 24(b) (₹2L) and Sec 80C tax deductions, and prepayment savings.",
    parameters: {
      type: "object",
      properties: {
        principal: { type: "number", description: "Loan principal amount in INR, e.g. 5000000" },
        annual_interest_rate: { type: "number", description: "Annual interest rate in percent, e.g. 8.5" },
        tenure_years: { type: "number", description: "Loan tenure in years, e.g. 20" },
      },
      required: ["principal", "annual_interest_rate", "tenure_years"],
      additionalProperties: false,
    },
  },
  {
    name: "compute_capital_gains",
    description: "Capital gains tax under Sec 111A (20% STCG equity), Sec 112A (12.5% LTCG equity above ₹1.25L), and Sec 112 (12.5% other LTCG).",
    parameters: {
      type: "object",
      properties: {
        stcg_equity: { type: "number", description: "Short-term capital gains on listed equity in INR" },
        ltcg_equity: { type: "number", description: "Long-term capital gains on listed equity in INR" },
        ltcg_other: { type: "number", description: "Long-term capital gains on real estate/gold/unlisted assets in INR" },
      },
      required: [],
      additionalProperties: false,
    },
  },
  {
    name: "compute_startup_tax",
    description: "Startup & Founder tax simulator: Sec 115BAA (22%), Sec 80-IAC 3-year holiday, Sec 35(2AB) R&D, Sec 32 40% tech depreciation + GST ITC, ESOP Sec 192(1C) deferral.",
    parameters: {
      type: "object",
      properties: {
        entity_structure: { type: "string", description: "PvtLtd, LLP, or SoleProp" },
        dpiit_recognized: { type: "boolean", description: "true if DPIIT recognized startup" },
        sec_80iac_approved: { type: "boolean", description: "true if IMB 80-IAC approved" },
        annual_revenue: { type: "number", description: "Annual startup revenue in INR" },
        net_profit: { type: "number", description: "Pre-tax net profit in INR" },
        rd_expenditure: { type: "number", description: "In-house R&D expenditure in INR" },
        tech_capex: { type: "number", description: "Tech/IT equipment capital expenditure in INR" },
        founder_salary: { type: "number", description: "Founder annual salary in INR" },
      },
      required: [],
      additionalProperties: false,
    },
  },
];

export type Args = Record<string, unknown>;

export function validateArgs(schema: ToolSchema, raw: Args): { ok: boolean; args: Args; errors: string[] } {
  const errors: string[] = [];
  const args: Args = {};
  const props = schema.parameters.properties;
  for (const key of Object.keys(raw ?? {})) {
    if (!(key in props)) continue; // unknown keys are dropped (additionalProperties:false)
    const t = props[key].type;
    let v = raw[key];
    if (t === "number" && typeof v === "string" && v.trim() !== "" && !Number.isNaN(Number(v.replace(/,/g, "")))) v = Number(v.replace(/,/g, ""));
    if (t === "boolean" && typeof v === "string") v = v.toLowerCase() === "true";
    if (t === "number" && (typeof v !== "number" || !Number.isFinite(v) || v < 0)) errors.push(`${key} must be a non-negative number`);
    else if (t === "boolean" && typeof v !== "boolean") errors.push(`${key} must be a boolean`);
    else if (t === "string" && typeof v !== "string") errors.push(`${key} must be a string`);
    else args[key] = v;
  }
  for (const req of schema.parameters.required) if (!(req in args)) errors.push(`missing required argument: ${req}`);
  return { ok: errors.length === 0, args, errors };
}

export function executeTool(name: string, rawArgs: Args): { ok: boolean; observation?: unknown; error?: string; args: Args; math_trace?: string[] } {
  const schema = TOOL_SCHEMAS.find((s) => s.name === name);
  if (!schema) return { ok: false, error: `Unknown tool "${name}"`, args: rawArgs };
  const v = validateArgs(schema, rawArgs);
  if (!v.ok) return { ok: false, error: v.errors.join("; "), args: v.args };
  const a = v.args as Record<string, any>;
  const n = (k: string) => (typeof a[k] === "number" ? (a[k] as number) : 0);
  try {
    let result: any;
    switch (name) {
      case "calculate_income_tax_new_regime":
        result = calculateIncomeTaxNewRegime(a.gross_income, a.is_salaried, a.fy);
        break;
      case "calculate_income_tax_old_regime":
        result = calculateIncomeTaxOldRegime(a.gross_income, n("deductions_80c"), n("deductions_80d"), n("hra_exempt"), a.is_salaried, a.fy, n("deductions_80ccd1b"));
        break;
      case "compare_tax_regimes":
        result = compareTaxRegimes(a.gross_income, n("deductions_80c"), n("deductions_80d"), n("hra_exempt"), a.is_salaried, a.fy, n("deductions_80ccd1b"));
        break;
      case "calculate_gst_liability":
        result = calculateGstLiability(a.turnover, a.gst_rate, a.is_interstate);
        break;
      case "calculate_hra_exemption":
        result = calculateHraExemption(a.basic_salary, a.hra_received, a.rent_paid, a.is_metro);
        break;
      case "calculate_home_loan":
        result = calculateHomeLoan(a.principal, a.annual_interest_rate, a.tenure_years);
        break;
      case "compute_capital_gains":
        result = computeCapitalGains(n("stcg_equity"), n("ltcg_equity"), n("ltcg_other"));
        break;
      case "compute_startup_tax":
        result = computeStartupTax({
          entity_structure: a.entity_structure || "PvtLtd",
          dpiit_recognized: Boolean(a.dpiit_recognized),
          sec_80iac_approved: Boolean(a.sec_80iac_approved),
          annual_revenue: n("annual_revenue"),
          net_profit: n("net_profit"),
          rd_expenditure: n("rd_expenditure"),
          tech_capex: n("tech_capex"),
          founder_salary: n("founder_salary"),
        });
        break;
      default:
        return { ok: false, error: `Unhandled tool "${name}"`, args: v.args };
    }
    return { ok: true, observation: result, args: v.args, math_trace: result.math_trace };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e), args: v.args };
  }
}
