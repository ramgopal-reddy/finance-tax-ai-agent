import React, { useEffect, useState } from "react";
import {
  HoloTheme,
  PromptDomainGroup,
  PromptDomainId,
  UserProfile,
} from "@/types";
import { ApiService } from "@/services/api";
import { WebGLQuantumCloud } from "@/components/hologram/WebGLQuantumCloud";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Cpu,
  Layers,
  Save,
  ShieldCheck,
  Sparkles,
  User,
} from "lucide-react";

interface ProfilePageProps {
  theme: HoloTheme;
  user: UserProfile;
  onUpdateUser: (updated: UserProfile) => void;
  onBackToWorkspace: () => void;
  onLaunchTemplatePrompt: (prompt: string, domain: PromptDomainId) => void;
}

const TAXPAYER_TYPES = [
  "Salaried/Package Employee",
  "Equity/Stock-Based Employee",
  "Startup Founder/Entity",
  "Freelancer/Contractor",
  "HNWI/Investor",
];

const COMPENSATION_TIERS = [
  "<10L",
  "10L-20L",
  ">20L",
  "DPIIT-Recognized Startup",
];

const FORMATTING_STYLES = [
  { id: "bulleted_breakdowns", label: "Bulleted Breakdowns" },
  { id: "tabular_comparisons", label: "Tabular Comparisons" },
  { id: "statutory_codified", label: "Statutory Codified" },
];

const FISCAL_YEARS = ["FY 2025-26", "FY 2024-25"];

