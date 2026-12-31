"use client";

import {
  Clock,
  CupSoda,
  GitBranch,
  Hand,
  Pill,
  Radio,
  Search,
  UtensilsCrossed,
} from "lucide-react";
import { ITEM_DEFS, MAX_ITEMS } from "@/lib/engine";
import type { ItemId } from "@/lib/types";

interface ItemRackProps {
  items: ItemId[];
  canAct: boolean;
  onUseItem: (item: ItemId) => void;
  isItemDisabled: (item: ItemId) => boolean;
  compact?: boolean;
}

export const ITEM_ICON: Record<
  ItemId,
  React.ComponentType<{ className?: string }>
> = {
  knife: UtensilsCrossed,
  magnifier: Search,
  soda: CupSoda,
  gloves: Hand,
  medicine: Pill,
  lever: GitBranch,
  pocket_watch: Clock,
  walkie_talkie: Radio,
};

export const ITEM_ACCENT: Record<ItemId, string> = {
  knife: "text-red-300 border-red-500/40 hover:border-red-400/80",
  magnifier: "text-amber-300 border-amber-500/35 hover:border-amber-400/75",
  soda: "text-cyan-300 border-cyan-500/35 hover:border-cyan-400/75",
  gloves: "text-fuchsia-300 border-fuchsia-500/35 hover:border-fuchsia-400/75",
  medicine: "text-emerald-300 border-emerald-500/35 hover:border-emerald-400/75",
  lever: "text-orange-300 border-orange-500/35 hover:border-orange-400/75",
  pocket_watch: "text-sky-300 border-sky-500/35 hover:border-sky-400/75",
  walkie_talkie: "text-lime-300 border-lime-500/35 hover:border-lime-400/75",
};

export function ItemRack({
  items,
  canAct,
  onUseItem,
  isItemDisabled,
  compact = false,
}: ItemRackProps) {
  const slots = Array.from(
    { length: compact ? Math.max(4, items.length) : MAX_ITEMS },
    (_, i) => items[i] ?? null
  );

  return (
    <div
      className={`grid gap-1.5 ${
        compact ? "grid-cols-3 sm:grid-cols-4" : "grid-cols-3 sm:grid-cols-6"
      }`}
    >
      {slots.map((item, idx) => {
        if (!item) {
          return (
            <div
              key={`empty-item-${idx}`}
              className={`flex items-center justify-center rounded-xl border border-dashed border-stone-800/90 bg-black/25 font-mono text-[10px] uppercase tracking-widest text-stone-700 ${
                compact ? "h-[46px]" : "h-[58px]"
              }`}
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
            className={`group flex flex-col items-center justify-center gap-0.5 rounded-xl border bg-gradient-to-b from-stone-900/90 to-black/80 px-1.5 transition duration-150 ${
              compact ? "h-[46px]" : "h-[58px]"
            } ${
              disabled
                ? "cursor-not-allowed border-stone-800 text-stone-600 opacity-45"
                : `${ITEM_ACCENT[item]} cursor-pointer hover:-translate-y-0.5 hover:bg-stone-800/90 active:translate-y-0`
            }`}
          >
            <Icon className={compact ? "h-3.5 w-3.5" : "h-4 w-4 transition-transform group-hover:scale-110"} />
            <span
              className={`w-full truncate text-center font-semibold leading-none tracking-tight text-stone-100 group-disabled:text-stone-500 ${
                compact ? "text-[10px]" : "text-[10px]"
              }`}
            >
              {def.name}
            </span>
            {!compact && (
              <span className="font-mono text-[9px] uppercase tracking-wider opacity-75">
                {def.shortLabel}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
