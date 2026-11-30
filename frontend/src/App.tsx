import React, { useState, useEffect, useRef } from "react";
import { HoloTheme, WorkspaceLayout, ChatMessage as ChatMessageType, ChatSession, UserProfile, AgentStage, PromptDomainId, FilingContext, StartupContext } from "@/types";
import { Navbar } from "@/components/layout/Navbar";
import { HoloCockpitLayout } from "@/components/layout/HoloCockpitLayout";
import { BloombergTerminalLayout } from "@/components/bloomberg/BloombergTerminalLayout";
import { AmbientCopilotLayout } from "@/components/ambient/AmbientCopilotLayout";
import { LandingPage } from "@/components/pages/LandingPage";
import { ProfilePage } from "@/components/pages/ProfilePage";
import { CitationDrawer } from "@/components/drawers/CitationDrawer";
import { AuthModal } from "@/components/auth/AuthModal";
import { RecentChatsModal } from "@/components/modals/RecentChatsModal";
import { ApiService } from "@/services/api";
import { SessionStore } from "@/services/sessionStore";

const getSessionIdFromUrl = (): string | null => {
  if (typeof window === "undefined") return null;
  const match = window.location.pathname.match(/^\/chats\/([A-Za-z0-9_-]{3,64})\/?$/);
  return match ? match[1] : null;
};

