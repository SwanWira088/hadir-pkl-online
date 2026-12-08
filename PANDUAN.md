# Panduan lengkap Hadir. PKL Online

## 0. Persiapan

Gunakan proyek ini sebagai proyek tersendiri, bukan di folder SWANSIC. Perangkat: Windows 10/11, VS Code, browser Chrome/Edge, Node.js LTS (20/22 atau versi yang didukung Firebase CLI), Git, akun Google, koneksi internet. Untuk mode demo HTML, cukup browser. Unduh Node jika `node -v` gagal dari https://nodejs.org/ dan aktifkan PATH; tutup lalu buka terminal kembali.

## 1. Ekstrak dan jalankan

1. Klik kanan ZIP > Extract All > pilih lokasi. Buka folder yang benar-benar berisi `public`, `package.json`, dan `server.mjs` (jika ada folder tambahan, masuk ke dalamnya).
2. Cara termudah membuka terminal di lokasi tepat: di File Explorer, klik address bar, ketik `powershell`, Enter.
3. Ketik:

```powershell
Get-Location
Test-Path .\package.json
Test-Path .\public\index.html
code .
```

Kedua Test-Path harus True. `code .` membuka folder sekarang di VS Code; jika perintah code tidak tersedia, gunakan File > Open Folder di VS Code.

```powershell
npm run dev
```

Buka http://localhost:5173. Biarkan terminal aktif selama menguji. Untuk berhenti tekan Ctrl+C. Jika PowerShell memblokir npm.ps1, gunakan `npm.cmd run dev` (tidak perlu mematikan keamanan PowerShell). Jika port 5173 telah digunakan, hentikan server sebelumnya terlebih dahulu. Jalankan `npm test` di terminal kedua.

Cara paling singkat tanpa Node: buka `Hadir-PKL-Demo.html` langsung. Ini versi simulasi tersendiri; jangan upload file ini ke Hosting resmi. Untuk mengulang data simulasi, hapus site data pada browser khusus demo (localStorage `hadir-demo-v1`); jangan hapus semua data browser tanpa perlu.

## 2. Demo lengkap sebelum Firebase

- Masuk siswa, buka Beranda. Pada hari kerja, check-in lalu check-out. Lihat jam dan status. Untuk uji izin/sakit di hari yang belum ada presensi, isi keterangan. Satu siswa hanya dapat membuat satu presensi per tanggal.
- Buka Jurnal > Tulis jurnal. Pilih tanggal yang sudah hadir/terlambat, isi judul dan uraian, pilih foto opsional, simpan. Ubah jurnal bila belum disetujui.
- Keluar, masuk pembimbing, buka Jurnal, pilih catatan yang menunggu. Setujui atau minta perbaikan. Pada keputusan perbaikan, catatan wajib. Jurnal disetujui terkunci.
- Masuk admin, buka Akun dan Atur. Kelola profil contoh serta pengaturan periode/hari kerja. Catat alfa pada tanggal kerja yang sudah lewat dan belum tercatat.
- Buka Rekap, pilih bulan, status dan siswa bila staf, unduh CSV/PDF. Tombol Cetak/PDF foto membuka dialog browser: pilih Save as PDF/Simpan sebagai PDF dan tentukan lokasi penyimpanan.

## 3. Buat Firebase milik sendiri

Buka https://console.firebase.google.com/ > Add project/Create a project. Pilih nama, misalnya `hadir-pkl-wira`; project ID unik ditentukan Firebase. Google Analytics opsional, tidak dibutuhkan. Jangan menggunakan project milik orang lain. Paket Spark mungkin cukup untuk uji skala kecil; periksa kuota dan fitur terbaru di https://firebase.google.com/pricing. Jangan aktifkan penagihan jika tidak diperlukan.

### 3.1 Buat aplikasi Web

