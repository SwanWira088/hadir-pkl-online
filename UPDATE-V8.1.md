# CerePresence V8.1 — Motion & Interaction

**Perbaikan atas V8:** animasi bukan hanya pada awal login. Setiap halaman yang baru dirender menampilkan animasi masuk, komponen interaktif punya feedback, dan dashboard mendukung gestur horizontal antar menu pada area aman.

**Perubahan UI:**
- Reveal lebih terasa pada navigasi, konten baru, kartu, timeline, ring dan bar chart.
- Hover mouse pada tombol, tab, sidebar, kartu, daftar, filter, formulir, dan dropdown.
- Feedback tap/press di HP, keyboard Enter/Space, tombol tutup, dialog, filter dan pilihan tema.
- Geser horizontal kiri/kanan untuk berpindah menu via area kosong dan kartu di dalam dashboard. Gestur di field, tabel, tab, carousel dan tombol tetap dikelola fitur masing-masing. Dock mobile mempertahankan hold-drag-select bawaan.
- Partikel canvas dengan pergerakan lambat di lapisan dekorasi, tanpa efek cahaya mengikuti cursor. Grain V8 tetap ada.
- Reduced motion (aksesibilitas) mematikan animasi.
- Penyesuaian padding, line-height, dropdown, timeline, dua kolom, tabel, breakpoints 320–1920.

**File aplikasi:** `public/index.html`, `public/motion.js`, `public/tactile.css`.

**Keamanan:** pemasangan hanya tiga file UI + dokumen. Tidak menimpa `.git`, Firebase, Rules, indexes, data, logic bisnis, tes, atau tiga launcher utama. Installer menolak bila baseline file tidak sesuai; data lama dibackup di `backup-v81/` dan diabaikan Git.

**Versi GitHub yang diperiksa:** `199f394bb14fa16781264458c928b0e78922760f` (17 Desember 2026). Repo dapat berubah; cek `git fetch origin main` sebelum deploy. Jangan force push.
