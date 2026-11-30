import { ChatMessage, ChatSession } from "@/types";

const SESSIONS_KEY = "finetax_sessions";
const SEEDED_KEY = "finetax_sessions_seeded";

function createSeededSessions(): ChatSession[] {
  const now = Date.now();
  return [
    {
      id: "s-preview-18l",
      title: "New vs Old Regime for ₹18L CTC",
      preview: "Under Section 115BAC (New Regime), your total tax liability is ₹2,21,000...",
      updatedAt: now - 1000 * 60 * 18,
      messages: [
        {
          id: "seed-1-u",
          role: "user",
          content: "Compare New vs Old tax regime for ₹18,00,000 salaried CTC with ₹1.5L 80C and ₹25k 80D.",
          timestamp: now - 1000 * 60 * 19,
        },
        {
          id: "seed-1-a",
          role: "assistant",
          content:
            "### Regime Optimization Analysis (₹18,00,000 CTC)\n\n- **New Tax Regime (Section 115BAC)**: With the ₹75,000 standard deduction, taxable income is **₹17,25,000**, yielding a total tax of **₹2,21,000** (including 4% Health & Education Cess).\n- **Old Tax Regime**: Even with ₹1,50,000 under Section 80C, ₹25,000 under Section 80D, and ₹50,000 standard deduction, taxable income is **₹15,75,000**, yielding **₹2,96,400**.\n\n**Recommendation:** Opt for the **New Concessional Regime** to save **₹75,400** annually unless you also claim substantial HRA exemption under Section 10(13A) or home loan interest.",
          citations: ["115BAC", "80C", "80D", "10(13A)"],
          timestamp: now - 1000 * 60 * 18,
        },
      ],
    },
    {
      id: "s-preview-87a",
      title: "Section 87A Rebate & ₹7.75L Threshold",
      preview: "Zero tax liability applies up to ₹7,75,000 gross salary under 115BAC...",
      updatedAt: now - 1000 * 60 * 60 * 4,
      messages: [
        {
          id: "seed-2-u",
          role: "user",
          content: "How does Section 87A rebate work for ₹7.5 Lakh salaried income?",
          timestamp: now - 1000 * 60 * 60 * 4 - 45000,
        },
        {
          id: "seed-2-a",
          role: "assistant",
          content:
            "### Section 87A Rebate Eligibility\n\nFor salaried individuals under **Section 115BAC**, the **₹75,000 Standard Deduction** reduces ₹7,50,000 gross salary to **₹6,75,000** taxable income.\n\nBecause taxable income does not exceed **₹7,00,000**, **Section 87A** provides a 100% rebate (up to ₹25,000), resulting in **₹0 net tax payable**.",
          citations: ["87A", "115BAC"],
          timestamp: now - 1000 * 60 * 60 * 4,
        },
      ],
    },
    {
      id: "s-preview-nps",
      title: "Maximizing NPS 80CCD(1B) & HRA",
      preview: "Combining ₹50,000 NPS Tier-1 with HRA exemption under Section 10(13A)...",
      updatedAt: now - 1000 * 60 * 60 * 26,
      messages: [
        {
          id: "seed-3-u",
          role: "user",
          content: "Can I claim ₹50,000 NPS under 80CCD(1B) over and above 80C?",
          timestamp: now - 1000 * 60 * 60 * 26 - 30000,
        },
        {
          id: "seed-3-a",
          role: "assistant",
          content:
            "### Additional NPS Deduction — Section 80CCD(1B)\n\nYes. Contributions up to **₹50,000** in NPS Tier-I qualify under **Section 80CCD(1B)** over and above the **₹1,50,000** limit of **Section 80C** (available under the Old Regime).\n\nFor employer-side corporate NPS under **Section 80CCD(2)**, deductions up to 14% of basic salary (New Regime) / 10% (Old Regime) remain available in both regimes.",
          citations: ["80CCD(1B)", "80C", "10(13A)"],
          timestamp: now - 1000 * 60 * 60 * 26,
        },
      ],
    },
  ];
}

function readRawSessions(): ChatSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
    if (!localStorage.getItem(SEEDED_KEY)) {
      const seeded = createSeededSessions();
      localStorage.setItem(SESSIONS_KEY, JSON.stringify(seeded));
      localStorage.setItem(SEEDED_KEY, "1");
      return seeded;
    }
    return [];
  } catch {
    return [];
  }
}

function writeSessions(sessions: ChatSession[]): void {
  try {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
  } catch (err) {
    console.warn("Failed to persist sessions to localStorage:", err);
  }
}

function deriveTitle(messages: ChatMessage[]): string {
  const firstUser = messages.find((m) => m.role === "user" && m.content.trim().length > 0);
  if (!firstUser) return "Untitled Analysis";
  const text = firstUser.content.trim().replace(/\s+/g, " ");
  return text.length > 52 ? `${text.slice(0, 52)}…` : text;
}

function derivePreview(messages: ChatMessage[]): string {
  const last = [...messages].reverse().find((m) => m.content.trim().length > 0);
  if (!last) return "Empty conversation";
  const clean = last.content.replace(/[#*_`>]/g, "").replace(/\s+/g, " ").trim();
  return clean.length > 96 ? `${clean.slice(0, 96)}…` : clean;
}

export const SessionStore = {
  getSessions(): ChatSession[] {
    return readRawSessions().sort((a, b) => b.updatedAt - a.updatedAt);
  },

  getSession(sessionId: string): ChatSession | undefined {
    return readRawSessions().find((s) => s.id === sessionId);
  },

  saveSessionMessages(sessionId: string, messages: ChatMessage[]): ChatSession[] {
    const sessions = readRawSessions();
    if (messages.length === 0) {
      return sessions.sort((a, b) => b.updatedAt - a.updatedAt);
    }

    const updatedSession: ChatSession = {
      id: sessionId,
      title: deriveTitle(messages),
      preview: derivePreview(messages),
      updatedAt: messages[messages.length - 1]?.timestamp || Date.now(),
      messages,
    };

    const idx = sessions.findIndex((s) => s.id === sessionId);
    if (idx >= 0) {
      sessions[idx] = updatedSession;
    } else {
      sessions.unshift(updatedSession);
    }

    writeSessions(sessions);
    return sessions.sort((a, b) => b.updatedAt - a.updatedAt);
  },

  deleteSession(sessionId: string): ChatSession[] {
    const filtered = readRawSessions().filter((s) => s.id !== sessionId);
    writeSessions(filtered);
    return filtered.sort((a, b) => b.updatedAt - a.updatedAt);
  },
};
