"use client";

import {
  ArrowLeftRight,
  Bell,
  Clock,
  Compass,
  Copy,
  CupSoda,
  Flame,
  Glasses,
  Hand,
  Lock,
  Pill,
  Radio,
  Search,
  ShieldCheck,
  UtensilsCrossed,
} from "lucide-react";
import { ITEM_DEFS, MAX_ITEMS } from "@/lib/engine";
import type { ItemId } from "@/lib/types";

interface ItemRackProps {
  items: ItemId[];
  lockedSlots?: number[];
  protectedSlots?: number[];
  canAct: boolean;
  onUseItem: (item: ItemId, slotIndex: number) => void;
  isItemDisabled: (item: ItemId, slotIndex: number) => boolean;
  compact?: boolean;
  centerContent?: React.ReactNode;
  mobileHeader?: React.ReactNode;
  knifeActive?: boolean;
  compassPending?: boolean;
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
  lever: ArrowLeftRight,
  pocket_watch: Clock,
  walkie_talkie: Radio,
  handcuffs: Lock,
  lighter: Flame,
  bell: Bell,
  sunglasses: Glasses,
  compass: Compass,
  mirror: Copy,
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
  handcuffs: "text-indigo-300 border-indigo-400/45 hover:border-indigo-300/85",
  lighter: "text-amber-400 border-orange-500/45 hover:border-orange-300/85",
  bell: "text-yellow-300 border-yellow-500/40 hover:border-yellow-300/80",
  sunglasses: "text-slate-200 border-slate-400/40 hover:border-slate-200/80",
  compass: "text-rose-300 border-rose-500/40 hover:border-rose-300/80",
  mirror: "text-teal-300 border-teal-500/45 hover:border-teal-300/85",
};

