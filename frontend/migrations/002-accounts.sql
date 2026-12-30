-- Additive upgrade for an existing EventSphere 001 database.
CREATE TABLE IF NOT EXISTS es_users (
 id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE,
 name TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','organiser','volunteer','participant')),
 enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)), revision INTEGER NOT NULL DEFAULT 1,
 salt TEXT, verifier TEXT, invite TEXT UNIQUE, valid_until INTEGER, created INTEGER NOT NULL,
 CHECK((verifier IS NOT NULL AND salt IS NOT NULL AND invite IS NULL AND valid_until IS NULL)
    OR (verifier IS NULL AND salt IS NULL AND invite IS NOT NULL AND valid_until IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS es_single_admin ON es_users(role) WHERE role='admin';
CREATE TABLE IF NOT EXISTS es_account_settings (
 id INTEGER PRIMARY KEY CHECK(id=1), owner_code TEXT, shared INTEGER NOT NULL DEFAULT 1 CHECK(shared IN (0,1))
);
INSERT INTO es_account_settings(id,owner_code) VALUES(1,hex(randomblob(24))) ON CONFLICT(id) DO NOTHING;
CREATE TABLE IF NOT EXISTS es_user_sessions (
 digest TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES es_users(id),
 revision INTEGER NOT NULL, expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS es_user_expiry ON es_user_sessions(expires);
CREATE TABLE IF NOT EXISTS es_user_passes (
 registration_id INTEGER PRIMARY KEY REFERENCES es_passes(registration_id),
 user_id INTEGER NOT NULL REFERENCES es_users(id)
);
CREATE INDEX IF NOT EXISTS es_user_pass_index ON es_user_passes(user_id);
