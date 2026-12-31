import crypto from "crypto";
import {
  createInitialPlayer,
  dealItems,
  generateRoundCylinder,
  getAlivePlayerIds,
  getNextAlivePlayerId,
  getRemainingCounts,
  isItemDisabledForPlayer,
  ITEM_DEFS,
  makeUnorderedPreviewChambers,
  MAX_HP,
  MIN_HP,
  pickRandomRemainingShell,
  respinRemaining,
} from "./engine";
import type {
  CalloutState,
  ChamberState,
  GamePhase,
  ItemId,
  LogEntry,
  OnlineRoomSnapshot,
  PlayerState,
  Shell,
  ShotVisual,
  WalkieIntel,
} from "./types";

const ROOM_TTL_MS = 2 * 60 * 60 * 1000;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

interface PendingTransition {
  at: number;
  kind: "spin_start" | "play_start" | "after_shot" | "after_eject" | "next_round";
  shooterId?: number;
  keepTurn?: boolean;
  roundStarterId?: number;
}

interface InternalRoom {
  code: string;
  status: "waiting" | "playing" | "gameover";
  hostPlayerId: number;
  maxPlayers: number;
  maxHp: number;
  phase: GamePhase;
  round: number;
  players: PlayerState[];
  tokens: Record<number, string>;
  activePlayer: number;
  chambers: ChamberState[];
  totalShells: number;
  currentIndex: number;
  introMeta: { live: number; blank: number };
  spentShells: Shell[];
  overcharge: boolean;
  rotationDeg: number;
  isSpinning: boolean;
  winnerId: number | null;
  logs: LogEntry[];
  lastCallout: CalloutState | null;
  lastShot: ShotVisual | null;
  privatePeeks: Record<number, Shell | null>;
  privateWalkie: Record<number, WalkieIntel | null>;
  pending: PendingTransition | null;
  seq: number;
  updatedAt: number;
}

type GlobalWithStore = typeof globalThis & {
  __gunRouletteRooms?: Map<string, InternalRoom>;
};

function getStore(): Map<string, InternalRoom> {
  const g = globalThis as GlobalWithStore;
  if (!g.__gunRouletteRooms) {
    g.__gunRouletteRooms = new Map();
  }
  return g.__gunRouletteRooms;
}

function cleanupExpired() {
  const store = getStore();
  const now = Date.now();
  for (const [code, room] of store.entries()) {
    if (now - room.updatedAt > ROOM_TTL_MS) {
      store.delete(code);
    }
  }
}

function generateCode(): string {
  const store = getStore();
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = "";
    for (let i = 0; i < 5; i++) {
      code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    if (!store.has(code)) return code;
  }
  return crypto.randomBytes(3).toString("hex").toUpperCase().slice(0, 5);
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
  room.logs = [entry, ...room.logs].slice(0, 8);
}

function setCallout(
  room: InternalRoom,
  text: string,
  tone: CalloutState["tone"]
) {
  room.lastCallout = { text, tone, nonce: nextSeq(room) };
}

function clearPrivateIntel(room: InternalRoom) {
  room.privatePeeks = {};
  room.privateWalkie = {};
}

function clampHp(hp: number): number {
  return Math.max(MIN_HP, Math.min(MAX_HP, Math.round(hp || 4)));
}

function clampMaxPlayers(n: number): number {
  return Math.max(2, Math.min(4, Math.round(n || 2)));
}

function setupRound(room: InternalRoom, roundNum: number, starterId: number) {
  const generated = generateRoundCylinder(roundNum, room.players.length);
  room.round = roundNum;
  room.chambers = generated.chambers;
  room.totalShells = generated.totalShells;
  room.currentIndex = 0;
  room.spentShells = [];
  room.overcharge = false;
  room.introMeta = { live: generated.liveCount, blank: generated.blankCount };
  room.rotationDeg = 0;
  room.isSpinning = false;
  room.phase = "round_intro";
  clearPrivateIntel(room);

  room.players = room.players.map((p) => {
    if (p.hp <= 0 || p.eliminated) return { ...p, skipped: false };
    return {
      ...p,
      skipped: false,
      items: dealItems(p.items, room.players.length, 2),
    };
  });

  const aliveIds = getAlivePlayerIds(room.players);
  room.activePlayer = aliveIds.includes(starterId)
    ? starterId
    : aliveIds[0] ?? 0;

  pushLog(
    room,
    "Meja",
    `Ronde ${roundNum}: ${generated.liveCount} LIVE · ${generated.blankCount} BLANK dimuat (+2 item).`,
    "system"
  );

  room.pending = {
    at: Date.now() + 1850,
    kind: "spin_start",
  };
  room.updatedAt = Date.now();
}

