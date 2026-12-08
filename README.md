# CerePresence — Sistem Absensi PKL Online

Attend · Connect · Grow

Portal presensi, jurnal harian, dan rekap PKL dari Cerebrum Edukanesia Nusantara. Pengembangan mandiri berdasarkan dokumen perancangan PKL November 2026, dengan tiga peran: siswa, pembimbing, dan admin.

## Menjalankan proyek

```powershell
npm.cmd test
npm.cmd run dev
```

Buka `http://localhost:5173`. Konfigurasi Firebase produksi disimpan di `public/firebase-config.js`; jangan menggantinya dengan konfigurasi contoh. Untuk membuat demo terpisah yang tidak terhubung ke Firebase:

```powershell
node make-demo.mjs
```

Buka `Hadir-PKL-Demo.html`. Nama file demo lama dipertahankan agar `start-demo.cmd` tetap berfungsi. Data simulasi tidak dianggap presensi resmi.

## Struktur

- `public/index.html`: kerangka halaman dan metadata.
- `public/style.css`: sistem desain, komponen, breakpoint, aksesibilitas, cetak.
- `public/icon.svg`: simbol CerePresence yang ditelusuri dari referensi desain.
- `public/ui.js`: merek, ikon, kalender, persentase, pengingat, label tabel HP.
- `public/app.js`: halaman, navigasi, formulir dan pengendali interaksi.
- `public/core.js`: fungsi domain PKL dan validasi data.
- `public/store.js`: mode simulasi lokal.
- `public/firebase-store.js`: autentikasi, transaksi dan listener Firestore.
- `firestore.rules` dan `firestore.indexes.json`: kebijakan akses dan indeks database.
- `tests/`: pengujian logika dan keamanan emulator.

## Pembaruan desain

Palet: Ink Navy `#0B1A2B`, Parchment `#F4E6D2`, Burgundy Leather `#6B1F2E`. Desktop memakai sidebar lengkap, tablet memakai rail ringkas, ponsel memakai navigasi bawah dan tabel berbentuk daftar. Animasi menghormati prefers-reduced-motion.

Kalender menampilkan catatan satu siswa. Tanggal tanpa catatan tidak berarti alfa. Persentase kehadiran dihitung dari (hadir + terlambat) / seluruh catatan pada periode atau filter yang dipilih. Pengingat jurnal muncul di dalam aplikasi; bukan notifikasi push. Filter angkatan tidak mengubah hak akses atau data lama.

## Keamanan dan batasan

Pembaruan antarmuka ini tidak mengubah konfigurasi Firebase, Security Rules, koleksi, indeks, atau data produksi. Presensi resmi tetap memerlukan konfirmasi server; tidak ada klaim presensi offline berhasil. Hak akses pembimbing tetap mengikuti Rules proyek yang sudah terpasang. Backup JSON tetap manual, untuk data bulan terpilih. Grafik menggunakan CSS dan PDF menggunakan jsPDF CDN dengan cetak browser sebagai alternatif.

GPS/QR tepercaya, notifikasi push, backup terjadwal, penyimpanan foto terpisah, dan pemisahan beberapa sekolah memerlukan rancangan backend/Rules dan pengujian lanjutan. Tidak termasuk dalam pembaruan antarmuka ini.

## Pengujian dan publikasi

```powershell
npm.cmd test
npm.cmd run test:rules
npx.cmd firebase use
npx.cmd firebase hosting:channel:deploy cerepresence-preview --expires 1d
```

Uji login dan data sebenarnya pada preview sebelum memublikasikan ke Hosting produksi:

```powershell
npx.cmd firebase deploy --only hosting
```

Preview memakai konfigurasi Firebase yang sama dengan produksi. Gunakan akun/data uji dan periksa domain Authentication jika diperlukan. Jangan unggah password, service account atau backup data pribadi ke GitHub. Dokumentasi lama `PANDUAN.md`, `LAPORAN-TEKNIS.md`, dan `PENGUJIAN.md` masih tersedia sebagai referensi V1; beberapa tampilan dan nama telah berubah.
