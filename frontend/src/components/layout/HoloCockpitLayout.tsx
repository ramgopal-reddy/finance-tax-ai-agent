import React, { useEffect, useRef } from "react";
import { ChatMessage as ChatMessageType, HoloTheme, AgentStage } from "@/types";
import { WebGLQuantumCloud } from "@/components/hologram/WebGLQuantumCloud";
import { DynamicStageTicker } from "@/components/chat/DynamicStageTicker";
import { ChatMessage } from "@/components/chat/ChatMessage";
import { ChatInput } from "@/components/chat/ChatInput";
import {
  RotateCcw,
  Plus,
  Sparkles,
  History,
} from "lucide-react";

interface HoloCockpitLayoutProps {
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

export const HoloCockpitLayout: React.FC<HoloCockpitLayoutProps> = ({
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
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (messages.length > 0) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  return (
    <div className="flex-1 flex flex-col overflow-hidden relative w-full h-full bg-[#060609]">
      {/* 1. FULL-BLEED 65,000-PARTICLE SYSTEMATIC JARVIS/ULTRON WEBGL CORE */}
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        <WebGLQuantumCloud
          theme={theme}
          isThinking={isThinking}
          takeover={isThinking}
          particleCount={65000}
        />
      </div>

      {/* 2. FLOATING TOP-LEFT SESSION CONTROLS (No blocking sidebar strip) */}
      <div
        className={`absolute top-3 left-4 sm:left-6 z-20 flex items-center gap-1.5 transition-opacity duration-500 ${
          isThinking ? "opacity-0 pointer-events-none" : "opacity-100"
        }`}
      >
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

      {/* 3. TAKEOVER OVERLAY: Sequential Stage & Keyword Ticker below the surging 3D Quantum Cloud */}
      {isThinking && (
        <div className="absolute inset-x-0 bottom-28 z-30 px-4 flex flex-col items-center justify-end pointer-events-none animate-in fade-in duration-500">
          <DynamicStageTicker currentStage={activeStage} className="pointer-events-auto" />
        </div>
      )}

      {/* 4. FOREGROUND SPATIAL READING STREAM (Full viewport width, natural asymmetric cards) */}
      <main className="flex-1 flex flex-col h-full overflow-hidden relative z-10">
        <div
          className={`flex-1 overflow-y-auto px-4 sm:px-8 lg:px-14 pt-12 pb-4 w-full max-w-6xl mx-auto transition-all duration-700 ease-out ${
            isThinking
              ? "opacity-10 scale-[0.96] blur-[2px] pointer-events-none"
              : "opacity-100 scale-100"
          }`}
        >
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-end pb-8 text-center select-none pointer-events-none">
              <div className="px-5 py-3.5 rounded-2xl glass-card-sheer max-w-md">
                <div className="inline-flex items-center gap-1.5 text-xs font-sans font-semibold text-white mb-1">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                  <span>FineTax AI • Autonomous Financial Intelligence</span>
                </div>
                <p className="text-[11px] text-zinc-300 leading-relaxed">
                  Ask about tax optimization, salary structuring, wealth deductions, or statutory compliance.
                </p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col w-full space-y-1">
              {messages.map((msg) => (
                <ChatMessage
                  key={msg.id}
                  message={msg}
                  onSelectSection={onSelectSection}
                  onSelectPrompt={onSendMessage}
                />
              ))}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* 5. FLOATING CAPSULE INPUT BAR (Distinct sleek width, leaves 3D cloud visible) */}
        <div className="w-full max-w-2xl mx-auto px-4 pb-4 pt-1 z-20">
          <ChatInput
            onSendMessage={onSendMessage}
            disabled={isThinking}
            isPiiShieldActive={isPiiShieldActive}
            onTogglePiiShield={onTogglePiiShield}
          />
        </div>
      </main>
    </div>
  );
};
