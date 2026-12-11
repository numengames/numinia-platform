-- QA sessions of the engine, pushed from the Oracle's machine (signed).
-- One row per session and device; a session that advances rewrites its row.
-- `card` is the sanitized JSON of the session (no disk paths, no audio, no
-- trace); `text` is the same card as plain Markdown for people and AIs.
CREATE TABLE qa_sessions (
  id TEXT NOT NULL,              -- 'YYYY-MM-DD-HHMM'
  device TEXT NOT NULL,
  started_at TEXT NOT NULL,      -- ISO UTC
  closed_at TEXT,                -- ISO UTC, NULL while open
  engine_commit TEXT NOT NULL,
  engine_branch TEXT NOT NULL,
  card TEXT NOT NULL,
  text TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (id, device)
);
CREATE INDEX qa_sessions_started ON qa_sessions (started_at DESC);
-- The engine's checklist, as last pushed: the order of the keys is the order
-- of the list.
CREATE TABLE qa_checklist (
  position INTEGER PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL
);
