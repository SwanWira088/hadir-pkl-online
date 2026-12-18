# CerePresence

CerePresence adalah aplikasi PKL untuk presensi, jurnal, tugas, pembinaan, laporan, dan pengelolaan akun.

## Menjalankan

Di Windows, buka `MULAI.cmd`, lalu pilih Demo atau Firebase. Demo memakai data simulasi lokal. Mode Firebase memakai akun dan data proyek yang sudah tercantum di `public/firebase-config.js`. Node.js 22 diperlukan agar server lokal bisa dijalankan.

Admin dapat membuat akun untuk empat role dari menu Direktori Akun. Akun login dibuat melalui Firebase Authentication dan profil disimpan ke Cloud Firestore. Kata sandi awal tidak disimpan di profil.

## Skrip opsional

- `TEST.cmd` menjalankan unit test dan Firestore Rules Emulator. Untuk penggunaan pertama, skrip memasang dependensi proyek; emulator memerlukan Java 21 dan internet.
- `DEPLOY.cmd` menguji perubahan, lalu meminta konfirmasi sebelum commit/push ke GitHub `main` dan deploy Hosting. Skrip ini memerlukan Git, akses akun GitHub/Firebase, serta koneksi internet. Firestore Rules dan indexes tidak ikut ter-deploy lewat skrip tersebut.
- `HOSTING.cmd` hanya menjalankan deploy Firebase Hosting.

Database tetap berada di Firebase, bukan di dalam ZIP. Aturan yang ada di `firestore.rules` harus sudah diterapkan pada proyek agar pembuatan akun admin baru diizinkan.
