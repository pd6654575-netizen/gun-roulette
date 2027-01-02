"use client";

import { Eye, EyeOff } from "lucide-react";
import type { Shell } from "@/lib/types";

interface ShellTrayProps {
  round: number;
  liveRemaining: number;
  blankRemaining: number;
  livePct: number;
  spentShells: Shell[];
  showOddsHint: boolean;
  onToggleOddsHint: () => void;
  roomCode?: string;
  /** True after Kacamata Hitam hides exact LIVE/BLANK breakdown */
  shellsMystery?: boolean;
}

export function ShellTray({
  round,
  liveRemaining,
  blankRemaining,
  livePct,
  spentShells,
  showOddsHint,
  onToggleOddsHint,
  roomCode,
  shellsMystery = false,
}: ShellTrayProps) {
  const totalRemaining = liveRemaining + blankRemaining;

  return (
    <div className="brass-card flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 md:flex-wrap md:gap-3 md:rounded-2xl md:px-4 md:py-2.5">
      <div className="flex items-center gap-2 md:gap-3">
        <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wider text-amber-200 md:rounded-lg md:px-2.5 md:py-1 md:text-xs">
          R{round}
        </span>

        <div className="flex items-center gap-2 md:gap-3">
          <div className="flex items-center gap-1 md:gap-1.5" title="Peluru LIVE tersisa">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-gradient-to-br from-red-400 to-red-700 shadow-[0_0_8px_rgba(229,72,58,0.65)] md:h-3 md:w-3" />
            <span className="font-mono text-xs font-bold text-red-300 md:text-sm">
              {shellsMystery ? "?" : liveRemaining}
            </span>
            <span className="hidden text-[11px] uppercase tracking-wider text-stone-400 sm:inline">
              Live
            </span>
          </div>

          <span className="text-stone-600">·</span>

          <div className="flex items-center gap-1 md:gap-1.5" title="Peluru BLANK tersisa">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-gradient-to-br from-sky-200 to-sky-600 shadow-[0_0_8px_rgba(94,165,201,0.55)] md:h-3 md:w-3" />
            <span className="font-mono text-xs font-bold text-sky-300 md:text-sm">
              {shellsMystery ? "?" : blankRemaining}
            </span>
            <span className="hidden text-[11px] uppercase tracking-wider text-stone-400 sm:inline">
              Blank
            </span>
          </div>

          {shellsMystery && (
            <span className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
              {totalRemaining} total
            </span>
          )}
        </div>
      </div>

      {/* Spent shells + optional mobile room code + odds toggle */}
      <div className="flex items-center gap-1.5 md:gap-2.5">
        {roomCode && (
          <span className="rounded-md border border-amber-500/25 bg-black/45 px-1.5 py-0.5 font-mono text-[10px] text-amber-200 md:hidden">
            {roomCode}
          </span>
        )}
        {spentShells.length > 0 && (
          <div className="hidden items-center gap-1 rounded-full bg-black/40 px-2 py-1 sm:flex">
            {spentShells.map((s, idx) => (
              <span
                key={`spent-${idx}`}
                title={s === "live" ? "Terpakai: LIVE" : "Terpakai: BLANK"}
                className={`h-2.5 w-2.5 rounded-full border ${
                  s === "live"
                    ? "border-red-400/80 bg-red-500/80"
                    : "border-sky-300/80 bg-sky-500/75"
                }`}
              />
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={onToggleOddsHint}
          className="inline-flex items-center gap-1 rounded-full border border-stone-700/80 bg-black/45 px-2 py-0.5 font-mono text-[10px] text-stone-200 transition hover:border-amber-500/45 hover:text-amber-200 md:gap-1.5 md:px-2.5 md:py-1 md:text-[11px]"
          title="Tampilkan / sembunyikan persentase peluang LIVE"
        >
          {showOddsHint ? (
            <>
              <Eye className="h-3 w-3 text-amber-300 md:h-3.5 md:w-3.5" />
              <span>
                {totalRemaining > 0
                  ? shellsMystery
                    ? "??% LIVE"
                    : `${livePct}% LIVE`
                  : "KOSONG"}
              </span>
            </>
          ) : (
            <>
              <EyeOff className="h-3 w-3 text-stone-400 md:h-3.5 md:w-3.5" />
              <span>Odds</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
