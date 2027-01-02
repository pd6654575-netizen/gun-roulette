"use client";

import { useState } from "react";
import { CalendarDays, Sparkles, X } from "lucide-react";
import {
  ALL_CHARACTER_IDS,
  ALL_ITEM_IDS,
  CHARACTER_DEFS,
  isCharacterLocked,
  ITEM_DEFS,
} from "@/lib/engine";
import { CHARACTER_ICON } from "./CharacterPicker";
import { ITEM_ICON } from "./ItemRack";

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
}

interface UpdateEntry {
  version: string;
  date: string;
  tag?: string;
  items: string[];
}

const LATEST_UPDATE_DATE = "2 Januari 2027";

const CHANGELOG: UpdateEntry[] = [
  {
    version: "v2.3",
    date: "2 Januari 2027",
    tag: "Terbaru",
    items: [
      "Fitur karakter khusus (Attacker, Tactical, Defender, Giant) dinonaktifkan sementara — semua mode kini menggunakan karakter Default.",
    ],
  },
  {
    version: "v2.2",
    date: "2 Januari 2027",
    items: [
      "Kacamata Hitam dihapus dari permainan (total kini 12 alat umum + Mirror eksklusif Tactical).",
      "Giliran pertama di awal pertandingan kini diacak otomatis (pemain yang mulai menembak dipilih secara acak di mode Online, Lokal, Teamers, & Vs Dealer).",
      "Riwayat Permainan ditambahkan di tab Riwayat pada profil Akun (tersimpan di Neon Postgres: hasil Menang/Kalah, mode, kode room, ronde, DMG, hit LIVE, +EXP, +Gold, dan status Level Up).",
      "Semua 5 Karakter (Default, Attacker, Tactical, Defender, Giant) kini dibuka penuh. Tactical mendapat 1 Mirror kebal curi di awal permainan untuk menyalin 1 item saat ini (diperbaiki juga untuk mode Lokal & Vs Dealer).",
    ],
  },
  {
    version: "v2.1",
    date: "2 Januari 2027",
    items: [
      "Sistem Akun Pemain (Account Profile) tersimpan di Neon Postgres: profil nama tampilan (bisa diedit), Level, progress EXP, Gold awal 100, serta statistik Online (Total Match, Menang, Kalah, Winrate, Total Damage, Hit LIVE).",
      "Reward otomatis di akhir pertandingan Multiplayer Online (PvP & Teamers): Menang +120 EXP & +75 Gold, Kalah +50 EXP & +25 Gold, bonus +10 EXP per hit LIVE (maks. +50), serta bonus +50 Gold tiap naik level.",
    ],
  },
  {
    version: "v2.0",
    date: "2 Januari 2027",
    items: [
      "Sistem Autentikasi (Neon Auth — Managed Better Auth): daftar, masuk, keluar, dan sesi aman HttpOnly untuk Multiplayer Online.",
      "Otorisasi Ketat (RBAC & Ownership): setiap kursi room terikat ke akun pengguna (cegah spoofing playerId), akses room & SSE dibatasi anggota room, aksi Host (Mulai, Kick, Skip Intro, Rematch) diverifikasi server, serta endpoint khusus Admin (/api/admin/rooms).",
    ],
  },
  {
    version: "v1.9",
    date: "2 Januari 2027",
    items: [
      "Character Customization (5 karakter): Default (standar tanpa pasif), Attacker (setelah memakai Pisau berpeluang 10% +1 DMG tambahan menjadi 3 DMG), Tactical (mendapat 1 Mirror di awal yang tidak dapat dicuri), Defender (setelah menembakkan diri 2× berpeluang 10% mendapat Rompi pemblokir 1 damage LIVE), dan Giant (awal permainan +1 HP & +1 Rompi).",
      "Pemilihan karakter tersedia langsung di bawah tombol PLAY A GAME, di menu mode (Online PvP, Lokal, Vs Dealer), dan dapat diganti langsung di Ruang Tunggu Online. Mode Teamers (Lokal & Online) hanya menggunakan karakter Default.",
    ],
  },
  {
    version: "v1.8",
    date: "2 Januari 2027",
    items: [
      "Rompi dan Mirror dihapus dari daftar alat (total kini 13 alat).",
      "Lonceng Bel kini melewati giliran sendiri tanpa menembak sekaligus memberikan +1 item acak tambahan.",
      "Kacamata Hitam kini menambahkan 1–2 peluru acak (LIVE atau BLANK) lalu memutar silinder tanpa menampilkan isi Blank/Live.",
      "Kompas (3–6 pemain) kini membalik arah urutan giliran pemain di meja tepat setelah giliran pengguna selesai.",
    ],
  },
  {
    version: "v1.7",
    date: "2 Januari 2027",
    items: [
      "Alat baru: Korek Api (kunci 1 item lawan secara acak sementara), Lonceng Bel, Kacamata Hitam, dan Kompas (3–6 pemain).",
      "Acak penuh jumlah & isi peluru (1–6 peluru LIVE/BLANK acak bebas) dari ronde awal sampai akhir — tanpa urutan baku 3 lalu 4.",
    ],
  },
  {
    version: "v1.6",
    date: "1 Januari 2027",
    items: [
      "Revamp Tuas: mengubah semua peluru kosong (BLANK) menjadi peluru isi (LIVE) dan sebaliknya — kini tersedia untuk 2–6 pemain.",
      "Emote ekspresi wajah (😠 Marah, 😄 Senang, 😢 Sedih, 😊 Tersenyum) yang tampil di samping profil nama pemain (sinkron real-time di Online & Lokal).",
      "Teamers Online kini tersedia di dalam Mode Online (Non-NPC): buat atau gabung room PvP Duel maupun Teamers Co-op (2–6 pemain asli vs Dealer Mudah/Sedang/Sulit) secara real-time.",
      "Mode Teamers (Lokal & Online) dengan HP Team bersama (3–6 HP), HP tambahan Dealer (+2 sampai +6 sesuai jumlah pemain), 1 item acak/ronde untuk Dealer, dan giliran bergantian.",
      "Alat baru: Borgol (peluang muncul 10% per item) — mengunci 1 pemain lain agar melewatkan 1 giliran berikutnya.",
      "Aturan Pisau dipertegas: 2× DMG tidak bisa ditimpa 2× dan terkunci dengan label AKTIF hingga tembakan selesai.",
      "Layout mobile zero-scroll (100dvh): semua 8 slot alat, silinder, dan tombol aksi muat 1 layar penuh + drawer Log & Chat.",
      "Database Neon Postgres terhubung ke Vercel agar room Multiplayer Online stabil lintas perangkat & server.",
      "Perbaikan bug Teamers Lokal/Online (stale closure Minum Soda, cegah zombie game saat pemain keluar di tengah resolving, reset status Borgol/Tuas lintas ronde, SFX menang/kalah Online, skip intro khusus host, & sinkronisasi label).",
      "Perbaikan 11 bug (link undangan ?room=, giliran saat pemain keluar, nonce intip, SFX online alat, fallback salin LAN, dan update SW).",
    ],
  },
  {
    version: "v1.5",
    date: "31 Desember 2026",
    items: [
      "Sistem PWA Mobile (manifest, ikon kuningan 192/512/maskable/iOS, Service Worker offline fallback, & banner install) serta deploy HTTPS di Vercel.",
      "Tur Singkat (pojok kanan atas), Mode Latihan Interaktif 5 langkah, dan Latihan vs Dealer (Mudah / Sedang / Sulit).",
      "Multiplayer Online Real-Time Non-NPC (2–6 pemain, SSE, daftar room publik, Ready, Kick, Chat, & reconnect otomatis).",
      "Menu Utama PLAY A GAME, 8 slot alat (4 Kiri · 4 Kanan), aturan Sarung Tangan (tak bisa mengambil Sarung Tangan), & efek suara Web Audio lengkap.",
    ],
  },
];

