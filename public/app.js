import { firebaseConfig, allowDemo } from './firebase-config.js';
import { demoStore } from './store.js';
import { brand, icon, rateCard, calendar, journalReminder, labelTables, attendanceRate } from './ui.js';
import { day, hm, shiftDay, fmtDate, clock, counts, defaults, isWorkDate, validConfig, esc, roles, statuses, monthRange } from './core.js';
const $ = s => document.querySelector(s), root = $('#app'), modal = $('#modal');
let store, me, data, unsub, view = 'home', month = day().slice(0, 7), studentFilter = '', statusFilter = '', journalFilter = '', busy = false, err = '', toastTimer, refreshSeq = 0;
let cohortFilter = "", renderedView = "";
const cap = s => String(s || '').replace(/^./, c => c.toUpperCase());
const pill = s => `<span class="pill ${esc(s)}">${esc(s === 'perbaikan' ? 'Perlu perbaikan' : cap(s))}</span>`;
const btn = (label, act, cls = '', extra = '') => `<button type="button" class="btn ${cls}" data-act="${act}" ${extra}>${label}</button>`;
const field = (name, label, value = '', type = 'text', extra = '') => `<label class="field">${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
const heading = (k, t, sub, right = '') => `<div class="heading">
      <div>
      <div class="eyebrow">${k}</div>
      <h1>${t}</h1>
      <p class="muted">${sub}</p>
      </div>${right}</div>`;
const empty = (s = 'Belum ada data.') => `<p class="empty">${s}</p>`;
function toast(s, e = false) {
    clearTimeout(toastTimer);
    let t = $('#toast');
    t.textContent = s;
    t.className = 'show' + (e ? ' err' : '');
    toastTimer = setTimeout(() => {
        t.className = '';
        t.textContent = '';
    }, 6000);
}
function showError(e) {
    const code = e?.code || '';
    toast(code.includes('permission-denied') ? 'Akses ditolak atau waktu/jadwal tidak cocok. Periksa koneksi, tanggal, jadwal dan hak akses.' : code.startsWith('auth/') ? 'Login atau permintaan akun gagal. Periksa data dan koneksi.' : e.message || String(e), true);
}
async function run(fn) {
    if (busy)
        return;
    busy = true;
    const controls = Array.from(document.querySelectorAll('[data-act],form button[type=submit]')).filter(x => !x.disabled);
    controls.forEach(x => x.disabled = true);
    try {
        await fn();
    }
    catch (e) {
        showError(e);
    }
    finally {
        busy = false;
        controls.forEach(x => x.disabled = false);
        if (me) {
            if (!modal.open) {
                document.activeElement?.blur();
                await refresh();
            }
        }
        else if (!root.querySelector("#login-form"))
            loginScreen();
    }
}
function loginScreen() {
    const animate = renderedView !== "login";
    renderedView = "login";
    root.innerHTML = `<div class="login">
      <section class="login-hero">${brand()}<div>
      <div class="eyebrow" >Ruang kerja praktik lapangan</div>
      <h1>Hadir hari ini.<br>Bertumbuh bersama.</h1>
      <p>Presensi, jurnal kegiatan, dan pemantauan PKL dalam satu ruang yang terhubung.</p>
      <div class="hero-art" aria-hidden="true">${[35, 60, 50, 85, 66, 100, 82].map(h => `<i style="height:${h}%"></i>`).join('')}</div>
      </div>
      <footer class="muted" style="color:#e3d7c8">CEREBRUM EDUKANESIA NUSANTARA</footer>
      </section>
      <main class="login-main" id="main">
      <div class="login-card">
      <div class="eyebrow">Portal pengguna</div>
      <h1>Selamat datang.</h1>
      <p class="muted">Masuk dengan akun yang disiapkan admin.</p>${err ? `<div class="error">${esc(err)}</div>` : ''}${store?.mode === 'firebase' ? `<form id="login-form" class="form">${field('email', 'Email', '', 'email', 'required autocomplete="username"')}${field('password', 'Kata sandi', '', 'password', 'required autocomplete="current-password"')}<button class="btn" type="submit">Masuk</button><button class="link" type="button" data-act="reset">Lupa kata sandi?</button>
      </form>` : store?.mode === 'demo' ? `<div class="banner">MODE DEMO • Data contoh hanya di browser ini. Bukan bukti presensi resmi.</div>
      <div class="form">${roles.map(r => btn('Masuk sebagai ' + cap(r), 'login:' + r, r === 'siswa' ? '' : 'secondary')).join('')}</div>` : `<div class="subtle">Firebase belum dikonfigurasi atau gagal dimuat. Periksa firebase-config.js dan koneksi.</div>`}<p class="note">CerePresence · Attend, Connect, Grow</p>
      </div>
      </main>
      </div>`;
    if (animate) root.querySelector(".login-card")?.classList.add("view-enter");
}
function menus() {
    const common = [['home', me.role === 'siswa' ? 'Beranda' : 'Dashboard'], ['attendance', me.role === 'siswa' ? 'Presensi' : 'Kehadiran'], ['journal', 'Jurnal'], ['report', 'Rekap']];
    return me.role === 'admin' ? [...common, ['users', 'Akun'], ['settings', 'Atur']] : common;
}
const nav = () => menus().map(([id, t]) => `<button data-act="nav:${id}" ${view === id ? 'aria-current="page"' : ''}><span class="symbol" aria-hidden="true">${icon(id)}</span><span>${t}</span></button>`).join('');
const nameOf = uid => data.users.find(u => u.id === uid)?.nama || uid;
const sorted = rs => [...rs].sort((a, b) => b.tanggal.localeCompare(a.tanggal) || String(a.uid).localeCompare(String(b.uid)));
const own = () => me.role === 'siswa';
const matchesCohort = row => !cohortFilter || row.angkatan === cohortFilter;
const matchingJournals = () => sorted(data.journals.filter(j => matchesCohort(j) && (!studentFilter || j.uid === studentFilter)));
const filtered = () => sorted(data.attendance.filter(a => matchesCohort(a) && (!studentFilter || a.uid === studentFilter) && (!statusFilter || a.status === statusFilter)));
function render() {
    if (!me) {
        loginScreen();
        return;
    }
    if (!data)
        return;
    const animate = renderedView !== view;
    renderedView = view;
    const focus = document.activeElement;
    const focusId = focus?.id;
    const navAction = focus?.dataset?.act;
    const navParent = focus?.closest(".bottom-nav") ? ".bottom-nav" : ".nav";
    root.innerHTML = `<div class="layout">
      <aside class="sidebar">${brand()}<div>
      <p class="eyebrow" style="color:#d6b99a;margin:0 8px 12px">Ruang ${esc(me.role)}</p>
      <nav class="nav" aria-label="Navigasi utama">${nav()}</nav>
      </div>
      <div class="side-bottom">
      <p>${esc(me.nama)}</p>
      <p class="muted" style="color:#d6b99a">${esc(me.role)}</p>${btn('Keluar', 'logout', 'secondary')}</div>
      </aside>
      <div class="main">
      <header class="topbar">${brand()}<span class="muted">Sistem Absensi PKL / ${menus().find(item => item[0] === view)?.[1] || 'Beranda'}</span>
      <div class="topbar-right"><span class="pill ${navigator.onLine && data.synced && store.mode === 'firebase' ? 'live' : ''}">${store.mode === 'demo' ? 'Demo lokal' : !navigator.onLine ? 'Offline' : data.synced ? '● Sinkron' : 'Sinkronisasi'}</span><span class="avatar">${esc(me.nama.slice(0, 1).toUpperCase())}</span>
      <div class="profile-name"><strong style="font-size:13px">${esc(me.nama)}</strong>
      <p class="muted">${cap(me.role)}</p>
      </div>${btn('Keluar', 'logout', 'secondary small')}</div>
      </header>
      <main id="main" class="content">${store.mode === 'demo' ? '<div class="banner no-print">Mode demo — data simulasi, waktu dari perangkat. Tidak berlaku sebagai bukti kehadiran.</div>' : ''}${err ? `<div class="error">${esc(err)}</div>` : ''}${store.mode === 'firebase' && !data.synced ? '<div class="banner">Data belum dikonfirmasi server. Tunggu sinkronisasi sebelum memakai rekap resmi.</div>' : ''}${!data.settings ? '<div class="banner">Jadwal PKL belum tersedia. Admin perlu menyimpan konfigurasi.</div>' : ''}${({ home: home, attendance: attendance, journal: journals, report: report, users: users, settings: settings }[view] || home)()}</main>
      </div>
      <nav class="bottom-nav" aria-label="Navigasi HP">${nav()}</nav>
      </div>`;
    labelTables(root);
    if (animate)
        root.querySelector(".content")?.classList.add("view-enter");
    if (focusId && ["month", "studentFilter", "statusFilter", "journalFilter", "cohortFilter"].includes(focusId))
        document.getElementById(focusId)?.focus({ preventScroll: true });
    else if (navAction?.startsWith("nav:"))
        Array.from(root.querySelectorAll(navParent + " button")).find(b => b.dataset.act === navAction)?.focus({ preventScroll: true });
    updateClock();
}
function updateClock() {
    let el = $('#live-clock');
    if (el)
        el.textContent = hm();
}
async function refresh() {
    if (!me || !store)
        return;
    let seq = ++refreshSeq;
    try {
        let d = await store.read();
        if (seq !== refreshSeq || !me)
            return;
        data = d;
        if (!modal.open && !busy && !root.querySelector('form :focus'))
            render();
    }
    catch (e) {
        err = e.message;
        render();
    }
}
function watch() {
    unsub?.();
    err = '';
    unsub = store.watch(() => refresh(), month, e => {
        err = e.code === 'failed-precondition' ? 'Indeks Firestore belum siap. Tunggu indeks selesai dibuat.' : 'Data gagal dimuat: ' + (e.code || e.message);
        refresh();
    });
}
async function enter(u) {
    me = u;
    view = 'home';
    month = day().slice(0, 7);
    studentFilter = statusFilter = journalFilter = cohortFilter = '';
    watch();
    await refresh();
}
function navigate(v) {
    if (!menus().some(m => m[0] === v))
        return;
    view = v;
    if (v === 'home' && month !== day().slice(0, 7)) {
        month = day().slice(0, 7);
        watch();
    }
    render();
    window.scrollTo(0, 0);
}
function stats(items) {
    return `<div class="cards">${items.map(([name, n, desc]) => `<section class="card stat">
      <div class="muted"><i class="dot"></i>${name}</div><strong>${n}</strong>
      <p class="muted">${desc}</p>
      </section>`).join('')}</div>`;
}
function table(rows, limit = Infinity) {
    return rows.length ? `<div class="table-wrap">
      <table>
      <thead>
      <tr>${own() ? '' : '<th>Siswa</th>'}<th>Tanggal</th><th>Masuk</th><th>Pulang</th><th>Status</th><th>Keterangan</th>
      </tr>
      </thead>
      <tbody>${rows.slice(0, limit).map(a => `<tr>${own() ? '' : `<td>${esc(nameOf(a.uid))}</td>`}<td>${fmtDate(a.tanggal)}</td><td>${clock(a.checkIn)}</td><td>${clock(a.checkOut)}</td><td>${pill(a.status)}</td><td>${esc(a.keterangan || '—')}</td>
      </tr>`).join('')}</tbody>
      </table>
      </div>` : empty('Belum ada catatan presensi.');
}
function chart(rows) {
    let today = day(), days = Array.from({ length: 7 }, (_, i) => shiftDay(today, i - 6)).filter(d => d.startsWith(month));
    let vals = days.map(d => rows.filter(a => a.tanggal === d && ['hadir', 'terlambat'].includes(a.status)).length), max = Math.max(1, ...vals);
    return `<div class="chart" role="img" aria-label="Grafik hadir dan terlambat: ${days.map((d, i) => d + ' ' + vals[i]).join(', ')}">${days.map((d, i) => `<div class="bar-col"><span class="bar-value">${vals[i]}</span>
      <div class="bar" style="height:${Math.max(2, vals[i] / max * 77)}%">
      </div><span>${d.slice(8)}</span>
      </div>`).join('')}</div>`;
}
function home() {
    let today = day(), rows = sorted(data.attendance), now = rows.filter(a => a.tanggal === today), c = counts(own() ? rows : now), pending = data.journals.filter(j => j.statusPersetujuan === 'menunggu').length, cur = now.find(a => a.uid === me.id), cfg = data.settings, work = cfg && isWorkDate(today, cfg), disabled = !work || store.mode === 'firebase' && (!navigator.onLine || !data.synced) ? 'disabled' : '';
    if (own())
        return heading('Beranda siswa', `Halo, ${esc(me.nama.split(' ')[0])}.`, 'Satu hari, satu catatan kemajuan.') + studentReminder(rows) + `<div class="two">
      <section class="card hero">
      <div class="eyebrow">Presensi hari ini · ${fmtDate(today)}</div>
      <div class="clock" id="live-clock">${hm()}</div>
      <p class="muted">WIB · jam perangkat sebagai tampilan${store.mode === 'firebase' ? '; waktu presensi divalidasi server' : ''}</p>
      <div>${cur ? pill(cur.status) : '<span class="pill">Belum check-in</span>'}</div>
      <p>${cur ? 'Masuk ' + clock(cur.checkIn) + ' · Pulang ' + clock(cur.checkOut) : work ? 'Siap mencatat kehadiran?' : 'Di luar hari kerja / periode PKL.'}</p>
      <div class="actions">${!cur ? btn('Check-in sekarang', 'checkin', '', disabled) + btn('Izin', 'leave:izin', 'secondary', disabled) + btn('Sakit', 'leave:sakit', 'secondary', disabled) : cur.checkIn && !cur.checkOut ? btn('Check-out sekarang', 'checkout', '', disabled) : '<span>Presensi hari ini sudah tercatat.</span>'}</div>
      </section>
      <section class="card">
      <div class="card-head">
      <h2>Jadwal PKL</h2><span class="pill">WIB</span>
      </div>
      <div class="list">${[['Jam masuk', cfg?.jamMasuk], ['Batas terlambat', cfg?.batasTerlambat], ['Jam pulang', cfg?.jamPulang], ['Tempat PKL', me.tempatPKL]].map(([k, v]) => `<div class="list-row"><span class="muted">${k}</span><strong>${esc(v || '—')}</strong>
      </div>`).join('')}</div>
      </section>
      </div>` + stats([['Hadir', c.hadir, 'Bulan berjalan'], ['Terlambat', c.terlambat, 'Bulan berjalan'], ['Izin / sakit', c.izin + c.sakit, 'Bulan berjalan'], ['Jurnal menunggu', pending, 'Bulan berjalan']]) + rateCard(rows) + `<section class="card">
      <div class="card-head">
      <h2>Riwayat terbaru</h2>${btn('Lihat semua', 'nav:attendance', 'secondary small')}</div>${table(rows, 5)}</section>`;
    return heading('Monitoring PKL', 'Dashboard kehadiran', fmtDate(today) + ' · data bulan berjalan', btn('Buka rekap', 'nav:report', 'secondary')) + stats([['Hadir hari ini', c.hadir, 'Tepat waktu'], ['Terlambat', c.terlambat, 'Hari ini'], ['Izin / sakit', c.izin + c.sakit, 'Hari ini'], ['Jurnal menunggu', pending, 'Bulan berjalan']]) + rateCard(rows) + `<div class="two">
      <section class="card">
      <div class="card-head">
      <h2>Kehadiran 7 hari</h2><span class="pill">Bulan ini</span>
      </div>
      <p class="muted">Hadir + terlambat · jumlah catatan</p>${chart(rows)}</section>
      <section class="card">
      <div class="card-head">
      <h2>Check-in hari ini</h2><span class="pill live">${store.mode === 'demo' ? 'Demo' : data.synced && navigator.onLine ? 'Real-time' : 'Belum sinkron'}</span>
      </div>${now.some(a => a.checkIn) ? `<div class="list">${now.filter(a => a.checkIn).sort((a, b) => clock(b.checkIn).localeCompare(clock(a.checkIn))).slice(0, 8).map(a => `<div class="list-row">
      <div><strong>${esc(nameOf(a.uid))}</strong>
      <p class="muted">${clock(a.checkIn)}</p>
      </div>${pill(a.status)}</div>`).join('')}</div>` : empty('Belum ada presensi hari ini.')}</section>
      </div>
      <section class="card">
      <div class="card-head">
      <h2>Jurnal perlu ditinjau</h2>${btn('Buka jurnal', 'nav:journal', 'secondary small')}</div>${data.journals.filter(j => j.statusPersetujuan === 'menunggu').slice(0, 4).map(j => `<div class="list-row">
      <div><strong>${esc(j.judul)}</strong>
      <p class="muted">${esc(nameOf(j.uid))} · ${fmtDate(j.tanggal)}</p>
      </div>${pill(j.statusPersetujuan)}</div>`).join('') || empty('Tidak ada jurnal menunggu.')}</section>`;
}
function studentReminder(rows) {
    const missing = journalReminder(rows, data.journals);
    if (!missing.length || (store.mode === 'firebase' && !data.synced))
        return '';
    return `<section class="card reminder no-print">
      <div>
      <h2>Jurnal belum diisi</h2>
      <p>${missing.length} tanggal kehadiran bulan ini belum memiliki jurnal.</p>
      </div>${btn('Buka jurnal', 'nav:journal', 'secondary')}</section>`;
}
function filters(withStatus = true) {
    return `<div class="filter no-print"><label for="month">Bulan</label><input id="month" type="month" value="${month}">${own() ? '' : `<label for="studentFilter">Siswa</label><select id="studentFilter"><option value="">Semua siswa</option>${data.users.filter(u => u.role === 'siswa').map(u => `<option value="${esc(u.id)}" ${studentFilter === u.id ? 'selected' : ''}>${esc(u.nama)}</option>`).join('')}</select>`}${own() ? '' : `<label for="cohortFilter">Angkatan</label><select id="cohortFilter"><option value="">Semua angkatan</option>${[...new Set([...data.users, ...data.attendance, ...data.journals].map(u => u.angkatan).filter(Boolean))].sort().map(y => `<option value="${esc(y)}" ${cohortFilter === y ? 'selected' : ''}>${esc(y)}</option>`).join('')}</select>`}${withStatus ? `<label for="statusFilter">Status</label><select id="statusFilter"><option value="">Semua status</option>${statuses.map(s => `<option ${statusFilter === s ? 'selected' : ''}>${s}</option>`).join('')}</select>` : ''}</div>`;
}
function attendance() {
    return heading('Presensi', 'Riwayat kehadiran', 'Catatan kehadiran berdasarkan bulan dan status.', me.role === 'admin' ? btn('Catat alfa', 'alfa', 'secondary') : '') + `<section class="card">${filters()}<div class="spaced">${table(filtered())}</div>
      </section>` + (own() || studentFilter ? calendar(month, data.attendance.filter(a => matchesCohort(a) && (!studentFilter || a.uid === studentFilter)), data.settings) : '');
}
function photo(j) {
    return /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(j.fotoBukti || '') ? `<img class="evidence" src="${esc(j.fotoBukti)}" alt="Foto bukti kegiatan" loading="lazy">` : '';
}
function journalList(rs, controls = true) {
    return rs.length ? rs.map(j => `<article class="card">
      <div class="card-head">
      <div>
      <h2>${esc(j.judul)}</h2>
      <p class="muted">${own() ? '' : esc(nameOf(j.uid)) + ' · '}${fmtDate(j.tanggal)}</p>
      </div>${pill(j.statusPersetujuan)}</div>
      <p class="journal-text">${esc(j.uraian)}</p>${photo(j)}${j.catatanPembimbing ? `<div class="subtle">Catatan pembimbing: ${esc(j.catatanPembimbing)}</div>` : ''}${controls ? `<div class="actions spaced no-print">${own() && j.statusPersetujuan !== 'disetujui' ? btn('Ubah jurnal', 'editj:' + esc(j.id), 'secondary') : !own() && j.statusPersetujuan === 'menunggu' ? btn('Setujui / tinjau', 'review:' + esc(j.id)) : ''}</div>` : ''}</article>`).join('') : empty('Belum ada jurnal.');
}
function journals() {
    let rs = matchingJournals().filter(j => !journalFilter || j.statusPersetujuan === journalFilter);
    return heading('Catatan harian', 'Jurnal kegiatan', 'Dokumentasikan pekerjaan dan dapatkan persetujuan pembimbing.', own() ? btn('＋ Tulis jurnal', 'newj') : '') + `<section class="card">${filters(false)}<div class="filter spaced"><label for="journalFilter">Persetujuan</label><select id="journalFilter"><option value="">Semua</option>${['menunggu', 'disetujui', 'perbaikan'].map(s => `<option value="${s}" ${journalFilter === s ? 'selected' : ''}>${cap(s)}</option>`).join('')}</select>
      </div>
      </section>` + journalList(rs);
}
function report() {
    let rs = filtered(), js = matchingJournals(), c = counts(rs);
    return heading('Dokumentasi', 'Rekap bulanan', 'Rekap presensi dan jurnal berdasarkan pilihan bulan.', `<div class="actions no-print">${btn('Unduh PDF', 'pdf') + btn('Cetak / PDF foto', 'print', 'secondary')}${btn('CSV', 'csv', 'secondary')}${me.role === 'admin' ? btn('Backup JSON', 'backup', 'secondary') : ''}</div>`) + `<section class="card no-print">${filters()}<p class="note spaced">Filter angkatan dan siswa berlaku untuk presensi dan jurnal; status hanya untuk presensi.</p>
      </section>
      <p class="print-only">${store.mode === 'demo' ? 'SIMULASI — ' : !data.synced ? 'BELUM DIKONFIRMASI SERVER — ' : ''}Periode ${month} · ${esc(studentFilter ? nameOf(studentFilter) : own() ? me.nama : 'Semua siswa')} · ${fmtDate(day())}${cohortFilter ? ' · Angkatan ' + esc(cohortFilter) : ''}</p>
      <div class="report-summary">${statuses.map(s => `<div class="card">${pill(s)}<strong>${c[s]}</strong>
      </div>`).join('')}</div>${rateCard(rs)}<section class="card">
      <div class="card-head">
      <h2>Rekap kehadiran</h2><span class="muted">${rs.length} catatan</span>
      </div>${table(rs)}</section>
      <h2>Jurnal kegiatan</h2>${journalList(js, false)}`;
}
function users() {
    if (me.role !== 'admin')
        return '';
    return heading('Administrasi', 'Akun pengguna', 'Buat akun Auth di Firebase Console, lalu daftarkan UID di sini.', btn('＋ Daftar profil', 'newu')) + `<section class="card">
      <div class="table-wrap">
      <table>
      <thead>
      <tr><th>Nama</th><th>Email</th><th>Peran</th><th>Kelas / PKL</th><th>Status</th><th>Aksi</th>
      </tr>
      </thead>
      <tbody>${data.users.map(u => `<tr><td>${esc(u.nama)}</td><td>${esc(u.email)}</td><td>${esc(u.role)}</td><td>${esc(u.kelas)} / ${esc(u.tempatPKL)}</td><td>${pill(u.aktif ? 'aktif' : 'nonaktif')}</td><td>${u.id === me.id ? 'Akun sendiri' : btn('Ubah', 'editu:' + esc(u.id), 'secondary small')}</td>
      </tr>`).join('')}</tbody>
      </table>
      </div>
      </section>`;
}
function settings() {
    if (me.role !== 'admin')
        return '';
    const c = data.settings || defaults;
    return heading('Administrasi', 'Pengaturan PKL', 'Konfigurasi waktu dan periode aktif. Seluruh waktu memakai WIB.') + `<section class="card">
      <form id="settings-form" class="form">
      <h2>Jadwal & periode</h2>
      <div class="form-grid">${field('jamMasuk', 'Jam masuk', c.jamMasuk, 'time', 'required')}${field('batasTerlambat', 'Batas terlambat', c.batasTerlambat, 'time', 'required')}${field('jamPulang', 'Jam pulang', c.jamPulang, 'time', 'required')}${field('mulai', 'Mulai PKL', c.mulai, 'date', 'required')}${field('selesai', 'Selesai PKL', c.selesai, 'date', 'required')}</div><label>Hari kerja</label>
      <div class="weekdays">${['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((s, i) => `<label><input type="checkbox" name="hariKerja" value="${i}" ${c.hariKerja.includes(i) ? 'checked' : ''}>${s}</label>`).join('')}</div><button type="submit" class="btn">Simpan pengaturan</button>
      </form>
      </section>`;
}
function dialog(title, body) {
    modal.innerHTML = `<h2 id="dialog-title">${title}</h2>${body}<div class="actions spaced">${btn('Tutup', 'close', 'secondary')}</div>`;
    modal.showModal();
}
function journalDialog(j) {
    let dates = sorted(data.attendance.filter(a => a.uid === me.id && ['hadir', 'terlambat'].includes(a.status) && !data.journals.some(x => x.tanggal === a.tanggal && x.id !== j?.id)));
    if (!j && !dates.length) {
        toast('Check-in pada hari kerja sebelum menulis jurnal.', true);
        return;
    }
    dialog(j ? 'Ubah jurnal' : 'Tulis jurnal', `<form id="journal-form" class="form"><label class="field">Tanggal<select name="tanggal" ${j ? 'disabled' : ''}>${(j ? [j] : dates).map(a => `<option value="${a.tanggal}">${fmtDate(a.tanggal)}</option>`).join('')}</select></label>${field('judul', 'Judul kegiatan', j?.judul, 'text', 'required maxlength="120"')}<label class="field">Uraian kegiatan<textarea name="uraian" maxlength="4000" required>${esc(j?.uraian || '')}</textarea></label><label class="field">Foto bukti (opsional)<input name="foto" type="file" accept="image/jpeg,image/png,image/webp"><span class="note">Foto diperkecil otomatis. Jangan unggah informasi rahasia.</span></label>${j ? `<label><input name="hapusFoto" type="checkbox"> Hapus foto lama</label>` : ''}<button class="btn" type="submit">Simpan jurnal</button>
      </form>`);
    modal.dataset.jid = j?.id || '';
}
function userDialog(u) {
    dialog(u ? 'Ubah profil' : 'Daftar profil', `<form id="user-form" class="form">${field('uid', 'UID Firebase Auth', u?.id || '', 'text', `required pattern="[A-Za-z0-9_-]{1,128}" ${u ? 'readonly' : ''}`)}${field('nama', 'Nama lengkap', u?.nama, 'text', 'required maxlength="100"')}${field('email', 'Email', u?.email, 'email', 'required maxlength="150"')}<label class="field">Peran<select name="role">${roles.map(r => `<option ${u?.role === r ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
      <div class="form-grid">${field('kelas', 'Kelas', u?.kelas, 'text', 'maxlength="80"')}${field('tempatPKL', 'Tempat PKL', u?.tempatPKL, 'text', 'maxlength="150"')}${field('angkatan', 'Angkatan', u?.angkatan || day().slice(0, 4), 'text', 'required maxlength="20"')}</div><label><input type="checkbox" name="aktif" ${u?.aktif === false ? '' : 'checked'}> Akun aktif</label><button type="submit" class="btn">Simpan profil</button>
      </form>`);
}
async function compress(file) {
    if (!file || !file.size)
        return '';
    if (file.size > 10 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
        throw Error('Pilih foto JPG/PNG/WebP maksimal 10 MB');
    let bmp = await createImageBitmap(file);
    let factor = Math.min(1, 720 / Math.max(bmp.width, bmp.height));
    let c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * factor));
    c.height = Math.max(1, Math.round(bmp.height * factor));
    let ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    let result = c.toDataURL('image/jpeg', .65);
    if (result.length > 190000)
        result = c.toDataURL('image/jpeg', .3);
    if (result.length > 190000)
        throw Error('Foto terlalu kompleks. Pilih foto lebih kecil.');
    return result;
}
function download(name, text, type) {
    let url = URL.createObjectURL(new Blob([text], { type })), a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function csvCell(s) {
    let v = String(s ?? '');
    if (/^[\s]*[=+@\-\t\r]/.test(v))
        v = "'" + v;
    return '"' + v.replaceAll('"', '""') + '"';
}
async function exportPDF() {
    let rs = filtered(), js = matchingJournals();
    try {
        const { jsPDF } = await import('https://cdn.jsdelivr.net/npm/jspdf@2.5.2/+esm');
        const pdf = new jsPDF();
        let y = 18;
        function line(t, size = 10) {
            pdf.setFontSize(size);
            for (let s of pdf.splitTextToSize(String(t), 180)) {
                if (y > 278) {
                    pdf.addPage();
                    y = 18;
                }
                pdf.text(s, 15, y);
                y += size * .48 + 2;
            }
        }
        line('CerePresence | Rekap PKL', 19);
        line((store.mode === 'demo' ? 'SIMULASI - ' : '') + 'Periode ' + month + ' / ' + (own() ? me.nama : studentFilter ? nameOf(studentFilter) : 'Semua siswa'));
        if (cohortFilter)
            line('Angkatan ' + cohortFilter);
        line(statuses.map(s => s + ': ' + counts(rs)[s]).join(' | '));
        const rate = attendanceRate(rs);
        line('Persentase kehadiran tercatat: ' + (rate === null ? '—' : rate + '%') + ' (berdasarkan catatan).');
        y += 4;
        for (let r of rs)
            line(`${r.tanggal} | ${nameOf(r.uid)} | ${r.status} | ${clock(r.checkIn)} - ${clock(r.checkOut)} | ${r.keterangan || ''}`);
        y += 6;
        line('Jurnal kegiatan', 15);
        for (let j of js) {
            line(`${j.tanggal} | ${nameOf(j.uid)} | ${j.statusPersetujuan}`, 11);
            line(j.judul);
            line(j.uraian);
            if (j.catatanPembimbing)
                line('Catatan: ' + j.catatanPembimbing);
            if (j.fotoBukti)
                line('Foto bukti tersedia di website. Gunakan cetak PDF untuk menyertakannya.');
            y += 4;
        }
        pdf.save(`CerePresence-Rekap-${month}.pdf`);
    }
    catch {
        toast('Gunakan Simpan sebagai PDF pada dialog cetak.');
        window.print();
    }
}
root.addEventListener('change', e => {
    let t = e.target;
    if (t.id === 'month' && /^\d{4}-(0[1-9]|1[0-2])$/.test(t.value)) {
        month = t.value;
        watch();
        refresh();
    }
    else if (t.id === 'studentFilter') {
        studentFilter = t.value;
        render();
    }
    else if (t.id === 'statusFilter') {
        statusFilter = t.value;
        render();
    }
    else if (t.id === 'cohortFilter') {
        cohortFilter = t.value;
        render();
    }
    else if (t.id === 'journalFilter') {
        journalFilter = t.value;
        render();
    }
});
document.addEventListener('click', async (e) => {
    let b = e.target.closest('[data-act]');
    if (!b || b.disabled || busy)
        return;
    let [act, id] = b.dataset.act.split(':');
    if (act === 'login')
        return run(async () => enter(await store.login(id)));
    if (act === 'logout')
        return run(async () => {
            unsub?.();
            await store.logout();
            clearTimeout(toastTimer);
            $("#toast").className = "";
            $("#toast").textContent = "";
            me = null;
            data = null;
            loginScreen();
        });
    if (act === 'nav')
        return navigate(id);
    if (act === 'close') {
        modal.close();
        refresh();
        return;
    }
    if (act === 'reset') {
        let email = $('#login-form input[name=email]').value;
        if (!email)
            return toast('Isi email terlebih dahulu.', true);
        return run(async () => {
            await store.reset(email);
            toast('Jika akun terdaftar, periksa email reset kata sandi.');
        });
    }
    if (!me)
        return;
    if (act === 'checkin' || act === 'checkout') {
        if (!own())
            return;
        return run(async () => {
            act === 'checkin' ? await store.attend('checkin') : await store.checkout();
            toast('Presensi berhasil dicatat.');
        });
    }
    if (act === 'leave' && own())
        return dialog('Pengajuan ' + id, `<form id="leave-form" class="form"><input type="hidden" name="status" value="${id}"><label class="field">Keterangan<textarea name="keterangan" required maxlength="500"></textarea></label><button class="btn" type="submit">Kirim ${id}</button>
      </form>`);
    if (act === 'newj' && own())
        return journalDialog(null);
    if (act === 'editj' && own())
        return journalDialog(data.journals.find(j => j.id === id));
    if (act === 'review' && !own()) {
        modal.dataset.jid = id;
        return dialog('Tinjau jurnal', `<form id="review-form" class="form"><label class="field">Keputusan<select name="status"><option value="disetujui">Disetujui</option><option value="perbaikan">Perlu perbaikan</option></select></label><label class="field">Catatan pembimbing<textarea name="catatan" maxlength="500"></textarea></label><button class="btn" type="submit">Simpan keputusan</button>
      </form>`);
    }
    if (act === 'newu' && me.role === 'admin')
        return userDialog();
    if (act === 'editu' && me.role === 'admin')
        return userDialog(data.users.find(u => u.id === id));
    if (act === 'alfa' && me.role === 'admin')
        return dialog('Catat alfa', `<form id="alfa-form" class="form"><label class="field">Siswa<select name="uid" required>${data.users.filter(u => u.role === 'siswa').map(u => `<option value="${esc(u.id)}">${esc(u.nama)}</option>`).join('')}</select></label>${field('tanggal', 'Tanggal', shiftDay(day(), -1), 'date', `required max="${shiftDay(day(), -1)}"`)}<p class="note">Hanya hari kerja yang sudah lewat tanpa catatan presensi.</p><button class="btn" type="submit">Catat alfa</button>
      </form>`);
    if (['csv', 'pdf', 'print', 'backup'].includes(act) && store.mode === 'firebase' && (!navigator.onLine || !data.synced)) {
        return toast('Tunggu data dikonfirmasi server sebelum mengekspor.', true);
    }
    if (act === 'print')
        return window.print();
    if (act === 'csv') {
        let rows = [['Nama', 'Tanggal', 'Masuk WIB', 'Pulang WIB', 'Status', 'Keterangan'], ...filtered().map(r => [nameOf(r.uid), r.tanggal, clock(r.checkIn), clock(r.checkOut), r.status, r.keterangan])];
        return download(`CerePresence-${month}.csv`, '\ufeff' + rows.map(r => r.map(csvCell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
    }
    if (act === 'pdf')
        return exportPDF();
    if (act === 'backup' && me.role === 'admin')
        return download(`CerePresence-backup-${month}.json`, JSON.stringify({ format: 'hadir-v1', mode: store.mode, month, ...data }, null, 2), 'application/json');
});
document.addEventListener('submit', e => {
    let form = e.target;
    e.preventDefault();
    let f = new FormData(form), get = k => String(f.get(k) || '').trim();
    if (form.id === 'login-form')
        return run(async () => enter(await store.login(get('email'), String(f.get('password')))));
    if (!me)
        return;
    run(async () => {
        if (form.id === 'leave-form' && own()) {
            if (!get('keterangan'))
                throw Error('Keterangan wajib');
            await store.attend(get('status'), get('keterangan'));
        }
        else if (form.id === 'journal-form' && own()) {
            let old = data.journals.find(j => j.id === modal.dataset.jid);
            let pic = old?.fotoBukti || '';
            if (f.has('hapusFoto'))
                pic = '';
            if (f.get('foto')?.size)
                pic = await compress(f.get('foto'));
            if (!get('judul') || !get('uraian'))
                throw Error('Judul dan uraian wajib');
            await store.journal({ tanggal: old?.tanggal || get('tanggal'), judul: get('judul'), uraian: get('uraian'), fotoBukti: pic });
        }
        else if (form.id === 'review-form' && !own()) {
            if (get('status') === 'perbaikan' && !get('catatan'))
                throw Error('Isi catatan perbaikan');
            await store.review(modal.dataset.jid, get('status'), get('catatan'));
        }
        else if (form.id === 'user-form' && me.role === 'admin') {
            await store.userSave(get('uid'), { nama: get('nama'), email: get('email'), role: get('role'), kelas: get('kelas'), tempatPKL: get('tempatPKL'), angkatan: get('angkatan'), aktif: f.has('aktif') });
        }
        else if (form.id === 'settings-form' && me.role === 'admin') {
            let c = { jamMasuk: get('jamMasuk'), batasTerlambat: get('batasTerlambat'), jamPulang: get('jamPulang'), mulai: get('mulai'), selesai: get('selesai'), hariKerja: f.getAll('hariKerja').map(Number) };
            if (!validConfig(c))
                throw Error('Periksa urutan jam, periode dan hari kerja.');
            await store.settings(c);
        }
        else if (form.id === 'alfa-form' && me.role === 'admin') {
            await store.alfa(get('uid'), get('tanggal'));
        }
        else
            return;
        if (modal.open)
            modal.close();
        toast('Data berhasil disimpan.');
    });
});
modal.addEventListener('close', () => {
    if (me && !busy)
        refresh();
});
window.addEventListener('online', () => refresh());
window.addEventListener('offline', () => refresh());
setInterval(updateClock, 1000);
try {
    if (firebaseConfig.apiKey && firebaseConfig.projectId) {
        const { firebaseStore } = await import('./firebase-store.js');
        store = await firebaseStore(firebaseConfig);
        let u = await store.restore();
        if (u)
            await enter(u);
        else
            loginScreen();
    }
    else if (allowDemo) {
        store = demoStore();
        loginScreen();
    }
    else
        loginScreen();
}
catch (e) {
    err = 'Tidak dapat memulai Firebase: ' + (e.code || e.message);
    loginScreen();
}
