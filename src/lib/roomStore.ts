import crypto from "crypto";
import { grantMatchReward, recordMatchHistory } from "./accountStore";
import { ensureRoomsSchema, getDbPool, hasDatabaseUrl } from "./db";
import {
  ALL_EMOTE_IDS,
  applyCharacterStartBonuses,
  ATTACKER_KNIFE_BONUS_CHANCE,
  createInitialPlayer,
  dealItems,
  decideDealerAction,
  DEFENDER_VEST_CHANCE,
  EMOTE_TTL_MS,
  generateRoundCylinder,
  getAlivePlayerIds,
  getLighterTargets,
  getNextAlivePlayerId,
  getRemainingCounts,
  getVestCharges,
  invertRemainingShells,
  isCharacterLocked,
  isItemDisabledForPlayer,
  ITEM_DEFS,
  makeUnorderedPreviewChambers,
  MAX_HP,
  MAX_PLAYERS,
  MIN_HP,
  MIN_PLAYERS,
  pickRandomRemainingShell,
  pickRandomStarter,
  removeItemAtIndex,
  respinRemaining,
  sanitizeCharacter,
  setVestCharges,
} from "./engine";
import type {
  CalloutState,
  ChamberState,
  CharacterId,
  ChatMessage,
  Difficulty,
  EmoteId,
  GamePhase,
  ItemId,
  LogEntry,
  MatchRewardSummary,
  OnlineRoomMode,
  OnlineRoomSnapshot,
  PlayerEmote,
  PlayerState,
  PublicRoomListing,
  RoomSoundEvent,
  Shell,
  ShotVisual,
  WalkieIntel,
} from "./types";

const ROOM_TTL_MS = 2 * 60 * 60 * 1000;
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const DEALER_PLAYER_ID = -1;

const DEALER_LABELS: Record<Difficulty, string> = {
  rookie: "Mudah",
  sharp: "Sedang",
  high_roller: "Sulit",
};

interface PendingTransition {
  at: number;
  kind:
    | "spin_start"
    | "play_start"
    | "dealer_turn"
    | "after_shot"
    | "after_eject"
    | "next_round";
  shooterId?: number;
  keepTurn?: boolean;
  roundStarterId?: number;
}

interface InternalRoom {
  code: string;
  status: "waiting" | "playing" | "gameover";
  roomMode?: OnlineRoomMode;
  difficulty?: Difficulty;
  teamCursor?: number;
  dealerKnownShell?: Shell | null;
  isPublic: boolean;
  hostPlayerId: number;
  hostUserId?: string;
  nextPlayerId: number;
  maxPlayers: number;
  maxHp: number;
  phase: GamePhase;
  round: number;
  players: PlayerState[];
  tokens: Record<number, string>;
  playerUserIds?: Record<number, string>;
  activePlayer: number;
  chambers: ChamberState[];
  totalShells: number;
  currentIndex: number;
  introMeta: { live: number; blank: number };
  spentShells: Shell[];
  overcharge: boolean;
  knifeBonus?: boolean;
  turnDirection?: 1 | -1;
  pendingCompassFlip?: boolean;
  rotationDeg: number;
  isSpinning: boolean;
  winnerId: number | null;
  logs: LogEntry[];
  chat: ChatMessage[];
  lastCallout: CalloutState | null;
  lastShot: ShotVisual | null;
  lastEvent: RoomSoundEvent | null;
  emotes?: Record<number, PlayerEmote>;
  privatePeeks: Record<number, { shell: Shell; nonce: number } | null>;
  privateWalkie: Record<number, { intel: WalkieIntel; nonce: number } | null>;
  pending: PendingTransition | null;
  rewardsGranted?: boolean;
  matchRewards?: Record<number, MatchRewardSummary>;
  seq: number;
  createdAt: number;
  updatedAt: number;
}

type RoomListener = () => void;

type GlobalWithStore = typeof globalThis & {
  __gunRouletteRoomsFallback?: Map<string, InternalRoom>;
  __gunRouletteListenersV3?: Map<string, Set<RoomListener>>;
  __gunRouletteLastCleanup?: number;
};

function getMemStore(): Map<string, InternalRoom> {
  const g = globalThis as GlobalWithStore;
  if (!g.__gunRouletteRoomsFallback) {
    g.__gunRouletteRoomsFallback = new Map();
  }
  return g.__gunRouletteRoomsFallback;
}

function getListenerMap(): Map<string, Set<RoomListener>> {
  const g = globalThis as GlobalWithStore;
  if (!g.__gunRouletteListenersV3) {
    g.__gunRouletteListenersV3 = new Map();
  }
  return g.__gunRouletteListenersV3;
}

function notifyRoom(code: string) {
  const listeners = getListenerMap().get(code);
  if (!listeners) return;
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // Ignore closed stream listener
    }
  }
}

export function subscribeRoom(codeRaw: string, listener: RoomListener): () => void {
  const code = codeRaw.trim().toUpperCase();
  const map = getListenerMap();
  let set = map.get(code);
  if (!set) {
    set = new Set();
    map.set(code, set);
  }
  set.add(listener);
  return () => {
    set?.delete(listener);
    if (set && set.size === 0) {
      map.delete(code);
    }
  };
}

function shouldRunCleanup(): boolean {
  const g = globalThis as GlobalWithStore;
  const now = Date.now();
  if (!g.__gunRouletteLastCleanup || now - g.__gunRouletteLastCleanup > CLEANUP_INTERVAL_MS) {
    g.__gunRouletteLastCleanup = now;
    return true;
  }
  return false;
}

async function cleanupExpired(): Promise<void> {
  if (!shouldRunCleanup()) return;
  const cutoff = Date.now() - ROOM_TTL_MS;
  if (hasDatabaseUrl()) {
    await ensureRoomsSchema();
    await getDbPool().query("DELETE FROM game_rooms WHERE updated_at < $1", [cutoff]);
  } else {
    const store = getMemStore();
    for (const [code, room] of store.entries()) {
      if (room.updatedAt < cutoff) {
        store.delete(code);
        getListenerMap().delete(code);
      }
    }
  }
}

function generateCandidateCode(): string {
  let code = "";
  for (let i = 0; i < 5; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

function nextSeq(room: InternalRoom): number {
  room.seq += 1;
  return room.seq;
}

function pushLog(
  room: InternalRoom,
  actor: string,
  message: string,
  tone: LogEntry["tone"]
) {
  const entry: LogEntry = {
    id: `srv-${nextSeq(room)}`,
    round: room.round,
    actor,
    message,
    tone,
  };
  room.logs = [entry, ...room.logs].slice(0, 10);
}

function setCallout(
  room: InternalRoom,
  text: string,
  tone: CalloutState["tone"]
) {
  room.lastCallout = { text, tone, nonce: nextSeq(room) };
}

function setSoundEvent(room: InternalRoom, kind: RoomSoundEvent["kind"]) {
  room.lastEvent = { kind, nonce: nextSeq(room) };
}

function getActiveEmotes(room: InternalRoom): Record<number, PlayerEmote> {
  const now = Date.now();
  const out: Record<number, PlayerEmote> = {};
  if (!room.emotes) return out;
  for (const [k, v] of Object.entries(room.emotes)) {
    if (v && now - v.at < EMOTE_TTL_MS) {
      out[Number(k)] = { ...v };
    }
  }
  return out;
}

function clearPrivateIntel(room: InternalRoom) {
  room.privatePeeks = {};
  room.privateWalkie = {};
  room.dealerKnownShell = null;
}

function clampHp(hp: number): number {
  return Math.max(MIN_HP, Math.min(MAX_HP, Math.round(hp || 4)));
}

function clampMaxPlayers(n: number): number {
  return Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, Math.round(n || 4)));
}

function isTeamersRoom(room: InternalRoom): boolean {
  return (room.roomMode ?? "pvp") === "teamers";
}

function getHumanPlayers(room: InternalRoom): PlayerState[] {
  return room.players.filter((p) => !p.isDealer);
}

function getDealerPlayer(room: InternalRoom): PlayerState | undefined {
  return room.players.find((p) => p.isDealer);
}

function hostDisplayName(room: InternalRoom): string {
  const humans = getHumanPlayers(room);
  return (
    humans.find((p) => p.id === room.hostPlayerId)?.name ??
    humans[0]?.name ??
    "Host"
  );
}

function isItemDisabledInRoom(
  room: InternalRoom,
  actor: PlayerState,
  item: ItemId,
  slotIndex?: number
): boolean {
  if (slotIndex !== undefined && (actor.lockedSlots ?? []).includes(slotIndex)) {
    return true;
  }
  const remaining = getRemainingCounts(room.chambers, room.currentIndex);
  if (isTeamersRoom(room) && !actor.isDealer) {
    const dealer = getDealerPlayer(room);
    if (item === "handcuffs") {
      return !dealer || dealer.hp <= 0 || dealer.skipped;
    }
    if (item === "gloves") {
      return !dealer || dealer.hp <= 0 || !dealer.items.some((it) => it !== "gloves");
    }
    if (item === "lighter") {
      if (!dealer || dealer.hp <= 0) return true;
      const locked = new Set(dealer.lockedSlots ?? []);
      return !dealer.items.some((_, idx) => !locked.has(idx));
    }
    if (item === "compass") {
      return getHumanPlayers(room).length < 3;
    }
  }
  return isItemDisabledForPlayer({
    item,
    actor,
    players: room.players,
    overcharge: room.overcharge,
    remainingTotal: remaining.total,
    slotIndex,
  });
}

