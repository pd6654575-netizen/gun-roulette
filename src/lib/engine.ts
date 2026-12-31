import type {
  ChamberState,
  Difficulty,
  ItemDef,
  ItemId,
  PlayerState,
  Shell,
} from "./types";

export const CYLINDER_SIZE = 6;
export const MAX_ITEMS = 4;

export const ITEM_DEFS: Record<ItemId, ItemDef> = {
  loupe: {
    id: "loupe",
    name: "Loupe",
    shortLabel: "Intip",
    description: "Lihat diam-diam isi slot berikutnya (LIVE atau BLANK).",
  },
  spin: {
    id: "spin",
    name: "Re-Spin",
    shortLabel: "Acak",
    description: "Putar ulang & acak semua peluru yang masih tersisa.",
  },
  eject: {
    id: "eject",
    name: "Eject",
    shortLabel: "Buang",
    description: "Keluarkan peluru di slot berikutnya tanpa ditembakkan.",
  },
  overcharge: {
    id: "overcharge",
    name: "Overcharge",
    shortLabel: "2× DMG",
    description: "Tembakan LIVE berikutnya pada giliran ini memberi 2 DMG.",
  },
  medkit: {
    id: "medkit",
    name: "Patch",
    shortLabel: "+1 HP",
    description: "Pulihkan 1 HP (tidak bisa melebihi HP maksimum).",
  },
  jam: {
    id: "jam",
    name: "Jammer",
    shortLabel: "Skip",
    description: "Buat lawan melewatkan 1 giliran berikutnya.",
  },
};

const ITEM_POOL: ItemId[] = [
  "loupe",
  "spin",
  "eject",
  "overcharge",
  "medkit",
  "jam",
];

export function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function generateRoundCylinder(round: number): {
  chambers: ChamberState[];
  totalShells: number;
  liveCount: number;
  blankCount: number;
} {
  let liveCount = 1;
  let blankCount = 2;

  if (round === 1) {
    liveCount = 1;
    blankCount = 2;
  } else if (round === 2) {
    liveCount = 2;
    blankCount = 2;
  } else {
    const presets: Array<[number, number]> = [
      [2, 2],
      [2, 3],
      [3, 2],
      [3, 3],
      [2, 4],
      [4, 2],
    ];
    const pick = presets[Math.floor(Math.random() * presets.length)];
    [liveCount, blankCount] = pick;
  }

  const loaded: Shell[] = shuffle([
    ...Array<Shell>(liveCount).fill("live"),
    ...Array<Shell>(blankCount).fill("blank"),
  ]);

  const chambers: ChamberState[] = [...loaded];
  while (chambers.length < CYLINDER_SIZE) {
    chambers.push("empty");
  }

  return {
    chambers,
    totalShells: loaded.length,
    liveCount,
    blankCount,
  };
}

