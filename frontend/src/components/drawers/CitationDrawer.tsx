import React, { useEffect, useState } from "react";
import { StatutorySection } from "@/types";
import { ApiService } from "@/services/api";
import { X, BookOpen, Copy, Check, Calendar, FileText } from "lucide-react";

interface CitationDrawerProps {
  sectionId: string | null;
  onClose: () => void;
}

export const CitationDrawer: React.FC<CitationDrawerProps> = ({ sectionId, onClose }) => {
  const [data, setData] = useState<StatutorySection | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!sectionId) {
      setData(null);
      return;
    }

    setLoading(true);
    ApiService.getSection(sectionId)
      .then((res) => setData(res))
      .catch((err) => console.error("Error fetching section:", err))
      .finally(() => setLoading(false));
  }, [sectionId]);

  if (!sectionId) return null;

  const handleCopy = async () => {
    if (!data) return;
    const textToCopy = `Section ${data.section_id} - ${data.title}\nAct: ${data.act}\n\n${data.full_text}`;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(textToCopy);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = textToCopy;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = textToCopy;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
      <div
        className="w-full max-w-lg h-full bg-zinc-950 border-l border-white/[0.08] p-6 flex flex-col shadow-2xl overflow-y-auto animate-in slide-in-from-right duration-250"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-indigo-400" />
            <h3 className="font-sans font-semibold text-xs text-zinc-200 uppercase tracking-wider">
              Statutory Provision Inspector
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md hover:bg-white/[0.06] text-zinc-500 hover:text-zinc-300 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center text-zinc-500 space-y-2 font-mono text-xs">
            <div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
            <span>Fetching official CBDT statutes…</span>
          </div>
        ) : data ? (
          <div className="flex-1 py-4 space-y-4 font-sans text-xs text-zinc-300">
            {/* Title & Section Tag */}
            <div>
              <div className="inline-block px-2 py-0.5 rounded bg-zinc-900 border border-white/[0.08] text-indigo-400 font-mono font-medium text-xs mb-2">
                Section {data.section_id}
              </div>
              <h2 className="font-sans font-semibold text-base text-zinc-100 leading-snug">
                {data.title}
              </h2>
            </div>

            {/* Act & Chapter metadata */}
            <div className="p-3 rounded-xl bg-zinc-900/60 border border-white/[0.06] space-y-1.5 text-[11px] text-zinc-400">
              <div className="flex items-center gap-2">
                <FileText className="w-3.5 h-3.5 text-zinc-400" />
                <span>{data.act}</span>
              </div>
              <div className="text-[10px] text-zinc-500">{data.chapter}</div>
              <div className="flex items-center gap-2 text-emerald-400 pt-1">
                <Calendar className="w-3.5 h-3.5" />
                <span>Effective Date: {data.effective_date}</span>
              </div>
            </div>

            {/* Full text */}
            <div className="space-y-1.5">
              <div className="text-[10px] text-zinc-500 uppercase tracking-wider font-mono">
                Official Statutory Clauses
              </div>
              <div className="p-3.5 rounded-xl bg-zinc-900/40 border border-white/[0.06] text-zinc-300 text-xs leading-relaxed whitespace-pre-wrap font-sans">
                {data.full_text}
              </div>
            </div>

            {/* Copy button */}
            <button
              onClick={handleCopy}
              className="w-full py-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-white/[0.08] text-zinc-200 text-xs font-medium flex items-center justify-center gap-2 transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-400 font-medium">Citation Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Copy Statutory Citation</span>
                </>
              )}
            </button>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center text-zinc-500 text-xs font-sans">
            Statute details unavailable.
          </div>
        )}
      </div>
    </div>
  );
};