function setupRound(room: InternalRoom, roundNum: number, starterId: number) {
  const teamers = isTeamersRoom(room);
  const humanCount = getHumanPlayers(room).length;
  const generated = generateRoundCylinder(
    roundNum,
    teamers ? Math.max(2, humanCount) : room.players.length
  );
  room.round = roundNum;
  room.chambers = generated.chambers;
  room.totalShells = generated.totalShells;
  room.currentIndex = 0;
  room.spentShells = [];
  room.overcharge = false;
  room.knifeBonus = false;
  room.introMeta = { live: generated.liveCount, blank: generated.blankCount };
  room.rotationDeg = Math.ceil(room.rotationDeg / 360) * 360;
  room.isSpinning = false;
  room.phase = "round_intro";
  clearPrivateIntel(room);

  room.players = room.players.map((p) => {
    if (p.hp <= 0 || p.eliminated) return { ...p, skipped: false, lockedSlots: [] };
    // In Teamers mode, Dealer receives 1 random item per round; humans receive 2
    const dealCount = teamers && p.isDealer ? 1 : 2;
    return {
      ...p,
      skipped: roundNum > 1 ? p.skipped : false,
      lockedSlots: [],
      items: dealItems(p.items, room.players.length, dealCount),
    };
  });

  const aliveIds = getAlivePlayerIds(room.players);
  room.activePlayer = aliveIds.includes(starterId)
    ? starterId
    : aliveIds[0] ?? room.hostPlayerId;

  pushLog(
    room,
    "Meja",
    teamers
      ? `Ronde ${roundNum}: ${generated.liveCount} LIVE · ${generated.blankCount} BLANK dimuat (Tim +2 alat, Dealer +1 alat).`
      : `Ronde ${roundNum}: ${generated.liveCount} LIVE · ${generated.blankCount} BLANK dimuat (+2 alat).`,
    "system"
  );

  room.pending = { at: Date.now() + 1850, kind: "spin_start" };
  room.updatedAt = Date.now();
}

function executeShotOnRoom(
  room: InternalRoom,
  actor: PlayerState,
  target: PlayerState,
  now: number
): string | null {
  const shell = room.chambers[room.currentIndex];
  if (shell !== "live" && shell !== "blank") return "Silinder kosong.";

  const teamers = isTeamersRoom(room);
  const isSelf = target.id === actor.id;
  const rawDmg =
    shell === "live"
      ? room.overcharge
        ? room.knifeBonus
          ? 3
          : 2
        : 1
      : 0;
  let dmg = rawDmg;
  let absorbedByVest = false;

  actor.stats.shotsFired += 1;
  clearPrivateIntel(room);

  // Defender passive: every 2 self-shots (LIVE or BLANK), 10% chance to gain +1 Rompi
  let defenderProcced = false;
  if (isSelf && !actor.isDealer && actor.character === "defender") {
    actor.selfShots = (actor.selfShots ?? 0) + 1;
    if (actor.selfShots % 2 === 0 && Math.random() < DEFENDER_VEST_CHANCE) {
      defenderProcced = true;
      if (teamers) {
        for (const p of room.players) {
          if (!p.isDealer) setVestCharges(p, getVestCharges(p) + 1);
        }
      } else {
        setVestCharges(actor, getVestCharges(actor) + 1);
      }
      pushLog(
        room,
        actor.name,
        "Pasif Defender aktif! Mendapat +1 Rompi (menahan 1 damage LIVE).",
        "item"
      );
    }
  }

  if (shell === "live") {
    const vestCharges = getVestCharges(target);
    if (vestCharges > 0) {
      absorbedByVest = true;
      dmg = Math.max(0, rawDmg - 1);
      if (teamers && !target.isDealer) {
        for (const p of room.players) {
          if (!p.isDealer) setVestCharges(p, Math.max(0, vestCharges - 1));
        }
      } else {
        setVestCharges(target, vestCharges - 1);
      }
      if (dmg === 0) {
        setSoundEvent(room, "armor_block");
      }
    }

    if (dmg > 0) {
      if (teamers && !target.isDealer) {
        // Shared Team HP: all team members lose HP together
        const newTeamHp = Math.max(0, target.hp - dmg);
        for (const p of room.players) {
          if (!p.isDealer) {
            p.hp = newTeamHp;
            if (newTeamHp === 0) p.eliminated = true;
          }
        }
      } else {
        target.hp = Math.max(0, target.hp - dmg);
        if (target.hp === 0) target.eliminated = true;
      }
    }

    if (!isSelf && dmg > 0) {
      actor.stats.liveHitsDealt += 1;
      actor.stats.damageDealt += dmg;
    }
    setCallout(
      room,
      absorbedByVest
        ? dmg === 0
          ? "ROMPI MENAHAN! 0 DMG"
          : `ROMPI −1 DMG! Sisa −${dmg} HP`
        : room.overcharge
          ? room.knifeBonus
            ? `LIVE! −${dmg} HP (3×)`
            : `LIVE! −${dmg} HP (2×)`
          : `LIVE! −${dmg} HP`,
      absorbedByVest && dmg === 0 ? "item" : "live"
    );
    pushLog(
      room,
      actor.name,
      absorbedByVest
        ? dmg === 0
          ? `${isSelf ? "Uji diri" : `Menembak ${target.name}`} → LIVE, tetapi Rompi menahan seluruh damage!`
          : `${isSelf ? "Uji diri" : `Menembak ${target.name}`} → LIVE (−${dmg} HP, 1 DMG ditahan Rompi).`
        : teamers && !target.isDealer
          ? isSelf
            ? `Uji diri → LIVE (HP Team −${dmg})!`
            : `Menembak ${target.name} → LIVE (HP Team −${dmg})!`
          : isSelf
            ? `Menguji diri sendiri → LIVE (−${dmg} HP).`
            : `Menembak ${target.name} → LIVE (−${dmg} HP).`,
      absorbedByVest && dmg === 0 ? "item" : "live"
    );
  } else {
    if (isSelf) actor.stats.blanksSurvived += 1;
    setCallout(
      room,
      defenderProcced
        ? "BLANK! +1 GILIRAN & +1 ROMPI"
        : isSelf
          ? "BLANK! +1 GILIRAN"
          : "BLANK!",
      defenderProcced ? "item" : "blank"
    );
    pushLog(
      room,
      actor.name,
      isSelf
        ? "Menguji diri sendiri → BLANK (dapat giliran lagi!)."
        : `Menembak ${target.name} → BLANK.`,
      "blank"
    );
  }

  room.lastShot = {
    kind: shell,
    targetId: target.id,
    damage: dmg,
    nonce: nextSeq(room),
  };
  room.overcharge = false;
  room.knifeBonus = false;
  room.spentShells.push(shell);
  room.currentIndex += 1;
  room.rotationDeg -= 60;
  room.phase = "resolving";
  room.pending = {
    at: now + 950,
    kind: "after_shot",
    shooterId: actor.id,
    keepTurn: isSelf && shell === "blank",
  };
  room.updatedAt = now;
  return null;
}

