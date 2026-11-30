import React, { useEffect, useRef, useState } from "react";
import { ChatMessage as ChatMessageType, HoloTheme, AgentStage } from "@/types";
import { WebGLQuantumCloud } from "@/components/hologram/WebGLQuantumCloud";
import { DynamicStageTicker } from "@/components/chat/DynamicStageTicker";
import { ClaudeSpinner } from "@/components/chat/ClaudeSpinner";
import { ChatMessage } from "@/components/chat/ChatMessage";
import { ChatInput } from "@/components/chat/ChatInput";
import {
  MessageSquare,
  ChevronDown,
  Sparkles,
  FileText,
  Plus,
  History,
  RotateCcw,
  Layers,
  ShieldCheck,
  Minus,
  Maximize2,
} from "lucide-react";

interface AmbientCopilotLayoutProps {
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

const SIZE_STORAGE_KEY = "finetax_desk_size";
const DEFAULT_SIZE = { width: 400, height: 560 };
const MIN_WIDTH = 300;
const MIN_HEIGHT = 360;

function clampSize(w: number, h: number) {
  const maxW = typeof window !== "undefined" ? Math.min(760, Math.max(MIN_WIDTH, window.innerWidth - 32)) : 760;
  const maxH = typeof window !== "undefined" ? Math.min(740, Math.max(MIN_HEIGHT, window.innerHeight - 120)) : 740;
  return {
    width: Math.round(Math.min(maxW, Math.max(MIN_WIDTH, w))),
    height: Math.round(Math.min(maxH, Math.max(MIN_HEIGHT, h))),
  };
}

export const AmbientCopilotLayout: React.FC<AmbientCopilotLayoutProps> = ({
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
  const [isOpen, setIsOpen] = useState(true);
  const [showHud, setShowHud] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (messages.length > 0) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);
  const [modalSize, setModalSize] = useState<{ width: number; height: number }>(() => {
    try {
      const saved = localStorage.getItem(SIZE_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed?.width === "number" && typeof parsed?.height === "number") {
          return clampSize(parsed.width, parsed.height);
        }
      }
    } catch {}
    return clampSize(DEFAULT_SIZE.width, DEFAULT_SIZE.height);
  });

