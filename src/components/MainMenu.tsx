"use client";

import { useState } from "react";
import {
  ArrowLeft,
  Bot,
  Crosshair,
  Globe,
  HelpCircle,
  Loader2,
  Play,
  Swords,
  Users,
} from "lucide-react";
import { sound } from "@/lib/sound";
import type { Difficulty, GameMode } from "@/lib/types";

interface MainMenuProps {
  onStartOffline: (config: {
    mode: "bot" | "pvp";
    difficulty: Difficulty;
    maxHp: number;
    playerCount: number;
    playerNames: string[];
  }) => void;
  onCreateOnline: (config: {
    hostName: string;
    maxPlayers: number;
    maxHp: number;
  }) => Promise<string | null>;
  onJoinOnline: (config: {
    code: string;
    playerName: string;
  }) => Promise<string | null>;
  onOpenRules: () => void;
}

const HP_LIST = [3, 4, 5, 6] as const;

const DIFFICULTY_META: Record<Difficulty, { label: string; desc: string }> = {
  rookie: { label: "Rookie", desc: "Santai & acak" },
  sharp: { label: "Sharp", desc: "Hitung peluang" },
  high_roller: { label: "High Roller", desc: "Agresif & taktis" },
};

export function MainMenu({
  onStartOffline,
  onCreateOnline,
  onJoinOnline,
  onOpenRules,
}: MainMenuProps) {
  const [screen, setScreen] = useState<"home" | "modes">("home");
  const [mode, setMode] = useState<GameMode>("bot");

  // Vs Dealer options
  const [difficulty, setDifficulty] = useState<Difficulty>("sharp");
  const [hp, setHp] = useState<number>(4);

  // 2-4 Player Lokal options
  const [localCount, setLocalCount] = useState<number>(2);
  const [localNames, setLocalNames] = useState<string[]>([
    "Pemain 1",
    "Pemain 2",
    "Pemain 3",
    "Pemain 4",
  ]);

  // Multiplayer Online options
  const [onlineTab, setOnlineTab] = useState<"create" | "join">("create");
  const [onlineName, setOnlineName] = useState<string>("Pemain");
  const [onlineMaxPlayers, setOnlineMaxPlayers] = useState<number>(2);
  const [joinCode, setJoinCode] = useState<string>("");
  const [onlineBusy, setOnlineBusy] = useState<boolean>(false);
  const [onlineError, setOnlineError] = useState<string | null>(null);

  const handleStart = async () => {
    setOnlineError(null);
    sound.start();
    if (mode === "bot") {
      onStartOffline({
        mode: "bot",
        difficulty,
        maxHp: hp,
        playerCount: 2,
        playerNames: ["Kamu", `Dealer (${DIFFICULTY_META[difficulty].label})`],
      });
      return;
    }

    if (mode === "pvp") {
      onStartOffline({
        mode: "pvp",
        difficulty,
        maxHp: hp,
        playerCount: localCount,
        playerNames: localNames
          .slice(0, localCount)
          .map((n, i) => n.trim() || `Pemain ${i + 1}`),
      });
      return;
    }

    setOnlineBusy(true);
    try {
      const err =
        onlineTab === "create"
          ? await onCreateOnline({
              hostName: onlineName.trim() || "Host",
              maxPlayers: onlineMaxPlayers,
              maxHp: hp,
            })
          : await onJoinOnline({
              code: joinCode.trim().toUpperCase(),
              playerName: onlineName.trim() || "Pemain",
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

        <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.22em] text-amber-200">
          <Swords className="h-3.5 w-3.5" />
          Tabletop Chamber Duel
        </div>

        <h2 className="mt-4 font-display text-4xl font-extrabold tracking-[0.12em] text-amber-100 sm:text-5xl">
          GUN
          <br />
          ROULETTE
        </h2>

        <p className="mt-3 max-w-sm text-sm leading-relaxed text-stone-400">
          Hitung peluang peluru <span className="text-red-300">LIVE</span> &{" "}
          <span className="text-sky-300">BLANK</span>, pakai 8 alat taktis, dan
          bertahan hingga pemain terakhir.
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
    <div className="brass-card w-full max-w-xl rounded-3xl p-6 sm:p-8">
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

      {/* Mode cards */}
      <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => {
            setMode("bot");
            setOnlineError(null);
          }}
          className={`flex flex-col items-start gap-2 rounded-2xl border p-3.5 text-left transition ${
            mode === "bot"
              ? "border-amber-400/80 bg-amber-500/12 text-amber-100 shadow-[0_0_24px_rgba(212,162,76,0.14)]"
              : "border-stone-800 bg-black/35 text-stone-300 hover:border-stone-600"
          }`}
        >
          <Bot className="h-5 w-5 text-amber-300" />
          <div>
            <div className="text-sm font-bold">Vs Dealer</div>
            <div className="text-[11px] text-stone-400">Solo lawan AI (3–6 HP)</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setMode("pvp");
            setOnlineError(null);
          }}
          className={`flex flex-col items-start gap-2 rounded-2xl border p-3.5 text-left transition ${
            mode === "pvp"
              ? "border-amber-400/80 bg-amber-500/12 text-amber-100 shadow-[0_0_24px_rgba(212,162,76,0.14)]"
              : "border-stone-800 bg-black/35 text-stone-300 hover:border-stone-600"
          }`}
        >
          <Users className="h-5 w-5 text-amber-300" />
          <div>
            <div className="text-sm font-bold">2–4 Player Lokal</div>
            <div className="text-[11px] text-stone-400">Pass & play 1 layar</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setMode("online");
            setOnlineError(null);
          }}
          className={`flex flex-col items-start gap-2 rounded-2xl border p-3.5 text-left transition ${
            mode === "online"
              ? "border-amber-400/80 bg-amber-500/12 text-amber-100 shadow-[0_0_24px_rgba(212,162,76,0.14)]"
              : "border-stone-800 bg-black/35 text-stone-300 hover:border-stone-600"
          }`}
        >
          <Globe className="h-5 w-5 text-amber-300" />
          <div>
            <div className="text-sm font-bold">Multiplayer Online</div>
            <div className="text-[11px] text-stone-400">Room kode 2–4 pemain</div>
          </div>
        </button>
      </div>

      {/* Mode-specific configuration */}
      <div className="mt-5 space-y-4">
        {mode === "bot" && (
          <div>
            <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.18em] text-stone-400">
              Level AI Dealer
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(["rookie", "sharp", "high_roller"] as Difficulty[]).map((lvl) => (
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
              ))}
            </div>
          </div>
        )}

        {mode === "pvp" && (
          <>
            <div>
              <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.18em] text-stone-400">
                Jumlah Pemain
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[2, 3, 4].map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setLocalCount(cnt)}
                    className={`rounded-xl border px-3 py-2 font-mono text-xs font-semibold transition ${
                      localCount === cnt
                        ? "border-amber-400/75 bg-amber-500/12 text-amber-100"
                        : "border-stone-800 bg-black/35 text-stone-400 hover:border-stone-600 hover:text-stone-200"
                    }`}
                  >
                    {cnt} Pemain {cnt >= 3 ? "· +Tuas" : ""}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.18em] text-stone-400">
                Nama Pemain (Opsional)
              </label>
              <div className="grid grid-cols-2 gap-2">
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

        {mode === "online" && (
          <div className="space-y-3.5">
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-black/40 p-1">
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
                Buat Room
              </button>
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
                Gabung Room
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
                onChange={(e) => setOnlineName(e.target.value)}
                placeholder="Contoh: Taufik"
                className="w-full rounded-xl border border-stone-800 bg-black/50 px-3 py-2.5 text-sm text-stone-100 outline-none transition focus:border-amber-400/60"
              />
            </div>

            {onlineTab === "create" ? (
              <div>
                <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.18em] text-stone-400">
                  Slot Maksimal Pemain
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[2, 3, 4].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setOnlineMaxPlayers(cnt)}
                      className={`rounded-xl border px-3 py-2 font-mono text-xs font-semibold transition ${
                        onlineMaxPlayers === cnt
                          ? "border-amber-400/75 bg-amber-500/12 text-amber-100"
                          : "border-stone-800 bg-black/35 text-stone-400 hover:border-stone-600"
                      }`}
                    >
                      {cnt} Pemain {cnt >= 3 ? "· +Tuas" : ""}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div>
                <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.18em] text-stone-400">
                  Kode Room (5 Karakter)
                </label>
                <input
                  type="text"
                  maxLength={5}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="A7K2M"
                  className="w-full rounded-xl border border-stone-800 bg-black/50 px-3 py-2.5 text-center font-mono text-lg font-bold tracking-[0.35em] text-amber-200 uppercase outline-none transition focus:border-amber-400/60"
                />
              </div>
            )}

            <p className="rounded-xl border border-stone-800/80 bg-black/30 px-3 py-2 text-[11px] leading-snug text-stone-400">
              Mode online berjalan via server room Next.js (`/api/rooms`) — langsung bisa dipakai lintas tab/browser di server yang sama. Untuk hosting multi-instance serverless, sambungkan store Redis/database.
            </p>

            {onlineError && (
              <div className="rounded-xl border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
                {onlineError}
              </div>
            )}
          </div>
        )}

        {/* Shared HP selector (3-6 HP) for Bot, PvP, and Online Create */}
        {(mode !== "online" || onlineTab === "create") && (
          <div>
            <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.18em] text-stone-400">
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
          (mode === "online" && onlineTab === "join" && joinCode.trim().length < 5)
        }
        onClick={() => void handleStart()}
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
