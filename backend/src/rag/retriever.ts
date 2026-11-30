import type { Env, RetrievedChunk } from "../types";
import { cosine, decodeVec, embedTexts } from "./embeddings";

const RRF_K = 60;
const STOPWORDS = new Set(
  "a an the is are was were of for to in on under what which how does do can i my me and or with as at by it this that be there their from about tell explain please".split(" "),
);

const sectionIdCache = new Map<string, { at: number; ids: string[] }>();

async function knownSectionIds(env: Env, fy: string, jur: string): Promise<string[]> {
  const key = `${jur}|${fy}`;
  const hit = sectionIdCache.get(key);
  if (hit && Date.now() - hit.at < 60_000) return hit.ids;
  const { results } = await env.DB.prepare(
    `SELECT DISTINCT section_id FROM statute_chunks WHERE jurisdiction = ? AND fiscal_year = ?`,
  )
    .bind(jur, fy)
    .all<{ section_id: string }>();
  const ids = (results ?? []).map((r) => r.section_id);
  sectionIdCache.set(key, { at: Date.now(), ids });
  return ids;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Step 1: which section numbers does the user literally mention? e.g. "80C", "87A", "80CCD(1B)". */
export function mentionedSections(query: string, ids: string[]): string[] {
  const q = query.toUpperCase();
  const found: string[] = [];
  // longest ids first so "80CCD(1B)" is matched before "80C"
  for (const id of [...ids].sort((a, b) => b.length - a.length)) {
    const bare = id.replace(/^[A-Z0-9]+-(?=\d)/, ""); // "CGST-22" -> "22" only matches with the act prefix below
    const candidates = new Set([id.toUpperCase()]);
    if (/^(CGST|IGST|FA\d+)-/.test(id) === false) candidates.add(bare.toUpperCase());
    for (const c of candidates) {
      const re = new RegExp(`(?<![0-9A-Z])${escapeRe(c)}(?![0-9A-Z])`);
      if (re.test(q) && !(c.length <= 3 && /^\d+$/.test(c) && !/\b(SEC(TION)?\.?|S\.)\s*\d/.test(q))) {
        found.push(id);
        break;
      }
    }
  }
  // drop ids that are strict prefixes already covered by a longer matched id (e.g. 80C inside 80CCD(1B) cannot happen due to lookahead)
  return [...new Set(found)];
}

/** Step 2: sanitised FTS5 OR-query. */
export function ftsQuery(query: string): string | null {
  const toks = [...new Set(query.toLowerCase().match(/[a-z0-9]+/g) ?? [])].filter(
    (t) => t.length >= 2 && !STOPWORDS.has(t),
  );
  if (!toks.length) return null;
  return toks.slice(0, 14).map((t) => `"${t}"`).join(" OR ");
}

type Row = Omit<RetrievedChunk, "rrf_score" | "ranks" | "dense_sim"> & { embedding?: string | null };

export type CragConfidence = "CORRECT" | "AMBIGUOUS" | "INSUFFICIENT";

export interface RetrieveOptions {
  fy: string;
  jurisdiction?: string;
  k?: number;
}

export interface RetrieveResult {
  chunks: RetrievedChunk[];
  cragConfidence: CragConfidence;
  debug: {
    exactSections: string[];
    exactHits: number;
    bm25Hits: number;
    denseHits: number;
    denseError?: string;
    embedNeurons: number;
    embedTokens: number;
    corpusChunks: number;
    topRrfScore?: number;
    cragConfidence?: CragConfidence;
  };
}

/** Hybrid retrieval in D1 without Vectorize: exact section lookup + FTS5 BM25 + dense cosine, fused by RRF. */
export async function retrieve(env: Env, query: string, opts: RetrieveOptions): Promise<RetrieveResult> {
  const jur = opts.jurisdiction ?? "IN";
  const k = opts.k ?? 5;
  const fy = opts.fy;
  const debug: RetrieveResult["debug"] = {
    exactSections: [],
    exactHits: 0,
    bm25Hits: 0,
    denseHits: 0,
    embedNeurons: 0,
    embedTokens: 0,
    corpusChunks: 0,
  };

  const ids = await knownSectionIds(env, fy, jur);
  debug.corpusChunks = ids.length;
  if (!ids.length) return { chunks: [], cragConfidence: "INSUFFICIENT", debug };

  // ---- 1. exact section lookup ----
  const exactRank: string[] = [];
  const mentioned = mentionedSections(query, ids);
  debug.exactSections = mentioned;
  for (const sid of mentioned) {
    const { results } = await env.DB.prepare(
      `SELECT id FROM statute_chunks WHERE jurisdiction = ? AND fiscal_year = ? AND section_id = ? ORDER BY kind, ordinal`,
    )
      .bind(jur, fy, sid)
      .all<{ id: string }>();
    for (const r of results ?? []) exactRank.push(r.id);
  }
  debug.exactHits = exactRank.length;

  // ---- 2. FTS5 BM25 ----
  const bm25Rank: string[] = [];
  const fq = ftsQuery(query);
  if (fq) {
    try {
      const { results } = await env.DB.prepare(
        `SELECT f.chunk_id AS id
           FROM statute_chunks_fts f
           JOIN statute_chunks c ON c.id = f.chunk_id
          WHERE statute_chunks_fts MATCH ?1 AND c.jurisdiction = ?2 AND c.fiscal_year = ?3
          ORDER BY bm25(statute_chunks_fts) LIMIT 12`,
      )
        .bind(fq, jur, fy)
        .all<{ id: string }>();
      for (const r of results ?? []) bm25Rank.push(r.id);
    } catch (e) {
      /* malformed FTS query: degrade gracefully */
    }
  }
  debug.bm25Hits = bm25Rank.length;

  // ---- 3. dense cosine in TypeScript ----
  const denseRank: string[] = [];
  const denseSim = new Map<string, number>();
  try {
    const { vectors, neurons, tokens } = await embedTexts(env, [query]);
    debug.embedNeurons = neurons;
    debug.embedTokens = tokens;
    const q = vectors[0];
    const { results } = await env.DB.prepare(
      `SELECT id, embedding FROM statute_chunks WHERE jurisdiction = ? AND fiscal_year = ? AND embedding IS NOT NULL`,
    )
      .bind(jur, fy)
      .all<{ id: string; embedding: string }>();
    const scored = (results ?? [])
      .map((r) => ({ id: r.id, sim: cosine(q, decodeVec(r.embedding)) }))
      .sort((a, b) => b.sim - a.sim)
      .slice(0, 12);
    for (const s of scored) {
      denseRank.push(s.id);
      denseSim.set(s.id, s.sim);
    }
  } catch (e) {
    debug.denseError = e instanceof Error ? e.message : String(e);
  }
  debug.denseHits = denseRank.length;

  // ---- Reciprocal Rank Fusion ----
  const scores = new Map<string, { score: number; ranks: RetrievedChunk["ranks"] }>();
  const fuse = (list: string[], label: "exact" | "bm25" | "dense", weight = 1) => {
    list.forEach((id, i) => {
      const e = scores.get(id) ?? { score: 0, ranks: {} };
      e.score += weight / (RRF_K + i + 1);
      e.ranks[label] = i + 1;
      scores.set(id, e);
    });
  };
  fuse(exactRank, "exact", 1.5); // an explicit "Section 87A" mention deserves a boost
  fuse(bm25Rank, "bm25");
  fuse(denseRank, "dense");
  if (!scores.size) return { chunks: [], cragConfidence: "INSUFFICIENT", debug };

  const ordered = [...scores.entries()].sort((a, b) => b[1].score - a[1].score).map(([id]) => id);
  const { results: rows } = await env.DB.prepare(
    `SELECT id AS chunk_id, section_id, heading_path, kind, text, fiscal_year, jurisdiction, effective_date
       FROM statute_chunks WHERE id IN (${ordered.slice(0, 20).map(() => "?").join(",")})`,
  )
    .bind(...ordered.slice(0, 20))
    .all<Row>();
  const byId = new Map((rows ?? []).map((r) => [r.chunk_id, r]));

  const perSection = new Map<string, number>();
  const final: RetrievedChunk[] = [];
  for (const id of ordered) {
    const row = byId.get(id);
    if (!row) continue;
    const n = perSection.get(row.section_id) ?? 0;
    if (n >= 2) continue; // diversity: at most 2 chunks per section
    perSection.set(row.section_id, n + 1);
    const s = scores.get(id)!;
    final.push({ ...row, rrf_score: Math.round(s.score * 10000) / 10000, ranks: s.ranks, dense_sim: denseSim.has(id) ? Math.round(denseSim.get(id)! * 1000) / 1000 : undefined });
    if (final.length >= k) break;
  }

  // ---- CRAG Evaluator: Confidence Scoring & Noise De-strip ----
  const topScore = final[0]?.rrf_score ?? 0;
  let cragConfidence: CragConfidence = "INSUFFICIENT";
  if (topScore >= 0.020 && final.length > 0) {
    cragConfidence = "CORRECT";
  } else if (topScore >= 0.012 && final.length > 0) {
    cragConfidence = "AMBIGUOUS";
  }

  debug.topRrfScore = topScore;
  debug.cragConfidence = cragConfidence;

  // Filter out spurious low-relevance noise chunks if we have confident chunks
  const filteredChunks = cragConfidence === "CORRECT"
    ? final.filter((c) => (c.rrf_score ?? 0) >= Math.min(0.012, topScore * 0.35))
    : final;

  return { chunks: filteredChunks, cragConfidence, debug };
}
