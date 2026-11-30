import type { Env } from "../types";
import corpusJson from "../../data/statutes_in_fy2526.json";
import strategiesJson from "../../data/statutes_tax_saving_strategies.json";
import { chunkCorpus, fullText, type StatuteCorpus, type RawSection } from "./chunker";
import { embedTexts, encodeVec } from "./embeddings";
import { SafeCache } from "../utils/cache";

const baseCorpus = corpusJson as unknown as StatuteCorpus;
const strategiesCorpus = strategiesJson as unknown as StatuteCorpus;

// Combine base statutory corpus with advanced tax-saving, institutional wealth, and anti-fraud strategies
const corpus: StatuteCorpus = {
  ...baseCorpus,
  sections: [...baseCorpus.sections, ...((strategiesCorpus.sections as RawSection[]) || [])],
};

export interface SeedResult {
  seeded: boolean;
  reason?: string;
  fiscal_year: string;
  sections: number;
  chunks: number;
  slabs: number;
  embedded: number;
  neurons: number;
}

export async function kbStatus(env: Env, fy: string) {
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS chunks, SUM(CASE WHEN embedding IS NOT NULL THEN 1 ELSE 0 END) AS embedded, COUNT(DISTINCT section_id) AS sections
       FROM statute_chunks WHERE fiscal_year = ?`,
  )
    .bind(fy)
    .first<{ chunks: number; embedded: number | null; sections: number }>();
  return { fiscal_year: fy, chunks: row?.chunks ?? 0, embedded: row?.embedded ?? 0, sections: row?.sections ?? 0 };
}

async function batchRun(env: Env, stmts: D1PreparedStatement[], size = 40) {
  for (let i = 0; i < stmts.length; i += size) await env.DB.batch(stmts.slice(i, i + size));
}

/** Idempotent: does nothing when the FY is already seeded (unless force=true). */
export async function seedKnowledgeBase(env: Env, opts: { force?: boolean } = {}): Promise<SeedResult> {
  const fy = corpus.fiscal_year;
  const jur = corpus.jurisdiction;
  const existing = await kbStatus(env, fy);
  if (existing.chunks > 0 && existing.embedded === existing.chunks && existing.sections >= corpus.sections.length && !opts.force) {
    return { seeded: false, reason: "already seeded", fiscal_year: fy, sections: existing.sections, chunks: existing.chunks, slabs: corpus.slabs.length, embedded: existing.embedded, neurons: 0 };
  }

  const chunks = chunkCorpus(corpus);
  const { vectors, neurons } = await embedTexts(env, chunks.map((c) => c.index_text));

  // wipe previous rows for this FY (FTS first because it is keyed through statute_chunks)
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM statute_chunks_fts WHERE chunk_id IN (SELECT id FROM statute_chunks WHERE fiscal_year = ?1 AND jurisdiction = ?2)`).bind(fy, jur),
    env.DB.prepare(`DELETE FROM statute_chunks WHERE fiscal_year = ?1 AND jurisdiction = ?2`).bind(fy, jur),
    env.DB.prepare(`DELETE FROM statutes WHERE fiscal_year = ?1 AND jurisdiction = ?2`).bind(fy, jur),
    env.DB.prepare(`DELETE FROM tax_slabs WHERE fiscal_year = ?1 AND jurisdiction = ?2`).bind(fy, jur),
  ]);

  const stmts: D1PreparedStatement[] = [];
  for (const sec of corpus.sections) {
    stmts.push(
      env.DB.prepare(
        `INSERT INTO statutes(id, jurisdiction, fiscal_year, act, chapter, section_id, title, effective_date, full_text) VALUES (?,?,?,?,?,?,?,?,?)`,
      ).bind(`${jur}:${fy}:${sec.section_id}`, jur, fy, sec.act, sec.chapter, sec.section_id, sec.title, corpus.effective_date, fullText(sec)),
    );
  }
  chunks.forEach((c, i) => {
    stmts.push(
      env.DB.prepare(
        `INSERT INTO statute_chunks(id, statute_id, jurisdiction, fiscal_year, effective_date, act, chapter, section_id, kind, ordinal, heading_path, text, token_est, embedding)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      ).bind(c.id, c.statute_id, c.jurisdiction, c.fiscal_year, c.effective_date, c.act, c.chapter, c.section_id, c.kind, c.ordinal, c.heading_path, c.text, c.token_est, encodeVec(vectors[i])),
    );
    stmts.push(
      env.DB.prepare(`INSERT INTO statute_chunks_fts(chunk_id, section_id, heading_path, text) VALUES (?,?,?,?)`).bind(c.id, c.section_id, c.heading_path, c.index_text),
    );
  });
  for (const s of corpus.slabs) {
    stmts.push(
      env.DB.prepare(`INSERT INTO tax_slabs(jurisdiction, fiscal_year, regime, lower_bound, upper_bound, rate_pct) VALUES (?,?,?,?,?,?)`).bind(jur, fy, s.regime, s.lower, s.upper, s.rate),
    );
  }
  await batchRun(env, stmts);

  // Tier-3 memory: static slab table in KV (one write, then read-only)
  await new SafeCache(env).putJSON(`slabs:${jur}:${fy}`, corpus.slabs);

  return { seeded: true, fiscal_year: fy, sections: corpus.sections.length, chunks: chunks.length, slabs: corpus.slabs.length, embedded: vectors.length, neurons };
}