export function RulesModal({ open, onClose }: RulesModalProps) {
  const [tab, setTab] = useState<"rules" | "updates">("rules");

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Cara Bermain & Update Terbaru"
        className="brass-card relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl p-5 text-stone-200 sm:p-6"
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
          {tab === "rules" ? "Cara Bermain" : "Update Terbaru"}
        </h2>
        <p className="mt-1 text-xs text-stone-400">
          {tab === "rules"
            ? "Multiplayer Online (Non-NPC 2–6P), Lokal (2–6P), Teamers Co-op (2–6P vs Dealer), Latihan vs Dealer, & Mode Latihan."
            : `Catatan pembaruan Gun Roulette · Terakhir diperbarui ${LATEST_UPDATE_DATE}.`}
        </p>

        {/* Tabs */}
        <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl bg-black/45 p-1">
          <button
            type="button"
            onClick={() => setTab("rules")}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              tab === "rules"
                ? "bg-amber-500/20 text-amber-200"
                : "text-stone-400 hover:text-stone-200"
            }`}
          >
            Aturan & {ALL_ITEM_IDS.length} Alat
          </button>
          <button
            type="button"
            onClick={() => setTab("updates")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              tab === "updates"
                ? "bg-amber-500/20 text-amber-200"
                : "text-stone-400 hover:text-stone-200"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            <span>Update Terbaru</span>
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          </button>
        </div>

        {tab === "rules" ? (
          <>
            <ul className="mt-4 space-y-1.5 text-sm text-stone-300">
              <li>
                • Di awal tiap ronde, silinder diisi campuran peluru{" "}
                <span className="font-semibold text-red-300">LIVE</span> dan{" "}
                <span className="font-semibold text-sky-300">BLANK</span> lalu diacak.
              </li>
              <li>
                • <strong className="text-stone-100">Tembak Lawan:</strong> jika{" "}
                <span className="text-red-300">LIVE</span>, target kehilangan 1 HP (2 HP jika Pisau aktif).
              </li>
              <li>
                • <strong className="text-stone-100">Uji Diri:</strong> jika{" "}
                <span className="text-sky-300">BLANK</span>, kamu{" "}
                <span className="text-amber-200">dapat giliran tambahan</span>! Jika LIVE, kamu kehilangan HP.
              </li>
              <li>
                • Pemain/tim terakhir yang masih memiliki HP memenangkan duel.
              </li>
              <li>
                • Tiap ronde baru, semua pemain aktif mendapat 2 alat acak (maks. 8 slot: 4 sisi kiri & 4 sisi kanan).
              </li>
            </ul>

            <h3 className="mt-5 font-mono text-xs uppercase tracking-[0.18em] text-amber-300/80">
              Karakter ({ALL_CHARACTER_IDS.length} Pilihan)
            </h3>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ALL_CHARACTER_IDS.map((cid) => {
                const def = CHARACTER_DEFS[cid];
                const Icon = CHARACTER_ICON[cid];
                return (
                  <div
                    key={cid}
                    className={`flex items-start gap-2.5 rounded-xl border p-2.5 ${def.accent}`}
                  >
                    <Icon className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-stone-100">
                          {def.name}
                        </span>
                        <span className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-[9px]">
                          {isCharacterLocked(cid) ? "Terkunci" : def.shortLabel}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] leading-snug text-stone-300/90">
                        {def.description}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <h3 className="mt-5 font-mono text-xs uppercase tracking-[0.18em] text-amber-300/80">
              Daftar Alat ({ALL_ITEM_IDS.length} Item)
            </h3>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ALL_ITEM_IDS.map((id) => {
                const def = ITEM_DEFS[id];
                const Icon = ITEM_ICON[id];
                return (
                  <div
                    key={id}
                    className="flex items-start gap-2.5 rounded-xl border border-stone-800 bg-black/35 p-2.5"
                  >
                    <Icon className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-stone-100">
                          {def.name}
                        </span>
                        {id === "handcuffs" && (
                          <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 font-mono text-[9px] text-indigo-200">
                            10%
                          </span>
                        )}
                        {def.minPlayers && (
                          <span className="rounded bg-orange-500/20 px-1.5 py-0.5 font-mono text-[9px] text-orange-300">
                            {def.minPlayers}–{def.maxPlayers ?? 6} Pemain
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] leading-snug text-stone-400">
                        {def.description}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <p className="mt-4 text-center font-mono text-[10px] uppercase tracking-widest text-stone-500">
              Pintasan: A = Tembak Target · S = Uji Diri · M = Suara · R = Ulang
            </p>
          </>
        ) : (
          <div className="mt-4 space-y-3">
            {CHANGELOG.map((entry) => (
              <section
                key={entry.version}
                className="rounded-2xl border border-stone-800/90 bg-black/40 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-200">
                      {entry.version}
                    </span>
                    {entry.tag && (
                      <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-emerald-300">
                        {entry.tag}
                      </span>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-stone-400">
                    <CalendarDays className="h-3.5 w-3.5 text-amber-300/80" />
                    {entry.date}
                  </span>
                </div>

                <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-stone-300">
                  {entry.items.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400/80" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}

        <div className="mt-4 flex items-center justify-center gap-1.5 border-t border-stone-800/80 pt-3 font-mono text-[10px] tracking-wider text-stone-500">
          <CalendarDays className="h-3 w-3 text-amber-300/70" />
          <span>Update Terbaru: {LATEST_UPDATE_DATE}</span>
        </div>
      </div>
    </div>
  );
}
