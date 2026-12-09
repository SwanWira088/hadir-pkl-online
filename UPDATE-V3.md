# Update CerePresence V3 (Windows)

**Target:** repository `SwanWira088/hadir-pkl-online`, project Firebase `hadir-pkl-wira`.

Paket ini merupakan overlay untuk source V2, bukan proyek baru. Jangan mengganti `public/firebase-config.js`, `.firebaserc`, `package.json` root, `package-lock.json`, atau `firestore.indexes.json`. Tidak ada service account atau password di paket. Backup data Firestore/Authentication yang sah sebelum mencoba pada data sungguhan. Data demo tidak berpindah ke produksi.

## 1. Cadangkan source code

Buka PowerShell di VS Code pada `C:\Projects\pkl-online`:

```powershell
cd C:\Projects\pkl-online
Test-Path .\public\firebase-config.js
Test-Path .\package.json
git status
```

Kedua Test-Path harus True. Simpan/commit perubahan yang belum dicatat dahulu; jangan membuang perubahan lokal. Jika branch main bersih dan sudah sinkron, jalankan `git switch main`, `git pull --ff-only origin main`, lalu `git switch -c cerepresence-v3`. Jika branch sudah ada, gunakan nama baru.

## 2. Salin file

Ekstrak ZIP `CerePresence-V3-Update.zip` ke folder TERPISAH, misalnya `C:\Projects\cerepresence-v3-update`. Isinya:

- `public`: `index.html`, `style.css`, `app.js`, `core.js`, `ui.js`, `store.js`, `firebase-store.js`, `workspace.js`, `theme.js`.
- `functions`: `index.js`, `validation.js`, `package.json` (baru).
- `tests`: `core.test.js`, `rules.test.js`, `functions.test.js`.
- Root: `firebase.json`, `firestore.rules`, `make-demo.mjs`, `README.md`, `UPDATE-V3.md`.

Salin dan gabungkan folder `public`, `functions`, `tests` ke proyek utama; pilih replace untuk file yang sama. Jangan mengganti seluruh folder `public` dengan cara menghapus folder lama, karena `icon.svg` dan `firebase-config.js` lama harus dipertahankan. Alternatif: buka file HTML COPY-PASTE dan salin isi satu per satu ke path tersebut.

Verifikasi:

```powershell
cd C:\Projects\pkl-online
Test-Path .\functions\index.js
Test-Path .\public\workspace.js
Test-Path .\public\firebase-config.js
node make-demo.mjs
npm.cmd test
Start-Process .\Hadir-PKL-Demo.html
```

Hasil `npm test` yang diharapkan: 13 lulus. Demo memiliki 4 peran dan simulasi CRUD/tema/evaluasi, bukan login Firebase asli.

## 3. Instal dependency backend

Node.js 22 dan Java 21 sesuai panduan sebelumnya. Di root:

```powershell
npm.cmd install
npm.cmd --prefix functions install
npx.cmd firebase --version
```

`functions/package-lock.json` akan dibuat saat install dan boleh dimasukkan ke GitHub. Jangan commit `node_modules` atau file kredensial. Jika SDK/CLI memunculkan error, catat error lengkap sebelum melanjutkan.

## 4. Uji keamanan dan integrasi tanpa data nyata

Jalankan emulator di project demo, BUKAN `hadir-pkl-wira`:

```powershell
npm.cmd run test:rules
npx.cmd firebase emulators:exec --only auth,firestore,functions --project demo-cerepresence "node --test tests/functions.test.js"
```

Tes kedua membuat akun uji di emulator, menguji penolakan non-admin, melindungi admin, menambah akun siswa, menguji login siswa, membatasi akses instruktur, menyimpan evaluasi, mengganti penugasan, dan menghapus akun Authentication tanpa menghapus riwayat evaluasi. Tes ini belum dijalankan di lingkungan penyusunan (SDK/emulator tidak tersedia); jalankan di laptop sebelum deploy. Jika salah satu gagal, jangan lanjut produksi. Jika port 8080/9099/5001 digunakan, hentikan emulator lama terlebih dahulu.

## 5. Firebase Blaze dan biaya

Untuk menjalankan Cloud Functions online, Firebase mengharuskan billing Blaze. Buka `https://console.firebase.google.com/project/hadir-pkl-wira/usage/details` atau Billing/Usage di Firebase Console; upgrade hanya jika setuju. Buat budget alert di Google Cloud Billing. Budget alert bukan batas biaya keras. Fungsi dibatasi `maxInstances: 3`, timeout 60 detik. Firestore, Auth, Hosting, Cloud Functions dan build/artifact storage tetap tunduk kuota/tarif masing-masing. Jangan memasukkan service-account JSON ke `public`, GitHub atau chat. Firebase Functions memakai identitas layanan yang dikelola server.

Bila ingin tetap Spark, gunakan demo offline untuk menilai desain; deployment produksi CRUD penuh tidak dapat berjalan tanpa backend tepercaya. Jangan deploy Rules V3 sendirian ke website lama karena mutasi akun client lama akan ditolak.

## 6. Deploy bertahap

Setelah tes emulator berhasil dan billing disetujui:

```powershell
cd C:\Projects\pkl-online
npx.cmd firebase use
npx.cmd firebase deploy --only functions --project hadir-pkl-wira
npx.cmd firebase deploy --only firestore:rules,firestore:indexes --project hadir-pkl-wira
npx.cmd firebase deploy --only hosting --project hadir-pkl-wira
```

Jika CLI meminta izin untuk mengaktifkan API Google Cloud, baca dan setujui hanya jika project ID benar dan billing sudah disetujui. Jangan teruskan tahap berikutnya jika ada kegagalan. Deployment Functions pertama mungkin memerlukan hak IAM yang cukup. Gunakan email akun Google pemilik project Firebase. Tidak perlu `firebase init` ulang.

