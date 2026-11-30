import React from "react";
import { HoloTheme, UserProfile } from "@/types";
import { WebGLQuantumCloud } from "@/components/hologram/WebGLQuantumCloud";
import {
  Sparkles,
  ShieldCheck,
  BrainCircuit,
  Calculator,
  BookOpen,
  ArrowRight,
  Lock,
  Cpu,
  TrendingDown,
  FileText,
  CheckCircle2,
} from "lucide-react";

interface LandingPageProps {
  theme: HoloTheme;
  user: UserProfile | null;
  onOpenAuth: () => void;
  onEnterWorkspace: () => void;
  onSelectSection: (sectionId: string) => void;
}

const PIPELINE_STAGES = [
  { step: "01", name: "Gatekeeper Shield", desc: "Zero-leakage PAN/IFSC format check + local PII cryptographic masking." },
  { step: "02", name: "Dual-Tier Supervisor", desc: "Session Filing/Startup context binding + D1/KV memory extraction." },
  { step: "03", name: "Hybrid RAG + Gemini", desc: "384-dim BGE + FTS5 BM25 RRF retrieval + live Gemini Search Grounding." },
  { step: "04", name: "Deterministic Engine", desc: "AY 2026-27 New Regime, Marginal Relief, Cap Gains, AIS & 80-IAC math." },
  { step: "05", name: "Fiduciary Synthesis", desc: "Streams real-time DO SSE stages & renders ITR/Startup cards." },
  { step: "06", name: "Compliance Auditor", desc: "Verifies citation faithfulness & extracts contextual follow-ups." },
];

const TAX_TECHNIQUES = [
  {
    section: "115BAC",
    title: "AY 2026-27 New Tax Regime",
    badge: "0% to 30% Slabs",
    summary:
      "Updated 7-slab architecture (0-4L Nil, 4-8L 5%, 8-12L 10%, up to >24L 30%) with ₹75,000 standard deduction and exact INR line-item math.",
  },
  {
    section: "87A",
    title: "₹12L Zero-Tax & Marginal Relief",
    badge: "Up to ₹12.75L Salaried",
    summary:
      "Resident individuals with normal taxable income up to ₹12,00,000 pay zero tax via Sec. 87A rebate, plus automatic Marginal Relief above ₹12L.",
  },
  {
    section: "80-IAC",
    title: "Startup & Founder Tax Shield",
    badge: "100% 3-Yr Holiday",
    summary:
      "DPIIT-recognized startups unlock 3-year 100% profit exemption (80-IAC), 100% R&D deduction (35(2AB)), 40% tech depreciation, and ESOP deferral.",
  },
  {
    section: "112A",
    title: "Capital Gains & AIS Filing",
    badge: "ITR-1 / ITR-2 / ITR-4",
    summary:
      "Automated Form 16 vs AIS reconciliation, SFT threshold alerts, 20% STCG (111A) / 12.5% LTCG (112A above ₹1.25L), and instant ITR form selection.",
  },
];

