"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Coins,
  Flame,
  History,
  Loader2,
  LogOut,
  Pencil,
  ShieldCheck,
  Sparkles,
  Trophy,
  X,
} from "lucide-react";
import type { MatchHistoryEntry, PlayerAccount } from "@/lib/types";
import type { ClientAuthUser } from "./AuthModal";

interface AccountModalProps {
  open: boolean;
  onClose: () => void;
  user: ClientAuthUser | null;
  account: PlayerAccount | null;
  history: MatchHistoryEntry[];
  loading?: boolean;
  onAccountUpdated: (account: PlayerAccount) => void;
  onSignOut: () => Promise<void> | void;
}

function formatPlayedAt(ts: number): string {
  try {
    return new Date(ts).toLocaleString("id-ID", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export function AccountModal({
  open,
  onClose,
  user,
  account,
  history,
  loading = false,
  onAccountUpdated,
  onSignOut,
}: AccountModalProps) {
  const [tab, setTab] = useState<"profile" | "history">("profile");
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open && account) {
      setDraftName(account.displayName);
      setEditing(false);
      setError(null);
      setSavedMsg(null);
    }
  }, [open, account]);

  if (!open || !user) return null;

  const displayName = account?.displayName || user.name;
  const level = account?.level ?? 1;
  const exp = account?.exp ?? 0;
  const nextLevelExp = account?.nextLevelExp ?? level * 100;
  const gold = account?.gold ?? 100;
  const matches = account?.matchesPlayed ?? 0;
  const wins = account?.wins ?? 0;
  const losses = account?.losses ?? 0;
  const winrate = matches > 0 ? Math.round((wins / matches) * 100) : 0;
  const expPct =
    nextLevelExp > 0 ? Math.min(100, Math.round((exp / nextLevelExp) * 100)) : 0;

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftName.trim();
    if (cleaned.length < 2 || cleaned.length > 24) {
      setError("Nama tampilan harus 2–24 karakter.");
      return;
    }
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      const res = await fetch("/api/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: cleaned }),
      });
      const data = (await res.json()) as {
        account?: PlayerAccount;
        error?: string;
      };
      if (!res.ok || !data.account) {
        setError(data.error || "Gagal menyimpan nama.");
        return;
      }
      onAccountUpdated(data.account);
      setEditing(false);
      setSavedMsg("Nama profil diperbarui.");
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Profil Akun"
        className="brass-card relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl p-5 text-stone-200 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 rounded-lg p-1.5 text-stone-400 transition hover:bg-stone-800 hover:text-stone-100"
          aria-label="Tutup profil akun"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Header */}
        <div className="flex items-center gap-3.5 pr-8">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-amber-400/50 bg-gradient-to-br from-amber-500/25 to-amber-900/30 font-display text-2xl font-extrabold text-amber-200 uppercase">
            {displayName.slice(0, 1)}
          </div>
          <div className="min-w-0 flex-1">
            {editing ? (
              <form onSubmit={handleSaveName} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  maxLength={24}
                  autoFocus
                  className="w-full min-w-0 rounded-lg border border-amber-500/45 bg-black/60 px-2.5 py-1 text-sm font-semibold text-amber-100 outline-none focus:border-amber-300"
                  placeholder="Nama tampilan"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-stone-950 transition hover:brightness-110 disabled:opacity-60"
                  aria-label="Simpan nama"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    setError(null);
                    setDraftName(displayName);
                  }}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-stone-700 bg-black/40 text-stone-400 hover:text-stone-100"
                  aria-label="Batal ubah nama"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-1.5">
                <h2 className="truncate font-display text-lg font-extrabold tracking-wide text-amber-100">
                  {displayName}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setDraftName(displayName);
                    setEditing(true);
                    setSavedMsg(null);
                    setError(null);
                  }}
                  className="rounded-md p-1 text-stone-400 transition hover:bg-stone-800 hover:text-amber-200"
                  title="Ubah nama tampilan"
                  aria-label="Ubah nama tampilan"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
              <span className="truncate text-xs text-stone-400">{user.email}</span>
              <span
                className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                  user.role === "admin"
                    ? "border border-fuchsia-500/40 bg-fuchsia-500/15 text-fuchsia-200"
                    : "border border-stone-700 bg-black/40 text-stone-300"
                }`}
              >
                <ShieldCheck className="h-2.5 w-2.5" />
                {user.role === "admin" ? "Admin" : "User"}
              </span>
            </div>
          </div>
        </div>

        {error && (
          <p className="mt-3 rounded-xl border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
            {error}
          </p>
        )}
        {savedMsg && (
          <p className="mt-3 rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-3 py-2 text-xs text-emerald-200">
            {savedMsg}
          </p>
        )}

        {loading && !account ? (
          <div className="flex items-center justify-center py-10 text-amber-200">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            <span className="text-xs">Memuat data akun...</span>
          </div>
        ) : (
          <>
            {/* Tabs */}
            <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl bg-black/45 p-1">
              <button
                type="button"
                onClick={() => setTab("profile")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                  tab === "profile"
                    ? "bg-amber-500/20 text-amber-200"
                    : "text-stone-400 hover:text-stone-200"
                }`}
              >
                <Trophy className="h-3.5 w-3.5" />
                Profil & Statistik
              </button>
              <button
                type="button"
                onClick={() => setTab("history")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                  tab === "history"
                    ? "bg-amber-500/20 text-amber-200"
                    : "text-stone-400 hover:text-stone-200"
                }`}
              >
                <History className="h-3.5 w-3.5" />
                Riwayat ({history.length})
              </button>
            </div>

            {tab === "profile" ? (
              <>
                {/* Level, EXP, Gold */}
                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <div className="rounded-2xl border border-amber-500/35 bg-black/45 p-3.5">
                    <div className="flex items-center justify-between text-[11px] text-amber-200/80">
                      <span className="font-mono uppercase tracking-wider">Level</span>
                      <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                    </div>
                    <div className="mt-1 font-display text-2xl font-extrabold text-amber-100">
                      Lv. {level}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-yellow-500/35 bg-black/45 p-3.5">
                    <div className="flex items-center justify-between text-[11px] text-yellow-200/80">
                      <span className="font-mono uppercase tracking-wider">Gold</span>
                      <Coins className="h-3.5 w-3.5 text-yellow-300" />
                    </div>
                    <div className="mt-1 font-display text-2xl font-extrabold text-yellow-200">
                      {gold.toLocaleString("id-ID")}
                    </div>
                  </div>
                </div>

                {/* EXP Progress */}
                <div className="mt-3 rounded-2xl border border-stone-800 bg-black/45 p-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono uppercase tracking-wider text-stone-400">
                      EXP Progress
                    </span>
                    <span className="font-mono font-bold text-amber-200">
                      {exp} / {nextLevelExp} EXP
                    </span>
                  </div>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-stone-900">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-300 transition-all duration-500"
                      style={{ width: `${expPct}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] text-stone-500">
                    Butuh {Math.max(0, nextLevelExp - exp)} EXP lagi untuk naik ke Lv.{" "}
                    {level + 1} (+50 Gold bonus).
                  </p>
                </div>

                {/* Match Stats */}
                <div className="mt-3">
                  <div className="mb-2 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-stone-400">
                    <Trophy className="h-3 w-3 text-amber-300" />
                    Statistik Online
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <StatBox label="Match" value={String(matches)} />
                    <StatBox label="Menang" value={String(wins)} accent="text-emerald-300" />
                    <StatBox label="Kalah" value={String(losses)} accent="text-red-300" />
                    <StatBox label="Winrate" value={`${winrate}%`} accent="text-amber-200" />
                    <StatBox
                      label="Damage"
                      value={String(account?.totalDamage ?? 0)}
                      accent="text-orange-300"
                    />
                    <StatBox
                      label="Hit LIVE"
                      value={String(account?.totalHits ?? 0)}
                      accent="text-sky-300"
                    />
                  </div>
                </div>

                {/* Reward Rules */}
                <div className="mt-3 flex items-start gap-2 rounded-2xl border border-amber-500/20 bg-amber-500/5 px-3 py-2.5 text-[11px] leading-relaxed text-stone-300">
                  <Flame className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                  <span>
                    Reward Multiplayer Online: <strong className="text-emerald-300">Menang</strong> +120 EXP &amp; +75 Gold ·{" "}
                    <strong className="text-stone-200">Kalah</strong> +50 EXP &amp; +25 Gold ·{" "}
                    bonus +10 EXP per hit LIVE (maks. +50) · naik level +50 Gold.
                  </span>
                </div>
              </>
            ) : (
              <div className="mt-4 max-h-72 space-y-2 overflow-y-auto pr-0.5">
                {history.length === 0 ? (
                  <div className="rounded-2xl border border-stone-800 bg-black/40 px-4 py-8 text-center text-xs text-stone-400">
                    Belum ada riwayat pertandingan Online. Selesaikan 1 match di Mode Online (PvP / Teamers) untuk melihat riwayat di sini!
                  </div>
                ) : (
                  history.map((h) => (
                    <div
                      key={h.id}
                      className={`rounded-2xl border p-3 ${
                        h.result === "win"
                          ? "border-emerald-500/35 bg-emerald-950/20"
                          : "border-red-500/25 bg-red-950/15"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                              h.result === "win"
                                ? "bg-emerald-500/20 text-emerald-200"
                                : "bg-red-500/20 text-red-200"
                            }`}
                          >
                            {h.result === "win" ? "Menang" : "Kalah"}
                          </span>
                          <span className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-[10px] text-amber-200 uppercase">
                            {h.mode === "teamers" ? "Teamers" : "PvP"} · {h.playersCount}P
                          </span>
                          <span className="font-mono text-[10px] text-stone-400">
                            #{h.roomCode}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] text-stone-500">
                          {formatPlayedAt(h.playedAt)}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                        <span className="text-stone-300">
                          R{h.roundReached} · DMG{" "}
                          <strong className="text-orange-300">{h.damageDealt}</strong> · Hit{" "}
                          <strong className="text-sky-300">{h.liveHitsDealt}</strong>
                        </span>
                        <span className="flex items-center gap-2 font-bold">
                          <span className="text-amber-200">+{h.expGained} EXP</span>
                          <span className="text-yellow-300">+{h.goldGained}G</span>
                          {h.leveledUp && (
                            <span className="rounded bg-emerald-500/20 px-1 py-0.5 text-[9px] text-emerald-200">
                              LV UP
                            </span>
                          )}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </>
        )}

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-stone-700 bg-black/45 px-4 py-2.5 text-xs font-semibold text-stone-200 transition hover:border-amber-500/45"
          >
            Tutup
          </button>
          <button
            type="button"
            onClick={() => {
              void (async () => {
                await onSignOut();
                onClose();
              })();
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-500/40 bg-red-950/40 px-4 py-2.5 text-xs font-semibold text-red-200 transition hover:bg-red-900/50"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar Akun
          </button>
        </div>
      </div>
    </div>
  );
}

function StatBox({
  label,
  value,
  accent = "text-stone-100",
}: {
  label: string;
  value: string;
  accent?: string;
}) {
  return (
    <div className="rounded-xl border border-stone-800 bg-black/40 p-2.5 text-center">
      <div className="font-mono text-[10px] uppercase tracking-wider text-stone-500">
        {label}
      </div>
      <div className={`mt-0.5 font-mono text-sm font-bold ${accent}`}>{value}</div>
    </div>
  );
}
