-- Redesigned Finetax Multi-Agent Backend Schema: Profiles, Long-Term Memories, and Chat Logs

-- 1. Enhanced user_profiles (with user_id, entity_type, compensation_tier, response_style)
CREATE TABLE IF NOT EXISTS user_profiles_v2 (
  user_id             TEXT PRIMARY KEY,
  session_id          TEXT,
  jurisdiction        TEXT NOT NULL DEFAULT 'IN',
  entity_type         TEXT NOT NULL DEFAULT 'Salaried/Package Employee',
  compensation_tier   TEXT NOT NULL DEFAULT '10L-20L',
  response_style      TEXT NOT NULL DEFAULT '{"tone":"professional","verbosity":"comprehensive","formatting":"bulleted_breakdowns"}',
  profile_json        TEXT NOT NULL DEFAULT '{}',
  updated_at          INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_user_profiles_v2_session ON user_profiles_v2(session_id);

-- 2. Long-term memory store for persistent entity classifications, milestones, and facts
CREATE TABLE IF NOT EXISTS long_term_memories (
  id                  TEXT PRIMARY KEY,
  user_id             TEXT NOT NULL,
  fact_type           TEXT NOT NULL, -- 'ENTITY_CLASSIFICATION', 'FINANCIAL_GOAL', 'HISTORICAL_MILESTONE'
  fact_content        TEXT NOT NULL,
  embedding           TEXT,          -- JSON or base64 float array for semantic recall fallback
  created_at          INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ltm_user ON long_term_memories(user_id);
CREATE INDEX IF NOT EXISTS idx_ltm_type ON long_term_memories(fact_type);

-- 3. Persistent chat commit logs for auditability and session state recovery
CREATE TABLE IF NOT EXISTS chat_logs (
  id                  TEXT PRIMARY KEY,
  user_id             TEXT NOT NULL,
  session_id          TEXT NOT NULL,
  role                TEXT NOT NULL, -- 'user' | 'assistant' | 'system'
  content             TEXT NOT NULL,
  entity_tier         TEXT,
  sources_json        TEXT,
  metadata_json       TEXT,
  created_at          INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_chat_logs_user_session ON chat_logs(user_id, session_id);
CREATE INDEX IF NOT EXISTS idx_chat_logs_created_at ON chat_logs(created_at);

-- 4. Active Task State Commit Log (backup for KV ACTIVE_TASK_STATE)
CREATE TABLE IF NOT EXISTS active_task_logs (
  task_key            TEXT PRIMARY KEY, -- "user_id:session_id"
  user_id             TEXT NOT NULL,
  session_id          TEXT NOT NULL,
  stage               TEXT NOT NULL,
  status              TEXT NOT NULL,    -- 'IN_PROGRESS' | 'COMPLETED' | 'FAILED'
  state_json          TEXT NOT NULL,
  updated_at          INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_task_logs_lookup ON active_task_logs(user_id, session_id);
