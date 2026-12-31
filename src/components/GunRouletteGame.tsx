"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bot,
  Check,
  Copy,
  Crosshair,
  HelpCircle,
  Home,
  Radio,
  RotateCcw,
  Shield,
  Trophy,
  User,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import {
  createInitialPlayer,
  dealItems,
  decideBotAction,
  generateRoundCylinder,
  getAlivePlayerIds,
  getNextAlivePlayerId,
  getRemainingCounts,
  getStealablePlayers,
  isItemDisabledForPlayer,
  ITEM_DEFS,
  makeUnorderedPreviewChambers,
  pickRandomRemainingShell,
  respinRemaining,
} from "@/lib/engine";
import { sound } from "@/lib/sound";
import type {
  CalloutState,
  ChamberState,
  Difficulty,
  GameMode,
  GamePhase,
  ItemId,
  LogEntry,
  OnlineRoomSnapshot,
  PlayerState,
  Shell,
  ShotVisual,
  WalkieIntel,
} from "@/lib/types";
import { ItemRack } from "./ItemRack";
import { MainMenu } from "./MainMenu";
import { RevolverCylinder } from "./RevolverCylinder";
import { RulesModal } from "./RulesModal";
import { ShellTray } from "./ShellTray";
import { StealItemModal } from "./StealItemModal";

