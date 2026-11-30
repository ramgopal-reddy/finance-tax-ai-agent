import { estimateTokens } from "../utils/llm";

export interface RawSection {
  act: string;
  chapter: string;
  section_id: string;
  title: string;
  text: string;
  provisos?: string[];
  keywords?: string[];
}

export interface RawSlab {
  regime: "new" | "old";
  lower: number;
  upper: number | null;
  rate: number;
}

export interface StatuteCorpus {
  jurisdiction: string;
  fiscal_year: string;
  effective_date: string;
  disclaimer?: string;
  sections: RawSection[];
  slabs: RawSlab[];
}

export interface StatuteChunk {
  id: string;
  statute_id: string;
  jurisdiction: string;
  fiscal_year: string;
  effective_date: string;
  act: string;
  chapter: string;
  section_id: string;
  kind: "section" | "proviso";
  ordinal: number;
  heading_path: string; // Act > Chapter > Sec. X - Title [> Proviso n]
  text: string;
  /** text actually embedded + indexed: heading path + body + keywords */
  index_text: string;
  token_est: number;
}

const MAX_CHARS = 900;

/** Split on sentence boundaries into <= MAX_CHARS windows (keeps legal sentences intact). */
function splitSentences(text: string): string[] {
  const sentences = text.match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)/g)?.map((s) => s.trim()).filter(Boolean) ?? [text];
  const out: string[] = [];
  let cur = "";
  for (const s of sentences) {
    if (cur && (cur + " " + s).length > MAX_CHARS) {
      out.push(cur);
      cur = s;
    } else cur = cur ? `${cur} ${s}` : s;
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * Hierarchical statutory chunking: Act -> Chapter -> Section -> Proviso.
 * Every chunk carries its full heading path so retrieval keeps legal context,
 * and every proviso becomes its own chunk (provisos often carry the exceptions that matter).
 */
export function chunkCorpus(corpus: StatuteCorpus): StatuteChunk[] {
  const chunks: StatuteChunk[] = [];
  for (const sec of corpus.sections) {
    const statute_id = `${corpus.jurisdiction}:${corpus.fiscal_year}:${sec.section_id}`;
    const base = `${sec.act} > ${sec.chapter} > Sec. ${sec.section_id} - ${sec.title}`;
    const kw = sec.keywords?.length ? ` Keywords: ${sec.keywords.join(", ")}.` : "";

    const push = (kind: "section" | "proviso", ordinal: number, heading: string, text: string, withKw: boolean) => {
      const index_text = `${heading}. ${text}${withKw ? kw : ""}`;
      chunks.push({
        id: `${statute_id}:${kind === "section" ? "s" : "p"}${ordinal}`,
        statute_id,
        jurisdiction: corpus.jurisdiction,
        fiscal_year: corpus.fiscal_year,
        effective_date: corpus.effective_date,
        act: sec.act,
        chapter: sec.chapter,
        section_id: sec.section_id,
        kind,
        ordinal,
        heading_path: heading,
        text,
        index_text,
        token_est: estimateTokens(index_text),
      });
    };

    splitSentences(sec.text).forEach((part, i) => push("section", i, base, part, i === 0));
    (sec.provisos ?? []).forEach((p, i) => push("proviso", i + 1, `${base} > Proviso ${i + 1}`, p, true));
  }
  return chunks;
}

export function fullText(sec: RawSection): string {
  return [sec.text, ...(sec.provisos ?? []).map((p, i) => `Proviso ${i + 1}: ${p}`)].join("\n");
}