function executeItemOnRoom(
  room: InternalRoom,
  actor: PlayerState,
  item: ItemId,
  targetPlayerId: number | undefined,
  itemIndex: number | undefined,
  now: number,
  slotIndex?: number
): { error?: string; schedulesDealerFollowup?: boolean } {
  const lockedSet = new Set(actor.lockedSlots ?? []);
  const idxInHand =
    slotIndex !== undefined &&
    slotIndex >= 0 &&
    slotIndex < actor.items.length &&
    actor.items[slotIndex] === item
      ? slotIndex
      : actor.items.findIndex((it, i) => it === item && !lockedSet.has(i));
  if (idxInHand === -1) {
    return {
      error: actor.items.includes(item)
        ? `${ITEM_DEFS[item].name} sedang terkunci oleh Korek Api.`
        : "Alat tidak dimiliki.",
    };
  }
  if (isItemDisabledInRoom(room, actor, item, idxInHand)) {
    return { error: `${ITEM_DEFS[item].name} tidak bisa dipakai sekarang.` };
  }

  const teamers = isTeamersRoom(room);
  const prevLocked = actor.lockedSlots ? [...actor.lockedSlots] : [];
  removeItemAtIndex(actor, idxInHand);
  actor.stats.itemsUsed += 1;

  const restoreActorItem = () => {
    actor.items.splice(idxInHand, 0, item);
    actor.lockedSlots = prevLocked;
    actor.stats.itemsUsed -= 1;
  };

  if (item === "knife") {
    if (room.overcharge) {
      restoreActorItem();
      return { error: "Pisau sudah aktif (2× DMG) dan tidak bisa ditimpa." };
    }
    room.overcharge = true;
    let bonus = false;
    if (!actor.isDealer && actor.character === "attacker") {
      if (Math.random() < ATTACKER_KNIFE_BONUS_CHANCE) {
        bonus = true;
        room.knifeBonus = true;
      }
    }
    setSoundEvent(room, "knife");
    setCallout(
      room,
      bonus ? "ATTACKER! +1 DMG (3×)" : "PISAU! 2× DMG",
      "item"
    );
    pushLog(
      room,
      actor.name,
      bonus
        ? "Memakai Pisau → Pasif Attacker aktif! (+1 DMG tambahan, total 3 DMG)."
        : "Memakai Pisau (tembakan LIVE berikutnya 2 DMG).",
      "item"
    );
    return { schedulesDealerFollowup: Boolean(actor.isDealer) };
  }

  if (item === "magnifier") {
    const shell = room.chambers[room.currentIndex];
    if (shell === "live" || shell === "blank") {
      if (actor.isDealer) {
        room.dealerKnownShell = shell;
      } else {
        room.privatePeeks[actor.id] = { shell, nonce: nextSeq(room) };
      }
      setSoundEvent(room, "magnifier");
      setCallout(room, `${actor.name} memakai Kaca Pembesar`, "item");
      pushLog(room, actor.name, "Melihat isi peluru saat ini (Kaca Pembesar).", "item");
    }
    return { schedulesDealerFollowup: Boolean(actor.isDealer) };
  }

  if (item === "soda") {
    const popped = room.chambers[room.currentIndex];
    if (popped === "live" || popped === "blank") {
      clearPrivateIntel(room);
      room.spentShells.push(popped);
      room.currentIndex += 1;
      room.rotationDeg -= 60;
      room.lastShot = {
        kind: popped === "live" ? "eject_live" : "eject_blank",
        targetId: null,
        damage: 0,
        nonce: nextSeq(room),
      };
      setCallout(room, `DIBUANG: ${popped === "live" ? "LIVE" : "BLANK"}`, popped);
      pushLog(room, actor.name, `Minum Soda → mengeluarkan ${popped.toUpperCase()}.`, popped);
      room.phase = "resolving";
      room.pending = { at: now + 800, kind: "after_eject" };
    }
    return { schedulesDealerFollowup: false };
  }

  if (item === "gloves") {
    const victim = room.players.find((p) => {
      if (
        p.id !== targetPlayerId ||
        p.id === actor.id ||
        p.hp <= 0 ||
        p.eliminated ||
        (teamers && Boolean(actor.isDealer) === Boolean(p.isDealer))
      ) {
        return false;
      }
      const prot = new Set(p.protectedSlots ?? []);
      return p.items.some((it, idx) => it !== "gloves" && !prot.has(idx));
    });
    if (!victim) {
      restoreActorItem();
      return {
        error: teamers && !actor.isDealer
          ? "Dealer tidak punya alat yang bisa diambil (selain Sarung Tangan)."
          : "Pilih pemain lain yang punya alat (selain Sarung Tangan / Mirror Tactical).",
      };
    }
    const protSet = new Set(victim.protectedSlots ?? []);
    const stealIdx =
      itemIndex !== undefined && itemIndex >= 0 && itemIndex < victim.items.length
        ? itemIndex
        : victim.items.findIndex((it, idx) => it !== "gloves" && !protSet.has(idx));
    if (stealIdx === -1 || victim.items[stealIdx] === "gloves") {
      restoreActorItem();
      return { error: "Tidak bisa mengambil Sarung Tangan milik pemain lain." };
    }
    if (protSet.has(stealIdx)) {
      restoreActorItem();
      return { error: "Mirror milik Tactical tidak dapat dicuri." };
    }
    const stolen = removeItemAtIndex(victim, stealIdx)!;
    actor.items.push(stolen);
    actor.stats.itemsStolen += 1;
    setSoundEvent(room, "gloves");
    setCallout(room, `AMBIL ${ITEM_DEFS[stolen].name.toUpperCase()}!`, "item");
    pushLog(
      room,
      actor.name,
      `Memakai Sarung Tangan → mengambil ${ITEM_DEFS[stolen].name} dari ${victim.name}.`,
      "item"
    );
    return { schedulesDealerFollowup: Boolean(actor.isDealer) };
  }

  if (item === "medicine") {
    if (teamers && !actor.isDealer) {
      const healed = Math.min(actor.maxHp, actor.hp + 1);
      for (const p of room.players) {
        if (!p.isDealer) p.hp = healed;
      }
      setSoundEvent(room, "medicine");
      setCallout(room, "HP TEAM +1", "item");
      pushLog(room, actor.name, "Memakai Obat (HP Team +1).", "item");
    } else {
      actor.hp = Math.min(actor.maxHp, actor.hp + 1);
      setSoundEvent(room, "medicine");
      setCallout(room, `${actor.name} +1 HP`, "item");
      pushLog(room, actor.name, "Memakai Obat (+1 HP).", "item");
    }
    return { schedulesDealerFollowup: Boolean(actor.isDealer) };
  }

  if (item === "lever") {
    room.chambers = invertRemainingShells(
      room.chambers,
      room.currentIndex,
      room.totalShells
    );
    // Deterministically invert any active peek/walkie/dealer intel to stay accurate
    if (room.dealerKnownShell === "live") room.dealerKnownShell = "blank";
    else if (room.dealerKnownShell === "blank") room.dealerKnownShell = "live";
    for (const [pid, peek] of Object.entries(room.privatePeeks)) {
      if (peek) {
        room.privatePeeks[Number(pid)] = {
          ...peek,
          shell: peek.shell === "live" ? "blank" : "live",
        };
      }
    }
    for (const [pid, w] of Object.entries(room.privateWalkie)) {
      if (w) {
        room.privateWalkie[Number(pid)] = {
          ...w,
          intel: {
            ...w.intel,
            shell: w.intel.shell === "live" ? "blank" : "live",
          },
        };
      }
    }
    setSoundEvent(room, "lever");
    setCallout(room, "TUAS! LIVE ↔ BLANK DIBALIK", "item");
    pushLog(
      room,
      actor.name,
      "Menarik Tuas → membalik semua peluru (LIVE ↔ BLANK).",
      "item"
    );
    return { schedulesDealerFollowup: Boolean(actor.isDealer) };
  }

  if (item === "pocket_watch") {
    room.chambers = respinRemaining(
      room.chambers,
      room.currentIndex,
      room.totalShells
    );
    clearPrivateIntel(room);
    room.phase = "resolving";
    room.isSpinning = true;
    room.rotationDeg -= 720;
    setSoundEvent(room, "spin");
    setCallout(room, "JAM SAKU! PELURU DIACAK", "item");
    pushLog(room, actor.name, "Memakai Jam Saku (isi peluru diacak ulang).", "item");
    room.pending = { at: now + 1050, kind: "play_start" };
    return { schedulesDealerFollowup: false };
  }

  if (item === "walkie_talkie") {
    const intel = pickRandomRemainingShell(
      room.chambers,
      room.currentIndex,
      room.totalShells
    );
    if (intel) {
      if (actor.isDealer) {
        if (intel.relativeSlot === 1) room.dealerKnownShell = intel.shell;
      } else {
        room.privateWalkie[actor.id] = { intel, nonce: nextSeq(room) };
      }
      setSoundEvent(room, "walkie_talkie");
      setCallout(room, `${actor.name} memakai Walkie Talkie`, "item");
      pushLog(
        room,
        actor.name,
        "Menyadap 1 isi peluru acak (Walkie Talkie).",
        "item"
      );
    }
    return { schedulesDealerFollowup: Boolean(actor.isDealer) };
  }

  if (item === "handcuffs") {
    const victim = room.players.find(
      (p) =>
        p.id === targetPlayerId &&
        p.id !== actor.id &&
        p.hp > 0 &&
        !p.eliminated &&
        !p.skipped &&
        (!teamers || Boolean(actor.isDealer) !== Boolean(p.isDealer))
    );
    if (!victim) {
      restoreActorItem();
      return { error: "Pilih lawan yang belum diborgol." };
    }
    victim.skipped = true;
    setSoundEvent(room, "handcuffs");
    setCallout(room, `${victim.name} DIBORGOL!`, "warn");
    pushLog(
      room,
      actor.name,
      `Memborgol ${victim.name} (lewat 1 giliran).`,
      "warn"
    );
    return { schedulesDealerFollowup: Boolean(actor.isDealer) };
  }

  if (item === "mirror") {
    const copyCandidates = actor.items
      .map((it, i) => ({ it, i }))
      .filter((x) => x.it !== "mirror");
    if (copyCandidates.length === 0) {
      restoreActorItem();
      return {
        error: "Tidak ada item lain untuk disalin (Mirror tidak bisa menyalin Mirror).",
      };
    }
    let targetItem: ItemId | undefined;
    if (itemIndex !== undefined) {
      const adjustedIdx = itemIndex > idxInHand ? itemIndex - 1 : itemIndex;
      if (
        adjustedIdx >= 0 &&
        adjustedIdx < actor.items.length &&
        actor.items[adjustedIdx] !== "mirror"
      ) {
        targetItem = actor.items[adjustedIdx];
      }
    }
    const chosen = targetItem ?? copyCandidates[0].it;
    actor.items.push(chosen);
    setSoundEvent(room, "mirror");
    setCallout(room, `MIRROR! SALIN ${ITEM_DEFS[chosen].name.toUpperCase()}`, "item");
    pushLog(
      room,
      actor.name,
      `Memakai Mirror (Tactical) → menyalin ${ITEM_DEFS[chosen].name}.`,
      "item"
    );
    return { schedulesDealerFollowup: Boolean(actor.isDealer) };
  }

  if (item === "lighter") {
    const candidates = getLighterTargets(room.players, actor.id).filter(
      (p) => !teamers || Boolean(actor.isDealer) !== Boolean(p.isDealer)
    );
    const victim =
      targetPlayerId !== undefined
        ? candidates.find((p) => p.id === targetPlayerId) ?? candidates[0]
        : candidates[Math.floor(Math.random() * candidates.length)];
    if (!victim) {
      restoreActorItem();
      return { error: "Tidak ada slot item lawan yang bisa dikunci." };
    }
    const locked = new Set(victim.lockedSlots ?? []);
    const unlockedSlots = victim.items
      .map((_, i) => i)
      .filter((i) => !locked.has(i));
    if (unlockedSlots.length === 0) {
      restoreActorItem();
      return { error: "Semua slot item lawan sudah terkunci." };
    }
    const pickSlot =
      unlockedSlots[Math.floor(Math.random() * unlockedSlots.length)];
    victim.lockedSlots = [...(victim.lockedSlots ?? []), pickSlot];
    setSoundEvent(room, "lighter");
    setCallout(room, `SLOT #${pickSlot + 1} ${victim.name} DIKUNCI!`, "warn");
    pushLog(
      room,
      actor.name,
      `Korek Api → mengunci slot #${pickSlot + 1} (${ITEM_DEFS[victim.items[pickSlot]].name}) milik ${victim.name}.`,
      "warn"
    );
    return { schedulesDealerFollowup: Boolean(actor.isDealer) };
  }

  if (item === "bell") {
    const beforeLen = actor.items.length;
    actor.items = dealItems(actor.items, room.players.length, 1);
    const gained = actor.items.length > beforeLen ? actor.items[actor.items.length - 1] : null;
    setSoundEvent(room, "bell");
    setCallout(
      room,
      gained
        ? `${actor.name} LEWAT · +1 ${ITEM_DEFS[gained].name.toUpperCase()}`
        : `${actor.name} LEWAT GILIRAN`,
      "warn"
    );
    pushLog(
      room,
      actor.name,
      gained
        ? `Membunyikan Lonceng Bel (lewat giliran tanpa menembak, +1 item acak: ${ITEM_DEFS[gained].name}).`
        : "Membunyikan Lonceng Bel (melewati giliran sendiri tanpa menembak).",
      "warn"
    );
    room.phase = "resolving";
    room.pending = {
      at: now + 700,
      kind: "after_shot",
      shooterId: actor.id,
      keepTurn: false,
    };
    return { schedulesDealerFollowup: false };
  }

  if (item === "compass") {
    if (room.pendingCompassFlip) {
      restoreActorItem();
      return { error: "Kompas sudah aktif untuk giliran ini." };
    }
    room.pendingCompassFlip = true;
    setSoundEvent(room, "compass");
    setCallout(room, "KOMPAS SIAP! ARAH DIBALIK SETELAH GILIRAN", "item");
    pushLog(
      room,
      actor.name,
      "Memakai Kompas → arah urutan giliran akan dibalik setelah giliran ini selesai.",
      "item"
    );
    return { schedulesDealerFollowup: Boolean(actor.isDealer) };
  }

  return {};
}

