# CerePresence V3 — Ruang kerja PKL

Website HTML, CSS dan JavaScript murni. Project Firebase tetap `hadir-pkl-wira`. UI baru menggunakan tema hitam putih default, warna aksen per akun, mode gelap, navigasi horizontal dan dock HP, typewriter ringan, dan ruang instruktur perusahaan.

## Peta kode untuk pengembang

- `public/index.html` — HTML utama, template login, kerangka dashboard, form akun, tema dan evaluasi. Ubah susunan atau tulisan di sini. Elemen dinamis memakai `data-slot`.
- `public/style.css` — semua desain, variabel warna di awal, ukuran layar, animasi. Tidak perlu framework CSS.
- `public/app.js` — navigasi, halaman dengan data dinamis (presensi/jurnal/rekap), event tombol dan form.
- `public/workspace.js` — mengisi template HTML, typewriter dan kartu evaluasi.
- `public/theme.js` — validasi warna, kontras, penerapan variabel tema.
- `public/ui.js` — ikon SVG, kalender, statistik, komponen lama.
- `public/core.js` — tanggal WIB, perhitungan status, validasi dasar.
- `public/firebase-store.js` — adapter Auth, Firestore, Cloud Functions.
- `public/store.js` — demo lokal saja; tidak membuat akun Auth nyata.
- `functions/index.js` — API server `manageAccount`, `instructorWorkspace`, `saveEvaluation`.
- `functions/validation.js` — validasi input dan hak siswa binaan.
- `firestore.rules` — akses client, tema privat, evaluasi read-only; semua mutasi akun/penilaian via server.

Tidak ada React/Vue, bundler, Tailwind, atau library animasi tambahan. Firebase SDK tetap digunakan.

## Uji lokal dan deployment

Baca `UPDATE-V3.md` terlebih dahulu. Jangan salin konfigurasi Firebase kosong dari paket lama. Jangan aktifkan data nyata sebelum uji emulator dan smoke test selesai. Cloud Functions memerlukan Blaze untuk deploy; demo lokal tidak memerlukan billing.

## Desain akses

Admin dapat membuat, mengedit, menonaktifkan dan menghapus akun siswa, pembimbing dan instruktur. Admin lain/akun admin sendiri dilindungi, dan admin awal dipertahankan. Akun terhapus tidak dapat login; profil riwayat tetap menyimpan atribusi nama/kelas, bukan password/email. Penghapusan data akademik bukan bagian dari tombol Hapus akun.

Instruktur hanya menerima data siswa aktif yang memiliki `instrukturUid` sama dengan UID-nya. Maksimal 30 penempatan pada versi ini. Data bulan dipanggil melalui fungsi server dan dimuat ulang setiap 60 detik ketika tab terlihat, atau secara manual. Instruktur tidak bisa menyetujui jurnal sekolah, mengubah presensi, atau mengakses foto dan keterangan pribadi siswa. Evaluasi bulanan dan target pembinaan dapat dilihat siswa terkait, pembimbing sekolah, dan admin. Tema disimpan per UID dalam `preferences`.

## Batasan pengujian

Unit test dan uji antarmuka Chromium dengan penyimpanan simulasi di memori sudah lulus. Firebase Cloud Functions/Rules Emulator dan Firebase produksi belum dijalankan dari lingkungan penyusunan. Jalankan semua tes lokal di panduan. File `package.json` dan `package-lock.json` root tidak diubah agar kompatibilitas versi lama terjaga; V3 merupakan versi pembaruan aplikasi.