Buka `https://hadir-pkl-wira.web.app`, Ctrl+Shift+R, login admin lama. `firebase-config.js` tetap berisi konfigurasi asli dan `allowDemo = false`. Jangan menggunakan data siswa sungguhan untuk smoke test.

## 7. Smoke test di website

1. Login admin lama. Menu Akun → Tambah akun. Buat akun instruktur uji (email yang dapat kamu akses; password 8+ karakter). Tidak perlu UID manual.
2. Buat akun siswa uji, pilih instruktur uji dalam dropdown. Simpan. Authentication dan Firestore `users` dibuat oleh fungsi.
3. Login siswa dengan akun tersebut di browser Incognito, coba presensi/jurnal pada hari kerja dalam periode aktif. Coba tema di tombol Tema. Simpan, logout/login lagi. Tema akun admin tidak berubah.
4. Login instruktur. Ruang PKL berisi siswa yang ditugaskan. Pilih Pembinaan → Isi/Ubah → nilai 0–100, target, evaluasi. Login siswa, buka Pembinaan, pastikan muncul.
5. Buat siswa uji lain tanpa instruktur. Pastikan instruktur pertama tidak bisa melihatnya. Ubah penugasan siswa pertama lewat admin, lalu Muat ulang workspace; siswa tersebut harus hilang dari instruktur lama.
6. Edit nama/email, status atau password akun uji. Password kosong = tidak diubah. Jika edit gagal setelah proses berjalan, profil dapat menjadi nonaktif untuk menjaga keamanan; ulangi edit yang benar atau periksa log Functions. Logout/login ulang setelah perubahan penting.
7. Hapus akun uji. Pastikan tidak bisa login, tetapi catatan akademiknya masih ada. Admin dilindungi dari penghapusan/perubahan melalui UI ini. Hapus hanya akun uji.

Penghapusan akun bukan penghapusan permanen data PKL. `users` menyimpan penanda `dihapus`, `aktif=false`, nama untuk atribusi, email dikosongkan, dan `authDeleted` menandai keberhasilan penghapusan Auth. Jika Auth gagal dihapus setelah profil ditutup, UI menyediakan Ulangi hapus Auth. Jika butuh penghapusan data pribadi historis, tentukan kebijakan retensi terpisah terlebih dahulu. Data evaluasi/presensi tetap terhubung ke UID lama.

## 8. GitHub dan rollback

```powershell
git status
git add .
git status
git commit -m "feat: CerePresence V3 account CRUD, themes and instructor workspace"
git push -u origin cerepresence-v3
```

Buat pull request dan merge jika tes lulus. Repository publik; jangan commit akun/password, ekspor data PKL, service account atau data pribadi. Jika perlu rollback sebelum dipakai, restore source V2 melalui branch/commit lama lalu deploy hosting dan Firestore Rules lama sebagai pasangan. Jangan menghapus koleksi atau akun Firebase. V2 tidak memahami peran instruktur; nonaktifkan akun instruktur melalui admin V3 atau Console sebelum rollback apabila telah digunakan. Cloud Functions V3 yang masih aktif tidak boleh dianggap hilang hanya karena hosting rollback; hapus/disable endpoint secara terkontrol jika rollback permanen.

## 9. Catatan teknis

- Cloud Functions memakai Firebase Admin SDK dan memeriksa profil aktif/role di server, bukan hanya tombol UI. Admin yang sudah ada tidak perlu migrasi.
- Akun baru dibuat dengan Auth terlebih dahulu dalam keadaan disabled, kemudian profil, dan baru diaktifkan. Auth/Firestore lintas layanan tidak atomik. Edit mengunci profil sementara dan gagal secara tertutup bila sebagian langkah gagal. Penghapusan dapat diulang. Tidak ada password di Firestore, hanya Firebase Auth.
- `preferences/{uid}` menyimpan mode/aksen sendiri. `instructorNotes/{uid_month}` menyimpan evaluasi bulanan. `accountAudit` mencatat operasi akun secara best effort (bukan audit compliance yang dijamin). `_accountLocks` menangani operasi paralel.
- Instruktur memiliki batas 30 penempatan, data hanya siswa aktif yang ditugaskan, per bulan, muat ulang tiap 60 detik saat tab terlihat atau manual. Foto jurnal dan keterangan izin/sakit tidak dikirim ke instruktur. Catatan sekolah tetap disetujui pembimbing/admin.
- Tema warna menggunakan picker, mode terang/gelap, preview dan reset hitam putih; teks kontras diupayakan secara otomatis. Logo lama dipertahankan, ditampilkan grayscale di UI.
- Tidak ada perubahan ke struktur `attendance` atau `journals`. Presensi dan jurnal lama tetap kompatibel. GPS/QR/offline/FCM bukan bagian V3 ini.
- Semua browser demo dites dengan storage memori simulasi karena lingkungan browser menolak navigasi file/lokal; persistensi lintas perangkat hanya diuji nanti dengan Firebase. Uji Auth dan Rules emulator disertakan tetapi belum dijalankan di sini.

### Jika Functions gagal karena IAM

Buka Google Cloud Console → Cloud Functions/Cloud Run → fungsi yang gagal → periksa runtime service account dan log. Untuk akses Auth dan Firestore, akun layanan runtime mungkin memerlukan izin `roles/firebaseauth.admin` dan `roles/datastore.user`. Hanya pemilik project yang boleh memberikan izin yang memang diperlukan ke akun layanan yang benar; jangan berikan role Owner/Editor atau membuat kunci JSON sebagai jalan pintas. Referensi resmi: https://firebase.google.com/docs/functions/manage-functions dan https://cloud.google.com/firestore/native/docs/security/iam .
