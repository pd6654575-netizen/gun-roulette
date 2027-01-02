"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  Bot,
  Crosshair,
  Globe,
  GraduationCap,
  HelpCircle,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  Swords,
  Unlock,
  Users,
} from "lucide-react";
import {
  ALL_CHARACTER_IDS,
  CHARACTER_DEFS,
  isCharacterLocked,
  NON_DEFAULT_CHARACTERS_LOCKED,
  sanitizeCharacter,
} from "@/lib/engine";
import { sound } from "@/lib/sound";
import type {
  CharacterId,
  Difficulty,
  GameMode,
  OnlineRoomMode,
  PublicRoomListing,
} from "@/lib/types";
import { CharacterPicker } from "./CharacterPicker";
import type { ClientAuthUser } from "./AuthModal";

export interface MainMenuProps {
  initialRoomCode?: string;
  authUser?: ClientAuthUser | null;
  authLoading?: boolean;
  onOpenAuth?: (hint?: string) => void;
  onStartLocal: (config: {
    maxHp: number;
    playerCount: number;
    playerNames: string[];
    playerCharacters: CharacterId[];
  }) => void;
  onStartDealer: (config: {
    maxHp: number;
    difficulty: Difficulty;
    character: CharacterId;
  }) => void;
  onStartTeamers: (config: {
    teamMaxHp: number;
    difficulty: Difficulty;
    playerCount: number;
    playerNames: string[];
    playerCharacters: CharacterId[];
  }) => void;
  onStartTutorial: () => void;
  onCreateOnline: (config: {
    hostName: string;
    maxPlayers: number;
    maxHp: number;
    isPublic: boolean;
    roomMode: OnlineRoomMode;
    difficulty: Difficulty;
    character: CharacterId;
  }) => Promise<string | null>;
  onJoinOnline: (config: {
    code: string;
    playerName: string;
    character: CharacterId;
  }) => Promise<string | null>;
  onOpenRules: () => void;
  onScreenChange?: (screen: "home" | "modes") => void;
  onClearError?: () => void;
}

const HP_LIST = [3, 4, 5, 6] as const;
const PLAYER_COUNTS = [2, 3, 4, 5, 6] as const;

const DEALER_LEVELS: Record<Difficulty, { label: string; desc: string }> = {
  rookie: { label: "Mudah", desc: "Cocok pemula" },
  sharp: { label: "Sedang", desc: "Hitung peluang" },
  high_roller: { label: "Sulit", desc: "Agresif & taktis" },
};

