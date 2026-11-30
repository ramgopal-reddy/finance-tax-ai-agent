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
  timestamp: number;
  isStreaming?: boolean;
  activeStage?: AgentStage;
  feedback?: 1 | -1;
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