  const dragRef = useRef<{
    mode: "left" | "top" | "corner";
    startX: number;
    startY: number;
    startW: number;
    startH: number;
  } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(SIZE_STORAGE_KEY, JSON.stringify(modalSize));
    } catch {}
  }, [modalSize]);

  useEffect(() => {
    const onWindowResize = () => {
      setModalSize((prev) => clampSize(prev.width, prev.height));
    };
    window.addEventListener("resize", onWindowResize);
    return () => window.removeEventListener("resize", onWindowResize);
  }, []);

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const dx = drag.startX - e.clientX; // dragging left increases width
      const dy = drag.startY - e.clientY; // dragging up increases height
      const nextW = drag.mode === "top" ? drag.startW : drag.startW + dx;
      const nextH = drag.mode === "left" ? drag.startH : drag.startH + dy;
      setModalSize(clampSize(nextW, nextH));
    };

    const onPointerUp = () => {
      dragRef.current = null;
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, []);

  const startResize = (mode: "left" | "top" | "corner", e: React.PointerEvent) => {
    e.preventDefault();
    dragRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      startW: modalSize.width,
      startH: modalSize.height,
    };
  };

  const stepSize = (dw: number, dh: number) => {
    setModalSize((prev) => clampSize(prev.width + dw, prev.height + dh));
  };

  const resetSize = () => {
    setModalSize(clampSize(DEFAULT_SIZE.width, DEFAULT_SIZE.height));
  };

  return (
    <div className="flex-1 flex flex-col relative overflow-hidden w-full h-full bg-[#060609] text-zinc-100">
      {/* 1. FULL-BLEED 65,000-PARTICLE 3D WEBGL CORE (Unobstructed Center) */}
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        <WebGLQuantumCloud
          theme={theme}
          isThinking={isThinking}
          takeover={isThinking}
          particleCount={65000}
        />
      </div>

      {/* 2. TOP FLOATING GLASS PILLS (Session + HUD/Copilot Toggles) */}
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

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setShowHud(!showHud)}
            className={`hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full glass-pill text-[11px] font-sans transition-all ${
              showHud ? "text-white border-[var(--color-primary)]/40" : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Layers className="w-3 h-3 text-[var(--color-primary)]" />
            <span>Statutory HUD</span>
          </button>
          <button
            onClick={() => setIsOpen(!isOpen)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full glass-pill text-[11px] font-sans transition-all ${
              isOpen ? "text-white border-[var(--color-primary)]/40" : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <MessageSquare className="w-3 h-3 text-[var(--color-primary)]" />
            <span>Copilot</span>
          </button>
        </div>
      </div>

      {/* 3. TAKEOVER TICKER DURING THINKING */}
      {isThinking && (
        <div className="absolute inset-x-0 bottom-24 z-40 px-4 flex flex-col items-center justify-end pointer-events-none animate-in fade-in duration-500">
          <DynamicStageTicker currentStage={activeStage} className="pointer-events-auto" />
        </div>
      )}

      {/* 4. LEFT SPATIAL HUD (Tucked cleanly at bottom-left, behind overlapping Copilot if expanded) */}
      <div
        className={`flex-1 flex items-end justify-start px-4 sm:px-6 pt-14 pb-5 overflow-hidden relative z-10 pointer-events-none transition-all duration-700 ${
          isThinking ? "opacity-15 scale-[0.97] blur-[2px]" : "opacity-100 scale-100"
        }`}
      >
        {showHud && (
          <aside className="hidden md:flex w-72 lg:w-80 flex-col gap-3 max-h-full overflow-y-auto no-scrollbar pointer-events-auto">
            <div className="p-4 rounded-2xl glass-card-sheer space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-sans font-semibold text-white">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                  <span>Ambient Desk</span>
                </div>
                <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-400">
                  <ShieldCheck className="w-3 h-3" />
                  {isPiiShieldActive ? "Shield On" : "Shield Off"}
                </span>
              </div>

              <p className="text-[11px] text-zinc-300 leading-relaxed">
                Background statutory monitor keeping the 3D neural core unobstructed while tracking regime thresholds.
              </p>

              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {["115BAC", "87A", "80C", "80D", "80CCD(1B)"].map((sec) => (
                  <button
                    key={sec}
                    onClick={() => onSelectSection(sec)}
                    className="px-2 py-0.5 rounded-full glass-pill text-[10px] font-mono text-zinc-200 hover:text-[var(--color-primary)] hover:border-[var(--color-primary)]/40 transition-colors"
                  >
                    § {sec}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-2xl glass-card-sheer space-y-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-sans font-semibold text-zinc-200 uppercase tracking-wider">
                <FileText className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                <span>Slabs Quick Matrix</span>
              </div>

              <div className="space-y-2 text-[11px] font-mono tabular-nums">
                <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.07]">
                  <div className="text-[10px] font-sans font-semibold text-[var(--color-primary)] mb-1">
                    New Regime (115BAC • ₹75k Std Ded.)
                  </div>
                  <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] text-zinc-300">
                    <span>₹0–3L: Nil</span>
                    <span>₹3–7L: 5% (87A)</span>
                    <span>₹7–10L: 10%</span>
                    <span>₹10–12L: 15%</span>
                    <span>₹12–15L: 20%</span>
                    <span>&gt;₹15L: 30%</span>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.07]">
                  <div className="text-[10px] font-sans font-semibold text-amber-400 mb-1">
                    Old Regime (Itemized)
                  </div>
                  <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] text-zinc-300">
                    <span>₹0–2.5L: Nil</span>
                    <span>₹2.5–5L: 5%</span>
                    <span>₹5–10L: 20%</span>
                    <span>&gt;₹10L: 30%</span>
                  </div>
                </div>
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* 5. OVERLAPPING RESIZABLE COPILOT CHAT MODAL (Overlaps 3D Background Core) */}
      <div
        className={`absolute bottom-5 right-4 sm:right-6 z-30 transition-opacity duration-500 ${
          isThinking ? "opacity-25 pointer-events-none" : "opacity-100"
        }`}
      >
        {isOpen ? (
          <div
            style={{ width: `${modalSize.width}px`, height: `${modalSize.height}px` }}
            className="relative rounded-2xl glass-card-sheer flex flex-col shadow-2xl overflow-hidden border border-white/[0.15] animate-in fade-in slide-in-from-bottom-4 duration-200"
          >
            {/* Drag Resize Handles: Top Edge, Left Edge, Top-Left Corner */}
            <div
              onPointerDown={(e) => startResize("top", e)}
              className="absolute top-0 inset-x-3 h-1.5 cursor-ns-resize z-20 hover:bg-[var(--color-primary)]/30 transition-colors"
              title="Drag to resize height"
            />
            <div
              onPointerDown={(e) => startResize("left", e)}
              className="absolute left-0 inset-y-3 w-1.5 cursor-ew-resize z-20 hover:bg-[var(--color-primary)]/30 transition-colors"
              title="Drag to resize width"
            />
            <div
              onPointerDown={(e) => startResize("corner", e)}
              className="absolute top-0 left-0 w-4 h-4 cursor-nwse-resize z-30 flex items-center justify-center group"
              title="Drag corner to resize chat modal"
            >
              <span className="w-2 h-2 rounded-tl border-t-2 border-l-2 border-white/30 group-hover:border-[var(--color-primary)] transition-colors" />
            </div>

            {/* Header with Bounded Resize Controls */}
            <div className="px-4 py-2.5 border-b border-white/[0.08] bg-black/35 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-[var(--color-primary)] shadow-[0_0_8px_var(--color-primary)] shrink-0" />
                <div className="min-w-0">
                  <div className="font-sans text-xs font-semibold text-zinc-100 truncate">
                    FineTax Copilot
                  </div>
                  <div className="text-[10px] font-mono text-zinc-400">
                    {isThinking ? "Reasoning…" : "Ambient Ready"}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => stepSize(-60, -60)}
                  className="p-1 rounded-md hover:bg-white/[0.08] text-zinc-400 hover:text-white transition-colors"
                  title="Decrease modal size"
                  aria-label="Decrease chat modal size"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => stepSize(60, 60)}
                  className="p-1 rounded-md hover:bg-white/[0.08] text-zinc-400 hover:text-white transition-colors"
                  title="Increase modal size"
                  aria-label="Increase chat modal size"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={resetSize}
                  className="p-1 rounded-md hover:bg-white/[0.08] text-zinc-400 hover:text-white transition-colors"
                  title="Reset modal size"
                  aria-label="Reset chat modal size"
                >
                  <Maximize2 className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="p-1 rounded-md hover:bg-white/[0.08] text-zinc-400 hover:text-white transition-colors ml-0.5"
                  title="Minimize Copilot"
                  aria-label="Minimize Copilot"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Spinner when thinking */}
            {isThinking && (
              <div className="px-3 py-1.5 border-b border-white/[0.08] bg-black/30 flex justify-center">
                <ClaudeSpinner isThinking={isThinking} activeStage={activeStage} />
              </div>
            )}

            {/* Messages Feed */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-4 text-zinc-400">
                  <MessageSquare className="w-6 h-6 text-[var(--color-primary)]/70 mb-1.5" />
                  <p className="text-xs font-sans text-zinc-200">FineTax Copilot Ready</p>
                  <p className="text-[11px] text-zinc-400 mt-1 max-w-xs">
                    Resize using the corner handle or +/- controls. Ask about tax slabs, 87A rebates, or statutory sections.
                  </p>
                </div>
              ) : (
                messages.map((m) => (
                  <ChatMessage
                    key={m.id}
                    message={m}
                    onSelectSection={onSelectSection}
                    onSelectPrompt={onSendMessage}
                  />
                )).concat(<div key="messages-end" ref={messagesEndRef} />)
              )}
            </div>

            {/* Input */}
            <div className="p-3 border-t border-white/[0.08] bg-black/35">
              <ChatInput
                onSendMessage={onSendMessage}
                disabled={isThinking}
                isPiiShieldActive={isPiiShieldActive}
                onTogglePiiShield={onTogglePiiShield}
              />
            </div>
          </div>
        ) : (
          <button
            onClick={() => setIsOpen(true)}
            className="flex items-center gap-2.5 px-4 py-2.5 rounded-full glass-pill hover:border-white/25 transition-all shadow-lg cursor-pointer"
          >
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-primary)] shadow-[0_0_10px_var(--color-primary)]" />
            <div className="text-left">
              <div className="font-sans text-xs font-semibold text-zinc-100">FineTax Copilot</div>
              <div className="text-[10px] font-mono text-emerald-400">● Active</div>
            </div>
          </button>
        )}
      </div>
    </div>
  );
};
