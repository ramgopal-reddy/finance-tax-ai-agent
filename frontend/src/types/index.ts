export type HoloTheme = "jarvis" | "ultron" | "emerald" | "matrix" | "platinum";

export type WorkspaceLayout = "cockpit" | "bloomberg" | "ambient";

export type AgentStage =
  | "gatekeeper"
  | "supervisor"
  | "researcher"
  | "calculator"
  | "synthesize"
  | "auditor"
  | "done"
  | "blocked";

export interface Redaction {
  type: string;
  count: number;
}

export interface RetrievedChunk {
  chunk_id: string;
  section_id: string;
  heading_path: string;
  kind?: string;
  text?: string;
  rrf_score: number;
  ranks: { exact?: number; bm25?: number; dense?: number };
  dense_sim?: number;
}

export interface ToolCall {
  step: number;
  thought: string;
  tool: string;
  args: Record<string, unknown>;
  ok: boolean;
  observation: unknown;
  error?: string;
  forced?: boolean;
  math_trace?: string[];
}

export interface WebSearchResult {
  title: string;
  url: string;
  snippet: string;
  source: string; // e.g. "CBDT Circular", "Incometax.gov.in"
  date?: string;
}

export interface AgentTrace {
  intent?: string;
  intentConfidence?: number;
  redactedMessage?: string;
  redactions: Redaction[];
  blocked: boolean;
  blockCategory?: string;
  path: string[];
  plan: string[];
  retrieved: RetrievedChunk[];
  toolCalls: ToolCall[];
  webResults?: WebSearchResult[];
  faithfulness?: number;
  auditNotes: string[];
  revisionCount: number;
  cacheHit: boolean;
  latencyMs: number;
  timings: Record<string, number>;
  llmCalls: number;
  tokens: number;
  neurons: number;
  errors: string[];
}

export interface TurnResult {
  messageId: string;
  sessionId: string;
  answer: string;
  citations: string[];
  trace: AgentTrace;
  response_text?: string;
  detected_entity_tier?: string;
  recommended_followups?: string[];
  sources_used?: string[];
  filing_summary?: FilingSummary;
  reconciliation_alerts?: ReconciliationAlert[];
  startup_summary?: StartupSummary;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  redactedContent?: string;
  trace?: AgentTrace;
  citations?: string[];
  detected_entity_tier?: string;
  recommended_followups?: string[];
  sources_used?: string[];
  filing_summary?: FilingSummary;
  reconciliation_alerts?: ReconciliationAlert[];
  startup_summary?: StartupSummary;
  timestamp: number;
  isStreaming?: boolean;
  activeStage?: AgentStage;
  feedback?: 1 | -1;
}

export interface CustomLineItem {
  id: string;
  label: string;
  category: "income" | "deduction" | "tax_credit";
  amount: number;
}

export interface SftFlag {
  type: "credit_card" | "property" | "mutual_fund" | "cash_deposit" | "foreign_remittance";
  amount: number;
  description?: string;
}

export interface FilingContext {
  assessment_year?: string;
  residential_status?: "Resident" | "NRI" | "RNOR";
  age_bracket?: "Below 60" | "Senior (60-80)" | "Super Senior (80+)";
  employment_type?: "Salaried" | "Pensioner" | "Freelancer-Consultant" | "Business";
  pan_valid?: boolean;
  aadhaar_linked_status?: boolean;
  bank_prevalidated?: boolean;
  gross_salary_income?: number;
  pension_income?: number;
  savings_interest?: number;
  fd_rd_interest?: number;
  dividend_income?: number;
  capital_gains_stcg?: number;
  capital_gains_ltcg?: number;
  capital_gains_ltcg_other?: number;
  other_sources_income?: number;
  standard_deduction_applicable?: boolean;
  employer_nps_contribution?: number;
  agniveer_corpus_contribution?: number;
  family_pension_deduction?: number;
  tds_salary?: number;
  tds_non_salary?: number;
  tcs_collected?: number;
  advance_tax_paid?: number;
  ais_reported_salary?: number;
  ais_reported_tds?: number;
  high_value_sft_flags?: SftFlag[];
  custom_items?: CustomLineItem[];
}

