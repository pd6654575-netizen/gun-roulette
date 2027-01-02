import type {
  ChamberState,
  Difficulty,
  EmoteDef,
  EmoteId,
  ItemDef,
  ItemId,
  PlayerState,
  Shell,
  WalkieIntel,
} from "./types";

export const EMOTE_TTL_MS = 6000;

export const EMOTE_DEFS: Record<EmoteId, EmoteDef> = {
  angry: { id: "angry", emoji: "😠", label: "Marah" },
  happy: { id: "happy", emoji: "😄", label: "Senang" },
  sad: { id: "sad", emoji: "😢", label: "Sedih" },
  smile: { id: "smile", emoji: "😊", label: "Tersenyum" },
};

export const ALL_EMOTE_IDS: EmoteId[] = ["angry", "happy", "sad", "smile"];

export const CYLINDER_SIZE = 6;
export const MAX_ITEMS = 8;
export const MIN_HP = 3;
export const MAX_HP = 6;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;

export const ITEM_DEFS: Record<ItemId, ItemDef> = {
  knife: {
    id: "knife",
    name: "Pisau",
    shortLabel: "2× DMG",
    description:
      "Memberikan 2× damage pada tembakan LIVE berikutnya (tidak bisa ditimpa 2× selama masih aktif).",
  },
  magnifier: {
    id: "magnifier",
    name: "Kaca Pembesar",
    shortLabel: "Lihat",
    description: "Melihat diam-diam isi peluru pada slot saat ini.",
  },
  soda: {
    id: "soda",
    name: "Minum Soda",
    shortLabel: "Buang",
    description: "Mengeluarkan peluru saat ini tanpa ditembakkan.",
  },
  gloves: {
    id: "gloves",
    name: "Sarung Tangan",
    shortLabel: "Ambil",
    description:
      "Mengambil 1 alat milik pemain lain yang masih aktif (tidak bisa mengambil Sarung Tangan).",
  },
  medicine: {
    id: "medicine",
    name: "Obat",
    shortLabel: "+1 HP",
    description: "Menyembuhkan 1 HP (tidak melebihi HP maksimum).",
  },
  lever: {
    id: "lever",
    name: "Tuas",
    shortLabel: "Balik",
    description:
      "Mengubah semua peluru kosong (BLANK) menjadi peluru isi (LIVE), dan semua peluru isi (LIVE) menjadi peluru kosong (BLANK).",
  },
  pocket_watch: {
    id: "pocket_watch",
    name: "Jam Saku",
    shortLabel: "Acak",
    description: "Mengacak ulang isi peluru yang masih tersisa di silinder.",
  },
  walkie_talkie: {
    id: "walkie_talkie",
    name: "Walkie Talkie",
    shortLabel: "Sinyal",
    description:
      "Mengetahui 1 isi peluru secara acak beserta urutan slotnya.",
  },
  handcuffs: {
    id: "handcuffs",
    name: "Borgol",
    shortLabel: "Kunci",
    description:
      "Mengunci 1 pemain lain sehingga melewatkan 1 giliran berikutnya (peluang muncul 10% per item).",
  },
  lighter: {
    id: "lighter",
    name: "Korek Api",
    shortLabel: "Kunci Slot",
    description:
      "Mengunci 1 slot item lawan secara acak sehingga tidak dapat digunakan sementara (terbuka setelah giliran lawan berakhir).",
  },
  bell: {
    id: "bell",
    name: "Lonceng Bel",
    shortLabel: "Lewati",
    description:
      "Melewati giliranmu sendiri tanpa menembak sama sekali, lalu meneruskan giliran ke pemain selanjutnya.",
  },
  sunglasses: {
    id: "sunglasses",
    name: "Kacamata Hitam",
    shortLabel: "+1 Peluru",
    description:
      "Menambahkan 1 peluru acak (LIVE atau BLANK) ke silinder lalu memutar silinder secara acak (jika masih ada ruang < 6).",
  },
  compass: {
    id: "compass",
    name: "Kompas",
    shortLabel: "Arah",
    description:
      "Membalik arah urutan giliran pemain di meja setelah giliran pengguna (tersedia saat 3–6 pemain).",
    minPlayers: 3,
    maxPlayers: 6,
  },
  mirror: {
    id: "mirror",
    name: "Mirror",
    shortLabel: "Salin",
    description:
      "Menyalin 1 item lain yang sedang kamu miliki saat ini (tidak dapat menyalin Mirror).",
  },
  vest: {
    id: "vest",
    name: "Rompi",
    shortLabel: "Tameng",
    description:
      "Menahan 1 damage dari tembakan LIVE berikutnya (tidak bisa ditimpa selama masih aktif).",
  },
};

