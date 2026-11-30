import React, { useState, useRef, useEffect } from "react";
import { ArrowUp, ShieldCheck } from "lucide-react";

interface ChatInputProps {
  onSendMessage: (message: string) => void;
  disabled?: boolean;
  isPiiShieldActive: boolean;
  onTogglePiiShield: () => void;
  className?: string;
}

const QUICK_CHIPS = [
  "Compare Old vs New Regime for ₹15 Lakh",
  "Calculate Sec 87A rebate limit",
  "Check Section 80C and 80D deduction limits",
  "HRA exemption rules for metro cities",
];

export const ChatInput: React.FC<ChatInputProps> = ({
  onSendMessage,
  disabled = false,
  isPiiShieldActive,
  onTogglePiiShield,
  className = "",
}) => {
  const [text, setText] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 120)}px`;
    }
  }, [text]);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!text.trim() || disabled) return;
    onSendMessage(text.trim());
    setText("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className={`w-full flex flex-col gap-2 ${className}`}>
      {/* Subtle floating quick prompt pills */}
      <div className="flex items-center justify-center gap-1.5 overflow-x-auto pb-0.5 text-xs no-scrollbar">
        {QUICK_CHIPS.map((chip, i) => (
          <button
            key={i}
            onClick={() => onSendMessage(chip)}
            disabled={disabled}
            className="px-2.5 py-1 rounded-full bg-zinc-950/35 hover:bg-white/[0.1] border border-white/[0.1] hover:border-white/20 text-zinc-300 hover:text-white whitespace-nowrap font-sans text-[11px] backdrop-blur-md transition-all"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Floating Sheer Glass Capsule Input */}
      <form
        onSubmit={handleSubmit}
        className="relative rounded-2xl border border-white/[0.14] bg-zinc-950/35 backdrop-blur-2xl px-3 py-2 shadow-[0_12px_40px_rgba(0,0,0,0.45)] focus-within:border-white/30 transition-all"
      >
        <div className="flex items-end gap-2">
          <button
            type="button"
            onClick={onTogglePiiShield}
            className={`mb-0.5 p-1.5 rounded-lg border transition-colors flex-shrink-0 ${
              isPiiShieldActive
                ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/25"
                : "bg-white/[0.04] text-zinc-500 border-white/[0.08]"
            }`}
            title={`PII Shield: ${isPiiShieldActive ? "Active" : "Off"}`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
          </button>

          <textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask FineTax AI about taxes, salary structuring, wealth deductions..."
            rows={1}
            disabled={disabled}
            className="flex-1 bg-transparent resize-none outline-none text-zinc-100 placeholder-zinc-400 text-xs font-sans py-1.5 max-h-32 overflow-y-auto"
          />

          <button
            type="submit"
            disabled={!text.trim() || disabled}
            className="mb-0.5 p-1.5 rounded-xl bg-zinc-100 hover:bg-white disabled:opacity-25 text-zinc-950 font-medium transition-all shadow-sm flex items-center justify-center flex-shrink-0"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
};
