export type GameMode = "online" | "local" | "dealer" | "teamers" | "tutorial";
export type OnlineRoomMode = "pvp" | "teamers";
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
  | "walkie_talkie"
  | "handcuffs"
  | "lighter"
  | "bell"
  | "compass"
  | "mirror";

export type CharacterId = "default" | "attacker" | "tactical" | "defender" | "giant";

export interface CharacterDef {
  id: CharacterId;
  name: string;
  shortLabel: string;
  description: string;
  accent: string;
}

export type EmoteId = "angry" | "happy" | "sad" | "smile";

export interface EmoteDef {
  id: EmoteId;
  emoji: string;
  label: string;
}

export interface PlayerEmote {
  id: EmoteId;
  at: number;
  nonce: number;
}

export interface ItemDef {
  id: ItemId;
  name: string;
  shortLabel: string;
  description: string;
  minPlayers?: number;
  maxPlayers?: number;
}

export interface PlayerAccount {
  userId: string;
  displayName: string;
  level: number;
  exp: number;
  nextLevelExp: number;
  gold: number;
  matchesPlayed: number;
  wins: number;
  losses: number;
  totalDamage: number;
  totalHits: number;
  createdAt: number;
  updatedAt: number;
}

export interface MatchRewardSummary {
  won: boolean;
  expGained: number;
  goldGained: number;
  levelUpBonusGold: number;
  leveledUp: boolean;
  newLevel: number;
  newExp: number;
  nextLevelExp: number;
  newGold: number;
}

export interface MatchHistoryEntry {
  id: string;
  roomCode: string;
  mode: OnlineRoomMode;
  result: "win" | "loss";
  playersCount: number;
  roundReached: number;
  damageDealt: number;
  liveHitsDealt: number;
  expGained: number;
  goldGained: number;
  leveledUp: boolean;
  playedAt: number;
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
  character?: CharacterId;
  hp: number;
  maxHp: number;
  items: ItemId[];
  lockedSlots?: number[];
  protectedSlots?: number[];
  vestCharges?: number;
  selfShots?: number;
  skipped: boolean;
  eliminated: boolean;
  ready: boolean;
  isDealer?: boolean;
  stats: PlayerStats;
}

export interface LogEntry {
  id: string;
  round: number;
  actor: string;
  message: string;
  tone: "live" | "blank" | "item" | "system" | "warn";
}

export interface ChatMessage {
  id: string;
  playerId: number;
  sender: string;
  text: string;
  createdAt: number;
}

export interface ShotVisual {
  kind: "live" | "blank" | "eject_live" | "eject_blank";
  targetId: number | null;
  damage: number;
  nonce: number;
}

export interface WalkieIntel {
  chamberIndex: number;
  relativeSlot: number;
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

export interface PublicRoomListing {
  code: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  maxHp: number;
  roomMode: OnlineRoomMode;
  difficulty?: Difficulty;
  createdAt: number;
}

export interface RoomSoundEvent {
  kind:
    | "knife"
    | "magnifier"
    | "medicine"
    | "lever"
    | "gloves"
    | "walkie_talkie"
    | "handcuffs"
    | "lighter"
    | "bell"
    | "compass"
    | "mirror"
    | "armor_block"
    | "spin";
  nonce: number;
}

/** Public sanitized state returned by Multiplayer Online API & SSE */
export interface OnlineRoomSnapshot {
  code: string;
  status: "waiting" | "playing" | "gameover";
  roomMode: OnlineRoomMode;
  difficulty?: Difficulty;
  teamCursor?: number;
  isPublic: boolean;
  hostPlayerId: number;
  maxPlayers: number;
  maxHp: number;
  phase: GamePhase;
  round: number;
  players: PlayerState[];
  activePlayer: number;
  totalShells: number;
  currentIndex: number;
  introMeta: { live: number; blank: number };
  remaining: { live: number; blank: number; total: number; livePct: number };
  spentShells: Shell[];
  previewChambers: ChamberState[];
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
  emotes: Record<number, PlayerEmote>;
  /** Private intel exclusively for the requesting player */
  myPeek: Shell | null;
  myPeekNonce: number;
  myWalkieIntel: WalkieIntel | null;
  myWalkieNonce: number;
  myReward?: MatchRewardSummary | null;
  updatedAt: number;
}
