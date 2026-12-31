"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bot,
  Crosshair,
  HelpCircle,
  Home,
  RotateCcw,
  Shield,
  Swords,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import {
  createInitialPlayer,
  dealItems,
  decideBotAction,
  generateRoundCylinder,
  getRemainingCounts,
  respinRemaining,
} from "@/lib/engine";
import { sound } from "@/lib/sound";
import type {
  ChamberState,
  Difficulty,
  GameMode,
  GamePhase,
  ItemId,
  LogEntry,
  PlayerState,
  Shell,
  ShotVisual,
} from "@/lib/types";
import { ItemRack } from "./ItemRack";
import { RevolverCylinder } from "./RevolverCylinder";
import { RulesModal } from "./RulesModal";
import { ShellTray } from "./ShellTray";

const DIFFICULTY_META: Record<
  Difficulty,
  { label: string; desc: string }
> = {
  rookie: { label: "Rookie", desc: "Santai & suka spekulasi" },
  sharp: { label: "Sharp", desc: "Hitung peluang & item" },
  high_roller: { label: "High Roller", desc: "Agresif & kalkulatif" },
};

const HP_OPTIONS = [3, 4, 5] as const;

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
    <div className="flex items-center gap-1.5" aria-label={`HP ${hp} dari ${maxHp}`}>
      {Array.from({ length: maxHp }, (_, i) => {
        const filled = i < hp;
        return (
          <span
            key={i}
            className={`h-3.5 w-3.5 rounded-sm border transition-all duration-300 ${
              filled
                ? isCurrent
                  ? "border-amber-200/80 bg-gradient-to-br from-amber-300 to-red-600 shadow-[0_0_10px_rgba(245,158,11,0.45)]"
                  : "border-red-300/60 bg-gradient-to-br from-red-400 to-red-700"
                : "border-stone-700 bg-black/50 opacity-50"
            }`}
          />
        );
      })}
    </div>
  );
}

