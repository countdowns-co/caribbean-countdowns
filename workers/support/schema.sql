-- support-wall (Cloudflare D1). Apply once: npx wrangler d1 execute support-wall --remote --file workers/support/schema.sql
CREATE TABLE IF NOT EXISTS words (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  word       TEXT NOT NULL,
  lang       TEXT NOT NULL,
  day        TEXT NOT NULL,
  status     TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS words_status_word ON words (status, word);
CREATE INDEX IF NOT EXISTS words_day ON words (day);

CREATE TABLE IF NOT EXISTS devices (
  day  TEXT NOT NULL,
  hash TEXT NOT NULL,
  PRIMARY KEY (day, hash)
);

CREATE TABLE IF NOT EXISTS nonces (
  nonce TEXT PRIMARY KEY,
  day   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT OR IGNORE INTO settings (key, value) VALUES ('mode', 'approve');
INSERT OR IGNORE INTO settings (key, value) VALUES ('banned', '[]');