export function MainMenu({
  initialRoomCode = "",
  authUser = null,
  authLoading = false,
  onOpenAuth,
  onStartLocal,
  onStartDealer,
  onStartTeamers,
  onStartTutorial,
  onCreateOnline,
  onJoinOnline,
  onOpenRules,
  onScreenChange,
  onClearError,
}: MainMenuProps) {
  const [screen, setScreen] = useState<"home" | "modes">(
    initialRoomCode ? "modes" : "home"
  );
  const [mode, setMode] = useState<GameMode>("online");
  const [hp, setHp] = useState<number>(4);
  const [dealerLevel, setDealerLevel] = useState<Difficulty>("sharp");

  // Online options
  const [onlineTab, setOnlineTab] = useState<"create" | "join">("join");
  const [onlineRoomMode, setOnlineRoomMode] = useState<OnlineRoomMode>("pvp");
  const [onlineName, setOnlineName] = useState<string>("");
  const [onlineMaxPlayers, setOnlineMaxPlayers] = useState<number>(4);
  const [isPublic, setIsPublic] = useState<boolean>(true);
  const [joinCode, setJoinCode] = useState<string>(initialRoomCode.toUpperCase());
  const [onlineBusy, setOnlineBusy] = useState<boolean>(false);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [publicRooms, setPublicRooms] = useState<PublicRoomListing[]>([]);
  const [loadingRooms, setLoadingRooms] = useState<boolean>(false);

  // Local 2-6P options
  const [localCount, setLocalCount] = useState<number>(2);
  const [localNames, setLocalNames] = useState<string[]>([
    "Pemain 1",
    "Pemain 2",
    "Pemain 3",
    "Pemain 4",
    "Pemain 5",
    "Pemain 6",
  ]);
  const [selectedCharacter, setSelectedCharacter] =
    useState<CharacterId>("default");
  const [localCharacters, setLocalCharacters] = useState<CharacterId[]>([
    "default",
    "default",
    "default",
    "default",
    "default",
    "default",
  ]);

  const changeScreen = (next: "home" | "modes") => {
    setScreen(next);
    onClearError?.();
    onScreenChange?.(next);
  };

  useEffect(() => {
    onScreenChange?.(screen);
  }, [onScreenChange, screen]);

  // Sync invite link code (?room=ABCDE) even if prop arrives after mount
  useEffect(() => {
    const clean = initialRoomCode.trim().toUpperCase();
    if (clean.length === 5) {
      setScreen("modes");
      setMode("online");
      setOnlineTab("join");
      setJoinCode(clean);
      setOnlineError(null);
      onClearError?.();
    }
  }, [initialRoomCode, onClearError]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("gr_nickname");
      if (saved) setOnlineName(saved);
      const savedChar = window.localStorage.getItem("gr_character");
      if (savedChar) setSelectedCharacter(sanitizeCharacter(savedChar));
    } catch {
      // Ignore storage error
    }
  }, []);

  const persistCharacter = (ch: CharacterId) => {
    setSelectedCharacter(ch);
    try {
      window.localStorage.setItem("gr_character", ch);
    } catch {
      // Ignore storage error
    }
  };

  const persistName = (name: string) => {
    setOnlineName(name);
    try {
      window.localStorage.setItem("gr_nickname", name);
    } catch {
      // Ignore storage error
    }
  };

  useEffect(() => {
    if (authUser?.name && !onlineName.trim()) {
      setOnlineName(authUser.name.slice(0, 18));
    }
  }, [authUser, onlineName]);

  const fetchPublicRooms = useCallback(async (quiet = false) => {
    if (!quiet) setLoadingRooms(true);
    try {
      const res = await fetch("/api/rooms", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { rooms?: PublicRoomListing[] };
      setPublicRooms(data.rooms ?? []);
    } catch {
      // Silent retry
    } finally {
      if (!quiet) setLoadingRooms(false);
    }
  }, []);

  useEffect(() => {
    if (screen !== "modes" || mode !== "online" || onlineTab !== "join") return;
    void fetchPublicRooms(false);
    const id = window.setInterval(() => void fetchPublicRooms(true), 2500);
    return () => window.clearInterval(id);
  }, [fetchPublicRooms, mode, onlineTab, screen]);

  const handleJoinByCode = async (code: string) => {
    if (!authUser) {
      onOpenAuth?.("Masuk dulu untuk bergabung ke room Online.");
      return;
    }
    const nick = onlineName.trim() || authUser.name || "Pemain";
    setOnlineError(null);
    setOnlineBusy(true);
    sound.start();
    try {
      const err = await onJoinOnline({
        code: code.trim().toUpperCase(),
        playerName: nick,
        character: selectedCharacter,
      });
      if (err) setOnlineError(err);
    } finally {
      setOnlineBusy(false);
    }
  };

  const handlePrimaryAction = async () => {
    setOnlineError(null);
    sound.start();

    if (mode === "tutorial") {
      onStartTutorial();
      return;
    }

    if (mode === "dealer") {
      onStartDealer({
        maxHp: hp,
        difficulty: dealerLevel,
        character: selectedCharacter,
      });
      return;
    }

    if (mode === "teamers") {
      onStartTeamers({
        teamMaxHp: hp,
        difficulty: dealerLevel,
        playerCount: localCount,
        playerNames: localNames
          .slice(0, localCount)
          .map((n, i) => n.trim() || `Pemain ${i + 1}`),
        playerCharacters: Array<CharacterId>(localCount).fill("default"),
      });
      return;
    }

    if (mode === "local") {
      onStartLocal({
        maxHp: hp,
        playerCount: localCount,
        playerNames: localNames
          .slice(0, localCount)
          .map((n, i) => n.trim() || `Pemain ${i + 1}`),
        playerCharacters: localCharacters.slice(0, localCount),
      });
      return;
    }

    if (onlineTab === "join") {
      await handleJoinByCode(joinCode);
      return;
    }

    if (!authUser) {
      onOpenAuth?.("Masuk dulu untuk membuat room Multiplayer Online.");
      return;
    }

    setOnlineBusy(true);
    try {
      const err = await onCreateOnline({
        hostName: onlineName.trim() || "Host",
        maxPlayers: onlineMaxPlayers,
        maxHp: hp,
        isPublic,
        roomMode: onlineRoomMode,
        difficulty: dealerLevel,
        character: onlineRoomMode === "teamers" ? "default" : selectedCharacter,
      });
      if (err) setOnlineError(err);
    } finally {
      setOnlineBusy(false);
    }
  };

  if (screen === "home") {
    const activeChar = CHARACTER_DEFS[selectedCharacter];
    return (
      <div className="brass-card flex w-full max-w-2xl flex-col items-center rounded-3xl px-5 py-8 text-center sm:px-9 sm:py-10">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-400/50 bg-gradient-to-br from-amber-500/20 to-black/60 text-amber-300 shadow-[0_0_32px_rgba(212,162,76,0.22)]">
          <Crosshair className="h-8 w-8" />
        </div>

        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-emerald-500/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-emerald-200">
          <Swords className="h-3.5 w-3.5" />
          Online Non-NPC · Mode Latihan
        </div>

        <h2 className="mt-4 font-display text-4xl font-extrabold tracking-[0.12em] text-amber-100 sm:text-5xl">
          GUN
          <br />
          ROULETTE
        </h2>

        <p className="mt-3 max-w-sm text-sm leading-relaxed text-stone-400">
          Duel probabilitas real-time untuk{" "}
          <strong className="text-stone-200">2–6 pemain asli</strong>. Baru mulai?
          Klik <span className="text-amber-300">Tur Singkat</span> di pojok kanan
          atas atau coba <span className="text-emerald-300">Mode Latihan</span>.
        </p>

        <button
          type="button"
          data-sfx="custom"
          onClick={() => {
            sound.start();
            changeScreen("modes");
          }}
          className="mt-7 flex w-full max-w-xs items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 px-8 py-4 font-display text-base font-bold tracking-[0.16em] text-stone-950 shadow-[0_12px_32px_rgba(212,162,76,0.35)] transition hover:brightness-110 active:scale-[0.98]"
        >
          <Play className="h-5 w-5 fill-current" />
          PLAY A GAME
        </button>

        {/* Character selection right below PLAY A GAME */}
        <div className="mt-5 w-full rounded-2xl border border-stone-800/85 bg-black/35 p-3 text-left">
          <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-amber-300/85">
              Pilih Karakter
            </span>
            <span className="font-mono text-[10px] text-stone-400">
              {activeChar.name} · {activeChar.shortLabel}
            </span>
          </div>
          <CharacterPicker
            value={selectedCharacter}
            onChange={persistCharacter}
            compact
          />
          <p className="mt-2 px-0.5 text-[11px] leading-snug text-stone-400">
            {NON_DEFAULT_CHARACTERS_LOCKED
              ? "Karakter selain Default sedang dikunci sementara. " + activeChar.description
              : activeChar.description}
          </p>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            data-sfx="custom"
            onClick={() => {
              sound.start();
              onStartTutorial();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-800 bg-black/35 px-3.5 py-2 text-xs font-medium text-emerald-200 transition hover:border-emerald-400/50 hover:bg-emerald-500/10"
          >
            <GraduationCap className="h-4 w-4" />
            Mode Latihan
          </button>
          <button
            type="button"
            onClick={onOpenRules}
            className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium text-stone-400 transition hover:text-amber-200"
          >
            <HelpCircle className="h-4 w-4" />
            Aturan & 12 Alat
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="brass-card w-full max-w-2xl rounded-3xl p-6 sm:p-7">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            changeScreen("home");
            setOnlineError(null);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-stone-800 bg-black/35 px-3 py-1.5 text-xs font-medium text-stone-300 transition hover:border-amber-500/40 hover:text-amber-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Menu Utama
        </button>
        <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-amber-300/80">
          Mode Permainan
        </span>
      </div>

      {/* 5 Mode Cards */}
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5">
        <button
          type="button"
          onClick={() => {
            setMode("online");
            setOnlineError(null);
          }}
          className={`flex flex-col items-start gap-1.5 rounded-2xl border p-2.5 text-left transition ${
            mode === "online"
              ? "border-amber-400/80 bg-amber-500/12 text-amber-100 shadow-[0_0_24px_rgba(212,162,76,0.14)]"
              : "border-stone-800 bg-black/35 text-stone-300 hover:border-stone-600"
          }`}
        >
          <div className="flex w-full items-center justify-between">
            <Globe className="h-4 w-4 text-amber-300" />
            <span className="rounded bg-emerald-500/20 px-1 py-0.5 font-mono text-[8px] font-semibold text-emerald-200 uppercase">
              Utama
            </span>
          </div>
          <div>
            <div className="text-xs font-bold leading-tight">Online</div>
            <div className="text-[10px] text-stone-400">PvP & Teamers</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setMode("local");
            setOnlineError(null);
          }}
          className={`flex flex-col items-start gap-1.5 rounded-2xl border p-2.5 text-left transition ${
            mode === "local"
              ? "border-amber-400/80 bg-amber-500/12 text-amber-100 shadow-[0_0_24px_rgba(212,162,76,0.14)]"
              : "border-stone-800 bg-black/35 text-stone-300 hover:border-stone-600"
          }`}
        >
          <Users className="h-4 w-4 text-amber-300" />
          <div>
            <div className="text-xs font-bold leading-tight">Lokal</div>
            <div className="text-[10px] text-stone-400">2–6P Pass & Play</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setMode("teamers");
            setOnlineError(null);
          }}
          className={`flex flex-col items-start gap-1.5 rounded-2xl border p-2.5 text-left transition ${
            mode === "teamers"
              ? "border-amber-400/80 bg-amber-500/12 text-amber-100 shadow-[0_0_24px_rgba(212,162,76,0.14)]"
              : "border-stone-800 bg-black/35 text-stone-300 hover:border-stone-600"
          }`}
        >
          <div className="flex w-full items-center justify-between">
            <Swords className="h-4 w-4 text-amber-300" />
            <span className="rounded bg-fuchsia-500/20 px-1 py-0.5 font-mono text-[8px] font-semibold text-fuchsia-200 uppercase">
              Co-op
            </span>
          </div>
          <div>
            <div className="text-xs font-bold leading-tight">Teamers</div>
            <div className="text-[10px] text-stone-400">Lokal vs Dealer</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setMode("dealer");
            setOnlineError(null);
          }}
          className={`flex flex-col items-start gap-1.5 rounded-2xl border p-2.5 text-left transition ${
            mode === "dealer"
              ? "border-amber-400/80 bg-amber-500/12 text-amber-100 shadow-[0_0_24px_rgba(212,162,76,0.14)]"
              : "border-stone-800 bg-black/35 text-stone-300 hover:border-stone-600"
          }`}
        >
          <div className="flex w-full items-center justify-between">
            <Bot className="h-4 w-4 text-amber-300" />
            <span className="rounded bg-sky-500/20 px-1 py-0.5 font-mono text-[8px] font-semibold text-sky-200 uppercase">
              Solo
            </span>
          </div>
          <div>
            <div className="text-xs font-bold leading-tight">Vs Dealer</div>
            <div className="text-[10px] text-stone-400">Latihan solo</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setMode("tutorial");
            setOnlineError(null);
          }}
          className={`flex flex-col items-start gap-1.5 rounded-2xl border p-2.5 text-left transition ${
            mode === "tutorial"
              ? "border-emerald-400/80 bg-emerald-500/12 text-emerald-100 shadow-[0_0_24px_rgba(52,211,153,0.14)]"
              : "border-stone-800 bg-black/35 text-stone-300 hover:border-stone-600"
          }`}
        >
          <GraduationCap className="h-4 w-4 text-emerald-300" />
          <div>
            <div className="text-xs font-bold leading-tight">Latihan</div>
            <div className="text-[10px] text-stone-400">Panduan 5 step</div>
          </div>
        </button>
      </div>

      {/* Mode config */}
      <div className="mt-5 space-y-4">
        {mode === "tutorial" && (
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/25 p-4 text-sm text-stone-200">
            <div className="flex items-center gap-2 font-semibold text-emerald-200">
              <GraduationCap className="h-4 w-4" />
              Panduan Cara Bermain (5 Langkah)
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-stone-300">
              Kamu akan dipandu langsung di meja latihan melawan{" "}
              <strong>Target Latihan</strong> (tidak membalas tembakan) untuk mencoba:
            </p>
            <ol className="mt-2.5 grid grid-cols-1 gap-1.5 font-mono text-[11px] text-stone-300 sm:grid-cols-2">
              <li>1. Melihat peluru dengan Kaca Pembesar</li>
              <li>2. Uji Diri saat BLANK (+1 giliran)</li>
              <li>3. Mengaktifkan Pisau (2× DMG)</li>
              <li>4. Tembak Lawan saat LIVE (2 DMG)</li>
              <li>5. Memulihkan HP dengan Obat</li>
            </ol>
          </div>
        )}

        {(mode === "dealer" || mode === "teamers") && (
          <div>
            <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.18em] text-stone-400">
              {mode === "teamers" ? "Level Dealer (Lawan Tim)" : "Level Dealer (Latihan Solo)"}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(["rookie", "sharp", "high_roller"] as Difficulty[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setDealerLevel(lvl)}
                  className={`rounded-xl border px-3 py-2.5 text-center transition ${
                    dealerLevel === lvl
                      ? "border-amber-400/75 bg-amber-500/12 text-amber-100"
                      : "border-stone-800 bg-black/35 text-stone-400 hover:border-stone-600 hover:text-stone-200"
                  }`}
                >
                  <div className="text-xs font-semibold">
                    {DEALER_LEVELS[lvl].label}
                  </div>
                  <div className="mt-0.5 text-[10px] opacity-75">
                    {DEALER_LEVELS[lvl].desc}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {mode === "online" && (
          <>
            {!authLoading && !authUser && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/45 bg-amber-500/10 px-3.5 py-2.5 text-left">
                <div className="flex items-center gap-2 text-xs text-amber-100">
                  <Lock className="h-4 w-4 shrink-0 text-amber-300" />
                  <span>
                    Masuk dulu untuk membuat atau bergabung ke room{" "}
                    <strong>Multiplayer Online</strong>.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onOpenAuth?.("Masuk atau daftar untuk bermain Multiplayer Online.")
                  }
                  className="shrink-0 rounded-lg bg-amber-400 px-3 py-1.5 text-[11px] font-bold text-stone-950 transition hover:bg-amber-300"
                >
                  Masuk / Daftar
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 rounded-xl bg-black/40 p-1">
              <button
                type="button"
                onClick={() => {
                  setOnlineTab("join");
                  setOnlineError(null);
                }}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  onlineTab === "join"
                    ? "bg-amber-500/20 text-amber-200"
                    : "text-stone-400 hover:text-stone-200"
                }`}
              >
                Lobi & Gabung Room
              </button>
              <button
                type="button"
                onClick={() => {
                  setOnlineTab("create");
                  setOnlineError(null);
                }}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  onlineTab === "create"
                    ? "bg-amber-500/20 text-amber-200"
                    : "text-stone-400 hover:text-stone-200"
                }`}
              >
                Buat Room Baru
              </button>
            </div>

            <div>
              <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.18em] text-stone-400">
                Nickname Kamu
              </label>
              <input
                type="text"
                maxLength={18}
                value={onlineName}
                onChange={(e) => persistName(e.target.value)}
                placeholder="Masukkan namamu (mis. Taufik)"
                className="w-full rounded-xl border border-stone-800 bg-black/50 px-3 py-2.5 text-sm text-stone-100 outline-none transition focus:border-amber-400/60"
              />
            </div>

            {onlineTab === "create" && onlineRoomMode === "teamers" ? (
              <div className="rounded-xl border border-stone-800/80 bg-black/35 px-3 py-2 font-mono text-[10.5px] text-stone-400">
                Mode <strong className="text-fuchsia-200">Teamers</strong> hanya menggunakan karakter <strong className="text-stone-200">Default</strong> (tanpa pasif khusus).
              </div>
            ) : (
              <div>
                <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.18em] text-stone-400">
                  Karakter (Bisa Diganti di Lobi PvP)
                </label>
                <CharacterPicker
                  value={selectedCharacter}
                  onChange={persistCharacter}
                  compact
                />
              </div>
            )}

            {onlineTab === "join" ? (
              <div className="space-y-3">
                <div>
                  <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.18em] text-stone-400">
                    Kode Room (5 Karakter)
                  </label>
                  <input
                    type="text"
                    maxLength={5}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="ABCDE"
                    className="w-full rounded-xl border border-stone-800 bg-black/50 px-3 py-2.5 text-center font-mono text-lg font-bold tracking-[0.35em] text-amber-200 uppercase outline-none transition focus:border-amber-400/60"
                  />
                </div>

                <div className="rounded-2xl border border-stone-800/90 bg-black/35 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-stone-400">
                      Room Terbuka ({publicRooms.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => void fetchPublicRooms(false)}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-mono text-[10px] text-stone-400 transition hover:bg-stone-800 hover:text-amber-200"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${loadingRooms ? "animate-spin" : ""}`}
                      />
                      Refresh
                    </button>
                  </div>

                  {publicRooms.length === 0 ? (
                    <p className="py-4 text-center text-xs text-stone-500">
                      Belum ada room publik yang menunggu. Klik{" "}
                      <button
                        type="button"
                        onClick={() => setOnlineTab("create")}
                        className="font-semibold text-amber-300 underline-offset-2 hover:underline"
                      >
                        Buat Room Baru
                      </button>{" "}
                      untuk mengajak teman.
                    </p>
                  ) : (
                    <div className="max-h-40 space-y-1.5 overflow-y-auto pr-0.5">
                      {publicRooms.map((r) => (
                        <div
                          key={r.code}
                          className="flex items-center justify-between gap-2 rounded-xl border border-stone-800 bg-stone-950/70 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-xs font-bold tracking-wider text-amber-200">
                                {r.code}
                              </span>
                              <span
                                className={`rounded px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase ${
                                  r.roomMode === "teamers"
                                    ? "bg-fuchsia-500/20 text-fuchsia-200"
                                    : "bg-emerald-500/15 text-emerald-200"
                                }`}
                              >
                                {r.roomMode === "teamers"
                                  ? `Teamers · ${DEALER_LEVELS[r.difficulty ?? "sharp"].label}`
                                  : "PvP"}
                              </span>
                              <span className="truncate text-xs text-stone-200">
                                {r.hostName}
                              </span>
                            </div>
                            <div className="font-mono text-[10px] text-stone-400">
                              {r.playerCount}/{r.maxPlayers} Pemain ·{" "}
                              {r.roomMode === "teamers"
                                ? `${r.maxHp} HP Team · Dealer +${r.maxPlayers} HP`
                                : `${r.maxHp} HP`}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={onlineBusy}
                            onClick={() => void handleJoinByCode(r.code)}
                            className="shrink-0 rounded-lg bg-amber-400/90 px-3 py-1.5 text-[11px] font-bold text-stone-950 transition hover:bg-amber-300 disabled:opacity-50"
                          >
                            Gabung
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3.5">
                <div>
                  <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.18em] text-stone-400">
                    Format Room Online (Non-NPC Tim)
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setOnlineRoomMode("pvp")}
                      className={`flex flex-col items-start gap-0.5 rounded-xl border px-3 py-2 text-left transition ${
                        onlineRoomMode === "pvp"
                          ? "border-amber-400/75 bg-amber-500/12 text-amber-100"
                          : "border-stone-800 bg-black/35 text-stone-400 hover:border-stone-600"
                      }`}
                    >
                      <span className="flex items-center gap-1.5 text-xs font-bold">
                        <Globe className="h-3.5 w-3.5 text-amber-300" />
                        PvP Duel
                      </span>
                      <span className="text-[10px] opacity-80">
                        2–6P saling berduel
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setOnlineRoomMode("teamers")}
                      className={`flex flex-col items-start gap-0.5 rounded-xl border px-3 py-2 text-left transition ${
                        onlineRoomMode === "teamers"
                          ? "border-fuchsia-400/75 bg-fuchsia-500/12 text-fuchsia-100"
                          : "border-stone-800 bg-black/35 text-stone-400 hover:border-stone-600"
                      }`}
                    >
                      <span className="flex items-center gap-1.5 text-xs font-bold">
                        <Swords className="h-3.5 w-3.5 text-fuchsia-300" />
                        Teamers Co-op
                      </span>
                      <span className="text-[10px] opacity-80">
                        2–6P asli vs Dealer
                      </span>
                    </button>
                  </div>
                </div>

                {onlineRoomMode === "teamers" && (
                  <div>
                    <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.18em] text-stone-400">
                      Level Dealer (Lawan Tim)
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(["rookie", "sharp", "high_roller"] as Difficulty[]).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setDealerLevel(lvl)}
                          className={`rounded-xl border px-3 py-2 text-center transition ${
                            dealerLevel === lvl
                              ? "border-fuchsia-400/75 bg-fuchsia-500/12 text-fuchsia-100"
                              : "border-stone-800 bg-black/35 text-stone-400 hover:border-stone-600 hover:text-stone-200"
                          }`}
                        >
                          <div className="text-xs font-semibold">
                            {DEALER_LEVELS[lvl].label}
                          </div>
                          <div className="mt-0.5 text-[10px] opacity-75">
                            {DEALER_LEVELS[lvl].desc}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.18em] text-stone-400">
                    {onlineRoomMode === "teamers"
                      ? "Maksimal Pemain Tim (2–6)"
                      : "Maksimal Pemain (2–6)"}
                  </label>
                  <div className="grid grid-cols-5 gap-1.5">
                    {PLAYER_COUNTS.map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setOnlineMaxPlayers(cnt)}
                        className={`rounded-xl border px-2 py-2 font-mono text-xs font-semibold transition ${
                          onlineMaxPlayers === cnt
                            ? "border-amber-400/75 bg-amber-500/12 text-amber-100"
                            : "border-stone-800 bg-black/35 text-stone-400 hover:border-stone-600"
                        }`}
                      >
                        {cnt}P
                      </button>
                    ))}
                  </div>
                  <p className="mt-1 font-mono text-[10px] text-stone-500">
                    {onlineRoomMode === "teamers"
                      ? `Dealer: ${hp} + ${onlineMaxPlayers} = ${hp + onlineMaxPlayers} HP (+1 alat acak/ronde) · Tanpa NPC di tim.`
                      : "Semua 12 alat siap dipakai (Kompas aktif 3–6P, Borgol 10%)."}
                  </p>
                </div>

                <div>
                  <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.18em] text-stone-400">
                    Visibilitas Room
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setIsPublic(true)}
                      className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        isPublic
                          ? "border-emerald-400/65 bg-emerald-500/12 text-emerald-100"
                          : "border-stone-800 bg-black/35 text-stone-400 hover:border-stone-600"
                      }`}
                    >
                      <Unlock className="h-3.5 w-3.5" />
                      Publik (Di Lobi)
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsPublic(false)}
                      className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        !isPublic
                          ? "border-amber-400/65 bg-amber-500/12 text-amber-100"
                          : "border-stone-800 bg-black/35 text-stone-400 hover:border-stone-600"
                      }`}
                    >
                      <Lock className="h-3.5 w-3.5" />
                      Privat (Kode/Link)
                    </button>
                  </div>
                </div>
              </div>
            )}

            {onlineError && (
              <div className="rounded-xl border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
                {onlineError}
              </div>
            )}
          </>
        )}

        {(mode === "local" || mode === "teamers") && (
          <>
            <div>
              <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.18em] text-stone-400">
                {mode === "teamers" ? "Jumlah Pemain Tim (2–6)" : "Jumlah Pemain (2–6)"}
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                {PLAYER_COUNTS.map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setLocalCount(cnt)}
                    className={`rounded-xl border px-2 py-2 font-mono text-xs font-semibold transition ${
                      localCount === cnt
                        ? "border-amber-400/75 bg-amber-500/12 text-amber-100"
                        : "border-stone-800 bg-black/35 text-stone-400 hover:border-stone-600"
                    }`}
                  >
                    {cnt}P
                  </button>
                ))}
              </div>
              <p className="mt-1 font-mono text-[10px] text-stone-400">
                {mode === "teamers"
                  ? `Dealer: ${hp} + ${localCount} = ${hp + localCount} HP (+1 alat acak/ronde) · Giliran bergantian tiap pemain ↔ Dealer`
                  : "Semua 12 alat siap dipakai (Kompas aktif 3–6P, Borgol 10%)."}
              </p>
            </div>

            <div>
              <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.18em] text-stone-400">
                {mode === "teamers" ? "Nama Anggota Tim (Karakter Default)" : "Nama & Karakter Pemain"}
              </label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {Array.from({ length: localCount }, (_, i) => (
                  <div
                    key={i}
                    className="flex flex-col gap-1 rounded-xl border border-stone-800/80 bg-black/35 p-2"
                  >
                    <input
                      type="text"
                      maxLength={18}
                      value={localNames[i]}
                      onChange={(e) => {
                        const next = [...localNames];
                        next[i] = e.target.value;
                        setLocalNames(next);
                      }}
                      placeholder={`Pemain ${i + 1}`}
                      className="rounded-lg border border-stone-800 bg-black/50 px-2.5 py-1.5 text-xs text-stone-100 outline-none transition focus:border-amber-400/60"
                    />
                    {mode !== "teamers" && (
                      <select
                        aria-label={`Karakter Pemain ${i + 1}`}
                        value={localCharacters[i]}
                        onChange={(e) => {
                          const next = [...localCharacters];
                          next[i] = sanitizeCharacter(e.target.value);
                          setLocalCharacters(next);
                        }}
                        className="rounded-lg border border-stone-800 bg-stone-950 px-2 py-1 font-mono text-[10.5px] text-amber-200 outline-none focus:border-amber-400/60"
                      >
                        {ALL_CHARACTER_IDS.map((cid) => {
                          const locked = isCharacterLocked(cid);
                          return (
                            <option key={cid} value={cid} disabled={locked}>
                              {CHARACTER_DEFS[cid].name} ·{" "}
                              {locked ? "Terkunci" : CHARACTER_DEFS[cid].shortLabel}
                            </option>
                          );
                        })}
                      </select>
                    )}
                  </div>
                ))}
              </div>
              {mode === "teamers" && (
                <p className="mt-1.5 font-mono text-[10px] text-stone-400">
                  Mode Teamers hanya menggunakan karakter Default (tanpa pasif khusus).
                </p>
              )}
            </div>
          </>
        )}

        {/* Solo Practice character selector */}
        {mode === "dealer" && (
          <div>
            <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.18em] text-stone-400">
              Karakter Kamu
            </label>
            <CharacterPicker
              value={selectedCharacter}
              onChange={persistCharacter}
              compact
            />
          </div>
        )}

        {/* Shared HP selector (3-6 HP) for Dealer, Teamers, Local, and Online Create */}
        {mode !== "tutorial" && (mode !== "online" || onlineTab === "create") && (
          <div>
            <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.18em] text-stone-400">
              {mode === "teamers" || (mode === "online" && onlineTab === "create" && onlineRoomMode === "teamers")
                ? "HP Team (3–6 HP Bersama)"
                : "HP Awal (3–6 HP)"}
            </label>
            <div className="grid grid-cols-4 gap-2">
              {HP_LIST.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setHp(val)}
                  className={`rounded-xl border px-3 py-2 font-mono text-xs font-semibold transition ${
                    hp === val
                      ? "border-amber-400/75 bg-amber-500/12 text-amber-100"
                      : "border-stone-800 bg-black/35 text-stone-400 hover:border-stone-600 hover:text-stone-200"
                  }`}
                >
                  {val} HP
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <button
        type="button"
        data-sfx="custom"
        disabled={
          onlineBusy ||
          (mode === "online" &&
            onlineTab === "join" &&
            joinCode.trim().length < 5)
        }
        onClick={() => void handlePrimaryAction()}
        className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 px-6 py-3.5 font-display text-sm font-bold tracking-[0.18em] text-stone-950 shadow-[0_10px_30px_rgba(212,162,76,0.32)] transition hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {onlineBusy ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : mode === "tutorial" ? (
          <GraduationCap className="h-4 w-4" />
        ) : (
          <Crosshair className="h-4 w-4" />
        )}
        {mode === "online"
          ? onlineTab === "create"
            ? onlineRoomMode === "teamers"
              ? "BUAT ROOM TEAMERS"
              : "BUAT ROOM"
            : "GABUNG ROOM"
          : mode === "tutorial"
            ? "MULAI MODE LATIHAN"
            : mode === "teamers"
              ? "MULAI MODE TEAMERS"
              : mode === "dealer"
                ? "LATIHAN VS DEALER"
                : "MULAI DUEL"}
      </button>
    </div>
  );
}
