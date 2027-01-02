"use client";

import { Hand, X } from "lucide-react";
import { ITEM_DEFS } from "@/lib/engine";
import type { PlayerState } from "@/lib/types";
import { ITEM_ICON } from "./ItemRack";

interface StealItemModalProps {
  open: boolean;
  targets: PlayerState[];
  onPick: (targetPlayerId: number, itemIndex: number) => void;
  onClose: () => void;
}

export function StealItemModal({
  open,
  targets,
  onPick,
  onClose,
}: StealItemModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Sarung Tangan — Ambil Item"
        className="brass-card relative w-full max-w-md rounded-2xl p-5 text-stone-200"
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

        <div className="flex items-center gap-2 text-fuchsia-300">
          <Hand className="h-5 w-5" />
          <h3 className="font-display text-lg font-bold tracking-wide text-amber-100">
            Sarung Tangan
          </h3>
        </div>
        <p className="mt-1 text-xs text-stone-400">
          Pilih 1 alat milik pemain lain untuk kamu ambil (Sarung Tangan tidak bisa diambil):
        </p>

        <div className="mt-4 space-y-3">
          {targets.map((p) => (
            <div
              key={p.id}
              className="rounded-xl border border-stone-800 bg-black/40 p-3"
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold text-stone-100">{p.name}</span>
                <span className="font-mono text-[10px] text-stone-400">
                  {p.hp}/{p.maxHp} HP
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {p.items.map((item, idx) => {
                  const def = ITEM_DEFS[item];
                  const Icon = ITEM_ICON[item];
                  const isProtected = (p.protectedSlots ?? []).includes(idx);
                  const blocked = item === "gloves" || isProtected;
                  return (
                    <button
                      key={`${p.id}-${item}-${idx}`}
                      type="button"
                      disabled={blocked}
                      title={
                        isProtected
                          ? `${def.name} milik Tactical tidak dapat dicuri`
                          : item === "gloves"
                            ? "Sarung Tangan tidak bisa diambil"
                            : `Ambil ${def.name}`
                      }
                      onClick={() => onPick(p.id, idx)}
                      className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-left text-xs font-semibold transition ${
                        blocked
                          ? "cursor-not-allowed border-stone-800 bg-black/40 text-stone-600 opacity-55"
                          : "border-fuchsia-500/35 bg-stone-900/90 text-stone-100 hover:border-fuchsia-300 hover:bg-fuchsia-950/40"
                      }`}
                    >
                      <Icon
                        className={`h-3.5 w-3.5 shrink-0 ${
                          blocked ? "text-stone-600" : "text-fuchsia-300"
                        }`}
                      />
                      <span className="truncate">{def.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