export interface StartupContext {
  entity_structure?: "PvtLtd" | "LLP" | "SoleProp";
  dpiit_recognized?: boolean;
  sec_80iac_approved?: boolean;
  annual_revenue?: number;
  net_profit?: number;
  rd_expenditure?: number;
  tech_capex?: number;
  tech_gst_paid?: number;
  founder_salary?: number;
  esop_fmv?: number;
  esop_exercise_price?: number;
  custom_items?: CustomLineItem[];
}

export interface ReconciliationAlert {
  severity: "info" | "warning" | "critical";
  category: "AIS_VS_FORM16" | "MISSING_TDS" | "SFT_REPORTING" | "COMPLIANCE";
  title: string;
  message: string;
  delta_amount?: number;
}

export interface FilingSummary {
  assessment_year: string;
  gross_total_income: number;
  total_allowable_deductions: number;
  net_taxable_income: number;
  slab_wise_tax_breakdown: { range: string; rate_pct: number; taxable_in_slab: number; tax: number }[];
  normal_slab_tax: number;
  capital_gains_tax: number;
  section_87a_rebate_applied: number;
  marginal_relief_applied: number;
  surcharge_and_cess: number;
  gross_tax_liability: number;
  total_tax_credits: number;
  net_tax_payable_or_refund: number;
  effective_tax_rate: number;
  recommended_itr_form: "ITR-1 (Sahaj)" | "ITR-2" | "ITR-4 (Sugam)";
  step_by_step_filing_checklist: string[];
  math_trace: string[];
}

export interface StartupSummary {
  entity_structure: string;
  annual_revenue: number;
  net_profit: number;
  corporate_tax_without_80iac: number;
  corporate_tax_with_80iac: number;
  tax_saved_80iac: number;
  rd_deduction_35_2ab: number;
  tech_depreciation_sec32: number;
  gst_itc_credit: number;
  esop_perquisite_value: number;
  esop_tax_deferred_192_1c: boolean;
  founder_personal_tax: number;
  recommendations: string[];
  math_trace: string[];
}

export interface UserProfileV2 {
  userId: string;
  jurisdiction: string;
  entityType: string;
  compensationTier: string;
  responseStyle: {
    tone?: "professional" | "conversational" | "executive";
    verbosity?: "concise" | "comprehensive" | "diagnostic";
    formatting?: "bulleted_breakdowns" | "tabular_comparisons" | "statutory_codified";
  };
  updatedAt: number;
}

export interface ChatSession {
  id: string;
  title: string;
  preview: string;
  updatedAt: number;
  messages: ChatMessage[];
}

export interface TaxScenario {
  grossIncome: number;
  isSalaried: boolean;
  deduction80C: number;
  deduction80D: number;
  deduction80CCD1B: number; // NPS
  hraExempt: number;
  homeLoanInterest80EEA: number;
}

export interface TaxComparisonResult {
  grossIncome: number;
  newRegime: {
    standardDeduction: number;
    taxableIncome: number;
    baseTax: number;
    rebate87A: number;
    cess: number;
    totalTax: number;
    slabs: { range: string; rate: number; tax: number }[];
  };
  oldRegime: {
    totalDeductions: number;
    taxableIncome: number;
    baseTax: number;
    rebate87A: number;
    cess: number;
    totalTax: number;
    slabs: { range: string; rate: number; tax: number }[];
  };
  recommendedRegime: "new" | "old" | "tie";
  savings: number;
}

export type PromptDomainId =
  | "tax_saving"
  | "personal_finance"
  | "new_updates"
  | "company_rules"
  | "salary_esop"
  | "capital_gains"
  | "fraud_protection";

export interface SystemPromptTemplate {
  id: string;
  title: string;
  prompt: string;
  tags: string[];
}

export interface PromptDomainGroup {
  id: PromptDomainId;
  label: string;
  description: string;
  templates: SystemPromptTemplate[];
}

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  token: string;
  neuronsLimit: number;
  neuronsUsed: number;
  taxpayerType?: string;
  fiscalYear?: string;
  selectedDomain?: PromptDomainId;
}

export interface StatutorySection {
  act: string;
  chapter: string;
  section_id: string;
  title: string;
  effective_date: string;
  full_text: string;
}
