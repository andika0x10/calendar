# Personal Calendar

Kalender pribadi bergaya **Pure White Canvas & Architectural Typography** (`Schibsted Grotesk` + `Plus Jakarta Sans`) yang berjalan penuh di Cloudflare Edge.

## Stack Teknologi

- **Frontend & SSR**: React Router Framework Mode + Tailwind CSS v4
- **Database**: Cloudflare D1 + Prisma ORM (`@prisma/adapter-d1`)
- **Real-Time Sync & Precision Alarms**: Cloudflare Durable Objects (`UserCalendarDO` — SQLite storage + WebSocket Hibernation + Alarms API)
- **Background Jobs**: Cloudflare Cron Triggers (evaluasi `RRULE` per jam & ringkasan pagi harian 05:00 WIB)
- **Email Reminder (Gratis)**: Resend Free Tier REST API

## Menjalankan Secara Lokal

1. Salin `.dev.vars.example` menjadi `.dev.vars` lalu isi `OWNER_EMAIL` dan `RESEND_API_KEY` (opsional untuk uji coba email; biarkan `OWNER_PASSWORD=""` jika ingin akses lokal tanpa login):
   ```powershell
   Copy-Item .dev.vars.example .dev.vars
   ```
2. Generate Prisma Client dan terapkan migrasi D1 lokal:
   ```powershell
   npx prisma generate
   npx wrangler d1 migrations apply personal-calendar-db --local
   ```
3. Jalankan dev server:
   ```powershell
   npm run dev
   ```

## Deploy ke Cloudflare Workers (Produksi)

1. Buat database Cloudflare D1 dan salin `database_id` ke `wrangler.jsonc`:
   ```powershell
   npx wrangler d1 create personal-calendar-db
   ```
2. Terapkan migrasi SQL ke D1 remote:
   ```powershell
   npx wrangler d1 migrations apply personal-calendar-db --remote
   ```
3. Setel secrets produksi:
   ```powershell
   npx wrangler secret put OWNER_PASSWORD
   npx wrangler secret put OWNER_EMAIL
   npx wrangler secret put RESEND_API_KEY
   ```
4. Build & deploy:
   ```powershell
   npm run deploy
   ```

## Pintasan Keyboard

- `C` — Buat jadwal baru
- `Cmd/Ctrl + K` atau `/` — Command Bar & Quick Add (*contoh:* `"Lari pagi besok 06:00 - 07:00"`)
- `T` — Lompat ke Hari Ini
- `D` / `W` / `M` / `A` / `Y` — Ganti tampilan (Hari, Minggu, Bulan, Agenda, Tahun)
- `←` / `→` atau `K` / `J` — Periode sebelumnya / berikutnya
- `[` — Buka/tutup panel samping
