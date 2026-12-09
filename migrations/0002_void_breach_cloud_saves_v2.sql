-- VOID BREACH optional-account cloud-save v2
-- Planning migration only. Do not apply to production until the Worker and staging tests are ready.
-- Existing tables: accounts(id, firebase_uid, username, username_normalized, password_hash,
-- password_salt, password_iterations, created_at, updated_at) and recovery_codes(...).

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS game_saves (
  account_id TEXT PRIMARY KEY,
  save_json TEXT NOT NULL,
  schema_version INTEGER NOT NULL DEFAULT 1,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
);

-- Short-lived sign-in/recovery throttling buckets. bucket_id is an HMAC, not a raw IP.
CREATE TABLE IF NOT EXISTS auth_rate_limits (
  bucket_id TEXT PRIMARY KEY,
  window_started INTEGER NOT NULL,
  attempts INTEGER NOT NULL CHECK (attempts >= 0),
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_rate_limits_updated_idx ON auth_rate_limits(updated_at);

-- Populate this table with usernames reserved by the previous Firebase/Firestore
-- account system before enabling new registrations. Store normalized usernames only.
CREATE TABLE IF NOT EXISTS legacy_username_reservations (
  username_normalized TEXT PRIMARY KEY,
  reserved_at INTEGER NOT NULL
);


-- No arbitrary application-level balance cap is imposed here.
CREATE TABLE IF NOT EXISTS wallets (
  account_id TEXT PRIMARY KEY,
  balance INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0),
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
);

-- Worker-only writes. Keep these rows as an append-only audit trail.
CREATE TABLE IF NOT EXISTS wallet_transactions (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('run_reward', 'purchase', 'recovery_adjustment')),
  item_id TEXT,
  delta INTEGER NOT NULL CHECK (delta != 0),
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  metadata_json TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE (account_id, idempotency_key),
  FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS wallet_transactions_account_created_idx
  ON wallet_transactions(account_id, created_at DESC);

CREATE TABLE IF NOT EXISTS account_inventory (
  account_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  acquired_via TEXT NOT NULL CHECK (acquired_via IN ('purchase', 'verified_unlock', 'legacy_reviewed')),
  acquired_at INTEGER NOT NULL,
  PRIMARY KEY (account_id, item_id),
  FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS account_upgrades (
  account_id TEXT NOT NULL,
  upgrade_id TEXT NOT NULL,
  level INTEGER NOT NULL CHECK (level >= 0),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (account_id, upgrade_id),
  FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
);

-- The table supports future server-side run validation; a run ticket alone does not validate rewards.
CREATE TABLE IF NOT EXISTS run_sessions (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  game_version TEXT NOT NULL,
  seed TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  claimed_at INTEGER,
  validation_version TEXT,
  FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS run_sessions_account_started_idx
  ON run_sessions(account_id, started_at DESC);