export const HANDCUFFS_DROP_CHANCE = 0.1;

export const ALL_ITEM_IDS: ItemId[] = [
  "knife",
  "magnifier",
  "soda",
  "gloves",
  "medicine",
  "lever",
  "pocket_watch",
  "walkie_talkie",
  "handcuffs",
  "lighter",
  "bell",
  "sunglasses",
  "compass",
  "mirror",
  "vest",
];

export function getAvailableItemPool(playerCount: number): ItemId[] {
  return ALL_ITEM_IDS.filter((id) => {
    const def = ITEM_DEFS[id];
    if (def.minPlayers !== undefined && playerCount < def.minPlayers) return false;
    if (def.maxPlayers !== undefined && playerCount > def.maxPlayers) return false;
    return true;
  });
}

export function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function generateRoundCylinder(
  _round?: number,
  _playerCount?: number
): {
  chambers: ChamberState[];
  totalShells: number;
  liveCount: number;
  blankCount: number;
} {
  // Fully random cylinder size (1..6) and fully random shell contents (LIVE or BLANK) from round 1 to end
  const totalShells = Math.floor(Math.random() * CYLINDER_SIZE) + 1;
  const loaded: Shell[] = [];
  let liveCount = 0;
  let blankCount = 0;
  for (let i = 0; i < totalShells; i++) {
    const shell: Shell = Math.random() < 0.5 ? "live" : "blank";
    loaded.push(shell);
    if (shell === "live") liveCount += 1;
    else blankCount += 1;
  }

  const chambers: ChamberState[] = [...loaded];
  while (chambers.length < CYLINDER_SIZE) {
    chambers.push("empty");
  }

  return {
    chambers,
    totalShells,
    liveCount,
    blankCount,
  };
}

/** Add 1 random shell (LIVE/BLANK) to remaining cylinder and shuffle all active chambers into slots 0..N-1 */
export function addRandomShellAndSpin(
  chambers: ChamberState[],
  currentIndex: number,
  totalShells: number
): {
  chambers: ChamberState[];
  totalShells: number;
  addedShell: Shell;
} | null {
  const active = chambers
    .slice(currentIndex, totalShells)
    .filter((c): c is Shell => c !== "empty");
  if (active.length >= CYLINDER_SIZE) return null;
  const addedShell: Shell = Math.random() < 0.5 ? "live" : "blank";
  const nextActive = shuffle([...active, addedShell]);
  const nextChambers: ChamberState[] = [...nextActive];
  while (nextChambers.length < CYLINDER_SIZE) {
    nextChambers.push("empty");
  }
  return {
    chambers: nextChambers,
    totalShells: nextActive.length,
    addedShell,
  };
}

/** Remove an item from a player's hand and shift any lockedSlots indices cleanly */
export function removeItemAtIndex(player: PlayerState, idx: number): ItemId | null {
  if (idx < 0 || idx >= player.items.length) return null;
  const [removed] = player.items.splice(idx, 1);
  if (player.lockedSlots && player.lockedSlots.length > 0) {
    player.lockedSlots = player.lockedSlots
      .filter((s) => s !== idx)
      .map((s) => (s > idx ? s - 1 : s));
  }
  return removed;
}

export function makeUnorderedPreviewChambers(
  liveCount: number,
  blankCount: number
): ChamberState[] {
  const arr: ChamberState[] = [
    ...Array<Shell>(liveCount).fill("live"),
    ...Array<Shell>(blankCount).fill("blank"),
  ];
  while (arr.length < CYLINDER_SIZE) arr.push("empty");
  return arr;
}

export function dealItems(
  existing: ItemId[],
  playerCount: number,
  count = 2
): ItemId[] {
  const pool = getAvailableItemPool(playerCount).filter(
    (id) => id !== "handcuffs"
  );
  const next = [...existing];
  for (let i = 0; i < count; i++) {
    if (next.length >= MAX_ITEMS) break;
    // Borgol has an exact 10% drop rate per item dealt
    const item =
      Math.random() < HANDCUFFS_DROP_CHANCE
        ? "handcuffs"
        : pool[Math.floor(Math.random() * pool.length)];
    next.push(item);
  }
  return next;
}

