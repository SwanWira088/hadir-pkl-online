# Pengujian dan hasil

Pengujian dilakukan pada kode paket Hadir. v1.0. Lingkungan authoring memiliki Node dan Chromium tetapi akses navigasi jaringan browser dibatasi, sehingga UI diuji dari HTML demo mandiri yang digenerasi dari modul sumber (penyimpanan demo disimulasikan di browser pengujian). Tidak menggunakan akun atau data PKL sungguhan.

## Hasil yang benar-benar dilakukan

| Skenario | Hasil |
|---|---|
| Syntax check app.js, core.js, store.js, firebase-store.js | Lulus |
| 6 tes unit Node: WIB, batas terlambat, kalender, rekap, konfigurasi, escaping | 6/6 lulus |
| Login siswa, pembimbing, admin pada demo | Lulus |
| Check-in, check-out | Lulus |
| Tulis jurnal, tinjau, setujui | Lulus |
| CSV terunduh | Lulus |
| Tambah profil admin dan simpan pengaturan | Lulus |
| Layout browser 1440 px dan 390 px; tidak ada overflow halaman pada 390 px | Lulus |
| Error JavaScript selama alur demo tersebut | 0 |

## Belum dilakukan (wajib sebelum produksi)

- [ ] Jalankan `npm run test:rules` dengan Firestore Emulator; jangan deploy sampai Rules berhasil diuji.
- [ ] Login sungguhan ketiga peran; akun tanpa profil dan nonaktif ditolak.
- [ ] Siswa tidak dapat membaca data siswa lain, menaikkan role, menyetujui jurnal, mengganti jam atau status; tes dengan SDK/emulator.
- [ ] Check-in dua tab bersamaan hanya menghasilkan satu record; tes batas waktu WIB, pergantian hari/bulan, izin/sakit, alfa masa lalu.
- [ ] Data pada dua perangkat berubah setelah `onSnapshot` (real-time), bukan sekadar demo lokal.
- [ ] Putus jaringan: tidak menampilkan presensi sukses; setelah terhubung, cek status dan ulangi bila gagal. Pastikan rekap offline tidak diperlakukan sebagai data resmi.
- [ ] Upload foto valid dan invalid; rekap PDF, cetak dengan foto, CSV; cocokkan jumlah data dengan Firestore.
- [ ] Uji perbaikan jurnal, jurnal disetujui terkunci, admin nonaktifkan profil, dan cek logout.
- [ ] Uji HP asli, tablet, desktop, keyboard, kontras, label screen reader.
- [ ] Hosting HTTPS, indeks siap, konfigurasi produksi benar, demo tidak tersedia.
- [ ] Periksa kebijakan privasi, kuota, data contoh terpisah, izin penggunaan data nyata dan prosedur backup.

Catatan: hasil demo tidak membuktikan bahwa Rules/SDK produksi berfungsi; jangan menandai item di atas lulus tanpa bukti pengujian sendiri. Tidak ada klaim nol bug.
