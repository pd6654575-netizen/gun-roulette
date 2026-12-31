# Gun Roulette

Game duel probabilitas silinder revolver bergaya **tabletop arcade** yang dibangun dengan **Next.js (App Router)**, **TypeScript**, dan **Tailwind CSS v4**.

## Menu Utama & Mode Permainan

1. **Play a Game**
   - **Vs Dealer** — Duel solo melawan AI (`Rookie`, `Sharp`, `High Roller`) dengan pilihan **3–6 HP**
   - **2–4 Player Lokal** — Pass & Play dalam 1 layar dengan nama pemain kustom dan **3–6 HP**
   - **Multiplayer Online** — Room berbasis kode 5 karakter (`/api/rooms`) untuk **2–4 pemain** dengan server authoritative (intel rahasia tidak bocor ke pemain lain)

> **Catatan Multiplayer Online:** Store room saat ini berjalan *in-memory* pada proses server Next.js, sehingga langsung siap dipakai lintas tab/browser pada satu server Node.js. Untuk deployment serverless multi-instance, hubungkan ke Redis atau database eksternal.

## Daftar Alat (8 Item)

Tiap ronde baru, semua pemain aktif menerima **2 alat acak** (maks. 8 slot: **4 sisi kiri & 4 sisi kanan**):

| Alat | Efek |
| --- | --- |
| **Pisau** | Memberikan `2× damage` pada tembakan LIVE berikutnya di giliran ini |
| **Kaca Pembesar** | Melihat diam-diam isi peluru saat ini |
| **Minum Soda** | Mengeluarkan peluru saat ini tanpa ditembakkan |
| **Sarung Tangan** | Mengambil 1 alat milik pemain lain *(tidak bisa mengambil Sarung Tangan)* |
| **Obat** | Menyembuhkan `+1 HP` |
| **Tuas** | Skip giliran pemain selanjutnya *(muncul saat 3–6 pemain)* |
| **Jam Saku** | Mengacak ulang isi peluru yang masih tersisa |
| **Walkie Talkie** | Mengetahui 1 isi peluru secara acak beserta urutan slotnya |

## Pintasan Keyboard

- `A` — Tembak target lawan
- `S` — Uji diri sendiri (`BLANK` → +1 giliran)
- `M` — Mute / Unmute efek suara Web Audio
- `R` — Rematch saat pertandingan selesai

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