const AI_BENEFITS = [
  {
    icon: Calculator,
    title: "Deterministic Math, Never Guessed",
    desc: "LLMs handle statutory reasoning while a deterministic TypeScript/Workers calculator computes every slab, surcharge, rebate, and 4% cess.",
  },
  {
    icon: Lock,
    title: "Zero-Trust PII Privacy Guard",
    desc: "Sensitive PAN, Aadhaar, and phone patterns are redacted locally in your browser before a prompt ever leaves your device.",
  },
  {
    icon: BookOpen,
    title: "Auditable Statutory Citations",
    desc: "Every recommendation links directly to verifiable Income-tax Act clauses and CBDT circulars—inspectable in one click.",
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  theme,
  user,
  onOpenAuth,
  onEnterWorkspace,
  onSelectSection,
}) => {
  return (
    <div className="flex-1 flex flex-col relative overflow-hidden w-full h-full bg-[#060609] text-zinc-100">
      {/* Full-bleed 3D WebGL Neural Core */}
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        <WebGLQuantumCloud theme={theme} isThinking={false} takeover={false} particleCount={65000} />
      </div>

      {/* Scrollable Sheer Glass Content */}
      <div className="relative z-10 flex-1 overflow-y-auto px-4 sm:px-8 py-8">
        <div className="max-w-6xl mx-auto space-y-6 pb-8">
          {/* HERO SECTION */}
          <section className="rounded-2xl glass-card-sheer p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full glass-pill text-[11px] font-mono text-[var(--color-primary)]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>FineTax AI • Autonomous Financial & Tax Intelligence</span>
              </div>
              <h1 className="font-sans text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                Precision Tax Optimization & Statutory Intelligence Powered by Multi-Agent AI
              </h1>
              <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                Built for AY 2026-27 Individual Tax Filing (Updated New Regime), Startup Founders, and Finance Teams.
                Reconcile Form 16 vs AIS, enter exact arbitrary figures, optimize 80-IAC/R&D shields, and stream
                verified statutory citations with built-in zero-leakage PII cryptography.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                {user ? (
                  <button
                    onClick={onEnterWorkspace}
                    className="px-4 py-2 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 font-medium text-xs font-sans flex items-center gap-2 transition-all shadow-sm"
                  >
                    <BrainCircuit className="w-4 h-4" />
                    <span>Open AI Cockpit</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <>
                    <button
                      onClick={onOpenAuth}
                      className="px-4 py-2 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 font-medium text-xs font-sans flex items-center gap-2 transition-all shadow-sm"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Connect / Sign Up</span>
                    </button>
                    <button
                      onClick={onEnterWorkspace}
                      className="px-4 py-2 rounded-xl glass-pill text-zinc-100 hover:text-white hover:border-white/30 font-medium text-xs font-sans flex items-center gap-2 transition-all"
                    >
                      <span>Launch Guest Preview</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Live Architecture Metrics Pill Card */}
            <div className="grid grid-cols-2 gap-2.5 shrink-0 lg:w-72 font-mono text-xs">
              <div className="p-3 rounded-xl bg-white/[0.04] border border-white/[0.08]">
                <div className="text-[10px] text-zinc-400 font-sans">Pipeline</div>
                <div className="text-sm font-semibold text-white mt-0.5">6-Stage</div>
                <div className="text-[10px] text-emerald-400">Audited Graph</div>
              </div>
              <div className="p-3 rounded-xl bg-white/[0.04] border border-white/[0.08]">
                <div className="text-[10px] text-zinc-400 font-sans">Daily Quota</div>
                <div className="text-sm font-semibold text-white mt-0.5">
                  {(user?.neuronsLimit ?? 8000).toLocaleString("en-IN")} Neurons
                </div>
                <div className="text-[10px] text-[var(--color-primary)]">
                  {user ? "Active Account Quota" : "Free on Sign-In"}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-white/[0.04] border border-white/[0.08]">
                <div className="text-[10px] text-zinc-400 font-sans">Privacy</div>
                <div className="text-sm font-semibold text-white mt-0.5">Local PII</div>
                <div className="text-[10px] text-emerald-400">PAN / Aadhaar Mask</div>
              </div>
              <div className="p-3 rounded-xl bg-white/[0.04] border border-white/[0.08]">
                <div className="text-[10px] text-zinc-400 font-sans">Arithmetic</div>
                <div className="text-sm font-semibold text-white mt-0.5">100% Exact</div>
                <div className="text-[10px] text-amber-400">Zero Math Drift</div>
              </div>
            </div>
          </section>

          {/* ABOUT THE PROJECT: 6-STAGE PIPELINE */}
          <section className="rounded-2xl glass-card-sheer p-6 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-[var(--color-primary)]" />
                <h2 className="font-sans text-sm font-semibold text-white">
                  Project Architecture • How FineTax AI Reasons
                </h2>
              </div>
              <span className="text-[11px] font-mono text-zinc-400">
                Hybrid RAG + Deterministic Financial Engine
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {PIPELINE_STAGES.map((s) => (
                <div
                  key={s.step}
                  className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.07] space-y-1"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--color-primary)]/15 text-[var(--color-primary)] border border-[var(--color-primary)]/30">
                      {s.step}
                    </span>
                    <span className="font-sans text-xs font-semibold text-zinc-100">{s.name}</span>
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">{s.desc}</p>
                </div>
              ))}
            </div>
          </section>

          {/* TAX-SAVING TECHNIQUES & STATUTORY HIGHLIGHTS */}
          <section className="rounded-2xl glass-card-sheer p-6 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <TrendingDown className="w-4 h-4 text-emerald-400" />
                <h2 className="font-sans text-sm font-semibold text-white">
                  Core Finance & Tax-Saving Techniques
                </h2>
              </div>
              <span className="text-[11px] text-zinc-400">
                Click any statutory clause to inspect full legal provisions
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {TAX_TECHNIQUES.map((item) => (
                <div
                  key={item.section}
                  className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.08] flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-sans text-xs font-semibold text-zinc-100">
                        {item.title}
                      </h3>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                        {item.badge}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-300 leading-relaxed">{item.summary}</p>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <button
                      onClick={() => onSelectSection(item.section)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-[var(--color-primary)] font-mono text-[11px] transition-colors"
                    >
                      <FileText className="w-3 h-3" />
                      <span>Inspect Sec. {item.section}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* WHY USE AI FOR FINANCE */}
          <section className="rounded-2xl glass-card-sheer p-6 space-y-4">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[var(--color-primary)]" />
              <h2 className="font-sans text-sm font-semibold text-white">
                Why Use Specialized AI for Personal & Corporate Finance
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {AI_BENEFITS.map((benefit) => {
                const Icon = benefit.icon;
                return (
                  <div
                    key={benefit.title}
                    className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.07] space-y-2"
                  >
                    <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/[0.1] flex items-center justify-center">
                      <Icon className="w-4 h-4 text-[var(--color-primary)]" />
                    </div>
                    <h3 className="font-sans text-xs font-semibold text-zinc-100">
                      {benefit.title}
                    </h3>
                    <p className="text-[11px] text-zinc-400 leading-relaxed">{benefit.desc}</p>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
