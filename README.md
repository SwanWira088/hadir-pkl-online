# Hadir. — Sistem Absensi PKL Online

Proyek web independen untuk Wira, berdasarkan dokumen **Laporan Perancangan Proyek PKL — Sistem Absensi PKL Online**, November 2026 (16 halaman). Seluruh modul digabung dalam satu repository; pembagian lima divisi tidak digunakan. Tiga peran pengguna tetap ada agar alur presensi, persetujuan, dan administrasi dapat diuji.

## Mulai dalam 2 menit (tanpa Firebase)

1. Ekstrak ZIP ke folder baru, misalnya `C:\Users\User\Documents\hadir-pkl-online`. Jangan ekstrak di dalam `swansic`.
2. Buka `Hadir-PKL-Demo.html` (klik ganda). Pilih **Masuk sebagai Siswa**, **Pembimbing**, atau **Admin**. Data contoh disimpan di browser jika penyimpanan lokal diizinkan. Demo tidak memakai Firebase dan bukan bukti presensi resmi.
3. Untuk mengedit proyek, buka folder yang memiliki `package.json` dan `public` di VS Code (File > Open Folder), lalu Terminal > New Terminal.
4. Pastikan Node.js tersedia dengan `node -v`. Jalankan `npm run dev` dan buka `http://localhost:5173`. Tidak perlu `npm install` untuk server lokal atau tes logika. Server hanya mendengarkan localhost.
5. Baca [PANDUAN.md](PANDUAN.md) untuk konfigurasi Firebase, akun pertama, pengujian, deployment, GitHub, dan penggunaan.

## Isi proyek

```
public/
  index.html           kerangka HTML5
  style.css            desain responsif, sidebar, navigasi HP, cetak
  icon.svg             identitas Hadir.
  core.js              waktu WIB, kalender, validasi, rekap
  store.js             penyimpanan simulasi lokal
  firebase-config.js   konfigurasi web Firebase (isi sendiri)
  firebase-store.js    Firebase Auth, Firestore, transaksi, listener real-time
  app.js               UI, form, persetujuan, dashboard, rekap, ekspor
firestore.rules        aturan akses dan validasi server
firestore.indexes.json indeks kueri bulanan
firebase.json          konfigurasi Hosting/Emulator
server.mjs             server lokal tanpa dependency tambahan
package.json           perintah dev/test dan dependency emulator
make-demo.mjs          pembuat satu file HTML demo
Hadir-PKL-Demo.html     demo mandiri (bukan versi produksi)
tests/                 tes logika + tes aturan emulator
PANDUAN.md             panduan awal hingga publikasi
PENGUJIAN.md           hasil nyata dan daftar uji lanjutan
LAPORAN-TEKNIS.md      dokumentasi proyek gabungan
```

## Pengujian cepat

```powershell
npm test
npm run dev
```

Hasil authoring: 6 tes logika Node lulus, uji browser mode demo lulus untuk check-in, check-out, jurnal, persetujuan, CSV, akun, pengaturan, dan lebar 390 px. Firebase online, Rules Emulator, deploy, autentikasi sungguhan, dan jsPDF CDN belum diuji di lingkungan authoring. Jangan gunakan data riil sebelum checklist pengujian selesai.

## Keputusan desain

- Tidak ada pendaftaran publik di UI. Admin membuat akun Auth dari console dan menautkan UID ke profil. Tanpa profil aktif, akses aplikasi ditolak. Aplikasi web biasa tidak otomatis mencegah seseorang membuat akun Auth lewat API publik; aturan Firestore memastikan akun tanpa profil tidak dapat membaca data.
- Presensi resmi membutuhkan konfirmasi server. Tidak mengantre presensi offline dengan timestamp perangkat; jika koneksi gagal, coba lagi atau dokumentasikan secara manual melalui pembimbing. Cache Firestore di memori, bukan IndexedDB, agar data pribadi tidak tertinggal pada perangkat bersama. Form jurnal yang sedang terbuka tidak hilang saat error; belum ada sinkronisasi draft offline lintas perangkat.
- Status hadir/terlambat diusulkan klien dan diverifikasi berdasarkan WIB dari `request.time`; jika jam perangkat berbeda atau melewati ambang ketika transaksi berlangsung, permintaan ditolak, bukan dimanipulasi. Presensi yang gagal harus diulang.
- Grafik memakai CSS agar dapat dirender tanpa pustaka tambahan. PDF menggunakan jsPDF melalui CDN ketika dapat dimuat; tombol Cetak/PDF foto menggunakan cetak browser. Tidak ada server sendiri untuk versi produksi.
- Tidak ada GPS, QR, banyak sekolah, notifikasi, atau backup otomatis. Semua itu adalah usulan pengembangan lanjutan pada sumber PDF, bukan fitur inti.
- Jadwal demo hanyalah contoh. Admin wajib mengatur periode dan hari kerja yang sebenarnya sebelum digunakan.