export function getRemainingCounts(
  chambers: ChamberState[],
  currentIndex: number
): { live: number; blank: number; total: number; livePct: number } {
  let live = 0;
  let blank = 0;
  for (let i = currentIndex; i < chambers.length; i++) {
    const c = chambers[i];
    if (c === "live") live++;
    else if (c === "blank") blank++;
  }
  const total = live + blank;
  const livePct = total > 0 ? Math.round((live / total) * 100) : 0;
  return { live, blank, total, livePct };
}

export function invertRemainingShells(
  chambers: ChamberState[],
  currentIndex: number,
  totalShells: number
): ChamberState[] {
  return chambers.map((c, i) => {
    if (i < currentIndex || i >= totalShells) return c;
    if (c === "live") return "blank";
    if (c === "blank") return "live";
    return c;
  });
}

export function respinRemaining(
  chambers: ChamberState[],
  currentIndex: number,
  totalShells: number
): ChamberState[] {
  const prefix = chambers.slice(0, currentIndex);
  const active = chambers
    .slice(currentIndex, totalShells)
    .filter((c): c is Shell => c !== "empty");
  const shuffled = shuffle(active);
  const result: ChamberState[] = [...prefix, ...shuffled];
  while (result.length < CYLINDER_SIZE) {
    result.push("empty");
  }
  return result;
}

export function pickRandomRemainingShell(
  chambers: ChamberState[],
  currentIndex: number,
  totalShells: number
): WalkieIntel | null {
  const indices: number[] = [];
  for (let i = currentIndex; i < totalShells; i++) {
    const c = chambers[i];
    if (c === "live" || c === "blank") {
      indices.push(i);
    }
  }
  if (indices.length === 0) return null;
  const chamberIndex = indices[Math.floor(Math.random() * indices.length)];
  const shell = chambers[chamberIndex];
  if (shell !== "live" && shell !== "blank") return null;
  return {
    chamberIndex,
    relativeSlot: chamberIndex - currentIndex + 1,
    shell,
  };
}

export function createInitialPlayer(
  id: number,
  name: string,
  maxHp: number,
  ready = false,
  isDealer = false
): PlayerState {
  return {
    id,
    name,
    hp: maxHp,
    maxHp,
    items: [],
    lockedSlots: [],
    vestActive: false,
    skipped: false,
    eliminated: false,
    ready,
    isDealer,
    stats: {
      shotsFired: 0,
      liveHitsDealt: 0,
      blanksSurvived: 0,
      damageDealt: 0,
      itemsUsed: 0,
      itemsStolen: 0,
    },
  };
}

export function getAlivePlayerIds(players: PlayerState[]): number[] {
  return players.filter((p) => p.hp > 0 && !p.eliminated).map((p) => p.id);
}

export function getNextAlivePlayerId(
  players: PlayerState[],
  fromId: number,
  direction: 1 | -1 = 1
): number {
  const n = players.length;
  const startIdx = players.findIndex((p) => p.id === fromId);
  if (startIdx === -1) return players.find((p) => p.hp > 0 && !p.eliminated)?.id ?? fromId;
  for (let step = 1; step <= n; step++) {
    const candidate = players[(startIdx + step * direction + n * step) % n];
    if (candidate && candidate.hp > 0 && !candidate.eliminated) {
      return candidate.id;
    }
  }
  return fromId;
}

export function getLighterTargets(
  players: PlayerState[],
  actorId: number
): PlayerState[] {
  return players.filter((p) => {
    if (p.id === actorId || p.hp <= 0 || p.eliminated) return false;
    const locked = new Set(p.lockedSlots ?? []);
    return p.items.some((_, idx) => !locked.has(idx));
  });
}

export function getStealablePlayers(
  players: PlayerState[],
  actorId: number
): PlayerState[] {
  return players.filter(
    (p) =>
      p.id !== actorId &&
      p.hp > 0 &&
      !p.eliminated &&
      p.items.some((it) => it !== "gloves")
  );
}

export function getHandcuffablePlayers(
  players: PlayerState[],
  actorId: number
): PlayerState[] {
  return players.filter(
    (p) => p.id !== actorId && p.hp > 0 && !p.eliminated && !p.skipped
  );
}