export const ProfilePage: React.FC<ProfilePageProps> = ({
  theme,
  user,
  onUpdateUser,
  onBackToWorkspace,
  onLaunchTemplatePrompt,
}) => {
  const [name, setName] = useState(user.name);
  const [taxpayerType, setTaxpayerType] = useState(user.taxpayerType || "Salaried/Package Employee");
  const [compensationTier, setCompensationTier] = useState("10L-20L");
  const [formattingStyle, setFormattingStyle] = useState("bulleted_breakdowns");
  const [fiscalYear, setFiscalYear] = useState(user.fiscalYear || "FY 2025-26");
  const [selectedDomain, setSelectedDomain] = useState<PromptDomainId>(
    user.selectedDomain || "tax_saving"
  );
  const [domains, setDomains] = useState<PromptDomainGroup[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(true);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setName(user.name);
    setTaxpayerType(user.taxpayerType || "Salaried/Package Employee");
    setFiscalYear(user.fiscalYear || "FY 2025-26");
    setSelectedDomain(user.selectedDomain || "tax_saving");

    // Fetch live profile from backend
    if (user.token) {
      ApiService.getProfile(user.token).then((res) => {
        if (res?.profile) {
          if (res.profile.entityType) setTaxpayerType(res.profile.entityType);
          if (res.profile.compensationTier) setCompensationTier(res.profile.compensationTier);
          if (res.profile.responseStyle?.formatting) setFormattingStyle(res.profile.responseStyle.formatting);
        }
      });
    }
  }, [user]);

  useEffect(() => {
    let mounted = true;
    ApiService.getSystemTemplates().then((list) => {
      if (!mounted) return;
      setDomains(list);
      setLoadingTemplates(false);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const activeGroup = domains.find((d) => d.id === selectedDomain) || domains[0];
  const quotaPct = Math.min(100, Math.round((user.neuronsUsed / user.neuronsLimit) * 100));

  const handleSaveProfile = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const updated: UserProfile = {
      ...user,
      name: name.trim() || user.name,
      taxpayerType,
      fiscalYear,
      selectedDomain,
    };
    localStorage.setItem("finetax_user", JSON.stringify(updated));
    onUpdateUser(updated);

    // Sync to backend D1 user_profiles_v2
    if (user.token) {
      await ApiService.updateProfile({
        entityType: taxpayerType,
        compensationTier,
        responseStyle: { formatting: formattingStyle, tone: "professional", verbosity: "comprehensive" },
      }, user.token);
    }

    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2200);
  };

  const handleSelectDomain = (domainId: PromptDomainId) => {
    setSelectedDomain(domainId);
    const updated: UserProfile = {
      ...user,
      name: name.trim() || user.name,
      taxpayerType,
      fiscalYear,
      selectedDomain: domainId,
    };
    localStorage.setItem("finetax_user", JSON.stringify(updated));
    onUpdateUser(updated);
  };

  return (
    <div className="flex-1 flex flex-col relative overflow-hidden w-full h-full bg-[#060609] text-zinc-100">
      {/* Full-bleed 3D WebGL Background */}
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        <WebGLQuantumCloud theme={theme} isThinking={false} takeover={false} particleCount={65000} />
      </div>

      {/* Main Content */}
      <div className="relative z-10 flex-1 overflow-y-auto px-4 sm:px-8 py-6">
        <div className="max-w-6xl mx-auto space-y-5 pb-8">
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-3">
            <button
              onClick={onBackToWorkspace}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full glass-pill text-xs font-sans text-zinc-200 hover:text-white hover:border-white/25 transition-all"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[var(--color-primary)]" />
              <span>Back to Workspace</span>
            </button>

            {savedNotice && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-sans animate-in fade-in duration-150">
                <Check className="w-3.5 h-3.5" />
                <span>Profile & domain preferences saved</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT: User Identity & Taxpayer Preferences */}
            <form
              onSubmit={handleSaveProfile}
              className="lg:col-span-4 rounded-2xl glass-card-sheer p-5 space-y-4"
            >
              <div className="flex items-center gap-3 pb-3 border-b border-white/[0.08]">
                <div className="w-11 h-11 rounded-xl bg-white/[0.08] border border-white/[0.14] flex items-center justify-center text-sm font-mono font-semibold text-[var(--color-primary)]">
                  {(user.name || "U").slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h2 className="font-sans font-semibold text-sm text-white truncate">
                    {user.name}
                  </h2>
                  <p className="text-[11px] font-mono text-zinc-400 truncate">{user.email}</p>
                </div>
              </div>

              <div className="space-y-3 text-xs font-sans">
                <div>
                  <label className="block text-zinc-400 mb-1 text-[11px]">Display Name</label>
                  <div className="relative">
                    <User className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full bg-black/35 border border-white/[0.1] rounded-xl py-2 pl-8 pr-3 text-zinc-100 focus:border-[var(--color-primary)]/50 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1 text-[11px]">Taxpayer Entity Type</label>
                  <select
                    value={taxpayerType}
                    onChange={(e) => setTaxpayerType(e.target.value)}
                    className="w-full bg-zinc-950/80 border border-white/[0.1] rounded-xl py-2 px-3 text-zinc-100 focus:border-[var(--color-primary)]/50 focus:outline-none"
                  >
                    {TAXPAYER_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1 text-[11px]">Compensation / Revenue Tier</label>
                  <select
                    value={compensationTier}
                    onChange={(e) => setCompensationTier(e.target.value)}
                    className="w-full bg-zinc-950/80 border border-white/[0.1] rounded-xl py-2 px-3 text-zinc-100 focus:border-[var(--color-primary)]/50 focus:outline-none"
                  >
                    {COMPENSATION_TIERS.map((tier) => (
                      <option key={tier} value={tier}>
                        {tier}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1 text-[11px]">Response Advisory Formatting</label>
                  <select
                    value={formattingStyle}
                    onChange={(e) => setFormattingStyle(e.target.value)}
                    className="w-full bg-zinc-950/80 border border-white/[0.1] rounded-xl py-2 px-3 text-zinc-100 focus:border-[var(--color-primary)]/50 focus:outline-none"
                  >
                    {FORMATTING_STYLES.map((style) => (
                      <option key={style.id} value={style.id}>
                        {style.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1 text-[11px]">Active Fiscal Year</label>
                  <select
                    value={fiscalYear}
                    onChange={(e) => setFiscalYear(e.target.value)}
                    className="w-full bg-zinc-950/80 border border-white/[0.1] rounded-xl py-2 px-3 text-zinc-100 focus:border-[var(--color-primary)]/50 focus:outline-none"
                  >
                    {FISCAL_YEARS.map((fy) => (
                      <option key={fy} value={fy}>
                        {fy}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Neuron Quota Telemetry */}
              <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.08] space-y-2">
                <div className="flex items-center justify-between text-xs font-sans">
                  <span className="text-zinc-400 flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                    Daily Neuron Quota
                  </span>
                  <span className="font-mono text-zinc-200 tabular-nums">
                    {user.neuronsLimit - user.neuronsUsed} / {user.neuronsLimit}
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-[var(--color-primary)] transition-all"
                    style={{ width: `${100 - quotaPct}%` }}
                  />
                </div>
                <div className="flex items-center gap-1.5 text-[10px] font-mono text-emerald-400">
                  <ShieldCheck className="w-3 h-3" />
                  <span>JWT Session Authenticated</span>
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 font-medium text-xs font-sans flex items-center justify-center gap-1.5 transition-all shadow-sm"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Profile</span>
              </button>
            </form>

            {/* RIGHT: System Backend Domain & Predefined Template Prompts */}
            <section className="lg:col-span-8 rounded-2xl glass-card-sheer p-5 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-white/[0.08]">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[var(--color-primary)]" />
                  <div>
                    <h2 className="font-sans text-sm font-semibold text-white">
                      Focus Domain & System Prompt Templates
                    </h2>
                    <p className="text-[11px] text-zinc-400">
                      Select a primary intelligence domain and launch curated backend prompts directly into chat.
                    </p>
                  </div>
                </div>
                {activeGroup && (
                  <span className="text-[10px] font-mono px-2.5 py-1 rounded-full bg-[var(--color-primary)]/15 text-[var(--color-primary)] border border-[var(--color-primary)]/30">
                    Active: {activeGroup.label}
                  </span>
                )}
              </div>

              {/* Domain Pill Selector */}
              <div className="flex flex-wrap gap-2">
                {domains.map((dom) => {
                  const isActive = dom.id === selectedDomain;
                  return (
                    <button
                      key={dom.id}
                      type="button"
                      onClick={() => handleSelectDomain(dom.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-sans transition-all border ${
                        isActive
                          ? "bg-white/[0.12] text-white border-[var(--color-primary)]/60 font-medium shadow-sm"
                          : "bg-white/[0.03] text-zinc-400 hover:text-zinc-200 border-white/[0.08] hover:border-white/[0.16]"
                      }`}
                    >
                      {dom.label}
                    </button>
                  );
                })}
              </div>

              {/* Active Domain Templates List */}
              {loadingTemplates ? (
                <div className="py-10 text-center text-xs font-mono text-zinc-400">
                  Loading system prompt templates…
                </div>
              ) : activeGroup ? (
                <div className="space-y-3">
                  <p className="text-xs text-zinc-300 bg-white/[0.03] border border-white/[0.06] rounded-xl px-3.5 py-2.5">
                    {activeGroup.description}
                  </p>

                  <div className="grid grid-cols-1 gap-3">
                    {activeGroup.templates.map((tpl) => (
                      <div
                        key={tpl.id}
                        className="p-4 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.08] hover:border-white/[0.16] transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Sparkles className="w-3.5 h-3.5 text-[var(--color-primary)] shrink-0" />
                            <h3 className="font-sans text-xs font-semibold text-white">
                              {tpl.title}
                            </h3>
                            <div className="flex items-center gap-1">
                              {tpl.tags.map((tag) => (
                                <span
                                  key={tag}
                                  className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/[0.06] text-zinc-300 border border-white/[0.08]"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                          </div>
                          <p className="text-[11px] text-zinc-300 leading-relaxed">
                            “{tpl.prompt}”
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => onLaunchTemplatePrompt(tpl.prompt, activeGroup.id)}
                          className="shrink-0 px-3 py-1.5 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 font-medium text-xs font-sans flex items-center justify-center gap-1.5 transition-all shadow-sm"
                        >
                          <span>Launch</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};
