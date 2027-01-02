"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bot,
  Check,
  CheckCircle2,
  Coins,
  Compass,
  Copy,
  Crosshair,
  GraduationCap,
  HelpCircle,
  Home,
  Link2,
  Lock,
  LogIn,
  LogOut,
  MessageSquare,
  Radio,
  RotateCcw,
  ScrollText,
  Shield,
  Trophy,
  Unlock,
  User,
  UserX,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import {
  ALL_EMOTE_IDS,
  applyCharacterStartBonuses,
  ATTACKER_KNIFE_BONUS_CHANCE,
  createInitialPlayer,
  dealItems,
  decideDealerAction,
  DEFENDER_VEST_CHANCE,
  EMOTE_DEFS,
  EMOTE_TTL_MS,
  generateRoundCylinder,
  getAlivePlayerIds,
  getHandcuffablePlayers,
  getLighterTargets,
  getNextAlivePlayerId,
  getRemainingCounts,
  getStealablePlayers,
  getVestCharges,
  invertRemainingShells,
  isItemDisabledForPlayer,
  ITEM_DEFS,
  makeUnorderedPreviewChambers,
  pickRandomRemainingShell,
  pickRandomStarter,
  removeItemAtIndex,
  respinRemaining,
  setVestCharges,
} from "@/lib/engine";
import { sound } from "@/lib/sound";
import type {
  CalloutState,
  ChamberState,
  CharacterId,
  Difficulty,
  EmoteId,
  GameMode,
  GamePhase,
  ItemId,
  LogEntry,
  MatchHistoryEntry,
  OnlineRoomMode,
  OnlineRoomSnapshot,
  PlayerAccount,
  PlayerEmote,
  PlayerState,
  Shell,
  ShotVisual,
  WalkieIntel,
} from "@/lib/types";
import { authClient } from "@/lib/auth/client";
import { AccountModal } from "./AccountModal";
import { AuthModal, type ClientAuthUser } from "./AuthModal";
import { CharacterBadge, CharacterPicker } from "./CharacterPicker";
import { HandcuffModal } from "./HandcuffModal";
import { ITEM_ICON, ItemRack } from "./ItemRack";
import { MainMenu } from "./MainMenu";
import { MirrorItemModal } from "./MirrorItemModal";
import { QuickTourModal } from "./QuickTourModal";
import { RevolverCylinder } from "./RevolverCylinder";
import { RoomChat } from "./RoomChat";
import { RulesModal } from "./RulesModal";
import { ShellTray } from "./ShellTray";
import { StealItemModal } from "./StealItemModal";

const TUTORIAL_STEPS = [
  {
    title: "Langkah 1/5 — Intip Peluru",
    instruction:
      "Klik alat Kaca Pembesar di slot Kiri untuk melihat isi peluru saat ini secara diam-diam.",
  },
  {
    title: "Langkah 2/5 — Ambil Giliran Tambahan",
    instruction:
      "Peluru saat ini adalah BLANK! Klik tombol UJI DIRI [S] agar kamu aman & mendapat +1 giliran.",
  },
  {
    title: "Langkah 3/5 — Gandakan Damage",
    instruction:
      "Sekarang slot berikutnya adalah LIVE. Klik alat Pisau untuk mengaktifkan 2× DMG!",
  },
  {
    title: "Langkah 4/5 — Serang Lawan",
    instruction:
      "Pisau aktif! Klik tombol TEMBAK LAWAN [A] untuk memberi 2 damage ke Target Latihan.",
  },
  {
    title: "Langkah 5/5 — Pulihkan HP",
    instruction:
      "HP kamu 3/4. Klik alat Obat untuk menyembuhkan +1 HP kembali penuh!",
  },
] as const;

const DEALER_LABELS: Record<Difficulty, string> = {
  rookie: "Mudah",
  sharp: "Sedang",
  high_roller: "Sulit",
};

interface OnlineSession {
  code: string;
  playerId: number;
  token: string;
}

const SESSION_KEY = "gr_online_session_v2";