interface OnlineSession {
  code: string;
  playerId: number;
  token: string;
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
            className={`h-3 w-3 rounded-[3px] border transition-all duration-300 ${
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
  // Active mode
  const [mode, setMode] = useState<GameMode>("bot");
  const [difficulty, setDifficulty] = useState<Difficulty>("sharp");
  const [inMenu, setInMenu] = useState<boolean>(true);

  // Offline game state
  const [phase, setPhase] = useState<GamePhase>("lobby");
  const [round, setRound] = useState<number>(1);
  const [players, setPlayers] = useState<PlayerState[]>(() => [
    createInitialPlayer(0, "Kamu", false, 4),
    createInitialPlayer(1, "Dealer (Sharp)", true, 4),
  ]);
  const [activePlayer, setActivePlayer] = useState<number>(0);
  const [chambers, setChambers] = useState<ChamberState[]>(
    makeUnorderedPreviewChambers(1, 2)
  );
  const [totalShells, setTotalShells] = useState<number>(3);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [spentShells, setSpentShells] = useState<Shell[]>([]);
  const [overcharge, setOvercharge] = useState<boolean>(false);
  const [peekedShell, setPeekedShell] = useState<Shell | null>(null);
  const [botKnownShell, setBotKnownShell] = useState<Shell | null>(null);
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

  // Shared UI modals / intel
  const [selectedTargetId, setSelectedTargetId] = useState<number | null>(null);
  const [stealModalOpen, setStealModalOpen] = useState<boolean>(false);
  const [privatePeekModal, setPrivatePeekModal] = useState<{
    playerName: string;
    title: string;
    shell: Shell;
    subtitle?: string;
  } | null>(null);
  const [offlineWalkieIntel, setOfflineWalkieIntel] = useState<
    Record<number, WalkieIntel | null>
  >({});
  const [muted, setMuted] = useState<boolean>(false);
  const [showOddsHint, setShowOddsHint] = useState<boolean>(true);
  const [rulesOpen, setRulesOpen] = useState<boolean>(false);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  // Online multiplayer state
  const [onlineSession, setOnlineSession] = useState<OnlineSession | null>(null);
  const [onlineRoom, setOnlineRoom] = useState<OnlineRoomSnapshot | null>(null);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [dismissedOnlinePeekKey, setDismissedOnlinePeekKey] = useState<string>("");
  const [dismissedOnlineWalkieKey, setDismissedOnlineWalkieKey] = useState<string>("");

  const timersRef = useRef<number[]>([]);
  const logSeqRef = useRef<number>(0);
  const seqRef = useRef<number>(0);
  const botBusyRef = useRef<boolean>(false);
  const lastOnlineShotRef = useRef<number>(0);
  const lastOnlineSpinRef = useRef<boolean>(false);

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
      setLogs((prev) => [entry, ...prev].slice(0, 8));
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

  // Global tactile click SFX for every enabled button without custom SFX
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

  // Offline round loader
  const beginOfflineRound = useCallback(
    (nextRound: number, nextPlayers: PlayerState[], starterId: number) => {
      const generated = generateRoundCylinder(nextRound, nextPlayers.length);
      const updatedPlayers = nextPlayers.map((p) => {
        if (p.hp <= 0 || p.eliminated) return { ...p, skipped: false };
        return {
          ...p,
          skipped: false,
          items: dealItems(p.items, nextPlayers.length, 2),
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
      setPeekedShell(null);
      setPrivatePeekModal(null);
      setOfflineWalkieIntel({});
      setStealModalOpen(false);
      setBotKnownShell(null);
      setActivePlayer(active);
      setIntroMeta({ live: generated.liveCount, blank: generated.blankCount });
      setIsSpinning(false);
      setRotationDeg(0);
      setPhase("round_intro");

      sound.load();
      addLog(
        nextRound,
        "Meja",
        `Ronde ${nextRound}: ${generated.liveCount} LIVE · ${generated.blankCount} BLANK dimuat (+2 alat).`,
        "system"
      );

      schedule(() => {
        setIsSpinning(true);
        setRotationDeg(720);
        sound.spin();
        schedule(() => {
          setIsSpinning(false);
          setPhase("playing");
        }, 1050);
      }, 1750);
    },
    [addLog, schedule]
  );

  const startOfflineMatch = useCallback(
    (config: {
      mode: "bot" | "pvp";
      difficulty: Difficulty;
      maxHp: number;
      playerCount: number;
      playerNames: string[];
    }) => {
      clearTimers();
      botBusyRef.current = false;
      setOnlineSession(null);
      setOnlineRoom(null);
      setOnlineError(null);
      setMode(config.mode);
      setDifficulty(config.difficulty);
      setInMenu(false);
      setWinnerId(null);
      setLogs([]);
      setShotVisual(null);
      setCallout(null);
      setSelectedTargetId(null);

      const created: PlayerState[] = Array.from(
        { length: config.playerCount },
        (_, i) =>
          createInitialPlayer(
            i,
            config.playerNames[i] ?? `Pemain ${i + 1}`,
            config.mode === "bot" && i === 1,
            config.maxHp
          )
      );

      beginOfflineRound(1, created, 0);
    },
    [beginOfflineRound, clearTimers]
  );

  const returnToMenu = useCallback(() => {
    clearTimers();
    botBusyRef.current = false;
    setOnlineSession(null);
    setOnlineRoom(null);
    setOnlineError(null);
    setInMenu(true);
    setPhase("lobby");
    setPrivatePeekModal(null);
    setStealModalOpen(false);
    setPeekedShell(null);
    setOfflineWalkieIntel({});
    setShotVisual(null);
    setCallout(null);
  }, [clearTimers]);

  // Online API helpers
  const handleCreateOnline = useCallback(
    async (config: {
      hostName: string;
      maxPlayers: number;
      maxHp: number;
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
        setMode("online");
        setInMenu(false);
        setOnlineSession({
          code: data.roomCode,
          playerId: data.playerId,
          token: data.token,
        });
        setOnlineRoom(data.state);
        setOnlineError(null);
        setSelectedTargetId(null);
        lastOnlineShotRef.current = data.state.lastShot?.nonce ?? 0;
        lastOnlineSpinRef.current = data.state.isSpinning;
        return null;
      } catch {
        return "Gagal terhubung ke server room.";
      }
    },
    []
  );

  const handleJoinOnline = useCallback(
    async (config: { code: string; playerName: string }): Promise<string | null> => {
      try {
        const res = await fetch(
          `/api/rooms/${encodeURIComponent(config.code)}/join`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ playerName: config.playerName }),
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
        setMode("online");
        setInMenu(false);
        setOnlineSession({
          code: data.roomCode,
          playerId: data.playerId,
          token: data.token,
        });
        setOnlineRoom(data.state);
        setOnlineError(null);
        setSelectedTargetId(null);
        lastOnlineShotRef.current = data.state.lastShot?.nonce ?? 0;
        lastOnlineSpinRef.current = data.state.isSpinning;
        return null;
      } catch {
        return "Gagal terhubung ke server room.";
      }
    },
    []
  );

  const handleStartOnlineMatch = useCallback(async () => {
    if (!onlineSession) return;
    try {
      const res = await fetch(
        `/api/rooms/${encodeURIComponent(onlineSession.code)}/start`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            playerId: onlineSession.playerId,
            token: onlineSession.token,
          }),
        }
      );
      const data = (await res.json()) as {
        error?: string;
        state?: OnlineRoomSnapshot;
      };
      if (!res.ok || !data.state) {
        setOnlineError(data.error ?? "Gagal memulai permainan.");
        return;
      }
      setOnlineError(null);
      setOnlineRoom(data.state);
      sound.load();
    } catch {
      setOnlineError("Koneksi terputus.");
    }
  }, [onlineSession]);

  const sendOnlineAction = useCallback(
    async (action: Record<string, unknown>) => {
      if (!onlineSession) return;
      try {
        const res = await fetch(
          `/api/rooms/${encodeURIComponent(onlineSession.code)}/action`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              playerId: onlineSession.playerId,
              token: onlineSession.token,
              action,
            }),
          }
        );
        const data = (await res.json()) as {
          error?: string;
          state?: OnlineRoomSnapshot;
        };
        if (!res.ok || !data.state) {
          setOnlineError(data.error ?? "Aksi gagal.");
          return;
        }
        setOnlineError(null);
        setOnlineRoom(data.state);
      } catch {
        setOnlineError("Koneksi terputus.");
      }
    },
    [onlineSession]
  );

  // Poll online room state
  useEffect(() => {
    if (mode !== "online" || !onlineSession) return;
    let active = true;
    const poll = async () => {
      try {
        const qs = new URLSearchParams({
          playerId: String(onlineSession.playerId),
          token: onlineSession.token,
        });
        const res = await fetch(
          `/api/rooms/${encodeURIComponent(onlineSession.code)}?${qs.toString()}`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const data = (await res.json()) as { state?: OnlineRoomSnapshot };
        if (!active || !data.state) return;

        const snap = data.state;
        // Trigger SFX on newly observed spin or shot
        if (snap.isSpinning && !lastOnlineSpinRef.current) {
          sound.spin();
        }
        lastOnlineSpinRef.current = snap.isSpinning;

        if (snap.lastShot && snap.lastShot.nonce > lastOnlineShotRef.current) {
          lastOnlineShotRef.current = snap.lastShot.nonce;
          if (snap.lastShot.kind === "live") {
            sound.live(snap.lastShot.damage >= 2);
            setShaking(true);
            schedule(() => setShaking(false), 450);
          } else if (snap.lastShot.kind === "blank") {
            sound.blank();
          } else if (snap.lastShot.kind === "eject_live") {
            sound.ejectLive();
          } else {
            sound.ejectBlank();
          }
        }
        setOnlineRoom(snap);
      } catch {
        // Silent retry next tick
      }
    };
    const interval = window.setInterval(() => void poll(), 700);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [mode, onlineSession, schedule]);

  // Unified view values (Offline vs Online)
  const isOnline = mode === "online" && onlineRoom !== null;
  const viewPhase: GamePhase = isOnline ? onlineRoom.phase : phase;
  const viewRound = isOnline ? onlineRoom.round : round;
  const viewPlayers = isOnline ? onlineRoom.players : players;
  const viewActiveId = isOnline ? onlineRoom.activePlayer : activePlayer;
  const viewChambers = isOnline ? onlineRoom.previewChambers : chambers;
  const viewCurrentIndex = isOnline ? onlineRoom.currentIndex : currentIndex;
  const viewSpentShells = isOnline ? onlineRoom.spentShells : spentShells;
  const viewOvercharge = isOnline ? onlineRoom.overcharge : overcharge;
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

  // Who sits at the bottom seat?
  // - Online: always yourself (`onlineSession.playerId`)
  // - Offline PvP: always the active player so Pass & Play controls stay fixed at the bottom!
  // - Offline Bot: always Player 0 ("Kamu")
  const bottomPlayerId = isOnline
    ? onlineSession?.playerId ?? 0
    : mode === "pvp"
      ? viewActiveId
      : 0;

  const bottomPlayer =
    viewPlayers.find((p) => p.id === bottomPlayerId) ?? viewPlayers[0];
  const activeObj =
    viewPlayers.find((p) => p.id === viewActiveId) ?? viewPlayers[0];
  const topPlayers = viewPlayers.filter((p) => p.id !== bottomPlayer.id);
  const aliveRivalsOfActive = viewPlayers.filter(
    (p) => p.id !== activeObj.id && p.hp > 0 && !p.eliminated
  );

  // Ensure selected target is always an alive rival of the active player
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
    : viewPhase === "playing" && !activeObj.isBot;

  const humanCanAct = isMyTurn && !privatePeekModal && !stealModalOpen;

  // Offline turn transition logic
  const finishOfflineTurn = useCallback(
    (
      shooterId: number,
      keepTurn: boolean,
      latestPlayers: PlayerState[],
      nextIdx: number,
      currentTotal: number,
      currentRound: number
    ) => {
      const aliveIds = getAlivePlayerIds(latestPlayers);
      if (aliveIds.length <= 1) {
        const winner = aliveIds[0] ?? 0;
        setWinnerId(winner);
        setPhase("gameover");
        if (latestPlayers[winner]?.isBot) sound.lose();
        else sound.win();
        addLog(
          currentRound,
          latestPlayers[winner]?.name ?? "Pemain",
          "Memenangkan duel!",
          "system"
        );
        return;
      }

      const shooterAlive = aliveIds.includes(shooterId);

      if (nextIdx >= currentTotal) {
        const starter =
          keepTurn && shooterAlive
            ? shooterId
            : getNextAlivePlayerId(latestPlayers, shooterId);
        addLog(currentRound, "Meja", "Silinder kosong — memuat ronde baru...", "system");
        schedule(() => {
          beginOfflineRound(currentRound + 1, latestPlayers, starter);
        }, 550);
        return;
      }

      if (keepTurn && shooterAlive) {
        setActivePlayer(shooterId);
        setPhase("playing");
        return;
      }

      // Clockwise respecting Tuas (skipped)
      const cloned = latestPlayers.map((p) => ({ ...p }));
      let nextId = getNextAlivePlayerId(cloned, shooterId);
      let guard = 0;
      while (guard < cloned.length) {
        guard += 1;
        const cand = cloned.find((p) => p.id === nextId);
        if (cand && cand.skipped) {
          cand.skipped = false;
          setPlayers([...cloned]);
          triggerCallout(`${cand.name} TER-SKIP!`, "warn");
          addLog(currentRound, cand.name, "Giliran dilewati (Tuas).", "warn");
          nextId = getNextAlivePlayerId(cloned, nextId);
          continue;
        }
        break;
      }

      setActivePlayer(nextId);
      setPhase("playing");
    },
    [addLog, beginOfflineRound, schedule, triggerCallout]
  );

  const executeOfflineShot = useCallback(
    (targetPlayerId: number) => {
      if (phase !== "playing") return;
      const shell = chambers[currentIndex];
      if (shell !== "live" && shell !== "blank") return;

      const shooterId = activePlayer;
      const targetObj = players.find((p) => p.id === targetPlayerId);
      if (!targetObj || targetObj.hp <= 0 || targetObj.eliminated) return;

      const isSelf = targetPlayerId === shooterId;
      const dmg = shell === "live" ? (overcharge ? 2 : 1) : 0;

      setPhase("resolving");
      setPeekedShell(null);
      setPrivatePeekModal(null);
      setOfflineWalkieIntel({});
      setStealModalOpen(false);
      setBotKnownShell(null);

      const nextPlayers = players.map((p) => ({
        ...p,
        stats: { ...p.stats },
      }));
      const shooter = nextPlayers.find((p) => p.id === shooterId)!;
      const target = nextPlayers.find((p) => p.id === targetPlayerId)!;
      shooter.stats.shotsFired += 1;

      if (shell === "live") {
        target.hp = Math.max(0, target.hp - dmg);
        if (target.hp === 0) target.eliminated = true;
        if (!isSelf) {
          shooter.stats.liveHitsDealt += 1;
          shooter.stats.damageDealt += dmg;
        }
        sound.live(overcharge);
        setShaking(true);
        schedule(() => setShaking(false), 460);
        triggerCallout(
          overcharge ? `LIVE! −${dmg} HP (2×)` : `LIVE! −${dmg} HP`,
          "live"
        );
        addLog(
          round,
          shooter.name,
          isSelf
            ? `Menguji diri sendiri → LIVE (−${dmg} HP).`
            : `Menembak ${target.name} → LIVE (−${dmg} HP).`,
          "live"
        );
      } else {
        if (isSelf) shooter.stats.blanksSurvived += 1;
        sound.blank();
        triggerCallout(isSelf ? "BLANK! +1 GILIRAN" : "BLANK!", "blank");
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

      const nextIdx = currentIndex + 1;
      setSpentShells((prev) => [...prev, shell]);
      setCurrentIndex(nextIdx);
      setRotationDeg((prev) => prev - 60);

      schedule(() => {
        finishOfflineTurn(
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
      finishOfflineTurn,
      overcharge,
      phase,
      players,
      round,
      schedule,
      totalShells,
      triggerCallout,
    ]
  );

  const executeOfflineItem = useCallback(
    (item: ItemId, stealTarget?: { targetPlayerId: number; itemIndex: number }) => {
      if (phase !== "playing") return;
      const actorId = activePlayer;
      const actorObj = players.find((p) => p.id === actorId);
      if (!actorObj) return;

      const idxInHand = actorObj.items.indexOf(item);
      if (idxInHand === -1) return;

      const remaining = getRemainingCounts(chambers, currentIndex);
      if (
        isItemDisabledForPlayer({
          item,
          actor: actorObj,
          players,
          overcharge,
          remainingTotal: remaining.total,
        })
      ) {
        return;
      }

      const nextPlayers = players.map((p) => ({
        ...p,
        items: [...p.items],
        stats: { ...p.stats },
      }));
      const actor = nextPlayers.find((p) => p.id === actorId)!;
      actor.items.splice(idxInHand, 1);
      actor.stats.itemsUsed += 1;

      if (item === "knife") {
        sound.knife();
        setOvercharge(true);
        setPlayers(nextPlayers);
        triggerCallout("PISAU! 2× DMG", "item");
        addLog(round, actor.name, "Memakai Pisau (tembakan LIVE berikutnya 2 DMG).", "item");
      } else if (item === "magnifier") {
        const nextShell = chambers[currentIndex];
        if (nextShell !== "live" && nextShell !== "blank") return;
        sound.peek();
        setPlayers(nextPlayers);
        if (actor.isBot) {
          setBotKnownShell(nextShell);
          triggerCallout(`${actor.name} memakai Kaca Pembesar`, "item");
          addLog(round, actor.name, "Melihat isi peluru saat ini (Kaca Pembesar).", "item");
        } else if (mode === "pvp") {
          setPrivatePeekModal({
            playerName: actor.name,
            title: "Kaca Pembesar",
            shell: nextShell,
            subtitle: "Isi peluru saat ini adalah:",
          });
          addLog(round, actor.name, "Melihat isi peluru saat ini secara rahasia.", "item");
        } else {
          setPeekedShell(nextShell);
          triggerCallout(
            `LIHAT: ${nextShell === "live" ? "LIVE" : "BLANK"}`,
            nextShell
          );
          addLog(
            round,
            actor.name,
            `Kaca Pembesar → ${nextShell.toUpperCase()}.`,
            "item"
          );
        }
      } else if (item === "soda") {
        const popped = chambers[currentIndex];
        if (popped !== "live" && popped !== "blank") return;
        if (popped === "live") sound.ejectLive();
        else sound.ejectBlank();
        setPhase("resolving");
        setPeekedShell(null);
        setPrivatePeekModal(null);
        setOfflineWalkieIntel({});
        setBotKnownShell(null);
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
        triggerCallout(
          `DIBUANG: ${popped === "live" ? "LIVE" : "BLANK"}`,
          popped
        );
        addLog(
          round,
          actor.name,
          `Minum Soda → mengeluarkan ${popped.toUpperCase()}.`,
          popped
        );

        schedule(() => {
          if (nextIdx >= totalShells) {
            beginOfflineRound(round + 1, nextPlayers, actorId);
          } else {
            setPhase("playing");
          }
        }, 780);
      } else if (item === "gloves") {
        const victim = stealTarget
          ? nextPlayers.find(
              (p) =>
                p.id === stealTarget.targetPlayerId &&
                p.id !== actorId &&
                p.hp > 0 &&
                !p.eliminated &&
                p.items.some((it) => it !== "gloves")
            )
          : getStealablePlayers(nextPlayers, actorId)[0];
        if (!victim) return;
        const stealIdx =
          stealTarget &&
          stealTarget.itemIndex >= 0 &&
          stealTarget.itemIndex < victim.items.length
            ? stealTarget.itemIndex
            : victim.items.findIndex((it) => it !== "gloves");
        if (stealIdx === -1 || victim.items[stealIdx] === "gloves") return;
        const [stolen] = victim.items.splice(stealIdx, 1);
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
        actor.hp = Math.min(actor.maxHp, actor.hp + 1);
        setPlayers(nextPlayers);
        triggerCallout("+1 HP PULIH", "item");
        addLog(round, actor.name, "Memakai Obat (+1 HP).", "item");
      } else if (item === "lever") {
        const nextId = getNextAlivePlayerId(nextPlayers, actorId);
        const nextP = nextPlayers.find((p) => p.id === nextId);
        if (nextP && nextP.id !== actorId) {
          sound.lever();
          nextP.skipped = true;
          setPlayers(nextPlayers);
          triggerCallout(`${nextP.name} DI-SKIP!`, "warn");
          addLog(
            round,
            actor.name,
            `Menarik Tuas → giliran ${nextP.name} akan dilewati.`,
            "warn"
          );
        }
      } else if (item === "pocket_watch") {
        sound.spin();
        const respun = respinRemaining(chambers, currentIndex, totalShells);
        setChambers(respun);
        setPeekedShell(null);
        setPrivatePeekModal(null);
        setOfflineWalkieIntel({});
        setBotKnownShell(null);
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
        if (actor.isBot) {
          if (intel.relativeSlot === 1) setBotKnownShell(intel.shell);
          triggerCallout(`${actor.name} memakai Walkie Talkie`, "item");
          addLog(round, actor.name, "Menyadap 1 isi peluru acak (Walkie Talkie).", "item");
        } else if (mode === "pvp") {
          setPrivatePeekModal({
            playerName: actor.name,
            title: "Walkie Talkie",
            shell: intel.shell,
            subtitle: `Sinyal acak — Slot ke-${intel.relativeSlot} dari sekarang:`,
          });
          addLog(round, actor.name, "Menyadap 1 isi peluru acak secara rahasia.", "item");
        } else {
          setOfflineWalkieIntel((prev) => ({ ...prev, [actorId]: intel }));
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
        }
      }
    },
    [
      activePlayer,
      addLog,
      beginOfflineRound,
      chambers,
      currentIndex,
      mode,
      overcharge,
      phase,
      players,
      round,
      schedule,
      totalShells,
      triggerCallout,
    ]
  );

  // Unified UI handlers
  const handleShoot = useCallback(
    (target: "self" | "rival") => {
      const targetId = target === "self" ? activeObj.id : effectiveTargetId;
      if (isOnline) {
        void sendOnlineAction({ type: "shoot", targetPlayerId: targetId });
      } else {
        executeOfflineShot(targetId);
      }
    },
    [activeObj.id, effectiveTargetId, executeOfflineShot, isOnline, sendOnlineAction]
  );

  const handleUseItem = useCallback(
    (item: ItemId) => {
      if (item === "gloves") {
        setStealModalOpen(true);
        return;
      }
      if (isOnline) {
        if (item === "knife") sound.knife();
        else if (item === "magnifier") sound.peek();
        else if (item === "medicine") sound.heal();
        else if (item === "lever") sound.lever();
        else if (item === "walkie_talkie") sound.walkie();
        void sendOnlineAction({ type: "use_item", item });
      } else {
        executeOfflineItem(item);
      }
    },
    [executeOfflineItem, isOnline, sendOnlineAction]
  );

  const handleStealPick = useCallback(
    (targetPlayerId: number, itemIndex: number) => {
      setStealModalOpen(false);
      if (isOnline) {
        sound.steal();
        void sendOnlineAction({
          type: "use_item",
          item: "gloves",
          targetPlayerId,
          itemIndex,
        });
      } else {
        executeOfflineItem("gloves", { targetPlayerId, itemIndex });
      }
    },
    [executeOfflineItem, isOnline, sendOnlineAction]
  );

  const handleSkipIntro = useCallback(() => {
    if (isOnline) {
      void sendOnlineAction({ type: "skip_intro" });
      return;
    }
    if (phase !== "round_intro" || isSpinning) return;
    clearTimers();
    setIsSpinning(true);
    setRotationDeg(720);
    sound.spin();
    schedule(() => {
      setIsSpinning(false);
      setPhase("playing");
    }, 1050);
  }, [clearTimers, isOnline, isSpinning, phase, schedule, sendOnlineAction]);

  const handleRematch = useCallback(() => {
    if (isOnline) {
      void sendOnlineAction({ type: "rematch" });
      return;
    }
    clearTimers();
    botBusyRef.current = false;
    setWinnerId(null);
    setLogs([]);
    setShotVisual(null);
    setCallout(null);
    const resetPlayers = players.map((p) =>
      createInitialPlayer(p.id, p.name, p.isBot, p.maxHp)
    );
    beginOfflineRound(1, resetPlayers, 0);
  }, [beginOfflineRound, clearTimers, isOnline, players, sendOnlineAction]);

  // Bot automation (offline only)
  useEffect(() => {
    if (isOnline || phase !== "playing") {
      botBusyRef.current = false;
      return;
    }
    const actor = players.find((p) => p.id === activePlayer);
    if (!actor || !actor.isBot) {
      botBusyRef.current = false;
      return;
    }
    if (botBusyRef.current) return;
    botBusyRef.current = true;

    const rival = players.find((p) => p.id !== actor.id && p.hp > 0) ?? players[0];
    const counts = getRemainingCounts(chambers, currentIndex);
    const decision = decideBotAction({
      difficulty,
      bot: actor,
      rival,
      liveRemaining: counts.live,
      blankRemaining: counts.blank,
      knownNext: botKnownShell,
      overchargeActive: overcharge,
    });

    const thinkMs = decision.type === "item" ? 850 : 1050;
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      botBusyRef.current = false;
      if (decision.type === "item") {
        executeOfflineItem(
          decision.item,
          decision.targetPlayerId !== undefined && decision.itemIndex !== undefined
            ? {
                targetPlayerId: decision.targetPlayerId,
                itemIndex: decision.itemIndex,
              }
            : undefined
        );
      } else {
        executeOfflineShot(
          decision.target === "self" ? actor.id : rival.id
        );
      }
    }, thinkMs);
    timersRef.current.push(id);

    return () => {
      window.clearTimeout(id);
      timersRef.current = timersRef.current.filter((t) => t !== id);
      botBusyRef.current = false;
    };
  }, [
    activePlayer,
    botKnownShell,
    chambers,
    currentIndex,
    difficulty,
    executeOfflineItem,
    executeOfflineShot,
    isOnline,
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
        return;
      }
      if (humanCanAct && !rulesOpen && !inMenu) {
        if (k === "a") handleShoot("rival");
        else if (k === "s") handleShoot("self");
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
    onlineRoom?.hostPlayerId,
    onlineSession?.playerId,
    rulesOpen,
    toggleMute,
    viewPhase,
  ]);

  // Online private intel display keys
  const onlinePeekKey =
    isOnline && onlineRoom.myPeek
      ? `${onlineRoom.round}-${onlineRoom.currentIndex}-${onlineRoom.myPeek}`
      : "";
  const showOnlinePeekPill =
    Boolean(onlinePeekKey) && onlinePeekKey !== dismissedOnlinePeekKey;

  const onlineWalkieKey =
    isOnline && onlineRoom.myWalkieIntel
      ? `${onlineRoom.round}-${onlineRoom.currentIndex}-${onlineRoom.myWalkieIntel.chamberIndex}`
      : "";
  const showOnlineWalkiePill =
    Boolean(onlineWalkieKey) && onlineWalkieKey !== dismissedOnlineWalkieKey;

  const offlineWalkie = !isOnline ? offlineWalkieIntel[bottomPlayer.id] ?? null : null;

  const statusLabel =
    viewPhase === "round_intro"
      ? `MEMUAT: ${viewIntroMeta.live} LIVE · ${viewIntroMeta.blank} BLANK`
      : viewPhase === "resolving"
        ? viewIsSpinning
          ? "MEMUTAR SILINDER..."
          : "MEMPROSES..."
        : viewPhase === "gameover"
          ? "PERMAINAN SELESAI"
          : activeObj.isBot
            ? `${activeObj.name.toUpperCase()} BERPIKIR...`
            : `GILIRAN ${activeObj.name.toUpperCase()}`;

  const stealableTargets = getStealablePlayers(viewPlayers, bottomPlayer.id);

  const handleCopyCode = async () => {
    if (!onlineRoom) return;
    try {
      await navigator.clipboard.writeText(onlineRoom.code);
      setCopiedCode(true);
      schedule(() => setCopiedCode(false), 1600);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div
      className={`table-surface felt-grid relative flex min-h-screen flex-col ${
        shaking ? "animate-shake" : ""
      }`}
    >
      {/* Top Navbar */}
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 pt-4 pb-2">
        <button
          type="button"
          onClick={returnToMenu}
          className="group flex items-center gap-2.5 text-left"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-300 transition group-hover:border-amber-300/70 group-hover:bg-amber-500/20">
            <Crosshair className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-base font-bold tracking-[0.14em] text-amber-100 sm:text-lg">
              GUN ROULETTE
            </h1>
            <p className="hidden font-mono text-[10px] tracking-[0.2em] text-amber-300/60 uppercase sm:block">
              Tabletop Chamber Duel
            </p>
          </div>
        </button>

        <div className="flex items-center gap-2">
          {!inMenu && (
            <button
              type="button"
              onClick={returnToMenu}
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
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-4 pb-6 pt-2">
        {inMenu ? (
          <MainMenu
            onStartOffline={startOfflineMatch}
            onCreateOnline={handleCreateOnline}
            onJoinOnline={handleJoinOnline}
            onOpenRules={() => setRulesOpen(true)}
          />
        ) : isOnline && onlineRoom.status === "waiting" ? (
          /* Online Waiting Room */
          <div className="brass-card w-full max-w-md rounded-3xl p-6 text-center sm:p-8">
            <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-300">
              Room Online · Menunggu Pemain
            </span>

            <div className="mt-4 flex items-center justify-center gap-2 rounded-2xl border border-amber-400/40 bg-black/50 px-5 py-3.5">
              <span className="font-mono text-3xl font-extrabold tracking-[0.35em] text-amber-200">
                {onlineRoom.code}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="rounded-lg border border-stone-700 p-2 text-stone-300 transition hover:border-amber-400/60 hover:text-amber-200"
                title="Salin kode room"
              >
                {copiedCode ? (
                  <Check className="h-4 w-4 text-emerald-300" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </button>
            </div>

            <p className="mt-2 font-mono text-[11px] text-stone-400">
              {onlineRoom.players.length}/{onlineRoom.maxPlayers} Pemain ·{" "}
              {onlineRoom.maxHp} HP Awal
              {onlineRoom.maxPlayers >= 3 ? " · Termasuk Tuas" : ""}
            </p>

            <div className="mt-5 space-y-2 text-left">
              {onlineRoom.players.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-xl border border-stone-800 bg-black/40 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2">
                    <User className="h-4 w-4 text-amber-300" />
                    <span className="text-sm font-semibold text-stone-100">
                      {p.name}
                    </span>
                    {p.id === onlineSession?.playerId && (
                      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[9px] text-amber-200">
                        Kamu
                      </span>
                    )}
                  </div>
                  {p.id === onlineRoom.hostPlayerId && (
                    <span className="font-mono text-[10px] uppercase tracking-wider text-amber-300">
                      Host
                    </span>
                  )}
                </div>
              ))}
            </div>

            {onlineError && (
              <div className="mt-3 rounded-xl border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
                {onlineError}
              </div>
            )}

            {onlineSession?.playerId === onlineRoom.hostPlayerId ? (
              <button
                type="button"
                disabled={onlineRoom.players.length < 2}
                onClick={() => void handleStartOnlineMatch()}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 px-6 py-3.5 font-display text-sm font-bold tracking-[0.16em] text-stone-950 shadow-[0_10px_28px_rgba(212,162,76,0.3)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Crosshair className="h-4 w-4" />
                {onlineRoom.players.length < 2
                  ? "Menunggu Pemain ke-2..."
                  : "MULAI DUEL"}
              </button>
            ) : (
              <p className="mt-6 font-mono text-xs text-stone-400">
                Menunggu Host memulai permainan...
              </p>
            )}
          </div>
        ) : (
          /* Active Game Table (2-4 Players) */
          <div className="flex w-full max-w-4xl flex-col gap-3">
            {/* Shell Counter Tray + Online Room Badge */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="flex-1">
                <ShellTray
                  round={viewRound}
                  liveRemaining={viewRemaining.live}
                  blankRemaining={viewRemaining.blank}
                  livePct={viewRemaining.livePct}
                  spentShells={viewSpentShells}
                  showOddsHint={showOddsHint}
                  onToggleOddsHint={() => setShowOddsHint((v) => !v)}
                />
              </div>
              {isOnline && (
                <div className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/30 bg-black/45 px-3 py-2 font-mono text-[11px] text-amber-200">
                  <span>ROOM {onlineRoom.code}</span>
                </div>
              )}
            </div>

            {onlineError && (
              <div className="rounded-xl border border-red-500/40 bg-red-950/60 px-3 py-1.5 text-center text-xs text-red-200">
                {onlineError}
              </div>
            )}

            {/* Opponents Grid (1 card for 2P, 2-3 cards for 3-4P) */}
            <div
              className={`grid gap-2.5 ${
                topPlayers.length === 1
                  ? "grid-cols-1"
                  : topPlayers.length === 2
                    ? "grid-cols-1 sm:grid-cols-2"
                    : "grid-cols-1 sm:grid-cols-3"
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
                    className={`brass-card rounded-2xl p-3 transition-all duration-200 ${
                      opp.eliminated || opp.hp <= 0
                        ? "border-stone-900 opacity-40 grayscale"
                        : isTurn
                          ? "border-amber-400/75 shadow-[0_0_24px_rgba(212,162,76,0.2)]"
                          : isTargeted
                            ? "border-red-400/75 shadow-[0_0_20px_rgba(229,72,58,0.18)]"
                            : "border-stone-800/80 opacity-90"
                    } ${canSelectAsTarget ? "cursor-pointer hover:border-red-400/60" : ""}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <div
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
                            isTurn
                              ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                              : isTargeted
                                ? "border-red-400/60 bg-red-500/15 text-red-200"
                                : "border-stone-700 bg-black/40 text-stone-400"
                          }`}
                        >
                          {opp.isBot ? (
                            <Bot className="h-4 w-4" />
                          ) : (
                            <User className="h-4 w-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-xs font-bold text-stone-100 sm:text-sm">
                              {opp.name}
                            </span>
                            {opp.eliminated || opp.hp <= 0 ? (
                              <span className="rounded bg-stone-800 px-1.5 py-0.5 font-mono text-[9px] text-stone-400 uppercase">
                                KO
                              </span>
                            ) : null}
                            {opp.skipped && (
                              <span className="rounded bg-orange-500/20 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-orange-300 uppercase">
                                Skip
                              </span>
                            )}
                            {isTargeted && (
                              <span className="rounded bg-red-500/20 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-red-200 uppercase">
                                Target
                              </span>
                            )}
                            {isTurn && viewOvercharge && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-amber-200">
                                <Zap className="h-2.5 w-2.5" /> 2×
                              </span>
                            )}
                          </div>
                          <div className="mt-1">
                            <HpPips
                              hp={opp.hp}
                              maxHp={opp.maxHp}
                              isCurrent={isTurn}
                            />
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-stone-400">
                        {opp.hp}/{opp.maxHp}
                      </span>
                    </div>

                    <div className="mt-2">
                      <ItemRack
                        items={opp.items}
                        canAct={false}
                        onUseItem={() => {}}
                        isItemDisabled={() => true}
                        compact={topPlayers.length >= 2}
                      />
                    </div>
                  </section>
                );
              })}
            </div>

            {/* Center Stage: Revolver Cylinder */}
            <div className="relative flex flex-col items-center justify-center py-0.5">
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

              <RevolverCylinder
                chambers={viewChambers}
                currentIndex={viewCurrentIndex}
                rotationDeg={viewRotationDeg}
                isSpinning={viewIsSpinning}
                revealAll={viewPhase === "round_intro" && !viewIsSpinning}
                peekedShell={
                  !isOnline && mode === "bot" && !activeObj.isBot
                    ? peekedShell
                    : showOnlinePeekPill && onlineRoom
                      ? onlineRoom.myPeek
                      : null
                }
                overcharge={viewOvercharge}
                shotVisual={viewShotVisual}
                statusLabel={statusLabel}
              />

              {/* Private Intel Pills (Walkie Talkie / Online Magnifier) */}
              {(offlineWalkie || showOnlineWalkiePill || showOnlinePeekPill) && (
                <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                  {showOnlinePeekPill && onlineRoom?.myPeek && (
                    <button
                      type="button"
                      onClick={() => setDismissedOnlinePeekKey(onlinePeekKey)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-semibold ${
                        onlineRoom.myPeek === "live"
                          ? "border-red-400/60 bg-red-950/75 text-red-200"
                          : "border-sky-300/60 bg-sky-950/75 text-sky-200"
                      }`}
                    >
                      <span>
                        Kaca Pembesar: {onlineRoom.myPeek.toUpperCase()}
                      </span>
                      <span className="opacity-60">×</span>
                    </button>
                  )}

                  {offlineWalkie && (
                    <div
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-semibold ${
                        offlineWalkie.shell === "live"
                          ? "border-red-400/60 bg-red-950/75 text-red-200"
                          : "border-sky-300/60 bg-sky-950/75 text-sky-200"
                      }`}
                    >
                      <Radio className="h-3.5 w-3.5" />
                      <span>
                        Slot ke-{offlineWalkie.relativeSlot}:{" "}
                        {offlineWalkie.shell.toUpperCase()}
                      </span>
                    </div>
                  )}

                  {showOnlineWalkiePill && onlineRoom?.myWalkieIntel && (
                    <button
                      type="button"
                      onClick={() => setDismissedOnlineWalkieKey(onlineWalkieKey)}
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
                <button
                  type="button"
                  onClick={handleSkipIntro}
                  className="mt-2 rounded-full border border-amber-400/50 bg-amber-500/15 px-4 py-1 font-mono text-[11px] font-semibold tracking-wider text-amber-200 uppercase transition hover:bg-amber-500/25"
                >
                  Putar & Mulai →
                </button>
              )}
            </div>

            {/* Target selector pills for 3-4 players */}
            {aliveRivalsOfActive.length > 1 && humanCanAct && (
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <span className="font-mono text-[10px] uppercase tracking-widest text-stone-500">
                  Target:
                </span>
                {aliveRivalsOfActive.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedTargetId(r.id)}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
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
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                data-sfx="custom"
                disabled={!humanCanAct}
                onClick={() => handleShoot("rival")}
                className={`group flex flex-col items-center justify-center rounded-2xl border px-4 py-3.5 transition duration-150 ${
                  humanCanAct
                    ? "cursor-pointer border-red-500/60 bg-gradient-to-b from-red-900/55 to-red-950/75 text-red-100 shadow-[0_10px_28px_rgba(229,72,58,0.2)] hover:-translate-y-0.5 hover:border-red-400 hover:brightness-110 active:translate-y-0"
                    : "cursor-not-allowed border-stone-800 bg-stone-900/40 text-stone-600 opacity-50"
                }`}
              >
                <div className="flex items-center gap-2 font-display text-sm font-bold tracking-wider">
                  <Crosshair className="h-4 w-4 text-red-300 group-disabled:text-stone-600" />
                  <span>TEMBAK LAWAN</span>
                </div>
                <span className="mt-1 font-mono text-[10px] tracking-wider opacity-80">
                  Target: {humanCanAct && effectiveTargetObj ? effectiveTargetObj.name : "—"} · [A]
                </span>
              </button>

              <button
                type="button"
                data-sfx="custom"
                disabled={!humanCanAct}
                onClick={() => handleShoot("self")}
                className={`group flex flex-col items-center justify-center rounded-2xl border px-4 py-3.5 transition duration-150 ${
                  humanCanAct
                    ? "cursor-pointer border-sky-400/55 bg-gradient-to-b from-sky-900/45 to-slate-950/75 text-sky-100 shadow-[0_10px_28px_rgba(94,165,201,0.18)] hover:-translate-y-0.5 hover:border-sky-300 hover:brightness-110 active:translate-y-0"
                    : "cursor-not-allowed border-stone-800 bg-stone-900/40 text-stone-600 opacity-50"
                }`}
              >
                <div className="flex items-center gap-2 font-display text-sm font-bold tracking-wider">
                  <Shield className="h-4 w-4 text-sky-300 group-disabled:text-stone-600" />
                  <span>UJI DIRI</span>
                </div>
                <span className="mt-1 font-mono text-[10px] tracking-wider opacity-80">
                  Blank → +1 Giliran · [S]
                </span>
              </button>
            </div>

            {/* Bottom Active/Self Player Card (4 slots left · Player · 4 slots right) */}
            <section
              className={`brass-card rounded-2xl p-3.5 transition-all duration-200 ${
                viewActiveId === bottomPlayer.id && viewPhase !== "gameover"
                  ? "border-amber-400/75 shadow-[0_0_28px_rgba(212,162,76,0.2)]"
                  : "border-stone-800/80 opacity-90"
              }`}
            >
              <ItemRack
                items={bottomPlayer.items}
                canAct={humanCanAct && bottomPlayer.id === viewActiveId}
                onUseItem={handleUseItem}
                isItemDisabled={(item) =>
                  isItemDisabledForPlayer({
                    item,
                    actor: bottomPlayer,
                    players: viewPlayers,
                    overcharge: viewOvercharge,
                    remainingTotal: viewRemaining.total,
                  })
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
                      {mode === "pvp" && (
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] text-amber-200 uppercase">
                          Aktif
                        </span>
                      )}
                      {isOnline && (
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] text-amber-200 uppercase">
                          Kamu
                        </span>
                      )}
                      {bottomPlayer.skipped && (
                        <span className="rounded bg-orange-500/20 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-orange-300 uppercase">
                          Skip
                        </span>
                      )}
                      {viewActiveId === bottomPlayer.id && viewOvercharge && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-amber-200">
                          <Zap className="h-2.5 w-2.5" /> 2×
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
                  </div>
                }
              />
            </section>

            {/* Compact Tabletop Log */}
            {viewLogs.length > 0 && (
              <div className="rounded-2xl border border-stone-800/80 bg-black/35 px-3.5 py-2.5">
                <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-stone-500">
                  Catatan Meja
                </div>
                <ul className="space-y-1 text-xs">
                  {viewLogs.slice(0, 4).map((entry) => (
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
              </div>
            )}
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

      {/* Private Peek Modal for 2-4P Pass & Play */}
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
            className="brass-card w-full max-w-lg rounded-3xl p-6 text-center"
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/50 bg-amber-500/15 text-amber-300">
              <Trophy className="h-7 w-7" />
            </div>
            <h2 className="mt-3 font-display text-2xl font-extrabold tracking-wider text-amber-100">
              {viewPlayers.find((p) => p.id === viewWinnerId)?.name ?? "Pemain"}{" "}
              Menang!
            </h2>
            <p className="mt-1 font-mono text-xs uppercase tracking-widest text-stone-400">
              Selesai di Ronde {viewRound}
            </p>

            <div className="mt-5 grid grid-cols-2 gap-2.5 text-left">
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
                      <span>Tembakan</span>
                      <span className="text-stone-200">{p.stats.shotsFired}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>DMG Masuk</span>
                      <span className="text-red-300">{p.stats.damageDealt}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Blank Lolos</span>
                      <span className="text-sky-300">{p.stats.blanksSurvived}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Alat Dipakai</span>
                      <span className="text-amber-200">{p.stats.itemsUsed}</span>
                    </div>
                    {p.stats.itemsStolen > 0 && (
                      <div className="flex justify-between">
                        <span>Diambil</span>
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
                onClick={returnToMenu}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-stone-700 bg-black/40 px-4 py-3 text-xs font-semibold text-stone-200 transition hover:border-amber-500/45"
              >
                <Home className="h-4 w-4" />
                Menu Utama
              </button>
              {(!isOnline || onlineSession?.playerId === onlineRoom?.hostPlayerId) && (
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

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />

      {!inMenu && (
        <footer className="pb-3 text-center font-mono text-[10px] tracking-widest text-stone-600 uppercase">
          A = Tembak Lawan · S = Uji Diri · M = Suara · ? = Aturan & Alat
        </footer>
      )}
    </div>
  );
}
