# Laporan teknis proyek tunggal — Hadir. Sistem Absensi PKL Online

## 1. Latar belakang dan tujuan
Rancangan November 2026 menjelaskan kebutuhan bukti kehadiran dan kegiatan harian PKL ketika jurnal fisik tidak selalu tersedia. Sistem menggabungkan autentikasi, presensi, jurnal, dashboard dan rekap untuk mendukung dokumentasi digital dari HP maupun laptop. Proyek dilaksanakan sebagai satu pekerjaan mandiri, tanpa pembagian divisi.

## 2. Perancangan
Arsitektur: Browser (HTML/CSS/JavaScript) -> Firebase Authentication (identitas) -> Cloud Firestore (data dan Security Rules); Firebase Hosting menyediakan HTTPS. Listener onSnapshot memperbarui daftar ketika Firestore mengirim data. Mode demo mengganti backend dengan localStorage untuk latihan, bukan data resmi.

| Koleksi | ID | Field inti |
|---|---|---|
| users | UID Auth | nama, email, role, kelas, tempatPKL, angkatan, aktif |
| attendance | uid_tanggal | uid, tanggal, checkIn, checkOut, status, keterangan, angkatan, createdAt |
| journals | uid_tanggal | uid, tanggal, judul, uraian, fotoBukti, statusPersetujuan, catatanPembimbing, angkatan, updatedAt; reviewedAt/reviewedBy ketika ditinjau |
| settings | config | jamMasuk, batasTerlambat, jamPulang, mulai, selesai, hariKerja |

Alur siswa: login -> verifikasi profil -> check-in/izin/sakit -> jurnal (jika hadir) -> check-out -> rekap. Alur pembimbing: login -> dashboard -> tinjau jurnal -> setujui/perbaikan -> rekap. Alur admin: login -> konfigurasi -> profil -> catat alfa -> pemantauan -> ekspor.

Rancangan keamanan: deny-by-default, akun aktif, hak berdasarkan role; UID-tanggal mencegah duplikasi; waktu server pada check-in/out, tanggal dan status tervalidasi; siswa tidak boleh menyetujui jurnal sendiri; jurnal disetujui terkunci. Data pribadi tidak dimasukkan ke source code.

Desain menggunakan warna hijau teal dan latar terang sesuai arah wireframe PDF, navigasi sidebar pada desktop dan menu bawah pada HP. Semua isian diberi label; tabel memiliki area gulir internal pada HP; CSS cetak menghilangkan navigasi.

## 3. Implementasi
`core.js` menyediakan perhitungan WIB, rekap dan validasi; `firebase-store.js` mengelola autentikasi, transaksi dan listener; `app.js` menyatukan UI dan semua modul. `firestore.rules` memverifikasi operasi klien. Grafik CSS menggantikan Chart.js pada implementasi ini; ekspor menggunakan jsPDF atau cetak browser. Presensi online wajib agar timestamp tidak menjadi klaim yang salah saat offline.

## 4. POAC mandiri
Planning: pelajari kebutuhan PDF, tetapkan ruang lingkup dan kriteria berhasil. Organizing: satu repository dan modul berdasarkan fungsi, bukan divisi; catat pekerjaan dalam checklist. Actuating: jalankan demo, buat Firebase, konfigurasi dan perbaiki fitur. Controlling: unit test, emulator rules, uji role lintas perangkat, validasi hasil rekap, dan deploy setelah lulus.

## 5. Pengujian dan hasil
Hasil yang sudah diuji dan yang masih harus diuji tersedia di PENGUJIAN.md. Jangan mengklaim Firebase real-time, deployment, atau keamanan produksi telah lulus tanpa menguji sendiri. Lampirkan bukti tangkapan layar, hasil `npm test`, hasil emulator, serta PDF rekap asli setelah konfigurasi.

## 6. Kesimpulan dan pengembangan
Paket menyediakan implementasi web gabungan dan simulasi untuk latihan. Tahap berikutnya adalah konfigurasi project Firebase milik pengembang dan uji penerimaan. Potensi lanjutan dalam sumber: QR/geofence, pengingat jurnal, dukungan sekolah jamak, penyimpanan foto khusus, backup otomatis. Belum termasuk dalam paket. Laporan final sebaiknya memuat hasil nyata, URL Hosting dan tanggal uji yang benar setelah publikasi.
