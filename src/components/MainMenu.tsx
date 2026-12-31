"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  Crosshair,
  Globe,
  HelpCircle,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  Swords,
  Unlock,
  Users,
} from "lucide-react";
import { sound } from "@/lib/sound";
import type { GameMode, PublicRoomListing } from "@/lib/types";

interface MainMenuProps {
  initialRoomCode?: string;
  onStartLocal: (config: {
    maxHp: number;
    playerCount: number;
    playerNames: string[];
  }) => void;
  onCreateOnline: (config: {
    hostName: string;
    maxPlayers: number;
    maxHp: number;
    isPublic: boolean;
  }) => Promise<string | null>;
  onJoinOnline: (config: {
    code: string;
    playerName: string;
  }) => Promise<string | null>;
  onOpenRules: () => void;
}

const HP_LIST = [3, 4, 5, 6] as const;
const PLAYER_COUNTS = [2, 3, 4, 5, 6] as const;

export function MainMenu({
  initialRoomCode = "",
  onStartLocal,
  onCreateOnline,
  onJoinOnline,
  onOpenRules,
}: MainMenuProps) {
  const [screen, setScreen] = useState<"home" | "modes">(
    initialRoomCode ? "modes" : "home"
  );
  const [mode, setMode] = useState<GameMode>("online");
  const [hp, setHp] = useState<number>(4);

  // Online options
  const [onlineTab, setOnlineTab] = useState<"create" | "join">(
    initialRoomCode ? "join" : "join"
  );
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

  // Restore saved nickname smoothly
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("gr_nickname");
      if (saved) setOnlineName(saved);
    } catch {
      // Ignore storage error
    }
  }, []);

  const persistName = (name: string) => {
    setOnlineName(name);
    try {
      window.localStorage.setItem("gr_nickname", name);
    } catch {
      // Ignore storage error
    }
  };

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
    const nick = onlineName.trim() || "Pemain";
    setOnlineError(null);
    setOnlineBusy(true);
    sound.start();
    try {
      const err = await onJoinOnline({
        code: code.trim().toUpperCase(),
        playerName: nick,
      });
      if (err) setOnlineError(err);
    } finally {
      setOnlineBusy(false);
    }
  };

  const handlePrimaryAction = async () => {
    setOnlineError(null);
    sound.start();

    if (mode === "local") {
      onStartLocal({
        maxHp: hp,
        playerCount: localCount,
        playerNames: localNames
          .slice(0, localCount)
          .map((n, i) => n.trim() || `Pemain ${i + 1}`),
      });
      return;
    }

    if (onlineTab === "join") {
      await handleJoinByCode(joinCode);
      return;
    }

    setOnlineBusy(true);
    try {
      const err = await onCreateOnline({
        hostName: onlineName.trim() || "Host",
        maxPlayers: onlineMaxPlayers,
        maxHp: hp,
        isPublic,
      });
      if (err) setOnlineError(err);
    } finally {
      setOnlineBusy(false);
    }
  };

  if (screen === "home") {
    return (
      <div className="brass-card flex w-full max-w-lg flex-col items-center rounded-3xl px-6 py-10 text-center sm:px-10 sm:py-12">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-400/50 bg-gradient-to-br from-amber-500/20 to-black/60 text-amber-300 shadow-[0_0_32px_rgba(212,162,76,0.22)]">
          <Crosshair className="h-8 w-8" />
        </div>

        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-emerald-500/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-emerald-200">
          <Swords className="h-3.5 w-3.5" />
          100% Pemain Asli · Tanpa NPC
        </div>

        <h2 className="mt-4 font-display text-4xl font-extrabold tracking-[0.12em] text-amber-100 sm:text-5xl">
          GUN
          <br />
          ROULETTE
        </h2>

        <p className="mt-3 max-w-sm text-sm leading-relaxed text-stone-400">
          Duel probabilitas real-time untuk <strong className="text-stone-200">2–6 pemain</strong>.
          Hitung peluru <span className="text-red-300">LIVE</span> &{" "}
          <span className="text-sky-300">BLANK</span>, pakai 8 alat taktis, dan
          adu nyali dengan teman tanpa bot.
        </p>

        <button
          type="button"
          data-sfx="custom"
          onClick={() => {
            sound.start();
            setScreen("modes");
          }}
          className="mt-8 flex w-full max-w-xs items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 px-8 py-4 font-display text-base font-bold tracking-[0.16em] text-stone-950 shadow-[0_12px_32px_rgba(212,162,76,0.35)] transition hover:brightness-110 active:scale-[0.98]"
        >
          <Play className="h-5 w-5 fill-current" />
          PLAY A GAME
        </button>

        <button
          type="button"
          onClick={onOpenRules}
          className="mt-3 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium text-stone-400 transition hover:text-amber-200"
        >
          <HelpCircle className="h-4 w-4" />
          Aturan & Daftar 8 Alat
        </button>
      </div>
    );
  }

  return (
    <div className="brass-card w-full max-w-xl rounded-3xl p-6 sm:p-7">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            setScreen("home");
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

      {/* Mode selector (Online-first, zero NPC) */}
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => {
            setMode("online");
            setOnlineError(null);
          }}
          className={`flex flex-col items-start gap-1.5 rounded-2xl border p-3.5 text-left transition ${
            mode === "online"
              ? "border-amber-400/80 bg-amber-500/12 text-amber-100 shadow-[0_0_24px_rgba(212,162,76,0.14)]"
              : "border-stone-800 bg-black/35 text-stone-300 hover:border-stone-600"
          }`}
        >
          <div className="flex w-full items-center justify-between">
            <Globe className="h-5 w-5 text-amber-300" />
            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-emerald-200 uppercase">
              Utama
            </span>
          </div>
          <div>
            <div className="text-sm font-bold">Multiplayer Online</div>
            <div className="text-[11px] text-stone-400">
              2–6 pemain real-time · Non-NPC
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setMode("local");
            setOnlineError(null);
          }}
          className={`flex flex-col items-start gap-1.5 rounded-2xl border p-3.5 text-left transition ${
            mode === "local"
              ? "border-amber-400/80 bg-amber-500/12 text-amber-100 shadow-[0_0_24px_rgba(212,162,76,0.14)]"
              : "border-stone-800 bg-black/35 text-stone-300 hover:border-stone-600"
          }`}
        >
          <Users className="h-5 w-5 text-amber-300" />
          <div>
            <div className="text-sm font-bold">2–6 Player Lokal</div>
            <div className="text-[11px] text-stone-400">
              Pass & play 1 layar · Non-NPC
            </div>
          </div>
        </button>
      </div>

      {/* Mode config */}
      <div className="mt-5 space-y-4">
        {mode === "online" ? (
          <>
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

            {onlineTab === "join" ? (
              <div className="space-y-3">
                {/* Manual room code */}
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

                {/* Live Public Rooms Browser */}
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
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-bold tracking-wider text-amber-200">
                                {r.code}
                              </span>
                              <span className="truncate text-xs text-stone-200">
                                {r.hostName}
                              </span>
                            </div>
                            <div className="font-mono text-[10px] text-stone-400">
                              {r.playerCount}/{r.maxPlayers} Pemain · {r.maxHp} HP
                              {r.maxPlayers >= 3 ? " · +Tuas" : ""}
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
                    Maksimal Pemain (2–6)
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
                    {onlineMaxPlayers >= 3
                      ? "✓ Alat Tuas (skip giliran) aktif untuk 3–6 pemain."
                      : "Pilih 3–6 pemain untuk mengaktifkan alat Tuas."}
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
        ) : (
          <>
            <div>
              <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.18em] text-stone-400">
                Jumlah Pemain (2–6)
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
              <p className="mt-1 font-mono text-[10px] text-stone-500">
                {localCount >= 3
                  ? "✓ Alat Tuas (skip giliran) aktif untuk 3–6 pemain."
                  : "Pilih 3–6 pemain untuk mengaktifkan alat Tuas."}
              </p>
            </div>

            <div>
              <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.18em] text-stone-400">
                Nama Pemain (Opsional)
              </label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {Array.from({ length: localCount }, (_, i) => (
                  <input
                    key={i}
                    type="text"
                    maxLength={18}
                    value={localNames[i]}
                    onChange={(e) => {
                      const next = [...localNames];
                      next[i] = e.target.value;
                      setLocalNames(next);
                    }}
                    placeholder={`Pemain ${i + 1}`}
                    className="rounded-xl border border-stone-800 bg-black/50 px-3 py-2 text-xs text-stone-100 outline-none transition focus:border-amber-400/60"
                  />
                ))}
              </div>
            </div>
          </>
        )}

        {/* Shared HP selector (3-6 HP) */}
        {(mode !== "online" || onlineTab === "create") && (
          <div>
            <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.18em] text-stone-400">
              HP Awal (3–6 HP)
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
        ) : (
          <Crosshair className="h-4 w-4" />
        )}
        {mode === "online"
          ? onlineTab === "create"
            ? "BUAT ROOM"
            : "GABUNG ROOM"
          : "MULAI DUEL"}
      </button>
    </div>
  );
}
