CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT,
  phone TEXT,
  college TEXT,
  roll TEXT,
  is_bit INTEGER NOT NULL DEFAULT 0,
  role TEXT NOT NULL DEFAULT 'attendee' CHECK (role IN ('attendee', 'crew', 'admin')),
  created_at INTEGER NOT NULL
) STRICT;

-- Only hashes are stored, so a database leak yields no usable sessions or codes.
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
) STRICT;
CREATE INDEX sessions_user ON sessions (user_id);
CREATE INDEX sessions_expiry ON sessions (expires_at);

-- One row for each browser that asked, so a stranger's wrong guesses never spend your code.
CREATE TABLE otps (
  email TEXT NOT NULL,
  browser TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  sends INTEGER NOT NULL DEFAULT 1,
  window_start INTEGER NOT NULL,
  PRIMARY KEY (email, browser)
) STRICT, WITHOUT ROWID;

CREATE TABLE email_days (day TEXT PRIMARY KEY, sent INTEGER NOT NULL) STRICT;

-- Hostel residents, as keyed hashes of their email. No names, rooms or addresses.
CREATE TABLE roster (email_hash TEXT PRIMARY KEY) STRICT;

CREATE TABLE passes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users (id) ON DELETE CASCADE,
  tier TEXT NOT NULL CHECK (tier IN ('day', 'night')),
  status TEXT NOT NULL CHECK (status IN ('active', 'waitlist', 'revoked')),
  epoch INTEGER NOT NULL DEFAULT 1,
  device_key TEXT NOT NULL,
  band TEXT UNIQUE,
  night_requested INTEGER NOT NULL DEFAULT 0,
  moves INTEGER NOT NULL DEFAULT 0,
  moves_day TEXT,
  created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX passes_status ON passes (status);

-- Passes of deleted accounts. Gates must still refuse them, and deleting an account
-- must not be a way to hand your entry to someone else.
CREATE TABLE voided (
  pass_id TEXT PRIMARY KEY,
  email_hash TEXT NOT NULL,
  at INTEGER NOT NULL
) STRICT;
CREATE INDEX voided_email ON voided (email_hash, at);

CREATE TABLE presence (
  pass_id TEXT NOT NULL REFERENCES passes (id) ON DELETE CASCADE,
  zone TEXT NOT NULL,
  inside INTEGER NOT NULL,
  changed_at INTEGER NOT NULL,
  PRIMARY KEY (pass_id, zone)
) STRICT, WITHOUT ROWID;
CREATE INDEX presence_zone ON presence (zone, inside);

-- The id comes from the gate phone, so a retried request is recorded once.
CREATE TABLE scans (
  id TEXT PRIMARY KEY,
  pass_id TEXT,
  zone TEXT NOT NULL,
  direction TEXT NOT NULL,
  method TEXT NOT NULL,
  result TEXT NOT NULL,
  crew_id TEXT NOT NULL,
  offline INTEGER NOT NULL DEFAULT 0,
  at INTEGER NOT NULL
) STRICT;
CREATE INDEX scans_at ON scans (at);
CREATE INDEX scans_pass ON scans (pass_id, at);

CREATE TABLE events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  organizer TEXT NOT NULL,
  about TEXT NOT NULL,
  description TEXT NOT NULL,
  venue TEXT NOT NULL,
  place_id TEXT,
  day INTEGER NOT NULL,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  team_min INTEGER NOT NULL,
  team_max INTEGER NOT NULL,
  points TEXT,
  rules TEXT NOT NULL,
  judging TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled',
  notice TEXT
) STRICT;

CREATE TABLE squads (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  code TEXT NOT NULL UNIQUE,
  leader_id TEXT NOT NULL REFERENCES users (id),
  created_at INTEGER NOT NULL
) STRICT;

-- user_id is the key: one person, one squad.
CREATE TABLE squad_members (
  user_id TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  squad_id TEXT NOT NULL REFERENCES squads (id) ON DELETE CASCADE,
  joined_at INTEGER NOT NULL
) STRICT;
CREATE INDEX squad_members_squad ON squad_members (squad_id);

CREATE TABLE entries (
  event_id TEXT NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  squad_id TEXT NOT NULL REFERENCES squads (id) ON DELETE CASCADE,
  member_ids TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (event_id, squad_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX entries_squad ON entries (squad_id);

CREATE TABLE results (
  event_id TEXT NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  squad_id TEXT NOT NULL REFERENCES squads (id) ON DELETE CASCADE,
  points INTEGER NOT NULL,
  PRIMARY KEY (event_id, position),
  UNIQUE (event_id, squad_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX results_squad ON results (squad_id);

CREATE TABLE announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  urgent INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
) STRICT;

CREATE TABLE push_subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  endpoint TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE
) STRICT;

CREATE TABLE stamps (
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  place_id TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (user_id, place_id)
) STRICT, WITHOUT ROWID;

CREATE TABLE scores (
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  game TEXT NOT NULL,
  day TEXT NOT NULL,
  points INTEGER NOT NULL,
  xp INTEGER NOT NULL,
  PRIMARY KEY (user_id, game, day)
) STRICT, WITHOUT ROWID;
CREATE INDEX scores_board ON scores (game, day, points DESC);

CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;

CREATE TABLE audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT,
  detail TEXT,
  at INTEGER NOT NULL
) STRICT;
