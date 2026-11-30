import React, { useState, useMemo, useEffect, useRef } from "react";
import { ChatMessage as ChatMessageType, CustomLineItem, FilingContext, HoloTheme, AgentStage, StartupContext } from "@/types";
import { WebGLQuantumCloud } from "@/components/hologram/WebGLQuantumCloud";
import { DynamicStageTicker } from "@/components/chat/DynamicStageTicker";
import { ChatMessage } from "@/components/chat/ChatMessage";
import { ChatInput } from "@/components/chat/ChatInput";
import { calculateNewRegimeLive, calculateStartupLive, formatINR } from "@/utils/taxCalculator";
import {
  SlidersHorizontal,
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
  Trash2,
  Building2,
  UserCheck,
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
  filingContext?: FilingContext;
  onChangeFilingContext?: (ctx: FilingContext) => void;
  startupContext?: StartupContext;
  onChangeStartupContext?: (ctx: StartupContext) => void;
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
  filingContext: propFilingCtx,
  onChangeFilingContext,
  startupContext: propStartupCtx,
  onChangeStartupContext,
}) => {
  const [showParams, setShowParams] = useState(true);
  const [showTelemetry, setShowTelemetry] = useState(true);
  const [matrixMode, setMatrixMode] = useState<"individual" | "startup">("individual");
  const [customLabel, setCustomLabel] = useState("");
  const [customAmount, setCustomAmount] = useState("");
  const [customCategory, setCustomCategory] = useState<CustomLineItem["category"]>("income");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (messages.length > 0) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  const [localFiling, setLocalFiling] = useState<FilingContext>({
    assessment_year: "2026-27",
    residential_status: "Resident",
    employment_type: "Salaried",
    gross_salary_income: 1350000,
    standard_deduction_applicable: true,
    employer_nps_contribution: 0,
    capital_gains_stcg: 0,
    capital_gains_ltcg: 0,
    tds_salary: 0,
    advance_tax_paid: 0,
    custom_items: [],
  });

  const [localStartup, setLocalStartup] = useState<StartupContext>({
    entity_structure: "PvtLtd",
    dpiit_recognized: true,
    sec_80iac_approved: true,
    annual_revenue: 8500000,
    net_profit: 2400000,
    rd_expenditure: 450000,
    tech_capex: 600000,
    founder_salary: 1200000,
    custom_items: [],
  });

  const filing = propFilingCtx ?? localFiling;
  const setFiling = (next: FilingContext) => {
    if (onChangeFilingContext) onChangeFilingContext(next);
    else setLocalFiling(next);
  };

  const startup = propStartupCtx ?? localStartup;
  const setStartup = (next: StartupContext) => {
    if (onChangeStartupContext) onChangeStartupContext(next);
    else setLocalStartup(next);
  };

  const filingCalc = useMemo(() => calculateNewRegimeLive(filing), [filing]);
  const startupCalc = useMemo(() => calculateStartupLive(startup), [startup]);

  const parseNum = (v: string): number => {
    const cleaned = v.replace(/[^0-9]/g, "");
    return cleaned ? parseInt(cleaned, 10) : 0;
  };

  const handleAddCustomItem = () => {
    const amt = parseNum(customAmount);
    if (!customLabel.trim() || amt <= 0) return;
    const item: CustomLineItem = {
      id: "ci-" + Date.now(),
      label: customLabel.trim(),
      category: customCategory,
      amount: amt,
    };
    setFiling({ ...filing, custom_items: [...(filing.custom_items || []), item] });
    setCustomLabel("");
    setCustomAmount("");
  };

  const handleRemoveCustomItem = (id: string) => {
    setFiling({ ...filing, custom_items: (filing.custom_items || []).filter((i) => i.id !== id) });
  };

  const handleTransmitScenario = () => {
    if (matrixMode === "startup") {
      const text = `Analyze Startup & Founder tax strategy (${startup.entity_structure}, DPIIT=${startup.dpiit_recognized}, 80-IAC=${startup.sec_80iac_approved}) with Revenue ${formatINR(
        startup.annual_revenue || 0
      )}, Net Profit ${formatINR(startup.net_profit || 0)}, R&D ${formatINR(startup.rd_expenditure || 0)}, Tech Capex ${formatINR(
        startup.tech_capex || 0
      )}, and Founder Salary ${formatINR(startup.founder_salary || 0)}.`;
      onSendMessage(text);
      return;
    }
    const text = `Compute my AY 2026-27 New Tax Regime filing summary & ITR recommendation for Salary ${formatINR(
      filing.gross_salary_income || 0
    )}, STCG ${formatINR(filing.capital_gains_stcg || 0)}, LTCG ${formatINR(filing.capital_gains_ltcg || 0)}, Employer NPS 80CCD(2) ${formatINR(
      filing.employer_nps_contribution || 0
    )}, and TDS/Advance Tax ${formatINR((filing.tds_salary || 0) + (filing.advance_tax_paid || 0))}.`;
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
        {/* LEFT WING: Dynamic Exact-Number Tax & Startup Matrix */}
        {showParams && (
          <aside className="hidden lg:flex w-80 xl:w-[340px] shrink-0 flex-col rounded-2xl glass-card-sheer overflow-hidden">
            <div className="px-4 py-2.5 border-b border-white/[0.08] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                <h3 className="font-sans text-[11px] uppercase tracking-wider font-semibold text-zinc-200">
                  {matrixMode === "individual" ? "AY 2026-27 Filing" : "Startup & Founder"}
                </h3>
              </div>
              <div className="flex items-center gap-1 bg-white/[0.04] p-0.5 rounded-lg border border-white/[0.08]">
                <button
                  onClick={() => setMatrixMode("individual")}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-sans flex items-center gap-1 transition-all ${
                    matrixMode === "individual" ? "bg-[var(--color-primary)]/25 text-white font-medium" : "text-zinc-400 hover:text-zinc-200"
                  }`}
                  title="Individual New Tax Regime (AY 2026-27)"
                >
                  <UserCheck className="w-3 h-3" />
                  <span>Filing</span>
                </button>
                <button
                  onClick={() => setMatrixMode("startup")}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-sans flex items-center gap-1 transition-all ${
                    matrixMode === "startup" ? "bg-[var(--color-primary)]/25 text-white font-medium" : "text-zinc-400 hover:text-zinc-200"
                  }`}
                  title="Startup & Founder Mode (80-IAC / 115BAA / ESOP)"
                >
                  <Building2 className="w-3 h-3" />
                  <span>Startup</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 font-mono text-xs tabular-nums no-scrollbar">
              {matrixMode === "individual" ? (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-sans text-[10px] text-zinc-400 mb-1">Employment</label>
                      <select
                        value={filing.employment_type || "Salaried"}
                        onChange={(e) => setFiling({ ...filing, employment_type: e.target.value as FilingContext["employment_type"] })}
                        className="w-full bg-black/40 border border-white/[0.1] rounded-lg px-2 py-1.5 text-[11px] font-sans text-zinc-100 focus:outline-none focus:border-[var(--color-primary)]"
                      >
                        <option value="Salaried">Salaried</option>
                        <option value="Pensioner">Pensioner</option>
                        <option value="Freelancer-Consultant">Freelancer</option>
                        <option value="Business">Business</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-sans text-[10px] text-zinc-400 mb-1">Status</label>
                      <select
                        value={filing.residential_status || "Resident"}
                        onChange={(e) => setFiling({ ...filing, residential_status: e.target.value as FilingContext["residential_status"] })}
                        className="w-full bg-black/40 border border-white/[0.1] rounded-lg px-2 py-1.5 text-[11px] font-sans text-zinc-100 focus:outline-none focus:border-[var(--color-primary)]"
                      >
                        <option value="Resident">Resident</option>
                        <option value="RNOR">RNOR</option>
                        <option value="NRI">NRI</option>
                      </select>
                    </div>
                  </div>

                  {[
                    { key: "gross_salary_income", label: "Gross Salary / Receipts (₹)" },
                    { key: "capital_gains_stcg", label: "STCG Equity Sec. 111A (₹)" },
                    { key: "capital_gains_ltcg", label: "LTCG Equity Sec. 112A (₹)" },
                    { key: "savings_interest", label: "Savings / FD Interest (₹)" },
                    { key: "employer_nps_contribution", label: "Employer NPS 80CCD(2) (₹)" },
                    { key: "tds_salary", label: "TDS + Advance Tax Paid (₹)" },
                  ].map((field) => (
                    <div key={field.key}>
                      <div className="flex justify-between text-[10px] mb-1">
                        <span className="font-sans text-zinc-400">{field.label}</span>
                        <span className="text-zinc-300">{formatINR((filing as any)[field.key] || 0)}</span>
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={(filing as any)[field.key] || ""}
                        placeholder="e.g. 814500"
                        onChange={(e) => setFiling({ ...filing, [field.key]: parseNum(e.target.value) })}
                        className="w-full bg-black/40 border border-white/[0.1] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[var(--color-primary)]"
                      />
                    </div>
                  ))}

                  {/* Dynamic Custom Line Items (Health, Medical, Misc Income, Credits) */}
                  <div className="pt-2 border-t border-white/[0.07] space-y-2">
                    <div className="font-sans text-[10px] uppercase tracking-wider text-zinc-400 font-semibold">
                      Custom Exact Items (e.g. 156284)
                    </div>
                    {(filing.custom_items || []).map((item) => (
                      <div key={item.id} className="flex items-center justify-between gap-2 bg-white/[0.04] px-2 py-1 rounded-lg border border-white/[0.06]">
                        <div className="min-w-0">
                          <div className="text-[11px] font-sans text-zinc-200 truncate">{item.label}</div>
                          <div className="text-[9px] text-zinc-400 uppercase">{item.category}</div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[11px] text-emerald-400">{formatINR(item.amount)}</span>
                          <button onClick={() => handleRemoveCustomItem(item.id)} className="text-zinc-500 hover:text-red-400">
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                    <div className="flex flex-col gap-1.5">
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={customLabel}
                          placeholder="Label (e.g. Health / Bonus)"
                          onChange={(e) => setCustomLabel(e.target.value)}
                          className="flex-1 min-w-0 bg-black/40 border border-white/[0.1] rounded-lg px-2 py-1 text-[11px] font-sans text-white focus:outline-none"
                        />
                        <select
                          value={customCategory}
                          onChange={(e) => setCustomCategory(e.target.value as CustomLineItem["category"])}
                          className="bg-black/40 border border-white/[0.1] rounded-lg px-1.5 py-1 text-[10px] font-sans text-zinc-200"
                        >
                          <option value="income">+Inc</option>
                          <option value="deduction">-Ded</option>
                          <option value="tax_credit">+TDS</option>
                        </select>
                      </div>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={customAmount}
                          placeholder="Exact ₹ (e.g. 156284)"
                          onChange={(e) => setCustomAmount(e.target.value.replace(/[^0-9]/g, ""))}
                          className="flex-1 min-w-0 bg-black/40 border border-white/[0.1] rounded-lg px-2 py-1 text-[11px] text-white focus:outline-none"
                        />
                        <button
                          onClick={handleAddCustomItem}
                          className="px-2.5 py-1 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.1] text-[11px] font-sans text-zinc-200 flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-sans text-[10px] text-zinc-400 mb-1">Entity Structure</label>
                      <select
                        value={startup.entity_structure || "PvtLtd"}
                        onChange={(e) => setStartup({ ...startup, entity_structure: e.target.value as StartupContext["entity_structure"] })}
                        className="w-full bg-black/40 border border-white/[0.1] rounded-lg px-2 py-1.5 text-[11px] font-sans text-zinc-100 focus:outline-none"
                      >
                        <option value="PvtLtd">Pvt Ltd (115BAA)</option>
                        <option value="LLP">LLP</option>
                        <option value="SoleProp">Sole Prop</option>
                      </select>
                    </div>
                    <div className="flex flex-col justify-end gap-1 pb-1">
                      <label className="flex items-center gap-1.5 cursor-pointer font-sans text-[10px] text-zinc-300">
                        <input
                          type="checkbox"
                          checked={Boolean(startup.dpiit_recognized)}
                          onChange={(e) => setStartup({ ...startup, dpiit_recognized: e.target.checked })}
                          className="rounded accent-[var(--color-primary)]"
                        />
                        <span>DPIIT Recognized</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer font-sans text-[10px] text-zinc-300">
                        <input
                          type="checkbox"
                          checked={Boolean(startup.sec_80iac_approved)}
                          onChange={(e) => setStartup({ ...startup, sec_80iac_approved: e.target.checked })}
                          className="rounded accent-emerald-400"
                        />
                        <span>Sec. 80-IAC Holiday</span>
                      </label>
                    </div>
                  </div>

                  {[
                    { key: "annual_revenue", label: "Annual Revenue (₹)" },
                    { key: "net_profit", label: "Pre-Tax Net Profit (₹)" },
                    { key: "rd_expenditure", label: "R&D Spend Sec. 35(2AB) (₹)" },
                    { key: "tech_capex", label: "Tech / IT Capex Sec. 32 (₹)" },
                    { key: "founder_salary", label: "Founder Annual Salary (₹)" },
                  ].map((field) => (
                    <div key={field.key}>
                      <div className="flex justify-between text-[10px] mb-1">
                        <span className="font-sans text-zinc-400">{field.label}</span>
                        <span className="text-zinc-300">{formatINR((startup as any)[field.key] || 0)}</span>
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={(startup as any)[field.key] || ""}
                        placeholder="e.g. 814500"
                        onChange={(e) => setStartup({ ...startup, [field.key]: parseNum(e.target.value) })}
                        className="w-full bg-black/40 border border-white/[0.1] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[var(--color-primary)]"
                      />
                    </div>
                  ))}
                </>
              )}
            </div>

            {/* Live Summary Footer */}
            <div className="p-3.5 border-t border-white/[0.08] bg-black/25 space-y-2">
              {matrixMode === "individual" ? (
                <>
                  <div className="flex items-center justify-between text-[11px] font-sans">
                    <span className="text-zinc-400">AY 2026-27 New Regime</span>
                    <span className="px-2 py-0.5 rounded bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 font-mono text-[10px]">
                      {filingCalc.recommended_itr_form}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
                    <div className="p-2 rounded-xl border bg-white/[0.03] border-white/[0.07]">
                      <div className="text-[10px] text-zinc-400 font-sans">Taxable Income</div>
                      <div className="text-xs font-semibold text-white mt-0.5">{formatINR(filingCalc.net_taxable_income)}</div>
                    </div>
                    <div className="p-2 rounded-xl border bg-emerald-500/[0.08] border-emerald-500/30">
                      <div className="text-[10px] text-zinc-400 font-sans">Gross Tax</div>
                      <div className="text-xs font-semibold text-white mt-0.5">{formatINR(filingCalc.gross_tax_liability)}</div>
                    </div>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.07] flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <span className="text-zinc-400 font-sans">
                      {filingCalc.net_tax_payable_or_refund >= 0 ? "Net Payable:" : "Refund Due:"}
                    </span>
                    <span className={`font-semibold ${filingCalc.net_tax_payable_or_refund >= 0 ? "text-amber-400" : "text-emerald-400"}`}>
                      {formatINR(Math.abs(filingCalc.net_tax_payable_or_refund))}
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
                    <div className="p-2 rounded-xl border bg-white/[0.03] border-white/[0.07]">
                      <div className="text-[10px] text-zinc-400 font-sans">Corp Tax (80-IAC)</div>
                      <div className="text-xs font-semibold text-emerald-400 mt-0.5">{formatINR(startupCalc.corporate_tax_with_80iac)}</div>
                    </div>
                    <div className="p-2 rounded-xl border bg-white/[0.03] border-white/[0.07]">
                      <div className="text-[10px] text-zinc-400 font-sans">80-IAC Saved</div>
                      <div className="text-xs font-semibold text-white mt-0.5">{formatINR(startupCalc.tax_saved_80iac)}</div>
                    </div>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.07] flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <span className="text-zinc-400 font-sans">GST ITC + 40% Dep:</span>
                    <span className="font-semibold text-emerald-400">
                      {formatINR(startupCalc.gst_itc_credit + startupCalc.tech_depreciation_sec32)}
                    </span>
                  </div>
                </>
              )}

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
                  {matrixMode === "individual" ? (
                    <>
                      <div className="text-emerald-400">[01] Gross: {formatINR(filingCalc.gross_total_income)}</div>
                      <div className="text-zinc-300">[02] Deductions: {formatINR(filingCalc.total_allowable_deductions)}</div>
                      <div className="text-zinc-300">[03] 87A + Relief: {formatINR(filingCalc.section_87a_rebate_applied + filingCalc.marginal_relief_applied)}</div>
                      <div className="text-emerald-400 font-medium">[04] ITR Form: {filingCalc.recommended_itr_form}</div>
                    </>
                  ) : (
                    <>
                      <div className="text-emerald-400">[01] Revenue: {formatINR(startupCalc.annual_revenue)}</div>
                      <div className="text-zinc-300">[02] R&D 35(2AB): {formatINR(startupCalc.rd_deduction_35_2ab)}</div>
                      <div className="text-zinc-300">[03] Tech Dep + ITC: {formatINR(startupCalc.tech_depreciation_sec32 + startupCalc.gst_itc_credit)}</div>
                      <div className="text-emerald-400 font-medium">[04] 80-IAC Saved: {formatINR(startupCalc.tax_saved_80iac)}</div>
                    </>
                  )}
                </div>
              </div>

              {/* Statutory Clauses */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-sans font-medium text-zinc-300 px-1">
                  <FileText className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                  <span>Statutory Reference</span>
                </div>
                {[
                  { id: "115BAC", name: "Section 115BAC", desc: "Updated New Regime (AY 2026-27)" },
                  { id: "87A", name: "Section 87A", desc: "Rebate up to ₹12L + Relief" },
                  { id: "80CCD(2)", name: "Section 80CCD(2)", desc: "Employer NPS (Up to 14%)" },
                  { id: "80-IAC", name: "Section 80-IAC", desc: "Startup 3-Yr Tax Holiday" },
                  { id: "35(2AB)", name: "Section 35(2AB)", desc: "In-House R&D 100% Deduction" },
                  { id: "32", name: "Section 32", desc: "IT Equipment 40% Depreciation" },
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
