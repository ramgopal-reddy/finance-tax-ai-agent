import React, { useEffect, useState } from "react";
import { CLAUDE_SPINNER_VERBS, getVerbForStage } from "@/utils/spinnerVerbs";
import { Loader2 } from "lucide-react";

interface ClaudeSpinnerProps {
  activeStage?: string;
  isThinking: boolean;
  className?: string;
}

export const ClaudeSpinner: React.FC<ClaudeSpinnerProps> = ({
  activeStage,
  isThinking,
  className = "",
}) => {
  const [verbIndex, setVerbIndex] = useState(0);

  // Cycle random verb every 2200ms when no stage is locked
  useEffect(() => {
    if (!isThinking) return;
    const verbInterval = setInterval(() => {
      setVerbIndex(Math.floor(Math.random() * CLAUDE_SPINNER_VERBS.length));
    }, 2200);
    return () => clearInterval(verbInterval);
  }, [isThinking]);

  if (!isThinking) return null;

  const currentVerb = activeStage
    ? getVerbForStage(activeStage)
    : `${CLAUDE_SPINNER_VERBS[verbIndex]}…`;

  return (
    <div
      className={`inline-flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-900/80 border border-white/[0.08] backdrop-blur-md animate-subtle-float select-none shadow-sm ${className}`}
    >
      <Loader2 className="w-3.5 h-3.5 text-[var(--color-primary)] animate-spin" />
      <span className="font-mono text-xs tracking-tight text-zinc-300 font-medium">
        {currentVerb}
      </span>
    </div>
  );
};
