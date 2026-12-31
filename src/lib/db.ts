import { Pool } from "pg";
import { attachDatabasePool } from "@vercel/functions";

type GlobalWithPool = typeof globalThis & {
  __gunRoulettePgPool?: Pool;
  __gunRouletteSchemaReady?: Promise<void>;
};

export function hasDatabaseUrl(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export function getDbPool(): Pool {
  const g = globalThis as GlobalWithPool;
  if (!g.__gunRoulettePgPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not configured.");
    }
    const pool = new Pool({
      connectionString,
      max: 5,
      idleTimeoutMillis: 15_000,
      connectionTimeoutMillis: 8_000,
      ssl: connectionString.includes("localhost")
        ? false
        : { rejectUnauthorized: false },
    });
    attachDatabasePool(pool);
    g.__gunRoulettePgPool = pool;
  }
  return g.__gunRoulettePgPool;
}

export async function ensureRoomsSchema(): Promise<void> {
  const g = globalThis as GlobalWithPool;
  if (!g.__gunRouletteSchemaReady) {
    g.__gunRouletteSchemaReady = (async () => {
      const pool = getDbPool();
      await pool.query(`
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
      `);
    })().catch((err) => {
      g.__gunRouletteSchemaReady = undefined;
      throw err;
    });
  }
  return g.__gunRouletteSchemaReady;
}
