CREATE TABLE IF NOT EXISTS cargo_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  message_id TEXT,
  chat_id TEXT NOT NULL,
  author_id TEXT,
  author_name TEXT,
  source TEXT NOT NULL CHECK (source IN ('text', 'voice')),
  language TEXT NOT NULL CHECK (language IN ('ru', 'kk')),
  original_text TEXT,
  recognized_text TEXT,
  action TEXT NOT NULL CHECK (action IN ('accepted', 'sent', 'unknown')),
  quantity REAL NOT NULL,
  unit TEXT NOT NULL,
  item TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'deleted')),
  created_at_utc TEXT NOT NULL,
  created_at_local TEXT NOT NULL,
  date_local TEXT NOT NULL,
  time_local TEXT NOT NULL,
  timezone TEXT NOT NULL,
  deleted_at_local TEXT,
  deleted_by TEXT,
  delete_reason TEXT
);

CREATE INDEX IF NOT EXISTS idx_cargo_events_date_status
  ON cargo_events(date_local, status);

CREATE INDEX IF NOT EXISTS idx_cargo_events_message_id
  ON cargo_events(message_id);

CREATE TABLE IF NOT EXISTS voice_transcriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER,
  message_id TEXT,
  chat_id TEXT,
  author_id TEXT,
  audio_path TEXT,
  language TEXT CHECK (language IN ('ru', 'kk')),
  text TEXT,
  confidence REAL,
  raw_json TEXT,
  created_at_utc TEXT NOT NULL,
  created_at_local TEXT NOT NULL,
  FOREIGN KEY (event_id) REFERENCES cargo_events(id)
);
