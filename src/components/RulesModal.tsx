"use client";

import {
  ArrowUpFromLine,
  Ban,
  Heart,
  RefreshCw,
  Search,
  X,
  Zap,
} from "lucide-react";
import { ITEM_DEFS } from "@/lib/engine";
import type { ItemId } from "@/lib/types";

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
}

const ICONS: Record<ItemId, React.ComponentType<{ className?: string }>> = {
  loupe: Search,
  spin: RefreshCw,
  eject: ArrowUpFromLine,
  overcharge: Zap,
  medkit: Heart,
  jam: Ban,
};

export function RulesModal({ open, onClose }: RulesModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Cara Bermain"
        className="brass-card relative w-full max-w-lg rounded-2xl p-6 text-stone-200"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 rounded-lg p-1.5 text-stone-400 transition hover:bg-stone-800 hover:text-stone-100"
          aria-label="Tutup aturan"
        >
          <X className="h-5 w-5" />
        </button>

        <h2 className="font-display text-xl font-bold tracking-wide text-amber-200">
          Cara Bermain
        </h2>
        <p className="mt-1 text-xs text-stone-400">
          Duel probabilitas meja bergaya arcade — tanpa keberuntungan buta, gunakan intuisi dan item.
        </p>

        <ul className="mt-4 space-y-2 text-sm text-stone-300">
          <li>
            • Di awal tiap ronde, silinder diisi campuran peluru{" "}
            <span className="font-semibold text-red-300">LIVE</span> dan{" "}
            <span className="font-semibold text-sky-300">BLANK</span> lalu diacak.
          </li>
          <li>
            • <strong className="text-stone-100">Tembak Lawan:</strong> jika{" "}
            <span className="text-red-300">LIVE</span>, lawan kehilangan 1 HP (2 HP jika Overcharge). Giliran berpindah.
          </li>
          <li>
            • <strong className="text-stone-100">Uji Diri Sendiri:</strong> jika{" "}
            <span className="text-sky-300">BLANK</span>, kamu{" "}
            <span className="text-amber-200">dapat giliran tambahan</span>! Jika LIVE, kamu kehilangan HP.
          </li>
          <li>
            • Tiap ronde baru, kedua pemain mendapat 2 item acak (maks. 4 slot).
          </li>
        </ul>

        <h3 className="mt-5 font-mono text-xs uppercase tracking-[0.18em] text-amber-300/80">
          Item Taktis
        </h3>
        <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {(Object.keys(ITEM_DEFS) as ItemId[]).map((id) => {
            const def = ITEM_DEFS[id];
            const Icon = ICONS[id];
            return (
              <div
                key={id}
                className="flex items-start gap-2.5 rounded-xl border border-stone-800 bg-black/35 p-2.5"
              >
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <div>
                  <div className="text-xs font-semibold text-stone-100">
                    {def.name}
                  </div>
                  <div className="text-[11px] leading-snug text-stone-400">
                    {def.description}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <p className="mt-4 text-center font-mono text-[10px] uppercase tracking-widest text-stone-500">
          Pintasan: A = Lawan · S = Diri · M = Suara · R = Ulang
        </p>
      </div>
    </div>
  );
}
