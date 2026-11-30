import React from "react";
import { Sparkles, ArrowRight, ShieldAlert } from "lucide-react";

interface ScopeNoticeProps {
  onSelectPrompt: (prompt: string) => void;
  className?: string;
}

const TAX_PROMPTS = [
  "Compare Old vs New Tax Regime for ₹15 Lakh salary",
  "What is the Section 87A rebate limit for FY 2025-26?",
  "How much can I deduct under Section 80C and 80D?",
  "Calculate HRA exemption for ₹40,000 monthly rent",
  "Is NPS deduction of ₹50,000 available in New Regime?",
];

export const ScopeNotice: React.FC<ScopeNoticeProps> = ({ onSelectPrompt, className = "" }) => {
  return (
    <div className={`p-4 rounded-xl border border-amber-500/20 bg-amber-500/[0.04] ${className}`}>
      <div className="flex items-center gap-2 text-amber-400 mb-1.5">
        <ShieldAlert className="w-4 h-4 text-amber-400" />
        <h4 className="font-sans font-semibold text-xs tracking-tight text-amber-300">
          Scope Notice: Indian Taxation Domain Only
        </h4>
      </div>
      <p className="text-xs text-zinc-300 leading-relaxed mb-3 font-sans">
        FineTax is calibrated strictly for Indian Direct Taxes (Income Tax Act, 1961) and Indirect Taxes (GST).
        General or out-of-domain inquiries are redirected to protect calculation accuracy and compliance.
      </p>

      <div className="pt-2.5 border-t border-amber-500/15">
        <div className="flex items-center gap-1.5 text-xs text-amber-300/80 font-sans mb-2">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Recommended statutory questions:</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {TAX_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              onClick={() => onSelectPrompt(prompt)}
              className="text-left text-xs font-sans px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-white/[0.08] hover:border-white/20 text-zinc-300 hover:text-white transition-colors flex items-center gap-1.5 group"
            >
              <span>{prompt}</span>
              <ArrowRight className="w-3 h-3 text-zinc-500 group-hover:text-zinc-300 transition-colors" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
