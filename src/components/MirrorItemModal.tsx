"use client";

import { Copy, X } from "lucide-react";
import { ITEM_DEFS } from "@/lib/engine";
import type { ItemId } from "@/lib/types";
import { ITEM_ICON } from "./ItemRack";

interface MirrorItemModalProps {
  open: boolean;
  items: ItemId[];
  onPick: (itemIndex: number) => void;
  onClose: () => void;
}

export function MirrorItemModal({
  open,
  items,
  onPick,
  onClose,
}: MirrorItemModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Mirror Tactical — Salin Item"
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

        <div className="flex items-center gap-2 text-teal-300">
          <Copy className="h-5 w-5" />
          <h3 className="font-display text-lg font-bold tracking-wide text-amber-100">
            Mirror (Tactical)
          </h3>
        </div>
        <p className="mt-1 text-xs text-stone-400">
          Pilih 1 item yang sedang kamu miliki untuk disalin (Mirror tidak bisa menyalin Mirror):
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2">
          {items.map((item, idx) => {
            if (item === "mirror") return null;
            const def = ITEM_DEFS[item];
            const Icon = ITEM_ICON[item];
            return (
              <button
                key={`${item}-${idx}`}
                type="button"
                data-sfx="custom"
                onClick={() => onPick(idx)}
                className="flex items-center gap-2 rounded-xl border border-teal-400/40 bg-stone-900/90 px-3 py-2.5 text-left text-xs font-semibold text-stone-100 transition hover:border-teal-300 hover:bg-teal-950/45"
              >
                <Icon className="h-4 w-4 shrink-0 text-teal-300" />
                <div className="min-w-0">
                  <div className="truncate">{def.name}</div>
                  <div className="font-mono text-[9px] text-stone-400">
                    Slot #{idx + 1}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