export function dealItems(existing: ItemId[], count = 2): ItemId[] {
  const next = [...existing];
  for (let i = 0; i < count; i++) {
    if (next.length >= MAX_ITEMS) break;
    const item = ITEM_POOL[Math.floor(Math.random() * ITEM_POOL.length)];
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

export function createInitialPlayer(
  id: 0 | 1,
  name: string,
  isBot: boolean,
  maxHp: number
): PlayerState {
  return {
    id,
    name,
    isBot,
    hp: maxHp,
    maxHp,
    items: [],
    skipped: false,
    stats: {
      shotsFired: 0,
      liveHitsDealt: 0,
      blanksSurvived: 0,
      damageDealt: 0,
      itemsUsed: 0,
    },
  };
}

export type BotDecision =
  | { type: "item"; item: ItemId }
  | { type: "shoot"; target: "self" | "rival" };

export function decideBotAction(params: {
  difficulty: Difficulty;
  bot: PlayerState;
  rival: PlayerState;
  liveRemaining: number;
  blankRemaining: number;
  knownNext: Shell | null;
  overchargeActive: boolean;
}): BotDecision {
  const {
    difficulty,
    bot,
    rival,
    liveRemaining,
    blankRemaining,
    knownNext,
    overchargeActive,
  } = params;
  const total = liveRemaining + blankRemaining;
  const liveChance = total > 0 ? liveRemaining / total : 0;

  const has = (item: ItemId) => bot.items.includes(item);

  // Heal when hurt
  if (has("medkit") && bot.hp < bot.maxHp) {
    if (difficulty === "rookie" && bot.hp <= 2 && Math.random() < 0.7) {
      return { type: "item", item: "medkit" };
    }
    if (difficulty !== "rookie" && (bot.hp <= bot.maxHp - 1 || bot.hp <= 2)) {
      if (bot.hp <= 2 || Math.random() < 0.6) {
        return { type: "item", item: "medkit" };
      }
    }
  }

  // Known shell plays
  if (knownNext === "live") {
    if (
      has("overcharge") &&
      !overchargeActive &&
      rival.hp >= 2 &&
      difficulty !== "rookie"
    ) {
      return { type: "item", item: "overcharge" };
    }
    if (has("overcharge") && !overchargeActive && Math.random() < 0.75) {
      return { type: "item", item: "overcharge" };
    }
    if (
      has("jam") &&
      !rival.skipped &&
      rival.hp > (overchargeActive ? 2 : 1) &&
      difficulty === "high_roller"
    ) {
      return { type: "item", item: "jam" };
    }
    return { type: "shoot", target: "rival" };
  }

  if (knownNext === "blank") {
    return { type: "shoot", target: "self" };
  }

  // Certainty checks when unknown
  if (liveChance === 1) {
    if (has("overcharge") && !overchargeActive && rival.hp >= 2) {
      return { type: "item", item: "overcharge" };
    }
    return { type: "shoot", target: "rival" };
  }
  if (liveChance === 0) {
    return { type: "shoot", target: "self" };
  }

  // Gather info first on Sharp / High Roller
  if (has("loupe") && total > 1) {
    const chanceToUse =
      difficulty === "high_roller" ? 0.95 : difficulty === "sharp" ? 0.8 : 0.4;
    if (Math.random() < chanceToUse) {
      return { type: "item", item: "loupe" };
    }
  }

  // Use Jammer to control turn
  if (has("jam") && !rival.skipped && liveChance >= 0.4 && difficulty !== "rookie") {
    if (Math.random() < (difficulty === "high_roller" ? 0.75 : 0.5)) {
      return { type: "item", item: "jam" };
    }
  }

  // Use Eject to skip risky ambiguous shells when no Overcharge
  if (has("eject") && total >= 2 && difficulty !== "rookie") {
    if (
      (liveChance >= 0.5 && liveChance < 0.8 && !overchargeActive && bot.hp <= 2) ||
      (difficulty === "high_roller" && liveChance === 0.5 && Math.random() < 0.45)
    ) {
      return { type: "item", item: "eject" };
    }
  }

  // Aggressive Overcharge on high odds
  if (
    has("overcharge") &&
    !overchargeActive &&
    rival.hp >= 2 &&
    liveChance >= (difficulty === "high_roller" ? 0.65 : 0.72)
  ) {
    return { type: "item", item: "overcharge" };
  }

  // Re-Spin if cornered with high odds or bad state
  if (has("spin") && total >= 2 && liveChance >= 0.6 && difficulty === "rookie") {
    if (Math.random() < 0.35) {
      return { type: "item", item: "spin" };
    }
  }

  // Choose target
  if (difficulty === "rookie") {
    const shootRival = liveChance >= 0.5 ? Math.random() < 0.8 : Math.random() < 0.35;
    return { type: "shoot", target: shootRival ? "rival" : "self" };
  }

  if (difficulty === "sharp") {
    return { type: "shoot", target: liveChance >= 0.5 ? "rival" : "self" };
  }

  // High Roller
  const threshold = overchargeActive ? 0.34 : bot.hp <= 1 ? 0.35 : 0.48;
  return { type: "shoot", target: liveChance >= threshold ? "rival" : "self" };
}
