"use client";

import {
  ArrowUpFromLine,
  Ban,
  Heart,
  RefreshCw,
  Search,
  Zap,
} from "lucide-react";
import { ITEM_DEFS, MAX_ITEMS } from "@/lib/engine";
import type { ItemId } from "@/lib/types";

interface ItemRackProps {
  items: ItemId[];
  canAct: boolean;
  onUseItem: (item: ItemId) => void;
  isItemDisabled: (item: ItemId) => boolean;
}

const ITEM_ICON: Record<ItemId, React.ComponentType<{ className?: string }>> = {
  loupe: Search,
  spin: RefreshCw,
  eject: ArrowUpFromLine,
  overcharge: Zap,
  medkit: Heart,
  jam: Ban,
};

const ITEM_ACCENT: Record<ItemId, string> = {
  loupe: "text-amber-300 border-amber-500/35 hover:border-amber-400/75",
  spin: "text-sky-300 border-sky-500/35 hover:border-sky-400/75",
  eject: "text-stone-200 border-stone-500/45 hover:border-stone-300/75",
  overcharge: "text-red-300 border-red-500/40 hover:border-red-400/80",
  medkit: "text-emerald-300 border-emerald-500/35 hover:border-emerald-400/75",
  jam: "text-orange-300 border-orange-500/35 hover:border-orange-400/75",
};

export function ItemRack({
  items,
  canAct,
  onUseItem,
  isItemDisabled,
}: ItemRackProps) {
  const slots = Array.from({ length: MAX_ITEMS }, (_, i) => items[i] ?? null);

  return (
    <div className="grid grid-cols-4 gap-2">
      {slots.map((item, idx) => {
        if (!item) {
          return (
            <div
              key={`empty-item-${idx}`}
              className="flex h-[58px] items-center justify-center rounded-xl border border-dashed border-stone-800/90 bg-black/25 text-[10px] font-mono uppercase tracking-widest text-stone-700"
            >
              —
            </div>
          );
        }

        const def = ITEM_DEFS[item];
        const Icon = ITEM_ICON[item];
        const disabled = !canAct || isItemDisabled(item);

        return (
          <button
            key={`${item}-${idx}`}
            type="button"
            disabled={disabled}
            onClick={() => onUseItem(item)}
            title={`${def.name}: ${def.description}`}
            className={`group flex h-[58px] flex-col items-center justify-center gap-0.5 rounded-xl border bg-gradient-to-b from-stone-900/90 to-black/80 px-2 transition duration-150 ${
              disabled
                ? "cursor-not-allowed border-stone-800 text-stone-600 opacity-45"
                : `${ITEM_ACCENT[item]} cursor-pointer hover:-translate-y-0.5 hover:bg-stone-800/90 active:translate-y-0`
            }`}
          >
            <Icon className="h-4 w-4 transition-transform group-hover:scale-110" />
            <span className="text-[11px] font-semibold leading-none tracking-tight text-stone-100 group-disabled:text-stone-500">
              {def.name}
            </span>
            <span className="font-mono text-[9px] uppercase tracking-wider opacity-75">
              {def.shortLabel}
            </span>
          </button>
        );
      })}
    </div>
  );
}
