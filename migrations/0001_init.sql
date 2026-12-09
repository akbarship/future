CREATE TABLE users (
  tg_id INTEGER PRIMARY KEY,
  first_name TEXT NOT NULL,
  username TEXT,
  photo_url TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE mahallas (
  code TEXT PRIMARY KEY,
  owner_tg_id INTEGER NOT NULL UNIQUE REFERENCES users(tg_id),
  questions TEXT NOT NULL,        -- JSON MahallaQuestion[]
  answers TEXT NOT NULL,          -- JSON number[]
  hidden_custom TEXT NOT NULL DEFAULT '[]', -- JSON number[] of slots hidden after reports
  skin TEXT NOT NULL DEFAULT 'klassik',
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

-- One row per neighbour: a friend who played the owner's questions.
CREATE TABLE attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mahalla_code TEXT NOT NULL REFERENCES mahallas(code),
  friend_tg_id INTEGER NOT NULL REFERENCES users(tg_id),
  guesses TEXT NOT NULL,          -- JSON {slot: option}
  correct INTEGER NOT NULL,
  total INTEGER NOT NULL,
  score10 INTEGER NOT NULL,
  tier TEXT NOT NULL,
  wish TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  UNIQUE (mahalla_code, friend_tg_id)
);
CREATE INDEX attempts_mahalla ON attempts(mahalla_code, score10 DESC);

-- Skins a user has bought. The free skin is never stored.
CREATE TABLE skins_owned (
  tg_id INTEGER NOT NULL,
  skin TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY (tg_id, skin)
);

CREATE TABLE payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tg_id INTEGER NOT NULL,
  target TEXT NOT NULL,           -- 'skin:<id>'
  provider TEXT NOT NULL DEFAULT 'stars', -- 'stars' today; other providers later
  amount INTEGER NOT NULL,        -- in the provider's unit (Stars for 'stars')
  charge_id TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  UNIQUE (provider, charge_id)
);

CREATE TABLE sponsors (
  channel_id TEXT PRIMARY KEY,    -- @username or -100... id
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE reports (
  mahalla_code TEXT NOT NULL,
  question_idx INTEGER NOT NULL,
  reporter_tg_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  UNIQUE (mahalla_code, question_idx, reporter_tg_id)
);