export function isItemDisabledForPlayer(params: {
  item: ItemId;
  actor: PlayerState;
  players: PlayerState[];
  overcharge: boolean;
  remainingTotal: number;
  slotIndex?: number;
}): boolean {
  const { item, actor, players, overcharge, remainingTotal, slotIndex } = params;
  if (slotIndex !== undefined && (actor.lockedSlots ?? []).includes(slotIndex)) {
    return true;
  }
  if (item === "medicine") return actor.hp >= actor.maxHp;
  if (item === "knife") return overcharge;
  if (item === "vest") return Boolean(actor.vestActive);
  if (item === "pocket_watch") return remainingTotal < 2;
  if (item === "walkie_talkie") return remainingTotal < 1;
  if (item === "sunglasses") return remainingTotal >= CYLINDER_SIZE;
  if (item === "gloves") return getStealablePlayers(players, actor.id).length === 0;
  if (item === "handcuffs") return getHandcuffablePlayers(players, actor.id).length === 0;
  if (item === "lighter") return getLighterTargets(players, actor.id).length === 0;
  if (item === "mirror") return !actor.items.some((it) => it !== "mirror");
  if (item === "compass") {
    const aliveIds = getAlivePlayerIds(players);
    return players.length < 3 || aliveIds.length < 3;
  }
  if (item === "lever") {
    return remainingTotal < 1;
  }
  return false;
}

export type DealerDecision =
  | { type: "item"; item: ItemId; targetPlayerId?: number; itemIndex?: number }
  | { type: "shoot"; target: "self" | "rival" };