function advancePending(room: InternalRoom): boolean {
  const now = Date.now();
  let changed = false;
  let guard = 0;
  while (room.pending && now >= room.pending.at && guard < 6) {
    guard += 1;
    changed = true;
    const step = room.pending;
    room.pending = null;

    if (step.kind === "spin_start") {
      room.isSpinning = true;
      room.rotationDeg = Math.ceil(room.rotationDeg / 360) * 360 + 720;
      setSoundEvent(room, "spin");
      room.pending = { at: now + 1050, kind: "play_start" };
      room.updatedAt = now;
      continue;
    }

    if (step.kind === "play_start") {
      room.isSpinning = false;
      room.phase = "playing";
      room.updatedAt = now;
      const dealer = getDealerPlayer(room);
      if (isTeamersRoom(room) && dealer && room.activePlayer === dealer.id) {
        room.pending = { at: now + 950, kind: "dealer_turn" };
      }
      continue;
    }

    if (step.kind === "next_round") {
      setupRound(room, room.round + 1, step.roundStarterId ?? room.activePlayer);
      continue;
    }

    if (step.kind === "after_eject") {
      if (room.currentIndex >= room.totalShells) {
        setupRound(room, room.round + 1, room.activePlayer);
      } else {
        room.phase = "playing";
        room.updatedAt = now;
        const dealer = getDealerPlayer(room);
        if (isTeamersRoom(room) && dealer && room.activePlayer === dealer.id) {
          room.pending = { at: now + 950, kind: "dealer_turn" };
        }
      }
      continue;
    }

    if (step.kind === "dealer_turn") {
      if (!isTeamersRoom(room) || room.phase !== "playing") continue;
      const dealer = getDealerPlayer(room);
      const humans = getHumanPlayers(room);
      if (!dealer || humans.length === 0 || room.activePlayer !== dealer.id) continue;

      const cursor = (room.teamCursor ?? 0) % humans.length;
      const rival = humans[cursor] ?? humans[0];
      const counts = getRemainingCounts(room.chambers, room.currentIndex);
      const decision = decideDealerAction({
        difficulty: room.difficulty ?? "sharp",
        dealer,
        rival,
        liveRemaining: counts.live,
        blankRemaining: counts.blank,
        knownNext: room.dealerKnownShell ?? null,
        overchargeActive: room.overcharge,
      });

      if (decision.type === "item") {
        const res = executeItemOnRoom(
          room,
          dealer,
          decision.item,
          decision.targetPlayerId ?? rival.id,
          decision.itemIndex,
          now
        );
        if (res.error) {
          // Safe fallback: shoot based on odds if item validation unexpectedly declined
          const target = counts.live >= counts.blank ? rival : dealer;
          executeShotOnRoom(room, dealer, target, now);
        } else if (res.schedulesDealerFollowup) {
          room.pending = { at: now + 950, kind: "dealer_turn" };
          room.updatedAt = now;
        }
      } else {
        const target = decision.target === "self" ? dealer : rival;
        executeShotOnRoom(room, dealer, target, now);
      }
      continue;
    }

    if (step.kind === "after_shot") {
      // Teamers alternating turn logic with shared Team HP
      if (isTeamersRoom(room)) {
        const dealer = getDealerPlayer(room);
        const humans = getHumanPlayers(room);
        const teamHp = humans[0]?.hp ?? 0;

        if (!dealer || dealer.hp <= 0) {
          room.winnerId = humans[0]?.id ?? room.hostPlayerId;
          room.status = "gameover";
          room.phase = "gameover";
          pushLog(room, "Tim Pemain", "Mengalahkan Dealer!", "system");
          room.updatedAt = now;
          continue;
        }
        if (teamHp <= 0) {
          room.winnerId = dealer.id;
          room.status = "gameover";
          room.phase = "gameover";
          pushLog(room, dealer.name, "Mengalahkan seluruh tim!", "system");
          room.updatedAt = now;
          continue;
        }

        const shooterId = step.shooterId ?? room.activePlayer;
        const shooter = room.players.find((p) => p.id === shooterId);
        // Unlock Korek Api locks after that player finishes their turn
        if (shooter && shooter.lockedSlots?.length) {
          shooter.lockedSlots = [];
        }
        const shooterIsDealer = Boolean(shooter?.isDealer);
        const keepTurn = Boolean(step.keepTurn);
        if (!keepTurn && room.pendingCompassFlip) {
          room.turnDirection = (room.turnDirection ?? 1) === 1 ? -1 : 1;
          room.pendingCompassFlip = false;
          pushLog(
            room,
            "Meja",
            `Arah giliran dibalik oleh Kompas (${room.turnDirection === -1 ? "↺ berlawanan jarum jam" : "↻ searah jarum jam"}).`,
            "item"
          );
        }
        const dir: 1 | -1 = room.turnDirection ?? 1;
        let cursor = (room.teamCursor ?? 0) % humans.length;
        let nextId: number;

        if (keepTurn) {
          nextId = shooterId;
        } else if (shooterIsDealer) {
          let candidate = humans[cursor];
          let skipGuard = 0;
          while (candidate && candidate.skipped && skipGuard < humans.length) {
            skipGuard += 1;
            candidate.skipped = false;
            setCallout(room, `${candidate.name} TER-SKIP!`, "warn");
            pushLog(room, candidate.name, "Giliran dilewati (Borgol).", "warn");
            cursor = (cursor + dir + humans.length) % humans.length;
            candidate = humans[cursor];
          }
          nextId = candidate.id;
        } else {
          cursor = (cursor + dir + humans.length) % humans.length;
          if (dealer.skipped) {
            dealer.skipped = false;
            setCallout(room, `${dealer.name} TER-SKIP!`, "warn");
            pushLog(room, dealer.name, "Giliran dilewati (Borgol).", "warn");
            nextId = humans[cursor].id;
          } else {
            nextId = dealer.id;
          }
        }
        room.teamCursor = cursor;

        if (room.currentIndex >= room.totalShells) {
          pushLog(room, "Meja", "Silinder kosong — memuat ronde baru...", "system");
          room.pending = {
            at: now + 600,
            kind: "next_round",
            roundStarterId: nextId,
          };
          room.updatedAt = now;
          continue;
        }

        room.activePlayer = nextId;
        room.phase = "playing";
        if (nextId === dealer.id) {
          room.pending = { at: now + 1000, kind: "dealer_turn" };
        }
        room.updatedAt = now;
        continue;
      }

      // Standard PvP Online logic
      const aliveIds = getAlivePlayerIds(room.players);
      if (aliveIds.length <= 1) {
        const winner = aliveIds[0] ?? room.hostPlayerId;
        room.winnerId = winner;
        room.status = "gameover";
        room.phase = "gameover";
        pushLog(
          room,
          room.players.find((p) => p.id === winner)?.name ?? "Pemain",
          "Memenangkan duel!",
          "system"
        );
        room.updatedAt = now;
        continue;
      }

      const shooterId = step.shooterId ?? room.activePlayer;
      const shooterObj = room.players.find((p) => p.id === shooterId);
      // Unlock Korek Api locks after that player finishes their turn
      if (shooterObj && shooterObj.lockedSlots?.length) {
        shooterObj.lockedSlots = [];
      }
      const keepTurn = Boolean(step.keepTurn);
      const shooterAlive = aliveIds.includes(shooterId);
      if (!keepTurn && room.pendingCompassFlip) {
        room.turnDirection = (room.turnDirection ?? 1) === 1 ? -1 : 1;
        room.pendingCompassFlip = false;
        pushLog(
          room,
          "Meja",
          `Arah giliran dibalik oleh Kompas (${room.turnDirection === -1 ? "↺ berlawanan jarum jam" : "↻ searah jarum jam"}).`,
          "item"
        );
      }
      const dir: 1 | -1 = room.turnDirection ?? 1;

      if (room.currentIndex >= room.totalShells) {
        const nextStarter =
          keepTurn && shooterAlive
            ? shooterId
            : getNextAlivePlayerId(room.players, shooterId, dir);
        pushLog(room, "Meja", "Silinder kosong — memuat ronde baru...", "system");
        room.pending = {
          at: now + 600,
          kind: "next_round",
          roundStarterId: nextStarter,
        };
        room.updatedAt = now;
        continue;
      }

      if (keepTurn && shooterAlive) {
        room.activePlayer = shooterId;
        room.phase = "playing";
        room.updatedAt = now;
        continue;
      }

      let nextId = getNextAlivePlayerId(room.players, shooterId, dir);
      let skipGuard = 0;
      while (skipGuard < room.players.length) {
        skipGuard += 1;
        const candidate = room.players.find((p) => p.id === nextId);
        if (candidate && candidate.skipped) {
          candidate.skipped = false;
          setCallout(room, `${candidate.name} TER-SKIP!`, "warn");
          pushLog(room, candidate.name, "Giliran dilewati (Borgol).", "warn");
          nextId = getNextAlivePlayerId(room.players, nextId, dir);
          continue;
        }
        break;
      }

      room.activePlayer = nextId;
      room.phase = "playing";
      room.updatedAt = now;
    }
  }
  return changed;
}