Project overview > ikon Web `</>` > daftar aplikasi dengan nama `Hadir Web`. Salin konfigurasi Firebase SDK yang ditampilkan, berupa `apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, dan `appId`. Tidak perlu menyalin kode import yang disediakan Console. Buka `public/firebase-config.js`, ganti nilai objek dengan nilai yang diberikan Firebase, dan set `allowDemo = false`.

Contoh BENTUK konfigurasi (bukan nilai yang bisa dipakai):

```js
export const firebaseConfig = {
  apiKey: 'ISI_DARI_CONSOLE',
  authDomain: 'PROJECT.firebaseapp.com',
  projectId: 'PROJECT',
  storageBucket: 'ISI_DARI_CONSOLE',
  messagingSenderId: 'ISI_DARI_CONSOLE',
  appId: 'ISI_DARI_CONSOLE'
};
export const allowDemo = false;
```

Konfigurasi web bukan service account dan memang dapat dilihat klien. Jangan memasukkan private key, service account JSON atau password ke file apa pun dalam repository. Akses data dilindungi Authentication dan Security Rules. Batasi authorized domains dan pertimbangkan App Check setelah fungsi dasar berjalan.

### 3.2 Aktifkan Authentication

Build > Authentication > Get started > Sign-in method > Email/Password > Enable > Save. Pada Settings > Authorized domains, pastikan `localhost` diizinkan untuk pengujian lokal dan domain Hosting yang benar diizinkan. Jangan menambah domain asing. Untuk produksi gunakan password kuat dan email reset yang dimiliki pengguna. Tidak ada akun admin/password bawaan dalam kode.

### 3.3 Buat Cloud Firestore

Build > Firestore Database > Create database. Pilih mode Production/Native (bukan rules test terbuka). Pilih lokasi yang sesuai; lokasi database tidak mudah diganti. Jika tersedia, pilih region dekat pengguna, misalnya Asia Tenggara. Lanjutkan sampai database siap.

Buka tab Rules. Salin **seluruh** isi `firestore.rules` di proyek ke editor Rules, Publish. Ini menutup akses yang tidak memiliki akun aktif, memvalidasi UID-tanggal, waktu server, status dan persetujuan. Jangan menulis `allow read, write: if true`.

Indeks dapat dibuat dengan deploy CLI pada tahap 7; sebelum indeks selesai, daftar siswa bisa menampilkan error failed-precondition. Tunggu indeks Enabled atau gunakan link indeks yang tampil di browser Console.

## 4. Buat admin pertama (bootstrap satu kali)

1. Authentication > Users > Add user. Isi email admin sendiri dan password kuat. Salin **User UID** (bukan email).
2. Firestore Database > Data > Start collection. Collection ID `users`, Document ID = UID admin tadi. Tambahkan tujuh field berikut dengan tipe yang tepat:

| Field | Tipe | Contoh |
|---|---|---|
| nama | string | Wira |
| email | string | email admin yang dibuat |
| role | string | admin |
| kelas | string | (kosong) |
| tempatPKL | string | (kosong) |
| angkatan | string | 2026 |
| aktif | boolean | true |

Jangan menulis role di dokumen lain atau mengisi `aktif` sebagai string `"true"`. Firebase Console memakai akses administrasi; aturan pengguna biasa tidak dapat membuat admin pertama. Setelah profil dibuat, login dari localhost dengan email/password admin.

3. Menu Atur > isi jam masuk, batas terlambat, jam pulang, periode aktif, centang hari kerja, Simpan pengaturan. Contoh 08:00, 08:00, 16:00; gunakan jadwal sebenarnya. Status terlambat berlaku mulai menit setelah batas (08:01 untuk batas 08:00). Jam pulang adalah jadwal tampilan; check-out boleh lebih awal sehingga catatan faktual tidak hilang. Jika perlu kebijakan pulang dini, tambahkan aturan tersendiri setelah disepakati.

## 5. Buat akun siswa dan pembimbing

Untuk masing-masing akun, buka Authentication > Users > Add user, isi email dan password, salin UID. Di website sebagai admin pilih Akun > Daftar profil. Masukkan UID, nama, email yang sama, role `siswa` atau `pembimbing`, kelas, tempat PKL, angkatan, aktif. Simpan. Menu Akun hanya mengelola dokumen profil, tidak menghapus atau membuat password di Auth. Jika membuat UID salah, nonaktifkan profil yang salah dan buat profil benar. Untuk reset password gunakan Firebase Auth atau menu Lupa kata sandi. Untuk mencabut akses, nonaktifkan profil di website dan bila perlu nonaktifkan user di Authentication console.

Gunakan tiga akun berbeda meski hanya satu pengembang. Jangan memberi siswa password admin. Untuk menguji realtime, buka jendela biasa sebagai siswa dan jendela incognito sebagai pembimbing (sesi browser terpisah).

## 6. Pengujian sebelum publikasi

Jalankan `npm test` (6 tes murni Node; tanpa dependency). Untuk pengujian Security Rules via Firestore emulator, instal Java/JDK yang didukung emulator dan dependency:

```powershell
npm install
npm run test:rules
```

Emulator menjalankan project demo lokal `demo-hadir-pkl`, bukan database produksi. Pada run pertama Firebase CLI mungkin mengunduh emulator dan meminta izin. Jika ada error dependency/JDK, tangani log-nya sebelum deploy; jangan mengendurkan Rules agar tes lulus. Periksa `PENGUJIAN.md` dan jalankan uji end-to-end pada akun test. Gunakan tanggal kerja yang termasuk periode. Coba membaca data UID lain dari akun siswa melalui SDK/rules simulator; harus ditolak. Coba edit `checkIn` lewat SDK dengan timestamp pilihan; harus ditolak. Gunakan Rules Playground atau Emulator sebagai pengujian akses, bukan sekadar menyembunyikan menu.

## 7. Publikasikan ke Firebase Hosting (HTTPS)

Di folder proyek yang memiliki `firebase.json`:

```powershell
npm install
npx firebase login
npx firebase projects:list
npx firebase use --add
```

Pilih project milikmu, misalnya alias `default`. Cek `npx firebase use` dan pastikan project ID benar. Konfigurasi `firebase.json` sudah tersedia, jadi tidak perlu `firebase init` yang dapat menimpa file proyek. Deploy:

```powershell
npx firebase deploy --only firestore:rules,firestore:indexes
npx firebase deploy --only hosting
```

Hosting hanya mengunggah `public/`, bukan `Hadir-PKL-Demo.html`, `tests`, README, atau database export. Pastikan `allowDemo=false` dan konfigurasi Web asli. CLI menampilkan Hosting URL aktual, umumnya `https://PROJECT-ID.web.app`. Buka dari HP, lakukan login, cek HTTPS dan jalankan ulang semua pengujian. Bila indeks sedang dibangun, tunggu status Enabled. Jangan mengumumkan URL produksi sebelum pengujian akses dan persetujuan pihak sekolah/pembimbing selesai.

