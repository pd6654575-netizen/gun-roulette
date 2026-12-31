CREATE TABLE IF NOT EXISTS game_rooms (
  code TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  is_public BOOLEAN NOT NULL DEFAULT TRUE,
  host_name TEXT NOT NULL,
  player_count INTEGER NOT NULL DEFAULT 1,
  max_players INTEGER NOT NULL,
  max_hp INTEGER NOT NULL,
  pending_at BIGINT,
  version INTEGER NOT NULL DEFAULT 1,
  state JSONB NOT NULL,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_game_rooms_public_waiting
  ON game_rooms (is_public, status, created_at DESC);
