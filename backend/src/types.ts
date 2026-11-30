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
