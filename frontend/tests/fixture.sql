-- Empty local or isolated test database ONLY. Never run this on production.
CREATE TABLE IF NOT EXISTS registrations (
  id INTEGER PRIMARY KEY, event_id INTEGER NOT NULL, name TEXT NOT NULL,
  email TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (event_id, email)
);
