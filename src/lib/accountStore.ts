import { getDbPool, hasDatabaseUrl } from "./db";
import type { MatchRewardSummary, PlayerAccount } from "./types";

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
  __gunRouletteAccountsFallback?: Map<string, Omit<PlayerAccount, "nextLevelExp">>;
};

function getMemAccounts() {
  const g = globalThis as GlobalWithAccounts;
  if (!g.__gunRouletteAccountsFallback) {
    g.__gunRouletteAccountsFallback = new Map();
  }
  return g.__gunRouletteAccountsFallback;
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
