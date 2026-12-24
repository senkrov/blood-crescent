CREATE TABLE IF NOT EXISTS leaderboard (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_name TEXT NOT NULL,
  score INTEGER NOT NULL,
  wave INTEGER NOT NULL,
  max_combo INTEGER NOT NULL DEFAULT 1,
  parries INTEGER NOT NULL DEFAULT 0,
  kills INTEGER NOT NULL DEFAULT 0,
  victory INTEGER NOT NULL DEFAULT 0,
  input_mode TEXT NOT NULL DEFAULT 'mouse',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_leaderboard_ranking
  ON leaderboard (score DESC, wave DESC, parries DESC, id ASC);
