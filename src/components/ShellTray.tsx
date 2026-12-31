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
}

export function ShellTray({
  round,
  liveRemaining,
  blankRemaining,
  livePct,
  spentShells,
  showOddsHint,
  onToggleOddsHint,
}: ShellTrayProps) {
  const totalRemaining = liveRemaining + blankRemaining;

  return (
    <div className="brass-card flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-2.5">
      <div className="flex items-center gap-3">
        <span className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 font-mono text-xs font-semibold tracking-wider text-amber-200">
          R{round}
        </span>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5" title="Peluru LIVE tersisa">
            <span className="inline-block h-3 w-3 rounded-full bg-gradient-to-br from-red-400 to-red-700 shadow-[0_0_8px_rgba(229,72,58,0.65)]" />
            <span className="font-mono text-sm font-bold text-red-300">
              {liveRemaining}
            </span>
            <span className="hidden text-[11px] uppercase tracking-wider text-stone-400 sm:inline">
              Live
            </span>
          </div>

          <span className="text-stone-600">·</span>

          <div className="flex items-center gap-1.5" title="Peluru BLANK tersisa">
            <span className="inline-block h-3 w-3 rounded-full bg-gradient-to-br from-sky-200 to-sky-600 shadow-[0_0_8px_rgba(94,165,201,0.55)]" />
            <span className="font-mono text-sm font-bold text-sky-300">
              {blankRemaining}
            </span>
            <span className="hidden text-[11px] uppercase tracking-wider text-stone-400 sm:inline">
              Blank
            </span>
          </div>
        </div>
      </div>

      {/* Spent shells + odds toggle */}
      <div className="flex items-center gap-2.5">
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
          className="inline-flex items-center gap-1.5 rounded-full border border-stone-700/80 bg-black/45 px-2.5 py-1 font-mono text-[11px] text-stone-200 transition hover:border-amber-500/45 hover:text-amber-200"
          title="Tampilkan / sembunyikan persentase peluang LIVE"
        >
          {showOddsHint ? (
            <>
              <Eye className="h-3.5 w-3.5 text-amber-300" />
              <span>
                {totalRemaining > 0 ? `${livePct}% LIVE` : "KOSONG"}
              </span>
            </>
          ) : (
            <>
              <EyeOff className="h-3.5 w-3.5 text-stone-400" />
              <span>Odds</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
