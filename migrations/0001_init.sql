CREATE TABLE users (
  tg_id INTEGER PRIMARY KEY,
  first_name TEXT NOT NULL,
  username TEXT,
  photo_url TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE rockets (
  code TEXT PRIMARY KEY,
  owner_tg_id INTEGER NOT NULL UNIQUE REFERENCES users(tg_id),
  questions TEXT NOT NULL,        -- JSON RocketQuestion[]
  answers TEXT NOT NULL,          -- JSON number[]
  hidden_custom TEXT NOT NULL DEFAULT '[]', -- JSON number[] of slots hidden after reports
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  rocket_code TEXT NOT NULL REFERENCES rockets(code),
  friend_tg_id INTEGER NOT NULL REFERENCES users(tg_id),
  guesses TEXT NOT NULL,          -- JSON {slot: option}
  correct INTEGER NOT NULL,
  total INTEGER NOT NULL,
  score10 INTEGER NOT NULL,
  tier TEXT NOT NULL,
  wish TEXT NOT NULL,
  revealed INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  UNIQUE (rocket_code, friend_tg_id)
);
CREATE INDEX attempts_rocket ON attempts(rocket_code, score10 DESC);

CREATE TABLE payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tg_id INTEGER NOT NULL,
  target TEXT NOT NULL,           -- attempt id or 'all:<rocket_code>'
  stars INTEGER NOT NULL,
  charge_id TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE sponsors (
  channel_id TEXT PRIMARY KEY,    -- @username or -100... id
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE reports (
  rocket_code TEXT NOT NULL,
  question_idx INTEGER NOT NULL,
  reporter_tg_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  UNIQUE (rocket_code, question_idx, reporter_tg_id)
);
