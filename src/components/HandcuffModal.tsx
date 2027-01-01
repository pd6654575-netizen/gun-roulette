"use client";

import { Lock, X } from "lucide-react";
import type { PlayerState } from "@/lib/types";

interface HandcuffModalProps {
  open: boolean;
  targets: PlayerState[];
  onPick: (targetPlayerId: number) => void;
  onClose: () => void;
}

export function HandcuffModal({
  open,
  targets,
  onPick,
  onClose,
}: HandcuffModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Borgol — Kunci Giliran Pemain"
        className="brass-card relative w-full max-w-sm rounded-2xl p-5 text-stone-200"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 rounded-lg p-1 text-stone-400 hover:bg-stone-800 hover:text-stone-100"
          aria-label="Batal"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2 text-indigo-300">
          <Lock className="h-5 w-5" />
          <h3 className="font-display text-lg font-bold tracking-wide text-amber-100">
            Borgol
          </h3>
        </div>
        <p className="mt-1 text-xs text-stone-400">
          Pilih 1 pemain lain untuk dikunci sehingga melewatkan 1 giliran berikutnya:
        </p>

        <div className="mt-4 space-y-2">
          {targets.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onPick(p.id)}
              className="flex w-full items-center justify-between rounded-xl border border-indigo-400/35 bg-stone-900/90 px-3.5 py-2.5 text-left transition hover:border-indigo-300 hover:bg-indigo-950/45"
            >
              <span className="truncate text-sm font-semibold text-stone-100">
                {p.name}
              </span>
              <span className="shrink-0 font-mono text-[11px] text-indigo-200">
                {p.hp}/{p.maxHp} HP
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
