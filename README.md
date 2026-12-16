# CerePresence V6.0 — Bersih

Source aktif dari `Projects 1/pkl-online`, cocok dengan file frontend, Rules dan tes GitHub `SwanWira088/hadir-pkl-online` pada main `9fa5883dbd8524ada05155538da75f2ae0df7a55` sebelum revisi. Satu folder, satu target Hosting: `cerepresence.web.app`, Firebase `hadir-pkl-wira`.

## Isi dan keamanan
- `public/`: website, aset logo asli, PWA, modul bisnis/administrasi/presensi.
- `firestore.rules`, `firestore.indexes.json`, `firebase.json`, `.firebaserc`: keamanan dan target rilis.
- `package.json`, `package-lock.json`, `tests/`, `server.mjs`, `make-demo.mjs`: alat tes, dev, dan demo opsional. Tidak dipublikasikan ke Hosting.
- ZIP tidak menyertakan `.git`, `node_modules`, log, laporan coverage, file backup, demo hasil generate, salinan lama, Functions atau Cloudflare Worker lama. Dua backend lama tidak tercantum pada konfigurasi deploy aktif dan tidak dipanggil frontend. Salinan asli tetap ada di RAR; layanan cloud lama tidak dihapus.
- Jangan menghapus Firestore, Authentication, atau akun. Tidak ada migrasi/destruksi data.

## Memasang tanpa menimpa riwayat atau menghapus file asli
Tutup VS Code dahulu. Pastikan `C:\Projects 1` memang folder proyek CerePresence. Perintah berikut memindahkan seluruh folder lama sebagai cadangan ke luar folder baru, lalu membuat clone tanpa checkout agar Git tidak menyalin kembali file lama. Ubah lokasi ZIP apabila bukan Downloads. Jangan lanjut jika HEAD berbeda dari snapshot di atas sebelum meninjau perubahan terbaru.

```powershell
$zip = "$env:USERPROFILE\Downloads\CerePresence-V6-Bersih.zip"
Test-Path $zip
# Jika True, pastikan lokasi folder dan backup tidak sedang dipakai.
$backup = "C:\CerePresence-backup-$(Get-Date -Format yyyyMMdd-HHmmss)"
Move-Item -LiteralPath "C:\Projects 1" -Destination $backup -ErrorAction Stop
New-Item -ItemType Directory -Path "C:\Projects 1" -ErrorAction Stop
git clone --no-checkout https://github.com/SwanWira088/hadir-pkl-online.git "C:\Projects 1\pkl-online"
cd "C:\Projects 1\pkl-online"
git rev-parse HEAD
# Cocokkan HEAD dengan 9fa5883dbd8524ada05155538da75f2ae0df7a55.
# Jika berbeda, hentikan dan review perubahan baru.
# Tanpa checkout: buat branch dan arahkan HEAD, sehingga file lama tidak ikut kembali.
git branch cerepresence-v6-bersih HEAD
git symbolic-ref HEAD refs/heads/cerepresence-v6-bersih
Expand-Archive -LiteralPath $zip -DestinationPath "C:\Projects 1" -Force
cd "C:\Projects 1\pkl-online"
git status
npm.cmd ci
npm.cmd test
npm.cmd run test:rules
```

Jangan menjalankan `git checkout` atau `git switch` sebelum staging dan commit file bersih; clone tanpa checkout memang menampilkan file lama sebagai terhapus dan file baru sebagai untracked sebelum staging.

Jalankan `npm.cmd run dev` untuk pengujian browser dengan konfigurasi Firebase asli (jangan membuat data produksi sembarangan). Demo lokal opsional: `node make-demo.mjs`, lalu buka `Hadir-PKL-Demo.html`. Demo tidak ikut GitHub atau Hosting. Semua 31 tes JS telah lulus; tes Rules harus dijalankan di laptop sebelum deploy. Uji akun siswa, instruktur, pembimbing dan admin.

## Push dan deploy

```powershell
git add -A
git diff --cached --stat
git diff --cached --name-status
git commit -m "feat: CerePresence V6 compact UI and attendance policy"
git push -u origin cerepresence-v6-bersih
```