export const App: React.FC = () => {
  // Theme state
  const [theme, setTheme] = useState<HoloTheme>(() => {
    return (localStorage.getItem("finetax_theme") as HoloTheme) || "jarvis";
  });

  // Layout state
  const [layout, setLayout] = useState<WorkspaceLayout>(() => {
    return (localStorage.getItem("finetax_layout") as WorkspaceLayout) || "cockpit";
  });

  // User state
  const [user, setUser] = useState<UserProfile | null>(() => {
    const saved = localStorage.getItem("finetax_user");
    return saved ? JSON.parse(saved) : null;
  });

  // Top-level View state: '/' opens Home/Landing unless URL explicitly targets /chats/:id or /profile
  const [activeView, setActiveView] = useState<"landing" | "workspace" | "profile">(() => {
    const hasUser = Boolean(localStorage.getItem("finetax_user"));
    if (!hasUser) return "landing";
    if (typeof window !== "undefined") {
      if (window.location.pathname === "/profile") return "profile";
      if (getSessionIdFromUrl()) return "workspace";
    }
    return "landing";
  });

  // Session & Chat state: only load an existing chat when URL is /chats/:id; '/' starts a fresh session
  const [sessionId, setSessionId] = useState<string>(() => {
    const urlId = getSessionIdFromUrl();
    if (urlId) {
      localStorage.setItem("finetax_session", urlId);
      return urlId;
    }
    const newId = "s-" + Math.random().toString(36).slice(2, 10);
    localStorage.setItem("finetax_session", newId);
    return newId;
  });
  const [sessions, setSessions] = useState<ChatSession[]>(() => SessionStore.getSessions());

  const [messages, setMessages] = useState<ChatMessageType[]>(() => {
    return SessionStore.getSession(sessionId)?.messages || [];
  });
  const loadedSessionRef = useRef<string>(sessionId);
  const [isThinking, setIsThinking] = useState(false);
  const [activeStage, setActiveStage] = useState<AgentStage | undefined>(undefined);
  const [isPiiShieldActive, setIsPiiShieldActive] = useState(true);
  const [filingContext, setFilingContext] = useState<FilingContext>({
    assessment_year: "2026-27",
    residential_status: "Resident",
    age_bracket: "Below 60",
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
  const [startupContext, setStartupContext] = useState<StartupContext>({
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

  // Modals & Drawers state
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isRecentModalOpen, setIsRecentModalOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);

  // Sync theme class to document element
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("theme-jarvis", "theme-ultron", "theme-emerald", "theme-matrix", "theme-platinum");
    root.classList.add(`theme-${theme}`);
    localStorage.setItem("finetax_theme", theme);
  }, [theme]);

  // Sync layout
  useEffect(() => {
    localStorage.setItem("finetax_layout", layout);
  }, [layout]);

  // Sync browser URL with active view & sessionId (/chats/:id)
  useEffect(() => {
    if (activeView === "workspace" && sessionId) {
      const targetPath = `/chats/${sessionId}`;
      if (window.location.pathname !== targetPath) {
        window.history.replaceState(null, "", targetPath);
      }
    } else if (activeView === "profile") {
      if (window.location.pathname !== "/profile") {
        window.history.replaceState(null, "", "/profile");
      }
    } else if (activeView === "landing") {
      if (window.location.pathname !== "/" && !getSessionIdFromUrl()) {
        window.history.replaceState(null, "", "/");
      }
    }
  }, [activeView, sessionId]);

  // Support browser back/forward navigation across /chats/:id URLs
  useEffect(() => {
    const handlePopState = () => {
      const urlId = getSessionIdFromUrl();
      if (urlId) {
        localStorage.setItem("finetax_session", urlId);
        setSessionId(urlId);
        if (localStorage.getItem("finetax_user")) {
          setActiveView("workspace");
        }
      } else if (window.location.pathname === "/profile" && localStorage.getItem("finetax_user")) {
        setActiveView("profile");
      } else {
        setActiveView("landing");
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // Load session history from local store and sync with backend if online
  useEffect(() => {
    let cancelled = false;
    const localSession = SessionStore.getSession(sessionId);
    setMessages(localSession?.messages || []);
    loadedSessionRef.current = sessionId;

    ApiService.getHistory(sessionId, user?.token).then((data) => {
      if (cancelled) return;
      if (data && data.messages && data.messages.length > 0) {
        const loaded: ChatMessageType[] = data.messages.map((m: any) => ({
          id: m.id || "msg-" + Math.random().toString(36).slice(2, 9),
          role: m.role,
          content: m.content,
          redactedContent: m.trace?.redactedMessage,
          trace: m.trace,
          citations: m.citations,
          timestamp: m.ts || Date.now(),
        }));
        setMessages(loaded);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  // Persist current session messages to localStorage
  useEffect(() => {
    if (loadedSessionRef.current === sessionId && messages.length > 0) {
      setSessions(SessionStore.saveSessionMessages(sessionId, messages));
    }
  }, [messages, sessionId]);

  // Client-side PII masking helper
  const maskPiiLocally = (raw: string): { maskedText: string; count: number } => {
    let text = raw;
    let count = 0;
    text = text.replace(/\b[A-Z]{5}[0-9]{4}[A-Z]\b/g, () => {
      count++;
      return "[PAN_REDACTED]";
    });
    text = text.replace(/(?<![\d,.])\d{4}[\s-]?\d{4}[\s-]?\d{4}(?![\d,.])/g, () => {
      count++;
      return "[AADHAAR_REDACTED]";
    });
    text = text.replace(/(?<![\d])(?:\+91[\s-]?|0)?[6-9]\d{9}(?!\d)/g, () => {
      count++;
      return "[PHONE_REDACTED]";
    });
    return { maskedText: text, count };
  };

  // Ensure unauthenticated users cannot stay in workspace view
  useEffect(() => {
    if (!user && activeView === "workspace") {
      setActiveView("landing");
    }
  }, [user, activeView]);

  // Sync live user quota & daily usage from /api/auth/me on mount / token change
  useEffect(() => {
    if (!user?.token) return;
    let cancelled = false;
    ApiService.getMe(user.token).then((me) => {
      if (cancelled || !me?.ok || !me.user) return;
      const liveLimit = me.user.quota?.daily_neurons ?? user.neuronsLimit;
      const liveUsed = Math.round((me.usage?.neuronsToday ?? user.neuronsUsed) * 100) / 100;
      if (liveLimit !== user.neuronsLimit || liveUsed !== user.neuronsUsed) {
        const updated = { ...user, neuronsLimit: liveLimit, neuronsUsed: liveUsed };
        setUser(updated);
        localStorage.setItem("finetax_user", JSON.stringify(updated));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user?.token]);

  // Send message
  const handleSendMessage = async (text: string, overrideSessionId?: string) => {
    if (!text.trim() || isThinking) return;

    if (!user || !user.token) {
      setIsAuthModalOpen(true);
      return;
    }

    const activeSid = overrideSessionId || sessionId;

    let dispatchText = text;
    let redactedDisplay: string | undefined = undefined;

    if (isPiiShieldActive) {
      const { maskedText, count } = maskPiiLocally(text);
      if (count > 0) {
        dispatchText = maskedText;
        redactedDisplay = maskedText;
      }
    }

    const userMessage: ChatMessageType = {
      id: "usr-" + Date.now(),
      role: "user",
      content: text,
      redactedContent: redactedDisplay,
      timestamp: Date.now(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setIsThinking(true);
    setActiveStage("gatekeeper");

    await ApiService.streamChat({
      sessionId: activeSid,
      message: dispatchText,
      token: user.token,
      userId: user.id,
      filingContext,
      startupContext,
      onStage: (stage) => {
        setActiveStage(stage);
      },
      onDone: (result) => {
        const assistantMsg: ChatMessageType = {
          id: result.messageId || "asst-" + Date.now(),
          role: "assistant",
          content: result.response_text || result.answer,
          trace: result.trace,
          citations: result.citations,
          detected_entity_tier: result.detected_entity_tier,
          recommended_followups: result.recommended_followups,
          sources_used: result.sources_used,
          filing_summary: result.filing_summary,
          reconciliation_alerts: result.reconciliation_alerts,
          startup_summary: result.startup_summary,
          timestamp: Date.now(),
        };
        setMessages((prev) => [...prev, assistantMsg]);
        setIsThinking(false);
        setActiveStage(undefined);

        // Update quota if user is authenticated
        if (user && (result as any).userUsage) {
          const usage = (result as any).userUsage;
          const updated = {
            ...user,
            neuronsUsed: Math.round((usage.neuronsToday ?? 0) * 100) / 100,
          };
          setUser(updated);
          localStorage.setItem("finetax_user", JSON.stringify(updated));
        } else if (user && result.trace?.neurons) {
          const updated = {
            ...user,
            neuronsUsed: Math.min(user.neuronsLimit, user.neuronsUsed + Math.ceil(result.trace.neurons)),
          };
          setUser(updated);
          localStorage.setItem("finetax_user", JSON.stringify(updated));
        }
      },
      onError: (err) => {
        const errorMsg: ChatMessageType = {
          id: "err-" + Date.now(),
          role: "assistant",
          content: `Error communicating with FineTax Engine: ${err.message}`,
          timestamp: Date.now(),
        };
        setMessages((prev) => [...prev, errorMsg]);
        setIsThinking(false);
        setActiveStage(undefined);
      },
    });
  };

  // Session controls
  const handleNewSession = () => {
    const newId = "s-" + Math.random().toString(36).slice(2, 10);
    localStorage.setItem("finetax_session", newId);
    loadedSessionRef.current = newId;
    setSessionId(newId);
    setMessages([]);
    setActiveView("workspace");
    window.history.pushState(null, "", `/chats/${newId}`);
  };

  const handleSelectSession = (targetId: string) => {
    localStorage.setItem("finetax_session", targetId);
    setSessionId(targetId);
    setActiveView("workspace");
    window.history.pushState(null, "", `/chats/${targetId}`);
  };

  const handleDeleteSession = (targetId: string) => {
    const updated = SessionStore.deleteSession(targetId);
    setSessions(updated);
    if (targetId === sessionId) {
      handleNewSession();
    }
  };

  const handleResetSession = async () => {
    if (confirm("Reset current session memory?")) {
      await ApiService.resetSession(sessionId, user?.token);
      setSessions(SessionStore.deleteSession(sessionId));
      setMessages([]);
    }
  };

  // Auth controls (confirm modal before logging out)
  const handleLogout = () => {
    setIsLogoutConfirmOpen(true);
  };

  const confirmLogout = () => {
    setUser(null);
    localStorage.removeItem("finetax_user");
    setIsLogoutConfirmOpen(false);
    setActiveView("landing");
  };

  const handleLaunchTemplatePrompt = (prompt: string, domain: PromptDomainId) => {
    if (user) {
      const updated = { ...user, selectedDomain: domain };
      setUser(updated);
      localStorage.setItem("finetax_user", JSON.stringify(updated));
    }
    if (messages.length > 0) {
      const newId = "s-" + Math.random().toString(36).slice(2, 10);
      localStorage.setItem("finetax_session", newId);
      loadedSessionRef.current = newId;
      setSessionId(newId);
      setMessages([]);
      window.history.pushState(null, "", `/chats/${newId}`);
      setActiveView("workspace");
      handleSendMessage(prompt, newId);
      return;
    }
    setActiveView("workspace");
    handleSendMessage(prompt);
  };

  const allowTextCopy = import.meta.env.VITE_ALLOW_TEXT_COPY !== "false";

  return (
    <div className={`flex flex-col h-screen w-screen bg-[#09090b] text-zinc-100 ambient-glow relative overflow-hidden font-sans ${allowTextCopy ? "select-text" : "select-none"}`}>
      {/* Top Navigation Bar */}
      <Navbar
        theme={theme}
        onChangeTheme={setTheme}
        layout={layout}
        onChangeLayout={setLayout}
        activeView={activeView}
        onChangeView={setActiveView}
        user={user}
        onOpenAuth={() => setIsAuthModalOpen(true)}
        onLogout={handleLogout}
        onOpenRecent={() => setIsRecentModalOpen(true)}
        recentCount={sessions.length}
        isPiiShieldActive={isPiiShieldActive}
        onTogglePiiShield={() => setIsPiiShieldActive(!isPiiShieldActive)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex overflow-hidden relative z-10">
        {activeView === "landing" && (
          <LandingPage
            theme={theme}
            user={user}
            onOpenAuth={() => setIsAuthModalOpen(true)}
            onEnterWorkspace={() => {
              if (!user) setIsAuthModalOpen(true);
              else setActiveView("workspace");
            }}
            onSelectSection={(secId) => setSelectedSectionId(secId)}
          />
        )}

        {activeView === "profile" && user && (
          <ProfilePage
            theme={theme}
            user={user}
            onUpdateUser={setUser}
            onBackToWorkspace={() => setActiveView("workspace")}
            onLaunchTemplatePrompt={handleLaunchTemplatePrompt}
          />
        )}

        {activeView === "workspace" && layout === "cockpit" && (
          <HoloCockpitLayout
            theme={theme}
            messages={messages}
            isThinking={isThinking}
            activeStage={activeStage}
            onSendMessage={handleSendMessage}
            onSelectSection={(secId) => setSelectedSectionId(secId)}
            onResetSession={handleResetSession}
            onNewSession={handleNewSession}
            onOpenRecent={() => setIsRecentModalOpen(true)}
            isPiiShieldActive={isPiiShieldActive}
            onTogglePiiShield={() => setIsPiiShieldActive(!isPiiShieldActive)}
          />
        )}

        {activeView === "workspace" && layout === "bloomberg" && (
          <BloombergTerminalLayout
            theme={theme}
            messages={messages}
            isThinking={isThinking}
            activeStage={activeStage}
            onSendMessage={handleSendMessage}
            onSelectSection={(secId) => setSelectedSectionId(secId)}
            onResetSession={handleResetSession}
            onNewSession={handleNewSession}
            onOpenRecent={() => setIsRecentModalOpen(true)}
            isPiiShieldActive={isPiiShieldActive}
            onTogglePiiShield={() => setIsPiiShieldActive(!isPiiShieldActive)}
            filingContext={filingContext}
            onChangeFilingContext={setFilingContext}
            startupContext={startupContext}
            onChangeStartupContext={setStartupContext}
          />
        )}

        {activeView === "workspace" && layout === "ambient" && (
          <AmbientCopilotLayout
            theme={theme}
            messages={messages}
            isThinking={isThinking}
            activeStage={activeStage}
            onSendMessage={handleSendMessage}
            onSelectSection={(secId) => setSelectedSectionId(secId)}
            onResetSession={handleResetSession}
            onNewSession={handleNewSession}
            onOpenRecent={() => setIsRecentModalOpen(true)}
            isPiiShieldActive={isPiiShieldActive}
            onTogglePiiShield={() => setIsPiiShieldActive(!isPiiShieldActive)}
          />
        )}
      </div>

      {/* Slide-out Statutory Citation Drawer */}
      <CitationDrawer
        sectionId={selectedSectionId}
        onClose={() => setSelectedSectionId(null)}
      />

      {/* Authentication Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onAuthSuccess={(u) => {
          setUser(u);
          setActiveView("workspace");
        }}
      />

      {/* Recent Chats Modal */}
      <RecentChatsModal
        isOpen={isRecentModalOpen}
        onClose={() => setIsRecentModalOpen(false)}
        sessions={sessions}
        activeSessionId={sessionId}
        onSelectSession={(id) => {
          handleSelectSession(id);
          setActiveView("workspace");
        }}
        onDeleteSession={handleDeleteSession}
        onNewSession={() => {
          handleNewSession();
          setActiveView("workspace");
        }}
      />

      {/* Logout Confirmation Modal */}
      {isLogoutConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in duration-150"
          onClick={() => setIsLogoutConfirmOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl glass-card-sheer bg-zinc-950/90 border border-white/[0.12] p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3 className="font-sans text-sm font-semibold text-white">Confirm Logout</h3>
              <p className="font-sans text-xs text-zinc-400 leading-relaxed">
                Are you sure you want to sign out of <span className="text-zinc-200 font-medium">{user?.email || "your account"}</span>? Your saved chat URLs remain accessible when you sign back in.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                onClick={() => setIsLogoutConfirmOpen(false)}
                className="px-3.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-sans text-zinc-200 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={confirmLogout}
                className="px-3.5 py-1.5 rounded-xl bg-red-500/80 hover:bg-red-500 text-xs font-sans font-medium text-white transition-colors shadow-sm"
              >
                Log Out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