## 8. GitHub (opsional tetapi disarankan)

Buat repository baru `hadir-pkl-online` pada akun GitHub. Disarankan private selama pengujian karena proyek ini untuk sendiri. Jangan upload data siswa, foto bukti, export JSON/CSV, password atau private key. Periksa `.gitignore`. Jika membuat repo kosong tanpa README, jalankan:

```powershell
git init
git branch -M main
git add .
git status
git commit -m "Initial Hadir PKL Online"
git remote add origin https://github.com/USERNAME/hadir-pkl-online.git
git push -u origin main
```

Ganti USERNAME dengan akunmu. Jika folder sudah merupakan Git repository, lihat `git remote -v` terlebih dahulu dan jangan gunakan remote SWANSIC. Saat update berikutnya:

```powershell
git add .
git status
git commit -m "Perbaikan fitur presensi"
git push
npx firebase deploy --only hosting
```

Jika Rules atau indexes berubah, deploy juga keduanya setelah pengujian. Push GitHub saja tidak otomatis memperbarui Hosting dalam paket ini; CI/CD merupakan pengembangan opsional.

## 9. Operasional dan ekspor

- Siswa: presensi dari Beranda, jurnal per tanggal hadir, riwayat dan rekap per bulan.
- Pembimbing: dashboard, pemantauan dan tinjau jurnal. Staf dapat melihat seluruh pengguna sekolah/project ini. Belum ada pembatasan per kelas/pembimbing tertentu.
- Admin: kelola profil, jadwal, catat alfa pada hari kerja yang sudah lewat (tidak otomatis menganggap hari tanpa data sebagai alfa). Rekap dan backup JSON bulanan.
- PDF: tombol Unduh PDF memakai jsPDF CDN bila dapat dimuat. Tombol Cetak/PDF foto selalu memakai dialog cetak browser (berguna untuk font dan foto). Rekap dapat difilter per siswa/status. Jumlah dihitung dari data yang ditampilkan; jurnal tidak ikut filter status presensi. Backup JSON mengikuti bulan, tidak otomatis semua periode. Simpan hasil backup di lokasi privat. Restore produksi tidak disediakan lewat UI agar tidak melewati rules; admin harus meninjau dan melakukan restore secara terkendali.
- Foto bukti: opsional, dikompresi ke JPEG dan dibatasi sekitar 190 KB data URL, disimpan di Firestore agar tidak perlu Storage. Jangan unggah kartu identitas, data pihak lain atau dokumen rahasia. Untuk volume besar gunakan Cloud Storage dengan Rules, periksa biaya dan persetujuan privasi.
- Internet putus: aplikasi menampilkan data cache dalam sesi jika tersedia. Presensi resmi wajib transaksi online; catat sementara secara manual lalu konfirmasi pembimbing. Tidak ada pengakuan sukses sebelum server menerima. Jam perangkat harus sesuai tanggal/waktu WIB; Rules memvalidasi waktu server, dan menolak salah tanggal/status.

