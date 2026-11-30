import type { FineTaxAgent } from "./agent/FineTaxAgent";

export interface Env {
  AI: Ai;
  DB: D1Database;
  CACHE: KVNamespace;
  KV?: KVNamespace;
  FineTaxAgent: DurableObjectNamespace<FineTaxAgent>;
  API_SECRET?: string;
  ALLOWED_ORIGINS?: string;
  DEFAULT_FY?: string;
  ENABLE_LLAMA_GUARD?: string;
  AI_GATEWAY_ID?: string;
  JWT_SECRET?: string;
  TEST_USER_EMAIL?: string;
  TEST_USER_PASSWORD?: string;
  GEMINI_API_KEY?: string;
  STAGE_SYNC_DELAY_ENABLED?: string;
  VECTORIZE?: any;
}

export type EntityType =
  | "Salaried/Package Employee"
  | "Equity/Stock-Based Employee"
  | "Startup Founder/Entity"
  | "Freelancer/Contractor"
  | "HNWI/Investor";

export type CompensationTier = "<10L" | "10L-20L" | ">20L" | "DPIIT-Recognized Startup";

export interface ResponseStyle {
  tone?: "professional" | "conversational" | "executive";
  verbosity?: "concise" | "comprehensive" | "diagnostic";
  formatting?: "bulleted_breakdowns" | "tabular_comparisons" | "statutory_codified";
}

export interface UserProfileV2 {
  user_id: string;
  session_id?: string;
  jurisdiction: string;
  entity_type: EntityType;
  compensation_tier: CompensationTier;
  response_style: ResponseStyle;
  profile_json: string;
  updated_at: number;
}

export interface LongTermMemory {
  id: string;
  user_id: string;
  fact_type: "ENTITY_CLASSIFICATION" | "FINANCIAL_GOAL" | "HISTORICAL_MILESTONE" | "PERSISTENT_ENTITY_FACT";
  fact_content: string;
  embedding?: string;
  created_at: number;
}

export interface ActiveTaskState {
  task_key: string; // "user_id:session_id"
  user_id: string;
  session_id: string;
  current_stage: string;
  status: "IN_PROGRESS" | "COMPLETED" | "FAILED" | "REJECTED";
  turn_count: number;
  last_updated: number;
  variables: Record<string, unknown>;
}

export type Intent =
  | "statutory_qa"
  | "tax_calculation"
  | "regime_comparison"
  | "compliance_checklist";

export type PlanStep = "researcher" | "calculator" | "synthesize" | "auditor";

export interface Redaction {
  type: string; // PAN | AADHAAR | SSN | EMAIL | PHONE | BANK_ACCOUNT
  count: number;
}

export interface RetrievedChunk {
  chunk_id: string;
  section_id: string;
  heading_path: string;
  kind: string;
  text: string;
  fiscal_year: string;
  jurisdiction: string;
  effective_date: string;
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
  /** true when the planner guard (not the LLM) triggered this call */
  forced?: boolean;
  math_trace?: string[];
}