export function serializeRoom(
  room: InternalRoom,
  viewerId: number | null
): OnlineRoomSnapshot {
  const remaining = getRemainingCounts(room.chambers, room.currentIndex);
  const peekEntry =
    viewerId !== null ? room.privatePeeks[viewerId] ?? null : null;
  const walkieEntry =
    viewerId !== null ? room.privateWalkie[viewerId] ?? null : null;

  return {
    code: room.code,
    status: room.status,
    roomMode: room.roomMode ?? "pvp",
    difficulty: room.difficulty,
    teamCursor: room.teamCursor,
    isPublic: room.isPublic,
    hostPlayerId: room.hostPlayerId,
    maxPlayers: room.maxPlayers,
    maxHp: room.maxHp,
    phase: room.phase,
    round: room.round,
    players: room.players.map((p) => ({
      ...p,
      items: [...p.items],
      stats: { ...p.stats },
    })),
    activePlayer: room.activePlayer,
    totalShells: room.totalShells,
    currentIndex: room.currentIndex,
    introMeta: { ...room.introMeta },
    remaining,
    spentShells: [...room.spentShells],
    previewChambers: makeUnorderedPreviewChambers(
      room.introMeta.live,
      room.introMeta.blank
    ),
    overcharge: room.overcharge,
    knifeBonus: Boolean(room.knifeBonus),
    turnDirection: room.turnDirection ?? 1,
    pendingCompassFlip: Boolean(room.pendingCompassFlip),
    rotationDeg: room.rotationDeg,
    isSpinning: room.isSpinning,
    winnerId: room.winnerId,
    logs: [...room.logs],
    chat: [...room.chat],
    lastCallout: room.lastCallout ? { ...room.lastCallout } : null,
    lastShot: room.lastShot ? { ...room.lastShot } : null,
    lastEvent: room.lastEvent ? { ...room.lastEvent } : null,
    emotes: getActiveEmotes(room),
    myPeek: peekEntry?.shell ?? null,
    myPeekNonce: peekEntry?.nonce ?? 0,
    myWalkieIntel: walkieEntry?.intel ?? null,
    myWalkieNonce: walkieEntry?.nonce ?? 0,
    myReward:
      viewerId !== null ? room.matchRewards?.[viewerId] ?? null : null,
    updatedAt: room.updatedAt,
  };
}

interface RewardJobItem {
  playerId: number;
  userId: string;
  fallbackName: string;
  roomCode: string;
  mode: OnlineRoomMode;
  playersCount: number;
  roundReached: number;
  won: boolean;
  damageDealt: number;
  liveHitsDealt: number;
}

function collectRewardJobs(room: InternalRoom): RewardJobItem[] {
  const userIds = room.playerUserIds ?? {};
  const teamers = isTeamersRoom(room);
  const mode: OnlineRoomMode = teamers ? "teamers" : "pvp";
  const playersCount = getHumanPlayers(room).length;
  const winner = room.players.find((p) => p.id === room.winnerId);
  const humansWonTeamers = Boolean(winner && !winner.isDealer);

  const jobs: RewardJobItem[] = [];
  for (const p of room.players) {
    if (p.isDealer) continue;
    const uid = userIds[p.id];
    if (!uid) continue;
    const won = teamers ? humansWonTeamers : p.id === room.winnerId;
    jobs.push({
      playerId: p.id,
      userId: uid,
      fallbackName: p.name,
      roomCode: room.code,
      mode,
      playersCount,
      roundReached: room.round,
      won,
      damageDealt: p.stats?.damageDealt ?? 0,
      liveHitsDealt: p.stats?.liveHitsDealt ?? 0,
    });
  }
  return jobs;
}

async function processRewardJobs(code: string, jobs: RewardJobItem[]) {
  if (jobs.length === 0) return;
  const rewards: Record<number, MatchRewardSummary> = {};
  await Promise.all(
    jobs.map(async (job) => {
      try {
        const reward = await grantMatchReward({
          userId: job.userId,
          fallbackName: job.fallbackName,
          won: job.won,
          damageDealt: job.damageDealt,
          liveHitsDealt: job.liveHitsDealt,
        });
        rewards[job.playerId] = reward;
        await recordMatchHistory({
          userId: job.userId,
          roomCode: job.roomCode,
          mode: job.mode,
          won: job.won,
          playersCount: job.playersCount,
          roundReached: job.roundReached,
          damageDealt: job.damageDealt,
          liveHitsDealt: job.liveHitsDealt,
          expGained: reward.expGained,
          goldGained: reward.goldGained,
          leveledUp: reward.leveledUp,
        });
      } catch (err) {
        console.error("[account] Gagal memberi reward / riwayat match:", err);
      }
    })
  );
  if (Object.keys(rewards).length === 0) return;

  // Save granted rewards back into the room snapshot (if still in gameover) so SSE delivers myReward
  if (!hasDatabaseUrl()) {
    const store = getMemStore();
    const room = store.get(code);
    if (room && room.phase === "gameover") {
      room.matchRewards = { ...(room.matchRewards ?? {}), ...rewards };
      room.updatedAt = Date.now();
      notifyRoom(code);
    }
    return;
  }

  const client = await getDbPool().connect();
  let shouldNotify = false;
  try {
    await client.query("BEGIN");
    const res = await client.query<{ state: InternalRoom }>(
      "SELECT state FROM game_rooms WHERE code = $1 FOR UPDATE",
      [code]
    );
    const room = res.rows[0]?.state ?? null;
    if (room && room.phase === "gameover") {
      room.matchRewards = { ...(room.matchRewards ?? {}), ...rewards };
      room.updatedAt = Date.now();
      await client.query(
        `UPDATE game_rooms
            SET version = version + 1,
                state = $2::jsonb,
                updated_at = $3
          WHERE code = $1`,
        [code, JSON.stringify(room), room.updatedAt]
      );
      shouldNotify = true;
    }
    await client.query("COMMIT");
    if (shouldNotify) notifyRoom(code);
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("[account] Gagal menyimpan myReward ke room:", err);
  } finally {
    client.release();
  }
}

/** Transaction helper: locks row FOR UPDATE on Postgres or runs directly in memory */
async function withRoomTransaction<T>(
  codeRaw: string,
  fn: (
    room: InternalRoom | null
  ) =>
    | Promise<{ result: T; save?: boolean; delete?: boolean }>
    | { result: T; save?: boolean; delete?: boolean }
): Promise<T> {
  const code = codeRaw.trim().toUpperCase();

  if (!hasDatabaseUrl()) {
    const store = getMemStore();
    const room = store.get(code) ?? null;
    if (room) advancePending(room);
    const outcome = await fn(room);
    let rewardJobs: RewardJobItem[] = [];
    let shouldSave = Boolean(outcome.save);
    if (!outcome.delete && room && room.phase === "gameover" && !room.rewardsGranted) {
      room.rewardsGranted = true;
      room.matchRewards = room.matchRewards ?? {};
      room.updatedAt = Date.now();
      rewardJobs = collectRewardJobs(room);
      shouldSave = true;
    }
    if (outcome.delete) {
      store.delete(code);
      getListenerMap().delete(code);
    } else if (shouldSave && room) {
      store.set(code, room);
      notifyRoom(code);
    }
    if (rewardJobs.length > 0) {
      await processRewardJobs(code, rewardJobs);
    }
    return outcome.result;
  }

  await ensureRoomsSchema();
  const client = await getDbPool().connect();
  let shouldNotify = false;
  let rewardJobs: RewardJobItem[] = [];
  let resultValue!: T;
  try {
    await client.query("BEGIN");
    const res = await client.query<{ state: InternalRoom }>(
      "SELECT state FROM game_rooms WHERE code = $1 FOR UPDATE",
      [code]
    );
    const room = res.rows[0]?.state ?? null;
    const pendingChanged = room ? advancePending(room) : false;

    const outcome = await fn(room);
    resultValue = outcome.result;
    let rewardFlagSet = false;
    if (!outcome.delete && room && room.phase === "gameover" && !room.rewardsGranted) {
      room.rewardsGranted = true;
      room.matchRewards = room.matchRewards ?? {};
      room.updatedAt = Date.now();
      rewardJobs = collectRewardJobs(room);
      rewardFlagSet = true;
    }

    if (outcome.delete) {
      await client.query("DELETE FROM game_rooms WHERE code = $1", [code]);
      shouldNotify = true;
    } else if (room && (outcome.save || pendingChanged || rewardFlagSet)) {
      await client.query(
        `UPDATE game_rooms
           SET status = $2,
               is_public = $3,
               host_name = $4,
               player_count = $5,
               max_players = $6,
               max_hp = $7,
               pending_at = $8,
               version = version + 1,
               state = $9::jsonb,
               updated_at = $10
         WHERE code = $1`,
        [
          code,
          room.status,
          room.isPublic,
          hostDisplayName(room),
          getHumanPlayers(room).length,
          room.maxPlayers,
          room.maxHp,
          room.pending?.at ?? null,
          JSON.stringify(room),
          room.updatedAt,
        ]
      );
      shouldNotify = true;
    }

    await client.query("COMMIT");
    if (shouldNotify) notifyRoom(code);
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }

  if (rewardJobs.length > 0) {
    await processRewardJobs(code, rewardJobs);
  }
  return resultValue;
}

export async function getRoomMeta(
  codeRaw: string
): Promise<{ exists: boolean; version: number; pendingAt: number | null }> {
  const code = codeRaw.trim().toUpperCase();
  if (!hasDatabaseUrl()) {
    const room = getMemStore().get(code);
    if (!room) return { exists: false, version: 0, pendingAt: null };
    return {
      exists: true,
      version: room.updatedAt,
      pendingAt: room.pending?.at ?? null,
    };
  }
  await ensureRoomsSchema();
  const res = await getDbPool().query<{
    version: number;
    pending_at: string | null;
  }>("SELECT version, pending_at FROM game_rooms WHERE code = $1", [code]);
  if (res.rows.length === 0) {
    return { exists: false, version: 0, pendingAt: null };
  }
  const row = res.rows[0];
  return {
    exists: true,
    version: Number(row.version),
    pendingAt: row.pending_at !== null ? Number(row.pending_at) : null,
  };
}

