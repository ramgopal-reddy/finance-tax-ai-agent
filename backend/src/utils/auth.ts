import type { Env } from "../types";

export interface UserRecord {
  id: string;
  email: string;
  password_hash: string;
  salt: string;
  daily_neuron_quota: number;
  daily_token_quota: number;
  created_at: number;
}

export interface UserDailyUsage {
  userId: string;
  date: string;
  requests: number;
  neurons: number;
  tokens: number;
  remainingNeurons: number;
  remainingTokens: number;
}

export interface AuthTokenPayload {
  sub: string; // userId
  email: string;
  iat: number;
  exp: number;
}

const DEFAULT_SECRET = "finetax-zero-credit-card-free-tier-hmac-jwt-secret-2026";
const PBKDF2_ITERATIONS = 100000;

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function fromHex(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.substring(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function base64UrlEncode(str: string): string {
  return btoa(str).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function base64UrlDecode(str: string): string {
  let base64 = str.replace(/-/g, "+").replace(/_/g, "/");
  while (base64.length % 4) {
    base64 += "=";
  }
  return atob(base64);
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

// Ensure tables exist defensively (works out-of-the-box in local & remote)
export async function ensureAuthSchema(env: Env): Promise<void> {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      daily_neuron_quota REAL NOT NULL DEFAULT 500.0,
      daily_token_quota INTEGER NOT NULL DEFAULT 25000,
      created_at INTEGER NOT NULL
    )`
  ).run();

  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS user_daily_usage (
      user_id TEXT NOT NULL,
      date TEXT NOT NULL,
      requests INTEGER NOT NULL DEFAULT 0,
      neurons REAL NOT NULL DEFAULT 0.0,
      tokens INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, date)
    )`
  ).run();
}

export async function ensureRedesignedSchema(env: Env): Promise<void> {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS user_profiles_v2 (
      user_id TEXT PRIMARY KEY,
      session_id TEXT,
      jurisdiction TEXT NOT NULL DEFAULT 'IN',
      entity_type TEXT NOT NULL DEFAULT 'Salaried/Package Employee',
      compensation_tier TEXT NOT NULL DEFAULT '10L-20L',
      response_style TEXT NOT NULL DEFAULT '{"tone":"professional","verbosity":"comprehensive","formatting":"bulleted_breakdowns"}',
      profile_json TEXT NOT NULL DEFAULT '{}',
      updated_at INTEGER NOT NULL
    )`
  ).run();

  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS long_term_memories (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      fact_type TEXT NOT NULL,
      fact_content TEXT NOT NULL,
      embedding TEXT,
      created_at INTEGER NOT NULL
    )`
  ).run();

  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS chat_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      session_id TEXT NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      entity_tier TEXT,
      sources_json TEXT,
      metadata_json TEXT,
      created_at INTEGER NOT NULL
    )`
  ).run();
}

export const MASTER_TEST_USER_ID = "u-test-master";
export const DEFAULT_TEST_EMAIL = "test@finetax.ai";

/**
 * Ensure the single master test user exists in D1 SQLite.
 * All token and neuron consumption is cut/deducted from this test user.
 */
export async function ensureMasterTestUser(env: Env): Promise<UserRecord> {
  await ensureAuthSchema(env);
  const email = (env.TEST_USER_EMAIL || DEFAULT_TEST_EMAIL).trim().toLowerCase();
  const password = env.TEST_USER_PASSWORD || "dev-local-test-pass";

  let user = await env.DB.prepare(
    `SELECT id, email, password_hash, salt, daily_neuron_quota, daily_token_quota, created_at FROM users WHERE id = ? OR email = ?`
  )
    .bind(MASTER_TEST_USER_ID, email)
    .first<UserRecord>();

  if (!user) {
    const { hash, salt } = await hashPassword(password);
    const now = Date.now();
    await env.DB.prepare(
      `INSERT INTO users (id, email, password_hash, salt, daily_neuron_quota, daily_token_quota, created_at)
       VALUES (?, ?, ?, ?, 8000.0, 200000, ?)
       ON CONFLICT(id) DO UPDATE SET email = excluded.email, password_hash = excluded.password_hash, salt = excluded.salt`
    )
      .bind(MASTER_TEST_USER_ID, email, hash, salt, now)
      .run();

    user = {
      id: MASTER_TEST_USER_ID,
      email,
      password_hash: hash,
      salt,
      daily_neuron_quota: 8000.0,
      daily_token_quota: 200000,
      created_at: now,
    };
  }

  return user;
}

/** Hash password using native Web Crypto PBKDF2-SHA256 */
export async function hashPassword(
  password: string,
  saltHex?: string
): Promise<{ hash: string; salt: string }> {
  const enc = new TextEncoder();
  const salt = saltHex ? fromHex(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    keyMaterial,
    256
  );

  return {
    hash: toHex(new Uint8Array(derivedBits)),
    salt: toHex(salt),
  };
}

/** Verify password against stored hash and salt */
export async function verifyPassword(
  password: string,
  expectedHash: string,
  saltHex: string
): Promise<boolean> {
  const { hash } = await hashPassword(password, saltHex);
  return hash === expectedHash;
}

/** Create HMAC-SHA256 signed JWT token */
export async function createJwt(
  payload: Omit<AuthTokenPayload, "iat" | "exp">,
  secret = DEFAULT_SECRET,
  expiresInSec = 7 * 86400 // 7 days
): Promise<string> {
  const enc = new TextEncoder();
  const header = { alg: "HS256", typ: "JWT" };
  const now = Math.floor(Date.now() / 1000);
  const fullPayload: AuthTokenPayload = {
    ...payload,
    iat: now,
    exp: now + expiresInSec,
  };

  const headerB64 = base64UrlEncode(JSON.stringify(header));
  const payloadB64 = base64UrlEncode(JSON.stringify(fullPayload));
  const data = `${headerB64}.${payloadB64}`;

  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  const sigB64 = base64UrlEncode(String.fromCharCode(...new Uint8Array(sig)));

  return `${data}.${sigB64}`;
}

/** Verify HMAC-SHA256 signed JWT token */
export async function verifyJwt(
  token: string,
  secret = DEFAULT_SECRET
): Promise<AuthTokenPayload | null> {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;

    const [headerB64, payloadB64, sigB64] = parts;
    const data = `${headerB64}.${payloadB64}`;
    const enc = new TextEncoder();

    const key = await crypto.subtle.importKey(
      "raw",
      enc.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );

    const sigRaw = base64UrlDecode(sigB64);
    const sigBytes = new Uint8Array(sigRaw.length);
    for (let i = 0; i < sigRaw.length; i++) {
      sigBytes[i] = sigRaw.charCodeAt(i);
    }

    const isValid = await crypto.subtle.verify("HMAC", key, sigBytes, enc.encode(data));
    if (!isValid) return null;

    const payload = JSON.parse(base64UrlDecode(payloadB64)) as AuthTokenPayload;
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp && payload.exp < now) return null;

    return payload;
  } catch {
    return null;
  }
}

/** Get today's usage for a user */
export async function getUserDailyUsage(
  env: Env,
  userId: string,
  dailyNeuronQuota = 500,
  dailyTokenQuota = 25000
): Promise<UserDailyUsage> {
  const date = todayIso();
  const row = await env.DB.prepare(
    `SELECT requests, neurons, tokens FROM user_daily_usage WHERE user_id = ? AND date = ?`
  )
    .bind(userId, date)
    .first<{ requests: number; neurons: number; tokens: number }>();

  const requests = row?.requests ?? 0;
  const neurons = Math.round((row?.neurons ?? 0) * 100) / 100;
  const tokens = row?.tokens ?? 0;

  return {
    userId,
    date,
    requests,
    neurons,
    tokens,
    remainingNeurons: Math.max(0, Math.round((dailyNeuronQuota - neurons) * 100) / 100),
    remainingTokens: Math.max(0, dailyTokenQuota - tokens),
  };
}

/** Atomically increment user daily usage in D1 */
export async function recordUserDailyUsage(
  env: Env,
  userId: string,
  neurons: number,
  tokens: number
): Promise<void> {
  const date = todayIso();
  await env.DB.prepare(
    `INSERT INTO user_daily_usage (user_id, date, requests, neurons, tokens)
     VALUES (?, ?, 1, ?, ?)
     ON CONFLICT(user_id, date) DO UPDATE SET
       requests = requests + 1,
       neurons = neurons + excluded.neurons,
       tokens = tokens + excluded.tokens`
  )
    .bind(userId, date, neurons, tokens)
    .run();
}
