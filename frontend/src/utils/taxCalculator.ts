import { FilingContext, FilingSummary, StartupContext, StartupSummary } from "@/types";

export const formatINR = (amount: number): string => {
  const neg = amount < 0;
  return `${neg ? "-" : ""}₹${Math.abs(Math.round(amount)).toLocaleString("en-IN")}`;
};

const NEW_REGIME_SLABS = [
  { range: "₹0 - ₹4,00,000", lower: 0, upper: 400000, rate: 0 },
  { range: "₹4,00,001 - ₹8,00,000", lower: 400000, upper: 800000, rate: 0.05 },
  { range: "₹8,00,001 - ₹12,00,000", lower: 800000, upper: 1200000, rate: 0.1 },
  { range: "₹12,00,001 - ₹16,00,000", lower: 1200000, upper: 1600000, rate: 0.15 },
  { range: "₹16,00,001 - ₹20,00,000", lower: 1600000, upper: 2000000, rate: 0.2 },
  { range: "₹20,00,001 - ₹24,00,000", lower: 2000000, upper: 2400000, rate: 0.25 },
  { range: "Above ₹24,00,000", lower: 2400000, upper: Infinity, rate: 0.3 },
];

const round10 = (n: number) => Math.round(n / 10) * 10;

export function calculateNewRegimeLive(ctx: FilingContext): FilingSummary {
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

  const stdDed = (ctx.standard_deduction_applicable ?? isSalariedOrPensioner) && (salary > 0 || pension > 0) ? Math.min(75000, salary + pension) : 0;
  const nps80ccd2 = Math.max(0, ctx.employer_nps_contribution || 0);
  const agniveer = Math.max(0, ctx.agniveer_corpus_contribution || 0);
  const familyPension = Math.min(25000, Math.max(0, ctx.family_pension_deduction || 0));
  const totalAllowableDeductions = stdDed + nps80ccd2 + agniveer + familyPension + customDeduction;

  const netNormalTaxable = round10(Math.max(0, normalIncome - totalAllowableDeductions));
  const netTaxableIncome = round10(netNormalTaxable + totalCapitalGains);

  let slabTaxRaw = 0;
  const breakdown: { range: string; rate_pct: number; taxable_in_slab: number; tax: number }[] = [];
  for (const s of NEW_REGIME_SLABS) {
    if (netNormalTaxable > s.lower) {
      const part = Math.min(netNormalTaxable, s.upper) - s.lower;
      const t = part * s.rate;
      slabTaxRaw += t;
      breakdown.push({ range: s.range, rate_pct: s.rate * 100, taxable_in_slab: part, tax: Math.round(t) });
    } else {
      breakdown.push({ range: s.range, rate_pct: s.rate * 100, taxable_in_slab: 0, tax: 0 });
    }
  }

  const normalSlabTax = Math.round(slabTaxRaw);
  let rebate87A = 0;
  let marginalRelief = 0;
  if (ctx.residential_status !== "NRI" && netNormalTaxable <= 1200000) {
    rebate87A = Math.min(normalSlabTax, 60000);
  } else if (ctx.residential_status !== "NRI" && netNormalTaxable > 1200000) {
    const excess = netNormalTaxable - 1200000;
    if (normalSlabTax > excess) marginalRelief = normalSlabTax - excess;
  }

  const normalTaxAfterRebate = Math.max(0, normalSlabTax - rebate87A - marginalRelief);
  const cgTax =
    Math.round(stcg * 0.2) +
    Math.round(Math.max(0, ltcgEq - 125000) * 0.125) +
    Math.round(ltcgOther * 0.125);

  const beforeSurcharge = normalTaxAfterRebate + cgTax;
  let surcharge = 0;
  if (netTaxableIncome > 20000000) surcharge = Math.round(beforeSurcharge * 0.25);
  else if (netTaxableIncome > 10000000) surcharge = Math.round(beforeSurcharge * 0.15);
  else if (netTaxableIncome > 5000000) surcharge = Math.round(beforeSurcharge * 0.1);

  const cess = Math.round((beforeSurcharge + surcharge) * 0.04);
  const grossTaxLiability = beforeSurcharge + surcharge + cess;
  const totalTaxCredits =
    Math.max(0, ctx.tds_salary || 0) +
    Math.max(0, ctx.tds_non_salary || 0) +
    Math.max(0, ctx.tcs_collected || 0) +
    Math.max(0, ctx.advance_tax_paid || 0) +
    customCredit;
  const netPayableOrRefund = grossTaxLiability - totalTaxCredits;

  let recommendedItr: FilingSummary["recommended_itr_form"] = "ITR-1 (Sahaj)";
  if (ctx.employment_type === "Freelancer-Consultant" || ctx.employment_type === "Business") {
    recommendedItr = totalCapitalGains > 0 || grossTotalIncome > 5000000 ? "ITR-2" : "ITR-4 (Sugam)";
  } else if (totalCapitalGains > 0 || grossTotalIncome > 5000000 || ctx.residential_status === "NRI" || ctx.residential_status === "RNOR") {
    recommendedItr = "ITR-2";
  }

  return {
    assessment_year: ctx.assessment_year || "2026-27",
    gross_total_income: grossTotalIncome,
    total_allowable_deductions: totalAllowableDeductions,
    net_taxable_income: netTaxableIncome,
    slab_wise_tax_breakdown: breakdown,
    normal_slab_tax: normalTaxAfterRebate,
    capital_gains_tax: cgTax,
    section_87a_rebate_applied: rebate87A,
    marginal_relief_applied: marginalRelief,
    surcharge_and_cess: surcharge + cess,
    gross_tax_liability: grossTaxLiability,
    total_tax_credits: totalTaxCredits,
    net_tax_payable_or_refund: netPayableOrRefund,
    effective_tax_rate: grossTotalIncome > 0 ? Math.round((grossTaxLiability / grossTotalIncome) * 10000) / 100 : 0,
    recommended_itr_form: recommendedItr,
    step_by_step_filing_checklist: [],
    math_trace: [],
  };
}