export function GunRouletteGame() {
  // Lobby settings
  const [mode, setMode] = useState<GameMode>("bot");
  const [difficulty, setDifficulty] = useState<Difficulty>("sharp");
  const [startingHp, setStartingHp] = useState<number>(4);

  // Core game state
  const [phase, setPhase] = useState<GamePhase>("lobby");
  const [round, setRound] = useState<number>(1);
  const [players, setPlayers] = useState<[PlayerState, PlayerState]>(() => [
    createInitialPlayer(0, "Kamu", false, 4),
    createInitialPlayer(1, "Dealer Bot", true, 4),
  ]);
  const [activePlayer, setActivePlayer] = useState<0 | 1>(0);
  const [chambers, setChambers] = useState<ChamberState[]>([
    "live",
    "blank",
    "blank",
    "empty",
    "empty",
    "empty",
  ]);
  const [totalShells, setTotalShells] = useState<number>(3);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [spentShells, setSpentShells] = useState<Shell[]>([]);
  const [overcharge, setOvercharge] = useState<boolean>(false);
  const [peekedShell, setPeekedShell] = useState<Shell | null>(null);
  const [privatePeekModal, setPrivatePeekModal] = useState<{
    playerName: string;
    shell: Shell;
  } | null>(null);
  const [botKnownShell, setBotKnownShell] = useState<Shell | null>(null);
  const [winnerId, setWinnerId] = useState<0 | 1 | null>(null);

  // Visuals & UI
  const [rotationDeg, setRotationDeg] = useState<number>(0);
  const [isSpinning, setIsSpinning] = useState<boolean>(false);
  const [shaking, setShaking] = useState<boolean>(false);
  const [shotVisual, setShotVisual] = useState<ShotVisual | null>(null);
  const [callout, setCallout] = useState<{
    text: string;
    tone: "live" | "blank" | "item" | "warn";
    nonce: number;
  } | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [muted, setMuted] = useState<boolean>(false);
  const [showOddsHint, setShowOddsHint] = useState<boolean>(true);
  const [rulesOpen, setRulesOpen] = useState<boolean>(false);
  const [introMeta, setIntroMeta] = useState<{ live: number; blank: number }>({
    live: 1,
    blank: 2,
  });

  const timersRef = useRef<number[]>([]);
  const logSeqRef = useRef<number>(0);
  const shotSeqRef = useRef<number>(0);
  const botBusyRef = useRef<boolean>(false);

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

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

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
      setLogs((prev) => [entry, ...prev].slice(0, 6));
    },
    []
  );

  const triggerCallout = useCallback(
    (text: string, tone: "live" | "blank" | "item" | "warn") => {
      shotSeqRef.current += 1;
      setCallout({ text, tone, nonce: shotSeqRef.current });
    },
    []
  );

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      sound.setMuted(next);
      return next;
    });
  }, []);

  const beginRound = useCallback(
    (
      nextRound: number,
      nextPlayers: [PlayerState, PlayerState],
      starter: 0 | 1
    ) => {
      const generated = generateRoundCylinder(nextRound);
      const updatedPlayers: [PlayerState, PlayerState] = [
        {
          ...nextPlayers[0],
          items: dealItems(nextPlayers[0].items, 2),
          skipped: false,
        },
        {
          ...nextPlayers[1],
          items: dealItems(nextPlayers[1].items, 2),
          skipped: false,
        },
      ];

      setRound(nextRound);
      setPlayers(updatedPlayers);
      setChambers(generated.chambers);
      setTotalShells(generated.totalShells);
      setCurrentIndex(0);
      setSpentShells([]);
      setOvercharge(false);
      setPeekedShell(null);
      setPrivatePeekModal(null);
      setBotKnownShell(null);
      setActivePlayer(starter);
      setIntroMeta({ live: generated.liveCount, blank: generated.blankCount });
      setIsSpinning(false);
      setRotationDeg(0);
      setPhase("round_intro");

      sound.load();
      addLog(
        nextRound,
        "Meja",
        `Ronde ${nextRound}: ${generated.liveCount} LIVE · ${generated.blankCount} BLANK dimuat (+2 item).`,
        "system"
      );

      schedule(() => {
        setIsSpinning(true);
        setRotationDeg(720);
        sound.spin();
        schedule(() => {
          setIsSpinning(false);
          setPhase("playing");
        }, 1080);
      }, 1750);
    },
    [addLog, schedule]
  );

  const skipIntroAndSpin = useCallback(() => {
    if (phase !== "round_intro" || isSpinning) return;
    clearTimers();
    setIsSpinning(true);
    setRotationDeg(720);
    sound.spin();
    schedule(() => {
      setIsSpinning(false);
      setPhase("playing");
    }, 1050);
  }, [clearTimers, isSpinning, phase, schedule]);

  const startMatch = useCallback(() => {
    clearTimers();
    botBusyRef.current = false;
    setWinnerId(null);
    setLogs([]);
    setShotVisual(null);
    setCallout(null);

    const p0 = createInitialPlayer(
      0,
      mode === "bot" ? "Kamu" : "Pemain 1",
      false,
      startingHp
    );
    const p1 = createInitialPlayer(
      1,
      mode === "bot" ? `Dealer (${DIFFICULTY_META[difficulty].label})` : "Pemain 2",
      mode === "bot",
      startingHp
    );

    beginRound(1, [p0, p1], 0);
  }, [beginRound, clearTimers, difficulty, mode, startingHp]);

  const returnToLobby = useCallback(() => {
    clearTimers();
    botBusyRef.current = false;
    setPhase("lobby");
    setPrivatePeekModal(null);
    setPeekedShell(null);
    setShotVisual(null);
    setCallout(null);
  }, [clearTimers]);

  const finishTurnTransition = useCallback(
    (
      currentTurn: 0 | 1,
      keepTurn: boolean,
      latestPlayers: [PlayerState, PlayerState],
      nextIdx: number,
      currentTotal: number,
      currentRound: number
    ) => {
      // Check winner
      if (latestPlayers[0].hp <= 0 || latestPlayers[1].hp <= 0) {
        const winner: 0 | 1 = latestPlayers[0].hp > 0 ? 0 : 1;
        setWinnerId(winner);
        setPhase("gameover");
        if (latestPlayers[winner].isBot) sound.lose();
        else sound.win();
        addLog(
          currentRound,
          latestPlayers[winner].name,
          "Memenangkan duel!",
          "system"
        );
        return;
      }

      // Check empty cylinder -> next round
      if (nextIdx >= currentTotal) {
        const starter: 0 | 1 = keepTurn ? currentTurn : currentTurn === 0 ? 1 : 0;
        addLog(currentRound, "Meja", "Silinder kosong — memuat ronde baru...", "system");
        schedule(() => {
          beginRound(currentRound + 1, latestPlayers, starter);
        }, 550);
        return;
      }

      if (keepTurn) {
        setActivePlayer(currentTurn);
        setPhase("playing");
        return;
      }

      const rivalId: 0 | 1 = currentTurn === 0 ? 1 : 0;
      if (latestPlayers[rivalId].skipped) {
        const cleared: [PlayerState, PlayerState] = [
          { ...latestPlayers[0] },
          { ...latestPlayers[1] },
        ];
        cleared[rivalId] = { ...cleared[rivalId], skipped: false };
        setPlayers(cleared);
        triggerCallout(`${cleared[rivalId].name} TER-SKIP!`, "warn");
        addLog(
          currentRound,
          cleared[rivalId].name,
          "Melewatkan giliran (Jammer).",
          "warn"
        );
        setActivePlayer(currentTurn);
        setPhase("playing");
        return;
      }

      setActivePlayer(rivalId);
      setPhase("playing");
    },
    [addLog, beginRound, schedule, triggerCallout]
  );

  const executeShot = useCallback(
    (target: "self" | "rival") => {
      if (phase !== "playing") return;
      const shell = chambers[currentIndex];
      if (!shell || shell === "empty") return;

      const shooterId = activePlayer;
      const rivalId: 0 | 1 = shooterId === 0 ? 1 : 0;
      const targetId: 0 | 1 = target === "self" ? shooterId : rivalId;
      const dmg = shell === "live" ? (overcharge ? 2 : 1) : 0;

      setPhase("resolving");
      setPeekedShell(null);
      setPrivatePeekModal(null);
      setBotKnownShell(null);

      const nextPlayers: [PlayerState, PlayerState] = [
        { ...players[0], stats: { ...players[0].stats } },
        { ...players[1], stats: { ...players[1].stats } },
      ];
      nextPlayers[shooterId].stats.shotsFired += 1;

      if (shell === "live") {
        nextPlayers[targetId].hp = Math.max(0, nextPlayers[targetId].hp - dmg);
        if (target === "rival") {
          nextPlayers[shooterId].stats.liveHitsDealt += 1;
          nextPlayers[shooterId].stats.damageDealt += dmg;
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
          nextPlayers[shooterId].name,
          target === "self"
            ? `Menguji diri sendiri → LIVE (−${dmg} HP).`
            : `Menembak ${nextPlayers[rivalId].name} → LIVE (−${dmg} HP).`,
          "live"
        );
      } else {
        if (target === "self") {
          nextPlayers[shooterId].stats.blanksSurvived += 1;
        }
        sound.blank();
        triggerCallout(
          target === "self" ? "BLANK! +1 GILIRAN" : "BLANK!",
          "blank"
        );
        addLog(
          round,
          nextPlayers[shooterId].name,
          target === "self"
            ? "Menguji diri sendiri → BLANK (dapat giliran lagi!)."
            : `Menembak ${nextPlayers[rivalId].name} → BLANK.`,
          "blank"
        );
      }

      shotSeqRef.current += 1;
      setShotVisual({
        kind: shell,
        targetId,
        damage: dmg,
        nonce: shotSeqRef.current,
      });

      setPlayers(nextPlayers);
      setOvercharge(false);

      const nextIndex = currentIndex + 1;
      setSpentShells((prev) => [...prev, shell]);
      setCurrentIndex(nextIndex);
      setRotationDeg((prev) => prev - 60);

      const keepTurn = target === "self" && shell === "blank";

      schedule(() => {
        finishTurnTransition(
          shooterId,
          keepTurn,
          nextPlayers,
          nextIndex,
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
      finishTurnTransition,
      overcharge,
      phase,
      players,
      round,
      schedule,
      totalShells,
      triggerCallout,
    ]
  );

  const isItemDisabledFor = useCallback(
    (player: PlayerState, rival: PlayerState, item: ItemId): boolean => {
      if (item === "medkit") return player.hp >= player.maxHp;
      if (item === "overcharge") return overcharge;
      if (item === "jam") return rival.skipped;
      if (item === "spin") return totalShells - currentIndex < 2;
      return false;
    },
    [currentIndex, overcharge, totalShells]
  );

  const useItem = useCallback(
    (item: ItemId) => {
      if (phase !== "playing") return;
      const actorId = activePlayer;
      const rivalId: 0 | 1 = actorId === 0 ? 1 : 0;
      const actor = players[actorId];
      const rival = players[rivalId];

      const idxInHand = actor.items.indexOf(item);
      if (idxInHand === -1) return;
      if (isItemDisabledFor(actor, rival, item)) return;

      const updatedItems = [...actor.items];
      updatedItems.splice(idxInHand, 1);

      const nextPlayers: [PlayerState, PlayerState] = [
        { ...players[0], stats: { ...players[0].stats } },
        { ...players[1], stats: { ...players[1].stats } },
      ];
      nextPlayers[actorId].items = updatedItems;
      nextPlayers[actorId].stats.itemsUsed += 1;

      if (item === "loupe") {
        const nextShell = chambers[currentIndex];
        if (nextShell !== "live" && nextShell !== "blank") return;
        sound.peek();
        setPlayers(nextPlayers);
        if (actor.isBot) {
          setBotKnownShell(nextShell);
          triggerCallout(`${actor.name} memakai Loupe`, "item");
          addLog(round, actor.name, "Mengintip slot berikutnya (Loupe).", "item");
        } else if (mode === "pvp") {
          setPrivatePeekModal({ playerName: actor.name, shell: nextShell });
          addLog(round, actor.name, "Mengintip slot berikutnya secara rahasia.", "item");
        } else {
          setPeekedShell(nextShell);
          triggerCallout(
            `INTIP: ${nextShell === "live" ? "LIVE" : "BLANK"}`,
            nextShell
          );
          addLog(
            round,
            actor.name,
            `Mengintip slot berikutnya → ${nextShell.toUpperCase()}.`,
            "item"
          );
        }
        return;
      }

      if (item === "spin") {
        sound.spin();
        const respun = respinRemaining(chambers, currentIndex, totalShells);
        setChambers(respun);
        setPeekedShell(null);
        setPrivatePeekModal(null);
        setBotKnownShell(null);
        setPlayers(nextPlayers);
        setPhase("resolving");
        setIsSpinning(true);
        setRotationDeg((prev) => prev - 720);
        triggerCallout("RE-SPIN! SILINDER DIACAK", "item");
        addLog(round, actor.name, "Memutar ulang sisa peluru (Re-Spin).", "item");
        schedule(() => {
          setIsSpinning(false);
          setPhase("playing");
        }, 1050);
        return;
      }

      if (item === "eject") {
        const popped = chambers[currentIndex];
        if (popped !== "live" && popped !== "blank") return;
        sound.eject();
        setPhase("resolving");
        setPeekedShell(null);
        setPrivatePeekModal(null);
        setBotKnownShell(null);
        setPlayers(nextPlayers);

        const nextIdx = currentIndex + 1;
        setSpentShells((prev) => [...prev, popped]);
        setCurrentIndex(nextIdx);
        setRotationDeg((prev) => prev - 60);

        shotSeqRef.current += 1;
        setShotVisual({
          kind: popped === "live" ? "eject_live" : "eject_blank",
          targetId: null,
          damage: 0,
          nonce: shotSeqRef.current,
        });
        triggerCallout(
          `DIBUANG: ${popped === "live" ? "LIVE" : "BLANK"}`,
          popped
        );
        addLog(
          round,
          actor.name,
          `Membuang slot berikutnya → ${popped.toUpperCase()} (Eject).`,
          popped
        );

        schedule(() => {
          if (nextIdx >= totalShells) {
            beginRound(round + 1, nextPlayers, actorId);
          } else {
            setPhase("playing");
          }
        }, 780);
        return;
      }

      if (item === "overcharge") {
        sound.overcharge();
        setOvercharge(true);
        setPlayers(nextPlayers);
        triggerCallout("OVERCHARGE! 2× DMG", "item");
        addLog(
          round,
          actor.name,
          "Mengaktifkan Overcharge (tembakan LIVE berikutnya 2 DMG).",
          "item"
        );
        return;
      }

      if (item === "medkit") {
        sound.heal();
        nextPlayers[actorId].hp = Math.min(
          nextPlayers[actorId].maxHp,
          nextPlayers[actorId].hp + 1
        );
        setPlayers(nextPlayers);
        triggerCallout("+1 HP PULIH", "item");
        addLog(round, actor.name, "Memakai Patch (+1 HP).", "item");
        return;
      }

      if (item === "jam") {
        sound.jam();
        nextPlayers[rivalId].skipped = true;
        setPlayers(nextPlayers);
        triggerCallout(`${rival.name} DI-JAM!`, "warn");
        addLog(
          round,
          actor.name,
          `Memasang Jammer pada ${rival.name} (lewat 1 giliran).`,
          "warn"
        );
      }
    },
    [
      activePlayer,
      addLog,
      beginRound,
      chambers,
      currentIndex,
      isItemDisabledFor,
      mode,
      phase,
      players,
      round,
      schedule,
      totalShells,
      triggerCallout,
    ]
  );

  // Bot automation
  useEffect(() => {
    if (phase !== "playing") {
      botBusyRef.current = false;
      return;
    }
    const actor = players[activePlayer];
    if (!actor.isBot) {
      botBusyRef.current = false;
      return;
    }
    if (botBusyRef.current) return;
    botBusyRef.current = true;

    const counts = getRemainingCounts(chambers, currentIndex);
    const rival = players[activePlayer === 0 ? 1 : 0];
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
        useItem(decision.item);
      } else {
        executeShot(decision.target);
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
    executeShot,
    overcharge,
    phase,
    players,
    useItem,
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
      if (k === "r" && phase === "gameover") {
        startMatch();
        return;
      }
      if (k === "escape") {
        setRulesOpen(false);
        setPrivatePeekModal(null);
        return;
      }
      if (
        phase === "playing" &&
        !players[activePlayer].isBot &&
        !privatePeekModal &&
        !rulesOpen
      ) {
        if (k === "a") executeShot("rival");
        else if (k === "s") executeShot("self");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activePlayer,
    executeShot,
    phase,
    players,
    privatePeekModal,
    rulesOpen,
    startMatch,
    toggleMute,
  ]);

  const counts = useMemo(
    () => getRemainingCounts(chambers, currentIndex),
    [chambers, currentIndex]
  );

  const activeObj = players[activePlayer];
  const rivalObj = players[activePlayer === 0 ? 1 : 0];
  const humanCanAct =
    phase === "playing" && !activeObj.isBot && !privatePeekModal;

  const statusLabel =
    phase === "round_intro"
      ? `MEMUAT: ${introMeta.live} LIVE · ${introMeta.blank} BLANK`
      : phase === "resolving"
        ? isSpinning
          ? "MEMUTAR SILINDER..."
          : "MEMPROSES..."
        : phase === "gameover"
          ? "PERMAINAN SELESAI"
          : activeObj.isBot
            ? `${activeObj.name.toUpperCase()} BERPIKIR...`
            : `GILIRAN ${activeObj.name.toUpperCase()}`;

  // Top card is always Player 1 in Bot mode, or inactive opponent on top in PvP?
  // Keeping P0 at bottom & P1 at top feels super stable and clear on one screen!
  const topPlayer = players[1];
  const bottomPlayer = players[0];

  const isBotMode = mode === "bot";

  return (
    <div
      className={`table-surface felt-grid relative flex min-h-screen flex-col ${
        shaking ? "animate-shake" : ""
      }`}
    >
      {/* Top Navbar */}
      <header className="mx-auto flex w-full max-w-4xl items-center justify-between px-4 pt-4 pb-2">
        <button
          type="button"
          onClick={returnToLobby}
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
          {phase !== "lobby" && (
            <button
              type="button"
              onClick={returnToLobby}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-stone-700/80 bg-black/40 px-3 text-xs font-medium text-stone-300 transition hover:border-amber-500/40 hover:text-amber-100"
              title="Kembali ke lobi"
            >
              <Home className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Lobi</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setRulesOpen(true)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-stone-700/80 bg-black/40 text-stone-300 transition hover:border-amber-500/40 hover:text-amber-100"
            aria-label="Aturan permainan"
            title="Cara bermain"
          >
            <HelpCircle className="h-4 w-4" />
          </button>
          <button
            type="button"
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
        {phase === "lobby" ? (
          <div className="brass-card w-full max-w-xl rounded-3xl p-6 sm:p-8">
            <div className="flex flex-col items-center text-center">
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-amber-200">
                <Swords className="h-3.5 w-3.5" />
                Edisi Tabletop Arcade
              </div>
              <h2 className="font-display text-3xl font-extrabold tracking-[0.12em] text-amber-100 sm:text-4xl">
                GUN ROULETTE
              </h2>
              <p className="mt-2 max-w-md text-sm text-stone-400">
                Hitung peluang peluru <span className="text-red-300">LIVE</span> &{" "}
                <span className="text-sky-300">BLANK</span>, manfaatkan item taktis,
                dan kalahkan lawan dalam duel silinder enam ruang.
              </p>
            </div>

            {/* Mode selector */}
            <div className="mt-7">
              <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.18em] text-stone-400">
                Mode Permainan
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setMode("bot")}
                  className={`flex items-center gap-3 rounded-2xl border p-3.5 text-left transition ${
                    mode === "bot"
                      ? "border-amber-400/75 bg-amber-500/12 text-amber-100 shadow-[0_0_24px_rgba(212,162,76,0.14)]"
                      : "border-stone-800 bg-black/35 text-stone-300 hover:border-stone-600"
                  }`}
                >
                  <Bot className="h-5 w-5 shrink-0 text-amber-300" />
                  <div>
                    <div className="text-sm font-semibold">Vs Dealer Bot</div>
                    <div className="text-[11px] text-stone-400">Duel solo lawan AI</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setMode("pvp")}
                  className={`flex items-center gap-3 rounded-2xl border p-3.5 text-left transition ${
                    mode === "pvp"
                      ? "border-amber-400/75 bg-amber-500/12 text-amber-100 shadow-[0_0_24px_rgba(212,162,76,0.14)]"
                      : "border-stone-800 bg-black/35 text-stone-300 hover:border-stone-600"
                  }`}
                >
                  <Users className="h-5 w-5 shrink-0 text-amber-300" />
                  <div>
                    <div className="text-sm font-semibold">2-Player Lokal</div>
                    <div className="text-[11px] text-stone-400">Pass & play 1 layar</div>
                  </div>
                </button>
              </div>
            </div>

            {/* Difficulty selector */}
            {mode === "bot" && (
              <div className="mt-5">
                <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.18em] text-stone-400">
                  Level AI Dealer
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(["rookie", "sharp", "high_roller"] as Difficulty[]).map(
                    (lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setDifficulty(lvl)}
                        className={`rounded-xl border px-3 py-2.5 text-center transition ${
                          difficulty === lvl
                            ? "border-amber-400/75 bg-amber-500/12 text-amber-100"
                            : "border-stone-800 bg-black/35 text-stone-400 hover:border-stone-600 hover:text-stone-200"
                        }`}
                      >
                        <div className="text-xs font-semibold">
                          {DIFFICULTY_META[lvl].label}
                        </div>
                        <div className="mt-0.5 text-[10px] opacity-75">
                          {DIFFICULTY_META[lvl].desc}
                        </div>
                      </button>
                    )
                  )}
                </div>
              </div>
            )}

            {/* HP selector */}
            <div className="mt-5">
              <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.18em] text-stone-400">
                Panjang Duel (HP Awal)
              </label>
              <div className="grid grid-cols-3 gap-2">
                {HP_OPTIONS.map((hp) => (
                  <button
                    key={hp}
                    type="button"
                    onClick={() => setStartingHp(hp)}
                    className={`rounded-xl border px-3 py-2 font-mono text-xs font-semibold transition ${
                      startingHp === hp
                        ? "border-amber-400/75 bg-amber-500/12 text-amber-100"
                        : "border-stone-800 bg-black/35 text-stone-400 hover:border-stone-600 hover:text-stone-200"
                    }`}
                  >
                    {hp} HP {hp === 3 ? "· Cepat" : hp === 4 ? "· Standar" : "· Panjang"}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={startMatch}
              className="mt-7 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 px-6 py-3.5 font-display text-sm font-bold tracking-[0.18em] text-stone-950 shadow-[0_10px_30px_rgba(212,162,76,0.32)] transition hover:brightness-110 active:scale-[0.99]"
            >
              <Crosshair className="h-4 w-4" />
              MULAI DUEL
            </button>
          </div>
        ) : (
          <div className="flex w-full max-w-2xl flex-col gap-3">
            {/* Shell Counter Tray */}
            <ShellTray
              round={round}
              liveRemaining={counts.live}
              blankRemaining={counts.blank}
              livePct={counts.livePct}
              spentShells={spentShells}
              showOddsHint={showOddsHint}
              onToggleOddsHint={() => setShowOddsHint((v) => !v)}
            />

            {/* Top Player Card (Bot or Player 2) */}
            <section
              className={`brass-card rounded-2xl p-3.5 transition-all duration-200 ${
                activePlayer === 1 && phase !== "gameover"
                  ? "border-amber-400/70 shadow-[0_0_28px_rgba(212,162,76,0.2)]"
                  : "border-stone-800/80 opacity-90"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
                      activePlayer === 1
                        ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                        : "border-stone-700 bg-black/40 text-stone-400"
                    }`}
                  >
                    {topPlayer.isBot ? (
                      <Bot className="h-4 w-4" />
                    ) : (
                      <User className="h-4 w-4" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-stone-100">
                        {topPlayer.name}
                      </span>
                      {topPlayer.skipped && (
                        <span className="rounded bg-orange-500/20 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-orange-300 uppercase">
                          Jam
                        </span>
                      )}
                      {activePlayer === 1 && overcharge && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-amber-200">
                          <Zap className="h-2.5 w-2.5" /> 2×
                        </span>
                      )}
                    </div>
                    <HpPips
                      hp={topPlayer.hp}
                      maxHp={topPlayer.maxHp}
                      isCurrent={activePlayer === 1}
                    />
                  </div>
                </div>
                <span className="font-mono text-xs text-stone-400">
                  {topPlayer.hp}/{topPlayer.maxHp} HP
                </span>
              </div>

              {/* Show top player's items (clickable if human PvP turn, read-only if Bot) */}
              <div className="mt-2.5">
                <ItemRack
                  items={topPlayer.items}
                  canAct={!isBotMode && activePlayer === 1 && humanCanAct}
                  onUseItem={useItem}
                  isItemDisabled={(item) =>
                    isItemDisabledFor(topPlayer, bottomPlayer, item)
                  }
                />
              </div>
            </section>

            {/* Center Stage: Revolver Cylinder */}
            <div className="relative flex flex-col items-center justify-center py-1">
              {callout && (
                <div
                  key={callout.nonce}
                  className={`animate-float-up pointer-events-none absolute top-0 z-40 rounded-full border px-4 py-1.5 font-mono text-xs font-bold tracking-widest uppercase shadow-lg backdrop-blur ${
                    callout.tone === "live"
                      ? "border-red-400/70 bg-red-950/90 text-red-200"
                      : callout.tone === "blank"
                        ? "border-sky-300/70 bg-sky-950/90 text-sky-200"
                        : callout.tone === "warn"
                          ? "border-orange-300/70 bg-orange-950/90 text-orange-200"
                          : "border-amber-300/70 bg-amber-950/90 text-amber-200"
                  }`}
                >
                  {callout.text}
                </div>
              )}

              <RevolverCylinder
                chambers={chambers}
                currentIndex={currentIndex}
                rotationDeg={rotationDeg}
                isSpinning={isSpinning}
                revealAll={phase === "round_intro" && !isSpinning}
                peekedShell={
                  !activeObj.isBot && mode === "bot" ? peekedShell : null
                }
                overcharge={overcharge}
                shotVisual={shotVisual}
                statusLabel={statusLabel}
              />

              {phase === "round_intro" && !isSpinning && (
                <button
                  type="button"
                  onClick={skipIntroAndSpin}
                  className="mt-2 rounded-full border border-amber-400/50 bg-amber-500/15 px-4 py-1 font-mono text-[11px] font-semibold tracking-wider text-amber-200 uppercase transition hover:bg-amber-500/25"
                >
                  Putar & Mulai →
                </button>
              )}
            </div>

            {/* Action Buttons (Always clearly target active player!) */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={!humanCanAct}
                onClick={() => executeShot("rival")}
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
                  Target: {humanCanAct ? rivalObj.name : "—"} · [A]
                </span>
              </button>

              <button
                type="button"
                disabled={!humanCanAct}
                onClick={() => executeShot("self")}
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

            {/* Bottom Player Card (You / Player 1) */}
            <section
              className={`brass-card rounded-2xl p-3.5 transition-all duration-200 ${
                activePlayer === 0 && phase !== "gameover"
                  ? "border-amber-400/70 shadow-[0_0_28px_rgba(212,162,76,0.2)]"
                  : "border-stone-800/80 opacity-90"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
                      activePlayer === 0
                        ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                        : "border-stone-700 bg-black/40 text-stone-400"
                    }`}
                  >
                    <User className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-stone-100">
                        {bottomPlayer.name}
                      </span>
                      {bottomPlayer.skipped && (
                        <span className="rounded bg-orange-500/20 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-orange-300 uppercase">
                          Jam
                        </span>
                      )}
                      {activePlayer === 0 && overcharge && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-amber-200">
                          <Zap className="h-2.5 w-2.5" /> 2×
                        </span>
                      )}
                    </div>
                    <HpPips
                      hp={bottomPlayer.hp}
                      maxHp={bottomPlayer.maxHp}
                      isCurrent={activePlayer === 0}
                    />
                  </div>
                </div>
                <span className="font-mono text-xs text-stone-400">
                  {bottomPlayer.hp}/{bottomPlayer.maxHp} HP
                </span>
              </div>

              <div className="mt-2.5">
                <ItemRack
                  items={bottomPlayer.items}
                  canAct={activePlayer === 0 && humanCanAct}
                  onUseItem={useItem}
                  isItemDisabled={(item) =>
                    isItemDisabledFor(bottomPlayer, topPlayer, item)
                  }
                />
              </div>
            </section>

            {/* Compact Tabletop Log */}
            {logs.length > 0 && (
              <div className="rounded-2xl border border-stone-800/80 bg-black/35 px-3.5 py-2.5">
                <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-stone-500">
                  Catatan Meja
                </div>
                <ul className="space-y-1 text-xs">
                  {logs.slice(0, 4).map((entry) => (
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

      {/* Private Peek Modal for 2-Player Pass & Play */}
      {privatePeekModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="brass-card flex w-full max-w-xs flex-col items-center rounded-2xl p-6 text-center">
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-amber-300">
              Rahasia · {privatePeekModal.playerName}
            </span>
            <h3 className="mt-2 text-sm text-stone-300">
              Isi slot berikutnya adalah:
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
      {phase === "gameover" && winnerId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-4 backdrop-blur-sm">
          <div className="brass-card w-full max-w-md rounded-3xl p-6 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/50 bg-amber-500/15 text-amber-300">
              <Trophy className="h-7 w-7" />
            </div>
            <h2 className="mt-3 font-display text-2xl font-extrabold tracking-wider text-amber-100">
              {players[winnerId].name} Menang!
            </h2>
            <p className="mt-1 font-mono text-xs uppercase tracking-widest text-stone-400">
              Selesai di Ronde {round}
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3 text-left">
              {players.map((p) => (
                <div
                  key={p.id}
                  className={`rounded-2xl border p-3 ${
                    p.id === winnerId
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
                      <span>Item Dipakai</span>
                      <span className="text-amber-200">{p.stats.itemsUsed}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 flex gap-2.5">
              <button
                type="button"
                onClick={returnToLobby}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-stone-700 bg-black/40 px-4 py-3 text-xs font-semibold text-stone-200 transition hover:border-amber-500/45"
              >
                <Home className="h-4 w-4" />
                Lobi
              </button>
              <button
                type="button"
                onClick={startMatch}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 px-4 py-3 text-xs font-bold text-stone-950 transition hover:brightness-110"
              >
                <RotateCcw className="h-4 w-4" />
                Rematch [R]
              </button>
            </div>
          </div>
        </div>
      )}

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />

      {/* Subtle footer tip */}
      {phase !== "lobby" && (
        <footer className="pb-3 text-center font-mono text-[10px] tracking-widest text-stone-600 uppercase">
          A = Tembak Lawan · S = Uji Diri · M = Suara · ? = Aturan
        </footer>
      )}
    </div>
  );
}