## 10. Troubleshooting

| Masalah | Langkah |
|---|---|
| npm tidak dikenali | Instal Node LTS, buka terminal baru, `node -v`. |
| npm.ps1 dilarang | Gunakan `npm.cmd run dev` atau `npm.cmd test`. |
| package.json tidak ditemukan | Buka folder hasil ekstrak yang memuat `package.json`, bukan Documents induk atau folder SWANSIC. |
| Hanya muncul demo | Isi `public/firebase-config.js` dengan konfigurasi web yang benar; restart/reload. |
| Login gagal | Aktifkan Email/Password, cocokkan email/password, authorized domains, UID dan profil aktif. |
| Permission denied | Cek Rules sudah dipublish, role, UID, periode, tanggal/jam WIB. Jangan menonaktifkan Rules. |
| Indeks belum siap | Deploy firestore:indexes, tunggu status Enabled. |
| Tombol check-in nonaktif | Bukan hari kerja, di luar periode, belum sinkron, atau offline. |
| Presensi dua kali | Ditolak karena ID uid_tanggal sudah ada; gunakan Check-out jika sudah hadir. |
| Jurnal tidak punya tanggal | Harus ada presensi hadir/terlambat di bulan yang dipilih. |
| PDF tidak terunduh | Gunakan Cetak/PDF foto > Simpan sebagai PDF. |
| Firebase kuota | Cek Usage, kurangi data foto, batasi penggunaan; jangan mengaktifkan billing tanpa memahami biaya. |
| Deploy gagal | Cek project aktif, akses akun, internet, CLI, indeks, dan log perintah. |

## Referensi resmi

- https://firebase.google.com/docs/web/setup
- https://firebase.google.com/docs/auth/web/password-auth
- https://firebase.google.com/docs/firestore/query-data/listen
- https://firebase.google.com/docs/firestore/security/get-started
- https://firebase.google.com/docs/firestore/manage-data/transactions
- https://firebase.google.com/docs/hosting/quickstart
- https://firebase.google.com/docs/emulator-suite
