CREATE TABLE IF NOT EXISTS match_history (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL,
  room_code TEXT NOT NULL,
  mode TEXT NOT NULL,
  result TEXT NOT NULL,
  players_count INTEGER NOT NULL,
  round_reached INTEGER NOT NULL,
  damage_dealt INTEGER NOT NULL DEFAULT 0,
  live_hits_dealt INTEGER NOT NULL DEFAULT 0,
  exp_gained INTEGER NOT NULL DEFAULT 0,
  gold_gained INTEGER NOT NULL DEFAULT 0,
  leveled_up BOOLEAN NOT NULL DEFAULT FALSE,
  played_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_match_history_user_played
  ON match_history (user_id, played_at DESC);
