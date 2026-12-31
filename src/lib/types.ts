export type GameMode = "bot" | "pvp" | "online";
export type Difficulty = "rookie" | "sharp" | "high_roller";
export type Shell = "live" | "blank";
export type ChamberState = Shell | "empty";

export type ItemId =
  | "knife"
  | "magnifier"
  | "soda"
  | "gloves"
  | "medicine"
  | "lever"
  | "pocket_watch"
  | "walkie_talkie";

export interface ItemDef {
  id: ItemId;
  name: string;
  shortLabel: string;
  description: string;
  minPlayers?: number;
  maxPlayers?: number;
}

export interface PlayerStats {
  shotsFired: number;
  liveHitsDealt: number;
  blanksSurvived: number;
  damageDealt: number;
  itemsUsed: number;
  itemsStolen: number;
}

export interface PlayerState {
  id: number;
  name: string;
  isBot: boolean;
  hp: number;
  maxHp: number;
  items: ItemId[];
  skipped: boolean;
  eliminated: boolean;
  stats: PlayerStats;
}

export interface LogEntry {
  id: string;
  round: number;
  actor: string;
  message: string;
  tone: "live" | "blank" | "item" | "system" | "warn";
}

export interface ShotVisual {
  kind: "live" | "blank" | "eject_live" | "eject_blank";
  targetId: number | null;
  damage: number;
  nonce: number;
}

export interface WalkieIntel {
  chamberIndex: number; // absolute index in chambers[]
  relativeSlot: number; // 1 = current next slot, 2 = after next, etc.
  shell: Shell;
}

export type GamePhase =
  | "lobby"
  | "round_intro"
  | "playing"
  | "resolving"
  | "gameover";

export interface CalloutState {
  text: string;
  tone: "live" | "blank" | "item" | "warn";
  nonce: number;
}

/** Public sanitized state returned by Multiplayer Online API */
export interface OnlineRoomSnapshot {
  code: string;
  status: "waiting" | "playing" | "gameover";
  hostPlayerId: number;
  maxPlayers: number;
  maxHp: number;
  phase: GamePhase;
  round: number;
  players: PlayerState[];
  activePlayer: number;
  totalShells: number;
  currentIndex: number;
  /** Only populated during round_intro so all players see the loaded mix count, never the exact order */
  introMeta: { live: number; blank: number };
  /** Exact remaining counts (live/blank) */
  remaining: { live: number; blank: number; total: number; livePct: number };
  /** Only revealed chambers (spent or ejected) */
  spentShells: Shell[];
  /** During round_intro we show an unordered preview (live first, then blank) */
  previewChambers: ChamberState[];
  overcharge: boolean;
  rotationDeg: number;
  isSpinning: boolean;
  winnerId: number | null;
  logs: LogEntry[];
  lastCallout: CalloutState | null;
  lastShot: ShotVisual | null;
  /** Private intel exclusively for the requesting player */
  myPeek: Shell | null;
  myWalkieIntel: WalkieIntel | null;
  updatedAt: number;
}
