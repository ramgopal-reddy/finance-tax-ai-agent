import { calculateHomeLoan, executeTool } from "../../backend/src/tools/taxCalculator";
import { extractParams } from "../../backend/src/agent/nodes/calculator";

export interface SuiteResult {
  suiteName: string;
  totalTests: number;
  passedTests: number;
  failedTests: number;
  durationMs: number;
  details: { test: string; passed: boolean; message: string; durationMs: number }[];
}

export async function runHomeLoanSuite(): Promise<SuiteResult> {
  const startTime = performance.now();
  const details: { test: string; passed: boolean; message: string; durationMs: number }[] = [];
  let passed = 0;
  let failed = 0;

  function assert(test: string, condition: boolean, message: string, durationMs: number) {
    if (condition) {
      passed++;
      details.push({ test, passed: true, message: `PASS: ${message}`, durationMs });
    } else {
      failed++;
      details.push({ test, passed: false, message: `FAIL: ${message}`, durationMs });
    }
  }

  // 1. Canonical ₹50L Home Loan @ 8.5% for 20 years
  const t0 = performance.now();
  const res1 = calculateHomeLoan(5000000, 8.5, 20);
  const dur1 = performance.now() - t0;

  assert(
    "EMI Calculation (50L @ 8.5% for 20 yrs)",
    res1.monthly_emi === 43391,
    `Expected EMI ₹43,391, got ₹${res1.monthly_emi.toLocaleString("en-IN")}`,
    dur1
  );

  assert(
    "Section 24(b) ₹2,00,000 Cap Enforcement",
    res1.tax_deduction_sec24b === 200000,
    `First year interest was ₹${res1.year1_interest.toLocaleString("en-IN")}, correctly capped to ₹2,00,000 under s.24(b)`,
    dur1
  );

  assert(
    "Section 80C Principal Repayment Deduction",
    res1.tax_deduction_sec80c === res1.year1_principal && res1.tax_deduction_sec80c <= 150000,
    `First year principal was ₹${res1.year1_principal.toLocaleString("en-IN")} under ₹1.5L cap`,
    dur1
  );

  // 2. Prepayment simulation on ₹30L @ 9.0% for 15 years
  const t2 = performance.now();
  const res2 = calculateHomeLoan(3000000, 9.0, 15);
  const dur2 = performance.now() - t2;

  assert(
    "Prepayment Interest Savings",
    res2.prepayment_1_extra_emi_annual_savings.interest_saved > 0 &&
      res2.prepayment_1_extra_emi_annual_savings.tenure_reduced_months > 0,
    `1 extra EMI prepayment annually saves ₹${res2.prepayment_1_extra_emi_annual_savings.interest_saved.toLocaleString("en-IN")} and cuts ${res2.prepayment_1_extra_emi_annual_savings.tenure_reduced_months} months off tenure`,
    dur2
  );

  // 3. Tool Execution via ReAct Registry
  const t3 = performance.now();
  const toolExec = executeTool("calculate_home_loan", {
    principal: 4000000,
    annual_interest_rate: 8.75,
    tenure_years: 20,
  });
  const dur3 = performance.now() - t3;

  assert(
    "ReAct executeTool Integration",
    toolExec.ok && (toolExec.observation as any).monthly_emi > 0 && Array.isArray(toolExec.math_trace),
    `Tool returned observation with ${toolExec.math_trace?.length} math trace steps`,
    dur3
  );

  // 4. Natural Language Extraction
  const t4 = performance.now();
  const p1 = extractParams("I want to take a 50 lakh home loan at 8.5% for 20 years to buy an apartment in Bangalore");
  const dur4 = performance.now() - t4;

  assert(
    "Parameter Extraction: '50 lakh home loan at 8.5% for 20 years'",
    p1.loan_principal === 5000000 && p1.loan_interest_rate === 8.5 && p1.loan_tenure_years === 20,
    `Extracted principal: ${p1.loan_principal}, rate: ${p1.loan_interest_rate}%, tenure: ${p1.loan_tenure_years} yrs`,
    dur4
  );

  const t5 = performance.now();
  const p2 = extractParams("Planning for housing loan ₹35,00,000, interest rate 9 percent, tenure 15 yrs");
  const dur5 = performance.now() - t5;

  assert(
    "Parameter Extraction: 'housing loan ₹35,00,000, interest rate 9 percent, tenure 15 yrs'",
    p2.loan_principal === 3500000 && p2.loan_interest_rate === 9 && p2.loan_tenure_years === 15,
    `Extracted principal: ${p2.loan_principal}, rate: ${p2.loan_interest_rate}%, tenure: ${p2.loan_tenure_years} yrs`,
    dur5
  );

  return {
    suiteName: "Home Loan Deterministic Precision Suite",
    totalTests: passed + failed,
    passedTests: passed,
    failedTests: failed,
    durationMs: performance.now() - startTime,
    details,
  };
}
