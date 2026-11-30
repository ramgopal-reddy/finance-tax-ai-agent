import {
  calculateIncomeTaxNewRegime,
  calculateIncomeTaxOldRegime,
  compareTaxRegimes,
  calculateHraExemption,
} from "../../backend/src/tools/taxCalculator";
import { extractParams } from "../../backend/src/agent/nodes/calculator";
import corpusJson from "../../backend/data/statutes_in_fy2526.json";
import strategiesJson from "../../backend/data/statutes_tax_saving_strategies.json";
import { chunkCorpus, type StatuteCorpus, type RawSection } from "../../backend/src/rag/chunker";

export interface QualitySuiteResult {
  suiteName: string;
  totalTests: number;
  passedTests: number;
  failedTests: number;
  arithmeticExactMatchScore: number;
  contextRecallScore: number;
  durationMs: number;
  details: { test: string; category: string; passed: boolean; message: string; durationMs: number }[];
}

export async function runAgentQualitySuite(): Promise<QualitySuiteResult> {
  const startTime = performance.now();
  const details: { test: string; category: string; passed: boolean; message: string; durationMs: number }[] = [];
  let passed = 0;
  let failed = 0;

  function record(test: string, category: string, condition: boolean, message: string, durationMs: number) {
    if (condition) {
      passed++;
      details.push({ test, category, passed: true, message: `PASS: ${message}`, durationMs });
    } else {
      failed++;
      details.push({ test, category, passed: false, message: `FAIL: ${message}`, durationMs });
    }
  }

  // 1. Arithmetic Exact Match
  let mathPassed = 0;
  let mathTotal = 0;

  // Scenario 1: ₹7.5L Salaried Assessee under Section 115BAC (Zero Tax via 87A Rebate)
  const t1 = performance.now();
  const tax75 = calculateIncomeTaxNewRegime(750000, true);
  const dur1 = performance.now() - t1;
  mathTotal++;
  const ok1 = tax75.taxable_income === 675000 && tax75.rebate_87a === 13750 && tax75.total_tax === 0;
  if (ok1) mathPassed++;
  record(
    "₹7.5L Salaried 115BAC 87A Full Rebate",
    "Arithmetic Exact Match",
    ok1,
    `Gross ₹7.5L -> Standard Ded ₹75k -> Taxable ₹6.75L -> Rebate ₹13,750 -> Final Tax ₹0`,
    dur1
  );

  // Scenario 2: ₹15L Salaried Assessee under Section 115BAC (Budget 2025 Slabs)
  const t2 = performance.now();
  const tax15 = calculateIncomeTaxNewRegime(1500000, true);
  const dur2 = performance.now() - t2;
  mathTotal++;
  const ok2 = tax15.taxable_income === 1425000 && tax15.total_tax === 97500;
  if (ok2) mathPassed++;
  record(
    "₹15L Salaried 115BAC Exact Slab Execution",
    "Arithmetic Exact Match",
    ok2,
    `Gross ₹15L -> Standard Ded ₹75k -> Taxable ₹14.25L -> Slab Tax ₹${tax15.slab_tax.toLocaleString("en-IN")} + 4% Cess ₹${tax15.cess.toLocaleString("en-IN")} = ₹${tax15.total_tax.toLocaleString("en-IN")}`,
    dur2
  );

  // Scenario 3: Regime Arbitrage on ₹18L salary
  const t3 = performance.now();
  const comp = compareTaxRegimes(1800000, 150000, 50000, 0, true, "2025-26", 50000);
  const dur3 = performance.now() - t3;
  mathTotal++;
  const ok3 = comp.better_regime === "new" && comp.savings > 0;
  if (ok3) mathPassed++;
  record(
    "₹18L Salary Regime Arbitrage (New vs Old)",
    "Regime Comparison",
    ok3,
    `New Regime Tax: ₹${comp.new_regime.total_tax.toLocaleString("en-IN")} vs Old: ₹${comp.old_regime.total_tax.toLocaleString("en-IN")}. Better: ${comp.better_regime.toUpperCase()} (Saves ₹${comp.savings.toLocaleString("en-IN")})`,
    dur3
  );

  // Scenario 4: Section 10(13A) Three-Prong HRA Exemption
  const t4 = performance.now();
  const hra = calculateHraExemption(600000, 240000, 360000, false);
  const dur4 = performance.now() - t4;
  mathTotal++;
  const ok4 = hra.hra_exempt === 240000 && hra.taxable_hra === 0;
  if (ok4) mathPassed++;
  record(
    "Section 10(13A) Three-Prong HRA Exemption",
    "Arithmetic Exact Match",
    ok4,
    `Actual ₹2.4L, Rent-10% ₹3.0L, 40% Basic ₹2.4L -> Least Exempt ₹${hra.hra_exempt.toLocaleString("en-IN")}, Taxable ₹${hra.taxable_hra}`,
    dur4
  );

  // 2. Statutory Chunking & Context Grounding Coverage
  const baseCorpus = corpusJson as unknown as StatuteCorpus;
  const strategiesCorpus = strategiesJson as unknown as StatuteCorpus;
  const combinedCorpus: StatuteCorpus = {
    ...baseCorpus,
    sections: [...baseCorpus.sections, ...(strategiesCorpus.sections as RawSection[])],
  };
  const chunks = chunkCorpus(combinedCorpus);

  let ragPassed = 0;
  const sampleTargets = [
    { section: "115BAC", query: "new concessional tax regime slabs" },
    { section: "24(b)", query: "home loan interest deduction 2 lakh limit" },
    { section: "LAS-BUY-BORROW-DIE", query: "borrow against stocks pledged portfolio" },
    { section: "115BAC-ZERO-TAX", query: "zero tax architecture up to 12.75 lakh" },
    { section: "QUAD-SHIELD-OLD", query: "chapter vi-a quad shield old regime deduction stack" },
  ];

  for (const st of sampleTargets) {
    const tStart = performance.now();
    const matched = chunks.find((c) => c.section_id === st.section || c.id.includes(st.section));
    const durR = performance.now() - tStart;
    const ok = matched !== undefined && matched.text.length <= 900;
    if (ok) ragPassed++;
    record(
      `Corpus Grounding: ${st.section}`,
      "Context Grounding",
      ok,
      matched ? `Found chunk '${matched.id}' (${matched.text.length} chars <= 900)` : "Chunk missing",
      durR
    );
  }

  // 3. Multi-Turn Parameter Carry-over
  const t6 = performance.now();
  const turn1 = extractParams("My gross package is 18 lakhs as a software engineer in Pune.");
  const prior = { ...turn1 };
  const turn2 = extractParams("What if I also claim 1.5L in 80C and 50k in 80D?");
  const merged = { ...prior, ...turn2 };
  const dur6 = performance.now() - t6;

  const okState = merged.gross_income === 1800000 && merged.deductions_80c === 150000 && merged.deductions_80d === 50000;
  record(
    "Turn 1 -> Turn 2 Parameter Carry-over",
    "Memory Augmentation",
    okState,
    `Inherited gross ₹18,00,000 into Turn 2 without re-prompting; added 80C ₹${merged.deductions_80c} & 80D ₹${merged.deductions_80d}`,
    dur6
  );

  return {
    suiteName: "Statutory Quality & Arithmetic Precision Suite",
    totalTests: passed + failed,
    passedTests: passed,
    failedTests: failed,
    arithmeticExactMatchScore: mathPassed / mathTotal,
    contextRecallScore: ragPassed / sampleTargets.length,
    durationMs: performance.now() - startTime,
    details,
  };
}