function advancePending(room: InternalRoom) {
  const now = Date.now();
  let guard = 0;
  while (room.pending && now >= room.pending.at && guard < 5) {
    guard += 1;
    const step = room.pending;
    room.pending = null;

    if (step.kind === "spin_start") {
      room.isSpinning = true;
      room.rotationDeg = 720;
      room.pending = { at: now + 1050, kind: "play_start" };
      room.updatedAt = now;
      continue;
    }

    if (step.kind === "play_start") {
      room.isSpinning = false;
      room.phase = "playing";
      room.updatedAt = now;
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
      }
      continue;
    }

    if (step.kind === "after_shot") {
      const aliveIds = getAlivePlayerIds(room.players);
      if (aliveIds.length <= 1) {
        const winner = aliveIds[0] ?? 0;
        room.winnerId = winner;
        room.status = "gameover";
        room.phase = "gameover";
        pushLog(
          room,
          room.players[winner]?.name ?? "Pemain",
          "Memenangkan duel!",
          "system"
        );
        room.updatedAt = now;
        continue;
      }

      const shooterId = step.shooterId ?? room.activePlayer;
      const keepTurn = Boolean(step.keepTurn);
      const shooterAlive = aliveIds.includes(shooterId);

      if (room.currentIndex >= room.totalShells) {
        const nextStarter =
          keepTurn && shooterAlive
            ? shooterId
            : getNextAlivePlayerId(room.players, shooterId);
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

      // Advance clockwise, respecting Tuas (skipped)
      let nextId = getNextAlivePlayerId(room.players, shooterId);
      let skipGuard = 0;
      while (skipGuard < room.players.length) {
        skipGuard += 1;
        const candidate = room.players.find((p) => p.id === nextId);
        if (candidate && candidate.skipped) {
          candidate.skipped = false;
          setCallout(room, `${candidate.name} TER-SKIP!`, "warn");
          pushLog(
            room,
            candidate.name,
            "Giliran dilewati (Tuas).",
            "warn"
          );
          nextId = getNextAlivePlayerId(room.players, nextId);
          continue;
        }
        break;
      }

      room.activePlayer = nextId;
      room.phase = "playing";
      room.updatedAt = now;
    }
  }
}

export function serializeRoom(
  room: InternalRoom,
  viewerId: number | null
): OnlineRoomSnapshot {
  const remaining = getRemainingCounts(room.chambers, room.currentIndex);
  const myPeek =
    viewerId !== null ? room.privatePeeks[viewerId] ?? null : null;
  const myWalkieIntel =
    viewerId !== null ? room.privateWalkie[viewerId] ?? null : null;

  return {
    code: room.code,
    status: room.status,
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
    rotationDeg: room.rotationDeg,
    isSpinning: room.isSpinning,
    winnerId: room.winnerId,
    logs: [...room.logs],
    lastCallout: room.lastCallout ? { ...room.lastCallout } : null,
    lastShot: room.lastShot ? { ...room.lastShot } : null,
    myPeek,
    myWalkieIntel,
    updatedAt: room.updatedAt,
  };
}

