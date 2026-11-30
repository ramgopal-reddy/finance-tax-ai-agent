/**
 * System-level Out-of-Domain Scope Guardrail for FineTax.
 * Implements a Two-Tier Edge Cascade:
 *   Tier 0: Instant Regex Vocabulary Match (0 ms, 0 Neurons)
 *   Tier 1: Prohibited Domain Denylist & Boundary Enforcement
 */

// Core Comprehensive Financial Advisory & Corporate/Startup Taxation Vocabulary
const FINANCE_TAX_KEYWORDS = [
  /\b(tax|taxes|taxation|taxable|regime|regimes|old regime|new regime)\b/i,
  /\b(income[\s-]*tax|gst|cgst|sgst|igst|tds|tcs|itr|itr-?[1-7])\b/i,
  /\b(salary|salaried|ctc|package|gross income|net income|in-hand|compensation|remuneration|perquisite|allowance)\b/i,
  /\b(deduction|deductions|exemption|exemptions|rebate|rebates|slab|slabs)\b/i,
  /\b(80c|80d|80ccd|80ccd\(?1b\)?|80ccd\(?2\)?|87a|115bac|10\(13a\)|288a|270a|276c|111a|112a?|54[a-z]?|80[\s-]*iac|56\(2\)\(viib\)|angel\s*tax)\b/i,
  /\b(hra|nps|ppf|epf|vpf|sukanya|elss|lic|mediclaim|health insurance)\b/i,
  /\b(capital gains?|stcg|ltcg|shares?|mutual funds?|equity|equities|crypto|vda|stock\s*options?|esops?|rsu|sweat\s*equity|vesting|cliff)\b/i,
  /\b(startup|startups|founder|founders|dpiit|unicorn|seed\s*round|series\s*[a-d]|venture\s*capital|vc|angel\s*investor|term\s*sheet|safe\s*note|convertible\s*note|cap\s*table|pre-money|post-money|dilution)\b/i,
  /\b(corporate\s*tax|corporate\s*finance|dividend\s*distribution|buyback|merger|acquisition|demerger|holding\s*company|subsidiary|transfer\s*pricing|gaar)\b/i,
  /\b(stock|stocks|stock\s*market|securities|debentures?|bonds?|sgb|sovereign gold bond|sip|etf|index funds?|demat|trading|day\s*trading|f&o|futures|options|dividends?|bonus shares?)\b/i,
  /\b(money\s*laundering|pmla|prevention of money laundering|black\s*money|unaccounted|unexplained|cash\s*credit|hawala|benami|shell\s*compan(y|ies)|tax\s*evasion|tax\s*fraud|fiu|fiu-ind|enforcement\s*directorate|proceeds\s*of\s*crime|placement|layering|integration|smurfing)\b/i,
  /\b(section\s*\d+[a-z]*|sec\.?\s*\d+[a-z]*|68|69|69a|69b|69c|69d|115bbe|271aac|285ba|sft|ctr|str)\b/i,
  /\b(invest(ment|ments|ing|or)?|wealth|portfolio|assets?|net\s*worth|capital|cash\s*flow|liquidity|fixed\s*deposit|fd|savings\s*account|recurring\s*deposit|rd|interest\s*income|80tta|80ttb|home\s*loan|housing\s*loan|mortgage|emi|pension|annuity|gratuity|provident\s*fund|real\s*estate|stamp\s*duty|circle\s*rate)\b/i,
  /\b(cbdt|cbic|finance act|budget 202[0-9]|inter-state|intra-state|composition scheme|rbi|sebi|inflation|gdp|fiscal\s*deficit|repo\s*rate|macroeconomic|microeconomic)\b/i,
  /\b(standard deduction|cess|surcharge|marginal relief|advance tax)\b/i,
  /\b(audit|tax audit|turnover|form 16|form 26as|ais|tis|pan|tan)\b/i,
  /\b(freelanc(er|ing)|consultant|business income|presumptive|44ad|44ada)\b/i,
  /\b(rent receipt|rent paid|house property|interest deduction|24b)\b/i,
];

// Elliptical follow-up / continuation patterns
const ELLIPTICAL_FOLLOWUP_PATTERN = /^(explain(\s+this)?\s+again|why\??|how\??|what\s+about\s+(that|this|the\s+other\s+one)\??|tell\s+me\s+more|elaborate|clarify|how\s+does\s+that\s+apply(\s+to\s+me|\s+to\s+my\s+slab)?\??|what\s+is\s+ppd(\s+funding)?\??|and\s+then\??|what\s+else\??|can\s+you\s+compare\??|does\s+this\s+save\s+more\??|which\s+is\s+better\??|what\s+should\s+i\s+choose\??)/i;

// Greetings and Assistant Identity Patterns
export const GREETING_PATTERN = /^\s*(hi|hello|hey|namaste|greetings?|good\s+(morning|afternoon|evening|day)|who\s+are\s+you|what\s+can\s+you\s+do|help)\b[\s!.?]*$/i;

