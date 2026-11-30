-- FineTax D1 schema: statutory corpus (hybrid RAG) + long-term memory + evaluation

-- ---------- Statutory corpus ----------
CREATE TABLE IF NOT EXISTS statutes (
  id            TEXT PRIMARY KEY,            -- "IN:2025-26:87A"
  jurisdiction  TEXT NOT NULL,
  fiscal_year   TEXT NOT NULL,
  act           TEXT NOT NULL,
  chapter       TEXT NOT NULL,
  section_id    TEXT NOT NULL,
  title         TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  full_text     TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_statutes_lookup ON statutes(jurisdiction, fiscal_year, section_id);

CREATE TABLE IF NOT EXISTS statute_chunks (
  id            TEXT PRIMARY KEY,            -- "IN:2025-26:87A:s0" / ":p1"
  statute_id    TEXT NOT NULL,
  jurisdiction  TEXT NOT NULL,
  fiscal_year   TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  act           TEXT NOT NULL,
  chapter       TEXT NOT NULL,
  section_id    TEXT NOT NULL,
  kind          TEXT NOT NULL CHECK (kind IN ('section','proviso')),
  ordinal       INTEGER NOT NULL DEFAULT 0,
  heading_path  TEXT NOT NULL,               -- Act > Chapter > Section > Proviso
  text          TEXT NOT NULL,
  token_est     INTEGER NOT NULL DEFAULT 0,
  embedding     TEXT                         -- base64(Float32Array[384]) from bge-small-en-v1.5
);
CREATE INDEX IF NOT EXISTS idx_chunks_lookup ON statute_chunks(jurisdiction, fiscal_year, section_id);

-- BM25 keyword index (standalone FTS5 table, populated by the seeder)
CREATE VIRTUAL TABLE IF NOT EXISTS statute_chunks_fts USING fts5(
  chunk_id UNINDEXED,
  section_id,
  heading_path,
  text,
  tokenize = 'unicode61'
);

CREATE TABLE IF NOT EXISTS tax_slabs (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  jurisdiction  TEXT NOT NULL,
  fiscal_year   TEXT NOT NULL,
  regime        TEXT NOT NULL,               -- 'new' | 'old'
  lower_bound   REAL NOT NULL,
  upper_bound   REAL,                        -- NULL = no upper limit
  rate_pct      REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_slabs ON tax_slabs(jurisdiction, fiscal_year, regime);

-- ---------- Long-term profile & audit memory ----------
CREATE TABLE IF NOT EXISTS user_profiles (
  session_id    TEXT PRIMARY KEY,
  fiscal_year   TEXT NOT NULL,
  profile_json  TEXT NOT NULL,               -- extracted tax parameters only (never raw PII)
  updated_at    INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id            TEXT PRIMARY KEY,
  session_id    TEXT NOT NULL,
  ts            INTEGER NOT NULL,
  intent        TEXT,
  blocked       INTEGER NOT NULL DEFAULT 0,
  block_reason  TEXT,
  pii_count     INTEGER NOT NULL DEFAULT 0,
  pii_types     TEXT,
  graph_path    TEXT,
  faithfulness  REAL,
  revision_count INTEGER NOT NULL DEFAULT 0,
  cache_hit     INTEGER NOT NULL DEFAULT 0,
  latency_ms    INTEGER,
  neurons_est   REAL,
  tokens_est    INTEGER,
  citations     TEXT,
  question_redacted TEXT,
  answer_excerpt TEXT
);
CREATE INDEX IF NOT EXISTS idx_audit_ts ON audit_logs(ts);
CREATE INDEX IF NOT EXISTS idx_audit_session ON audit_logs(session_id);

CREATE TABLE IF NOT EXISTS feedback (
  id            TEXT PRIMARY KEY,
  session_id    TEXT NOT NULL,
  message_id    TEXT NOT NULL,
  rating        INTEGER NOT NULL CHECK (rating IN (-1, 1)),
  comment       TEXT,
  faithfulness  REAL,
  ts            INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_feedback_msg ON feedback(message_id);

CREATE TABLE IF NOT EXISTS eval_runs (
  id            TEXT PRIMARY KEY,
  ts            INTEGER NOT NULL,
  pass_rate     REAL NOT NULL,
  avg_latency_ms REAL NOT NULL,
  total_neurons REAL NOT NULL,
  summary_json  TEXT NOT NULL,
  cases_json    TEXT NOT NULL
);

-- Guard for the free-tier 1,000 KV writes/day cap
CREATE TABLE IF NOT EXISTS kv_write_budget (
  day           TEXT PRIMARY KEY,
  count         INTEGER NOT NULL DEFAULT 0
);