function saveSession(session: OnlineSession | null) {
  try {
    if (session) {
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } else {
      window.sessionStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // Ignore storage error
  }
}

function loadSession(): OnlineSession | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OnlineSession;
    if (parsed?.code && parsed?.token && Number.isFinite(parsed.playerId)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function EmoteBubble({
  emote,
  compact = false,
}: {
  emote?: PlayerEmote;
  compact?: boolean;
}) {
  if (!emote) return null;
  const def = EMOTE_DEFS[emote.id];
  if (!def) return null;
  return (
    <span
      key={emote.nonce}
      title={def.label}
      aria-label={`Emote ${def.label}`}
      className={`animate-emote-pop inline-flex shrink-0 items-center justify-center rounded-full border border-amber-300/50 bg-stone-900/95 shadow-[0_0_12px_rgba(242,203,121,0.28)] ${
        compact ? "h-5 w-5 text-[12px]" : "h-6 w-6 text-[14px]"
      }`}
    >
      {def.emoji}
    </span>
  );
}

function EmoteBar({
  onSend,
  compact = false,
}: {
  onSend: (emote: EmoteId) => void;
  compact?: boolean;
}) {
  return (
    <div
      className={`flex items-center ${compact ? "gap-1" : "gap-1.5"}`}
      aria-label="Pilih emote ekspresi"
    >
      {ALL_EMOTE_IDS.map((id) => {
        const def = EMOTE_DEFS[id];
        return (
          <button
            key={id}
            type="button"
            data-sfx="custom"
            onClick={() => onSend(id)}
            title={def.label}
            aria-label={`Kirim emote ${def.label}`}
            className={`inline-flex items-center justify-center rounded-lg border border-stone-700/80 bg-black/50 transition hover:scale-110 hover:border-amber-400/65 hover:bg-amber-500/15 active:scale-95 ${
              compact ? "h-6 w-6 text-[13px]" : "h-7 w-7 text-[15px]"
            }`}
          >
            {def.emoji}
          </button>
        );
      })}
    </div>
  );
}

function HpPips({
  hp,
  maxHp,
  isCurrent,
}: {
  hp: number;
  maxHp: number;
  isCurrent: boolean;
}) {
  return (
    <div
      className="flex flex-wrap items-center gap-1"
      aria-label={`HP ${hp} dari ${maxHp}`}
    >
      {Array.from({ length: maxHp }, (_, i) => {
        const filled = i < hp;
        return (
          <span
            key={i}
            className={`h-2.5 w-2.5 rounded-[3px] border transition-all duration-300 ${
              filled
                ? isCurrent
                  ? "border-amber-200/80 bg-gradient-to-br from-amber-300 to-red-600 shadow-[0_0_8px_rgba(245,158,11,0.45)]"
                  : "border-red-300/60 bg-gradient-to-br from-red-400 to-red-700"
                : "border-stone-700 bg-black/50 opacity-45"
            }`}
          />
        );
      })}
    </div>
  );
}

export function GunRouletteGame() {
  const [mode, setMode] = useState<GameMode>("online");
  const [dealerDifficulty, setDealerDifficulty] = useState<Difficulty>("sharp");
  const [inMenu, setInMenu] = useState<boolean>(true);
  const [menuScreen, setMenuScreen] = useState<"home" | "modes">("home");
  const [tourOpen, setTourOpen] = useState<boolean>(false);
  const [inviteCode, setInviteCode] = useState<string>("");

  // Tutorial & solo dealer helpers
  const [tutorialStep, setTutorialStep] = useState<number>(0);
  const [tutorialDone, setTutorialDone] = useState<boolean>(false);
  const [soloPeekedShell, setSoloPeekedShell] = useState<Shell | null>(null);
  const [soloWalkieIntel, setSoloWalkieIntel] = useState<WalkieIntel | null>(null);
  const [dealerKnownShell, setDealerKnownShell] = useState<Shell | null>(null);
  const dealerBusyRef = useRef<boolean>(false);
  const teamCursorRef = useRef<number>(0);

  // Local Pass & Play state (2-6 real players, zero NPC)
  const [phase, setPhase] = useState<GamePhase>("lobby");
  const [round, setRound] = useState<number>(1);
  const [players, setPlayers] = useState<PlayerState[]>(() => [
    createInitialPlayer(0, "Pemain 1", 4, true),
    createInitialPlayer(1, "Pemain 2", 4, true),
  ]);
  const [activePlayer, setActivePlayer] = useState<number>(0);
  const [chambers, setChambers] = useState<ChamberState[]>(
    makeUnorderedPreviewChambers(1, 2)
  );
  const [totalShells, setTotalShells] = useState<number>(3);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [spentShells, setSpentShells] = useState<Shell[]>([]);
  const [overcharge, setOvercharge] = useState<boolean>(false);
  const [knifeBonus, setKnifeBonus] = useState<boolean>(false);
  const [turnDirection, setTurnDirection] = useState<1 | -1>(1);
  const [pendingCompassFlip, setPendingCompassFlip] = useState<boolean>(false);
  const [winnerId, setWinnerId] = useState<number | null>(null);
  const [introMeta, setIntroMeta] = useState<{ live: number; blank: number }>({
    live: 1,
    blank: 2,
  });
  const [rotationDeg, setRotationDeg] = useState<number>(0);
  const [isSpinning, setIsSpinning] = useState<boolean>(false);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [callout, setCallout] = useState<CalloutState | null>(null);
  const [shotVisual, setShotVisual] = useState<ShotVisual | null>(null);
  const [shaking, setShaking] = useState<boolean>(false);

  // Shared UI
  const [selectedTargetId, setSelectedTargetId] = useState<number | null>(null);
  const [stealModalOpen, setStealModalOpen] = useState<boolean>(false);
  const [handcuffModalOpen, setHandcuffModalOpen] = useState<boolean>(false);
  const [mirrorModalOpen, setMirrorModalOpen] = useState<boolean>(false);
  const mirrorSlotRef = useRef<number | undefined>(undefined);
  const baseHpRef = useRef<number>(4);
  const [privatePeekModal, setPrivatePeekModal] = useState<{
    playerName: string;
    title: string;
    shell: Shell;
    subtitle?: string;
  } | null>(null);
  const [muted, setMuted] = useState<boolean>(false);
  const [showOddsHint, setShowOddsHint] = useState<boolean>(true);
  const [rulesOpen, setRulesOpen] = useState<boolean>(false);
  const [copiedType, setCopiedType] = useState<"code" | "link" | null>(null);
  const [mobileDrawer, setMobileDrawer] = useState<"log" | "chat" | null>(null);
  const [unreadChat, setUnreadChat] = useState<number>(0);

  // Online multiplayer state
  const [onlineSession, setOnlineSession] = useState<OnlineSession | null>(null);
  const [onlineRoom, setOnlineRoom] = useState<OnlineRoomSnapshot | null>(null);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<ClientAuthUser | null>(null);
  const [account, setAccount] = useState<PlayerAccount | null>(null);
  const [accountHistory, setAccountHistory] = useState<MatchHistoryEntry[]>([]);
  const [accountLoading, setAccountLoading] = useState<boolean>(false);
  const [accountModalOpen, setAccountModalOpen] = useState<boolean>(false);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authHint, setAuthHint] = useState<string | undefined>(undefined);
  const [sseConnected, setSseConnected] = useState<boolean>(false);
  const [actionBusy, setActionBusy] = useState<boolean>(false);
  const [dismissedPeekNonce, setDismissedPeekNonce] = useState<number>(0);
  const [dismissedWalkieNonce, setDismissedWalkieNonce] = useState<number>(0);
  const [localEmotes, setLocalEmotes] = useState<Record<number, PlayerEmote>>({});
  const [emoteTick, setEmoteTick] = useState<number>(() => Date.now());

  const timersRef = useRef<number[]>([]);
  const logSeqRef = useRef<number>(0);
  const seqRef = useRef<number>(0);
  const actionBusyRef = useRef<boolean>(false);
  const lastOnlineShotRef = useRef<number>(0);
  const lastOnlineEventRef = useRef<number>(0);
  const lastOnlineSpinRef = useRef<boolean>(false);
  const lastOnlineChatRef = useRef<number>(0);
  const lastOnlinePhaseRef = useRef<GamePhase>("lobby");
  const lastOnlineEmoteRef = useRef<Record<number, number>>({});

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
  }, []);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  // Global tactile click SFX for enabled UI buttons without specialized SFX
  useEffect(() => {
    const onPointerClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const btn = target?.closest("button");
      if (!btn || btn.disabled) return;
      if (btn.dataset.sfx === "custom") return;
      sound.click();
    };
    document.addEventListener("click", onPointerClick);
    return () => document.removeEventListener("click", onPointerClick);
  }, []);

  const fetchAccount = useCallback(async () => {
    setAccountLoading(true);
    try {
      const res = await fetch("/api/account", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          account: PlayerAccount;
          history?: MatchHistoryEntry[];
        };
        setAccount(data.account);
        if (Array.isArray(data.history)) {
          setAccountHistory(data.history);
        }
      } else if (res.status === 401) {
        setAccount(null);
        setAccountHistory([]);
      }
    } catch {
      // Keep existing account state on transient errors
    } finally {
      setAccountLoading(false);
    }
  }, []);

  // Sync account profile whenever authUser changes
  useEffect(() => {
    if (authUser) {
      void fetchAccount();
    } else {
      setAccount(null);
      setAccountHistory([]);
    }
  }, [authUser, fetchAccount]);

  // Read invite link (?room=ABCDE) and restore existing online session on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get("room");
    if (roomParam && roomParam.trim().length === 5) {
      setInviteCode(roomParam.trim().toUpperCase());
    }

    const saved = loadSession();
    void (async () => {
      try {
        const meRes = await fetch("/api/auth/me", { cache: "no-store" });
        if (meRes.ok) {
          const meData = (await meRes.json()) as { user: ClientAuthUser };
          setAuthUser(meData.user);
        } else {
          setAuthUser(null);
        }
      } catch {
        setAuthUser(null);
      } finally {
        setAuthLoading(false);
      }

      if (!saved) return;

      try {
        const res = await fetch(
          `/api/rooms/${encodeURIComponent(saved.code)}`,
          { cache: "no-store" }
        );
        if (!res.ok) {
          saveSession(null);
          return;
        }
        const data = (await res.json()) as { state?: OnlineRoomSnapshot };
        if (
          !data.state ||
          !data.state.players.some((p) => p.id === saved.playerId)
        ) {
          saveSession(null);
          return;
        }
        setMode("online");
        setInMenu(false);
        setOnlineSession(saved);
        setOnlineRoom(data.state);
        lastOnlineShotRef.current = data.state.lastShot?.nonce ?? 0;
        lastOnlineEventRef.current = data.state.lastEvent?.nonce ?? 0;
        lastOnlineSpinRef.current = data.state.isSpinning;
        lastOnlineChatRef.current = data.state.chat.length;
        lastOnlinePhaseRef.current = data.state.phase;
        lastOnlineEmoteRef.current = Object.fromEntries(
          Object.entries(data.state.emotes ?? {}).map(([k, v]) => [Number(k), v.nonce])
        );
      } catch {
        // Leave on menu
      }
    })();
  }, []);

  const addLog = useCallback(
    (
      roundNum: number,
      actor: string,
      message: string,
      tone: LogEntry["tone"]
    ) => {
      logSeqRef.current += 1;
      const entry: LogEntry = {
        id: `log-${logSeqRef.current}`,
        round: roundNum,
        actor,
        message,
        tone,
      };
      setLogs((prev) => [entry, ...prev].slice(0, 10));
    },
    []
  );

  const triggerCallout = useCallback(
    (text: string, tone: CalloutState["tone"]) => {
      seqRef.current += 1;
      setCallout({ text, tone, nonce: seqRef.current });
    },
    []
  );

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      sound.setMuted(next);
      if (!next) sound.click();
      return next;
    });
  }, []);

  // Apply incoming online room snapshot with reactive SFX
  const applyOnlineSnapshot = useCallback(
    (snap: OnlineRoomSnapshot, myPlayerId: number) => {
      if (!snap.players.some((p) => p.id === myPlayerId)) {
        // Player was kicked or removed
        saveSession(null);
        setOnlineSession(null);
        setOnlineRoom(null);
        setInMenu(true);
        setOnlineError("Kamu dikeluarkan dari room oleh host.");
        return;
      }

      if (snap.isSpinning && !lastOnlineSpinRef.current) {
        sound.spin();
      }
      lastOnlineSpinRef.current = snap.isSpinning;

      // Trigger remote item & spin SFX for all players
      if (snap.lastEvent && snap.lastEvent.nonce > lastOnlineEventRef.current) {
        lastOnlineEventRef.current = snap.lastEvent.nonce;
        const kind = snap.lastEvent.kind;
        if (kind === "knife") sound.knife();
        else if (kind === "magnifier") sound.peek();
        else if (kind === "medicine") sound.heal();
        else if (kind === "lever") sound.lever();
        else if (kind === "gloves") sound.steal();
        else if (kind === "walkie_talkie") sound.walkie();
        else if (kind === "handcuffs") sound.handcuff();
        else if (kind === "lighter") sound.lighter();
        else if (kind === "bell") sound.bell();
        else if (kind === "compass") sound.compass();
        else if (kind === "mirror") sound.mirror();
        else if (kind === "armor_block") sound.armorBlock();
        else if (kind === "spin" && !snap.isSpinning) sound.spin();
      }

      if (snap.lastShot && snap.lastShot.nonce > lastOnlineShotRef.current) {
        lastOnlineShotRef.current = snap.lastShot.nonce;
        if (snap.lastShot.kind === "live") {
          if (snap.lastShot.damage === 0) {
            sound.armorBlock();
          } else {
            sound.live(snap.lastShot.damage >= 2);
            setShaking(true);
            schedule(() => setShaking(false), 450);
          }
        } else if (snap.lastShot.kind === "blank") {
          sound.blank();
        } else if (snap.lastShot.kind === "eject_live") {
          sound.ejectLive();
        } else {
          sound.ejectBlank();
        }
      }

      if (snap.chat.length > lastOnlineChatRef.current) {
        const added = snap.chat.length - lastOnlineChatRef.current;
        lastOnlineChatRef.current = snap.chat.length;
        setUnreadChat((prev) => prev + added);
      }

      if (snap.phase === "gameover" && lastOnlinePhaseRef.current !== "gameover") {
        const winner = snap.players.find((p) => p.id === snap.winnerId);
        const didWin =
          snap.roomMode === "teamers"
            ? Boolean(winner && !winner.isDealer)
            : snap.winnerId === myPlayerId;
        if (didWin) sound.win();
        else sound.lose();
        // Refresh Account Level/EXP/Gold right after server grants rewards
        window.setTimeout(() => {
          void fetchAccount();
        }, 700);
      }
      if (snap.phase === "gameover" && snap.myReward) {
        setAccount((prev) =>
          prev
            ? {
                ...prev,
                level: snap.myReward!.newLevel,
                exp: snap.myReward!.newExp,
                nextLevelExp: snap.myReward!.nextLevelExp,
                gold: snap.myReward!.newGold,
              }
            : prev
        );
      }
      lastOnlinePhaseRef.current = snap.phase;

      // Play playful emote pop sound when any player sends a new emote
      const incomingEmotes = snap.emotes ?? {};
      let emoteAdded = false;
      for (const [k, v] of Object.entries(incomingEmotes)) {
        const pid = Number(k);
        if (v && v.nonce > (lastOnlineEmoteRef.current[pid] ?? 0)) {
          lastOnlineEmoteRef.current[pid] = v.nonce;
          emoteAdded = true;
        }
      }
      if (emoteAdded) {
        sound.emote();
        setEmoteTick(Date.now());
      }

      setOnlineRoom(snap);
    },
    [fetchAccount, schedule]
  );

  // Real-time SSE stream + polling fallback for Online rooms
  useEffect(() => {
    if (mode !== "online" || !onlineSession) return;
    let active = true;
    let fallbackTimer: number | null = null;

    const startPolling = () => {
      if (fallbackTimer !== null) return;
      fallbackTimer = window.setInterval(async () => {
        if (!active) return;
        try {
          const res = await fetch(
            `/api/rooms/${encodeURIComponent(onlineSession.code)}`,
            { cache: "no-store" }
          );
          if (res.status === 401) {
            es.close();
            stopPolling();
            setSseConnected(false);
            setAuthUser(null);
            saveSession(null);
            setOnlineSession(null);
            setOnlineRoom(null);
            setOnlineError("Sesi login berakhir. Silakan masuk kembali.");
            setAuthModalOpen(true);
            setInMenu(true);
            return;
          }
          if (res.status === 404 || res.status === 403) {
            es.close();
            stopPolling();
            setSseConnected(false);
            saveSession(null);
            setOnlineSession(null);
            setOnlineRoom(null);
            setOnlineError("Room sudah berakhir atau tidak ditemukan.");
            setInMenu(true);
            return;
          }
          if (!res.ok) return;
          const data = (await res.json()) as { state?: OnlineRoomSnapshot };
          if (active && data.state) {
            applyOnlineSnapshot(data.state, onlineSession.playerId);
          }
        } catch {
          // Silent retry
        }
      }, 1100);
    };

    const stopPolling = () => {
      if (fallbackTimer !== null) {
        window.clearInterval(fallbackTimer);
        fallbackTimer = null;
      }
    };

    const es = new EventSource(
      `/api/rooms/${encodeURIComponent(onlineSession.code)}/stream`
    );

    es.onopen = () => {
      if (!active) return;
      setSseConnected(true);
      stopPolling();
    };

    es.onmessage = (event) => {
      if (!active) return;
      try {
        const data = JSON.parse(event.data) as { state?: OnlineRoomSnapshot };
        if (data.state) {
          applyOnlineSnapshot(data.state, onlineSession.playerId);
        }
      } catch {
        // Ignore malformed event
      }
    };

    es.addEventListener("closed", () => {
      if (!active) return;
      es.close();
      setSseConnected(false);
      saveSession(null);
      setOnlineSession(null);
      setOnlineRoom(null);
      setInMenu(true);
    });

    es.onerror = () => {
      if (!active) return;
      setSseConnected(false);
      startPolling();
    };

    return () => {
      active = false;
      es.close();
      stopPolling();
      setSseConnected(false);
    };
  }, [applyOnlineSnapshot, mode, onlineSession]);

  // Offline local round loader (2-6 real players, Dealer, or Teamers)
  const beginLocalRound = useCallback(
    (
      nextRound: number,
      nextPlayers: PlayerState[],
      starterId: number,
      overrideMode?: GameMode
    ) => {
      const activeMode = overrideMode ?? mode;
      const isTeamers = activeMode === "teamers";
      const humanCount = isTeamers
        ? nextPlayers.filter((p) => !p.isDealer).length
        : nextPlayers.length;
      const generated = generateRoundCylinder(
        nextRound,
        isTeamers ? Math.max(2, humanCount) : nextPlayers.length
      );
      const updatedPlayers = nextPlayers.map((p) => {
        if (p.hp <= 0 || p.eliminated) return { ...p, skipped: false };
        // In Teamers mode, Dealer gets 1 random item per round as specified
        const dealCount = isTeamers && p.isDealer ? 1 : 2;
        return {
          ...p,
          skipped: nextRound > 1 ? p.skipped : false,
          lockedSlots: [],
          items: dealItems(p.items, nextPlayers.length, dealCount),
        };
      });

      const aliveIds = getAlivePlayerIds(updatedPlayers);
      const active = aliveIds.includes(starterId) ? starterId : aliveIds[0] ?? 0;

      setRound(nextRound);
      setPlayers(updatedPlayers);
      setChambers(generated.chambers);
      setTotalShells(generated.totalShells);
      setCurrentIndex(0);
      setSpentShells([]);
      setOvercharge(false);
      setKnifeBonus(false);
      setPrivatePeekModal(null);
      setStealModalOpen(false);
      setSoloPeekedShell(null);
      setSoloWalkieIntel(null);
      setDealerKnownShell(null);
      setActivePlayer(active);
      setIntroMeta({ live: generated.liveCount, blank: generated.blankCount });
      setIsSpinning(false);
      // Keep drum angle aligned forward instead of snapping back to 0
      setRotationDeg((prev) => Math.ceil(prev / 360) * 360);
      setPhase("round_intro");

      sound.load();
      addLog(
        nextRound,
        "Meja",
        isTeamers
          ? `Ronde ${nextRound}: ${generated.liveCount} LIVE · ${generated.blankCount} BLANK diacak (Tim +2 alat, Dealer +1 alat).`
          : `Ronde ${nextRound}: ${generated.liveCount} LIVE · ${generated.blankCount} BLANK diacak (+2 alat).`,
        "system"
      );

      schedule(() => {
        setIsSpinning(true);
        setRotationDeg((prev) => Math.ceil(prev / 360) * 360 + 720);
        sound.spin();
        schedule(() => {
          setIsSpinning(false);
          setPhase("playing");
        }, 1050);
      }, 1750);
    },
    [addLog, mode, schedule]
  );

  const startLocalMatch = useCallback(
    (config: {
      maxHp: number;
      playerCount: number;
      playerNames: string[];
      playerCharacters: CharacterId[];
    }) => {
      clearTimers();
      dealerBusyRef.current = false;
      baseHpRef.current = config.maxHp;
      saveSession(null);
      setOnlineSession(null);
      setOnlineRoom(null);
      setOnlineError(null);
      setMode("local");
      setInMenu(false);
      setTutorialDone(false);
      setWinnerId(null);
      setLogs([]);
      setShotVisual(null);
      setCallout(null);
      setTurnDirection(1);
      setKnifeBonus(false);
      setSelectedTargetId(null);

      const created: PlayerState[] = Array.from(
        { length: config.playerCount },
        (_, i) => {
          const p = createInitialPlayer(
            i,
            config.playerNames[i] ?? `Pemain ${i + 1}`,
            config.maxHp,
            true,
            false,
            config.playerCharacters[i] ?? "default"
          );
          applyCharacterStartBonuses(p);
          return p;
        }
      );

      const starter = pickRandomStarter(created, false);
      beginLocalRound(1, created, starter.starterId, "local");
      addLog(
        1,
        "Meja",
        `Giliran pertama diacak: ${starter.starterName} mulai menembak!`,
        "system"
      );
    },
    [addLog, beginLocalRound, clearTimers]
  );

  const startDealerMatch = useCallback(
    (config: {
      maxHp: number;
      difficulty: Difficulty;
      character: CharacterId;
    }) => {
      clearTimers();
      dealerBusyRef.current = false;
      baseHpRef.current = config.maxHp;
      saveSession(null);
      setOnlineSession(null);
      setOnlineRoom(null);
      setOnlineError(null);
      setMode("dealer");
      setDealerDifficulty(config.difficulty);
      setInMenu(false);
      setTutorialDone(false);
      setWinnerId(null);
      setLogs([]);
      setShotVisual(null);
      setCallout(null);
      setTurnDirection(1);
      setKnifeBonus(false);
      setSelectedTargetId(null);

      const you = createInitialPlayer(
        0,
        "Kamu",
        config.maxHp,
        true,
        false,
        config.character
      );
      applyCharacterStartBonuses(you);
      const created: PlayerState[] = [
        you,
        createInitialPlayer(
          1,
          `Dealer (${DEALER_LABELS[config.difficulty]})`,
          config.maxHp,
          true,
          true
        ),
      ];

      const starter = pickRandomStarter(created, false);
      beginLocalRound(1, created, starter.starterId, "dealer");
      addLog(
        1,
        "Meja",
        `Giliran pertama diacak: ${starter.starterName} mulai menembak!`,
        "system"
      );
    },
    [addLog, beginLocalRound, clearTimers]
  );

  const startTeamersMatch = useCallback(
    (config: {
      teamMaxHp: number;
      difficulty: Difficulty;
      playerCount: number;
      playerNames: string[];
      playerCharacters: CharacterId[];
    }) => {
      clearTimers();
      dealerBusyRef.current = false;
      teamCursorRef.current = 0;
      baseHpRef.current = config.teamMaxHp;
      saveSession(null);
      setOnlineSession(null);
      setOnlineRoom(null);
      setOnlineError(null);
      setMode("teamers");
      setDealerDifficulty(config.difficulty);
      setInMenu(false);
      setTutorialDone(false);
      setWinnerId(null);
      setLogs([]);
      setShotVisual(null);
      setCallout(null);
      setKnifeBonus(false);
      setSelectedTargetId(config.playerCount);

      const teamPlayers: PlayerState[] = Array.from(
        { length: config.playerCount },
        (_, i) => {
          const p = createInitialPlayer(
            i,
            config.playerNames[i] ?? `Pemain ${i + 1}`,
            config.teamMaxHp,
            true,
            false,
            "default"
          );
          applyCharacterStartBonuses(p);
          return p;
        }
      );
      // Dealer gets +2/3/4/5/6 bonus HP based on 2/3/4/5/6 team players
      const dealerMaxHp = config.teamMaxHp + config.playerCount;
      const dealer = createInitialPlayer(
        config.playerCount,
        `Dealer (${DEALER_LABELS[config.difficulty]})`,
        dealerMaxHp,
        true,
        true
      );

      const allTeamers = [...teamPlayers, dealer];
      const starter = pickRandomStarter(allTeamers, true);
      teamCursorRef.current = starter.teamCursor;
      beginLocalRound(1, allTeamers, starter.starterId, "teamers");
      addLog(
        1,
        "Meja",
        `Giliran pertama diacak: ${starter.starterName} mulai menembak!`,
        "system"
      );
    },
    [addLog, beginLocalRound, clearTimers]
  );

  const startTutorialMatch = useCallback(() => {
    clearTimers();
    dealerBusyRef.current = false;
    saveSession(null);
    setOnlineSession(null);
    setOnlineRoom(null);
    setOnlineError(null);
    setMode("tutorial");
    setInMenu(false);
    setTutorialStep(0);
    setTutorialDone(false);
    setWinnerId(null);
    setLogs([]);
    setShotVisual(null);
    setCallout(null);
    setTurnDirection(1);
    setSelectedTargetId(1);
    setSoloPeekedShell(null);
    setSoloWalkieIntel(null);
    setDealerKnownShell(null);
    setPrivatePeekModal(null);
    setStealModalOpen(false);
    setOvercharge(false);

    const you = createInitialPlayer(0, "Kamu", 4, true, false);
    you.hp = 3;
    you.items = ["magnifier", "knife", "medicine", "soda"];

    const dummy = createInitialPlayer(1, "Target Latihan", 4, true, false);
    dummy.items = ["walkie_talkie", "pocket_watch"];

    setRound(1);
    setPlayers([you, dummy]);
    setChambers(["blank", "live", "blank", "live", "empty", "empty"]);
    setTotalShells(4);
    setCurrentIndex(0);
    setSpentShells([]);
    setActivePlayer(0);
    setIntroMeta({ live: 2, blank: 2 });
    setRotationDeg(0);
    setIsSpinning(false);
    setPhase("playing");
    sound.load();
    addLog(
      1,
      "Panduan",
      "Mode Latihan dimulai! Ikuti 5 langkah mudah di atas meja.",
      "system"
    );
  }, [addLog, clearTimers]);

  const leaveOnlineAndReturnMenu = useCallback(async () => {
    clearTimers();
    dealerBusyRef.current = false;
    if (onlineSession) {
      const s = onlineSession;
      saveSession(null);
      setOnlineSession(null);
      setOnlineRoom(null);
      try {
        await fetch(`/api/rooms/${encodeURIComponent(s.code)}/leave`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ playerId: s.playerId, token: s.token }),
        });
      } catch {
        // Ignore network error on leave
      }
    }
    setOnlineError(null);
    setInMenu(true);
    setPhase("lobby");
    setTutorialDone(false);
    setSoloPeekedShell(null);
    setSoloWalkieIntel(null);
    setDealerKnownShell(null);
    setPrivatePeekModal(null);
    setStealModalOpen(false);
    setHandcuffModalOpen(false);
    setPendingCompassFlip(false);
    setMobileDrawer(null);
    setUnreadChat(0);
    setShotVisual(null);
    setCallout(null);
    if (window.location.search.includes("room=")) {
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, [clearTimers, onlineSession]);

  // Online API helpers
  const handleCreateOnline = useCallback(
    async (config: {
      hostName: string;
      maxPlayers: number;
      maxHp: number;
      isPublic: boolean;
      roomMode: OnlineRoomMode;
      difficulty: Difficulty;
      character: CharacterId;
    }): Promise<string | null> => {
      try {
        const res = await fetch("/api/rooms", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(config),
        });
        const data = (await res.json()) as {
          error?: string;
          roomCode: string;
          playerId: number;
          token: string;
          state: OnlineRoomSnapshot;
        };
        if (!res.ok) return data.error ?? "Gagal membuat room.";
        const session = {
          code: data.roomCode,
          playerId: data.playerId,
          token: data.token,
        };
        saveSession(session);
        setMode("online");
        setInMenu(false);
        setOnlineSession(session);
        setOnlineRoom(data.state);
        setOnlineError(null);
        setSelectedTargetId(null);
        lastOnlineShotRef.current = data.state.lastShot?.nonce ?? 0;
        lastOnlineEventRef.current = data.state.lastEvent?.nonce ?? 0;
        lastOnlineSpinRef.current = data.state.isSpinning;
        lastOnlineChatRef.current = data.state.chat.length;
        lastOnlinePhaseRef.current = data.state.phase;
        lastOnlineEmoteRef.current = Object.fromEntries(
          Object.entries(data.state.emotes ?? {}).map(([k, v]) => [Number(k), v.nonce])
        );
        return null;
      } catch {
        return "Gagal terhubung ke server room.";
      }
    },
    []
  );

  const handleJoinOnline = useCallback(
    async (config: {
      code: string;
      playerName: string;
      character: CharacterId;
    }): Promise<string | null> => {
      try {
        const res = await fetch(
          `/api/rooms/${encodeURIComponent(config.code)}/join`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              playerName: config.playerName,
              character: config.character,
            }),
          }
        );
        const data = (await res.json()) as {
          error?: string;
          roomCode: string;
          playerId: number;
          token: string;
          state: OnlineRoomSnapshot;
        };
        if (!res.ok) return data.error ?? "Gagal bergabung ke room.";
        const session = {
          code: data.roomCode,
          playerId: data.playerId,
          token: data.token,
        };
        saveSession(session);
        setMode("online");
        setInMenu(false);
        setOnlineSession(session);
        setOnlineRoom(data.state);
        setOnlineError(null);
        setSelectedTargetId(null);
        lastOnlineShotRef.current = data.state.lastShot?.nonce ?? 0;
        lastOnlineEventRef.current = data.state.lastEvent?.nonce ?? 0;
        lastOnlineSpinRef.current = data.state.isSpinning;
        lastOnlineChatRef.current = data.state.chat.length;
        lastOnlinePhaseRef.current = data.state.phase;
        lastOnlineEmoteRef.current = Object.fromEntries(
          Object.entries(data.state.emotes ?? {}).map(([k, v]) => [Number(k), v.nonce])
        );
        return null;
      } catch {
        return "Gagal terhubung ke server room.";
      }
    },
    []
  );

  const postOnline = useCallback(
    async (subPath: string, body: Record<string, unknown>) => {
      if (!onlineSession) return;
      const isTurnAction = subPath === "action" || subPath === "start";
      if (isTurnAction && actionBusyRef.current) return;
      if (isTurnAction) {
        actionBusyRef.current = true;
        setActionBusy(true);
      }
      try {
        const res = await fetch(
          `/api/rooms/${encodeURIComponent(onlineSession.code)}/${subPath}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              playerId: onlineSession.playerId,
              token: onlineSession.token,
              ...body,
            }),
          }
        );
        const data = (await res.json()) as {
          error?: string;
          state?: OnlineRoomSnapshot;
        };
        if (!res.ok) {
          setOnlineError(data.error ?? "Permintaan gagal.");
          return;
        }
        setOnlineError(null);
        if (data.state) {
          applyOnlineSnapshot(data.state, onlineSession.playerId);
        }
      } catch {
        setOnlineError("Koneksi terputus.");
      } finally {
        if (isTurnAction) {
          actionBusyRef.current = false;
          setActionBusy(false);
        }
      }
    },
    [applyOnlineSnapshot, onlineSession]
  );

  // Unified view values
  const isOnline = mode === "online" && onlineRoom !== null;
  const isTeamersActive = isOnline
    ? onlineRoom.roomMode === "teamers"
    : mode === "teamers";
  const viewPhase: GamePhase = isOnline ? onlineRoom.phase : phase;
  const viewRound = isOnline ? onlineRoom.round : round;
  const viewPlayers = isOnline ? onlineRoom.players : players;
  const viewActiveId = isOnline ? onlineRoom.activePlayer : activePlayer;
  const viewChambers = isOnline ? onlineRoom.previewChambers : chambers;
  const viewCurrentIndex = isOnline ? onlineRoom.currentIndex : currentIndex;
  const viewSpentShells = isOnline ? onlineRoom.spentShells : spentShells;
  const viewOvercharge = isOnline ? onlineRoom.overcharge : overcharge;
  const viewKnifeBonus = isOnline ? Boolean(onlineRoom.knifeBonus) : knifeBonus;
  const viewTurnDirection: 1 | -1 = isOnline
    ? onlineRoom.turnDirection ?? 1
    : turnDirection;
  const viewPendingCompass = isOnline
    ? Boolean(onlineRoom.pendingCompassFlip)
    : pendingCompassFlip;
  const viewRotationDeg = isOnline ? onlineRoom.rotationDeg : rotationDeg;
  const viewIsSpinning = isOnline ? onlineRoom.isSpinning : isSpinning;
  const viewWinnerId = isOnline ? onlineRoom.winnerId : winnerId;
  const viewLogs = isOnline ? onlineRoom.logs : logs;
  const viewCallout = isOnline ? onlineRoom.lastCallout : callout;
  const viewShotVisual = isOnline ? onlineRoom.lastShot : shotVisual;
  const viewIntroMeta = isOnline ? onlineRoom.introMeta : introMeta;
  const viewRemaining = useMemo(
    () =>
      isOnline
        ? onlineRoom.remaining
        : getRemainingCounts(chambers, currentIndex),
    [chambers, currentIndex, isOnline, onlineRoom]
  );

  const bottomPlayerId = isOnline
    ? onlineSession?.playerId ?? 0
    : mode === "dealer" || mode === "tutorial"
      ? 0
      : mode === "teamers"
        ? viewPlayers[viewActiveId]?.isDealer
          ? teamCursorRef.current
          : viewActiveId
        : viewActiveId;

  const activeEmotesMap = useMemo(() => {
    const raw = isOnline ? onlineRoom.emotes ?? {} : localEmotes;
    const filtered: Record<number, PlayerEmote> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (v && emoteTick - v.at < EMOTE_TTL_MS) {
        filtered[Number(k)] = v;
      }
    }
    return filtered;
  }, [emoteTick, isOnline, localEmotes, onlineRoom]);

  const hasVisibleEmotes = Object.keys(activeEmotesMap).length > 0;
  useEffect(() => {
    if (!hasVisibleEmotes) return;
    const id = window.setInterval(() => setEmoteTick(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [hasVisibleEmotes]);

  const handleSendEmote = useCallback(
    (emote: EmoteId) => {
      if (isOnline) {
        void postOnline("emote", { emote });
        return;
      }
      sound.emote();
      seqRef.current += 1;
      const now = Date.now();
      setEmoteTick(now);
      setLocalEmotes((prev) => ({
        ...prev,
        [bottomPlayerId]: { id: emote, at: now, nonce: seqRef.current },
      }));
    },
    [bottomPlayerId, isOnline, postOnline]
  );

  const bottomPlayer =
    viewPlayers.find((p) => p.id === bottomPlayerId) ?? viewPlayers[0];
  const activeObj =
    viewPlayers.find((p) => p.id === viewActiveId) ?? viewPlayers[0];
  const topPlayers = isTeamersActive
    ? viewPlayers.filter((p) => p.isDealer)
    : viewPlayers.filter((p) => p.id !== bottomPlayer.id);
  const teamMembers = isTeamersActive
    ? viewPlayers.filter((p) => !p.isDealer)
    : [];
  const aliveRivalsOfActive = isTeamersActive
    ? activeObj.isDealer
      ? teamMembers
      : viewPlayers.filter((p) => p.isDealer && p.hp > 0)
    : viewPlayers.filter(
        (p) => p.id !== activeObj.id && p.hp > 0 && !p.eliminated
      );

  const effectiveTargetId = useMemo(() => {
    if (
      selectedTargetId !== null &&
      aliveRivalsOfActive.some((r) => r.id === selectedTargetId)
    ) {
      return selectedTargetId;
    }
    const nextId = getNextAlivePlayerId(viewPlayers, activeObj.id);
    if (aliveRivalsOfActive.some((r) => r.id === nextId)) return nextId;
    return aliveRivalsOfActive[0]?.id ?? activeObj.id;
  }, [activeObj.id, aliveRivalsOfActive, selectedTargetId, viewPlayers]);

  const effectiveTargetObj =
    viewPlayers.find((p) => p.id === effectiveTargetId) ?? aliveRivalsOfActive[0];

  const isMyTurn = isOnline
    ? onlineRoom.status === "playing" &&
      viewPhase === "playing" &&
      viewActiveId === onlineSession?.playerId
    : viewPhase === "playing" && !activeObj.isDealer;

  const humanCanAct =
    isMyTurn &&
    !privatePeekModal &&
    !stealModalOpen &&
    !handcuffModalOpen &&
    !mirrorModalOpen &&
    !tutorialDone &&
    !actionBusy;

  // Local Pass & Play turn resolution
  const finishLocalTurn = useCallback(
    (
      shooterId: number,
      keepTurn: boolean,
      latestPlayers: PlayerState[],
      nextIdx: number,
      currentTotal: number,
      currentRound: number
    ) => {
      // Teamers mode: strict alternating Player_i <-> Dealer with shared Team HP
      if (mode === "teamers") {
        const dealer = latestPlayers.find((p) => p.isDealer);
        const humans = latestPlayers.filter((p) => !p.isDealer);
        const teamHp = humans[0]?.hp ?? 0;

        if (!dealer || dealer.hp <= 0) {
          setWinnerId(humans[0]?.id ?? 0);
          setPhase("gameover");
          sound.win();
          addLog(currentRound, "Tim Pemain", "Mengalahkan Dealer!", "system");
          return;
        }
        if (teamHp <= 0) {
          setWinnerId(dealer.id);
          setPhase("gameover");
          sound.lose();
          addLog(currentRound, dealer.name, "Mengalahkan seluruh tim!", "system");
          return;
        }

        const shooter = latestPlayers.find((p) => p.id === shooterId);
        const shooterIsDealer = Boolean(shooter?.isDealer);
        const workingPlayers = latestPlayers.map((p) => ({ ...p }));
        let skipChanged = false;
        const wShooter = workingPlayers.find((p) => p.id === shooterId);
        if (wShooter && wShooter.lockedSlots?.length) {
          wShooter.lockedSlots = [];
          skipChanged = true;
        }
        const wDealer = workingPlayers.find((p) => p.isDealer)!;
        const wHumans = workingPlayers.filter((p) => !p.isDealer);

        let effectiveDir: 1 | -1 = turnDirection;
        if (!keepTurn && pendingCompassFlip) {
          effectiveDir = turnDirection === 1 ? -1 : 1;
          setTurnDirection(effectiveDir);
          setPendingCompassFlip(false);
          addLog(
            currentRound,
            "Meja",
            `Arah giliran dibalik oleh Kompas (${effectiveDir === -1 ? "↺ berlawanan jarum jam" : "↻ searah jarum jam"}).`,
            "item"
          );
        }

        let nextId: number;
        if (keepTurn) {
          nextId = shooterId;
        } else if (shooterIsDealer) {
          // After Dealer -> next team member in rotation (respecting skipped/Borgol)
          let candidate = wHumans[teamCursorRef.current % wHumans.length];
          let guard = 0;
          while (candidate && candidate.skipped && guard < wHumans.length) {
            guard += 1;
            candidate.skipped = false;
            skipChanged = true;
            triggerCallout(`${candidate.name} TER-SKIP!`, "warn");
            addLog(currentRound, candidate.name, "Giliran dilewati (Borgol).", "warn");
            teamCursorRef.current =
              (teamCursorRef.current + effectiveDir + wHumans.length) %
              wHumans.length;
            candidate = wHumans[teamCursorRef.current % wHumans.length];
          }
          nextId = candidate.id;
        } else {
          // After Team Member -> advance team cursor, then Dealer
          teamCursorRef.current =
            (teamCursorRef.current + effectiveDir + wHumans.length) %
            wHumans.length;
          if (wDealer.skipped) {
            wDealer.skipped = false;
            skipChanged = true;
            triggerCallout(`${wDealer.name} TER-SKIP!`, "warn");
            addLog(currentRound, wDealer.name, "Giliran dilewati (Borgol).", "warn");
            nextId = wHumans[teamCursorRef.current % wHumans.length].id;
          } else {
            nextId = wDealer.id;
          }
        }

        if (skipChanged) {
          setPlayers(workingPlayers);
        }

        if (nextIdx >= currentTotal) {
          addLog(currentRound, "Meja", "Silinder kosong — memuat ronde baru...", "system");
          schedule(() => {
            beginLocalRound(currentRound + 1, workingPlayers, nextId, "teamers");
          }, 550);
          return;
        }

        setActivePlayer(nextId);
        setPhase("playing");
        return;
      }

      const aliveIds = getAlivePlayerIds(latestPlayers);
      if (aliveIds.length <= 1) {
        const winner = aliveIds[0] ?? 0;
        setWinnerId(winner);
        setPhase("gameover");
        sound.win();
        addLog(
          currentRound,
          latestPlayers.find((p) => p.id === winner)?.name ?? "Pemain",
          "Memenangkan duel!",
          "system"
        );
        return;
      }

      const shooterAlive = aliveIds.includes(shooterId);
      const cloned = latestPlayers.map((p) => ({ ...p }));
      const cShooter = cloned.find((p) => p.id === shooterId);
      if (cShooter && cShooter.lockedSlots?.length) {
        cShooter.lockedSlots = [];
        setPlayers([...cloned]);
      }

      let effectiveDir: 1 | -1 = turnDirection;
      if (!keepTurn && pendingCompassFlip) {
        effectiveDir = turnDirection === 1 ? -1 : 1;
        setTurnDirection(effectiveDir);
        setPendingCompassFlip(false);
        addLog(
          currentRound,
          "Meja",
          `Arah giliran dibalik oleh Kompas (${effectiveDir === -1 ? "↺ berlawanan jarum jam" : "↻ searah jarum jam"}).`,
          "item"
        );
      }

      if (nextIdx >= currentTotal) {
        const starter =
          keepTurn && shooterAlive
            ? shooterId
            : getNextAlivePlayerId(cloned, shooterId, effectiveDir);
        addLog(currentRound, "Meja", "Silinder kosong — memuat ronde baru...", "system");
        schedule(() => {
          beginLocalRound(currentRound + 1, cloned, starter, mode);
        }, 550);
        return;
      }

      if (keepTurn && shooterAlive) {
        setActivePlayer(shooterId);
        setPhase("playing");
        return;
      }

      let nextId = getNextAlivePlayerId(cloned, shooterId, effectiveDir);
      let guard = 0;
      while (guard < cloned.length) {
        guard += 1;
        const cand = cloned.find((p) => p.id === nextId);
        if (cand && cand.skipped) {
          cand.skipped = false;
          setPlayers([...cloned]);
          triggerCallout(`${cand.name} TER-SKIP!`, "warn");
          addLog(currentRound, cand.name, "Giliran dilewati (Borgol).", "warn");
          nextId = getNextAlivePlayerId(cloned, nextId, effectiveDir);
          continue;
        }
        break;
      }

      setActivePlayer(nextId);
      setPhase("playing");
    },
    [addLog, beginLocalRound, mode, pendingCompassFlip, schedule, triggerCallout, turnDirection]
  );

  const executeLocalShot = useCallback(
    (targetPlayerId: number) => {
      if (phase !== "playing") return;
      const shell = chambers[currentIndex];
      if (shell !== "live" && shell !== "blank") return;

      const shooterId = activePlayer;
      const targetObj = players.find((p) => p.id === targetPlayerId);
      if (!targetObj || targetObj.hp <= 0 || targetObj.eliminated) return;

      const isSelf = targetPlayerId === shooterId;
      const rawDmg =
        shell === "live"
          ? overcharge
            ? knifeBonus
              ? 3
              : 2
            : 1
          : 0;
      let dmg = rawDmg;
      let absorbedByVest = false;

      setPhase("resolving");
      setPrivatePeekModal(null);
      setStealModalOpen(false);
      setMirrorModalOpen(false);
      setSoloPeekedShell(null);
      setSoloWalkieIntel(null);
      setDealerKnownShell(null);

      const nextPlayers = players.map((p) => ({
        ...p,
        stats: { ...p.stats },
      }));
      const shooter = nextPlayers.find((p) => p.id === shooterId)!;
      const target = nextPlayers.find((p) => p.id === targetPlayerId)!;
      shooter.stats.shotsFired += 1;

      // Defender passive: every 2 self-shots (LIVE or BLANK), 10% chance to gain +1 Rompi
      let defenderProcced = false;
      if (isSelf && !shooter.isDealer && shooter.character === "defender") {
        shooter.selfShots = (shooter.selfShots ?? 0) + 1;
        if (shooter.selfShots % 2 === 0 && Math.random() < DEFENDER_VEST_CHANCE) {
          defenderProcced = true;
          sound.passive();
          if (mode === "teamers") {
            for (const p of nextPlayers) {
              if (!p.isDealer) setVestCharges(p, getVestCharges(p) + 1);
            }
          } else {
            setVestCharges(shooter, getVestCharges(shooter) + 1);
          }
          addLog(
            round,
            shooter.name,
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
          if (mode === "teamers" && !target.isDealer) {
            for (const p of nextPlayers) {
              if (!p.isDealer) setVestCharges(p, Math.max(0, vestCharges - 1));
            }
          } else {
            setVestCharges(target, vestCharges - 1);
          }
        }
        if (dmg > 0) {
          if (mode === "teamers" && !target.isDealer) {
            // Shared Team HP: every teammate drops HP together!
            const newTeamHp = Math.max(0, target.hp - dmg);
            for (const p of nextPlayers) {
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
          shooter.stats.liveHitsDealt += 1;
          shooter.stats.damageDealt += dmg;
        }
        if (absorbedByVest && dmg === 0) {
          sound.armorBlock();
        } else {
          sound.live(overcharge);
          setShaking(true);
          schedule(() => setShaking(false), 460);
        }
        triggerCallout(
          absorbedByVest
            ? dmg === 0
              ? "ROMPI MENAHAN! 0 DMG"
              : `ROMPI −1 DMG! Sisa −${dmg} HP`
            : overcharge
              ? knifeBonus
                ? `LIVE! −${dmg} HP (3×)`
                : `LIVE! −${dmg} HP (2×)`
              : `LIVE! −${dmg} HP`,
          absorbedByVest && dmg === 0 ? "item" : "live"
        );
        addLog(
          round,
          shooter.name,
          absorbedByVest
            ? dmg === 0
              ? `${isSelf ? "Uji diri" : `Menembak ${target.name}`} → LIVE, tetapi Rompi menahan seluruh damage!`
              : `${isSelf ? "Uji diri" : `Menembak ${target.name}`} → LIVE (−${dmg} HP, 1 DMG ditahan Rompi).`
            : mode === "teamers" && !target.isDealer
              ? isSelf
                ? `Uji diri → LIVE (HP Team −${dmg})!`
                : `Menembak ${target.name} → LIVE (HP Team −${dmg})!`
              : isSelf
                ? `Menguji diri sendiri → LIVE (−${dmg} HP).`
                : `Menembak ${target.name} → LIVE (−${dmg} HP).`,
          absorbedByVest && dmg === 0 ? "item" : "live"
        );
      } else {
        if (isSelf) shooter.stats.blanksSurvived += 1;
        sound.blank();
        triggerCallout(
          defenderProcced
            ? "BLANK! +1 GILIRAN & +1 ROMPI"
            : isSelf
              ? "BLANK! +1 GILIRAN"
              : "BLANK!",
          defenderProcced ? "item" : "blank"
        );
        addLog(
          round,
          shooter.name,
          isSelf
            ? "Menguji diri sendiri → BLANK (dapat giliran lagi!)."
            : `Menembak ${target.name} → BLANK.`,
          "blank"
        );
      }

      seqRef.current += 1;
      setShotVisual({
        kind: shell,
        targetId: targetPlayerId,
        damage: dmg,
        nonce: seqRef.current,
      });

      setPlayers(nextPlayers);
      setOvercharge(false);
      setKnifeBonus(false);

      const nextIdx = currentIndex + 1;
      setSpentShells((prev) => [...prev, shell]);
      setCurrentIndex(nextIdx);
      setRotationDeg((prev) => prev - 60);

      schedule(() => {
        if (mode === "tutorial") {
          setActivePlayer(0);
          setPhase("playing");
          if (tutorialStep === 1 && isSelf && shell === "blank") {
            setTutorialStep(2);
          } else if (tutorialStep === 3 && !isSelf && shell === "live") {
            setTutorialStep(4);
          }
          return;
        }
        finishLocalTurn(
          shooterId,
          isSelf && shell === "blank",
          nextPlayers,
          nextIdx,
          totalShells,
          round
        );
      }, 950);
    },
    [
      activePlayer,
      addLog,
      chambers,
      currentIndex,
      finishLocalTurn,
      mode,
      overcharge,
      phase,
      players,
      round,
      schedule,
      totalShells,
      triggerCallout,
      tutorialStep,
    ]
  );

  const executeLocalItem = useCallback(
    (
      item: ItemId,
      stealTarget?: { targetPlayerId: number; itemIndex: number },
      slotIndex?: number
    ) => {
      if (phase !== "playing") return;
      const actorId = activePlayer;
      const actorObj = players.find((p) => p.id === actorId);
      if (!actorObj) return;

      const lockedSet = new Set(actorObj.lockedSlots ?? []);
      const idxInHand =
        slotIndex !== undefined &&
        slotIndex >= 0 &&
        slotIndex < actorObj.items.length &&
        actorObj.items[slotIndex] === item
          ? slotIndex
          : actorObj.items.findIndex((it, i) => it === item && !lockedSet.has(i));
      if (idxInHand === -1) return;

      const remaining = getRemainingCounts(chambers, currentIndex);
      if (
        isItemDisabledForPlayer({
          item,
          actor: actorObj,
          players,
          overcharge,
          remainingTotal: remaining.total,
          slotIndex: idxInHand,
        })
      ) {
        return;
      }

      const nextPlayers = players.map((p) => ({
        ...p,
        items: [...p.items],
        lockedSlots: [...(p.lockedSlots ?? [])],
        stats: { ...p.stats },
      }));
      const actor = nextPlayers.find((p) => p.id === actorId)!;
      removeItemAtIndex(actor, idxInHand);
      actor.stats.itemsUsed += 1;

      if (item === "knife") {
        if (overcharge) return;
        let bonus = false;
        if (!actor.isDealer && actor.character === "attacker") {
          if (Math.random() < ATTACKER_KNIFE_BONUS_CHANCE) {
            bonus = true;
            setKnifeBonus(true);
            sound.passive();
          } else {
            sound.knife();
          }
        } else {
          sound.knife();
        }
        setOvercharge(true);
        setPlayers(nextPlayers);
        triggerCallout(
          bonus ? "ATTACKER! +1 DMG (3×)" : "PISAU! 2× DMG",
          "item"
        );
        addLog(
          round,
          actor.name,
          bonus
            ? "Memakai Pisau → Pasif Attacker aktif! (+1 DMG tambahan, total 3 DMG)."
            : "Memakai Pisau (tembakan LIVE berikutnya 2 DMG).",
          "item"
        );
        if (mode === "tutorial" && tutorialStep === 2) {
          setTutorialStep(3);
        }
      } else if (item === "magnifier") {
        const nextShell = chambers[currentIndex];
        if (nextShell !== "live" && nextShell !== "blank") return;
        sound.peek();
        setPlayers(nextPlayers);
        if (actor.isDealer) {
          setDealerKnownShell(nextShell);
          triggerCallout(`${actor.name} memakai Kaca Pembesar`, "item");
          addLog(round, actor.name, "Melihat isi peluru saat ini (Kaca Pembesar).", "item");
        } else if (mode === "dealer" || mode === "tutorial" || mode === "teamers") {
          setSoloPeekedShell(nextShell);
          triggerCallout(
            `LIHAT: ${nextShell === "live" ? "LIVE" : "BLANK"}`,
            nextShell
          );
          addLog(round, actor.name, `Kaca Pembesar → ${nextShell.toUpperCase()}.`, "item");
          if (mode === "tutorial" && tutorialStep === 0) {
            setTutorialStep(1);
          }
        } else {
          setPrivatePeekModal({
            playerName: actor.name,
            title: "Kaca Pembesar",
            shell: nextShell,
            subtitle: "Isi peluru saat ini adalah:",
          });
          addLog(round, actor.name, "Melihat isi peluru saat ini secara rahasia.", "item");
        }
      } else if (item === "soda") {
        const popped = chambers[currentIndex];
        if (popped !== "live" && popped !== "blank") return;
        if (popped === "live") sound.ejectLive();
        else sound.ejectBlank();
        setPhase("resolving");
        setPrivatePeekModal(null);
        setSoloPeekedShell(null);
        setSoloWalkieIntel(null);
        setDealerKnownShell(null);
        setPlayers(nextPlayers);

        const nextIdx = currentIndex + 1;
        setSpentShells((prev) => [...prev, popped]);
        setCurrentIndex(nextIdx);
        setRotationDeg((prev) => prev - 60);

        seqRef.current += 1;
        setShotVisual({
          kind: popped === "live" ? "eject_live" : "eject_blank",
          targetId: null,
          damage: 0,
          nonce: seqRef.current,
        });
        triggerCallout(`DIBUANG: ${popped === "live" ? "LIVE" : "BLANK"}`, popped);
        addLog(
          round,
          actor.name,
          `Minum Soda → mengeluarkan ${popped.toUpperCase()}.`,
          popped
        );

        schedule(() => {
          if (nextIdx >= totalShells) {
            beginLocalRound(round + 1, nextPlayers, actorId, mode);
          } else {
            setPhase("playing");
          }
        }, 780);
      } else if (item === "gloves") {
        const victim = stealTarget
          ? nextPlayers.find((p) => {
              if (
                p.id !== stealTarget.targetPlayerId ||
                p.id === actorId ||
                p.hp <= 0 ||
                p.eliminated
              ) {
                return false;
              }
              const prot = new Set(p.protectedSlots ?? []);
              return p.items.some((it, idx) => it !== "gloves" && !prot.has(idx));
            })
          : getStealablePlayers(nextPlayers, actorId)[0];
        if (!victim) return;
        const protSet = new Set(victim.protectedSlots ?? []);
        const stealIdx =
          stealTarget &&
          stealTarget.itemIndex >= 0 &&
          stealTarget.itemIndex < victim.items.length
            ? stealTarget.itemIndex
            : victim.items.findIndex((it, idx) => it !== "gloves" && !protSet.has(idx));
        if (
          stealIdx === -1 ||
          victim.items[stealIdx] === "gloves" ||
          protSet.has(stealIdx)
        ) {
          return;
        }
        const stolen = removeItemAtIndex(victim, stealIdx)!;
        actor.items.push(stolen);
        actor.stats.itemsStolen += 1;
        sound.steal();
        setPlayers(nextPlayers);
        triggerCallout(`AMBIL ${ITEM_DEFS[stolen].name.toUpperCase()}!`, "item");
        addLog(
          round,
          actor.name,
          `Sarung Tangan → mengambil ${ITEM_DEFS[stolen].name} dari ${victim.name}.`,
          "item"
        );
      } else if (item === "medicine") {
        sound.heal();
        if (mode === "teamers" && !actor.isDealer) {
          const healed = Math.min(actor.maxHp, actor.hp + 1);
          for (const p of nextPlayers) {
            if (!p.isDealer) p.hp = healed;
          }
          triggerCallout("HP TEAM +1", "item");
          addLog(round, actor.name, "Memakai Obat (HP Team +1).", "item");
        } else {
          actor.hp = Math.min(actor.maxHp, actor.hp + 1);
          triggerCallout("+1 HP PULIH", "item");
          addLog(round, actor.name, "Memakai Obat (+1 HP).", "item");
        }
        setPlayers(nextPlayers);
        if (mode === "tutorial" && tutorialStep === 4) {
          sound.win();
          setTutorialDone(true);
          addLog(round, "Panduan", "Selamat! Kamu sudah menguasai dasar Gun Roulette.", "system");
        }
      } else if (item === "lever") {
        sound.lever();
        const inverted = invertRemainingShells(chambers, currentIndex, totalShells);
        setChambers(inverted);
        setSoloPeekedShell((prev) =>
          prev === "live" ? "blank" : prev === "blank" ? "live" : prev
        );
        setDealerKnownShell((prev) =>
          prev === "live" ? "blank" : prev === "blank" ? "live" : prev
        );
        setSoloWalkieIntel((prev) =>
          prev
            ? { ...prev, shell: prev.shell === "live" ? "blank" : "live" }
            : prev
        );
        setPlayers(nextPlayers);
        triggerCallout("TUAS! LIVE ↔ BLANK DIBALIK", "item");
        addLog(
          round,
          actor.name,
          "Menarik Tuas → membalik semua peluru (LIVE ↔ BLANK).",
          "item"
        );
      } else if (item === "pocket_watch") {
        sound.spin();
        const respun = respinRemaining(chambers, currentIndex, totalShells);
        setChambers(respun);
        setPrivatePeekModal(null);
        setSoloPeekedShell(null);
        setSoloWalkieIntel(null);
        setDealerKnownShell(null);
        setPlayers(nextPlayers);
        setPhase("resolving");
        setIsSpinning(true);
        setRotationDeg((prev) => prev - 720);
        triggerCallout("JAM SAKU! PELURU DIACAK", "item");
        addLog(round, actor.name, "Memakai Jam Saku (mengacak isi peluru).", "item");
        schedule(() => {
          setIsSpinning(false);
          setPhase("playing");
        }, 1050);
      } else if (item === "walkie_talkie") {
        const intel = pickRandomRemainingShell(chambers, currentIndex, totalShells);
        if (!intel) return;
        sound.walkie();
        setPlayers(nextPlayers);
        if (actor.isDealer) {
          if (intel.relativeSlot === 1) setDealerKnownShell(intel.shell);
          triggerCallout(`${actor.name} memakai Walkie Talkie`, "item");
          addLog(round, actor.name, "Menyadap 1 isi peluru acak (Walkie Talkie).", "item");
        } else if (mode === "dealer" || mode === "tutorial" || mode === "teamers") {
          setSoloWalkieIntel(intel);
          triggerCallout(
            `SINYAL #${intel.relativeSlot}: ${intel.shell.toUpperCase()}`,
            intel.shell
          );
          addLog(
            round,
            actor.name,
            `Walkie Talkie → slot ke-${intel.relativeSlot} adalah ${intel.shell.toUpperCase()}.`,
            "item"
          );
        } else {
          setPrivatePeekModal({
            playerName: actor.name,
            title: "Walkie Talkie",
            shell: intel.shell,
            subtitle: `Sinyal acak — Slot ke-${intel.relativeSlot} dari sekarang:`,
          });
          addLog(round, actor.name, "Menyadap 1 isi peluru acak secara rahasia.", "item");
        }
      } else if (item === "handcuffs") {
        const victim = stealTarget
          ? nextPlayers.find(
              (p) =>
                p.id === stealTarget.targetPlayerId &&
                p.id !== actorId &&
                p.hp > 0 &&
                !p.eliminated &&
                !p.skipped
            )
          : getHandcuffablePlayers(nextPlayers, actorId)[0];
        if (!victim) return;
        victim.skipped = true;
        sound.handcuff();
        setPlayers(nextPlayers);
        triggerCallout(`${victim.name} DIBORGOL!`, "warn");
        addLog(
          round,
          actor.name,
          `Memborgol ${victim.name} (lewat 1 giliran).`,
          "warn"
        );
      } else if (item === "lighter") {
        const candidates = getLighterTargets(nextPlayers, actorId).filter(
          (p) => mode !== "teamers" || Boolean(actor.isDealer) !== Boolean(p.isDealer)
        );
        const victim =
          stealTarget?.targetPlayerId !== undefined
            ? candidates.find((p) => p.id === stealTarget.targetPlayerId) ??
              candidates[0]
            : candidates[Math.floor(Math.random() * candidates.length)];
        if (!victim) return;
        const vLocked = new Set(victim.lockedSlots ?? []);
        const unlockedSlots = victim.items
          .map((_, i) => i)
          .filter((i) => !vLocked.has(i));
        if (unlockedSlots.length === 0) return;
        const pickSlot =
          unlockedSlots[Math.floor(Math.random() * unlockedSlots.length)];
        victim.lockedSlots = [...(victim.lockedSlots ?? []), pickSlot];
        sound.lighter();
        setPlayers(nextPlayers);
        triggerCallout(`SLOT #${pickSlot + 1} ${victim.name} DIKUNCI!`, "warn");
        addLog(
          round,
          actor.name,
          `Korek Api → mengunci slot #${pickSlot + 1} (${ITEM_DEFS[victim.items[pickSlot]].name}) milik ${victim.name}.`,
          "warn"
        );
      } else if (item === "bell") {
        const beforeLen = actor.items.length;
        actor.items = dealItems(actor.items, nextPlayers.length, 1);
        const gained =
          actor.items.length > beforeLen ? actor.items[actor.items.length - 1] : null;
        sound.bell();
        setPlayers(nextPlayers);
        setPhase("resolving");
        triggerCallout(
          gained
            ? `${actor.name} LEWAT · +1 ${ITEM_DEFS[gained].name.toUpperCase()}`
            : `${actor.name} LEWAT GILIRAN`,
          "warn"
        );
        addLog(
          round,
          actor.name,
          gained
            ? `Membunyikan Lonceng Bel (lewat giliran tanpa menembak, +1 item acak: ${ITEM_DEFS[gained].name}).`
            : "Membunyikan Lonceng Bel (melewati giliran sendiri tanpa menembak).",
          "warn"
        );
        schedule(() => {
          finishLocalTurn(
            actorId,
            false,
            nextPlayers,
            currentIndex,
            totalShells,
            round
          );
        }, 700);
      } else if (item === "mirror") {
        const copyCandidates = actor.items
          .map((it, i) => ({ it, i }))
          .filter((x) => x.it !== "mirror");
        if (copyCandidates.length === 0) return;
        let targetItem: ItemId | undefined;
        if (stealTarget && stealTarget.itemIndex !== undefined) {
          const adjustedIdx =
            stealTarget.itemIndex > idxInHand
              ? stealTarget.itemIndex - 1
              : stealTarget.itemIndex;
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
        sound.mirror();
        setPlayers(nextPlayers);
        triggerCallout(
          `MIRROR! SALIN ${ITEM_DEFS[chosen].name.toUpperCase()}`,
          "item"
        );
        addLog(
          round,
          actor.name,
          `Memakai Mirror (Tactical) → menyalin ${ITEM_DEFS[chosen].name}.`,
          "item"
        );
      } else if (item === "compass") {
        if (pendingCompassFlip) return;
        sound.compass();
        setPendingCompassFlip(true);
        setPlayers(nextPlayers);
        triggerCallout("KOMPAS SIAP! ARAH DIBALIK SETELAH GILIRAN", "item");
        addLog(
          round,
          actor.name,
          "Memakai Kompas → arah urutan giliran akan dibalik setelah giliran ini selesai.",
          "item"
        );
      }
    },
    [
      activePlayer,
      addLog,
      beginLocalRound,
      chambers,
      currentIndex,
      finishLocalTurn,
      mode,
      overcharge,
      pendingCompassFlip,
      phase,
      players,
      round,
      schedule,
      totalShells,
      triggerCallout,
      tutorialStep,
    ]
  );

  // Unified action dispatchers
  const handleShoot = useCallback(
    (target: "self" | "rival") => {
      const targetId = target === "self" ? activeObj.id : effectiveTargetId;
      if (isOnline) {
        void postOnline("action", { action: { type: "shoot", targetPlayerId: targetId } });
      } else {
        executeLocalShot(targetId);
      }
    },
    [activeObj.id, effectiveTargetId, executeLocalShot, isOnline, postOnline]
  );

  const handleUseItem = useCallback(
    (item: ItemId, slotIndex: number) => {
      if (item === "knife" && viewOvercharge) return;
      if (item === "compass" && viewPendingCompass) return;
      if (item === "gloves") {
        setStealModalOpen(true);
        return;
      }
      if (item === "mirror") {
        const copyable = bottomPlayer.items.filter((it) => it !== "mirror");
        if (copyable.length === 0) return;
        const distinct = new Set(copyable);
        if (distinct.size === 1) {
          const itemIdx = bottomPlayer.items.findIndex((it) => it !== "mirror");
          if (isOnline) {
            void postOnline("action", {
              action: {
                type: "use_item",
                item: "mirror",
                itemIndex: itemIdx,
                slotIndex,
              },
            });
          } else {
            executeLocalItem(
              "mirror",
              { targetPlayerId: bottomPlayer.id, itemIndex: itemIdx },
              slotIndex
            );
          }
          return;
        }
        mirrorSlotRef.current = slotIndex;
        sound.click();
        setMirrorModalOpen(true);
        return;
      }
      if (item === "handcuffs") {
        const targets = isTeamersActive
          ? getHandcuffablePlayers(viewPlayers, bottomPlayer.id).filter(
              (p) => p.isDealer
            )
          : getHandcuffablePlayers(viewPlayers, bottomPlayer.id);
        if (targets.length === 0) return;
        if (targets.length === 1) {
          if (isOnline) {
            void postOnline("action", {
              action: {
                type: "use_item",
                item: "handcuffs",
                targetPlayerId: targets[0].id,
                slotIndex,
              },
            });
          } else {
            executeLocalItem(
              "handcuffs",
              { targetPlayerId: targets[0].id, itemIndex: 0 },
              slotIndex
            );
          }
          return;
        }
        sound.click();
        setHandcuffModalOpen(true);
        return;
      }
      if (isOnline) {
        // SFX plays from server snapshot's lastEvent so sender and opponents stay synced without double-audio
        void postOnline("action", { action: { type: "use_item", item, slotIndex } });
      } else {
        executeLocalItem(item, undefined, slotIndex);
      }
    },
    [
      bottomPlayer.id,
      bottomPlayer.items,
      executeLocalItem,
      isOnline,
      isTeamersActive,
      postOnline,
      viewOvercharge,
      viewPendingCompass,
      viewPlayers,
    ]
  );

  const handleMirrorPick = useCallback(
    (itemIndex: number) => {
      setMirrorModalOpen(false);
      const slotIndex = mirrorSlotRef.current;
      mirrorSlotRef.current = undefined;
      if (isOnline) {
        void postOnline("action", {
          action: { type: "use_item", item: "mirror", itemIndex, slotIndex },
        });
      } else {
        executeLocalItem(
          "mirror",
          { targetPlayerId: bottomPlayer.id, itemIndex },
          slotIndex
        );
      }
    },
    [bottomPlayer.id, executeLocalItem, isOnline, postOnline]
  );

  const handleHandcuffPick = useCallback(
    (targetPlayerId: number) => {
      setHandcuffModalOpen(false);
      if (isOnline) {
        void postOnline("action", {
          action: { type: "use_item", item: "handcuffs", targetPlayerId },
        });
      } else {
        executeLocalItem("handcuffs", { targetPlayerId, itemIndex: 0 });
      }
    },
    [executeLocalItem, isOnline, postOnline]
  );

  const handleStealPick = useCallback(
    (targetPlayerId: number, itemIndex: number) => {
      setStealModalOpen(false);
      if (isOnline) {
        void postOnline("action", {
          action: { type: "use_item", item: "gloves", targetPlayerId, itemIndex },
        });
      } else {
        executeLocalItem("gloves", { targetPlayerId, itemIndex });
      }
    },
    [executeLocalItem, isOnline, postOnline]
  );

  const handleSkipIntro = useCallback(() => {
    if (isOnline) {
      void postOnline("action", { action: { type: "skip_intro" } });
      return;
    }
    if (phase !== "round_intro" || isSpinning) return;
    clearTimers();
    setIsSpinning(true);
    setRotationDeg((prev) => Math.ceil(prev / 360) * 360 + 720);
    sound.spin();
    schedule(() => {
      setIsSpinning(false);
      setPhase("playing");
    }, 1050);
  }, [clearTimers, isOnline, isSpinning, phase, postOnline, schedule]);

  const handleRematch = useCallback(() => {
    if (isOnline) {
      void postOnline("action", { action: { type: "rematch" } });
      return;
    }
    if (mode === "tutorial") {
      startTutorialMatch();
      return;
    }
    clearTimers();
    dealerBusyRef.current = false;
    teamCursorRef.current = 0;
    setWinnerId(null);
    setLogs([]);
    setShotVisual(null);
    setCallout(null);
    setTurnDirection(1);
    setKnifeBonus(false);
    const resetPlayers = players.map((p) => {
      const created = createInitialPlayer(
        p.id,
        p.name,
        p.isDealer ? p.maxHp : baseHpRef.current,
        true,
        p.isDealer,
        mode === "teamers" ? "default" : p.character ?? "default"
      );
      applyCharacterStartBonuses(created);
      return created;
    });
    const starter = pickRandomStarter(resetPlayers, mode === "teamers");
    teamCursorRef.current = starter.teamCursor;
    beginLocalRound(1, resetPlayers, starter.starterId, mode);
    addLog(
      1,
      "Meja",
      `Giliran pertama diacak: ${starter.starterName} mulai menembak!`,
      "system"
    );
  }, [addLog, beginLocalRound, clearTimers, isOnline, mode, players, postOnline, startTutorialMatch]);

  // Dealer AI turn (runs in optional solo Practice vs Dealer and Co-op Teamers modes)
  useEffect(() => {
    if ((mode !== "dealer" && mode !== "teamers") || phase !== "playing") {
      dealerBusyRef.current = false;
      return;
    }
    const actor = players.find((p) => p.id === activePlayer);
    if (!actor || !actor.isDealer) {
      dealerBusyRef.current = false;
      return;
    }
    if (dealerBusyRef.current) return;
    dealerBusyRef.current = true;

    const rival =
      mode === "teamers"
        ? players.find((p) => !p.isDealer && p.id === teamCursorRef.current) ??
          players.find((p) => !p.isDealer) ??
          players[0]
        : players.find((p) => p.id !== actor.id) ?? players[0];
    const counts = getRemainingCounts(chambers, currentIndex);
    const decision = decideDealerAction({
      difficulty: dealerDifficulty,
      dealer: actor,
      rival,
      liveRemaining: counts.live,
      blankRemaining: counts.blank,
      knownNext: dealerKnownShell,
      overchargeActive: overcharge,
    });

    const thinkMs = decision.type === "item" ? 850 : 1050;
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      dealerBusyRef.current = false;
      if (decision.type === "item") {
        executeLocalItem(
          decision.item,
          decision.targetPlayerId !== undefined
            ? {
                targetPlayerId: decision.targetPlayerId,
                itemIndex: decision.itemIndex ?? 0,
              }
            : undefined
        );
      } else {
        executeLocalShot(decision.target === "self" ? actor.id : rival.id);
      }
    }, thinkMs);
    timersRef.current.push(id);

    return () => {
      window.clearTimeout(id);
      timersRef.current = timersRef.current.filter((t) => t !== id);
      dealerBusyRef.current = false;
    };
  }, [
    activePlayer,
    chambers,
    currentIndex,
    dealerDifficulty,
    dealerKnownShell,
    executeLocalItem,
    executeLocalShot,
    mode,
    overcharge,
    phase,
    players,
  ]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const k = e.key.toLowerCase();
      if (k === "m") {
        toggleMute();
        return;
      }
      if (k === "r" && viewPhase === "gameover" && !inMenu) {
        if (!isOnline || onlineSession?.playerId === onlineRoom?.hostPlayerId) {
          handleRematch();
        }
        return;
      }
      if (k === "escape") {
        setRulesOpen(false);
        setPrivatePeekModal(null);
        setStealModalOpen(false);
        setHandcuffModalOpen(false);
        setMobileDrawer(null);
        return;
      }
      if (humanCanAct && !rulesOpen && !tourOpen && !inMenu) {
        const allowRival = mode !== "tutorial" || tutorialStep === 3;
        const allowSelf = mode !== "tutorial" || tutorialStep === 1;
        if (k === "a" && allowRival) handleShoot("rival");
        else if (k === "s" && allowSelf) handleShoot("self");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    handleRematch,
    handleShoot,
    humanCanAct,
    inMenu,
    isOnline,
    mode,
    onlineRoom?.hostPlayerId,
    onlineSession?.playerId,
    rulesOpen,
    toggleMute,
    tourOpen,
    tutorialStep,
    viewPhase,
  ]);

  const onlinePeekNonce = isOnline ? onlineRoom.myPeekNonce : 0;
  const showOnlinePeekPill =
    Boolean(isOnline && onlineRoom.myPeek && onlinePeekNonce > 0) &&
    onlinePeekNonce !== dismissedPeekNonce;

  const onlineWalkieNonce = isOnline ? onlineRoom.myWalkieNonce : 0;
  const showOnlineWalkiePill =
    Boolean(isOnline && onlineRoom.myWalkieIntel && onlineWalkieNonce > 0) &&
    onlineWalkieNonce !== dismissedWalkieNonce;

  const statusLabel =
    viewPhase === "round_intro"
      ? `MEMUAT: ${viewIntroMeta.live} LIVE · ${viewIntroMeta.blank} BLANK`
      : viewPhase === "resolving"
        ? viewIsSpinning
          ? "MEMUTAR SILINDER..."
          : "MEMPROSES..."
        : viewPhase === "gameover"
          ? "PERMAINAN SELESAI"
          : activeObj.isDealer
            ? `${activeObj.name.toUpperCase()} BERPIKIR...`
            : `GILIRAN ${activeObj.name.toUpperCase()}`;

  const stealableTargets = isTeamersActive
    ? getStealablePlayers(viewPlayers, bottomPlayer.id).filter((p) => p.isDealer)
    : getStealablePlayers(viewPlayers, bottomPlayer.id);
  const handcuffableTargets = isTeamersActive
    ? getHandcuffablePlayers(viewPlayers, bottomPlayer.id).filter((p) => p.isDealer)
    : getHandcuffablePlayers(viewPlayers, bottomPlayer.id);

  // Auto-close modals if targets become empty
  useEffect(() => {
    if (stealModalOpen && stealableTargets.length === 0) {
      setStealModalOpen(false);
    }
    if (handcuffModalOpen && handcuffableTargets.length === 0) {
      setHandcuffModalOpen(false);
    }
  }, [handcuffModalOpen, handcuffableTargets.length, stealModalOpen, stealableTargets.length]);

  const handleCopy = async (kind: "code" | "link") => {
    if (!onlineRoom) return;
    const text =
      kind === "code"
        ? onlineRoom.code
        : `${window.location.origin}/?room=${onlineRoom.code}`;
    let ok = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      // Fallback for plain HTTP LAN access (e.g. http://192.168.x.x:3099)
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.left = "-9999px";
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand("copy");
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopiedType(kind);
      schedule(() => setCopiedType(null), 1600);
    } else {
      setOnlineError(`Salin manual: ${text}`);
    }
  };

  const meInOnline = isOnline
    ? onlineRoom.players.find((p) => p.id === onlineSession?.playerId)
    : null;
  const amHost = Boolean(
    isOnline && onlineSession?.playerId === onlineRoom?.hostPlayerId
  );
  const allReady = Boolean(
    isOnline &&
      onlineRoom.players.length >= 2 &&
      onlineRoom.players.every((p) => p.id === onlineRoom.hostPlayerId || p.ready)
  );

  const isInActiveTable =
    !inMenu && !(isOnline && onlineRoom.status === "waiting");

  return (
    <div
      className={`table-surface felt-grid relative flex flex-col ${
        isInActiveTable
          ? "h-[100dvh] max-h-[100dvh] overflow-hidden md:h-auto md:max-h-none md:min-h-screen md:overflow-visible"
          : "min-h-screen"
      } ${shaking ? "animate-shake" : ""}`}
    >
      {/* Top Navbar */}
      <header
        className={`mx-auto flex w-full max-w-5xl shrink-0 items-center justify-between ${
          isInActiveTable
            ? "px-3 pt-2 pb-1 md:px-4 md:pt-4 md:pb-2"
            : "px-4 pt-4 pb-2"
        }`}
      >
        <button
          type="button"
          onClick={() => void leaveOnlineAndReturnMenu()}
          className="group flex items-center gap-2 text-left md:gap-2.5"
        >
          <div
            className={`flex items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-300 transition group-hover:border-amber-300/70 group-hover:bg-amber-500/20 ${
              isInActiveTable ? "h-8 w-8 md:h-9 md:w-9" : "h-9 w-9"
            }`}
          >
            <Crosshair className={isInActiveTable ? "h-4 w-4 md:h-5 md:w-5" : "h-5 w-5"} />
          </div>
          <div>
            <h1
              className={`font-display font-bold tracking-[0.12em] text-amber-100 ${
                isInActiveTable
                  ? "text-sm sm:text-base md:text-lg"
                  : "text-base sm:text-lg"
              }`}
            >
              GUN ROULETTE
            </h1>
            <p className="hidden font-mono text-[10px] tracking-[0.2em] text-amber-300/60 uppercase sm:block">
              Online Non-NPC · Latihan Solo
            </p>
          </div>
        </button>

        <div className="flex items-center gap-2">
          {/* Quick Tour button in top-right before PLAY A GAME */}
          {inMenu && menuScreen === "home" && (
            <button
              type="button"
              onClick={() => setTourOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/12 px-3 text-xs font-semibold text-amber-200 shadow-[0_0_16px_rgba(212,162,76,0.16)] transition hover:border-amber-300 hover:bg-amber-500/20"
              title="Buka tur singkat cara bermain"
            >
              <Compass className="h-4 w-4" />
              <span>Tur Singkat</span>
            </button>
          )}
          {isOnline && (
            <span
              className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] sm:inline-flex ${
                sseConnected
                  ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-200"
                  : "border-amber-500/35 bg-amber-500/10 text-amber-200"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  sseConnected ? "bg-emerald-400" : "bg-amber-400"
                }`}
              />
              {sseConnected ? "LIVE" : "SYNC"}
            </span>
          )}
          {!inMenu && (
            <button
              type="button"
              onClick={() => void leaveOnlineAndReturnMenu()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-stone-700/80 bg-black/40 px-3 text-xs font-medium text-stone-300 transition hover:border-amber-500/40 hover:text-amber-100"
              title="Kembali ke menu utama"
            >
              <Home className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Menu</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setRulesOpen(true)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-stone-700/80 bg-black/40 text-stone-300 transition hover:border-amber-500/40 hover:text-amber-100"
            aria-label="Aturan permainan"
            title="Cara bermain & daftar alat"
          >
            <HelpCircle className="h-4 w-4" />
          </button>
          {!authLoading &&
            (authUser ? (
              <div className="inline-flex h-9 items-center gap-1 rounded-xl border border-amber-500/35 bg-black/45 p-1 text-xs text-stone-200">
                <button
                  type="button"
                  onClick={() => {
                    setAccountModalOpen(true);
                    void fetchAccount();
                  }}
                  title="Buka profil akun (Level, EXP, Gold)"
                  className="inline-flex h-full items-center gap-1.5 rounded-lg px-1.5 transition hover:bg-amber-500/15"
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500/20 font-mono text-[10px] font-bold text-amber-200 uppercase">
                    {(account?.displayName || authUser.name).slice(0, 1)}
                  </span>
                  <span className="hidden rounded bg-amber-500/15 px-1 py-0.5 font-mono text-[9px] font-bold text-amber-200 sm:inline">
                    Lv.{account?.level ?? 1}
                  </span>
                  <span className="hidden items-center gap-0.5 font-mono text-[10px] font-bold text-yellow-300 md:inline-flex">
                    <Coins className="h-3 w-3" />
                    {(account?.gold ?? 100).toLocaleString("id-ID")}
                  </span>
                  <span className="hidden max-w-[90px] truncate font-medium lg:inline">
                    {account?.displayName || authUser.name}
                  </span>
                  {authUser.role === "admin" && (
                    <span className="hidden rounded bg-fuchsia-500/20 px-1 py-0.5 font-mono text-[8px] font-bold text-fuchsia-200 uppercase xl:inline">
                      Admin
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void (async () => {
                      await leaveOnlineAndReturnMenu();
                      await authClient.signOut();
                      setAuthUser(null);
                      setAccount(null);
                      setAccountHistory([]);
                    })();
                  }}
                  title="Keluar akun"
                  aria-label="Keluar akun"
                  className="rounded p-1 text-stone-400 transition hover:bg-red-950/60 hover:text-red-300"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAuthHint(undefined);
                  setAuthModalOpen(true);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/12 px-3 text-xs font-semibold text-amber-200 transition hover:border-amber-300 hover:bg-amber-500/20"
                title="Masuk atau daftar akun"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Masuk</span>
              </button>
            ))}
          <button
            type="button"
            data-sfx="custom"
            onClick={toggleMute}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-stone-700/80 bg-black/40 text-stone-300 transition hover:border-amber-500/40 hover:text-amber-100"
            aria-label={muted ? "Aktifkan suara" : "Matikan suara"}
            title={muted ? "Unmute (M)" : "Mute (M)"}
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-stone-500" />
            ) : (
              <Volume2 className="h-4 w-4 text-amber-300" />
            )}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`mx-auto flex w-full max-w-5xl flex-1 flex-col items-center ${
          isInActiveTable
            ? "min-h-0 justify-start overflow-hidden px-2.5 pb-2 pt-0.5 md:justify-center md:overflow-visible md:px-4 md:pb-6 md:pt-2"
            : "justify-center px-4 pb-6 pt-2"
        }`}
      >
        {inMenu ? (
          <div className="flex w-full flex-col items-center gap-3">
            {onlineError && (
              <div className="flex w-full max-w-lg items-center justify-between gap-2 rounded-xl border border-red-500/40 bg-red-950/60 px-4 py-2 text-xs text-red-200">
                <span className="flex-1 text-center">{onlineError}</span>
                <button
                  type="button"
                  onClick={() => setOnlineError(null)}
                  className="shrink-0 rounded px-1.5 text-red-300 hover:bg-red-900/50"
                  aria-label="Tutup pesan error"
                >
                  ×
                </button>
              </div>
            )}
            <MainMenu
              initialRoomCode={inviteCode}
              authUser={authUser}
              authLoading={authLoading}
              onOpenAuth={(hint) => {
                setAuthHint(hint);
                setAuthModalOpen(true);
              }}
              onStartLocal={startLocalMatch}
              onStartDealer={startDealerMatch}
              onStartTeamers={startTeamersMatch}
              onStartTutorial={startTutorialMatch}
              onCreateOnline={handleCreateOnline}
              onJoinOnline={handleJoinOnline}
              onOpenRules={() => setRulesOpen(true)}
              onScreenChange={setMenuScreen}
              onClearError={() => setOnlineError(null)}
            />
          </div>
        ) : isOnline && onlineRoom.status === "waiting" ? (
          /* Online Waiting Room */
          <div className="grid w-full max-w-3xl grid-cols-1 gap-4 md:grid-cols-[1.15fr_0.85fr]">
            <div className="brass-card rounded-3xl p-6">
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-amber-300">
                    Ruang Tunggu Online
                  </span>
                  {onlineRoom.roomMode === "teamers" && (
                    <span className="rounded-full border border-fuchsia-400/40 bg-fuchsia-500/15 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-fuchsia-200">
                      Teamers · {DEALER_LABELS[onlineRoom.difficulty ?? "sharp"]}
                    </span>
                  )}
                </div>
                <span className="inline-flex items-center gap-1 rounded-full border border-stone-700 bg-black/45 px-2.5 py-0.5 font-mono text-[10px] text-stone-300">
                  {onlineRoom.isPublic ? (
                    <>
                      <Unlock className="h-3 w-3 text-emerald-300" /> Publik
                    </>
                  ) : (
                    <>
                      <Lock className="h-3 w-3 text-amber-300" /> Privat
                    </>
                  )}
                </span>
              </div>

              {/* Room Code + Copy Code / Invite Link */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/40 bg-black/50 px-4 py-3">
                <span className="font-mono text-2xl font-extrabold tracking-[0.3em] text-amber-200 sm:text-3xl">
                  {onlineRoom.code}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleCopy("code")}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-700 bg-stone-900 px-2.5 py-1.5 text-[11px] font-medium text-stone-200 transition hover:border-amber-400/60 hover:text-amber-200"
                  >
                    {copiedType === "code" ? (
                      <Check className="h-3.5 w-3.5 text-emerald-300" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    Kode
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy("link")}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-medium text-amber-200 transition hover:bg-amber-500/20"
                  >
                    {copiedType === "link" ? (
                      <Check className="h-3.5 w-3.5 text-emerald-300" />
                    ) : (
                      <Link2 className="h-3.5 w-3.5" />
                    )}
                    Link
                  </button>
                </div>
              </div>

              <p className="mt-2 font-mono text-[11px] text-stone-400">
                {onlineRoom.players.length}/{onlineRoom.maxPlayers} Pemain Asli ·{" "}
                {onlineRoom.roomMode === "teamers"
                  ? `${onlineRoom.maxHp} HP Team · Dealer ${
                      onlineRoom.maxHp + Math.max(2, onlineRoom.players.length)
                    } HP saat ini (maks. ${
                      onlineRoom.maxHp + onlineRoom.maxPlayers
                    } HP · +1 alat/ronde)`
                  : `${onlineRoom.maxHp} HP Awal · Semua 9 Alat`}
              </p>

              {/* Player list */}
              <div className="mt-4 space-y-2">
                {onlineRoom.players.map((p) => {
                  const isHost = p.id === onlineRoom.hostPlayerId;
                  const isMe = p.id === onlineSession?.playerId;
                  return (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-stone-800 bg-black/40 px-3.5 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <User className="h-4 w-4 shrink-0 text-amber-300" />
                        <span className="truncate text-sm font-semibold text-stone-100">
                          {p.name}
                        </span>
                        <CharacterBadge character={p.character} compact />
                        <EmoteBubble emote={activeEmotesMap[p.id]} />
                        {isMe && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[9px] text-amber-200">
                            Kamu
                          </span>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {isHost ? (
                          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                            Host
                          </span>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                              p.ready
                                ? "bg-emerald-500/20 text-emerald-300"
                                : "bg-stone-800 text-stone-400"
                            }`}
                          >
                            {p.ready ? (
                              <>
                                <CheckCircle2 className="h-3 w-3" /> Siap
                              </>
                            ) : (
                              "Belum"
                            )}
                          </span>
                        )}
                        {amHost && !isHost && (
                          <button
                            type="button"
                            onClick={() =>
                              void postOnline("kick", { targetPlayerId: p.id })
                            }
                            title={`Keluarkan ${p.name}`}
                            className="rounded-lg p-1 text-stone-500 transition hover:bg-red-950/60 hover:text-red-300"
                          >
                            <UserX className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Live Character selector in Waiting Room (PvP only; Teamers uses Default only) */}
              {onlineRoom.roomMode === "teamers" ? (
                <div className="mt-3 rounded-xl border border-stone-800/80 bg-black/30 px-3 py-2 font-mono text-[10.5px] text-stone-400">
                  Mode <strong className="text-fuchsia-200">Teamers</strong> hanya menggunakan karakter{" "}
                  <strong className="text-stone-200">Default</strong> (tanpa pasif khusus).
                </div>
              ) : (
                <div className="mt-3 rounded-xl border border-stone-800/80 bg-black/30 p-3">
                  <div className="mb-2 font-mono text-[10px] uppercase tracking-[0.16em] text-stone-400">
                    Karakter Kamu
                  </div>
                  <CharacterPicker
                    value={meInOnline?.character ?? "default"}
                    onChange={(ch) => void postOnline("character", { character: ch })}
                    compact
                  />
                </div>
              )}

              {/* Quick Emotes in Lobby */}
              <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-stone-800/80 bg-black/30 px-3 py-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-stone-400">
                  Ekspresi
                </span>
                <EmoteBar onSend={handleSendEmote} />
              </div>

              {onlineError && (
                <div className="mt-3 rounded-xl border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
                  {onlineError}
                </div>
              )}

              <div className="mt-5 flex gap-2">
                <button
                  type="button"
                  onClick={() => void leaveOnlineAndReturnMenu()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-700 bg-black/45 px-4 py-3 text-xs font-semibold text-stone-300 transition hover:border-red-400/50 hover:text-red-200"
                >
                  <LogOut className="h-4 w-4" />
                  Keluar
                </button>

                {amHost ? (
                  <button
                    type="button"
                    data-sfx="custom"
                    disabled={!allReady}
                    onClick={() => {
                      sound.start();
                      void postOnline("start", {});
                    }}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 px-5 py-3 font-display text-sm font-bold tracking-[0.14em] text-stone-950 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Crosshair className="h-4 w-4" />
                    {onlineRoom.players.length < 2
                      ? "Tunggu Pemain..."
                      : !allReady
                        ? "Tunggu Semua Siap"
                        : onlineRoom.roomMode === "teamers"
                          ? "MULAI TEAMERS"
                          : "MULAI DUEL"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      void postOnline("ready", { ready: !meInOnline?.ready })
                    }
                    className={`flex flex-1 items-center justify-center gap-2 rounded-xl border px-5 py-3 text-sm font-bold transition ${
                      meInOnline?.ready
                        ? "border-stone-700 bg-stone-800 text-stone-200 hover:bg-stone-700"
                        : "border-emerald-400/70 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30"
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {meInOnline?.ready ? "BATAL SIAP" : "SAYA SIAP"}
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-col justify-between gap-3">
              <RoomChat
                messages={onlineRoom.chat}
                myPlayerId={onlineSession?.playerId ?? 0}
                onSend={(text) => void postOnline("chat", { text })}
              />
              <div className="rounded-2xl border border-stone-800/80 bg-black/30 p-3.5 text-[11px] leading-relaxed text-stone-400">
                <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-amber-300/80">
                  Tips Main Bareng
                </div>
                <p className="mt-1">
                  {onlineRoom.roomMode === "teamers" ? (
                    <>
                      Mode <strong className="text-fuchsia-200">Teamers Co-op</strong>:
                      semua pemain asli berbagi <strong className="text-stone-200">HP Team</strong>{" "}
                      dan bergiliran melawan{" "}
                      <strong className="text-amber-200">
                        Dealer ({DEALER_LABELS[onlineRoom.difficulty ?? "sharp"]})
                      </strong>
                      . Tanpa NPC di tim!
                    </>
                  ) : (
                    <>
                      Kirim <strong className="text-stone-200">Link Undangan</strong>{" "}
                      atau kode <strong className="text-amber-200">{onlineRoom.code}</strong>{" "}
                      ke teman. Semua 9 alat termasuk{" "}
                      <strong className="text-orange-300">Tuas</strong> (balik LIVE ↔ BLANK)
                      & <strong className="text-indigo-300">Borgol</strong> (10%) siap dipakai.
                    </>
                  )}
                </p>
              </div>
            </div>
          </div>
        ) : (
          /* Active Game Table (2-6 Players — zero-scroll 100dvh on mobile) */
          <div className="flex h-full min-h-0 w-full max-w-4xl flex-col gap-1.5 md:h-auto md:gap-3">
            {/* Interactive Tutorial Coach Banner */}
            {mode === "tutorial" && !tutorialDone && TUTORIAL_STEPS[tutorialStep] && (
              <div className="flex shrink-0 items-center justify-between gap-2 rounded-xl border border-emerald-400/45 bg-emerald-950/45 px-2.5 py-1.5 text-left md:rounded-2xl md:px-4 md:py-2.5">
                <div className="flex min-w-0 items-start gap-2 md:gap-2.5">
                  <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300 md:h-5 md:w-5" />
                  <div className="min-w-0">
                    <div className="font-mono text-[9.5px] font-bold uppercase tracking-[0.14em] text-emerald-300 md:text-[10px]">
                      {TUTORIAL_STEPS[tutorialStep].title}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-stone-100 md:line-clamp-none md:text-xs">
                      {TUTORIAL_STEPS[tutorialStep].instruction}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void leaveOnlineAndReturnMenu()}
                  className="shrink-0 rounded-lg border border-stone-700 bg-black/40 px-2 py-1 font-mono text-[10px] text-stone-300 transition hover:border-amber-400/50 hover:text-amber-200 md:px-2.5"
                >
                  Akhiri
                </button>
              </div>
            )}

            {/* Shell Counter Tray + Desktop Online Room Badge */}
            <div className="flex shrink-0 flex-col gap-1.5 sm:flex-row sm:items-center md:gap-2">
              <div className="flex-1">
                <ShellTray
                  round={viewRound}
                  liveRemaining={viewRemaining.live}
                  blankRemaining={viewRemaining.blank}
                  livePct={viewRemaining.livePct}
                  spentShells={viewSpentShells}
                  showOddsHint={showOddsHint}
                  onToggleOddsHint={() => setShowOddsHint((v) => !v)}
                  roomCode={isOnline ? onlineRoom.code : undefined}
                />
              </div>
              {isOnline && (
                <div className="hidden items-center justify-center gap-1.5 rounded-xl border border-amber-500/30 bg-black/45 px-3 py-2 font-mono text-[11px] text-amber-200 md:inline-flex">
                  <span>ROOM {onlineRoom.code}</span>
                </div>
              )}
            </div>

            {onlineError && (
              <div className="flex shrink-0 items-center justify-between gap-2 rounded-xl border border-red-500/40 bg-red-950/60 px-3 py-1 text-[11px] text-red-200 md:py-1.5 md:text-xs">
                <span className="flex-1 text-center">{onlineError}</span>
                <button
                  type="button"
                  onClick={() => setOnlineError(null)}
                  className="shrink-0 rounded px-1.5 text-red-300 hover:bg-red-900/50"
                  aria-label="Tutup pesan error"
                >
                  ×
                </button>
              </div>
            )}

            {/* Opponents Strip (ultra-compact on mobile, full 4|4 racks on md+) */}
            <div
              className={`shrink-0 ${
                topPlayers.length === 1
                  ? "grid grid-cols-1 gap-2"
                  : topPlayers.length === 2
                    ? "grid grid-cols-2 gap-1.5 md:gap-2.5"
                    : topPlayers.length === 4
                      ? "flex gap-1.5 overflow-x-auto pb-0.5 md:grid md:grid-cols-2 md:gap-2.5 md:overflow-visible md:pb-0"
                      : "flex gap-1.5 overflow-x-auto pb-0.5 md:grid md:grid-cols-3 md:gap-2.5 md:overflow-visible md:pb-0"
              }`}
            >
              {topPlayers.map((opp) => {
                const isTurn = viewActiveId === opp.id && viewPhase !== "gameover";
                const isTargeted =
                  aliveRivalsOfActive.length > 1 &&
                  effectiveTargetId === opp.id &&
                  !opp.eliminated &&
                  opp.hp > 0;
                const canSelectAsTarget =
                  humanCanAct &&
                  !opp.eliminated &&
                  opp.hp > 0 &&
                  opp.id !== activeObj.id;

                return (
                  <section
                    key={opp.id}
                    onClick={() => {
                      if (canSelectAsTarget) setSelectedTargetId(opp.id);
                    }}
                    className={`brass-card rounded-xl p-2 transition-all duration-200 md:rounded-2xl md:p-3 ${
                      topPlayers.length >= 3 ? "min-w-[142px] flex-1 md:min-w-0" : ""
                    } ${
                      opp.eliminated || opp.hp <= 0
                        ? "border-stone-900 opacity-40 grayscale"
                        : isTurn
                          ? "border-amber-400/75 shadow-[0_0_24px_rgba(212,162,76,0.2)]"
                          : isTargeted
                            ? "border-red-400/75 shadow-[0_0_20px_rgba(229,72,58,0.18)]"
                            : "border-stone-800/80 opacity-90"
                    } ${canSelectAsTarget ? "cursor-pointer hover:border-red-400/60" : ""}`}
                  >
                    <div className="flex items-center justify-between gap-1.5 md:gap-2">
                      <div className="flex min-w-0 items-center gap-1.5 md:gap-2">
                        <div
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border md:h-8 md:w-8 md:rounded-xl ${
                            isTurn
                              ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                              : isTargeted
                                ? "border-red-400/60 bg-red-500/15 text-red-200"
                                : "border-stone-700 bg-black/40 text-stone-400"
                          }`}
                        >
                          {opp.isDealer ? (
                            <Bot className="h-3.5 w-3.5 md:h-4 md:w-4" />
                          ) : (
                            <User className="h-3.5 w-3.5 md:h-4 md:w-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1 md:gap-1.5">
                            <span className="truncate text-[11px] font-bold text-stone-100 md:text-sm">
                              {opp.name}
                            </span>
                            <CharacterBadge character={opp.character} compact />
                            <EmoteBubble emote={activeEmotesMap[opp.id]} compact />
                            {getVestCharges(opp) > 0 && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-sky-500/20 px-1 py-0.5 font-mono text-[8px] font-semibold text-sky-200 uppercase md:px-1.5 md:text-[9px]">
                                <Shield className="h-2.5 w-2.5" />
                                {getVestCharges(opp) > 1
                                  ? `×${getVestCharges(opp)}`
                                  : "Rompi"}
                              </span>
                            )}
                            {(opp.eliminated || opp.hp <= 0) && (
                              <span className="rounded bg-stone-800 px-1 py-0.5 font-mono text-[8px] text-stone-400 uppercase md:px-1.5 md:text-[9px]">
                                KO
                              </span>
                            )}
                            {opp.skipped && (
                              <span className="rounded bg-orange-500/20 px-1 py-0.5 font-mono text-[8px] font-semibold text-orange-300 uppercase md:px-1.5 md:text-[9px]">
                                Skip
                              </span>
                            )}
                            {isTargeted && (
                              <span className="rounded bg-red-500/20 px-1 py-0.5 font-mono text-[8px] font-semibold text-red-200 uppercase md:px-1.5 md:text-[9px]">
                                Target
                              </span>
                            )}
                            {isTurn && viewOvercharge && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1 py-0.5 font-mono text-[8px] font-semibold text-amber-200 md:px-1.5 md:text-[9px]">
                                <Zap className="h-2.5 w-2.5" /> {viewKnifeBonus ? "3×" : "2×"}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 md:mt-1">
                            <HpPips
                              hp={opp.hp}
                              maxHp={opp.maxHp}
                              isCurrent={isTurn}
                            />
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-[10px] text-stone-400 md:text-[11px]">
                        {opp.hp}/{opp.maxHp}
                      </span>
                    </div>

                    {/* Mobile: tiny item icon row (zero bloat) */}
                    <div className="mt-1.5 flex items-center gap-1 overflow-hidden md:hidden">
                      {opp.items.length === 0 ? (
                        <span className="font-mono text-[9px] text-stone-600">
                          Tanpa alat
                        </span>
                      ) : (
                        <>
                          {opp.items.slice(0, 8).map((it, idx) => {
                            const Icon = ITEM_ICON[it];
                            const locked = (opp.lockedSlots ?? []).includes(idx);
                            return (
                              <span
                                key={`m-opp-${opp.id}-${idx}`}
                                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                                  locked
                                    ? "border-orange-500/60 bg-orange-950/40 text-orange-300/70"
                                    : "border-stone-700/80 bg-black/50 text-amber-200/85"
                                }`}
                                title={
                                  locked
                                    ? `${ITEM_DEFS[it].name} (Terkunci Korek Api)`
                                    : ITEM_DEFS[it].name
                                }
                              >
                                <Icon className="h-3 w-3" />
                              </span>
                            );
                          })}
                          <span className="ml-auto font-mono text-[9px] text-stone-500">
                            {opp.items.length}/8
                          </span>
                        </>
                      )}
                    </div>

                    {/* Desktop: full split 4 | 4 item rack */}
                    <div className="mt-2 hidden md:block">
                      <ItemRack
                        items={opp.items}
                        lockedSlots={opp.lockedSlots}
                        protectedSlots={opp.protectedSlots}
                        canAct={false}
                        onUseItem={() => {}}
                        isItemDisabled={() => true}
                        compact
                      />
                    </div>
                  </section>
                );
              })}
            </div>

            {/* Teamers Co-op Roster Strip (shared Team HP + alternating turn order) */}
            {isTeamersActive && teamMembers.length > 0 && (
              <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto rounded-xl border border-fuchsia-500/30 bg-fuchsia-950/25 px-2.5 py-1.5">
                <span className="shrink-0 font-mono text-[10px] font-bold uppercase tracking-wider text-fuchsia-200">
                  HP Team {teamMembers[0].hp}/{teamMembers[0].maxHp}
                </span>
                <span className="text-stone-600">·</span>
                {teamMembers.map((tm) => {
                  const activeTm = viewActiveId === tm.id;
                  const isMe = isOnline && tm.id === onlineSession?.playerId;
                  return (
                    <span
                      key={tm.id}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        activeTm
                          ? "border-amber-400 bg-amber-500/20 text-amber-100"
                          : "border-stone-700 bg-black/40 text-stone-400"
                      }`}
                    >
                      <span>
                        {tm.name}
                        {isMe ? " (Kamu)" : ""}
                      </span>
                      <CharacterBadge character={tm.character} compact />
                      <EmoteBubble emote={activeEmotesMap[tm.id]} compact />
                      {tm.skipped && (
                        <span className="text-[8px] text-orange-300 uppercase">
                          Skip
                        </span>
                      )}
                      {isOnline && (
                        <span className="text-[9px] opacity-70">
                          {tm.items.length}📦
                        </span>
                      )}
                    </span>
                  );
                })}
              </div>
            )}

            {/* Center Stage: Revolver Cylinder (flex-1 so it breathes gracefully on any phone) */}
            <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center py-0.5 md:flex-none">
              {viewCallout && (
                <div
                  key={viewCallout.nonce}
                  className={`animate-float-up pointer-events-none absolute top-0 z-40 rounded-full border px-4 py-1.5 font-mono text-xs font-bold tracking-widest uppercase shadow-lg backdrop-blur ${
                    viewCallout.tone === "live"
                      ? "border-red-400/70 bg-red-950/90 text-red-200"
                      : viewCallout.tone === "blank"
                        ? "border-sky-300/70 bg-sky-950/90 text-sky-200"
                        : viewCallout.tone === "warn"
                          ? "border-orange-300/70 bg-orange-950/90 text-orange-200"
                          : "border-amber-300/70 bg-amber-950/90 text-amber-200"
                  }`}
                >
                  {viewCallout.text}
                </div>
              )}

              {viewPendingCompass && (
                <div className="mb-1 inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-950/60 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-amber-200">
                  <span>Kompas Siap — Arah Dibalik Setelah Giliran</span>
                </div>
              )}
              {viewTurnDirection === -1 && (
                <div className="mb-1 inline-flex items-center gap-1 rounded-full border border-rose-400/45 bg-rose-950/60 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-rose-200">
                  <span>↺ Arah Giliran Terbalik</span>
                </div>
              )}
              <RevolverCylinder
                chambers={viewChambers}
                currentIndex={viewCurrentIndex}
                rotationDeg={viewRotationDeg}
                isSpinning={viewIsSpinning}
                revealAll={viewPhase === "round_intro" && !viewIsSpinning}
                peekedShell={
                  mode === "dealer" || mode === "tutorial" || mode === "teamers"
                    ? soloPeekedShell
                    : showOnlinePeekPill && onlineRoom
                      ? onlineRoom.myPeek
                      : null
                }
                overcharge={viewOvercharge}
                shotVisual={viewShotVisual}
                statusLabel={statusLabel}
              />

              {/* Private Intel Pills (Walkie Talkie / Online Magnifier) */}
              {(soloWalkieIntel || showOnlineWalkiePill || showOnlinePeekPill) && (
                <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                  {soloWalkieIntel && (
                    <div
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-semibold ${
                        soloWalkieIntel.shell === "live"
                          ? "border-red-400/60 bg-red-950/75 text-red-200"
                          : "border-sky-300/60 bg-sky-950/75 text-sky-200"
                      }`}
                    >
                      <Radio className="h-3.5 w-3.5" />
                      <span>
                        Slot ke-{soloWalkieIntel.relativeSlot}:{" "}
                        {soloWalkieIntel.shell.toUpperCase()}
                      </span>
                    </div>
                  )}
                  {showOnlinePeekPill && onlineRoom?.myPeek && (
                    <button
                      type="button"
                      onClick={() => setDismissedPeekNonce(onlinePeekNonce)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-semibold ${
                        onlineRoom.myPeek === "live"
                          ? "border-red-400/60 bg-red-950/75 text-red-200"
                          : "border-sky-300/60 bg-sky-950/75 text-sky-200"
                      }`}
                    >
                      <span>Kaca Pembesar: {onlineRoom.myPeek.toUpperCase()}</span>
                      <span className="opacity-60">×</span>
                    </button>
                  )}

                  {showOnlineWalkiePill && onlineRoom?.myWalkieIntel && (
                    <button
                      type="button"
                      onClick={() => setDismissedWalkieNonce(onlineWalkieNonce)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-semibold ${
                        onlineRoom.myWalkieIntel.shell === "live"
                          ? "border-red-400/60 bg-red-950/75 text-red-200"
                          : "border-sky-300/60 bg-sky-950/75 text-sky-200"
                      }`}
                    >
                      <Radio className="h-3.5 w-3.5" />
                      <span>
                        Slot ke-{onlineRoom.myWalkieIntel.relativeSlot}:{" "}
                        {onlineRoom.myWalkieIntel.shell.toUpperCase()}
                      </span>
                      <span className="opacity-60">×</span>
                    </button>
                  )}
                </div>
              )}

              {viewPhase === "round_intro" && !viewIsSpinning && (
                <div className="mt-2 flex flex-col items-center gap-1.5">
                  {isOnline && (
                    <span className="font-mono text-[10px] tracking-wide text-stone-400">
                      Urutan peluru akan diacak setelah silinder diputar
                    </span>
                  )}
                  {!isOnline || amHost ? (
                    <button
                      type="button"
                      onClick={handleSkipIntro}
                      className="rounded-full border border-amber-400/50 bg-amber-500/15 px-4 py-1 font-mono text-[11px] font-semibold tracking-wider text-amber-200 uppercase transition hover:bg-amber-500/25"
                    >
                      Putar & Mulai →
                    </button>
                  ) : (
                    <span className="font-mono text-[10px] tracking-wider text-amber-200/75 uppercase">
                      Memutar otomatis...
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Target selector pills for 3-6 players */}
            {aliveRivalsOfActive.length > 1 && humanCanAct && (
              <div className="flex shrink-0 items-center justify-center gap-1 overflow-x-auto pb-0.5 md:flex-wrap md:gap-1.5 md:pb-0">
                <span className="shrink-0 font-mono text-[9.5px] uppercase tracking-widest text-stone-500 md:text-[10px]">
                  Target:
                </span>
                {aliveRivalsOfActive.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedTargetId(r.id)}
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition md:px-3 md:py-1 md:text-xs ${
                      effectiveTargetId === r.id
                        ? "border-red-400 bg-red-500/20 text-red-100"
                        : "border-stone-700 bg-black/40 text-stone-400 hover:border-red-500/40 hover:text-stone-200"
                    }`}
                  >
                    {r.name}
                  </button>
                ))}
              </div>
            )}

            {/* Action Buttons */}
            <div className="grid shrink-0 grid-cols-2 gap-2 md:gap-3">
              <button
                type="button"
                data-sfx="custom"
                disabled={
                  !humanCanAct || (mode === "tutorial" && tutorialStep !== 3)
                }
                onClick={() => handleShoot("rival")}
                className={`group flex flex-col items-center justify-center rounded-xl border px-2.5 py-2 transition duration-150 md:rounded-2xl md:px-4 md:py-3.5 ${
                  humanCanAct && (mode !== "tutorial" || tutorialStep === 3)
                    ? mode === "tutorial" && tutorialStep === 3
                      ? "cursor-pointer border-red-300 bg-gradient-to-b from-red-800/75 to-red-950/90 text-red-50 ring-2 ring-red-400/70 shadow-[0_0_28px_rgba(229,72,58,0.45)]"
                      : "cursor-pointer border-red-500/60 bg-gradient-to-b from-red-900/55 to-red-950/75 text-red-100 shadow-[0_10px_28px_rgba(229,72,58,0.2)] hover:-translate-y-0.5 hover:border-red-400 hover:brightness-110 active:translate-y-0"
                    : "cursor-not-allowed border-stone-800 bg-stone-900/40 text-stone-600 opacity-50"
                }`}
              >
                <div className="flex items-center gap-1.5 font-display text-xs font-bold tracking-wider md:gap-2 md:text-sm">
                  <Crosshair className="h-3.5 w-3.5 text-red-300 group-disabled:text-stone-600 md:h-4 md:w-4" />
                  <span>TEMBAK LAWAN</span>
                </div>
                <span className="mt-0.5 truncate max-w-full font-mono text-[9.5px] tracking-wider opacity-80 md:mt-1 md:text-[10px]">
                  {humanCanAct && effectiveTargetObj ? effectiveTargetObj.name : "—"}
                  <span className="hidden md:inline"> · [A]</span>
                </span>
              </button>

              <button
                type="button"
                data-sfx="custom"
                disabled={
                  !humanCanAct || (mode === "tutorial" && tutorialStep !== 1)
                }
                onClick={() => handleShoot("self")}
                className={`group flex flex-col items-center justify-center rounded-xl border px-2.5 py-2 transition duration-150 md:rounded-2xl md:px-4 md:py-3.5 ${
                  humanCanAct && (mode !== "tutorial" || tutorialStep === 1)
                    ? mode === "tutorial" && tutorialStep === 1
                      ? "cursor-pointer border-sky-200 bg-gradient-to-b from-sky-800/70 to-slate-950/90 text-sky-50 ring-2 ring-sky-300/70 shadow-[0_0_28px_rgba(94,165,201,0.45)]"
                      : "cursor-pointer border-sky-400/55 bg-gradient-to-b from-sky-900/45 to-slate-950/75 text-sky-100 shadow-[0_10px_28px_rgba(94,165,201,0.18)] hover:-translate-y-0.5 hover:border-sky-300 hover:brightness-110 active:translate-y-0"
                    : "cursor-not-allowed border-stone-800 bg-stone-900/40 text-stone-600 opacity-50"
                }`}
              >
                <div className="flex items-center gap-1.5 font-display text-xs font-bold tracking-wider md:gap-2 md:text-sm">
                  <Shield className="h-3.5 w-3.5 text-sky-300 group-disabled:text-stone-600 md:h-4 md:w-4" />
                  <span>UJI DIRI</span>
                </div>
                <span className="mt-0.5 font-mono text-[9.5px] tracking-wider opacity-80 md:mt-1 md:text-[10px]">
                  Blank → +1 Giliran
                  <span className="hidden md:inline"> · [S]</span>
                </span>
              </button>
            </div>

            {/* Bottom Active/Self Player Card (4 slots left · Player · 4 slots right) */}
            <section
              className={`brass-card shrink-0 rounded-xl p-2 transition-all duration-200 md:rounded-2xl md:p-3.5 ${
                viewActiveId === bottomPlayer.id && viewPhase !== "gameover"
                  ? "border-amber-400/75 shadow-[0_0_28px_rgba(212,162,76,0.2)]"
                  : "border-stone-800/80 opacity-90"
              }`}
            >
              <ItemRack
                items={bottomPlayer.items}
                lockedSlots={bottomPlayer.lockedSlots}
                protectedSlots={bottomPlayer.protectedSlots}
                canAct={humanCanAct && bottomPlayer.id === viewActiveId}
                knifeActive={viewOvercharge && viewActiveId === bottomPlayer.id}
                compassPending={viewPendingCompass && viewActiveId === bottomPlayer.id}
                onUseItem={handleUseItem}
                isItemDisabled={(item, slotIndex) => {
                  if (mode === "tutorial") {
                    if (tutorialStep === 0) return item !== "magnifier";
                    if (tutorialStep === 2) return item !== "knife";
                    if (tutorialStep === 4) return item !== "medicine";
                    return true;
                  }
                  if (isTeamersActive) {
                    const dealer = viewPlayers.find((p) => p.isDealer);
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
                      return teamMembers.length < 3;
                    }
                  }
                  return isItemDisabledForPlayer({
                    item,
                    actor: bottomPlayer,
                    players: viewPlayers,
                    overcharge: viewOvercharge,
                    remainingTotal: viewRemaining.total,
                    slotIndex,
                  });
                }}
                mobileHeader={
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-stone-800/70 bg-black/35 px-2.5 py-1">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <div
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${
                            viewActiveId === bottomPlayer.id
                              ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                              : "border-stone-700 bg-black/40 text-stone-400"
                          }`}
                        >
                          <User className="h-3.5 w-3.5" />
                        </div>
                        <span className="truncate text-xs font-bold text-stone-100">
                          {bottomPlayer.name}
                        </span>
                        <CharacterBadge character={bottomPlayer.character} compact />
                        <EmoteBubble emote={activeEmotesMap[bottomPlayer.id]} compact />
                        {getVestCharges(bottomPlayer) > 0 && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-sky-500/20 px-1 py-0.5 font-mono text-[8px] font-semibold text-sky-200 uppercase">
                            <Shield className="h-2.5 w-2.5" />
                            {getVestCharges(bottomPlayer) > 1
                              ? `×${getVestCharges(bottomPlayer)}`
                              : ""}
                          </span>
                        )}
                        {bottomPlayer.skipped && (
                          <span className="rounded bg-orange-500/20 px-1 py-0.5 font-mono text-[8px] font-semibold text-orange-300 uppercase">
                            Skip
                          </span>
                        )}
                        {viewActiveId === bottomPlayer.id && viewOvercharge && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1 py-0.5 font-mono text-[8px] font-semibold text-amber-200">
                            <Zap className="h-2.5 w-2.5" /> {viewKnifeBonus ? "3×" : "2×"}
                          </span>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <HpPips
                          hp={bottomPlayer.hp}
                          maxHp={bottomPlayer.maxHp}
                          isCurrent={viewActiveId === bottomPlayer.id}
                        />
                        <span className="font-mono text-[10px] text-stone-400">
                          {bottomPlayer.hp}/{bottomPlayer.maxHp}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between px-0.5">
                      <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-stone-500">
                        Emote
                      </span>
                      <EmoteBar onSend={handleSendEmote} compact />
                    </div>
                  </div>
                }
                centerContent={
                  <div className="flex flex-col items-center gap-1.5 rounded-2xl border border-stone-800/80 bg-black/35 px-4 py-3 text-center md:w-full">
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
                        viewActiveId === bottomPlayer.id
                          ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                          : "border-stone-700 bg-black/40 text-stone-400"
                      }`}
                    >
                      <User className="h-5 w-5" />
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      <span className="max-w-[140px] truncate text-sm font-bold text-stone-100">
                        {bottomPlayer.name}
                      </span>
                      <CharacterBadge character={bottomPlayer.character} />
                      <EmoteBubble emote={activeEmotesMap[bottomPlayer.id]} />
                      {getVestCharges(bottomPlayer) > 0 && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-sky-500/20 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-sky-200 uppercase">
                          <Shield className="h-2.5 w-2.5" />
                          {getVestCharges(bottomPlayer) > 1
                            ? `Rompi ×${getVestCharges(bottomPlayer)}`
                            : "Rompi"}
                        </span>
                      )}
                      <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] text-amber-200 uppercase">
                        {isOnline ? "Kamu" : "Aktif"}
                      </span>
                      {bottomPlayer.skipped && (
                        <span className="rounded bg-orange-500/20 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-orange-300 uppercase">
                          Skip
                        </span>
                      )}
                      {viewActiveId === bottomPlayer.id && viewOvercharge && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-amber-200">
                          <Zap className="h-2.5 w-2.5" /> {viewKnifeBonus ? "3×" : "2×"}
                        </span>
                      )}
                    </div>
                    <HpPips
                      hp={bottomPlayer.hp}
                      maxHp={bottomPlayer.maxHp}
                      isCurrent={viewActiveId === bottomPlayer.id}
                    />
                    <span className="font-mono text-[11px] text-stone-400">
                      {bottomPlayer.hp}/{bottomPlayer.maxHp} HP ·{" "}
                      {bottomPlayer.items.length}/8 Alat
                    </span>
                    <div className="mt-0.5">
                      <EmoteBar onSend={handleSendEmote} />
                    </div>
                  </div>
                }
              />
            </section>

            {/* Mobile: slim 1-line Log/Chat bar (opens drawer overlay, ZERO scrolling!) */}
            <div className="flex shrink-0 items-center gap-1.5 rounded-xl border border-stone-800/80 bg-black/45 px-2.5 py-1.5 md:hidden">
              <div className="min-w-0 flex-1 truncate text-[11px] text-stone-300">
                {viewLogs[0] ? (
                  <>
                    <span className="font-semibold text-amber-200/90">
                      {viewLogs[0].actor}:
                    </span>{" "}
                    {viewLogs[0].message}
                  </>
                ) : (
                  <span className="text-stone-500">Siap bermain</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawer("log")}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-stone-700/80 bg-stone-900 px-2 py-1 font-mono text-[10px] text-stone-200"
              >
                <ScrollText className="h-3 w-3 text-amber-300" />
                Log
              </button>
              {isOnline && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawer("chat");
                    setUnreadChat(0);
                  }}
                  className="relative inline-flex shrink-0 items-center gap-1 rounded-lg border border-stone-700/80 bg-stone-900 px-2 py-1 font-mono text-[10px] text-stone-200"
                >
                  <MessageSquare className="h-3 w-3 text-sky-300" />
                  Chat
                  {unreadChat > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-amber-400 px-1 font-mono text-[8px] font-bold text-stone-950">
                      {unreadChat}
                    </span>
                  )}
                </button>
              )}
            </div>

            {/* Desktop: full Log (+ Live Chat in Online mode) */}
            <div
              className={`hidden gap-2.5 md:grid ${
                isOnline ? "grid-cols-2" : "grid-cols-1"
              }`}
            >
              <div className="rounded-2xl border border-stone-800/80 bg-black/35 px-3.5 py-2.5">
                <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-stone-500">
                  Catatan Meja
                </div>
                {viewLogs.length === 0 ? (
                  <p className="text-xs text-stone-500">Belum ada aksi.</p>
                ) : (
                  <ul className="space-y-1 text-xs">
                    {viewLogs.slice(0, 5).map((entry) => (
                      <li
                        key={entry.id}
                        className="flex items-baseline gap-2 leading-snug text-stone-300"
                      >
                        <span className="shrink-0 font-mono text-[10px] text-stone-500">
                          R{entry.round}
                        </span>
                        <span
                          className={`font-semibold ${
                            entry.tone === "live"
                              ? "text-red-300"
                              : entry.tone === "blank"
                                ? "text-sky-300"
                                : entry.tone === "warn"
                                  ? "text-orange-300"
                                  : entry.tone === "item"
                                    ? "text-amber-200"
                                    : "text-stone-400"
                          }`}
                        >
                          {entry.actor}:
                        </span>
                        <span className="text-stone-300/90">{entry.message}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {isOnline && (
                <RoomChat
                  messages={onlineRoom.chat}
                  myPlayerId={onlineSession?.playerId ?? 0}
                  onSend={(text) => void postOnline("chat", { text })}
                  compact
                />
              )}
            </div>
          </div>
        )}
      </main>

      {/* Steal Item Modal (Sarung Tangan) */}
      <StealItemModal
        open={stealModalOpen}
        targets={stealableTargets}
        onPick={handleStealPick}
        onClose={() => setStealModalOpen(false)}
      />

      {/* Handcuff Target Modal (Borgol) */}
      <HandcuffModal
        open={handcuffModalOpen}
        targets={handcuffableTargets}
        onPick={handleHandcuffPick}
        onClose={() => setHandcuffModalOpen(false)}
      />

      {/* Mirror Item Copy Modal (Tactical) */}
      <MirrorItemModal
        open={mirrorModalOpen}
        items={bottomPlayer.items}
        onPick={handleMirrorPick}
        onClose={() => {
          setMirrorModalOpen(false);
          mirrorSlotRef.current = undefined;
        }}
      />

      {/* Private Peek Modal for Local Pass & Play */}
      {privatePeekModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={privatePeekModal.title}
            className="brass-card flex w-full max-w-xs flex-col items-center rounded-2xl p-6 text-center"
          >
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-amber-300">
              Rahasia · {privatePeekModal.playerName}
            </span>
            <h3 className="mt-2 text-sm text-stone-300">
              {privatePeekModal.subtitle ?? "Isi peluru saat ini adalah:"}
            </h3>
            <div
              className={`my-4 flex h-20 w-20 items-center justify-center rounded-full border-2 font-display text-lg font-extrabold tracking-wider shadow-lg ${
                privatePeekModal.shell === "live"
                  ? "border-red-300 bg-gradient-to-br from-red-500 to-red-900 text-red-50 shadow-red-600/35"
                  : "border-sky-200 bg-gradient-to-br from-sky-400 to-sky-900 text-sky-50 shadow-sky-500/30"
              }`}
            >
              {privatePeekModal.shell === "live" ? "LIVE" : "BLANK"}
            </div>
            <button
              type="button"
              onClick={() => setPrivatePeekModal(null)}
              className="w-full rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-stone-950 transition hover:bg-amber-300"
            >
              Sembunyikan
            </button>
          </div>
        </div>
      )}

      {/* Game Over Modal */}
      {viewPhase === "gameover" && viewWinnerId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Hasil Permainan"
            className="brass-card max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl p-6 text-center"
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/50 bg-amber-500/15 text-amber-300">
              <Trophy className="h-7 w-7" />
            </div>
            <h2 className="mt-3 font-display text-2xl font-extrabold tracking-wider text-amber-100">
              {isTeamersActive
                ? viewPlayers.find((p) => p.id === viewWinnerId)?.isDealer
                  ? "Dealer Menang!"
                  : "Tim Pemain Menang!"
                : `${viewPlayers.find((p) => p.id === viewWinnerId)?.name ?? "Pemain"} Menang!`}
            </h2>
            <p className="mt-1 font-mono text-xs uppercase tracking-widest text-stone-400">
              Selesai di Ronde {viewRound}
            </p>

            {isOnline && onlineRoom.myReward && (
              <div className="mt-4 rounded-2xl border border-amber-400/45 bg-gradient-to-r from-amber-500/12 via-yellow-500/10 to-amber-500/12 px-4 py-3">
                <div className="flex flex-wrap items-center justify-center gap-3 font-mono text-xs font-bold">
                  <span className="text-amber-200">
                    +{onlineRoom.myReward.expGained} EXP
                  </span>
                  <span className="inline-flex items-center gap-1 text-yellow-300">
                    <Coins className="h-3.5 w-3.5" />+
                    {onlineRoom.myReward.goldGained} Gold
                  </span>
                  {onlineRoom.myReward.leveledUp && (
                    <span className="rounded-full border border-emerald-400/50 bg-emerald-500/20 px-2 py-0.5 text-[10px] text-emerald-200">
                      LEVEL UP! Lv.{onlineRoom.myReward.newLevel}
                    </span>
                  )}
                </div>
                <div className="mt-1.5 font-mono text-[10px] text-stone-400">
                  Lv.{onlineRoom.myReward.newLevel} · {onlineRoom.myReward.newExp}/
                  {onlineRoom.myReward.nextLevelExp} EXP · Total{" "}
                  {onlineRoom.myReward.newGold.toLocaleString("id-ID")} Gold
                  {onlineRoom.myReward.levelUpBonusGold > 0
                    ? ` (termasuk +${onlineRoom.myReward.levelUpBonusGold} bonus Level Up)`
                    : ""}
                </div>
              </div>
            )}

            <div className="mt-5 grid grid-cols-2 gap-2.5 text-left sm:grid-cols-3">
              {viewPlayers.map((p) => (
                <div
                  key={p.id}
                  className={`rounded-2xl border p-3 ${
                    p.id === viewWinnerId
                      ? "border-amber-400/45 bg-amber-500/10"
                      : "border-stone-800 bg-black/35"
                  }`}
                >
                  <div className="truncate text-xs font-bold text-stone-100">
                    {p.name}
                  </div>
                  <div className="mt-2 space-y-1 font-mono text-[11px] text-stone-400">
                    <div className="flex justify-between">
                      <span>Tembak</span>
                      <span className="text-stone-200">{p.stats.shotsFired}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>DMG</span>
                      <span className="text-red-300">{p.stats.damageDealt}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Blank</span>
                      <span className="text-sky-300">{p.stats.blanksSurvived}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Alat</span>
                      <span className="text-amber-200">{p.stats.itemsUsed}</span>
                    </div>
                    {p.stats.itemsStolen > 0 && (
                      <div className="flex justify-between">
                        <span>Ambil</span>
                        <span className="text-fuchsia-300">{p.stats.itemsStolen}</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 flex gap-2.5">
              <button
                type="button"
                onClick={() => void leaveOnlineAndReturnMenu()}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-stone-700 bg-black/40 px-4 py-3 text-xs font-semibold text-stone-200 transition hover:border-amber-500/45"
              >
                <Home className="h-4 w-4" />
                Menu Utama
              </button>
              {(!isOnline || amHost) && (
                <button
                  type="button"
                  onClick={handleRematch}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 px-4 py-3 text-xs font-bold text-stone-950 transition hover:brightness-110"
                >
                  <RotateCcw className="h-4 w-4" />
                  Rematch [R]
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tutorial Complete Modal */}
      {tutorialDone && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Mode Latihan Selesai"
            className="brass-card w-full max-w-md rounded-3xl p-6 text-center"
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-400/50 bg-emerald-500/15 text-emerald-300">
              <GraduationCap className="h-7 w-7" />
            </div>
            <h2 className="mt-3 font-display text-2xl font-extrabold tracking-wider text-amber-100">
              Latihan Selesai!
            </h2>
            <p className="mt-1.5 text-sm text-stone-300">
              Kamu sudah menguasai dasar Gun Roulette: mengintip peluru, Uji Diri,
              Pisau (2× DMG), menembak lawan, dan Obat!
            </p>
            <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() =>
                  startDealerMatch({
                    maxHp: 4,
                    difficulty: "rookie",
                    character: "default",
                  })
                }
                className="flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 px-4 py-3 text-xs font-bold text-stone-950 transition hover:brightness-110"
              >
                <Bot className="h-4 w-4" />
                Latihan vs Dealer
              </button>
              <button
                type="button"
                onClick={() => void leaveOnlineAndReturnMenu()}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-stone-700 bg-black/45 px-4 py-3 text-xs font-semibold text-stone-200 transition hover:border-amber-500/45"
              >
                <Home className="h-4 w-4" />
                Menu Utama
              </button>
            </div>
            <button
              type="button"
              onClick={startTutorialMatch}
              className="mt-2.5 inline-flex items-center gap-1 text-xs text-stone-400 hover:text-amber-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Ulangi Mode Latihan
            </button>
          </div>
        </div>
      )}

      <QuickTourModal
        open={tourOpen}
        onClose={() => setTourOpen(false)}
        onStartTutorial={startTutorialMatch}
      />

      {/* Mobile Drawer Sheet for Log / Chat */}
      {mobileDrawer && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/70 p-2 backdrop-blur-xs md:hidden"
          onClick={() => setMobileDrawer(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={mobileDrawer === "log" ? "Catatan Meja" : "Obrolan Meja"}
            className="brass-card w-full rounded-2xl p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="font-mono text-xs font-bold uppercase tracking-[0.18em] text-amber-200">
                {mobileDrawer === "log" ? "Catatan Meja" : "Obrolan Meja"}
              </span>
              <button
                type="button"
                onClick={() => setMobileDrawer(null)}
                className="rounded-lg p-1 text-stone-400 hover:bg-stone-800 hover:text-stone-100"
                aria-label="Tutup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {mobileDrawer === "log" ? (
              <ul className="max-h-60 space-y-1.5 overflow-y-auto text-xs">
                {viewLogs.length === 0 ? (
                  <li className="text-stone-500">Belum ada aksi.</li>
                ) : (
                  viewLogs.map((entry) => (
                    <li
                      key={entry.id}
                      className="flex items-baseline gap-2 leading-snug text-stone-300"
                    >
                      <span className="shrink-0 font-mono text-[10px] text-stone-500">
                        R{entry.round}
                      </span>
                      <span
                        className={`font-semibold ${
                          entry.tone === "live"
                            ? "text-red-300"
                            : entry.tone === "blank"
                              ? "text-sky-300"
                              : entry.tone === "warn"
                                ? "text-orange-300"
                                : entry.tone === "item"
                                  ? "text-amber-200"
                                  : "text-stone-400"
                        }`}
                      >
                        {entry.actor}:
                      </span>
                      <span className="text-stone-300/90">{entry.message}</span>
                    </li>
                  ))
                )}
              </ul>
            ) : isOnline ? (
              <RoomChat
                messages={onlineRoom.chat}
                myPlayerId={onlineSession?.playerId ?? 0}
                onSend={(text) => void postOnline("chat", { text })}
              />
            ) : null}
          </div>
        </div>
      )}

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />

      <AuthModal
        open={authModalOpen}
        hint={authHint}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={(user) => {
          setAuthUser(user);
          setOnlineError(null);
        }}
      />

      <AccountModal
        open={accountModalOpen}
        onClose={() => setAccountModalOpen(false)}
        user={authUser}
        account={account}
        history={accountHistory}
        loading={accountLoading}
        onAccountUpdated={(updated) => setAccount(updated)}
        onSignOut={async () => {
          await leaveOnlineAndReturnMenu();
          await authClient.signOut();
          setAuthUser(null);
          setAccount(null);
          setAccountHistory([]);
        }}
      />

      {!inMenu && (
        <footer className="hidden pb-3 text-center font-mono text-[10px] tracking-widest text-stone-600 uppercase md:block">
          A = Tembak Lawan · S = Uji Diri · M = Suara · ? = Aturan & Alat
        </footer>
      )}
    </div>
  );
}
