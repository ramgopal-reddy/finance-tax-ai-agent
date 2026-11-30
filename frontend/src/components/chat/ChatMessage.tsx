import React, { useState } from "react";
import { ChatMessage as ChatMessageType, ToolCall, WebSearchResult } from "@/types";
import { ScopeNotice } from "./ScopeNotice";
import {
  ThumbsUp,
  ThumbsDown,
  FileText,
  Terminal,
  ExternalLink,
  ChevronDown,
  ChevronRight,
  ShieldCheck,
  Copy,
  Check,
} from "lucide-react";
import { ApiService } from "@/services/api";

interface ChatMessageProps {
  message: ChatMessageType;
  onSelectSection: (sectionId: string) => void;
  onSelectPrompt: (prompt: string) => void;
}

export const ChatMessage: React.FC<ChatMessageProps> = ({
  message,
  onSelectSection,
  onSelectPrompt,
}) => {
  const { role, content, redactedContent, trace, feedback } = message;
  const [userRating, setUserRating] = useState<1 | -1 | undefined>(feedback);
  const [showTrace, setShowTrace] = useState(false);
  const [feedbackSent, setFeedbackSent] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleRating = async (rating: 1 | -1) => {
    setUserRating(rating);
    setFeedbackSent(true);
    await ApiService.sendFeedback({
      sessionId: "session",
      messageId: message.id,
      rating,
      faithfulness: trace?.faithfulness,
    });
  };

  const handleCopyAnswer = async () => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(content);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = content;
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
      textarea.value = content;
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

  const renderFormattedText = (raw: string) => {
    // Matches: [Sec. X], **bold**, `code`, _italic_, *italic*
    const regex = /\[\s*(?:Sec(?:tion)?\.?|§)\s*([^\]]+?)\s*\]|\*\*(.+?)\*\*|`([^`]+)`|(?<!\w)_([^_]+)_(?!\w)|(?<!\*)\*([^*]+)\*(?!\*)/gi;
    const parts: (string | React.ReactNode)[] = [];
    let lastIdx = 0;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(raw)) !== null) {
      if (match.index > lastIdx) {
        parts.push(raw.slice(lastIdx, match.index));
      }
      if (match[1]) {
        // Citation: extract core section ID (e.g. "35(2AB)" from "35(2AB) of the Income Tax Act, 1961")
        const rawSection = match[1].trim();
        const coreMatch = rawSection.match(/\b(?:\d+[A-Z]*(?:\([^)]+\))*)/i);
        const sectionId = coreMatch ? coreMatch[0] : rawSection.split(/\s+/)[0];
        parts.push(
          <button
            key={`cite-${match.index}`}
            onClick={() => onSelectSection(sectionId)}
            className="inline-flex items-center gap-1 mx-1 px-1.5 py-0.5 rounded bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.12] text-[var(--color-primary)] font-mono text-[11px] font-medium transition-colors"
            title={`View statutory provisions for Sec. ${sectionId}`}
          >
            <FileText className="w-3 h-3" />
            <span>Sec. {sectionId}</span>
          </button>
        );
      } else if (match[2]) {
        // Bold
        parts.push(
          <strong key={`bold-${match.index}`} className="font-semibold text-white">
            {match[2]}
          </strong>
        );
      } else if (match[3]) {
        // Inline code
        parts.push(
          <code key={`code-${match.index}`} className="font-mono text-[11px] px-1 py-0.5 rounded bg-white/[0.08] text-indigo-300 border border-white/[0.08]">
            {match[3]}
          </code>
        );
      } else if (match[4]) {
        // Underscore italic
        parts.push(
          <em key={`em-u-${match.index}`} className="italic text-zinc-300 font-normal">
            {match[4]}
          </em>
        );
      } else if (match[5]) {
        // Asterisk italic
        parts.push(
          <em key={`em-a-${match.index}`} className="italic text-zinc-300 font-normal">
            {match[5]}
          </em>
        );
      }
      lastIdx = regex.lastIndex;
    }
    if (lastIdx < raw.length) {
      parts.push(raw.slice(lastIdx));
    }
    return parts;
  };

  const renderMarkdown = (text: string) => {
    const lines = text.split("\n");
    const elements: React.ReactNode[] = [];
    let inTable = false;
    let tableRows: string[] = [];

    const flushTable = (key: number) => {
      if (tableRows.length === 0) return;
      const headers = tableRows[0]
        .split("|")
        .filter((c) => c.trim().length > 0)
        .map((c) => c.trim());
      const bodyRows = tableRows.slice(2).map((r) =>
        r
          .split("|")
          .filter((c) => c.trim().length > 0)
          .map((c) => c.trim())
      );

      elements.push(
        <div key={`table-${key}`} className="my-3 overflow-x-auto rounded-lg border border-white/[0.1] bg-black/20">
          <table className="w-full text-left text-xs font-mono tabular-nums">
            <thead className="bg-white/[0.05] text-zinc-300 border-b border-white/[0.08]">
              <tr>
                {headers.map((h, i) => (
                  <th key={i} className="py-2 px-3 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {bodyRows.map((row, ri) => (
                <tr key={ri} className="hover:bg-white/[0.03] transition-colors">
                  {row.map((cell, ci) => (
                    <td key={ci} className="py-2 px-3 text-zinc-200">
                      {renderFormattedText(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      tableRows = [];
      inTable = false;
    };

    lines.forEach((line, idx) => {
      const trimmed = line.trim();

      if (trimmed.startsWith("|")) {
        inTable = true;
        tableRows.push(trimmed);
        return;
      } else if (inTable) {
        flushTable(idx);
      }

      // Horizontal dividers
      if (trimmed === "---" || trimmed === "***" || trimmed === "___") {
        elements.push(<hr key={idx} className="my-3 border-white/[0.08]" />);
        return;
      }

      // Headings
      if (line.startsWith("# ")) {
        elements.push(
          <h1 key={idx} className="font-sans font-bold text-base text-white mt-4 mb-2 tracking-tight">
            {renderFormattedText(line.replace(/^#\s+/, ""))}
          </h1>
        );
      } else if (line.startsWith("## ")) {
        elements.push(
          <h2 key={idx} className="font-sans font-bold text-sm text-indigo-300 border-b border-white/[0.08] pb-1 mt-4 mb-2 tracking-tight flex items-center gap-1.5">
            <span className="text-indigo-400 font-mono text-xs">§</span>
            <span>{line.replace(/^##\s+/, "")}</span>
          </h2>
        );
      } else if (line.startsWith("### ")) {
        elements.push(
          <h3 key={idx} className="font-sans font-semibold text-xs text-zinc-100 mt-2.5 mb-1.5 tracking-tight drop-shadow-sm">
            {line.replace(/^###\s+/, "")}
          </h3>
        );
      } else if (line.startsWith("#### ")) {
        elements.push(
          <h4 key={idx} className="font-sans font-medium text-xs text-zinc-300 mt-2 mb-1">
            {line.replace(/^####\s+/, "")}
          </h4>
        );
      } else if (line.startsWith("> ")) {
        elements.push(
          <blockquote
            key={idx}
            className="my-2.5 p-3 rounded-lg border-l-2 border-[var(--color-primary)] bg-white/[0.04] text-xs font-sans text-zinc-200 italic leading-relaxed"
          >
            {renderFormattedText(line.replace(/^>\s+/, ""))}
          </blockquote>
        );
      } else if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
        elements.push(
          <li key={idx} className="ml-4 list-disc text-xs text-zinc-200 my-1 leading-relaxed">
            {renderFormattedText(line.replace(/^\s*[-*]\s+/, ""))}
          </li>
        );
      } else if (/^\d+\.\s+/.test(trimmed)) {
        elements.push(
          <li key={idx} className="ml-4 list-decimal text-xs text-zinc-200 my-1 leading-relaxed">
            {renderFormattedText(line.replace(/^\s*\d+\.\s+/, ""))}
          </li>
        );
      } else if (trimmed.length > 0) {
        elements.push(
          <p key={idx} className="my-1.5 text-xs text-zinc-100 leading-relaxed font-sans drop-shadow-[0_1px_1px_rgba(0,0,0,0.6)]">
            {renderFormattedText(line)}
          </p>
        );
      }
    });

    if (inTable) flushTable(lines.length);
    return elements;
  };

  // USER MESSAGE: Compact, proportional right-aligned glass pill
  if (role === "user") {
    return (
      <div className="flex flex-col items-end my-2.5 w-full">
        <div className="w-fit max-w-[82%] sm:max-w-[56%] rounded-2xl rounded-tr-sm glass-pill px-4 py-2.5 text-zinc-100 text-xs font-sans leading-relaxed">
          {content}
        </div>
        {redactedContent && redactedContent !== content && (
          <div className="mt-1 text-[11px] font-mono text-emerald-400 flex items-center gap-1">
            <ShieldCheck className="w-3 h-3 text-emerald-400" />
            <span>PII tokenized locally</span>
          </div>
        )}
      </div>
    );
  }

  // ASSISTANT MESSAGE: Left-aligned, proportional sheer glass card letting 3D cloud shine through
  const isBlocked = trace?.blocked;

  return (
    <div className="flex flex-col items-start my-3 w-full">
      <div
        className={`w-fit max-w-[96%] md:max-w-[74%] lg:max-w-[64%] rounded-2xl rounded-tl-sm p-4 glass-card-sheer ${
          isBlocked ? "border-amber-500/30 bg-amber-950/15" : ""
        }`}
      >
        {/* Detected Entity Tier Badge */}
        {message.detected_entity_tier && (
          <div className="mb-2.5 flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-cyan-950/60 border border-cyan-500/30 text-cyan-300">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
              <span>{message.detected_entity_tier}</span>
            </span>
          </div>
        )}

        {isBlocked && trace?.blockCategory === "out_of_domain_scope" ? (
          <ScopeNotice onSelectPrompt={onSelectPrompt} />
        ) : (
          <div>{renderMarkdown(content)}</div>
        )}

        {/* Structured AY 2026-27 Filing Summary Card */}
        {message.filing_summary && (
          <div className="mt-3.5 p-3 rounded-xl bg-black/30 border border-indigo-500/25 space-y-2 text-xs font-mono tabular-nums">
            <div className="flex items-center justify-between">
              <span className="font-sans font-semibold text-indigo-300">
                Filing Summary (AY {message.filing_summary.assessment_year})
              </span>
              <span className="px-2 py-0.5 rounded bg-indigo-500/20 border border-indigo-500/40 text-indigo-200 text-[10px]">
                {message.filing_summary.recommended_itr_form}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div className="p-2 rounded-lg bg-white/[0.03] border border-white/[0.06]">
                <div className="text-[10px] text-zinc-400 font-sans">Gross Income</div>
                <div className="text-white font-semibold">₹{Math.round(message.filing_summary.gross_total_income).toLocaleString("en-IN")}</div>
              </div>
              <div className="p-2 rounded-lg bg-white/[0.03] border border-white/[0.06]">
                <div className="text-[10px] text-zinc-400 font-sans">87A / Relief</div>
                <div className="text-emerald-400 font-semibold">
                  ₹{Math.round(message.filing_summary.section_87a_rebate_applied + message.filing_summary.marginal_relief_applied).toLocaleString("en-IN")}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-white/[0.03] border border-white/[0.06]">
                <div className="text-[10px] text-zinc-400 font-sans">Gross Tax</div>
                <div className="text-white font-semibold">₹{Math.round(message.filing_summary.gross_tax_liability).toLocaleString("en-IN")}</div>
              </div>
              <div className="p-2 rounded-lg bg-white/[0.03] border border-white/[0.06]">
                <div className="text-[10px] text-zinc-400 font-sans">
                  {message.filing_summary.net_tax_payable_or_refund >= 0 ? "Tax Payable" : "Refund Due"}
                </div>
                <div className={`font-semibold ${message.filing_summary.net_tax_payable_or_refund >= 0 ? "text-amber-400" : "text-emerald-400"}`}>
                  ₹{Math.round(Math.abs(message.filing_summary.net_tax_payable_or_refund)).toLocaleString("en-IN")}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Reconciliation & SFT Alerts */}
        {message.reconciliation_alerts && message.reconciliation_alerts.length > 0 && (
          <div className="mt-2.5 space-y-1.5">
            {message.reconciliation_alerts.map((al, i) => (
              <div
                key={i}
                className={`p-2.5 rounded-lg border text-[11px] font-sans ${
                  al.severity === "critical"
                    ? "bg-red-950/30 border-red-500/35 text-red-200"
                    : al.severity === "warning"
                      ? "bg-amber-950/30 border-amber-500/35 text-amber-200"
                      : "bg-cyan-950/25 border-cyan-500/30 text-cyan-200"
                }`}
              >
                <div className="font-semibold">{al.title}</div>
                <div className="text-zinc-300 text-[10px] mt-0.5">{al.message}</div>
              </div>
            ))}
          </div>
        )}

        {/* Startup & Founder Summary Card */}
        {message.startup_summary && (
          <div className="mt-3 p-3 rounded-xl bg-black/30 border border-emerald-500/25 space-y-2 text-xs font-mono tabular-nums">
            <div className="flex items-center justify-between">
              <span className="font-sans font-semibold text-emerald-300">
                Startup Tax Shield ({message.startup_summary.entity_structure})
              </span>
              <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 text-[10px]">
                80-IAC Saved: ₹{Math.round(message.startup_summary.tax_saved_80iac).toLocaleString("en-IN")}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
              <div className="p-2 rounded-lg bg-white/[0.03] border border-white/[0.06]">
                <div className="text-[10px] text-zinc-400 font-sans">R&D Sec. 35(2AB)</div>
                <div className="text-white font-semibold">₹{Math.round(message.startup_summary.rd_deduction_35_2ab).toLocaleString("en-IN")}</div>
              </div>
              <div className="p-2 rounded-lg bg-white/[0.03] border border-white/[0.06]">
                <div className="text-[10px] text-zinc-400 font-sans">Tech Dep + ITC</div>
                <div className="text-emerald-400 font-semibold">
                  ₹{Math.round(message.startup_summary.tech_depreciation_sec32 + message.startup_summary.gst_itc_credit).toLocaleString("en-IN")}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-white/[0.03] border border-white/[0.06]">
                <div className="text-[10px] text-zinc-400 font-sans">Founder Tax</div>
                <div className="text-white font-semibold">₹{Math.round(message.startup_summary.founder_personal_tax).toLocaleString("en-IN")}</div>
              </div>
            </div>
          </div>
        )}

        {/* Recommended Proactive Follow-ups */}
        {message.recommended_followups && message.recommended_followups.length > 0 && (
          <div className="mt-3.5 pt-2.5 border-t border-white/[0.08]">
            <div className="text-[10px] font-mono uppercase tracking-wider text-cyan-400/80 mb-1.5 flex items-center gap-1">
              <span>Recommended Follow-ups</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {message.recommended_followups.map((q, idx) => (
                <button
                  key={idx}
                  onClick={() => onSelectPrompt(q)}
                  className="text-left text-[11px] px-2.5 py-1 rounded-lg border border-white/10 hover:border-cyan-500/50 hover:bg-cyan-500/10 text-zinc-300 hover:text-white transition-all"
                >
                  ↳ {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Web Search Sources Card */}
        {trace?.webResults && trace.webResults.length > 0 && (
          <div className="mt-4 pt-3 border-t border-white/[0.08]">
            <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-300 mb-2">
              <ExternalLink className="w-3.5 h-3.5 text-[var(--color-primary)]" />
              <span>Regulatory Sources</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {trace.webResults.map((web: WebSearchResult, i: number) => (
                <a
                  key={i}
                  href={web.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.08] transition-all flex flex-col justify-between group"
                >
                  <div>
                    <div className="text-[11px] font-medium text-zinc-100 group-hover:text-[var(--color-primary)] transition-colors line-clamp-1">
                      {web.title}
                    </div>
                    <div className="text-[10px] text-zinc-400 line-clamp-2 mt-1">
                      {web.snippet}
                    </div>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[9px] font-mono text-zinc-500">
                    <span>{web.source}</span>
                    <span className="text-[var(--color-primary)]">View &rarr;</span>
                  </div>
                </a>
              ))}
            </div>
          </div>
        )}

        {/* Action bar */}
        <div className="mt-4 pt-2.5 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => handleRating(1)}
              className={`p-1 rounded-md hover:bg-white/[0.08] transition-colors ${
                userRating === 1 ? "text-emerald-400 bg-emerald-500/15" : "text-zinc-400"
              }`}
              title="Helpful"
            >
              <ThumbsUp className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => handleRating(-1)}
              className={`p-1 rounded-md hover:bg-white/[0.08] transition-colors ${
                userRating === -1 ? "text-rose-400 bg-rose-500/15" : "text-zinc-400"
              }`}
              title="Not helpful"
            >
              <ThumbsDown className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleCopyAnswer}
              className="p-1 rounded-md hover:bg-white/[0.08] text-zinc-400 hover:text-zinc-200 transition-colors ml-1"
              title="Copy answer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
            {feedbackSent && (
              <span className="text-[10px] text-zinc-400 font-mono ml-1">Saved</span>
            )}
          </div>

          <div className="flex items-center gap-3 text-[11px] text-zinc-300">
            {trace?.faithfulness != null && (
              <span className="text-emerald-400 font-medium">
                Faithfulness {trace.faithfulness.toFixed(2)}
              </span>
            )}
            {trace?.latencyMs && <span className="tabular-nums text-zinc-400">{(trace.latencyMs / 1000).toFixed(1)}s</span>}
            <button
              onClick={() => setShowTrace(!showTrace)}
              className="inline-flex items-center gap-1 text-zinc-300 hover:text-white transition-colors"
            >
              <Terminal className="w-3 h-3" />
              <span>Trace ({trace?.path.length || 0})</span>
              {showTrace ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
            </button>
          </div>
        </div>

        {/* Collapsible Trace Accordion */}
        {showTrace && trace && (
          <div className="mt-3 p-3 rounded-lg bg-black/30 border border-white/[0.08] text-xs font-mono space-y-2.5">
            <div>
              <div className="text-[10px] text-zinc-400 uppercase tracking-wider mb-1">
                Execution Path
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {trace.path.map((node, idx) => (
                  <React.Fragment key={idx}>
                    <span className="px-2 py-0.5 rounded bg-white/[0.06] text-zinc-200 border border-white/[0.1] text-[10px]">
                      {node}
                    </span>
                    {idx < trace.path.length - 1 && (
                      <span className="text-zinc-500 text-[10px]">&rarr;</span>
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>

            {trace.toolCalls && trace.toolCalls.length > 0 && (
              <div>
                <div className="text-[10px] text-zinc-400 uppercase tracking-wider mb-1">
                  Deterministic Math Calls
                </div>
                {trace.toolCalls.map((tc: ToolCall, idx: number) => (
                  <div key={idx} className="p-2 rounded bg-white/[0.04] border border-white/[0.08] my-1 text-[11px]">
                    <div className="flex items-center justify-between font-medium text-zinc-200">
                      <span>
                        Step {tc.step}: {tc.tool}
                      </span>
                      <span className={tc.ok ? "text-emerald-400" : "text-rose-400"}>
                        {tc.ok ? "PASS" : "FAIL"}
                      </span>
                    </div>
                    {tc.math_trace && tc.math_trace.length > 0 && (
                      <div className="mt-1 p-1.5 rounded bg-black/30 text-[10px] text-zinc-300 whitespace-pre-wrap">
                        {tc.math_trace.join("\n")}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
