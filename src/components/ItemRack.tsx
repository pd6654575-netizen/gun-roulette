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
  centerContent?: React.ReactNode;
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
  centerContent,
}: ItemRackProps) {
  const slots = Array.from({ length: MAX_ITEMS }, (_, i) => items[i] ?? null);
  const leftSlots = slots.slice(0, 4);
  const rightSlots = slots.slice(4, 8);

  const renderSlot = (item: ItemId | null, globalIdx: number) => {
    if (!item) {
      return (
        <div
          key={`empty-item-${globalIdx}`}
          className={`relative flex items-center justify-center rounded-xl border border-dashed border-stone-800/90 bg-black/25 font-mono text-[10px] uppercase tracking-widest text-stone-700 ${
            compact ? "h-[40px]" : "h-[54px]"
          }`}
        >
          <span className="text-[9px] opacity-60">{globalIdx + 1}</span>
        </div>
      );
    }

    const def = ITEM_DEFS[item];
    const Icon = ITEM_ICON[item];
    const disabled = !canAct || isItemDisabled(item);

    return (
      <button
        key={`${item}-${globalIdx}`}
        type="button"
        data-sfx={item === "gloves" ? undefined : "custom"}
        disabled={disabled}
        onClick={() => onUseItem(item)}
        title={`${def.name}: ${def.description}`}
        className={`group flex flex-col items-center justify-center gap-0.5 rounded-xl border bg-gradient-to-b from-stone-900/90 to-black/80 px-1.5 transition duration-150 ${
          compact ? "h-[40px]" : "h-[54px]"
        } ${
          disabled
            ? "cursor-not-allowed border-stone-800 text-stone-600 opacity-45"
            : `${ITEM_ACCENT[item]} cursor-pointer hover:-translate-y-0.5 hover:bg-stone-800/90 active:translate-y-0`
        }`}
      >
        <Icon
          className={
            compact
              ? "h-3.5 w-3.5 shrink-0"
              : "h-4 w-4 shrink-0 transition-transform group-hover:scale-110"
          }
        />
        <span className="w-full truncate text-center text-[10px] font-semibold leading-none tracking-tight text-stone-100 group-disabled:text-stone-500">
          {def.name}
        </span>
        {!compact && (
          <span className="font-mono text-[8.5px] uppercase tracking-wider opacity-75">
            {def.shortLabel}
          </span>
        )}
      </button>
    );
  };

  if (centerContent) {
    return (
      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-[1fr_minmax(175px,210px)_1fr] md:items-center">
        {/* Mobile: center player info shown on top */}
        <div className="order-1 flex flex-col items-center justify-center md:order-2">
          {centerContent}
        </div>

        {/* 4 Left Slots */}
        <div className="order-2 md:order-1">
          <div className="mb-1 flex items-center justify-between px-0.5 font-mono text-[9px] uppercase tracking-[0.16em] text-stone-500">
            <span>Kiri</span>
            <span>1–4</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {leftSlots.map((item, idx) => renderSlot(item, idx))}
          </div>
        </div>

        {/* 4 Right Slots */}
        <div className="order-3 md:order-3">
          <div className="mb-1 flex items-center justify-between px-0.5 font-mono text-[9px] uppercase tracking-[0.16em] text-stone-500">
            <span>Kanan</span>
            <span>5–8</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {rightSlots.map((item, idx) => renderSlot(item, idx + 4))}
          </div>
        </div>
      </div>
    );
  }

  // Split 4 left | hairline divider | 4 right for opponent cards
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-2">
      <div className="grid grid-cols-2 gap-1">
        {leftSlots.map((item, idx) => renderSlot(item, idx))}
      </div>
      <div className="w-px self-stretch bg-amber-500/15" aria-hidden="true" />
      <div className="grid grid-cols-2 gap-1">
        {rightSlots.map((item, idx) => renderSlot(item, idx + 4))}
      </div>
    </div>
  );
}
