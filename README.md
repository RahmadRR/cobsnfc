# NFC & QR untuk merchant (uji coba)

Satu kartu = satu **token** 8 karakter. Chip NFC dan QR berisi **alamat yang sama**:

| Alamat | Hasil |
|---|---|
| `/<token>` | Halaman merchant (menu, WiFi, promo, sosmed, tombol ulasan Google). Dibuka lewat tap NFC maupun scan QR |
| `/<token>/admin` | Dashboard merchant (perlu login) |
| `/<token>?r=1` | Langsung ke form ulasan Google (tombol ulasan di halaman publik memakai ini, dan bisa dipakai untuk QR/stiker khusus ulasan) |
| `/<token>` atau `/<token>/admin`, kartu belum diklaim | Form klaim (kode klaim + akun merchant) |
| `/admin` | Dashboard admin (password dari `ADMIN_PASSWORD`) |

Karena alamat chip dan QR sama, server tidak bisa membedakan tap NFC dari scan QR. Statistik yang tersedia:
**kunjungan halaman** (NFC dan QR digabung) dan **klik tombol ulasan Google**.

Dashboard:
- **Admin**: buat token, lihat/unduh QR, hubungkan kartu ke merchant, buat dan reset akun merchant,
  lihat tabel database, unduh CSV dan backup JSON.
- **Merchant**: grafik rating Google dan kunjungan, profil dan promosi, menu, WiFi, ganti password.
  Satu merchant bisa punya beberapa kartu. Dashboard bisa dibuka lewat `/<token>/admin` dari kartu mana pun miliknya.
  Merchant hanya bisa login lewat alamat kartunya sendiri (akun lain ditolak), jadi merchant harus punya minimal satu kartu.

## Jalankan di komputer (Windows)

Butuh Node.js 20 atau lebih baru.

```powershell
npm install
npm run dev
```

Buka http://localhost:3000/admin (password default lokal: `admin`).

1. **Merchant** → buat akun (catat password yang tampil, hanya muncul sekali).
2. **Kartu & QR** → buat token, buka detail kartu, hubungkan ke merchant (atau uji form klaim dari `/<token>`).
3. Buka `/<token>/admin`, login, isi Profil, Menu, dan **Place ID Google**.
4. Di detail merchant (admin) klik **Buat data contoh 30 hari** untuk melihat grafik tanpa API key.

Uji dari HP: jalankan dengan IP komputer, misalnya
`$env:BASE_URL="http://192.168.1.5:3000"; npm run dev`. QR dan URL chip memakai BASE_URL itu.

## Rating Google

- Diambil lewat **Places API (New)**: set `GOOGLE_PLACES_API_KEY` dan isi Place ID merchant.
- Server menyimpan snapshot rating dan jumlah ulasan, jadi grafik "dari waktu ke waktu" tersusun dari snapshot itu
  (diambil saat dashboard dibuka jika data lebih tua dari 10 menit, dan tiap 30 menit selama server hidup).
- Google hanya mengirim rating rata-rata, jumlah ulasan, dan maksimal 5 ulasan terbaru. **Sebaran per bintang
  (berapa ulasan bintang 1-5) tidak tersedia** dari API ini. Untuk itu perlu Google Business Profile API
  dengan izin OAuth dari pemilik usaha.
- Place API berbayar per permintaan di atas kuota gratis bulanan. Cek halaman harga Google Maps Platform dan
  pasang batas anggaran di Google Cloud.

## Deploy gratis (Render + Turso)

Hosting gratis Render punya disk sementara: file di server hilang saat restart, deploy ulang, atau saat server
tidur. Karena itu database ditaruh di **Turso** (SQLite hosted, ada paket gratis).

1. **Turso**: daftar, buat database, ambil URL (`libsql://...`) dan token. Via CLI:
   `turso db create nfc` → `turso db show nfc --url` → `turso db tokens create nfc`.
2. **GitHub**: unggah folder ini ke repo (file `.env` dan `data/` sudah di-ignore).
3. **Render**: New → *Blueprint* → pilih repo. `render.yaml` sudah menyiapkan paket free. Isi:
   - `ADMIN_PASSWORD` (wajib, password kuat)
   - `BASE_URL` = alamat Render Anda, misal `https://nfc-redirect.onrender.com`
   - `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`
   - `GOOGLE_PLACES_API_KEY` (opsional)
4. Buka `https://.../admin`, login, buat merchant dan token.

Batasan paket gratis Render: server tidur setelah 15 menit tanpa trafik dan butuh sekitar 1 menit untuk bangun
(tap pertama terasa lambat), serta ada batas jam instance per bulan. Cocok untuk uji coba, bukan produksi.
Server tidur juga menghentikan pengambilan rating terjadwal. Data tetap diperbarui saat dashboard dibuka.

**Putuskan domain final sebelum menulis chip dan mencetak QR.** `onrender.com` hanya untuk uji coba. Alamat di
chip dan QR tidak bisa diubah setelah dicetak, jadi untuk produksi pakai domain sendiri.

## Keamanan yang sudah ada

- Password di-hash (scrypt), sesi memakai cookie bertanda tangan (HttpOnly, SameSite=Lax, Secure di https).
- Pembatasan percobaan login admin, login merchant, dan klaim kartu (5 kali per 10 menit).
- Permintaan POST dari asal lain ditolak. Semua teks pengguna di-escape. Tautan hanya `http`/`https`.
- Hash password tidak pernah tampil atau diekspor.

Yang perlu Anda ketahui: password WiFi tampil di halaman publik (setelah tombol "Tampilkan password") dan
kodenya ada di HTML, jadi siapa pun yang tahu token bisa membacanya. Rate limit berada di memori server.
Tidak ada fitur lupa password, admin yang me-reset.

## Struktur

| Folder/File | Isi |
|---|---|
| `src/server.ts` | Server dan pemilihan rute |
| `src/routes/` | `public.ts` (NFC, QR, klaim), `merchant.ts`, `admin.ts` |
| `src/views/` | Halaman HTML dan skrip grafik |
| `src/repo.ts`, `src/db.ts` | Query dan skema database (SQLite/Turso) |
| `src/google.ts`, `src/stats.ts` | Pengambilan rating Google, data demo, statistik |
