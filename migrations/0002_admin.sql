-- Admin panel: bans, hidden wishes, refunds, audit log.
ALTER TABLE users ADD COLUMN banned INTEGER NOT NULL DEFAULT 0;
ALTER TABLE attempts ADD COLUMN wish_hidden INTEGER NOT NULL DEFAULT 0;
ALTER TABLE payments ADD COLUMN refunded_at INTEGER;

CREATE TABLE admin_actions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_tg_id INTEGER NOT NULL,
  action TEXT NOT NULL,          -- e.g. 'ban', 'hide_question', 'refund'
  target TEXT NOT NULL,          -- e.g. 'user:123', 'mahalla:abc:3', 'payment:<id>'
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE INDEX mahallas_created ON mahallas(created_at DESC);
CREATE INDEX attempts_created ON attempts(created_at DESC);
CREATE INDEX payments_created ON payments(created_at DESC);
CREATE INDEX payments_user ON payments(tg_id);
