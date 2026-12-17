# CerePresence V8.0 — Studio

Paket lengkap dari arsip CerePresence.rar, commit sumber `8195fb471f3d7a2fb61e98d3f9de396875698d1c`. Satu folder `CerePresence`. Tidak ada push atau deploy saat pengemasan.

## Instalasi aman untuk folder yang sudah terpasang

Jangan menimpa `.git` lokal. Simpan ZIP di lokasi unduhan, lalu jalankan PowerShell dari folder project (sesuaikan lokasi ZIP bila berbeda):

```powershell
cd C:\CerePresence
$zip = Join-Path $env:USERPROFILE 'Downloads\CerePresence-V8-Studio.zip'
$stage = Join-Path $PWD ('backup-v8\staging-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
Expand-Archive -LiteralPath $zip -DestinationPath $stage
node (Join-Path $stage 'CerePresence\backup-v8\pasang.cjs')
```

Installer memeriksa branch main, HEAD, status Git bersih, hash sumber dan file lokal. Hanya file V8 disalin; backup otomatis berada di `backup-v8/rollback-*`, di dalam project dan diabaikan Git oleh aturan `*backup*/` yang sudah ada. Jika pemeriksaan gagal, jangan paksa atau reset hard. Kirim pesan error dan `git status`. Folder staging boleh dihapus setelah berhasil (jangan hapus rollback sebelum verifikasi). Untuk instalasi baru saja, ekstrak ZIP langsung ke C:\ sehingga terbentuk C:\CerePresence; snapshot .git dari arsip disertakan, bukan riwayat live yang mungkin berubah.

## Launcher

- `MULAI.cmd`: mode 1 demo lokal http://127.0.0.1:5174, mode 2 Firebase asli http://localhost:5173. Demo tidak mengakses Firebase produksi.
- `TEST.cmd`: unit test dan Firestore Rules Emulator project demo-hadir-pkl; npm ci jika dependensi belum tersedia. Node.js 22, Git, JDK 21 dan internet untuk dependensi awal.
- `DEPLOY.cmd`: tes, fetch, pemeriksaan ancestry, konfirmasi, commit, push, Hosting. Tidak force push, tidak otomatis deploy Rules/indexes.
- `HOSTING.cmd`: file tambahan dari arsip pengguna, dipertahankan. Gunakan DEPLOY.cmd untuk alur rilis lengkap.

Hosting tetap https://cerepresence.web.app, project hadir-pkl-wira, target baru. Jika diperlukan, login CLI `npx.cmd firebase login`. `node_modules`, cache, log dan GUI Git tidak dibundel; dependensi dibuat ulang oleh TEST.cmd. Seluruh source dan konfigurasi inti tetap tersedia.

## Tema dan motion

Tiga mode: Terang (putih), Gelap (burgundy black), Identitas (deep ink navy). Pilihan login disimpan pada browser/perangkat dan dipakai setelah masuk. Jika belum ada pilihan perangkat, preferensi akun lama digunakan. Pada halaman Tema, Terang/Gelap juga disimpan melalui skema akun lama; Identitas hanya perangkat agar Firestore Rules tidak perlu diubah. Pilihan perangkat diprioritaskan. Mode demo dan produksi memiliki origin berbeda, sehingga preferensi perangkatnya terpisah. Tidak ada penyimpanan password/token baru.

Motion lokal: reveal bertahap, spring-like press, pulse, ring progress, dialog, native dock, grain PNG, partikel dekoratif terbatas. Tidak ada pointer spotlight, GSAP/Lenis baru, atau scroll hijacking. Native dropdown dapat memakai customizable select pada Chromium yang mendukung; browser lain menggunakan picker bawaan. Reduced motion mematikan animasi tambahan. Ini interpretasi web terinspirasi iOS, bukan API Liquid Glass asli. Firebase dan ekspor PDF masih memakai dependensi eksternal yang sudah ada sebelumnya.

## Pengujian

Lihat `QA-V8.txt`. UI diuji menggunakan Chromium dengan HTML/CSS/JS aktual yang di-inline ke harness, data demo/mock, bukan Firebase produksi. Pengujian ini tidak membuktikan login live, PWA instalasi, emulator Rules, perangkat iOS asli, atau deployment aktual. Jalankan TEST.cmd dan uji mode demo sebelum deploy.

## Kebijakan waktu WIB
- Sampai 08:30:59: hadir (apabila hari kerja dan belum jam pulang). 08:31–09:59: terlambat, wajib alasan, status `lateReview: pending`. Hanya instruktur yang ditugaskan dapat menerima/menolak. Sementara tidak dihitung hadir; rekap menampilkan alfa sementara dan persentase memasukkannya pada penyebut. Persetujuan menjadi terlambat; penolakan menjadi alfa. Tidak ada pengubahan riwayat final lama.
- 10:00 atau jam pulang yang lebih awal: check-in ditutup. Jika belum presensi atau pengajuan izin/sakit, alfa otomatis direkonsiliasi oleh klien admin/siswa yang aktif dan online. Tanpa klien aktif tidak ada scheduler 24 jam; catatan hari lampau tetap dapat dilengkapi admin lewat fitur Catat alfa. Izin/sakit resmi tetap mengikuti alur lama.
- Siswa dengan presensi diterima hanya boleh check-out mulai jam pulang. Jeda 15 menit dan finalisasi otomatis lama dipertahankan. Pengajuan terlambat pending dan alfa final tidak dapat check-out.
- Waktu server adalah otoritas Rules. Tanggal/jam perangkat hanya untuk tampilan dan pengiriman status. Pengaturan jadwal perusahaan lama tetap tersimpan; batas efektif terlambat tetap 08:30, batas masuk efektif 10:00 atau jam pulang lebih awal.

## Desain dan admin
Navy #000080, White #FFFFFF, Maroon #800000; turunan netral untuk keterbacaan, status memakai warna semantik. Logo SVG/PNG asli tidak diubah. Hanya mode terang dan gelap, aksen lama diabaikan; Rules menolak aksen baru selain maroon. Font Segoe UI/system sans-serif, lebih ringkas, transisi halaman, loading awal dan indikator aktivitas, animasi login, navigasi momentum mobile dengan tekan-tahan-geser-lepas. Reduce Motion didukung.

Admin: menu Kelola akun > Lihat akun membuka halaman hanya baca, tanpa mengubah sesi pengguna. Presensi dan jurnal mengikuti periode yang dipilih, tugas mengikuti data tambahan yang dimuat, evaluasi sesuai data tersedia. Pengelolaan profil/konfigurasi lama tetap di menu terpisah. Tidak ada akses impersonasi. Fitur bisnis template 12 kolom dan modul lama dipertahankan.