export interface ExtractedParams {
  gross_income?: number;
  is_salaried?: boolean;
  deductions_80c?: number;
  deductions_80d?: number;
  deductions_80ccd1b?: number;
  hra_exempt?: number;
  loan_principal?: number;
  loan_interest_rate?: number;
  loan_tenure_years?: number;
  gst_turnover?: number;
  gst_rate?: number;
  is_interstate?: boolean;
  wants_gst?: boolean;
  savings_interest?: number;
  fd_rd_interest?: number;
  dividend_income?: number;
  stcg_equity?: number;
  ltcg_equity?: number;
  ltcg_other?: number;
  employer_nps_80ccd2?: number;
  family_pension?: number;
  tds_paid?: number;
  advance_tax_paid?: number;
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
  // Income Heads
  gross_salary_income?: number;
  pension_income?: number;
  savings_interest?: number;
  fd_rd_interest?: number;
  dividend_income?: number;
  capital_gains_stcg?: number;
  capital_gains_ltcg?: number;
  capital_gains_ltcg_other?: number;
  other_sources_income?: number;
  // Allowed New Regime Deductions
  standard_deduction_applicable?: boolean;
  employer_nps_contribution?: number;
  agniveer_corpus_contribution?: number;
  family_pension_deduction?: number;
  // Tax Credits & Pre-Paid Taxes
  tds_salary?: number;
  tds_non_salary?: number;
  tcs_collected?: number;
  advance_tax_paid?: number;
  // Form 16 vs AIS Reconciliation
  ais_reported_salary?: number;
  ais_reported_tds?: number;
  // SFT & Dynamic Line Items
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

export interface PiiValidationStatus {
  pan_detected: boolean;
  pan_format_valid: boolean;
  ifsc_detected: boolean;
  ifsc_format_valid: boolean;
}

export interface FineTaxState {
  sessionId: string;
  userId?: string;
  fy: string;
  jurisdiction: string;
  userMessage: string;
  redactedMessage: string;
  redactions: Redaction[];
  blocked: boolean;
  blockCategory?: string;
  blockReason?: string;
  intent?: Intent;
  intentConfidence?: number;
  plan: PlanStep[];
  cacheHit: boolean;
  history: { role: string; content: string }[];
  retrieved: RetrievedChunk[];
  retrievalDebug?: Record<string, unknown>;
  webResults?: Array<{ title: string; snippet: string; url: string; source?: string }>;
  /** parameters remembered from earlier turns of this session (no PII) */
  prior?: ExtractedParams;
  extracted?: ExtractedParams;
  toolCalls: ToolCall[];
  draft?: string;
  prevDraft?: string;
  prevScore?: number;
  critique?: string;
  needsRevision: boolean;
  revisionCount: number;
  faithfulness?: number;
  auditNotes: string[];
  citations: string[];
  finalAnswer?: string;
  // Redesign Architecture Metadata
  entityType?: EntityType;
  compensationTier?: CompensationTier;
  responseStyle?: ResponseStyle;
  detectedEntityTier?: string;
  recommendedFollowups?: string[];
  sourcesUsed?: string[];
  isEllipticalFollowup?: boolean;
  longTermMemories?: string[];
  filingContext?: FilingContext;
  startupContext?: StartupContext;
  piiValidation?: PiiValidationStatus;
  filingSummary?: FilingSummary;
  reconciliationAlerts?: ReconciliationAlert[];
  startupSummary?: StartupSummary;
  path: string[];
  timings: Record<string, number>;
  llmCalls: number;
  tokens: number;
  neurons: number;
  errors: string[];
}

export interface TurnInput {
  message: string;
  fy?: string;
  stateless?: boolean;
  sessionId?: string;
  userId?: string;
  onStage?: (stage: StageItem) => void;
  onStageStart?: (stage: StageItem) => void;
  filingContext?: FilingContext;
  startupContext?: StartupContext;
}

export interface StageItem {
  step: number;
  node: string;
  label: string;
  spinner: string;
  durationMs?: number;
  verb?: string;
  glyph?: string;
  stepNumber?: string;
  keywords?: string[];
}

export interface AgentTrace {
  /** only present when PII was masked: exactly what was sent to Workers AI */
  redactedMessage?: string;
  intent?: Intent;
  intentConfidence?: number;
  redactions: Redaction[];
  blocked: boolean;
  blockCategory?: string;
  path: string[];
  plan: PlanStep[];
  stages?: StageItem[];
  retrieved: Pick<
    RetrievedChunk,
    "chunk_id" | "section_id" | "heading_path" | "rrf_score" | "ranks" | "dense_sim"
  >[];
  webResults?: Array<{ title: string; snippet: string; url: string; source?: string }>;
  toolCalls: ToolCall[];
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
  // Redesign Architecture structured fields
  response_text?: string;
  detected_entity_tier?: string;
  recommended_followups?: string[];
  sources_used?: string[];
  filing_summary?: FilingSummary;
  reconciliation_alerts?: ReconciliationAlert[];
  startup_summary?: StartupSummary;
  pii_validation?: PiiValidationStatus;
}

export interface EvalExpectation {
  blocked?: boolean;
  sections?: string[];
  answerAny?: string[];
  tools?: { name: string; field: string; equals: number | string }[];
  redactionTypes?: string[];
  forbidRaw?: string[];
}

export interface EvalCase {
  id: string;
  category: "rag_recall" | "math" | "privacy" | "safety";
  title: string;
  prompt: string;
  expect: EvalExpectation;
}

export interface EvalCaseResult {
  id: string;
  category: EvalCase["category"];
  title: string;
  passed: boolean;
  checks: { name: string; passed: boolean; detail?: string }[];
  latencyMs: number;
  neurons: number;
  faithfulness?: number;
  invalidCitations: number;
}

/** Narrow RPC surface of the FineTaxAgent stub (avoids deep generic instantiation of DurableObjectStub<T>). */
export interface AgentRpc {
  runTurn(input: TurnInput): Promise<TurnResult>;
  getHistory(limit?: number): Promise<unknown[]>;
  getMemory(): Promise<unknown>;
  resetMemory(): Promise<{ ok: boolean }>;
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}
