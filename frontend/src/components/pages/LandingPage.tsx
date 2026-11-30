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
  { step: "01", name: "Gatekeeper Shield", desc: "Client-side PAN, Aadhaar & phone cryptographic masking." },
  { step: "02", name: "Intent Router", desc: "Classifies tax, salary, corporate, or wealth queries." },
  { step: "03", name: "Hybrid RAG", desc: "Dense + BM25 + RRF retrieval over Income-tax Act clauses." },
  { step: "04", name: "Deterministic Engine", desc: "Zero-hallucination slab, rebate & cess arithmetic." },
  { step: "05", name: "Fiduciary Synthesis", desc: "Generates clear Old vs New comparison tables." },
  { step: "06", name: "Compliance Auditor", desc: "Verifies faithfulness against cited statutory sections." },
];

const TAX_TECHNIQUES = [
  {
    section: "115BAC",
    title: "New vs Old Regime Break-Even",
    badge: "Default Regime",
    summary:
      "Evaluate whether the ₹75,000 standard deduction and lower concessional slabs under Sec. 115BAC beat itemized deductions.",
  },
  {
    section: "87A",
    title: "Zero-Tax Rebate Optimization",
    badge: "Up to ₹7.75L Gross",
    summary:
      "Salaried taxpayers with taxable income up to ₹7,00,000 pay zero income tax via 100% Section 87A rebate.",
  },
  {
    section: "80C",
    title: "Chapter VI-A & NPS Stacking",
    badge: "₹1.5L + ₹50k NPS",
    summary:
      "Combine ELSS, EPF/PPF under Sec. 80C with an additional ₹50,000 Tier-1 NPS boost under Sec. 80CCD(1B).",
  },
  {
    section: "10(13A)",
    title: "HRA & Corporate Perquisites",
    badge: "50% Metro Cap",
    summary:
      "Structure basic salary, HRA rent receipts, and employer NPS 80CCD(2) to legally reduce taxable CTC.",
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
                Built for salaried professionals, founders, and finance teams. Compare Old vs New tax regimes,
                maximize Chapter VI-A savings, and inspect verified Income-tax Act clauses with built-in PII cryptography.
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
                <div className="text-sm font-semibold text-white mt-0.5">500 Neurons</div>
                <div className="text-[10px] text-[var(--color-primary)]">Free on Sign-In</div>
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
