-- Day events no longer need a pass, and there is no waitlist. Old day passes opened a gate that is gone.
DELETE FROM passes WHERE tier = 'day' OR status = 'waitlist';

-- The wall now shows everyone who has given their name, newest first.
CREATE INDEX users_named ON users (created_at) WHERE name IS NOT NULL;

-- Phones may now ask for alerts without an account, and each keeps the keys that seal its messages.
CREATE TABLE phones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  endpoint TEXT NOT NULL UNIQUE,
  user_id TEXT REFERENCES users (id) ON DELETE CASCADE,
  p256dh TEXT,
  auth TEXT,
  events TEXT NOT NULL DEFAULT 'all' CHECK (events IN ('all', 'mine', 'none')),
  created_at INTEGER NOT NULL DEFAULT 0
) STRICT;
INSERT INTO phones (id, endpoint, user_id) SELECT id, endpoint, user_id FROM push_subscriptions;
DROP TABLE push_subscriptions;
ALTER TABLE phones RENAME TO push_subscriptions;
CREATE INDEX push_subscriptions_user ON push_subscriptions (user_id);

-- 'start' rows are written by the clock when an event is about to begin.
ALTER TABLE announcements ADD COLUMN kind TEXT NOT NULL DEFAULT 'news' CHECK (kind IN ('news', 'start'));
ALTER TABLE announcements ADD COLUMN url TEXT;

-- One row for each start that has been announced. A moved event has a new time, so it is announced again.
CREATE TABLE start_alerts (
  event_id TEXT NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  starts_at INTEGER NOT NULL,
  PRIMARY KEY (event_id, starts_at)
) STRICT, WITHOUT ROWID;
