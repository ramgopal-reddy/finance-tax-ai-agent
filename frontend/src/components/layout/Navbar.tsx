import React, { useState } from "react";
import { HoloTheme, WorkspaceLayout, UserProfile } from "@/types";
import { BackendStatusBadge } from "./BackendStatusBadge";
import {
  Sparkles,
  SlidersHorizontal,
  Layers,
  PanelRight,
  ShieldCheck,
  User,
  LogOut,
  ChevronDown,
  BrainCircuit,
  History,
  Lock,
} from "lucide-react";

interface NavbarProps {
  theme: HoloTheme;
  onChangeTheme: (theme: HoloTheme) => void;
  layout: WorkspaceLayout;
  onChangeLayout: (layout: WorkspaceLayout) => void;
  activeView: "landing" | "workspace" | "profile";
  onChangeView: (view: "landing" | "workspace" | "profile") => void;
  user: UserProfile | null;
  onOpenAuth: () => void;
  onLogout: () => void;
  onOpenRecent: () => void;
  recentCount?: number;
  isPiiShieldActive: boolean;
  onTogglePiiShield: () => void;
}

const THEMES: { id: HoloTheme; label: string; color: string; desc: string }[] = [
  { id: "jarvis", label: "Solaris Core", color: "#fbbf24", desc: "JARVIS Circuit Matrix" },
  { id: "ultron", label: "Crimson Knot", color: "#f43f5e", desc: "Torus Singularity Braid" },
  { id: "emerald", label: "Neural Cortex", color: "#10b981", desc: "Synaptic Axon Web" },
  { id: "platinum", label: "Thermal Corona", color: "#38bdf8", desc: "Heatwave Plasma Field" },
  { id: "matrix", label: "Synaptic Mind", color: "#22c55e", desc: "Dual-Hemisphere Lattice" },
];

