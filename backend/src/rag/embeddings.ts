import type { Env } from "../types";
import { MODEL_EMBED, aiRun, estimateNeurons, estimateTokens } from "../utils/llm";

export const EMBED_DIMS = 384;

/** Embed with bge-small-en-v1.5 (CLS pooling, as recommended for this model). */
export async function embedTexts(
  env: Env,
  texts: string[],
  batchSize = 16,
): Promise<{ vectors: number[][]; neurons: number; tokens: number }> {
  const vectors: number[][] = [];
  let tokens = 0;
  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize);
    const out = await aiRun(env, MODEL_EMBED, { text: batch, pooling: "cls" });
    const data: number[][] | undefined = out?.data;
    if (!data || data.length !== batch.length) throw new Error("Embedding model returned an unexpected shape");
    vectors.push(...data);
    tokens += batch.reduce((n, t) => n + estimateTokens(t), 0);
  }
  return { vectors, tokens, neurons: estimateNeurons(MODEL_EMBED, tokens) };
}

export function cosine(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}

/** Store vectors compactly in D1 as base64(Float32Array) (~2 KB each instead of ~8 KB JSON). */
export function encodeVec(v: number[]): string {
  const bytes = new Uint8Array(new Float32Array(v).buffer);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function decodeVec(b64: string): Float32Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Float32Array(bytes.buffer);
}