export function createRoom(params: {
  hostName: string;
  maxPlayers: number;
  maxHp: number;
}) {
  cleanupExpired();
  const code = generateCode();
  const cleanName = params.hostName.trim().slice(0, 18) || "Host";
  const maxPlayers = clampMaxPlayers(params.maxPlayers);
  const maxHp = clampHp(params.maxHp);
  const token = crypto.randomBytes(16).toString("hex");

  const host = createInitialPlayer(0, cleanName, false, maxHp);

  const room: InternalRoom = {
    code,
    status: "waiting",
    hostPlayerId: 0,
    maxPlayers,
    maxHp,
    phase: "lobby",
    round: 1,
    players: [host],
    tokens: { 0: token },
    activePlayer: 0,
    chambers: makeUnorderedPreviewChambers(1, 2),
    totalShells: 3,
    currentIndex: 0,
    introMeta: { live: 1, blank: 2 },
    spentShells: [],
    overcharge: false,
    rotationDeg: 0,
    isSpinning: false,
    winnerId: null,
    logs: [],
    lastCallout: null,
    lastShot: null,
    privatePeeks: {},
    privateWalkie: {},
    pending: null,
    seq: 0,
    updatedAt: Date.now(),
  };

  getStore().set(code, room);
  return {
    roomCode: code,
    playerId: 0,
    token,
    state: serializeRoom(room, 0),
  };
}

export function joinRoom(codeRaw: string, playerName: string) {
  cleanupExpired();
  const code = codeRaw.trim().toUpperCase();
  const room = getStore().get(code);
  if (!room) return { error: "Room tidak ditemukan.", status: 404 as const };
  if (room.status !== "waiting") {
    return { error: "Pertandingan sudah dimulai.", status: 409 as const };
  }
  if (room.players.length >= room.maxPlayers) {
    return { error: "Room sudah penuh.", status: 409 as const };
  }

  const playerId = room.players.length;
  const cleanName = playerName.trim().slice(0, 18) || `Pemain ${playerId + 1}`;
  const token = crypto.randomBytes(16).toString("hex");
  room.players.push(createInitialPlayer(playerId, cleanName, false, room.maxHp));
  room.tokens[playerId] = token;
  room.updatedAt = Date.now();
  pushLog(room, cleanName, "Bergabung ke room.", "system");

  return {
    roomCode: code,
    playerId,
    token,
    state: serializeRoom(room, playerId),
  };
}

export function getRoomState(
  codeRaw: string,
  playerId: number | null,
  token: string | null
) {
  cleanupExpired();
  const code = codeRaw.trim().toUpperCase();
  const room = getStore().get(code);
  if (!room) return { error: "Room tidak ditemukan.", status: 404 as const };

  advancePending(room);

  const verifiedId =
    playerId !== null && token && room.tokens[playerId] === token
      ? playerId
      : null;

  return {
    state: serializeRoom(room, verifiedId),
  };
}

export function startRoomMatch(
  codeRaw: string,
  playerId: number,
  token: string
) {
  const code = codeRaw.trim().toUpperCase();
  const room = getStore().get(code);
  if (!room) return { error: "Room tidak ditemukan.", status: 404 as const };
  if (room.tokens[playerId] !== token) {
    return { error: "Autentikasi tidak valid.", status: 403 as const };
  }
  if (playerId !== room.hostPlayerId) {
    return { error: "Hanya host yang dapat memulai permainan.", status: 403 as const };
  }
  if (room.players.length < 2) {
    return { error: "Minimal 2 pemain untuk memulai.", status: 400 as const };
  }

  room.players = room.players.map((p) =>
    createInitialPlayer(p.id, p.name, false, room.maxHp)
  );
  room.winnerId = null;
  room.logs = [];
  room.lastCallout = null;
  room.lastShot = null;
  room.status = "playing";

  setupRound(room, 1, 0);

  return { state: serializeRoom(room, playerId) };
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
    };

