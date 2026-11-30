import React, { useEffect, useState } from "react";
import { AgentStage } from "@/types";
import { ShieldCheck, Compass, Database, Calculator, FileText, CheckCircle2, Loader2 } from "lucide-react";

interface DynamicStageTickerProps {
  currentStage?: AgentStage;
  className?: string;
}

interface StageDetail {
  id: AgentStage;
  stepNumber: string;
  name: string;
  icon: React.FC<{ className?: string }>;
  keywords: string[];
}

const STAGE_DETAILS: Record<string, StageDetail> = {
  gatekeeper: {
    id: "gatekeeper",
    stepNumber: "01 / 06",
    name: "PII Cryptographic Guard",
    icon: ShieldCheck,
    keywords: [
      "Client-side Token Sanitization",
      "Masking PAN, Aadhaar & Financial Data",
      "Validating Input Threat Guardrails",
    ],
  },
  supervisor: {
    id: "supervisor",
    stepNumber: "02 / 06",
    name: "Intent & Graph Router",
    icon: Compass,
    keywords: [
      "Semantic Query Decomposition",
      "Checking KV Semantic FAQ Cache",
      "Routing to Autonomous Financial Agent",
    ],
  },
  researcher: {
    id: "researcher",
    stepNumber: "03 / 06",
    name: "Statutory & RAG Retrieval",
    icon: Database,
    keywords: [
      "Querying Dense Vector Embeddings",
      "Scanning Tax Codes & Official Circulars",
      "RRF Reciprocal Rank Fusion Ranking",
    ],
  },
  calculator: {
    id: "calculator",
    stepNumber: "04 / 06",
    name: "Deterministic Financial Engine",
    icon: Calculator,
    keywords: [
      "Computing Section 115BAC Slabs",
      "Evaluating Chapter VI-A Deductions",
      "Resolving Section 87A & 4% Cess Delta",
    ],
  },
  synthesize: {
    id: "synthesize",
    stepNumber: "05 / 06",
    name: "Fiduciary Synthesis Core",
    icon: FileText,
    keywords: [
      "Drafting Comparative Breakdown",
      "Binding Legislative Clauses & Citations",
      "Formulating Optimal Financial Strategy",
    ],
  },
  auditor: {
    id: "auditor",
    stepNumber: "06 / 06",
    name: "Compliance & Faithfulness Audit",
    icon: CheckCircle2,
    keywords: [
      "Verifying Mathematical Exact-Match",
      "Auditing Citations Against Law",
      "Finalizing Autonomous Advisory Turn",
    ],
  },
};

export const DynamicStageTicker: React.FC<DynamicStageTickerProps> = ({
  currentStage = "gatekeeper",
  className = "",
}) => {
  const [keywordIndex, setKeywordIndex] = useState(0);

  const stage = STAGE_DETAILS[currentStage] || STAGE_DETAILS.gatekeeper;
  const Icon = stage.icon;

  // Cycle keywords dynamically every 1500ms
  useEffect(() => {
    const interval = setInterval(() => {
      setKeywordIndex((prev) => (prev + 1) % stage.keywords.length);
    }, 1500);
    return () => clearInterval(interval);
  }, [stage]);

  // Reset keyword index when stage changes
  useEffect(() => {
    setKeywordIndex(0);
  }, [currentStage]);

  return (
    <div
      className={`w-full max-w-lg mx-auto flex flex-col items-center text-center p-4 rounded-2xl glass-card-sheer bg-zinc-950/40 border border-white/[0.12] backdrop-blur-2xl shadow-2xl transition-all duration-500 animate-in fade-in slide-in-from-bottom-3 ${className}`}
    >
      {/* Stage Number & Title */}
      <div className="flex items-center gap-2 mb-1.5">
        <span className="font-mono text-[10px] tracking-wider text-indigo-400 bg-indigo-500/10 border border-indigo-500/20 px-2 py-0.5 rounded-md font-medium">
          STAGE {stage.stepNumber}
        </span>
        <div className="flex items-center gap-1.5 font-sans font-semibold text-sm text-zinc-100">
          <Icon className="w-4 h-4 text-indigo-400 animate-pulse" />
          <span>{stage.name}</span>
        </div>
      </div>

      {/* Dynamic Streaming Keyword (one after another) */}
      <div className="h-6 flex items-center justify-center">
        <div
          key={`${stage.id}-${keywordIndex}`}
          className="font-mono text-xs text-zinc-300 flex items-center gap-1.5 transition-all duration-300 animate-in fade-in"
        >
          <Loader2 className="w-3 h-3 text-indigo-400 animate-spin" />
          <span>{stage.keywords[keywordIndex]}</span>
        </div>
      </div>

      {/* Micro Progress Bar */}
      <div className="w-48 h-1 bg-zinc-800 rounded-full mt-3 overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all duration-500"
          style={{
            width: `${((parseInt(stage.stepNumber.split(" ")[0]) || 1) / 6) * 100}%`,
          }}
        />
      </div>
    </div>
  );
};
