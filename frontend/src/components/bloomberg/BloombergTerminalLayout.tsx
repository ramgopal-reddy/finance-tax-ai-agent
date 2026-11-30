import React, { useState, useMemo, useEffect, useRef } from "react";
import { ChatMessage as ChatMessageType, HoloTheme, AgentStage, TaxScenario } from "@/types";
import { WebGLQuantumCloud } from "@/components/hologram/WebGLQuantumCloud";
import { DynamicStageTicker } from "@/components/chat/DynamicStageTicker";
import { ChatMessage } from "@/components/chat/ChatMessage";
import { ChatInput } from "@/components/chat/ChatInput";
import { calculateTaxComparison, formatINR } from "@/utils/taxCalculator";
import {
  SlidersHorizontal,
  TrendingDown,
  Sparkles,
  FileText,
  ArrowRight,
  Database,
  Activity,
  Plus,
  History,
  RotateCcw,
  PanelLeftClose,
  PanelRightClose,
} from "lucide-react";

interface BloombergTerminalLayoutProps {
  theme: HoloTheme;
  messages: ChatMessageType[];
  isThinking: boolean;
  activeStage?: AgentStage;
  onSendMessage: (msg: string) => void;
  onSelectSection: (sectionId: string) => void;
  onResetSession: () => void;
  onNewSession: () => void;
  onOpenRecent: () => void;
  isPiiShieldActive: boolean;
  onTogglePiiShield: () => void;
}

