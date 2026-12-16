# CerePresence V7 — satu folder

Sumber: Projects 1/pkl-online (V6), bukan backup versi lama. Hotfix jurnal diterapkan secara terbatas tanpa menimpa Rules V6. Konfigurasi Firebase asli dipertahankan. Tidak ada perubahan data cloud.

## Cara membuka
Ekstrak ZIP, buka folder CerePresence di VS Code. Instal Node.js 22 jika belum tersedia. Klik MULAI.cmd atau jalankan `npm run dev`, lalu buka http://localhost:5173. Login menggunakan Firebase asli; jangan membuat data uji pada produksi.

## Struktur
- public/: aplikasi web dan aset; dipisahkan agar file konfigurasi dan tes tidak ikut dipublikasikan.
- tests/: unit test dan tes keamanan.
- File konfigurasi, server dan panduan berada langsung di folder utama.
- Tidak ada backup, overlay, node_modules, log, Git history atau backend lama dalam ZIP.

## Pengujian dan deploy
Jalankan `npm ci`, `npm test`, dan `npm run test:rules` (memerlukan Java dan Firebase Emulator). Jangan deploy jika tes gagal. Setelah review perubahan dan login Firebase CLI, target yang dipertahankan adalah `cerepresence.web.app` pada project `hadir-pkl-wira`: `npx firebase deploy --only "firestore:rules,firestore:indexes,hosting:baru" --project hadir-pkl-wira`. Tidak ada deploy otomatis. Jangan hapus data atau site lama. Jika menggunakan Git, integrasikan perubahan ke repository yang sudah ada setelah review; ZIP ini tidak menyertakan riwayat Git.

## Kebijakan waktu WIB
- Sampai 08:30:59: hadir (apabila hari kerja dan belum jam pulang). 08:31–09:59: terlambat, wajib alasan, status `lateReview: pending`. Hanya instruktur yang ditugaskan dapat menerima/menolak. Sementara tidak dihitung hadir; rekap menampilkan alfa sementara dan persentase memasukkannya pada penyebut. Persetujuan menjadi terlambat; penolakan menjadi alfa. Tidak ada pengubahan riwayat final lama.
- 10:00 atau jam pulang yang lebih awal: check-in ditutup. Jika belum presensi atau pengajuan izin/sakit, alfa otomatis direkonsiliasi oleh klien admin/siswa yang aktif dan online. Tanpa klien aktif tidak ada scheduler 24 jam; catatan hari lampau tetap dapat dilengkapi admin lewat fitur Catat alfa. Izin/sakit resmi tetap mengikuti alur lama.
- Siswa dengan presensi diterima hanya boleh check-out mulai jam pulang. Jeda 15 menit dan finalisasi otomatis lama dipertahankan. Pengajuan terlambat pending dan alfa final tidak dapat check-out.
- Waktu server adalah otoritas Rules. Tanggal/jam perangkat hanya untuk tampilan dan pengiriman status. Pengaturan jadwal perusahaan lama tetap tersimpan; batas efektif terlambat tetap 08:30, batas masuk efektif 10:00 atau jam pulang lebih awal.

## Desain dan admin
Navy #000080, White #FFFFFF, Maroon #800000; turunan netral untuk keterbacaan, status memakai warna semantik. Logo SVG/PNG asli tidak diubah. Hanya mode terang dan gelap, aksen lama diabaikan; Rules menolak aksen baru selain maroon. Font Segoe UI/system sans-serif, lebih ringkas, transisi halaman, loading awal dan indikator aktivitas, animasi login, navigasi momentum mobile dengan tekan-tahan-geser-lepas. Reduce Motion didukung.

Admin: menu Kelola akun > Lihat akun membuka halaman hanya baca, tanpa mengubah sesi pengguna. Presensi dan jurnal mengikuti periode yang dipilih, tugas mengikuti data tambahan yang dimuat, evaluasi sesuai data tersedia. Pengelolaan profil/konfigurasi lama tetap di menu terpisah. Tidak ada akses impersonasi. Fitur bisnis template 12 kolom dan modul lama dipertahankan.

## Verifikasi paket
32 unit test lulus. Tes Rules dan login Firebase asli belum diverifikasi.

## GitHub
Repository tujuan: https://github.com/SwanWira088/hadir-pkl-online.git. Clone repository asli, salin isi paket ke root setelah backup dan review, lalu gunakan git status, git add -A, git diff --cached, git commit dan git push. Jangan force push. Hapus folder lama hanya setelah memastikan bukan bagian deployment atau workflow yang masih diperlukan. Repository tidak dapat diakses dari lingkungan pengerjaan; belum dibandingkan atau diubah.

## CerePresence Update — tampilan

Paket ini mempertahankan Firebase, Rules, penyimpanan, presensi dan logo dari arsip sumber. Perubahan: CSS solid, palet, layout login, skeleton, toast, dan motion.js. GSAP 3.13.0, ScrollTrigger dan Lenis 1.3.11 dimuat opsional melalui jsDelivr; jika gagal, animasi native dan scroll biasa digunakan. Tidak perlu menjalankan npm install tambahan untuk animasi. Pengujian CDN dan browser belum berhasil karena pembatasan lingkungan. Unit test 32/32 lulus; semua JS lulus node --check. Jangan deploy Rules atau indexes untuk update visual ini.

Windows PowerShell: `npm.cmd ci`, `npm.cmd test`, `npm.cmd run dev`. Buka localhost:5173. Gunakan repository lokal yang sudah tersambung, periksa `git status`, `git diff`, commit dan push. Deploy hosting saja: `npx.cmd firebase deploy --only hosting:baru --project hadir-pkl-wira`.
