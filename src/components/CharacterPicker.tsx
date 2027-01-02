"use client";

import { Copy, Crown, Flame, Shield, User } from "lucide-react";
import { ALL_CHARACTER_IDS, CHARACTER_DEFS } from "@/lib/engine";
import type { CharacterId } from "@/lib/types";

export const CHARACTER_ICON: Record<
  CharacterId,
  React.ComponentType<{ className?: string }>
> = {
  default: User,
  attacker: Flame,
  tactical: Copy,
  defender: Shield,
  giant: Crown,
};

interface CharacterPickerProps {
  value: CharacterId;
  onChange: (value: CharacterId) => void;
  compact?: boolean;
}

export function CharacterPicker({
  value,
  onChange,
  compact = false,
}: CharacterPickerProps) {
  return (
    <div
      className={`grid ${compact ? "grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-5" : "grid-cols-2 gap-2"}`}
      aria-label="Pilih karakter"
    >
      {ALL_CHARACTER_IDS.map((id) => {
        const def = CHARACTER_DEFS[id];
        const Icon = CHARACTER_ICON[id];
        const active = value === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            title={def.description}
            className={`flex items-start gap-2 rounded-xl border text-left transition ${
              compact ? "px-2.5 py-2" : "p-2.5"
            } ${
              active
                ? `${def.accent} ring-1 ring-amber-300/40 shadow-[0_0_16px_rgba(212,162,76,0.12)]`
                : "border-stone-800 bg-black/35 text-stone-400 hover:border-stone-600 hover:text-stone-200"
            }`}
          >
            <Icon className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-xs font-bold leading-tight text-stone-100">
                  {def.name}
                </span>
              </div>
              <div className="font-mono text-[9.5px] opacity-85">
                {def.shortLabel}
              </div>
              {!compact && (
                <div className="mt-0.5 text-[10px] leading-snug text-stone-400">
                  {def.description}
                </div>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}

export function CharacterBadge({
  character,
  compact = false,
}: {
  character?: CharacterId;
  compact?: boolean;
}) {
  if (!character || character === "default") return null;
  const def = CHARACTER_DEFS[character];
  if (!def) return null;
  const Icon = CHARACTER_ICON[character];
  return (
    <span
      title={`${def.name}: ${def.description}`}
      className={`inline-flex shrink-0 items-center gap-0.5 rounded border font-mono font-semibold uppercase ${
        def.accent
      } ${
        compact
          ? "px-1 py-0.5 text-[7.5px]"
          : "px-1.5 py-0.5 text-[8.5px]"
      }`}
    >
      <Icon className={compact ? "h-2.5 w-2.5" : "h-3 w-3"} />
      <span>{def.name}</span>
    </span>
  );
}
