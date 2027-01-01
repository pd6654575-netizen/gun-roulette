# Gun Roulette — Multiplayer Online (Non-NPC)

Game duel probabilitas silinder revolver bergaya **tabletop arcade** untuk **2–6 pemain asli** tanpa NPC/bot, dibangun dengan **Next.js (App Router)**, **TypeScript**, dan **Tailwind CSS v4**.

## Fitur Utama

- **Tur Singkat (`pojok kanan atas`)** sebelum `PLAY A GAME`: 5 langkah visual menjelaskan tujuan, aksi, 8 alat, mode online/lokal, dan latihan.
- **Mode Latihan (Interaktif)**: panduan langsung 5 langkah melawan *Target Latihan* (`Kaca Pembesar` → `Uji Diri` → `Pisau` → `Tembak Lawan` → `Obat`).
- **Mode Teamers (Co-op 2–6 Pemain vs Dealer)**: pilih **HP Team** (`3–6 HP`) dan level Dealer (`Mudah`/`Sedang`/`Sulit`). Dealer mendapat **HP tambahan `+2/+3/+4/+5/+6`** sesuai jumlah pemain (`2–6P`) + **1 alat acak/ronde**. Setiap anggota tim bergiliran dengan Dealer (`P1 → Dealer → P2 → Dealer → ...`) dan seluruh tim berbagi **HP Team** bersama.
- **Latihan vs Dealer**: duel solo melawan AI (`Mudah`, `Sedang`, `Sulit`, `3–6 HP`) untuk latihan sebelum bermain online.
- **Multiplayer Online (100% Non-NPC, Real-Time SSE + Fallback Polling)**
  - **Lobi Room Terbuka** (`GET /api/rooms`) — lihat & gabung room publik yang sedang menunggu
  - **Buat Room Publik / Privat** untuk **2–6 pemain** dan **3–6 HP**
  - **Kode Room & Link Undangan** (`/?room=ABCDE`) sekali klik
  - **Sistem Siap (`Ready`), Keluar Room, & Kick** oleh host
  - **Obrolan Meja** (*quick phrases* & pesan singkat real-time)
  - **Reconnect Otomatis** saat tab di-refresh (`sessionStorage`)
  - **Server Authoritative** — urutan peluru & intel rahasia (*Kaca Pembesar* / *Walkie Talkie*) tidak pernah bocor ke pemain lain
- **2–6 Player Lokal (Pass & Play)** dalam 1 layar dengan nama kustom.
- **8 Slot Alat Simetris** (`4` sisi kiri `1–4` & `4` sisi kanan `5–8`).
- **Mobile PWA (Android & iOS)**:
  - Manifest (`manifest.webmanifest`), ikon PNG `192×192`, `512×512`, `maskable`, & `apple-touch-icon` `180×180`
  - Service Worker (`public/sw.js`) dengan halaman fallback offline (`public/offline.html`) — `/api/**` tetap *network-only* agar multiplayer real-time tidak pernah ter-cache
  - Banner ajakan **Install / Tambah ke Layar Utama** otomatis untuk Android Chrome & iOS Safari, safe-area inset notch, dan `overscroll-behavior-y: none`
- **Efek Suara Web Audio**: bunyi tembakan peluru asli (`live`), bunyi peluru kosong (`blank`), bunyi mengeluarkan peluru asli/kosong via Minum Soda (`ejectLive` / `ejectBlank`), klik UI mekanis, dan konfirmasi mulai.

> **Backend Online:** Penyimpanan room multiplayer online terhubung ke **Neon Lakebase Postgres** (`DATABASE_URL` pooled) dengan transaksi `SELECT ... FOR UPDATE`, sinkronisasi SSE + pemeriksaan versi lintas instance Vercel. Jika `DATABASE_URL` tidak diisi, aplikasi otomatis memakai *in-memory fallback* untuk development offline. Skema SQL tersimpan di `sql/001_game_rooms.sql`.

## Daftar Alat (9 Item)

| Alat | Efek |
| --- | --- |
| **Pisau** | Memberikan `2× damage` pada tembakan LIVE berikutnya *(tidak bisa ditimpa 2× selama masih aktif)* |
| **Kaca Pembesar** | Melihat diam-diam isi peluru saat ini |
| **Minum Soda** | Mengeluarkan peluru saat ini tanpa ditembakkan |
| **Sarung Tangan** | Mengambil 1 alat milik pemain lain *(tidak bisa mengambil Sarung Tangan)* |
| **Obat** | Menyembuhkan `+1 HP` |
| **Tuas** | Skip giliran pemain selanjutnya *(aktif saat 3–6 pemain)* |
| **Jam Saku** | Mengacak ulang isi peluru yang masih tersisa |
| **Walkie Talkie** | Mengetahui 1 isi peluru secara acak beserta urutan slotnya |
| **Borgol** | Mengunci 1 pemain lain sehingga melewatkan 1 giliran berikutnya *(peluang muncul 10% per item)* |

## Pintasan Keyboard

- `A` — Tembak target lawan
- `S` — Uji diri sendiri (`BLANK` → +1 giliran)
- `M` — Mute / Unmute efek suara
- `R` — Rematch saat pertandingan selesai

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000) di browser (atau gunakan alamat LAN yang ditampilkan di terminal untuk main bareng dari HP/laptop lain di Wi-Fi yang sama).
