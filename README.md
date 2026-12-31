# Gun Roulette

Game duel probabilitas silinder revolver bergaya **tabletop arcade** yang dibangun dengan **Next.js (App Router)**, **TypeScript**, dan **Tailwind CSS v4**.

## Fitur Utama

- **2 Mode Permainan**
  - **Vs Dealer Bot** dengan 3 tingkat kesulitan: `Rookie`, `Sharp`, dan `High Roller`
  - **2-Player Lokal (Pass & Play)** dalam 1 layar lengkap dengan modal rahasia untuk item *Loupe*
- **Silinder SVG Interaktif**: Animasi putar 6 ruang, indikator tembak, efek kilat *LIVE* / *BLANK*, *screen shake*, dan *floating callout*.
- **6 Item Taktis** (2 item acak tiap ronde, maks. 4 slot):
  - **Loupe** — Intip diam-diam isi slot berikutnya
  - **Re-Spin** — Acak ulang seluruh peluru yang tersisa
  - **Eject** — Buang slot berikutnya tanpa ditembakkan
  - **Overcharge** — Tembakan *LIVE* berikutnya memberi `2 DMG`
  - **Patch** — Pulihkan `+1 HP`
  - **Jammer** — Lawan melewatkan 1 giliran
- **Efek Suara Web Audio**: Disintesis langsung di browser tanpa file audio eksternal (dilengkapi tombol Mute).
- **Counter & Hint Peluang**: Lacak peluru tersisa, riwayat slot terpakai, dan toggle `% LIVE`.
- **Pintasan Keyboard**: `A` (Tembak Lawan), `S` (Uji Diri), `M` (Mute/Unmute), `R` (Rematch saat selesai).

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000) di browser.

## Skrip

```bash
npm run dev        # Server development
npm run build      # Build produksi
npm run start      # Jalankan hasil build
npm run typecheck  # Validasi TypeScript
```

## Tech Stack

- [Next.js 16](https://nextjs.org/) (App Router)
- React 19 & TypeScript
- Tailwind CSS v4
- Lucide React
- Web Audio API
