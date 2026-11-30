-- FineTax D1 schema: Zero-credit-card native authentication & per-user daily usage limits

CREATE TABLE IF NOT EXISTS users (
  id                  TEXT PRIMARY KEY,              -- UUID
  email               TEXT UNIQUE NOT NULL,
  password_hash       TEXT NOT NULL,                 -- PBKDF2-SHA256 hex
  salt                TEXT NOT NULL,                 -- 16-byte random salt hex
  daily_neuron_quota  REAL NOT NULL DEFAULT 500.0,   -- Default 500 Neurons/day
  daily_token_quota   INTEGER NOT NULL DEFAULT 25000,-- Default 25,000 tokens/day
  created_at          INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

CREATE TABLE IF NOT EXISTS user_daily_usage (
  user_id             TEXT NOT NULL,
  date                TEXT NOT NULL,                 -- 'YYYY-MM-DD'
  requests            INTEGER NOT NULL DEFAULT 0,
  neurons             REAL NOT NULL DEFAULT 0.0,
  tokens              INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, date)
);
CREATE INDEX IF NOT EXISTS idx_user_usage_lookup ON user_daily_usage(user_id, date);
