export type GameMode = "bot" | "pvp";
export type Difficulty = "rookie" | "sharp" | "high_roller";
export type Shell = "live" | "blank";
export type ChamberState = Shell | "empty";

export type ItemId =
  | "loupe"
  | "spin"
  | "eject"
  | "overcharge"
  | "medkit"
  | "jam";

export interface ItemDef {
  id: ItemId;
  name: string;
  shortLabel: string;
  description: string;
}

export interface PlayerStats {
  shotsFired: number;
  liveHitsDealt: number;
  blanksSurvived: number;
  damageDealt: number;
  itemsUsed: number;
}

export interface PlayerState {
  id: 0 | 1;
  name: string;
  isBot: boolean;
  hp: number;
  maxHp: number;
  items: ItemId[];
  skipped: boolean;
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
  targetId: 0 | 1 | null;
  damage: number;
  nonce: number;
}

export type GamePhase =
  | "lobby"
  | "round_intro"
  | "playing"
  | "resolving"
  | "gameover";