export async function listPublicRooms(): Promise<PublicRoomListing[]> {
  await cleanupExpired();
  if (!hasDatabaseUrl()) {
    const list: PublicRoomListing[] = [];
    for (const room of getMemStore().values()) {
      const humans = getHumanPlayers(room);
      if (!room.isPublic || room.status !== "waiting") continue;
      if (humans.length >= room.maxPlayers) continue;
      list.push({
        code: room.code,
        hostName: hostDisplayName(room),
        playerCount: humans.length,
        maxPlayers: room.maxPlayers,
        maxHp: room.maxHp,
        roomMode: room.roomMode ?? "pvp",
        difficulty: room.difficulty,
        createdAt: room.createdAt,
      });
    }
    return list.sort((a, b) => b.createdAt - a.createdAt);
  }

  await ensureRoomsSchema();
  const res = await getDbPool().query<{
    code: string;
    host_name: string;
    player_count: number;
    max_players: number;
    max_hp: number;
    room_mode: string | null;
    difficulty: string | null;
    created_at: string;
  }>(
    `SELECT code,
            host_name,
            player_count,
            max_players,
            max_hp,
            state->>'roomMode' AS room_mode,
            state->>'difficulty' AS difficulty,
            created_at
       FROM game_rooms
      WHERE is_public = TRUE
        AND status = 'waiting'
        AND player_count < max_players
      ORDER BY created_at DESC
      LIMIT 30`
  );
  return res.rows.map((r) => ({
    code: r.code,
    hostName: r.host_name,
    playerCount: Number(r.player_count),
    maxPlayers: Number(r.max_players),
    maxHp: Number(r.max_hp),
    roomMode: r.room_mode === "teamers" ? "teamers" : "pvp",
    difficulty:
      r.difficulty === "rookie" ||
      r.difficulty === "sharp" ||
      r.difficulty === "high_roller"
        ? r.difficulty
        : undefined,
    createdAt: Number(r.created_at),
  }));
}

