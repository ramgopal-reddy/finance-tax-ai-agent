import { TaxComparisonResult, TaxScenario } from "@/types";

export const formatINR = (amount: number): string => {
  return "₹" + Math.round(amount).toLocaleString("en-IN");
};

/**
 * Calculates Indian Income Tax for FY 2025-26 under both Old and New Regimes.
 */
export function calculateTaxComparison(scenario: TaxScenario): TaxComparisonResult {
  const {
    grossIncome,
    isSalaried,
    deduction80C,
    deduction80D,
    deduction80CCD1B,
    hraExempt,
    homeLoanInterest80EEA,
  } = scenario;

  // ---------------- NEW REGIME (Sec 115BAC - FY 2025-26) ----------------
  // Standard Deduction: ₹75,000 for salaried, ₹0 for non-salaried
  const newStdDed = isSalaried ? 75000 : 0;
  const newTaxable = Math.max(0, grossIncome - newStdDed);

  const newSlabs = [
    { range: "₹0 - ₹3,00,000", lower: 0, upper: 300000, rate: 0 },
    { range: "₹3,00,001 - ₹7,00,000", lower: 300000, upper: 700000, rate: 0.05 },
    { range: "₹7,00,001 - ₹10,00,000", lower: 700000, upper: 1000000, rate: 0.1 },
    { range: "₹10,00,001 - ₹12,00,000", lower: 1000000, upper: 1200000, rate: 0.15 },
    { range: "₹12,00,001 - ₹15,00,000", lower: 1200000, upper: 1500000, rate: 0.2 },
    { range: "Above ₹15,00,000", lower: 1500000, upper: Infinity, rate: 0.3 },
  ];

  let newBaseTax = 0;
  const newSlabBreakdown: { range: string; rate: number; tax: number }[] = [];

  for (const s of newSlabs) {
    if (newTaxable > s.lower) {
      const taxableInSlab = Math.min(newTaxable, s.upper) - s.lower;
      const taxForSlab = taxableInSlab * s.rate;
      newBaseTax += taxForSlab;
      newSlabBreakdown.push({
        range: s.range,
        rate: s.rate * 100,
        tax: Math.round(taxForSlab),
      });
    } else {
      newSlabBreakdown.push({ range: s.range, rate: s.rate * 100, tax: 0 });
    }
  }

  // Sec 87A rebate for New Regime: full rebate if taxable income <= 7,00,000
  let newRebate87A = 0;
  if (newTaxable <= 700000) {
    newRebate87A = newBaseTax;
  }
  const newTaxAfterRebate = Math.max(0, newBaseTax - newRebate87A);
  const newCess = Math.round(newTaxAfterRebate * 0.04);
  const newTotalTax = newTaxAfterRebate + newCess;

  // ---------------- OLD REGIME (Itemized Deductions) ----------------
  // Standard Deduction: ₹50,000 for salaried
  const oldStdDed = isSalaried ? 50000 : 0;
  const capped80C = Math.min(150000, Math.max(0, deduction80C || 0));
  const capped80D = Math.min(100000, Math.max(0, deduction80D || 0));
  const capped80CCD1B = Math.min(50000, Math.max(0, deduction80CCD1B || 0));
  const validHRA = Math.max(0, hraExempt || 0);
  const valid80EEA = Math.min(200000, Math.max(0, homeLoanInterest80EEA || 0));

  const totalDeductions =
    oldStdDed + capped80C + capped80D + capped80CCD1B + validHRA + valid80EEA;
  const oldTaxable = Math.max(0, grossIncome - totalDeductions);

  const oldSlabs = [
    { range: "₹0 - ₹2,50,000", lower: 0, upper: 250000, rate: 0 },
    { range: "₹2,50,001 - ₹5,00,000", lower: 250000, upper: 500000, rate: 0.05 },
    { range: "₹5,00,001 - ₹10,00,000", lower: 500000, upper: 1000000, rate: 0.2 },
    { range: "Above ₹10,00,000", lower: 1000000, upper: Infinity, rate: 0.3 },
  ];

  let oldBaseTax = 0;
  const oldSlabBreakdown: { range: string; rate: number; tax: number }[] = [];

  for (const s of oldSlabs) {
    if (oldTaxable > s.lower) {
      const taxableInSlab = Math.min(oldTaxable, s.upper) - s.lower;
      const taxForSlab = taxableInSlab * s.rate;
      oldBaseTax += taxForSlab;
      oldSlabBreakdown.push({
        range: s.range,
        rate: s.rate * 100,
        tax: Math.round(taxForSlab),
      });
    } else {
      oldSlabBreakdown.push({ range: s.range, rate: s.rate * 100, tax: 0 });
    }
  }

  // Sec 87A rebate for Old Regime: up to ₹12,500 if taxable income <= 5,00,000
  let oldRebate87A = 0;
  if (oldTaxable <= 500000) {
    oldRebate87A = Math.min(12500, oldBaseTax);
  }
  const oldTaxAfterRebate = Math.max(0, oldBaseTax - oldRebate87A);
  const oldCess = Math.round(oldTaxAfterRebate * 0.04);
  const oldTotalTax = oldTaxAfterRebate + oldCess;

  // Comparison
  let recommendedRegime: "new" | "old" | "tie" = "new";
  let savings = 0;

  if (newTotalTax < oldTotalTax) {
    recommendedRegime = "new";
    savings = oldTotalTax - newTotalTax;
  } else if (oldTotalTax < newTotalTax) {
    recommendedRegime = "old";
    savings = newTotalTax - oldTotalTax;
  } else {
    recommendedRegime = "tie";
    savings = 0;
  }

  return {
    grossIncome,
    newRegime: {
      standardDeduction: newStdDed,
      taxableIncome: newTaxable,
      baseTax: Math.round(newBaseTax),
      rebate87A: Math.round(newRebate87A),
      cess: newCess,
      totalTax: newTotalTax,
      slabs: newSlabBreakdown,
    },
    oldRegime: {
      totalDeductions,
      taxableIncome: oldTaxable,
      baseTax: Math.round(oldBaseTax),
      rebate87A: Math.round(oldRebate87A),
      cess: oldCess,
      totalTax: oldTotalTax,
      slabs: oldSlabBreakdown,
    },
    recommendedRegime,
    savings,
  };
}
