import { getDbPool, hasDatabaseUrl } from "./db";
import type {
  MatchHistoryEntry,
  MatchRewardSummary,
  OnlineRoomMode,
  PlayerAccount,
} from "./types";

const STARTING_GOLD = 100;
const WIN_EXP = 120;
const WIN_GOLD = 75;
const LOSS_EXP = 50;
const LOSS_GOLD = 25;
const HIT_EXP_EACH = 10;
const HIT_EXP_CAP = 50;
const LEVEL_UP_GOLD_BONUS = 50;

export function expForNextLevel(level: number): number {
  return Math.max(1, Math.round(level)) * 100;
}

type GlobalWithAccounts = typeof globalThis & {
  __gunRouletteAccountsSchemaReady?: Promise<void>;
  __gunRouletteHistorySchemaReady?: Promise<void>;
  __gunRouletteAccountsFallback?: Map<string, Omit<PlayerAccount, "nextLevelExp">>;
  __gunRouletteHistoryFallback?: Map<string, MatchHistoryEntry[]>;
};

function getMemAccounts() {
  const g = globalThis as GlobalWithAccounts;
  if (!g.__gunRouletteAccountsFallback) {
    g.__gunRouletteAccountsFallback = new Map();
  }
  return g.__gunRouletteAccountsFallback;
}

function getMemHistory() {
  const g = globalThis as GlobalWithAccounts;
  if (!g.__gunRouletteHistoryFallback) {
    g.__gunRouletteHistoryFallback = new Map();
  }
  return g.__gunRouletteHistoryFallback;
}

function toPublicAccount(raw: Omit<PlayerAccount, "nextLevelExp">): PlayerAccount {
  return {
    ...raw,
    nextLevelExp: expForNextLevel(raw.level),
  };
}

export async function ensureAccountsSchema(): Promise<void> {
  if (!hasDatabaseUrl()) return;
  const g = globalThis as GlobalWithAccounts;
  if (!g.__gunRouletteAccountsSchemaReady) {
    g.__gunRouletteAccountsSchemaReady = (async () => {
      const pool = getDbPool();
      await pool.query(`
        CREATE TABLE IF NOT EXISTS player_accounts (
          user_id TEXT PRIMARY KEY,
          display_name TEXT NOT NULL,
          level INTEGER NOT NULL DEFAULT 1,
          exp INTEGER NOT NULL DEFAULT 0,
          gold INTEGER NOT NULL DEFAULT 100,
          matches_played INTEGER NOT NULL DEFAULT 0,
          wins INTEGER NOT NULL DEFAULT 0,
          losses INTEGER NOT NULL DEFAULT 0,
          total_damage INTEGER NOT NULL DEFAULT 0,
          total_hits INTEGER NOT NULL DEFAULT 0,
          created_at BIGINT NOT NULL,
          updated_at BIGINT NOT NULL
        );
      `);
    })().catch((err) => {
      g.__gunRouletteAccountsSchemaReady = undefined;
      throw err;
    });
  }
  return g.__gunRouletteAccountsSchemaReady;
}

