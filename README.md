# CerePresence V7.2 — Motion & Visual Refinement

Ekstrak ZIP langsung ke `C:\` sehingga folder akhirnya `C:\CerePresence`. Jika folder lama sudah ada, pindahkan/rename sebagai backup terlebih dahulu. Jangan menimpa folder yang masih memiliki perubahan lokal yang belum disimpan. Buka folder CerePresence di VS Code, bukan folder `public`.

## Tiga tombol utama

- `MULAI.cmd`: pilihan demo aman di http://127.0.0.1:5174 atau website lokal dengan Firebase asli di http://localhost:5173. Demo memakai konfigurasi simulasi dan tidak mengubah Firebase. Mode asli bisa mengubah data produksi. Tutup terminal atau Ctrl+C untuk menghentikan server.
- `TEST.cmd`: instal dependensi melalui `npm ci` jika paket yang diperlukan belum tersedia, jalankan unit test dan Firestore Rules Emulator (`demo-hadir-pkl`). Memerlukan Node.js 22, Java JDK 21, dan internet untuk unduhan awal. Jika ada kegagalan, keluar dengan kode 1.
- `DEPLOY.cmd`: jalankan TEST.cmd, periksa branch main dan remote asli, fetch untuk memastikan riwayat remote tidak mendahului/berbeda dari lokal, tampilkan status, minta konfirmasi, commit, push ke GitHub, lalu deploy Hosting. Tidak melakukan force push. Berhenti pada kegagalan. Jika push berhasil tetapi hosting gagal, commit tetap berada di GitHub.

## Persiapan pertama

Instal Node.js 22, Git for Windows dan JDK 21 (pastikan PATH tersedia). Jalankan TEST.cmd untuk menginstal dependensi. Login GitHub ketika diminta Git Credential Manager, dan login Firebase CLI melalui PowerShell di folder project:

```powershell
cd C:\CerePresence
npx.cmd firebase login
```

Gunakan akun yang memang mempunyai akses ke project Firebase `hadir-pkl-wira` dan repository GitHub asli. Setelah itu, DEPLOY.cmd dapat digunakan. Jika remote telah berubah sejak arsip sumber, integrasikan perubahan Git terlebih dahulu; script tidak melakukan pull/merge otomatis.

## Struktur dan batasan

- `public/`: seluruh aplikasi V7.2 dan aset web, satu-satunya folder yang dipublikasikan Firebase Hosting.
- `tests/`: unit test dan tes keamanan Firestore.
- `.git/`: riwayat dan konfigurasi repository asli dari CerePresence.zip, branch main, remote origin. Riwayat Git berasal dari snapshot V7.1 yang dikirim sebelumnya; perubahan V7.2 belum di-commit. Tidak termasuk konfigurasi GUI Git dan sample hooks yang tidak diperlukan.
- `package.json`, `package-lock.json`, konfigurasi Firebase, Rules, server lokal, dan preview berada di root project.
- `node_modules/`, cache Firebase, log dan backup tidak dibundel; dependensi dibuat ulang oleh npm ci. Tidak perlu folder project kedua atau installer overlay.
- `HOSTING.cmd` dan `PREVIEW.cmd` digabungkan fungsinya ke tiga tombol utama.

Hosting tetap `cerepresence.web.app` pada project `hadir-pkl-wira`. Deploy hanya Hosting, seperti script awal. Rules dan indexes tetap ada dan diuji lokal, tetapi tidak otomatis dipublikasikan. Tidak ada deploy atau push yang dilakukan saat membuat paket.

Unit test 32/32 lulus saat pengemasan. UI demo diuji di Chromium pada lebar 320, 390, 768, 1024, 1440, 1920 px untuk empat role, termasuk navigasi semua menu. Pengujian UI memakai source inline dan konfigurasi demo/mock, bukan koneksi Firebase produksi. Firestore Emulator, login Firebase produksi, eksekusi CMD Windows, serta push/deploy aktual belum diverifikasi. Lihat `QA-V7.2.txt`.

## Kebijakan waktu WIB
- Sampai 08:30:59: hadir (apabila hari kerja dan belum jam pulang). 08:31–09:59: terlambat, wajib alasan, status `lateReview: pending`. Hanya instruktur yang ditugaskan dapat menerima/menolak. Sementara tidak dihitung hadir; rekap menampilkan alfa sementara dan persentase memasukkannya pada penyebut. Persetujuan menjadi terlambat; penolakan menjadi alfa. Tidak ada pengubahan riwayat final lama.
- 10:00 atau jam pulang yang lebih awal: check-in ditutup. Jika belum presensi atau pengajuan izin/sakit, alfa otomatis direkonsiliasi oleh klien admin/siswa yang aktif dan online. Tanpa klien aktif tidak ada scheduler 24 jam; catatan hari lampau tetap dapat dilengkapi admin lewat fitur Catat alfa. Izin/sakit resmi tetap mengikuti alur lama.
- Siswa dengan presensi diterima hanya boleh check-out mulai jam pulang. Jeda 15 menit dan finalisasi otomatis lama dipertahankan. Pengajuan terlambat pending dan alfa final tidak dapat check-out.
- Waktu server adalah otoritas Rules. Tanggal/jam perangkat hanya untuk tampilan dan pengiriman status. Pengaturan jadwal perusahaan lama tetap tersimpan; batas efektif terlambat tetap 08:30, batas masuk efektif 10:00 atau jam pulang lebih awal.

## Desain dan admin
Navy #000080, White #FFFFFF, Maroon #800000; turunan netral untuk keterbacaan, status memakai warna semantik. Logo SVG/PNG asli tidak diubah. Hanya mode terang dan gelap, aksen lama diabaikan; Rules menolak aksen baru selain maroon. Font Segoe UI/system sans-serif, lebih ringkas, transisi halaman, loading awal dan indikator aktivitas, animasi login, navigasi momentum mobile dengan tekan-tahan-geser-lepas. Reduce Motion didukung.

Admin: menu Kelola akun > Lihat akun membuka halaman hanya baca, tanpa mengubah sesi pengguna. Presensi dan jurnal mengikuti periode yang dipilih, tugas mengikuti data tambahan yang dimuat, evaluasi sesuai data tersedia. Pengelolaan profil/konfigurasi lama tetap di menu terpisah. Tidak ada akses impersonasi. Fitur bisnis template 12 kolom dan modul lama dipertahankan.


## Pembaruan dari V7.1 yang sudah terpasang
Jika folder C:\CerePresence sudah digunakan (terutama jika sudah commit/push atau ada perubahan lokal), jangan mengganti `.git` dengan snapshot ZIP ini. Backup project terlebih dahulu. Untuk pembaruan visual saja, salin tiga file berikut dari folder `public` di ZIP ke `C:\CerePresence\public` setelah memastikan file lokal V7.1 tidak berisi modifikasi lain yang perlu dipertahankan:

- `index.html`
- `motion.js`
- `refinement.css` (baru)

`MULAI.cmd` hanya berubah label versi dan boleh disalin opsional. `TEST.cmd`, `DEPLOY.cmd`, Firebase config, Rules, indexes, app.js, store, dan semua tes tetap sama dengan V7.1. Setelah menyalin, jalankan MULAI.cmd (demo), TEST.cmd, lalu DEPLOY.cmd bila semua lulus.

V7.2 memakai Web Animations API dan IntersectionObserver untuk reveal lokal, menggantikan pemuatan GSAP/Lenis dari CDN pada motion.js. Scroll tetap native; drag carousel dan bottom bar yang ada tetap bekerja. Efek ripple tidak membatalkan event. Preferensi reduced motion mematikan animasi tambahan.
