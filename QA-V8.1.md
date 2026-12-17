# CerePresence V8.1 — Laporan Pengujian

Dasar: source penuh paket CerePresence V8 Studio dan pemeriksaan repository `SwanWira088/hadir-pkl-online` (branch main, commit `199f394bb14fa16781264458c928b0e78922760f` pada 17 Desember 2026).

## Cakupan perubahan
- `public/motion.js`: sistem animasi native untuk elemen baru, feedback tap/hover/keyboard, dialog, filter, animasi ring/bar, gestur swipe horizontal pada area konten, partikel dekoratif rendah intensitas tanpa mengikuti pointer.
- `public/tactile.css` (baru): micro-interactions, tata jarak, visual dropdown asli, focus-visible, pilihan responsif, dukungan reduced motion.
- `public/index.html`: memuat stylesheet dan JS baru dengan nomor versi cache 8.1, label V8.1.
- Tidak mengubah `public/app.js`, `workspace.js`, `store.js`, `firebase-store.js`, `firestore.rules`, `firebase.json`, ataupun tests.

## Unit test
- Node 22: `node --test tests/core.test.js tests/expansion.test.js`.
- Lulus: 34/34, gagal 0.
- `node --check public/motion.js`: lulus.

## QA browser
Pengujian Chromium headless dengan source HTML/CSS/JS asli; modul dimuat secara inline menggunakan blob URL karena navigasi HTTP lokal ditolak kebijakan browser di lingkungan QA. Konfigurasi Firebase diganti demo/mock; Firestore produksi tidak diakses.
- Empat peran: siswa, pembimbing, instruktur, admin.
- Enam lebar layar: 320, 390, 768, 1024, 1440, 1920 px.
- Total: 24/24 kombinasi lulus, menavigasi semua menu tiap peran (tanpa pageerror, dokumen tanpa horizontal overflow).
- Setelah pergantian submenu, 12 animasi Web Animations API terdeteksi aktif.
- Gestur drag horizontal di kanvas konten pada 390px dan 1440px: Beranda -> Presensi berhasil.
- Canvas particle muncul sebanyak satu pada halaman kerja di kedua ukuran.
- Dalam preferensi reduced-motion, 0 animasi aktif setelah masuk dashboard.
- Tangkapan layar nyata untuk login, beranda desktop dan mobile. GIF menyimpan frame dari browser ketika hover, navigasi, dan drag.

## Batasan QA
- Belum diuji dengan akun Firebase produksi, Safari pada iPhone, Firestore Emulator, touch hardware nyata, GPU laptop spek rendah, atau Windows CMD asli.
- Demo tidak mengubah catatan pengguna. Interaksi UI tidak mengubah rules atau izin backend.
- Pada ponsel, gestur horizontal berlaku hanya pada ruang konten yang tidak berisi tombol, input, tabel, carousel, atau komponen gesture tersendiri agar fungsi utamanya tetap aman.
- Efek terinspirasi desain iOS; bukan library/implementasi resmi Apple.
- Tidak ada push maupun hosting deployment oleh paket ini.