export async function ensureMatchHistorySchema(): Promise<void> {
  if (!hasDatabaseUrl()) return;
  const g = globalThis as GlobalWithAccounts;
  if (!g.__gunRouletteHistorySchemaReady) {
    g.__gunRouletteHistorySchemaReady = (async () => {
      const pool = getDbPool();
      await pool.query(`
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
      `);
      await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_match_history_user_played
          ON match_history (user_id, played_at DESC);
      `);
    })().catch((err) => {
      g.__gunRouletteHistorySchemaReady = undefined;
      throw err;
    });
  }
  return g.__gunRouletteHistorySchemaReady;
}

interface HistoryRow {
  id: string | number;
  room_code: string;
  mode: string;
  result: string;
  players_count: number;
  round_reached: number;
  damage_dealt: number;
  live_hits_dealt: number;
  exp_gained: number;
  gold_gained: number;
  leveled_up: boolean;
  played_at: string | number;
}

function rowToHistory(r: HistoryRow): MatchHistoryEntry {
  return {
    id: String(r.id),
    roomCode: r.room_code,
    mode: r.mode === "teamers" ? "teamers" : "pvp",
    result: r.result === "win" ? "win" : "loss",
    playersCount: Number(r.players_count),
    roundReached: Number(r.round_reached),
    damageDealt: Number(r.damage_dealt),
    liveHitsDealt: Number(r.live_hits_dealt),
    expGained: Number(r.exp_gained),
    goldGained: Number(r.gold_gained),
    leveledUp: Boolean(r.leveled_up),
    playedAt: Number(r.played_at),
  };
}

export async function recordMatchHistory(params: {
  userId: string;
  roomCode: string;
  mode: OnlineRoomMode;
  won: boolean;
  playersCount: number;
  roundReached: number;
  damageDealt: number;
  liveHitsDealt: number;
  expGained: number;
  goldGained: number;
  leveledUp: boolean;
}): Promise<void> {
  const now = Date.now();
  const result = params.won ? "win" : "loss";
  if (!hasDatabaseUrl()) {
    const store = getMemHistory();
    const list = store.get(params.userId) ?? [];
    list.unshift({
      id: `mem-${now}-${Math.random().toString(36).slice(2, 7)}`,
      roomCode: params.roomCode,
      mode: params.mode,
      result,
      playersCount: params.playersCount,
      roundReached: params.roundReached,
      damageDealt: Math.max(0, params.damageDealt),
      liveHitsDealt: Math.max(0, params.liveHitsDealt),
      expGained: params.expGained,
      goldGained: params.goldGained,
      leveledUp: params.leveledUp,
      playedAt: now,
    });
    store.set(params.userId, list.slice(0, 50));
    return;
  }

  await ensureMatchHistorySchema();
  await getDbPool().query(
    `INSERT INTO match_history (
       user_id, room_code, mode, result, players_count, round_reached,
       damage_dealt, live_hits_dealt, exp_gained, gold_gained, leveled_up, played_at
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [
      params.userId,
      params.roomCode,
      params.mode,
      result,
      Math.max(1, params.playersCount),
      Math.max(1, params.roundReached),
      Math.max(0, params.damageDealt),
      Math.max(0, params.liveHitsDealt),
      Math.max(0, params.expGained),
      Math.max(0, params.goldGained),
      Boolean(params.leveledUp),
      now,
    ]
  );
}

export async function getMatchHistory(
  userId: string,
  limit = 20
): Promise<MatchHistoryEntry[]> {
  const safeLimit = Math.max(1, Math.min(50, Math.round(limit)));
  if (!hasDatabaseUrl()) {
    return (getMemHistory().get(userId) ?? []).slice(0, safeLimit);
  }
  await ensureMatchHistorySchema();
  const res = await getDbPool().query<HistoryRow>(
    `SELECT id, room_code, mode, result, players_count, round_reached,
            damage_dealt, live_hits_dealt, exp_gained, gold_gained, leveled_up, played_at
       FROM match_history
      WHERE user_id = $1
      ORDER BY played_at DESC
      LIMIT $2`,
    [userId, safeLimit]
  );
  return res.rows.map(rowToHistory);
}

function cleanDisplayName(name: string): string {
  const trimmed = name.trim().slice(0, 24);
  return trimmed || "Pemain";
}

interface AccountRow {
  user_id: string;
  display_name: string;
  level: number;
  exp: number;
  gold: number;
  matches_played: number;
  wins: number;
  losses: number;
  total_damage: number;
  total_hits: number;
  created_at: string | number;
  updated_at: string | number;
}

function rowToAccount(r: AccountRow): PlayerAccount {
  return toPublicAccount({
    userId: r.user_id,
    displayName: r.display_name,
    level: Number(r.level),
    exp: Number(r.exp),
    gold: Number(r.gold),
    matchesPlayed: Number(r.matches_played),
    wins: Number(r.wins),
    losses: Number(r.losses),
    totalDamage: Number(r.total_damage),
    totalHits: Number(r.total_hits),
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
  });
}

export async function getOrCreateAccount(
  userId: string,
  fallbackName: string
): Promise<PlayerAccount> {
  const now = Date.now();
  const safeName = cleanDisplayName(fallbackName);

  if (!hasDatabaseUrl()) {
    const store = getMemAccounts();
    let acc = store.get(userId);
    if (!acc) {
      acc = {
        userId,
        displayName: safeName,
        level: 1,
        exp: 0,
        gold: STARTING_GOLD,
        matchesPlayed: 0,
        wins: 0,
        losses: 0,
        totalDamage: 0,
        totalHits: 0,
        createdAt: now,
        updatedAt: now,
      };
      store.set(userId, acc);
    }
    return toPublicAccount(acc);
  }

  await ensureAccountsSchema();
  const pool = getDbPool();
  await pool.query(
    `INSERT INTO player_accounts (
       user_id, display_name, level, exp, gold,
       matches_played, wins, losses, total_damage, total_hits,
       created_at, updated_at
     ) VALUES ($1,$2,1,0,$3,0,0,0,0,0,$4,$4)
     ON CONFLICT (user_id) DO NOTHING`,
    [userId, safeName, STARTING_GOLD, now]
  );
  const res = await pool.query<AccountRow>(
    "SELECT * FROM player_accounts WHERE user_id = $1",
    [userId]
  );
  return rowToAccount(res.rows[0]);
}

export async function updateAccountDisplayName(
  userId: string,
  newNameRaw: string,
  fallbackName: string
): Promise<PlayerAccount> {
  const safeName = cleanDisplayName(newNameRaw);
  const now = Date.now();

  if (!hasDatabaseUrl()) {
    const acc = await getOrCreateAccount(userId, fallbackName);
    const store = getMemAccounts();
    const updated = {
      userId: acc.userId,
      displayName: safeName,
      level: acc.level,
      exp: acc.exp,
      gold: acc.gold,
      matchesPlayed: acc.matchesPlayed,
      wins: acc.wins,
      losses: acc.losses,
      totalDamage: acc.totalDamage,
      totalHits: acc.totalHits,
      createdAt: acc.createdAt,
      updatedAt: now,
    };
    store.set(userId, updated);
    return toPublicAccount(updated);
  }

  await ensureAccountsSchema();
  await getOrCreateAccount(userId, fallbackName);
  const res = await getDbPool().query<AccountRow>(
    `UPDATE player_accounts
        SET display_name = $2,
            updated_at = $3
      WHERE user_id = $1
      RETURNING *`,
    [userId, safeName, now]
  );
  return rowToAccount(res.rows[0]);
}

function computeLevelProgress(
  startLevel: number,
  startExp: number,
  expGained: number
): {
  newLevel: number;
  newExp: number;
  levelsGained: number;
  levelUpBonusGold: number;
} {
  let level = startLevel;
  let exp = startExp + expGained;
  let levelsGained = 0;
  while (exp >= expForNextLevel(level)) {
    exp -= expForNextLevel(level);
    level += 1;
    levelsGained += 1;
  }
  return {
    newLevel: level,
    newExp: exp,
    levelsGained,
    levelUpBonusGold: levelsGained * LEVEL_UP_GOLD_BONUS,
  };
}

export async function grantMatchReward(params: {
  userId: string;
  fallbackName: string;
  won: boolean;
  damageDealt: number;
  liveHitsDealt: number;
}): Promise<MatchRewardSummary> {
  const { userId, fallbackName, won, damageDealt, liveHitsDealt } = params;
  const hitBonus = Math.min(HIT_EXP_CAP, Math.max(0, liveHitsDealt) * HIT_EXP_EACH);
  const expGained = (won ? WIN_EXP : LOSS_EXP) + hitBonus;
  const baseGold = won ? WIN_GOLD : LOSS_GOLD;
  const now = Date.now();

  if (!hasDatabaseUrl()) {
    const existing = await getOrCreateAccount(userId, fallbackName);
    const prog = computeLevelProgress(existing.level, existing.exp, expGained);
    const totalGoldGained = baseGold + prog.levelUpBonusGold;
    const next = {
      userId: existing.userId,
      displayName: existing.displayName,
      level: prog.newLevel,
      exp: prog.newExp,
      gold: existing.gold + totalGoldGained,
      matchesPlayed: existing.matchesPlayed + 1,
      wins: existing.wins + (won ? 1 : 0),
      losses: existing.losses + (won ? 0 : 1),
      totalDamage: existing.totalDamage + Math.max(0, damageDealt),
      totalHits: existing.totalHits + Math.max(0, liveHitsDealt),
      createdAt: existing.createdAt,
      updatedAt: now,
    };
    getMemAccounts().set(userId, next);
    return {
      won,
      expGained,
      goldGained: totalGoldGained,
      levelUpBonusGold: prog.levelUpBonusGold,
      leveledUp: prog.levelsGained > 0,
      newLevel: next.level,
      newExp: next.exp,
      nextLevelExp: expForNextLevel(next.level),
      newGold: next.gold,
    };
  }

  await ensureAccountsSchema();
  const client = await getDbPool().connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO player_accounts (
         user_id, display_name, level, exp, gold,
         matches_played, wins, losses, total_damage, total_hits,
         created_at, updated_at
       ) VALUES ($1,$2,1,0,$3,0,0,0,0,0,$4,$4)
       ON CONFLICT (user_id) DO NOTHING`,
      [userId, cleanDisplayName(fallbackName), STARTING_GOLD, now]
    );
    const sel = await client.query<AccountRow>(
      "SELECT * FROM player_accounts WHERE user_id = $1 FOR UPDATE",
      [userId]
    );
    const row = sel.rows[0];
    const prog = computeLevelProgress(Number(row.level), Number(row.exp), expGained);
    const totalGoldGained = baseGold + prog.levelUpBonusGold;
    const upd = await client.query<AccountRow>(
      `UPDATE player_accounts
          SET level = $2,
              exp = $3,
              gold = gold + $4,
              matches_played = matches_played + 1,
              wins = wins + $5,
              losses = losses + $6,
              total_damage = total_damage + $7,
              total_hits = total_hits + $8,
              updated_at = $9
        WHERE user_id = $1
        RETURNING *`,
      [
        userId,
        prog.newLevel,
        prog.newExp,
        totalGoldGained,
        won ? 1 : 0,
        won ? 0 : 1,
        Math.max(0, damageDealt),
        Math.max(0, liveHitsDealt),
        now,
      ]
    );
    await client.query("COMMIT");
    const updated = rowToAccount(upd.rows[0]);
    return {
      won,
      expGained,
      goldGained: totalGoldGained,
      levelUpBonusGold: prog.levelUpBonusGold,
      leveledUp: prog.levelsGained > 0,
      newLevel: updated.level,
      newExp: updated.exp,
      nextLevelExp: updated.nextLevelExp,
      newGold: updated.gold,
    };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