export function ItemRack({
  items,
  lockedSlots = [],
  protectedSlots = [],
  canAct,
  onUseItem,
  isItemDisabled,
  compact = false,
  centerContent,
  mobileHeader,
  knifeActive = false,
  compassPending = false,
}: ItemRackProps) {
  const slots = Array.from({ length: MAX_ITEMS }, (_, i) => items[i] ?? null);
  const leftSlots = slots.slice(0, 4);
  const rightSlots = slots.slice(4, 8);

  const renderSlot = (item: ItemId | null, globalIdx: number) => {
    if (!item) {
      return (
        <div
          key={`empty-item-${globalIdx}`}
          className={`relative flex items-center justify-center rounded-lg border border-dashed border-stone-800/90 bg-black/25 font-mono text-[10px] uppercase tracking-widest text-stone-700 md:rounded-xl ${
            compact ? "h-[36px] md:h-[40px]" : "h-[38px] md:h-[54px]"
          }`}
        >
          <span className="text-[9px] opacity-60">{globalIdx + 1}</span>
        </div>
      );
    }

    const def = ITEM_DEFS[item];
    const Icon = ITEM_ICON[item];
    const isSlotLocked = lockedSlots.includes(globalIdx);
    const isSlotProtected = protectedSlots.includes(globalIdx);
    const isKnifeLocked = item === "knife" && knifeActive;
    const isCompassLocked = item === "compass" && compassPending;
    const disabled =
      !canAct ||
      isSlotLocked ||
      isKnifeLocked ||
      isCompassLocked ||
      isItemDisabled(item, globalIdx);

    return (
      <button
        key={`${item}-${globalIdx}`}
        type="button"
        data-sfx={item === "gloves" ? undefined : "custom"}
        disabled={disabled}
        onClick={() => onUseItem(item, globalIdx)}
        title={
          isSlotLocked
            ? `Slot #${globalIdx + 1} (${def.name}) sedang dikunci oleh Korek Api hingga giliranmu selesai`
            : isKnifeLocked
              ? "Pisau sudah aktif (2× DMG) — tidak bisa ditimpa atau dipakai ulang sebelum menembak"
              : isCompassLocked
                ? "Kompas sudah aktif — arah giliran akan dibalik setelah giliranmu selesai"
                : isSlotProtected
                  ? `${def.name} (Tactical — tidak dapat dicuri): ${def.description}`
                  : `${def.name}: ${def.description}`
        }
        className={`group relative flex flex-col items-center justify-center gap-0.5 rounded-lg border bg-gradient-to-b from-stone-900/90 to-black/80 px-1 transition duration-150 md:rounded-xl md:px-1.5 ${
          compact ? "h-[36px] md:h-[40px]" : "h-[38px] md:h-[54px]"
        } ${
          isSlotLocked
            ? "cursor-not-allowed border-orange-500/55 bg-orange-950/30 text-orange-300/70 opacity-65"
            : isKnifeLocked || isCompassLocked
              ? "cursor-not-allowed border-amber-500/40 text-amber-300/60 opacity-65"
              : disabled
                ? "cursor-not-allowed border-stone-800 text-stone-600 opacity-45"
                : `${ITEM_ACCENT[item]} cursor-pointer hover:-translate-y-0.5 hover:bg-stone-800/90 active:translate-y-0`
        }`}
      >
        {isSlotLocked && (
          <Lock className="absolute top-0.5 right-0.5 h-2.5 w-2.5 text-orange-400" />
        )}
        {!isSlotLocked && isSlotProtected && (
          <ShieldCheck className="absolute top-0.5 right-0.5 h-2.5 w-2.5 text-teal-300" />
        )}
        <Icon
          className={
            compact
              ? "h-3 w-3 shrink-0 md:h-3.5 md:w-3.5"
              : "h-3.5 w-3.5 shrink-0 transition-transform group-hover:scale-110 md:h-4 md:w-4"
          }
        />
        <span className="w-full truncate text-center text-[9px] font-semibold leading-none tracking-tight text-stone-100 group-disabled:text-stone-500 md:text-[10px]">
          {def.name}
        </span>
        {!compact && (
          <span className="hidden font-mono text-[8.5px] uppercase tracking-wider opacity-75 md:inline">
            {isSlotLocked
              ? "Kunci"
              : isKnifeLocked || isCompassLocked
                ? "Aktif"
                : def.shortLabel}
          </span>
        )}
      </button>
    );
  };

  if (centerContent) {
    return (
      <div className="flex flex-col gap-1.5 md:grid md:grid-cols-[1fr_minmax(175px,210px)_1fr] md:items-center md:gap-2.5">
        {/* Compact single-row header on mobile */}
        {mobileHeader && <div className="md:hidden">{mobileHeader}</div>}

        {/* Desktop: center player info card */}
        <div
          className={`${mobileHeader ? "hidden md:flex" : "flex"} flex-col items-center justify-center md:order-2`}
        >
          {centerContent}
        </div>

        {/* Mobile: 4 left | hairline | 4 right side-by-side so ALL 8 slots fit zero-scroll */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-1.5 md:hidden">
          <div>
            <div className="mb-0.5 flex items-center justify-between px-0.5 font-mono text-[8px] uppercase tracking-[0.14em] text-stone-500">
              <span>Kiri</span>
              <span>1–4</span>
            </div>
            <div className="grid grid-cols-2 gap-1">
              {leftSlots.map((item, idx) => renderSlot(item, idx))}
            </div>
          </div>
          <div className="mt-3 w-px self-stretch bg-amber-500/15" aria-hidden="true" />
          <div>
            <div className="mb-0.5 flex items-center justify-between px-0.5 font-mono text-[8px] uppercase tracking-[0.14em] text-stone-500">
              <span>Kanan</span>
              <span>5–8</span>
            </div>
            <div className="grid grid-cols-2 gap-1">
              {rightSlots.map((item, idx) => renderSlot(item, idx + 4))}
            </div>
          </div>
        </div>

        {/* Desktop: 4 Left Slots */}
        <div className="hidden md:order-1 md:block">
          <div className="mb-1 flex items-center justify-between px-0.5 font-mono text-[9px] uppercase tracking-[0.16em] text-stone-500">
            <span>Kiri</span>
            <span>1–4</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {leftSlots.map((item, idx) => renderSlot(item, idx))}
          </div>
        </div>

        {/* Desktop: 4 Right Slots */}
        <div className="hidden md:order-3 md:block">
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