export const Navbar: React.FC<NavbarProps> = ({
  theme,
  onChangeTheme,
  layout,
  onChangeLayout,
  activeView,
  onChangeView,
  user,
  onOpenAuth,
  onLogout,
  onOpenRecent,
  recentCount = 0,
  isPiiShieldActive,
  onTogglePiiShield,
}) => {
  const [showThemeMenu, setShowThemeMenu] = useState(false);
  const activeTheme = THEMES.find((t) => t.id === theme) || THEMES[0];

  const navTabs = (
    <>
      <button
        onClick={() => onChangeView("landing")}
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-sans whitespace-nowrap shrink-0 transition-all ${
          activeView === "landing"
            ? "bg-zinc-800 text-white font-medium shadow-sm"
            : "text-zinc-400 hover:text-zinc-200"
        }`}
      >
        <Sparkles className="w-3.5 h-3.5 shrink-0" />
        <span>Overview</span>
      </button>
      <button
        onClick={() => {
          if (!user) {
            onOpenAuth();
            return;
          }
          onChangeLayout("cockpit");
          onChangeView("workspace");
        }}
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-sans whitespace-nowrap shrink-0 transition-all ${
          activeView === "workspace" && layout === "cockpit"
            ? "bg-zinc-800 text-white font-medium shadow-sm"
            : "text-zinc-400 hover:text-zinc-200"
        }`}
        title={!user ? "Sign in required to access AI Cockpit" : undefined}
      >
        <Layers className="w-3.5 h-3.5 shrink-0" />
        <span>AI Cockpit</span>
        {!user && <Lock className="w-3 h-3 text-amber-400/80 shrink-0 ml-0.5" />}
      </button>
      <button
        onClick={() => {
          if (!user) {
            onOpenAuth();
            return;
          }
          onChangeLayout("bloomberg");
          onChangeView("workspace");
        }}
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-sans whitespace-nowrap shrink-0 transition-all ${
          activeView === "workspace" && layout === "bloomberg"
            ? "bg-zinc-800 text-white font-medium shadow-sm"
            : "text-zinc-400 hover:text-zinc-200"
        }`}
        title={!user ? "Sign in required to access Financial Terminal" : undefined}
      >
        <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
        <span>Financial Terminal</span>
        {!user && <Lock className="w-3 h-3 text-amber-400/80 shrink-0 ml-0.5" />}
      </button>
      <button
        onClick={() => {
          if (!user) {
            onOpenAuth();
            return;
          }
          onChangeLayout("ambient");
          onChangeView("workspace");
        }}
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-sans whitespace-nowrap shrink-0 transition-all ${
          activeView === "workspace" && layout === "ambient"
            ? "bg-zinc-800 text-white font-medium shadow-sm"
            : "text-zinc-400 hover:text-zinc-200"
        }`}
        title={!user ? "Sign in required to access Ambient Desk" : undefined}
      >
        <PanelRight className="w-3.5 h-3.5 shrink-0" />
        <span>Ambient Desk</span>
        {!user && <Lock className="w-3 h-3 text-amber-400/80 shrink-0 ml-0.5" />}
      </button>
    </>
  );

  return (
    <header className="w-full border-b border-white/[0.08] bg-zinc-950/80 backdrop-blur-2xl sticky top-0 z-40 px-4 sm:px-6 py-2">
      <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-3">
        {/* Left: Compact Brand */}
        <button
          type="button"
          onClick={() => onChangeView("landing")}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 text-left group"
        >
          <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-zinc-900 border border-white/[0.12] group-hover:border-white/25 shadow-sm transition-colors shrink-0">
            <BrainCircuit className="w-3.5 h-3.5 text-[var(--color-primary)]" />
          </div>
          <span className="font-sans font-semibold text-sm tracking-tight text-zinc-100 whitespace-nowrap">
            FineTax AI
          </span>
        </button>

        {/* Center: View & Workspace Layout Switcher (Single-line Segmented Control) */}
        <nav
          aria-label="Workspace Navigation"
          className="hidden md:flex items-center p-0.5 rounded-lg bg-zinc-900/90 border border-white/[0.08] shrink-0"
        >
          {navTabs}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Real-time Backend Edge Status Indicator */}
          <BackendStatusBadge />

          {/* Recent Chats Modal Button */}
          <button
            onClick={onOpenRecent}
            className="flex items-center gap-1.5 h-8 px-2.5 rounded-md bg-zinc-900 hover:bg-zinc-800/80 border border-white/[0.08] text-xs font-sans text-zinc-300 hover:text-white whitespace-nowrap shrink-0 transition-colors"
            title="Open Recent Chats"
          >
            <History className="w-3.5 h-3.5 text-[var(--color-primary)] shrink-0" />
            <span className="hidden sm:inline">Recent</span>
            {recentCount > 0 && (
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-white/[0.08] text-zinc-300">
                {recentCount}
              </span>
            )}
          </button>

          {/* Theme Dropdown */}
          <div className="relative shrink-0">
            <button
              onClick={() => setShowThemeMenu(!showThemeMenu)}
              className="flex items-center gap-2 h-8 px-2.5 rounded-md bg-zinc-900 hover:bg-zinc-800/80 border border-white/[0.08] text-xs font-sans text-zinc-300 whitespace-nowrap shrink-0 transition-colors"
            >
              <div
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: activeTheme.color }}
              />
              <span className="hidden sm:inline">{activeTheme.label}</span>
              <ChevronDown className="w-3 h-3 text-zinc-500 shrink-0" />
            </button>

            {showThemeMenu && (
              <div className="absolute right-0 mt-2 w-56 rounded-xl bg-zinc-950 border border-white/[0.1] p-1 shadow-xl z-50 backdrop-blur-2xl">
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => {
                      onChangeTheme(t.id);
                      setShowThemeMenu(false);
                    }}
                    className={`w-full flex items-center justify-between p-2 rounded-lg text-left text-xs font-sans transition-colors ${
                      theme === t.id
                        ? "bg-zinc-900 text-white font-medium"
                        : "hover:bg-zinc-900/50 text-zinc-400"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: t.color }} />
                      <div>
                        <div className="whitespace-nowrap">{t.label}</div>
                        <div className="text-[10px] text-zinc-500 whitespace-nowrap">{t.desc}</div>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* PII Shield Button */}
          <button
            onClick={onTogglePiiShield}
            className={`h-8 w-8 flex items-center justify-center rounded-md border shrink-0 transition-colors ${
              isPiiShieldActive
                ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                : "bg-zinc-900 text-zinc-500 border-white/[0.08]"
            }`}
            title={`PII Cryptographic Shield: ${isPiiShieldActive ? "Active" : "Off"}`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
          </button>

          {/* Auth / Profile Button */}
          {user ? (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => onChangeView("profile")}
                className={`flex items-center gap-1.5 h-8 text-xs font-mono px-2.5 rounded-md border whitespace-nowrap shrink-0 transition-colors ${
                  activeView === "profile"
                    ? "bg-zinc-800 text-white border-[var(--color-primary)]/50"
                    : "bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border-white/[0.08]"
                }`}
                title="Open User Profile & Domain Templates"
              >
                <User className="w-3 h-3 text-[var(--color-primary)] shrink-0" />
                <span className="truncate max-w-[110px]">{user.name}</span>
              </button>
              <button
                onClick={onLogout}
                className="h-8 w-8 flex items-center justify-center rounded-md hover:bg-zinc-800 text-zinc-500 hover:text-zinc-300 shrink-0 transition-colors"
                title="Log Out"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              onClick={onOpenAuth}
              className="h-8 px-2.5 rounded-md bg-zinc-100 hover:bg-white text-zinc-950 font-medium text-xs font-sans flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors shadow-sm"
            >
              <User className="w-3 h-3 shrink-0" />
              <span>Connect</span>
            </button>
          )}
        </div>
      </div>

      {/* Compact Mobile Switcher */}
      <nav
        aria-label="Mobile Navigation"
        className="flex md:hidden items-center gap-1 mt-2 p-0.5 rounded-lg bg-zinc-900/90 border border-white/[0.08] overflow-x-auto no-scrollbar"
      >
        {navTabs}
      </nav>
    </header>
  );
};