Review pull request ke main. Setelah merge dan tes lulus, jalankan dari folder source:

```powershell
git switch main
git pull --ff-only
npx.cmd firebase hosting:sites:list --project hadir-pkl-wira
npx.cmd firebase deploy --only "firestore:rules,firestore:indexes,hosting:baru" --project hadir-pkl-wira
```

`hosting:baru` terikat ke site `cerepresence`. Jika site lama masih melayani website, nonaktifkan hanya setelah site baru berfungsi: `npx.cmd firebase hosting:disable --site hadir-pkl-wira --project hadir-pkl-wira`. Ini tidak menghapus project/Firestore. Site default Firebase tetap dapat tercatat di Console. Jangan menjalankan perintah untuk project kelompok Presence Yadika.

## Kebijakan waktu WIB
- Sampai 08:30:59: hadir (apabila hari kerja dan belum jam pulang). 08:31–09:59: terlambat, wajib alasan, status `lateReview: pending`. Hanya instruktur yang ditugaskan dapat menerima/menolak. Sementara tidak dihitung hadir; rekap menampilkan alfa sementara dan persentase memasukkannya pada penyebut. Persetujuan menjadi terlambat; penolakan menjadi alfa. Tidak ada pengubahan riwayat final lama.
- 10:00 atau jam pulang yang lebih awal: check-in ditutup. Jika belum presensi atau pengajuan izin/sakit, alfa otomatis direkonsiliasi oleh klien admin/siswa yang aktif dan online. Tanpa klien aktif tidak ada scheduler 24 jam; catatan hari lampau tetap dapat dilengkapi admin lewat fitur Catat alfa. Izin/sakit resmi tetap mengikuti alur lama.
- Siswa yang sudah check-in tetap boleh check-out; jam pulang membuat tombol menonjol. Jeda 15 menit dan finalisasi check-out otomatis lama dipertahankan. Pengajuan terlambat pending dapat mencatat waktu pulang, tetapi status tetap alfa sementara sampai diputuskan. Tidak berlaku untuk alfa final.
- Waktu server adalah otoritas Rules. Tanggal/jam perangkat hanya untuk tampilan dan pengiriman status. Pengaturan jadwal perusahaan lama tetap tersimpan; batas efektif terlambat tetap 08:30, batas masuk efektif 10:00 atau jam pulang lebih awal.

## Desain dan admin
Navy #000080, White #FFFFFF, Maroon #800000; turunan netral untuk keterbacaan, status memakai warna semantik. Logo SVG/PNG asli tidak diubah. Hanya mode terang dan gelap, aksen lama diabaikan; Rules menolak aksen baru selain maroon. Font Segoe UI/system sans-serif, lebih ringkas, transisi halaman, loading awal dan indikator aktivitas, animasi login, navigasi momentum mobile dengan tekan-tahan-geser-lepas. Reduce Motion didukung.

Admin: menu Kelola akun > Lihat akun membuka halaman hanya baca, tanpa mengubah sesi pengguna. Presensi dan jurnal mengikuti periode yang dipilih, tugas mengikuti data tambahan yang dimuat, evaluasi sesuai data tersedia. Pengelolaan profil/konfigurasi lama tetap di menu terpisah. Tidak ada akses impersonasi. Fitur bisnis template 12 kolom dan modul lama dipertahankan.

## Verifikasi
- 31/31 unit test lulus; sintaks semua JS diperiksa.
- Demo Chromium dengan data fiktif dan localStorage simulasi: login dan viewer pada 320, 390, 768, 1440 px; batas 08:30, 08:31, 09:59, 10:00; mode gelap; momentum sentuh 136→271 px. Browser file:// diblokir di lingkungan uji, sehingga demo diuji via set_content.
- Firestore Emulator tidak tersedia di lingkungan pembuatan, tes Rules baru belum dieksekusi. Tes batas waktu memakai fixture menit yang hanya digunakan pada emulator dan memulihkan Rules asli; ada smoke test dengan waktu sebenarnya. Jangan deploy fixture.
- GitHub connector hanya baca. Belum push, merge, deploy, atau uji Firebase asli/perangkat fisik.