export function performRoomAction(
  codeRaw: string,
  playerId: number,
  token: string,
  action: OnlineActionBody
) {
  const code = codeRaw.trim().toUpperCase();
  const room = getStore().get(code);
  if (!room) return { error: "Room tidak ditemukan.", status: 404 as const };
  if (room.tokens[playerId] !== token) {
    return { error: "Autentikasi tidak valid.", status: 403 as const };
  }

  advancePending(room);

  if (action.type === "rematch") {
    if (room.status !== "gameover") {
      return { error: "Permainan belum berakhir.", status: 400 as const };
    }
    if (playerId !== room.hostPlayerId) {
      return { error: "Hanya host yang dapat memulai rematch.", status: 403 as const };
    }
    return startRoomMatch(code, playerId, token);
  }

  if (action.type === "skip_intro") {
    if (room.phase === "round_intro" && !room.isSpinning) {
      room.isSpinning = true;
      room.rotationDeg = 720;
      room.pending = { at: Date.now() + 1000, kind: "play_start" };
      room.updatedAt = Date.now();
    }
    return { state: serializeRoom(room, playerId) };
  }

  if (room.phase !== "playing") {
    return { error: "Belum bisa mengambil aksi saat ini.", status: 409 as const };
  }
  if (room.activePlayer !== playerId) {
    return { error: "Bukan giliran kamu.", status: 403 as const };
  }

  const actor = room.players.find((p) => p.id === playerId);
  if (!actor || actor.hp <= 0 || actor.eliminated) {
    return { error: "Pemain tidak aktif.", status: 400 as const };
  }

  if (action.type === "shoot") {
    const target = room.players.find((p) => p.id === action.targetPlayerId);
    if (!target || target.hp <= 0 || target.eliminated) {
      return { error: "Target tidak valid.", status: 400 as const };
    }
    const shell = room.chambers[room.currentIndex];
    if (shell !== "live" && shell !== "blank") {
      return { error: "Silinder kosong.", status: 400 as const };
    }

    const isSelf = target.id === actor.id;
    const dmg = shell === "live" ? (room.overcharge ? 2 : 1) : 0;

    actor.stats.shotsFired += 1;
    clearPrivateIntel(room);

    if (shell === "live") {
      target.hp = Math.max(0, target.hp - dmg);
      if (target.hp === 0) target.eliminated = true;
      if (!isSelf) {
        actor.stats.liveHitsDealt += 1;
        actor.stats.damageDealt += dmg;
      }
      setCallout(
        room,
        room.overcharge ? `LIVE! −${dmg} HP (2×)` : `LIVE! −${dmg} HP`,
        "live"
      );
      pushLog(
        room,
        actor.name,
        isSelf
          ? `Menguji diri sendiri → LIVE (−${dmg} HP).`
          : `Menembak ${target.name} → LIVE (−${dmg} HP).`,
        "live"
      );
    } else {
      if (isSelf) actor.stats.blanksSurvived += 1;
      setCallout(room, isSelf ? "BLANK! +1 GILIRAN" : "BLANK!", "blank");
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
    room.spentShells.push(shell);
    room.currentIndex += 1;
    room.rotationDeg -= 60;
    room.phase = "resolving";
    room.pending = {
      at: Date.now() + 950,
      kind: "after_shot",
      shooterId: actor.id,
      keepTurn: isSelf && shell === "blank",
    };
    room.updatedAt = Date.now();
    return { state: serializeRoom(room, playerId) };
  }

  // Use item
  const item = action.item;
  const idxInHand = actor.items.indexOf(item);
  if (idxInHand === -1) {
    return { error: "Item tidak dimiliki.", status: 400 as const };
  }
  const remaining = getRemainingCounts(room.chambers, room.currentIndex);
  if (
    isItemDisabledForPlayer({
      item,
      actor,
      players: room.players,
      overcharge: room.overcharge,
      remainingTotal: remaining.total,
    })
  ) {
    return { error: `${ITEM_DEFS[item].name} tidak bisa dipakai sekarang.`, status: 400 as const };
  }

  actor.items.splice(idxInHand, 1);
  actor.stats.itemsUsed += 1;

  if (item === "knife") {
    room.overcharge = true;
    setCallout(room, "PISAU! 2× DMG", "item");
    pushLog(room, actor.name, "Memakai Pisau (tembakan LIVE berikutnya 2 DMG).", "item");
  } else if (item === "magnifier") {
    const shell = room.chambers[room.currentIndex];
    if (shell === "live" || shell === "blank") {
      room.privatePeeks[actor.id] = shell;
      setCallout(room, `${actor.name} memakai Kaca Pembesar`, "item");
      pushLog(room, actor.name, "Melihat isi peluru saat ini (Kaca Pembesar).", "item");
    }
  } else if (item === "soda") {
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
      setCallout(
        room,
        `DIBUANG: ${popped === "live" ? "LIVE" : "BLANK"}`,
        popped
      );
      pushLog(
        room,
        actor.name,
        `Minum Soda → mengeluarkan ${popped.toUpperCase()}.`,
        popped
      );
      room.phase = "resolving";
      room.pending = { at: Date.now() + 800, kind: "after_eject" };
    }
  } else if (item === "gloves") {
    const victim = room.players.find(
      (p) =>
        p.id === action.targetPlayerId &&
        p.id !== actor.id &&
        p.hp > 0 &&
        !p.eliminated &&
        p.items.some((it) => it !== "gloves")
    );
    if (!victim) {
      // Restore item if invalid target
      actor.items.splice(idxInHand, 0, item);
      actor.stats.itemsUsed -= 1;
      return {
        error: "Pilih pemain lain yang punya alat (selain Sarung Tangan).",
        status: 400 as const,
      };
    }
    const stealIdx =
      action.itemIndex !== undefined &&
      action.itemIndex >= 0 &&
      action.itemIndex < victim.items.length
        ? action.itemIndex
        : victim.items.findIndex((it) => it !== "gloves");
    if (stealIdx === -1 || victim.items[stealIdx] === "gloves") {
      actor.items.splice(idxInHand, 0, item);
      actor.stats.itemsUsed -= 1;
      return {
        error: "Tidak bisa mengambil Sarung Tangan milik pemain lain.",
        status: 400 as const,
      };
    }
    const [stolen] = victim.items.splice(stealIdx, 1);
    actor.items.push(stolen);
    actor.stats.itemsStolen += 1;
    setCallout(room, `AMBIL ${ITEM_DEFS[stolen].name.toUpperCase()}!`, "item");
    pushLog(
      room,
      actor.name,
      `Memakai Sarung Tangan → mengambil ${ITEM_DEFS[stolen].name} dari ${victim.name}.`,
      "item"
    );
  } else if (item === "medicine") {
    actor.hp = Math.min(actor.maxHp, actor.hp + 1);
    setCallout(room, `${actor.name} +1 HP`, "item");
    pushLog(room, actor.name, "Memakai Obat (+1 HP).", "item");
  } else if (item === "lever") {
    const nextId = getNextAlivePlayerId(room.players, actor.id);
    const nextPlayer = room.players.find((p) => p.id === nextId);
    if (nextPlayer && nextPlayer.id !== actor.id) {
      nextPlayer.skipped = true;
      setCallout(room, `${nextPlayer.name} DI-SKIP!`, "warn");
      pushLog(
        room,
        actor.name,
        `Menarik Tuas → giliran ${nextPlayer.name} akan dilewati.`,
        "warn"
      );
    }
  } else if (item === "pocket_watch") {
    room.chambers = respinRemaining(
      room.chambers,
      room.currentIndex,
      room.totalShells
    );
    clearPrivateIntel(room);
    room.phase = "resolving";
    room.isSpinning = true;
    room.rotationDeg -= 720;
    setCallout(room, "JAM SAKU! PELURU DIACAK", "item");
    pushLog(room, actor.name, "Memakai Jam Saku (isi peluru diacak ulang).", "item");
    room.pending = { at: Date.now() + 1050, kind: "play_start" };
  } else if (item === "walkie_talkie") {
    const intel = pickRandomRemainingShell(
      room.chambers,
      room.currentIndex,
      room.totalShells
    );
    if (intel) {
      room.privateWalkie[actor.id] = intel;
      setCallout(room, `${actor.name} memakai Walkie Talkie`, "item");
      pushLog(
        room,
        actor.name,
        "Menyadap 1 isi peluru acak (Walkie Talkie).",
        "item"
      );
    }
  }

  room.updatedAt = Date.now();
  return { state: serializeRoom(room, playerId) };
}
