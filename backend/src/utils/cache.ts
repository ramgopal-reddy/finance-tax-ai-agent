import type { Env } from "../types";

/** Free tier: 1,000 KV writes/day. We hard-stop at 400 and only cache FAQ-style answers + static slabs. */
const MAX_KV_WRITES_PER_DAY = 400;
const MIN_TTL_SECONDS = 60;

export class SafeCache {
  constructor(private env: Env) {}

  async getJSON<T>(key: string): Promise<T | null> {
    try {
      return (await this.env.CACHE.get(key, "json")) as T | null;
    } catch {
      return null;
    }
  }

  /** Returns true if the value was written, false if skipped (budget exhausted or error). */
  async putJSON(key: string, value: unknown, ttlSeconds?: number): Promise<boolean> {
    try {
      const row = await this.env.DB.prepare(
        `INSERT INTO kv_write_budget(day, count) VALUES (date('now'), 1)
         ON CONFLICT(day) DO UPDATE SET count = count + 1
         RETURNING count`,
      ).first<{ count: number }>();
      if (row && row.count > MAX_KV_WRITES_PER_DAY) return false;
      const opts = ttlSeconds ? { expirationTtl: Math.max(MIN_TTL_SECONDS, ttlSeconds) } : undefined;
      await this.env.CACHE.put(key, JSON.stringify(value), opts);
      return true;
    } catch {
      return false;
    }
  }

  async todaysWrites(): Promise<number> {
    try {
      const r = await this.env.DB.prepare(`SELECT count FROM kv_write_budget WHERE day = date('now')`).first<{
        count: number;
      }>();
      return r?.count ?? 0;
    } catch {
      return 0;
    }
  }
}

const STOP = new Set(
  "a an the is are was were of for to in on under what which how does do can i my me and or with as at by it this that be".split(" "),
);

/** Normalised, order-insensitive FAQ key so paraphrases of the same question collide. */
export async function faqKey(question: string, fy: string, jurisdiction: string): Promise<string> {
  const tokens = question
    .toLowerCase()
    .replace(/[^a-z0-9()\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t && !STOP.has(t));
  const canonical = [...new Set(tokens)].sort().join(" ");
  const data = new TextEncoder().encode(`v2|${jurisdiction}|${fy}|${canonical}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `faq:v2:${jurisdiction}:${fy}:${hex.slice(0, 24)}`;
}
