import React, { useState, useEffect, useRef } from "react";
import { HoloTheme, WorkspaceLayout, ChatMessage as ChatMessageType, ChatSession, UserProfile, AgentStage, PromptDomainId } from "@/types";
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

  // Top-level View state: unauthenticated users start on Overview/Landing
  const [activeView, setActiveView] = useState<"landing" | "workspace" | "profile">(() => {
    return localStorage.getItem("finetax_user") ? "workspace" : "landing";
  });

  // Session & Chat state
  const [sessions, setSessions] = useState<ChatSession[]>(() => SessionStore.getSessions());
  const [sessionId, setSessionId] = useState<string>(() => {
    const saved = localStorage.getItem("finetax_session");
    if (saved) return saved;
    const newId = "s-" + Math.random().toString(36).slice(2, 10);
    localStorage.setItem("finetax_session", newId);
    return newId;
  });

  const [messages, setMessages] = useState<ChatMessageType[]>(() => {
    const initialId = localStorage.getItem("finetax_session");
    return initialId ? SessionStore.getSession(initialId)?.messages || [] : [];
  });
  const loadedSessionRef = useRef<string>(sessionId);
  const [isThinking, setIsThinking] = useState(false);
  const [activeStage, setActiveStage] = useState<AgentStage | undefined>(undefined);
  const [isPiiShieldActive, setIsPiiShieldActive] = useState(true);

  // Modals & Drawers state
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isRecentModalOpen, setIsRecentModalOpen] = useState(false);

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

  // Send message
  const handleSendMessage = async (text: string) => {
    if (!text.trim() || isThinking) return;

    if (!user || !user.token) {
      setIsAuthModalOpen(true);
      return;
    }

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
      sessionId,
      message: dispatchText,
      token: user.token,
      userId: user.id,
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
  };

  const handleSelectSession = (targetId: string) => {
    localStorage.setItem("finetax_session", targetId);
    setSessionId(targetId);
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

  // Auth controls
  const handleLogout = () => {
    setUser(null);
    localStorage.removeItem("finetax_user");
    setActiveView("landing");
  };

  const handleLaunchTemplatePrompt = (prompt: string, domain: PromptDomainId) => {
    if (user) {
      const updated = { ...user, selectedDomain: domain };
      setUser(updated);
      localStorage.setItem("finetax_user", JSON.stringify(updated));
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
    </div>
  );
};

export default App;