/** Used strictly for optional solo Practice vs Dealer mode (online remains 100% Non-NPC) */
export function decideDealerAction(params: {
  difficulty: Difficulty;
  dealer: PlayerState;
  rival: PlayerState;
  liveRemaining: number;
  blankRemaining: number;
  knownNext: Shell | null;
  overchargeActive: boolean;
}): DealerDecision {
  const {
    difficulty,
    dealer,
    rival,
    liveRemaining,
    blankRemaining,
    knownNext,
    overchargeActive,
  } = params;
  const total = liveRemaining + blankRemaining;
  const liveChance = total > 0 ? liveRemaining / total : 0;
  const lockedSet = new Set(dealer.lockedSlots ?? []);
  const has = (item: ItemId) =>
    dealer.items.some((it, idx) => it === item && !lockedSet.has(idx));

  // Protect self with Rompi before risky shots
  if (has("vest") && !dealer.vestActive && difficulty !== "rookie" && (dealer.hp <= 2 || Math.random() < 0.6)) {
    return { type: "item", item: "vest" };
  }

  // Copy a strong item with Mirror
  if (has("mirror") && dealer.items.some((it) => it !== "mirror") && difficulty !== "rookie") {
    const copyPriority: ItemId[] = [
      "knife",
      "vest",
      "handcuffs",
      "magnifier",
      "medicine",
      "bell",
      "lighter",
      "lever",
      "soda",
      "sunglasses",
    ];
    let bestIdx = -1;
    let bestRank = 999;
    dealer.items.forEach((it, idx) => {
      if (it === "mirror") return;
      const rank = copyPriority.indexOf(it);
      if (rank !== -1 && rank < bestRank) {
        bestRank = rank;
        bestIdx = idx;
      }
    });
    if (bestIdx !== -1 && Math.random() < 0.7) {
      return { type: "item", item: "mirror", itemIndex: bestIdx };
    }
  }

  // Lock rival's random item slot with Korek Api
  const rivalLocked = new Set(rival.lockedSlots ?? []);
  if (
    has("lighter") &&
    rival.items.some((_, idx) => !rivalLocked.has(idx)) &&
    Math.random() < (difficulty === "rookie" ? 0.45 : 0.7)
  ) {
    return { type: "item", item: "lighter", targetPlayerId: rival.id };
  }

  // Heal when hurt
  if (has("medicine") && dealer.hp < dealer.maxHp) {
    if (difficulty === "rookie" && dealer.hp <= 2 && Math.random() < 0.7) {
      return { type: "item", item: "medicine" };
    }
    if (difficulty !== "rookie" && (dealer.hp <= 2 || Math.random() < 0.6)) {
      return { type: "item", item: "medicine" };
    }
  }

  // Known shell plays
  if (knownNext === "live") {
    if (has("knife") && !overchargeActive && rival.hp >= 2) {
      if (difficulty !== "rookie" || Math.random() < 0.75) {
        return { type: "item", item: "knife" };
      }
    }
    return { type: "shoot", target: "rival" };
  }

  if (knownNext === "blank") {
    if (has("lever") && total >= 1 && difficulty !== "rookie") {
      return { type: "item", item: "lever" };
    }
    return { type: "shoot", target: "self" };
  }

  // Certainty checks
  if (liveChance === 1) {
    if (has("knife") && !overchargeActive && rival.hp >= 2) {
      return { type: "item", item: "knife" };
    }
    return { type: "shoot", target: "rival" };
  }
  if (liveChance === 0) {
    return { type: "shoot", target: "self" };
  }

  if (has("handcuffs") && !rival.skipped) {
    const chance =
      difficulty === "high_roller" ? 0.85 : difficulty === "sharp" ? 0.7 : 0.45;
    if (liveChance >= 0.35 && Math.random() < chance) {
      return { type: "item", item: "handcuffs", targetPlayerId: rival.id };
    }
  }

  // Steal non-gloves item with Sarung Tangan
  if (
    has("gloves") &&
    rival.items.some((it) => it !== "gloves") &&
    difficulty !== "rookie"
  ) {
    const priority: ItemId[] = [
      "handcuffs",
      "magnifier",
      "knife",
      "medicine",
      "soda",
      "walkie_talkie",
      "pocket_watch",
    ];
    let bestIdx = -1;
    let bestRank = 999;
    rival.items.forEach((it, idx) => {
      const rank = priority.indexOf(it);
      if (rank !== -1 && rank < bestRank) {
        bestRank = rank;
        bestIdx = idx;
      }
    });
    if (
      bestIdx !== -1 &&
      (difficulty === "high_roller" || Math.random() < 0.6)
    ) {
      return {
        type: "item",
        item: "gloves",
        targetPlayerId: rival.id,
        itemIndex: bestIdx,
      };
    }
  }

  // Gather info first
  if (has("magnifier") && total > 1) {
    const chance =
      difficulty === "high_roller" ? 0.95 : difficulty === "sharp" ? 0.8 : 0.45;
    if (Math.random() < chance) return { type: "item", item: "magnifier" };
  }

  if (has("walkie_talkie") && total > 1) {
    const chance =
      difficulty === "high_roller" ? 0.78 : difficulty === "sharp" ? 0.6 : 0.35;
    if (Math.random() < chance) return { type: "item", item: "walkie_talkie" };
  }

  if (has("soda") && total >= 2 && difficulty !== "rookie") {
    if (
      (liveChance >= 0.5 && liveChance < 0.8 && !overchargeActive && dealer.hp <= 2) ||
      (difficulty === "high_roller" && liveChance === 0.5 && Math.random() < 0.4)
    ) {
      return { type: "item", item: "soda" };
    }
  }

  if (
    has("knife") &&
    !overchargeActive &&
    rival.hp >= 2 &&
    liveChance >= (difficulty === "high_roller" ? 0.65 : 0.72)
  ) {
    return { type: "item", item: "knife" };
  }

  if (
    has("pocket_watch") &&
    total >= 2 &&
    liveChance >= 0.6 &&
    difficulty === "rookie" &&
    Math.random() < 0.35
  ) {
    return { type: "item", item: "pocket_watch" };
  }

  if (
    has("lever") &&
    total >= 1 &&
    blankRemaining > liveRemaining &&
    difficulty !== "rookie" &&
    Math.random() < (difficulty === "high_roller" ? 0.7 : 0.45)
  ) {
    return { type: "item", item: "lever" };
  }

  if (
    has("sunglasses") &&
    total < CYLINDER_SIZE &&
    difficulty !== "rookie" &&
    Math.random() < 0.3
  ) {
    return { type: "item", item: "sunglasses" };
  }

  if (
    has("bell") &&
    liveChance >= 0.45 &&
    liveChance < 0.65 &&
    dealer.hp <= 2 &&
    difficulty !== "rookie" &&
    Math.random() < 0.45
  ) {
    return { type: "item", item: "bell" };
  }

  if (difficulty === "rookie") {
    return {
      type: "shoot",
      target:
        liveChance >= 0.5
          ? Math.random() < 0.8
            ? "rival"
            : "self"
          : Math.random() < 0.35
            ? "rival"
            : "self",
    };
  }

  if (difficulty === "sharp") {
    return { type: "shoot", target: liveChance >= 0.5 ? "rival" : "self" };
  }

  const threshold = overchargeActive ? 0.34 : dealer.hp <= 1 ? 0.35 : 0.48;
  return { type: "shoot", target: liveChance >= threshold ? "rival" : "self" };
}