export function calculateStartupLive(ctx: StartupContext): StartupSummary {
  const structure = ctx.entity_structure || "PvtLtd";
  const revenue = Math.max(0, ctx.annual_revenue || 0);
  const netProfit = Math.max(0, ctx.net_profit || 0);
  const rd = Math.max(0, ctx.rd_expenditure || 0);
  const techCapex = Math.max(0, ctx.tech_capex || 0);
  const techGst = Math.max(0, ctx.tech_gst_paid || Math.round(techCapex * 0.18));
  const founderSalary = Math.max(0, ctx.founder_salary || 0);
  const esopSpread = Math.max(0, (ctx.esop_fmv || 0) - (ctx.esop_exercise_price || 0));

  const techDep = Math.round(techCapex * 0.4);
  const taxableProfit = Math.max(0, netProfit - rd - techDep);
  const corpRate = structure === "PvtLtd" ? 0.25168 : structure === "LLP" ? 0.312 : 0.3;
  const taxWithout = structure === "SoleProp"
    ? calculateNewRegimeLive({ gross_salary_income: taxableProfit, employment_type: "Business", standard_deduction_applicable: false }).gross_tax_liability
    : Math.round(taxableProfit * corpRate);
  const taxWith = ctx.dpiit_recognized && ctx.sec_80iac_approved && structure !== "SoleProp" ? 0 : taxWithout;

  const founderPersonal = founderSalary > 0
    ? calculateNewRegimeLive({ gross_salary_income: founderSalary, employment_type: structure === "PvtLtd" ? "Salaried" : "Business" }).gross_tax_liability
    : 0;

  return {
    entity_structure: structure,
    annual_revenue: revenue,
    net_profit: netProfit,
    corporate_tax_without_80iac: taxWithout,
    corporate_tax_with_80iac: taxWith,
    tax_saved_80iac: taxWithout - taxWith,
    rd_deduction_35_2ab: rd,
    tech_depreciation_sec32: techDep,
    gst_itc_credit: techGst,
    esop_perquisite_value: esopSpread,
    esop_tax_deferred_192_1c: Boolean(ctx.dpiit_recognized && ctx.sec_80iac_approved),
    founder_personal_tax: founderPersonal,
    recommendations: [],
    math_trace: [],
  };
}
