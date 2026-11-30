import type { Env } from "../types";

export const MODEL_LLM = "@cf/meta/llama-3.1-8b-instruct-fp8-fast";
export const MODEL_SMALL_FAST = "@cf/meta/llama-3.1-8b-instruct-fp8-fast";
export const MODEL_LARGE_REASONING = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
export const MODEL_QWEN_REASONING = "@cf/qwen/qwq-32b";
export const MODEL_EMBED = "@cf/baai/bge-small-en-v1.5";
export const MODEL_GUARD = "@cf/meta/llama-guard-3-8b";

// Published Workers AI rates (Neurons per million tokens).
const NEURONS_PER_M: Record<string, { in: number; out: number }> = {
  [MODEL_LLM]: { in: 4119, out: 34868 },
  [MODEL_LARGE_REASONING]: { in: 12000, out: 80000 },
  [MODEL_QWEN_REASONING]: { in: 8000, out: 60000 },
  [MODEL_EMBED]: { in: 1841, out: 0 },
  [MODEL_GUARD]: { in: 5799, out: 88133 },
};

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatResult {
  text: string;
  inTokens: number;
  outTokens: number;
  neurons: number;
}

/** Token-budget awareness: ~4 characters per token for English text. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export function estimateNeurons(model: string, inTokens: number, outTokens = 0): number {
  const r = NEURONS_PER_M[model] ?? { in: 5000, out: 40000 };
  return (inTokens * r.in + outTokens * r.out) / 1_000_000;
}

type AiLike = { run: (model: string, input: unknown, options?: unknown) => Promise<any> };

/** Single entry point for Workers AI. Adds optional AI Gateway pass-through. */
export async function aiRun(env: Env, model: string, input: unknown): Promise<any> {
  const ai = env.AI as unknown as AiLike;
  const gw = env.AI_GATEWAY_ID?.trim();
  const options = gw ? { gateway: { id: gw } } : undefined;
  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await ai.run(model, input, options);
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

export async function chat(
  env: Env,
  messages: ChatMessage[],
  opts: { maxTokens?: number; temperature?: number } = {},
): Promise<ChatResult> {
  const out = await aiRun(env, MODEL_LLM, {
    messages,
    max_tokens: opts.maxTokens ?? 450,
    temperature: opts.temperature ?? 0.1,
  });
  const raw = out?.response;
  const text = typeof raw === "string" ? raw : raw != null ? JSON.stringify(raw) : "";
  const inTokens = out?.usage?.prompt_tokens ?? estimateTokens(messages.map((m) => m.content).join("\n"));
  const outTokens = out?.usage?.completion_tokens ?? estimateTokens(text);
  return { text: text.trim(), inTokens, outTokens, neurons: estimateNeurons(MODEL_LLM, inTokens, outTokens) };
}

/** Tolerant JSON extraction: strips code fences and grabs the first balanced {...}. */
export function parseJsonLoose<T = Record<string, unknown>>(text: string): T | null {
  if (!text) return null;
  const cleaned = text.replace(/```(?:json)?/gi, "").trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    /* fall through */
  }
  const start = cleaned.indexOf("{");
  if (start < 0) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < cleaned.length; i++) {
    const c = cleaned[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(cleaned.slice(start, i + 1)) as T;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

/** Chat with a specified model and automatic fallback to MODEL_LLM if unavailable. */
export async function chatWithModel(
  env: Env,
  model: string,
  messages: ChatMessage[],
  opts: { maxTokens?: number; temperature?: number } = {},
): Promise<ChatResult> {
  try {
    const out = await aiRun(env, model, {
      messages,
      max_tokens: opts.maxTokens ?? 500,
      temperature: opts.temperature ?? 0.1,
    });
    const raw = out?.response;
    const text = typeof raw === "string" ? raw : raw != null ? JSON.stringify(raw) : "";
    const inTokens = out?.usage?.prompt_tokens ?? estimateTokens(messages.map((m) => m.content).join("\n"));
    const outTokens = out?.usage?.completion_tokens ?? estimateTokens(text);
    return { text: text.trim(), inTokens, outTokens, neurons: estimateNeurons(model, inTokens, outTokens) };
  } catch (err) {
    // Graceful fallback to default fast model
    if (model !== MODEL_LLM) {
      console.warn(`Model ${model} failed, falling back to ${MODEL_LLM}:`, err);
      return await chat(env, messages, opts);
    }
    throw err;
  }
}

/** Generate dense embedding vector using BGE small */
export async function generateEmbeddingVector(env: Env, text: string): Promise<number[]> {
  try {
    const res = await aiRun(env, MODEL_EMBED, { text: [text.slice(0, 512)] });
    const vec = res?.data?.[0];
    if (Array.isArray(vec)) return vec;
  } catch (err) {
    console.warn("Embedding generation failed:", err);
  }
  return [];
}