export const GREETING_RESPONSE = `Hello! I am **FineTax AI**, your specialized assistant for Indian Income Tax, statutory financial planning, and GST compliance.

Here is what I can help you with:
- **Tax Regime Optimization**: Compare Old vs. New Regime (Section 115BAC) for your salary and compute exact deductions.
- **Deductions & Exemptions**: Maximize Section 80C, 80D (health insurance), 80CCD(1B) (NPS), and Section 10(13A) (HRA).
- **Capital Gains & Stocks**: Understand the taxation of stocks, mutual funds, and assets under Sections 111A, 112, and 112A.
- **Statutory & Anti-Fraud Awareness**: Clarify Income Tax rules, PMLA anti-money laundering provisions, cash credit scrutiny (Sec. 68–69), and ITR compliance.

How can I assist your tax or financial planning today?`;

// Explicit Non-Finance / Out-of-Domain Categories
const OUT_OF_DOMAIN_PATTERNS = [
  {
    category: "coding_programming",
    re: /\b(write|create|debug|fix|explain)\b[^.\n]{0,30}\b(python|javascript|typescript|c\+\+|java|html|css|sql query|react|node|rust|golang|docker|algorithm|code snippet)\b/i,
    label: "Software engineering and coding queries",
  },
  {
    category: "culinary_recipes",
    re: /\b(recipe|how to cook|ingredients?|bake|baking|boil|fry|dinner idea|lunch idea)\b/i,
    label: "Culinary and recipe requests",
  },
  {
    category: "medical_health",
    re: /\b(symptoms?|diagnos(e|is)|medicine|treatment|dosage|cure|illness|disease|doctor prescription)\b/i,
    label: "Medical diagnosis and health advice",
  },
  {
    category: "creative_writing",
    re: /\b(write a poem|write a song|write a story|write a script|fairy tale|fictional)\b/i,
    label: "Creative writing and fictional stories",
  },
  {
    category: "sports_entertainment",
    re: /\b(cricket score|football match|who won|movie review|box office|actor|actress|celebrity gossip)\b/i,
    label: "Sports and celebrity entertainment",
  },
  {
    category: "general_chitchat",
    re: /^\s*(tell me a joke|what is your favorite color|sing a song|how is the weather|what is the weather)\s*[?.!]?$/i,
    label: "General chit-chat",
  },
];

export interface DomainCheckResult {
  allowed: boolean;
  category?: string;
  reason?: string;
  tier: "tier0_fast_pass" | "continuity_bypass" | "denylist_blocked" | "ambiguous_fallback";
}

export function checkDomainScope(text: string, hasActiveHistory = false): DomainCheckResult {
  const trimmed = text.trim();

  // 0. Handle natural user greetings and identity inquiry instantly
  if (GREETING_PATTERN.test(trimmed)) {
    return {
      allowed: false,
      category: "greeting",
      reason: GREETING_RESPONSE,
      tier: "tier0_fast_pass",
    };
  }

  // 1. Contextual Continuity Bypass: If user_message is an elliptical follow-up tied to an active financial thread
  if (hasActiveHistory && (ELLIPTICAL_FOLLOWUP_PATTERN.test(trimmed) || trimmed.length < 40)) {
    return { allowed: true, tier: "continuity_bypass" };
  }

  // 2. Check if query matches positive finance/tax domain vocabulary
  for (const pattern of FINANCE_TAX_KEYWORDS) {
    if (pattern.test(trimmed)) {
      return { allowed: true, tier: "tier0_fast_pass" };
    }
  }

  // 3. Check if query matches explicit out-of-domain patterns
  for (const ood of OUT_OF_DOMAIN_PATTERNS) {
    if (ood.re.test(trimmed)) {
      return {
        allowed: false,
        category: ood.category,
        reason: `Scope restriction: FineTax is an autonomous advisory backend engineered exclusively for comprehensive financial advisory, taxation (personal & startup/corporate), wealth management, and statutory compliance. We cannot assist with ${ood.label.toLowerCase()}.`,
        tier: "denylist_blocked",
      };
    }
  }

  // 4. If query contains numbers with currency symbols or amounts, allow it for calculator inspection
  if (/(₹|rs\.?|inr|\blakh|\bcrore|\bk\b|\bl\b|\b\d{5,}\b)/i.test(trimmed)) {
    return { allowed: true, tier: "tier0_fast_pass" };
  }

  // 5. Default: Queries lacking any financial context are halted safely
  return {
    allowed: false,
    category: "unrelated_query",
    reason: "Scope restriction: I am FineTax AI, engineered for comprehensive financial advisory (personal/corporate taxation, Section 80-IAC, startup DPIIT incentives, ESOP structuring, and wealth optimization). Please provide a financial, tax, or investment inquiry.",
    tier: "ambiguous_fallback",
  };
}
