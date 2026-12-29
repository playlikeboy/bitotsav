-- How someone appears on game boards and the big screen. Everyone starts with a first name and
-- one initial. Showing more is their own choice, and boards read it each time they are drawn.
ALTER TABLE users ADD COLUMN shown TEXT NOT NULL DEFAULT 'short' CHECK (shown IN ('short', 'name', 'all'));
