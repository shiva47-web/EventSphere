-- Requires the existing EventSphere registrations table. No demo registrations.
CREATE TABLE IF NOT EXISTS es_events (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL, category TEXT NOT NULL, location TEXT NOT NULL,
  starts INTEGER NOT NULL, deadline INTEGER NOT NULL CHECK (deadline <= starts),
  capacity INTEGER NOT NULL CHECK(capacity BETWEEN 1 AND 100000),
  description TEXT NOT NULL, published INTEGER NOT NULL CHECK(published IN (0,1)),
  date_only INTEGER NOT NULL DEFAULT 0
);
-- The original records specify the date only. Close at midnight following that day in IST.
INSERT INTO es_events(id,title,category,location,starts,deadline,capacity,description,published,date_only)
VALUES
(1,'Tech Innovation Summit','Technology','Chennai',unixepoch('2027-01-16 00:00:00+05:30')*1000,unixepoch('2027-01-16 00:00:00+05:30')*1000,120,'Join us for an exciting experience. Meet new people, learn something valuable, and enjoy this event.',1,1),
(2,'Creative Design Workshop','Workshop','Bangalore',unixepoch('2027-01-21 00:00:00+05:30')*1000,unixepoch('2027-01-21 00:00:00+05:30')*1000,45,'Meet other designers and explore new approaches to creative design.',1,1),
(3,'Startup Connect 2027','Business','Coimbatore',unixepoch('2027-01-26 00:00:00+05:30')*1000,unixepoch('2027-01-26 00:00:00+05:30')*1000,80,'Meet founders and fellow participants from the startup community.',1,1)
ON CONFLICT(id) DO NOTHING;
CREATE TABLE IF NOT EXISTS es_passes (
  registration_id INTEGER PRIMARY KEY REFERENCES registrations(id),
  code TEXT NOT NULL UNIQUE CHECK(length(code)=16)
);
INSERT INTO es_passes(registration_id,code)
 SELECT r.id,hex(randomblob(8)) FROM registrations r
 WHERE NOT EXISTS(SELECT 1 FROM es_passes p WHERE p.registration_id=r.id);
CREATE TABLE IF NOT EXISTS es_attendance (
  registration_id INTEGER PRIMARY KEY REFERENCES es_passes(registration_id),
  stamp INTEGER NOT NULL, staff TEXT NOT NULL CHECK(staff IN ('organiser','volunteer'))
);
CREATE TABLE IF NOT EXISTS es_auth (
  id INTEGER PRIMARY KEY CHECK(id=1), setup_code TEXT,
  organiser TEXT, volunteer TEXT, version INTEGER NOT NULL DEFAULT 0
);
INSERT INTO es_auth(id,setup_code) VALUES(1,hex(randomblob(24))) ON CONFLICT(id) DO NOTHING;
CREATE TABLE IF NOT EXISTS es_sessions (
  digest TEXT PRIMARY KEY, role TEXT NOT NULL CHECK(role IN ('organiser','volunteer')),
  expires INTEGER NOT NULL, version INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS es_throttle (
  bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, expire INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS es_throttle_time ON es_throttle(expire);
