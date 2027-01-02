"use client";

import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Compass,
  Crosshair,
  Globe,
  GraduationCap,
  Layers,
  Shield,
  Sparkles,
  X,
} from "lucide-react";

interface QuickTourModalProps {
  open: boolean;
  onClose: () => void;
  onStartTutorial: () => void;
}

interface TourSlide {
  badge: string;
  title: string;
  body: string;
  bullets: string[];
  icon: React.ComponentType<{ className?: string }>;
}

const SLIDES: TourSlide[] = [
  {
    badge: "Langkah 1 dari 5",
    title: "Tujuan Permainan",
    body: "Setiap ronde (dari awal sampai akhir), silinder revolver diisi 1–6 peluru LIVE (merah) dan BLANK (biru) secara acak penuh!",
    bullets: [
      "Perhatikan penghitung peluru tersisa & persentase % LIVE di atas meja.",
      "Gunakan strategi & alat — pemain terakhir yang masih punya HP menang!",
    ],
    icon: Crosshair,
  },
  {
    badge: "Langkah 2 dari 5",
    title: "Dua Pilihan Aksi di Giliranmu",
    body: "Saat giliranmu tiba, kamu bebas memakai alat dulu sebanyak yang diinginkan sebelum menarik pelatuk:",
    bullets: [
      "TEMBAK LAWAN [A]: jika LIVE, target kehilangan 1 HP (2 HP jika Pisau aktif).",
      "UJI DIRI [S]: jika BLANK, kamu aman dan dapat +1 giliran tambahan!",
    ],
    icon: Shield,
  },
  {
    badge: "Langkah 3 dari 5",
    title: "8 Slot Alat (4 Kiri · 4 Kanan)",
    body: "Tiap ronde baru, semua pemain aktif mendapat 2 alat acak. Tersedia 15 alat taktis:",
    bullets: [
      "Pisau (2× DMG) · Rompi (−1 DMG LIVE) · Kaca Pembesar · Minum Soda · Obat · Tuas (balik LIVE ↔ BLANK) · Jam Saku · Walkie Talkie.",
      "Sarung Tangan (ambil, kecuali Sarung Tangan) · Mirror (salin item) · Korek Api (kunci 1 slot lawan) · Lonceng Bel (lewati giliran) · Kacamata Hitam (+1 peluru & putar) · Kompas (balik arah, 3–6P) · Borgol (10%).",
    ],
    icon: Layers,
  },
  {
    badge: "Langkah 4 dari 5",
    title: "Online Real-Time & Lokal",
    body: "Pilih cara main yang paling seru bersama teman-temanmu:",
    bullets: [
      "Multiplayer Online (Non-NPC): buat room Publik/Privat (PvP Duel atau Teamers Co-op 2–6P vs Dealer), bagikan kode/link, chat & main real-time.",
      "Lokal & Teamers Lokal: main bergantian di 1 layar (Pass & Play) 2–6 pemain.",
    ],
    icon: Globe,
  },
  {
    badge: "Langkah 5 dari 5",
    title: "Baru Pertama Kali Main?",
    body: "Coba dulu Mode Latihan interaktif langkah demi langkah atau Latihan vs Dealer sebelum masuk ke duel online!",
    bullets: [
      "Mode Latihan: dipandu langsung cara memakai Kaca Pembesar, Uji Diri, Pisau, Tembak Lawan, dan Obat.",
      "Latihan vs Dealer: duel bebas melawan AI (Mudah / Sedang / Sulit) untuk mengasah insting peluang.",
    ],
    icon: GraduationCap,
  },
];

export function QuickTourModal({
  open,
  onClose,
  onStartTutorial,
}: QuickTourModalProps) {
  const [step, setStep] = useState(0);

  if (!open) return null;

  const slide = SLIDES[step];
  const Icon = slide.icon;
  const isFirst = step === 0;
  const isLast = step === SLIDES.length - 1;

  const handleClose = () => {
    setStep(0);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={handleClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Tur Singkat Cara Bermain"
        className="brass-card relative w-full max-w-lg rounded-3xl p-6 text-stone-200 sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={handleClose}
          className="absolute top-4 right-4 rounded-lg p-1.5 text-stone-400 transition hover:bg-stone-800 hover:text-stone-100"
          aria-label="Tutup tur singkat"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.18em] text-amber-200">
          <Compass className="h-3.5 w-3.5" />
          Tur Singkat · {slide.badge}
        </div>

        <div className="mt-5 flex items-start gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-amber-400/45 bg-gradient-to-br from-amber-500/20 to-black/60 text-amber-300">
            <Icon className="h-6 w-6" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold tracking-wide text-amber-100">
              {slide.title}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-stone-300">
              {slide.body}
            </p>
          </div>
        </div>

        <ul className="mt-4 space-y-2 rounded-2xl border border-stone-800/90 bg-black/40 p-4 text-xs leading-relaxed text-stone-300">
          {slide.bullets.map((b, i) => (
            <li key={i} className="flex items-start gap-2">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300/80" />
              <span>{b}</span>
            </li>
          ))}
        </ul>

        {/* Progress dots */}
        <div className="mt-5 flex items-center justify-center gap-1.5">
          {SLIDES.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setStep(idx)}
              aria-label={`Langkah ${idx + 1}`}
              className={`h-2 rounded-full transition-all ${
                idx === step
                  ? "w-6 bg-amber-400"
                  : "w-2 bg-stone-700 hover:bg-stone-500"
              }`}
            />
          ))}
        </div>

        <div className="mt-5 flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={isFirst}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-700 bg-black/40 px-3.5 py-2.5 text-xs font-semibold text-stone-300 transition hover:border-amber-500/40 disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Sebelumnya
          </button>

          {isLast ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleClose}
                className="rounded-xl border border-stone-700 bg-black/40 px-3.5 py-2.5 text-xs font-semibold text-stone-300 transition hover:border-amber-500/40"
              >
                Selesai
              </button>
              <button
                type="button"
                onClick={() => {
                  setStep(0);
                  onClose();
                  onStartTutorial();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 px-4 py-2.5 text-xs font-bold text-stone-950 transition hover:brightness-110"
              >
                <GraduationCap className="h-4 w-4" />
                Mulai Latihan
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(SLIDES.length - 1, s + 1))}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 px-4 py-2.5 text-xs font-bold text-stone-950 transition hover:brightness-110"
            >
              Lanjut
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