export async function listAllRoomsForAdmin() {
  await cleanupExpired();
  if (!hasDatabaseUrl()) {
    return Array.from(getMemStore().values())
      .map((r) => ({
        code: r.code,
        status: r.status,
        isPublic: r.isPublic,
        roomMode: r.roomMode ?? "pvp",
        hostName: hostDisplayName(r),
        playerCount: getHumanPlayers(r).length,
        maxPlayers: r.maxPlayers,
        maxHp: r.maxHp,
        round: r.round,
        updatedAt: r.updatedAt,
      }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }
  await ensureRoomsSchema();
  const res = await getDbPool().query<{
    code: string;
    status: string;
    is_public: boolean;
    host_name: string;
    player_count: number;
    max_players: number;
    max_hp: number;
    room_mode: string | null;
    round_num: string | null;
    updated_at: string;
  }>(
    `SELECT code,
            status,
            is_public,
            host_name,
            player_count,
            max_players,
            max_hp,
            state->>'roomMode' AS room_mode,
            state->>'round' AS round_num,
            updated_at
       FROM game_rooms
      ORDER BY updated_at DESC
      LIMIT 100`
  );
  return res.rows.map((r) => ({
    code: r.code,
    status: r.status,
    isPublic: Boolean(r.is_public),
    roomMode: r.room_mode === "teamers" ? "teamers" : "pvp",
    hostName: r.host_name,
    playerCount: Number(r.player_count),
    maxPlayers: Number(r.max_players),
    maxHp: Number(r.max_hp),
    round: Number(r.round_num ?? 1),
    updatedAt: Number(r.updated_at),
  }));
}

export async function forceDeleteRoom(
  codeRaw: string
): Promise<LeaveRoomResult> {
  return withRoomTransaction<LeaveRoomResult>(codeRaw, (room) => {
    if (!room) {
      return { result: { error: "Room tidak ditemukan.", status: 404 as const } };
    }
    return { delete: true, result: { ok: true } };
  });
}

export type SeatAuthResult =
  | RoomError
  | { playerId: number; token: string };

/** Resolve a player's seat strictly from the verified Neon Auth session userId (prevents playerId spoofing). */
export async function resolveSeatByUserId(
  codeRaw: string,
  userId: string
): Promise<SeatAuthResult> {
  return withRoomTransaction<SeatAuthResult>(codeRaw, (room) => {
    if (!room) {
      return { result: { error: "Room tidak ditemukan.", status: 404 as const } };
    }
    const entries = Object.entries(room.playerUserIds ?? {});
    const match = entries.find(([, uid]) => uid === userId);
    if (!match) {
      return {
        result: {
          error: "Akses ditolak: kamu bukan anggota room ini.",
          status: 403 as const,
        },
      };
    }
    const playerId = Number(match[0]);
    const token = room.tokens[playerId];
    if (!token || !room.players.some((p) => p.id === playerId && !p.isDealer)) {
      return {
        result: {
          error: "Akses ditolak: kursi pemain tidak aktif.",
          status: 403 as const,
        },
      };
    }
    return { result: { playerId, token } };
  });
}

export async function createRoom(params: {
  hostName: string;
  maxPlayers: number;
  maxHp: number;
  isPublic?: boolean;
  roomMode?: OnlineRoomMode;
  difficulty?: Difficulty;
  character?: CharacterId;
  ownerUserId?: string;
}) {
  await cleanupExpired();
  const cleanName = params.hostName.trim().slice(0, 18) || "Host";
  const maxPlayers = clampMaxPlayers(params.maxPlayers);
  const maxHp = clampHp(params.maxHp);
  const isPublic = params.isPublic !== false;
  const roomMode: OnlineRoomMode =
    params.roomMode === "teamers" ? "teamers" : "pvp";
  const hostCharacter: CharacterId =
    roomMode === "teamers" ? "default" : sanitizeCharacter(params.character);
  const difficulty: Difficulty =
    params.difficulty === "rookie" ||
    params.difficulty === "sharp" ||
    params.difficulty === "high_roller"
      ? params.difficulty
      : "sharp";
  const token = crypto.randomBytes(16).toString("hex");
  const now = Date.now();

  const buildRoom = (code: string): InternalRoom => ({
    code,
    status: "waiting",
    roomMode,
    difficulty: roomMode === "teamers" ? difficulty : undefined,
    teamCursor: 0,
    dealerKnownShell: null,
    isPublic,
    hostPlayerId: 0,
    hostUserId: params.ownerUserId,
    nextPlayerId: 1,
    maxPlayers,
    maxHp,
    phase: "lobby",
    round: 1,
    players: [createInitialPlayer(0, cleanName, maxHp, true, false, hostCharacter)],
    tokens: { 0: token },
    playerUserIds: params.ownerUserId ? { 0: params.ownerUserId } : {},
    activePlayer: 0,
    chambers: makeUnorderedPreviewChambers(1, 2),
    totalShells: 3,
    currentIndex: 0,
    introMeta: { live: 1, blank: 2 },
    spentShells: [],
    overcharge: false,
    knifeBonus: false,
    turnDirection: 1,
    rotationDeg: 0,
    isSpinning: false,
    winnerId: null,
    logs: [],
    chat: [],
    lastCallout: null,
    lastShot: null,
    lastEvent: null,
    emotes: {},
    privatePeeks: {},
    privateWalkie: {},
    pending: null,
    seq: 0,
    createdAt: now,
    updatedAt: now,
  });

  if (!hasDatabaseUrl()) {
    const store = getMemStore();
    let code = generateCandidateCode();
    while (store.has(code)) code = generateCandidateCode();
    const room = buildRoom(code);
    store.set(code, room);
    return { roomCode: code, playerId: 0, token, state: serializeRoom(room, 0) };
  }

  await ensureRoomsSchema();
  const pool = getDbPool();
  for (let attempt = 0; attempt < 10; attempt++) {
    const code =
      attempt < 8
        ? generateCandidateCode()
        : crypto.randomBytes(3).toString("hex").toUpperCase().slice(0, 5);
    const room = buildRoom(code);
    const ins = await pool.query(
      `INSERT INTO game_rooms (
         code, status, is_public, host_name, player_count, max_players, max_hp,
         pending_at, version, state, created_at, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,1,$9::jsonb,$10,$11)
       ON CONFLICT (code) DO NOTHING
       RETURNING code`,
      [
        code,
        room.status,
        room.isPublic,
        cleanName,
        1,
        maxPlayers,
        maxHp,
        null,
        JSON.stringify(room),
        now,
        now,
      ]
    );
    if (ins.rowCount && ins.rowCount > 0) {
      return { roomCode: code, playerId: 0, token, state: serializeRoom(room, 0) };
    }
  }
  throw new Error("Gagal membuat kode room unik.");
}

export type RoomError = { error: string; status: 400 | 403 | 404 | 409 };
export type RoomStateResult = RoomError | { state: OnlineRoomSnapshot };
export type JoinRoomResult =
  | RoomError
  | {
      roomCode: string;
      playerId: number;
      token: string;
      state: OnlineRoomSnapshot;
    };
export type LeaveRoomResult = RoomError | { ok: true };

export async function joinRoom(
  codeRaw: string,
  playerName: string,
  characterRaw?: unknown,
  userId?: string
): Promise<JoinRoomResult> {
  await cleanupExpired();
  return withRoomTransaction<JoinRoomResult>(codeRaw, (room) => {
    if (!room) {
      return { result: { error: "Room tidak ditemukan.", status: 404 as const } };
    }

    // Reconnect same authenticated user to their existing seat (prevents duplicate seats)
    if (userId && room.playerUserIds) {
      const existingEntry = Object.entries(room.playerUserIds).find(
        ([, uid]) => uid === userId
      );
      if (existingEntry) {
        const existingId = Number(existingEntry[0]);
        const existingToken = room.tokens[existingId];
        if (
          existingToken &&
          room.players.some((p) => p.id === existingId && !p.isDealer)
        ) {
          return {
            result: {
              roomCode: room.code,
              playerId: existingId,
              token: existingToken,
              state: serializeRoom(room, existingId),
            },
          };
        }
      }
    }

    if (room.status !== "waiting") {
      return {
        result: { error: "Pertandingan sudah dimulai.", status: 409 as const },
      };
    }
    const humans = getHumanPlayers(room);
    if (humans.length >= room.maxPlayers) {
      return { result: { error: "Room sudah penuh.", status: 409 as const } };
    }

    const playerId = room.nextPlayerId;
    room.nextPlayerId += 1;
    const cleanName =
      playerName.trim().slice(0, 18) || `Pemain ${humans.length + 1}`;
    const token = crypto.randomBytes(16).toString("hex");
    room.players.push(
      createInitialPlayer(
        playerId,
        cleanName,
        room.maxHp,
        false,
        false,
        isTeamersRoom(room) ? "default" : sanitizeCharacter(characterRaw)
      )
    );
    room.tokens[playerId] = token;
    if (userId) {
      if (!room.playerUserIds) room.playerUserIds = {};
      room.playerUserIds[playerId] = userId;
    }
    room.updatedAt = Date.now();
    pushLog(room, cleanName, "Bergabung ke room.", "system");

    return {
      save: true,
      result: {
        roomCode: room.code,
        playerId,
        token,
        state: serializeRoom(room, playerId),
      },
    };
  });
}

export async function getRoomState(
  codeRaw: string,
  playerId: number | null,
  token: string | null
): Promise<RoomStateResult> {
  return withRoomTransaction<RoomStateResult>(codeRaw, (room) => {
    if (!room) {
      return { result: { error: "Room tidak ditemukan.", status: 404 as const } };
    }
    const verifiedId =
      playerId !== null && token && room.tokens[playerId] === token
        ? playerId
        : null;
    return { result: { state: serializeRoom(room, verifiedId) } };
  });
}

export async function togglePlayerReady(
  codeRaw: string,
  playerId: number,
  token: string,
  ready?: boolean
): Promise<RoomStateResult> {
  return withRoomTransaction<RoomStateResult>(codeRaw, (room) => {
    if (!room) {
      return { result: { error: "Room tidak ditemukan.", status: 404 as const } };
    }
    if (room.tokens[playerId] !== token) {
      return { result: { error: "Autentikasi tidak valid.", status: 403 as const } };
    }
    if (room.status !== "waiting") {
      return {
        result: { error: "Pertandingan sudah dimulai.", status: 409 as const },
      };
    }
    const player = room.players.find((p) => p.id === playerId && !p.isDealer);
    if (!player) {
      return { result: { error: "Pemain tidak ditemukan.", status: 404 as const } };
    }
    player.ready =
      player.id === room.hostPlayerId
        ? true
        : ready !== undefined
          ? ready
          : !player.ready;
    room.updatedAt = Date.now();
    return { save: true, result: { state: serializeRoom(room, playerId) } };
  });
}

export async function leaveRoom(
  codeRaw: string,
  playerId: number,
  token: string
): Promise<LeaveRoomResult> {
  return withRoomTransaction<LeaveRoomResult>(codeRaw, (room) => {
    if (!room) return { result: { ok: true } };
    if (room.tokens[playerId] !== token) {
      return { result: { error: "Autentikasi tidak valid.", status: 403 as const } };
    }

    const idx = room.players.findIndex((p) => p.id === playerId && !p.isDealer);
    if (idx === -1) return { result: { ok: true } };
    const nextClockwiseId = getNextAlivePlayerId(room.players, playerId);
    const [removed] = room.players.splice(idx, 1);
    delete room.tokens[playerId];
    if (room.playerUserIds) delete room.playerUserIds[playerId];
    delete room.privatePeeks[playerId];
    delete room.privateWalkie[playerId];
    if (room.emotes) delete room.emotes[playerId];

    const humans = getHumanPlayers(room);
    if (humans.length === 0) {
      return { delete: true, result: { ok: true } };
    }

    if (room.hostPlayerId === playerId) {
      room.hostPlayerId = humans[0].id;
      room.hostUserId = room.playerUserIds?.[humans[0].id];
      humans[0].ready = true;
    }

    if (room.status === "playing") {
      if (isTeamersRoom(room)) {
        const dealer = getDealerPlayer(room);
        const teamHp = humans[0]?.hp ?? 0;

        // Check win/loss first so leaving during resolving never creates a zombie 0-HP match
        if (!dealer || dealer.hp <= 0) {
          room.winnerId = humans[0]?.id ?? room.hostPlayerId;
          room.status = "gameover";
          room.phase = "gameover";
          room.pending = null;
          room.isSpinning = false;
        } else if (teamHp <= 0) {
          room.winnerId = dealer.id;
          room.status = "gameover";
          room.phase = "gameover";
          room.pending = null;
          room.isSpinning = false;
        } else {
          let cursor = (room.teamCursor ?? 0) % humans.length;
          const pickNextHumanId = () => {
            let candidate = humans[cursor];
            let guard = 0;
            while (candidate && candidate.skipped && guard < humans.length) {
              guard += 1;
              candidate.skipped = false;
              setCallout(room, `${candidate.name} TER-SKIP!`, "warn");
              pushLog(room, candidate.name, "Giliran dilewati (Borgol).", "warn");
              cursor = (cursor + 1) % humans.length;
              candidate = humans[cursor];
            }
            room.teamCursor = cursor;
            return candidate.id;
          };

          room.teamCursor = cursor;
          if (
            room.pending?.kind === "after_shot" &&
            room.pending.shooterId === playerId
          ) {
            room.pending.keepTurn = false;
            room.pending.shooterId = dealer.id;
          }
          if (room.activePlayer === playerId && room.phase === "playing") {
            room.activePlayer = pickNextHumanId();
          } else if (room.activePlayer === playerId && room.phase === "resolving") {
            room.pending = null;
            room.isSpinning = false;
            const nextHumanId = pickNextHumanId();
            if (room.currentIndex >= room.totalShells) {
              setupRound(room, room.round + 1, nextHumanId);
            } else {
              room.activePlayer = nextHumanId;
              room.phase = "playing";
            }
          }
        }
      } else {
        const aliveIds = getAlivePlayerIds(room.players);
        if (aliveIds.length <= 1) {
          room.winnerId = aliveIds[0] ?? room.hostPlayerId;
          room.status = "gameover";
          room.phase = "gameover";
          room.pending = null;
          room.isSpinning = false;
        } else {
          const resolveNextActive = () => {
            let nextActive = aliveIds.includes(nextClockwiseId)
              ? nextClockwiseId
              : aliveIds[0];
            let skipGuard = 0;
            while (skipGuard < room.players.length) {
              skipGuard += 1;
              const cand = room.players.find((p) => p.id === nextActive);
              if (cand && cand.skipped) {
                cand.skipped = false;
                setCallout(room, `${cand.name} TER-SKIP!`, "warn");
                pushLog(room, cand.name, "Giliran dilewati (Borgol).", "warn");
                nextActive = getNextAlivePlayerId(room.players, nextActive);
                continue;
              }
              break;
            }
            return nextActive;
          };

          if (
            room.pending?.kind === "after_shot" &&
            room.pending.shooterId === playerId
          ) {
            room.pending.keepTurn = false;
            room.pending.shooterId = aliveIds.includes(nextClockwiseId)
              ? nextClockwiseId
              : aliveIds[0];
          }

          if (room.activePlayer === playerId && room.phase === "playing") {
            room.activePlayer = resolveNextActive();
          } else if (room.activePlayer === playerId && room.phase === "resolving") {
            room.pending = null;
            room.isSpinning = false;
            const nextActive = resolveNextActive();
            if (room.currentIndex >= room.totalShells) {
              setupRound(room, room.round + 1, nextActive);
            } else {
              room.activePlayer = nextActive;
              room.phase = "playing";
            }
          }
        }
      }
    }

    pushLog(room, removed.name, "Meninggalkan room.", "warn");
    room.updatedAt = Date.now();
    return { save: true, result: { ok: true } };
  });
}

export async function kickPlayerFromRoom(
  codeRaw: string,
  hostId: number,
  token: string,
  targetPlayerId: number
): Promise<RoomStateResult> {
  return withRoomTransaction<RoomStateResult>(codeRaw, (room) => {
    if (!room) {
      return { result: { error: "Room tidak ditemukan.", status: 404 as const } };
    }
    if (room.tokens[hostId] !== token || hostId !== room.hostPlayerId) {
      return {
        result: {
          error: "Hanya host yang dapat mengeluarkan pemain.",
          status: 403 as const,
        },
      };
    }
    if (room.status !== "waiting") {
      return {
        result: {
          error: "Tidak bisa mengeluarkan pemain saat game berlangsung.",
          status: 409 as const,
        },
      };
    }
    if (targetPlayerId === hostId) {
      return {
        result: {
          error: "Host tidak bisa mengeluarkan diri sendiri.",
          status: 400 as const,
        },
      };
    }
    const idx = room.players.findIndex(
      (p) => p.id === targetPlayerId && !p.isDealer
    );
    if (idx === -1) {
      return { result: { error: "Pemain tidak ditemukan.", status: 404 as const } };
    }
    const [removed] = room.players.splice(idx, 1);
    delete room.tokens[targetPlayerId];
    if (room.playerUserIds) delete room.playerUserIds[targetPlayerId];
    if (room.emotes) delete room.emotes[targetPlayerId];
    pushLog(room, removed.name, "Dikeluarkan oleh host.", "warn");
    room.updatedAt = Date.now();
    return { save: true, result: { state: serializeRoom(room, hostId) } };
  });
}

export async function sendRoomChat(
  codeRaw: string,
  playerId: number,
  token: string,
  textRaw: string
): Promise<RoomStateResult> {
  return withRoomTransaction<RoomStateResult>(codeRaw, (room) => {
    if (!room) {
      return { result: { error: "Room tidak ditemukan.", status: 404 as const } };
    }
    if (room.tokens[playerId] !== token) {
      return { result: { error: "Autentikasi tidak valid.", status: 403 as const } };
    }
    const sender = room.players.find((p) => p.id === playerId && !p.isDealer);
    if (!sender) {
      return { result: { error: "Pemain tidak ditemukan.", status: 404 as const } };
    }
    const text = textRaw.trim().slice(0, 140);
    if (!text) {
      return { result: { error: "Pesan kosong.", status: 400 as const } };
    }
    room.chat = [
      ...room.chat,
      {
        id: `chat-${nextSeq(room)}`,
        playerId,
        sender: sender.name,
        text,
        createdAt: Date.now(),
      },
    ].slice(-25);
    room.updatedAt = Date.now();
    return { save: true, result: { state: serializeRoom(room, playerId) } };
  });
}

export async function sendRoomEmote(
  codeRaw: string,
  playerId: number,
  token: string,
  emoteRaw: string
): Promise<RoomStateResult> {
  return withRoomTransaction<RoomStateResult>(codeRaw, (room) => {
    if (!room) {
      return { result: { error: "Room tidak ditemukan.", status: 404 as const } };
    }
    if (room.tokens[playerId] !== token) {
      return { result: { error: "Autentikasi tidak valid.", status: 403 as const } };
    }
    const sender = room.players.find((p) => p.id === playerId && !p.isDealer);
    if (!sender) {
      return { result: { error: "Pemain tidak ditemukan.", status: 404 as const } };
    }
    if (!ALL_EMOTE_IDS.includes(emoteRaw as EmoteId)) {
      return { result: { error: "Emote tidak valid.", status: 400 as const } };
    }
    if (!room.emotes) room.emotes = {};
    room.emotes[playerId] = {
      id: emoteRaw as EmoteId,
      at: Date.now(),
      nonce: nextSeq(room),
    };
    room.updatedAt = Date.now();
    return { save: true, result: { state: serializeRoom(room, playerId) } };
  });
}

export async function setPlayerCharacter(
  codeRaw: string,
  playerId: number,
  token: string,
  characterRaw: unknown
): Promise<RoomStateResult> {
  return withRoomTransaction<RoomStateResult>(codeRaw, (room) => {
    if (!room) {
      return { result: { error: "Room tidak ditemukan.", status: 404 as const } };
    }
    if (room.tokens[playerId] !== token) {
      return { result: { error: "Autentikasi tidak valid.", status: 403 as const } };
    }
    if (room.status !== "waiting") {
      return {
        result: {
          error: "Karakter tidak bisa diganti saat pertandingan berlangsung.",
          status: 409 as const,
        },
      };
    }
    if (isTeamersRoom(room)) {
      return {
        result: {
          error: "Mode Teamers hanya menggunakan karakter Default.",
          status: 400 as const,
        },
      };
    }
    if (isCharacterLocked(String(characterRaw) as CharacterId)) {
      return {
        result: {
          error: "Karakter selain Default sedang dikunci sementara.",
          status: 400 as const,
        },
      };
    }
    const player = room.players.find((p) => p.id === playerId && !p.isDealer);
    if (!player) {
      return { result: { error: "Pemain tidak ditemukan.", status: 404 as const } };
    }
    player.character = sanitizeCharacter(characterRaw);
    room.updatedAt = Date.now();
    return { save: true, result: { state: serializeRoom(room, playerId) } };
  });
}

function applyStartMatch(room: InternalRoom) {
  const teamers = isTeamersRoom(room);
  const humans = getHumanPlayers(room).map((p) => {
    const ch: CharacterId = teamers ? "default" : sanitizeCharacter(p.character);
    const created = createInitialPlayer(
      p.id,
      p.name,
      room.maxHp,
      p.id === room.hostPlayerId,
      false,
      ch
    );
    applyCharacterStartBonuses(created);
    return created;
  });
  if (teamers) {
    const diff: Difficulty = room.difficulty ?? "sharp";
    const dealerMaxHp = room.maxHp + humans.length;
    const dealer = createInitialPlayer(
      DEALER_PLAYER_ID,
      `Dealer (${DEALER_LABELS[diff]})`,
      dealerMaxHp,
      true,
      true
    );
    room.players = [...humans, dealer];
    room.teamCursor = 0;
  } else {
    room.players = humans;
  }
  room.winnerId = null;
  room.rewardsGranted = false;
  room.matchRewards = {};
  room.logs = [];
  room.lastCallout = null;
  room.lastShot = null;
  room.lastEvent = null;
  room.dealerKnownShell = null;
  room.overcharge = false;
  room.knifeBonus = false;
  room.turnDirection = 1;
  room.pendingCompassFlip = false;
  room.status = "playing";
  const starter = pickRandomStarter(room.players, teamers);
  if (teamers) {
    room.teamCursor = starter.teamCursor;
  }
  setupRound(room, 1, starter.starterId);
  pushLog(
    room,
    "Meja",
    `Giliran pertama diacak: ${starter.starterName} mulai menembak!`,
    "system"
  );
}

export async function startRoomMatch(
  codeRaw: string,
  playerId: number,
  token: string
): Promise<RoomStateResult> {
  return withRoomTransaction<RoomStateResult>(codeRaw, (room) => {
    if (!room) {
      return { result: { error: "Room tidak ditemukan.", status: 404 as const } };
    }
    if (room.tokens[playerId] !== token) {
      return { result: { error: "Autentikasi tidak valid.", status: 403 as const } };
    }
    if (playerId !== room.hostPlayerId) {
      return {
        result: {
          error: "Hanya host yang dapat memulai permainan.",
          status: 403 as const,
        },
      };
    }
    const humans = getHumanPlayers(room);
    if (humans.length < 2) {
      return {
        result: {
          error: "Minimal 2 pemain asli untuk memulai.",
          status: 400 as const,
        },
      };
    }
    if (
      room.status === "waiting" &&
      humans.some((p) => p.id !== room.hostPlayerId && !p.ready)
    ) {
      return {
        result: {
          error: "Semua pemain harus menekan Siap sebelum mulai.",
          status: 400 as const,
        },
      };
    }
    applyStartMatch(room);
    return { save: true, result: { state: serializeRoom(room, playerId) } };
  });
}

export type OnlineActionBody =
  | { type: "skip_intro" }
  | { type: "rematch" }
  | { type: "shoot"; targetPlayerId: number }
  | {
      type: "use_item";
      item: ItemId;
      targetPlayerId?: number;
      itemIndex?: number;
      slotIndex?: number;
    };

export async function performRoomAction(
  codeRaw: string,
  playerId: number,
  token: string,
  action: OnlineActionBody
): Promise<RoomStateResult> {
  return withRoomTransaction<RoomStateResult>(codeRaw, (room) => {
    if (!room) {
      return { result: { error: "Room tidak ditemukan.", status: 404 as const } };
    }
    if (room.tokens[playerId] !== token) {
      return { result: { error: "Autentikasi tidak valid.", status: 403 as const } };
    }

    if (action.type === "rematch") {
      if (room.status !== "gameover") {
        return {
          result: { error: "Permainan belum berakhir.", status: 400 as const },
        };
      }
      if (playerId !== room.hostPlayerId) {
        return {
          result: {
            error: "Hanya host yang dapat memulai rematch.",
            status: 403 as const,
          },
        };
      }
      applyStartMatch(room);
      return { save: true, result: { state: serializeRoom(room, playerId) } };
    }

    if (action.type === "skip_intro") {
      if (playerId !== room.hostPlayerId) {
        return {
          result: {
            error: "Hanya host yang dapat memutar silinder lebih awal.",
            status: 403 as const,
          },
        };
      }
      if (room.phase === "round_intro" && !room.isSpinning) {
        room.isSpinning = true;
        room.rotationDeg = Math.ceil(room.rotationDeg / 360) * 360 + 720;
        setSoundEvent(room, "spin");
        room.pending = { at: Date.now() + 1000, kind: "play_start" };
        room.updatedAt = Date.now();
        return { save: true, result: { state: serializeRoom(room, playerId) } };
      }
      return { result: { state: serializeRoom(room, playerId) } };
    }

    if (room.phase !== "playing") {
      return {
        result: {
          error: "Belum bisa mengambil aksi saat ini.",
          status: 409 as const,
        },
      };
    }
    if (room.activePlayer !== playerId) {
      return { result: { error: "Bukan giliran kamu.", status: 403 as const } };
    }

    const actor = room.players.find((p) => p.id === playerId && !p.isDealer);
    if (!actor || actor.hp <= 0 || actor.eliminated) {
      return { result: { error: "Pemain tidak aktif.", status: 400 as const } };
    }

    const now = Date.now();
    if (action.type === "shoot") {
      const target = room.players.find((p) => p.id === action.targetPlayerId);
      if (!target || target.hp <= 0 || target.eliminated) {
        return { result: { error: "Target tidak valid.", status: 400 as const } };
      }
      if (isTeamersRoom(room) && target.id !== actor.id && !target.isDealer) {
        return {
          result: {
            error: "Di Mode Teamers, hanya bisa menembak Dealer atau uji diri.",
            status: 400 as const,
          },
        };
      }
      const err = executeShotOnRoom(room, actor, target, now);
      if (err) return { result: { error: err, status: 400 as const } };
      return { save: true, result: { state: serializeRoom(room, playerId) } };
    }

    const itemRes = executeItemOnRoom(
      room,
      actor,
      action.item,
      action.targetPlayerId,
      action.itemIndex,
      now,
      action.slotIndex
    );
    if (itemRes.error) {
      return { result: { error: itemRes.error, status: 400 as const } };
    }
    room.updatedAt = now;
    return { save: true, result: { state: serializeRoom(room, playerId) } };
  });
}
