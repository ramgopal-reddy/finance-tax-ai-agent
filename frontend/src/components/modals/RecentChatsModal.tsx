import React, { useEffect, useMemo, useState } from "react";
import { ChatSession } from "@/types";
import { History, MessageSquare, Plus, Search, Trash2, X, Clock } from "lucide-react";

interface RecentChatsModalProps {
  isOpen: boolean;
  onClose: () => void;
  sessions: ChatSession[];
  activeSessionId: string;
  onSelectSession: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => void;
  onNewSession: () => void;
}

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return "Yesterday";
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString();
}

export const RecentChatsModal: React.FC<RecentChatsModalProps> = ({
  isOpen,
  onClose,
  sessions,
  activeSessionId,
  onSelectSession,
  onDeleteSession,
  onNewSession,
}) => {
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setQuery("");
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.preview.toLowerCase().includes(q) ||
        s.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  }, [sessions, query]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-4 animate-in fade-in duration-150"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Recent Chats"
    >
      <div
        className="w-full max-w-lg rounded-2xl linear-card border border-white/[0.12] bg-zinc-950/90 shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-zinc-900 border border-white/[0.1] flex items-center justify-center">
              <History className="w-4 h-4 text-[var(--color-primary)]" />
            </div>
            <div>
              <h2 className="font-sans font-semibold text-sm text-zinc-100">Recent Chats</h2>
              <p className="text-[11px] text-zinc-400">
                {sessions.length} saved {sessions.length === 1 ? "session" : "sessions"}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/[0.06] text-zinc-400 hover:text-zinc-200 transition-colors"
            aria-label="Close recent chats"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search Bar */}
        <div className="px-5 pt-3.5 pb-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tax queries, sections (115BAC, 80C)…"
              autoFocus
              className="w-full bg-zinc-900/90 border border-white/[0.08] rounded-xl py-2 pl-9 pr-3 text-xs text-zinc-100 placeholder-zinc-500 focus:border-[var(--color-primary)]/50 focus:outline-none transition-colors"
            />
          </div>
        </div>

        {/* Sessions List */}
        <div className="flex-1 overflow-y-auto px-5 py-2 space-y-2">
          {filtered.length === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center text-center text-zinc-500">
              <MessageSquare className="w-7 h-7 text-zinc-700 mb-2" />
              <p className="text-xs font-sans text-zinc-400">
                {query ? "No chats match your search." : "No recent chats yet."}
              </p>
              <p className="text-[11px] text-zinc-600 mt-0.5">
                Start a conversation to save it to your session history.
              </p>
            </div>
          ) : (
            filtered.map((session) => {
              const isActive = session.id === activeSessionId;
              return (
                <div
                  key={session.id}
                  onClick={() => {
                    onSelectSession(session.id);
                    onClose();
                  }}
                  className={`group p-3.5 rounded-xl border transition-all cursor-pointer flex items-start justify-between gap-3 ${
                    isActive
                      ? "bg-white/[0.07] border-[var(--color-primary)]/40 shadow-sm"
                      : "bg-zinc-900/50 border-white/[0.06] hover:bg-zinc-900/90 hover:border-white/[0.14]"
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-sans font-medium text-xs text-zinc-100 truncate">
                        {session.title}
                      </span>
                      {isActive && (
                        <span className="shrink-0 text-[9px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-[var(--color-primary)]/15 text-[var(--color-primary)] border border-[var(--color-primary)]/30">
                          Active
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-zinc-400 line-clamp-1 leading-relaxed">
                      {session.preview}
                    </p>
                    <div className="flex items-center gap-3 text-[10px] font-mono text-zinc-500 pt-0.5">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-2.5 h-2.5" />
                        {formatRelativeTime(session.updatedAt)}
                      </span>
                      <span>•</span>
                      <span>{session.messages.length} msgs</span>
                    </div>
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteSession(session.id);
                    }}
                    className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 opacity-70 group-hover:opacity-100 transition-all shrink-0"
                    title="Delete chat"
                    aria-label={`Delete ${session.title}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-white/[0.08] bg-zinc-950/70 flex items-center justify-between">
          <span className="text-[11px] font-mono text-zinc-500">
            Stored locally • Synced when backend active
          </span>
          <button
            onClick={() => {
              onNewSession();
              onClose();
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 font-medium text-xs font-sans transition-colors shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Chat</span>
          </button>
        </div>
      </div>
    </div>
  );
};