export const BloombergTerminalLayout: React.FC<BloombergTerminalLayoutProps> = ({
  theme,
  messages,
  isThinking,
  activeStage,
  onSendMessage,
  onSelectSection,
  onResetSession,
  onNewSession,
  onOpenRecent,
  isPiiShieldActive,
  onTogglePiiShield,
}) => {
  const [showParams, setShowParams] = useState(true);
  const [showTelemetry, setShowTelemetry] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (messages.length > 0) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  const [scenario, setScenario] = useState<TaxScenario>({
    grossIncome: 1500000,
    isSalaried: true,
    deduction80C: 150000,
    deduction80D: 25000,
    deduction80CCD1B: 50000,
    hraExempt: 120000,
    homeLoanInterest80EEA: 0,
  });

  const calculation = useMemo(() => calculateTaxComparison(scenario), [scenario]);

  const handleTransmitScenario = () => {
    const text = `Evaluate financial and tax strategy for gross package of ${formatINR(
      scenario.grossIncome
    )}, Section 80C of ${formatINR(scenario.deduction80C)}, Section 80D of ${formatINR(
      scenario.deduction80D
    )}, NPS (80CCD 1B) of ${formatINR(scenario.deduction80CCD1B)}, and HRA exemption of ${formatINR(
      scenario.hraExempt
    )}. Compare both regimes.`;
    onSendMessage(text);
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden relative w-full h-full bg-[#060609] text-zinc-100">
      {/* 1. FULL-BLEED 65,000-PARTICLE 3D WEBGL CORE */}
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        <WebGLQuantumCloud
          theme={theme}
          isThinking={isThinking}
          takeover={isThinking}
          particleCount={65000}
        />
      </div>

      {/* 2. TOP FLOATING GLASS PILLS (Session + Wing Toggles) */}
      <div
        className={`absolute top-3 inset-x-4 sm:inset-x-6 z-20 flex items-center justify-between gap-2 transition-opacity duration-500 ${
          isThinking ? "opacity-0 pointer-events-none" : "opacity-100"
        }`}
      >
        <div className="flex items-center gap-1.5">
          <button
            onClick={onNewSession}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-full glass-pill text-zinc-200 hover:text-white hover:border-white/25 text-[11px] font-sans transition-all"
            title="Start New Session"
          >
            <Plus className="w-3 h-3 text-[var(--color-primary)]" />
            <span>New</span>
          </button>
          <button
            onClick={onOpenRecent}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-full glass-pill text-zinc-200 hover:text-white hover:border-white/25 text-[11px] font-sans transition-all"
            title="Recent Chats"
          >
            <History className="w-3 h-3 text-[var(--color-primary)]" />
            <span>Recent</span>
          </button>
          {messages.length > 0 && (
            <button
              onClick={onResetSession}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-full glass-pill text-zinc-400 hover:text-rose-300 hover:border-rose-500/30 text-[11px] font-sans transition-all"
              title="Clear Session Memory"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
        </div>

        <div className="hidden lg:flex items-center gap-1.5">
          <button
            onClick={() => setShowParams(!showParams)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full glass-pill text-[11px] font-sans transition-all ${
              showParams
                ? "text-white border-[var(--color-primary)]/40"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            {showParams ? (
              <PanelLeftClose className="w-3 h-3 text-[var(--color-primary)]" />
            ) : (
              <SlidersHorizontal className="w-3 h-3" />
            )}
            <span>Parameters</span>
          </button>
          <button
            onClick={() => setShowTelemetry(!showTelemetry)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full glass-pill text-[11px] font-sans transition-all ${
              showTelemetry
                ? "text-white border-[var(--color-primary)]/40"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            {showTelemetry ? (
              <PanelRightClose className="w-3 h-3 text-[var(--color-primary)]" />
            ) : (
              <Activity className="w-3 h-3" />
            )}
            <span>Telemetry</span>
          </button>
        </div>
      </div>

      {/* 3. TAKEOVER TICKER DURING THINKING */}
      {isThinking && (
        <div className="absolute inset-x-0 bottom-28 z-30 px-4 flex flex-col items-center justify-end pointer-events-none animate-in fade-in duration-500">
          <DynamicStageTicker currentStage={activeStage} className="pointer-events-auto" />
        </div>
      )}

      {/* 4. SPATIAL FLOATING COCKPIT-STYLE TERMINAL WORKSPACE */}
      <div
        className={`flex-1 flex items-stretch gap-4 px-4 sm:px-6 pt-12 pb-4 overflow-hidden relative z-10 transition-all duration-700 ${
          isThinking ? "opacity-15 scale-[0.97] blur-[2px] pointer-events-none" : "opacity-100 scale-100"
        }`}
      >
        {/* LEFT WING: Sheer Floating Strategy Parameters */}
        {showParams && (
          <aside className="hidden lg:flex w-80 xl:w-[330px] shrink-0 flex-col rounded-2xl glass-card-sheer overflow-hidden">
            <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                <h3 className="font-sans text-[11px] uppercase tracking-wider font-semibold text-zinc-200">
                  Strategy Matrix
                </h3>
              </div>
              <span className="font-mono text-[10px] text-zinc-400 px-2 py-0.5 rounded-full bg-white/[0.05] border border-white/[0.08]">
                Live Calc
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 font-mono text-xs tabular-nums no-scrollbar">
              <div>
                <div className="flex justify-between text-zinc-300 mb-1">
                  <span className="font-sans text-[11px] text-zinc-400">Gross Income</span>
                  <span className="font-semibold text-white">{formatINR(scenario.grossIncome)}</span>
                </div>
                <input
                  type="range"
                  min={300000}
                  max={5000000}
                  step={50000}
                  value={scenario.grossIncome}
                  onChange={(e) => setScenario({ ...scenario, grossIncome: Number(e.target.value) })}
                  className="w-full accent-[var(--color-primary)] bg-white/10 h-1 rounded-lg cursor-pointer"
                />
                <div className="flex justify-between text-[9px] text-zinc-500 mt-0.5 font-sans">
                  <span>₹3L</span>
                  <span>₹25L</span>
                  <span>₹50L</span>
                </div>
              </div>

              <div className="flex items-center justify-between py-1.5 border-y border-white/[0.06]">
                <span className="font-sans text-[11px] text-zinc-400">Salaried</span>
                <label className="flex items-center gap-1.5 cursor-pointer font-sans text-[11px] text-zinc-300">
                  <input
                    type="checkbox"
                    checked={scenario.isSalaried}
                    onChange={(e) => setScenario({ ...scenario, isSalaried: e.target.checked })}
                    className="rounded accent-[var(--color-primary)]"
                  />
                  <span className="text-zinc-400">
                    {scenario.isSalaried ? "Std. Deduction" : "None"}
                  </span>
                </label>
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span className="font-sans text-[11px] text-zinc-400">Sec. 80C (PPF / ELSS)</span>
                  <span className="font-medium text-emerald-400">{formatINR(scenario.deduction80C)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={150000}
                  step={10000}
                  value={scenario.deduction80C}
                  onChange={(e) => setScenario({ ...scenario, deduction80C: Number(e.target.value) })}
                  className="w-full accent-emerald-400 bg-white/10 h-1 rounded-lg cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span className="font-sans text-[11px] text-zinc-400">Sec. 80D (Health)</span>
                  <span className="font-medium text-emerald-400">{formatINR(scenario.deduction80D)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100000}
                  step={5000}
                  value={scenario.deduction80D}
                  onChange={(e) => setScenario({ ...scenario, deduction80D: Number(e.target.value) })}
                  className="w-full accent-emerald-400 bg-white/10 h-1 rounded-lg cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span className="font-sans text-[11px] text-zinc-400">NPS (80CCD 1B)</span>
                  <span className="font-medium text-amber-400">{formatINR(scenario.deduction80CCD1B)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={50000}
                  step={5000}
                  value={scenario.deduction80CCD1B}
                  onChange={(e) =>
                    setScenario({ ...scenario, deduction80CCD1B: Number(e.target.value) })
                  }
                  className="w-full accent-amber-400 bg-white/10 h-1 rounded-lg cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span className="font-sans text-[11px] text-zinc-400">HRA Exemption</span>
                  <span className="font-medium text-emerald-400">{formatINR(scenario.hraExempt)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={500000}
                  step={20000}
                  value={scenario.hraExempt}
                  onChange={(e) => setScenario({ ...scenario, hraExempt: Number(e.target.value) })}
                  className="w-full accent-emerald-400 bg-white/10 h-1 rounded-lg cursor-pointer"
                />
              </div>
            </div>

            {/* Regime Comparison Diff Footer */}
            <div className="p-3.5 border-t border-white/[0.08] bg-black/25 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-sans">
                <span className="text-zinc-400">Optimal Path</span>
                <span className="text-emerald-400 flex items-center gap-1 font-semibold">
                  <TrendingDown className="w-3 h-3" />
                  {calculation.recommendedRegime === "new" ? "New Regime" : "Old Regime"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
                <div
                  className={`p-2 rounded-xl border transition-all ${
                    calculation.recommendedRegime === "new"
                      ? "bg-emerald-500/[0.1] border-emerald-500/35"
                      : "bg-white/[0.03] border-white/[0.07]"
                  }`}
                >
                  <div className="text-[10px] text-zinc-400 font-sans">New (115BAC)</div>
                  <div className="text-xs font-semibold text-white mt-0.5">
                    {formatINR(calculation.newRegime.totalTax)}
                  </div>
                </div>
                <div
                  className={`p-2 rounded-xl border transition-all ${
                    calculation.recommendedRegime === "old"
                      ? "bg-emerald-500/[0.1] border-emerald-500/35"
                      : "bg-white/[0.03] border-white/[0.07]"
                  }`}
                >
                  <div className="text-[10px] text-zinc-400 font-sans">Old Regime</div>
                  <div className="text-xs font-semibold text-white mt-0.5">
                    {formatINR(calculation.oldRegime.totalTax)}
                  </div>
                </div>
              </div>

              <div className="px-2.5 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.07] flex items-center justify-between text-[11px] font-mono tabular-nums">
                <span className="text-zinc-400 font-sans">Net Saved:</span>
                <span className="font-semibold text-emerald-400">+{formatINR(calculation.savings)}</span>
              </div>

              <button
                onClick={handleTransmitScenario}
                disabled={isThinking}
                className="w-full py-2 rounded-xl bg-zinc-100 hover:bg-white disabled:opacity-30 text-zinc-950 font-medium text-xs font-sans flex items-center justify-center gap-1.5 transition-all shadow-sm"
              >
                <span>Transmit to AI Engine</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </aside>
        )}

        {/* CENTER STREAM: Open Cockpit Spatial Chat over the 3D Core */}
        <main className="flex-1 min-w-0 flex flex-col h-full overflow-hidden">
          <div className="flex-1 overflow-y-auto px-2 sm:px-4 pb-3 space-y-1">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-end pb-6 text-center select-none pointer-events-none">
                <div className="px-5 py-3.5 rounded-2xl glass-card-sheer max-w-md">
                  <div className="inline-flex items-center gap-1.5 text-xs font-sans font-semibold text-white mb-1">
                    <Sparkles className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                    <span>Financial Terminal • Real-Time Audit Matrix</span>
                  </div>
                  <p className="text-[11px] text-zinc-300 leading-relaxed">
                    Tune salary & deduction sliders on the left, inspect statutory clauses on the right, or query the engine below.
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex flex-col w-full space-y-1">
                {messages.map((m) => (
                  <ChatMessage
                    key={m.id}
                    message={m}
                    onSelectSection={onSelectSection}
                    onSelectPrompt={onSendMessage}
                  />
                ))}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          <div className="w-full max-w-2xl mx-auto pt-1">
            <ChatInput
              onSendMessage={onSendMessage}
              disabled={isThinking}
              isPiiShieldActive={isPiiShieldActive}
              onTogglePiiShield={onTogglePiiShield}
            />
          </div>
        </main>

        {/* RIGHT WING: Sheer Floating Telemetry & Statutory Clauses */}
        {showTelemetry && (
          <aside className="hidden lg:flex w-80 xl:w-[330px] shrink-0 flex-col rounded-2xl glass-card-sheer overflow-hidden">
            <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                <h3 className="font-sans text-[11px] uppercase tracking-wider font-semibold text-zinc-200">
                  Telemetry & Statutes
                </h3>
              </div>
              <span className="font-mono text-[10px] text-emerald-400 font-medium">● Online</span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 no-scrollbar">
              {/* Confidence Meter */}
              <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.07] space-y-2">
                <div className="flex items-center justify-between text-xs font-sans">
                  <span className="text-zinc-400">Fidelity Score</span>
                  <span className="text-[var(--color-primary)] font-semibold font-mono tabular-nums">
                    99.4%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div className="h-full bg-[var(--color-primary)] w-[99.4%]" />
                </div>
                <div className="flex justify-between text-[10px] font-mono text-zinc-500">
                  <span>Math: 100%</span>
                  <span>RAG: 98.7%</span>
                </div>
              </div>

              {/* Audit Trail Log */}
              <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.07] space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-sans font-medium text-zinc-300">
                  <Database className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                  <span>Live Audit Trail</span>
                </div>
                <div className="space-y-1 font-mono text-[10px] text-zinc-400 tabular-nums">
                  <div className="text-emerald-400">[01] Gross: {formatINR(scenario.grossIncome)}</div>
                  <div className="text-zinc-300">
                    [02] Std Deduction: {scenario.isSalaried ? "Active" : "None"}
                  </div>
                  <div className="text-zinc-300">
                    [03] Deductions: {formatINR(calculation.oldRegime.totalDeductions)}
                  </div>
                  <div className="text-emerald-400 font-medium">
                    [04] Optimal: {calculation.recommendedRegime.toUpperCase()} REGIME
                  </div>
                </div>
              </div>

              {/* Statutory Clauses */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-sans font-medium text-zinc-300 px-1">
                  <FileText className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                  <span>Statutory Reference</span>
                </div>
                {[
                  { id: "115BAC", name: "Section 115BAC", desc: "Default Concessional Regime" },
                  { id: "87A", name: "Section 87A", desc: "Rebate up to ₹7L Taxable" },
                  { id: "80C", name: "Section 80C", desc: "PPF / ELSS (Max ₹1.5L)" },
                  { id: "80D", name: "Section 80D", desc: "Health Insurance Premium" },
                  { id: "80CCD(1B)", name: "Section 80CCD(1B)", desc: "NPS Tier-1 (Max ₹50k)" },
                  { id: "10(13A)", name: "Section 10(13A)", desc: "House Rent Allowance" },
                ].map((statute) => (
                  <button
                    key={statute.id}
                    onClick={() => onSelectSection(statute.id)}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.06] hover:border-white/[0.14] text-left transition-all group"
                  >
                    <div>
                      <div className="text-xs font-medium text-zinc-200 group-hover:text-[var(--color-primary)] transition-colors">
                        {statute.name}
                      </div>
                      <div className="text-[10px] text-zinc-500 font-mono">{statute.desc}</div>
                    </div>
                    <ArrowRight className="w-3 h-3 text-zinc-600 group-hover:text-[var(--color-primary)] transition-colors" />
                  </button>
                ))}
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
