import { workspaceUI } from './expansion-ui.js?v=4.2.0';
import { excelWorkbook } from './excel.js?v=4.2.0';
import { installCerePresence, startPWA } from './pwa.js?v=4.2.0';
import { firebaseConfig, allowDemo } from './firebase-config.js?v=4.2.0';
import { defaultTheme, normalizeTheme, applyTheme } from './theme.js?v=4.2.0';
import { fillTemplate, templateMarkup, typewriter, evaluationCard, bindSlidingNav, prepareForms } from './workspace.js?v=4.2.0';
import { demoStore } from './store.js?v=4.2.0';
import { brand, icon, rateCard, calendar, journalReminder, labelTables, attendanceRate } from './ui.js?v=4.2.0';
import { day, hm, shiftDay, fmtDate, clock, counts, defaults, isWorkDate, validConfig, esc, roles, statuses, monthRange } from './core.js?v=4.2.0';
const $ = s => document.querySelector(s), root = $('#app'), modal = $('#modal');
let store, me, data, unsub, view = 'home', month = day().slice(0, 7), studentFilter = '', statusFilter = '', journalFilter = '', busy = false, err = '', toastTimer, refreshSeq = 0;
let extra = {tasks:[],leaveRequests:[],companies:[],placements:[],activityLog:[]}, extraError='', extraReady=false;
let stopExtra;
const productivity = workspaceUI({getContext:()=>({me,data,extra,extraError,extraReady,store}),dialog,run,navigate,refresh,toast});
startPWA();
let cohortFilter = "", renderedView = "", currentTheme = { ...defaultTheme }, accountSearch = "";
const cap = s => String(s || '').replace(/^./, c => c.toUpperCase());
const pill = s => `<span class="pill ${esc(s)}">${esc(s === 'perbaikan' ? 'Perlu perbaikan' : cap(s))}</span>`;
const btn = (label, act, cls = '', extra = '') => `<button type="button" class="btn ${cls}" data-act="${act}" ${extra}>${label}</button>`;
const field = (name, label, value = '', type = 'text', extra = '') => `<label class="field">${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
const heading = (k, t, sub, right = '') => `<div class="heading">
      <div>
      <h1>${t}</h1>
      ${sub && /^(Filter|Presensi dan jurnal)/.test(sub) ? `<p class="muted">${sub}</p>` : ''}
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
    toast(code.includes('permission-denied') ? 'Akses ditolak. Periksa jadwal dan izin akun.' : code.startsWith('auth/') ? 'Login gagal. Periksa data dan koneksi.' : e.message || String(e), true);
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
    const animate = renderedView !== 'login';
    renderedView = 'login';
    applyTheme(defaultTheme);
    const auth = store?.mode === 'firebase' ? templateMarkup('auth-form-template') :
        store?.mode === 'demo' ? `<div class="banner">MODE DEMO · Data lokal, bukan presensi resmi.</div>
        <div class="form spaced">${roles.map(r => btn('Masuk sebagai ' + cap(r), 'login:' + r, r === 'siswa' ? '' : 'secondary')).join('')}</div>` :
        '<div class="subtle">Firebase belum dikonfigurasi atau gagal dimuat. Periksa konfigurasi dan koneksi.</div>';
    root.replaceChildren(fillTemplate('login-template', { brand: brand(), auth, error: err ? `<div class="error">${esc(err)}</div>` : '' }));
    prepareForms(root);
    bindSlidingNav(root, navigate);
    if (animate) {
        root.querySelector('.login-card')?.classList.add('view-enter');
        typewriter(root.querySelector('.type-line'));
    }
}
function menus() {
    const common = [['home', me.role === 'siswa' ? 'Beranda' : me.role === 'instruktur' ? 'Ruang PKL' : 'Dashboard'],
        ['attendance', 'Presensi'], ['journal', 'Jurnal'], ['report', 'Rekap'], ['mentoring', 'Pembinaan'], ['work','Ruang kerja']];
    if (me.role === 'admin') common.push(['users', 'Akun'], ['settings', 'Atur']);
    return common;
}
function canReview() { return ['admin', 'pembimbing'].includes(me?.role); }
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
    const oldNavScroll = ['.nav', '.bottom-nav'].map(selector => root.querySelector(selector)?.scrollLeft || 0);
    const page = ({ home, attendance, journal: journals, report, users, settings, mentoring, appearance, work:()=>productivity.render() }[view] || home)();
    const status = store.mode === 'demo' ? 'Demo lokal' : !navigator.onLine ? 'Offline' : data.synced ? (me.role === 'instruktur' ? 'Data server' : '● Sinkron') : 'Belum sinkron';
    const banners = [
        store.mode === 'demo' ? '<div class="banner no-print">Mode demo · Data simulasi.</div>' : '',
        err ? `<div class="error">${esc(err)}</div>` : '',
        store.mode === 'firebase' && !data.synced ? '<div class="banner">Data belum dikonfirmasi server.</div>' : '',
        !data.settings ? '<div class="banner">Jadwal PKL belum tersedia.</div>' : ''
    ].filter(Boolean).join('');
    const person = `<span class="pill" role="status">${status}</span><span class="avatar">${esc(me.nama.slice(0,1).toUpperCase())}</span>
        <span class="profile-name">${esc(me.nama)}<small>${esc(cap(me.role))}</small></span>
        <div class="x-header-actions">${btn('Cari','x-palette','secondary small')}${btn('<span class="notice-full">Notifikasi '+productivity.unread()+'</span><span class="notice-compact">Notif. '+productivity.unread()+'</span>','x-tab:notifications','secondary small', 'aria-label="Notifikasi '+productivity.unread()+'"')}${btn('Instal','install','secondary small')}</div>${btn('Tema', 'nav:appearance', 'secondary small', view === 'appearance' ? 'aria-current="page"' : '')}${btn('Keluar', 'logout', 'secondary small')}`;
    const slots = { brand: brand(), person, role: esc(cap(me.role)), nav: nav(),
        crumb: 'CEREPRESENCE / ' + esc(menus().find(item => item[0] === view)?.[1] || 'Tampilan'), today: esc(fmtDate(day())), banners, page, help: `<span>CerePresence · V4.2</span><button type="button" class="help-link" data-act="feedback">${me.role === 'admin' ? 'Masukan pengguna' : 'Bantuan · Kirim masukan'}</button>` };
    const layout = root.querySelector('.layout');
    const menuKey = menus().map(([id, label]) => `${id}:${label}`).join('|');
    if (layout?.dataset.menuKey === menuKey) {
        // Keep both nav DOM nodes alive. Only update their active state and page content.
        for (const node of layout.querySelectorAll('[data-slot]')) {
            if (node.dataset.slot === 'nav') {
                for (const button of node.querySelectorAll('button[data-act]')) {
                    if (button.dataset.act === 'nav:' + view) button.setAttribute('aria-current', 'page');
                    else button.removeAttribute('aria-current');
                }
            } else if (slots[node.dataset.slot] !== undefined) {
                node.innerHTML = slots[node.dataset.slot];
            }
        }
    } else {
        root.replaceChildren(fillTemplate('workspace-template', slots));
        root.querySelector('.layout').dataset.menuKey = menuKey;
        ['.nav', '.bottom-nav'].forEach((selector, i) => {
            const bar = root.querySelector(selector);
            if (bar) bar.scrollLeft = oldNavScroll[i];
        });
    }
    const pageNode = root.querySelector('.page');
    pageNode.dataset.page = view;
    pageNode.classList.remove('view-enter');
    bindSlidingNav(root, navigate);
    prepareForms(root);
    if (view === 'appearance') {
        const form = $('#theme-form');
        form.elements.mode.value = currentTheme.mode;
        form.elements.accent.value = currentTheme.accent;
    }
    if (view === 'users') {
        $('#account-search').value = accountSearch;
        filterAccounts();
    }
    labelTables(root);
    if (animate)
        root.querySelector(".page")?.classList.add("view-enter");
    if (focusId && ["account-search", "month", "studentFilter", "statusFilter", "journalFilter", "cohortFilter"].includes(focusId))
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
        if (!modal.open && !busy && !productivity.isDragging() && !root.querySelector('[data-dragging], form :focus, #account-search:focus') && !(view === 'appearance' && root.querySelector('#theme-form')))
            render();
    }
    catch (e) {
        err = e.message;
        if (!modal.open && !root.querySelector('[data-dragging], form :focus')) render();
    }
}
function watch() {
    unsub?.();
    err = '';
    unsub = store.watch(ok => { if (ok === true) err = ''; refresh(); }, month, e => {
        err = e.code === 'failed-precondition' ? 'Indeks Firestore belum siap. Tunggu indeks selesai dibuat.' : 'Data gagal dimuat: ' + (e.code || e.message);
        refresh();
    });
}
async function enter(u) {
    me = u;
    stopExtra?.(); productivity.reset(); extra={tasks:[],leaveRequests:[],companies:[],placements:[],activityLog:[]}; extraError=''; extraReady=false;
    currentTheme = { ...defaultTheme };
    try { currentTheme = normalizeTheme(await store.themeRead()); }
    catch { toast('Tema tersimpan belum dapat dimuat.', true); }
    applyTheme(currentTheme);
    accountSearch = '';
    view = 'home';
    month = day().slice(0, 7);
    studentFilter = statusFilter = journalFilter = cohortFilter = '';
    watch();
    stopExtra=store.expansion.watch((values,ready=true)=>{extra=values;extraReady=ready;refresh();}, e=>{extraError='Modul tambahan gagal dimuat: '+(e.code||e.message)+'. Periksa indeks dan aturan V4.';refresh();});
    await refresh();
}
function previewTheme() {
    const form = $('#theme-form');
    if (form) applyTheme({ mode: form.elements.mode.value, accent: form.elements.accent.value });
}
root.addEventListener('input', e => {
    if (e.target.id === 'account-search') { accountSearch = e.target.value; filterAccounts(); }
    if (e.target.closest('#theme-form')) previewTheme();
});
function navigate(v) {
    if (busy || !me) return;
    if (view === 'appearance' && v !== 'appearance') applyTheme(currentTheme);
    if (v !== 'appearance' && !menus().some(m => m[0] === v))
        return;
    if (view === v) return;
    view = v;
    accountSearch = '';
    if (v === 'home' && month !== day().slice(0, 7)) {
        month = day().slice(0, 7);
        watch();
    }
    render();
    window.scrollTo(0, 0);
}
function stats(items) {
    return `<div class="cards stat-ledger">${items.map(([name, n, desc]) => `<section class="stat">
      <div class="muted"><i class="dot"></i>${name}</div><strong>${n}</strong>
      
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
    if (me.role === 'instruktur') return instructorHome();
    let today = day(), rows = sorted(data.attendance), now = rows.filter(a => a.tanggal === today), c = counts(own() ? rows : now), pending = data.journals.filter(j => j.statusPersetujuan === 'menunggu').length, cur = now.find(a => a.uid === me.id), cfg = data.settings, work = cfg && isWorkDate(today, cfg), disabled = !work || store.mode === 'firebase' && (!navigator.onLine || !data.synced) ? 'disabled' : '';
    if (own())
        return heading('Beranda siswa', `Halo, ${esc(me.nama.split(' ')[0])}.`, 'Presensi dan kegiatan hari ini.') + studentReminder(rows) + `<div class="two">
      <section class="card hero">
      <div class="eyebrow">Presensi hari ini · ${fmtDate(today)}</div>
      <div class="clock" id="live-clock">${hm()}</div>
      <p class="muted">WIB${store.mode === 'firebase' ? ' · presensi divalidasi server' : ''}</p>
      <div>${cur ? pill(cur.status) : '<span class="pill">Belum check-in</span>'}</div>
      <p>${cur ? 'Masuk ' + clock(cur.checkIn) + ' · Pulang ' + clock(cur.checkOut) : work ? 'Siap mencatat kehadiran?' : 'Di luar hari kerja / periode PKL.'}</p>
      <div class="actions">${!cur ? btn('Check-in sekarang', 'checkin', '', disabled) + btn('Ajukan izin', 'x-leave:izin', 'secondary', disabled) + btn('Ajukan sakit', 'x-leave:sakit', 'secondary', disabled) : cur.checkIn && !cur.checkOut ? btn('Check-out sekarang', 'checkout', '', disabled) : '<span>Presensi hari ini sudah tercatat.</span>'}</div>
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
    return heading('Monitoring PKL / Ikhtisar', 'Dashboard kehadiran', fmtDate(today) + ' · data bulan berjalan', btn('Buka rekap', 'nav:report', 'secondary')) + stats([['Hadir hari ini', c.hadir, 'Tepat waktu'], ['Terlambat', c.terlambat, 'Hari ini'], ['Izin / sakit', c.izin + c.sakit, 'Hari ini'], ['Jurnal menunggu', pending, 'Bulan berjalan']]) + rateCard(rows) + `<div class="two">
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
    return heading('Presensi', 'Riwayat kehadiran', 'Filter bulan dan status.', me.role === 'admin' ? btn('Catat alfa', 'alfa', 'secondary') : '') + `<section class="card">${filters()}<div class="spaced">${table(filtered())}</div>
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
      <p class="journal-text">${esc(j.uraian)}</p>${photo(j)}${j.catatanPembimbing ? `<div class="subtle">Catatan pembimbing: ${esc(j.catatanPembimbing)}</div>` : ''}${controls ? `<div class="actions spaced no-print">${own() && j.statusPersetujuan !== 'disetujui' ? btn('Ubah jurnal', 'editj:' + esc(j.id), 'secondary') : canReview() && j.statusPersetujuan === 'menunggu' ? btn('Setujui / tinjau', 'review:' + esc(j.id)) : ''}</div>` : ''}</article>`).join('') : empty('Belum ada jurnal.');
}
function journals() {
    let rs = matchingJournals().filter(j => !journalFilter || j.statusPersetujuan === journalFilter);
    return heading('Catatan harian', 'Jurnal kegiatan', 'Catatan dan persetujuan kegiatan.', own() ? btn('＋ Tulis jurnal', 'newj') : '') + `<section class="card">${filters(false)}<div class="filter spaced"><label for="journalFilter">Persetujuan</label><select id="journalFilter"><option value="">Semua</option>${['menunggu', 'disetujui', 'perbaikan'].map(s => `<option value="${s}" ${journalFilter === s ? 'selected' : ''}>${cap(s)}</option>`).join('')}</select>
      </div>
      </section>` + journalList(rs);
}
function report() {
    let rs = filtered(), js = matchingJournals(), c = counts(rs);
    return heading('Dokumentasi', 'Rekap bulanan', 'Presensi dan jurnal per bulan.', `<div class="actions no-print">${btn('Unduh PDF', 'pdf') + btn('Cetak / PDF foto', 'print', 'secondary')}${btn('Excel .xlsx', 'xlsx', 'secondary')}${btn('CSV', 'csv', 'secondary')}${me.role === 'admin' ? btn('Backup JSON', 'backup', 'secondary') : ''}</div>`) + `<section class="card no-print">${filters()}<p class="note spaced">Filter status hanya untuk presensi.</p>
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
    if (me.role !== 'admin') return '';
    const active = data.users.filter(u => u.aktif && !u.dihapus).length;
    const registered = data.users.filter(u => !u.dihapus);
    const archived = data.users.filter(u => u.dihapus);
    const accountRow = u => `<article class="account-row" data-account-search="${esc([u.nama,u.email,u.role,u.tempatPKL,u.id].join(' ').toLowerCase())}">
          <div class="avatar">${esc(u.nama?.slice(0,1).toUpperCase())}</div><div class="account-identity"><h2>${esc(u.nama || 'Profil lama')}</h2><p class="muted">${esc(u.email || 'Email belum diisi')} · ${esc(cap(u.role))}</p><p class="note">${esc(u.tempatPKL || '—')}${u.instrukturUid ? ' · Instruktur: ' + esc(nameOf(u.instrukturUid)) : ''}</p></div>
          <div>${pill(u.dihapus ? 'dihapus' : u.aktif ? 'aktif' : 'nonaktif')}</div>
          <div class="actions">${u.role === 'admin' || u.id === me.id ? '<span class="note">Admin dilindungi</span>' : u.dihapus ? btn('Pulihkan profil', 'restoreu:' + esc(u.id), 'secondary small') : btn('Edit profil', 'editu:' + esc(u.id), 'secondary small') + btn('Hapus', 'archiveu:' + esc(u.id), 'danger small')}</div>
        </article>`;
    return heading('Administrasi / 01', 'Direktori akun', 'Daftar dan kelola profil UID.', btn('＋ Daftar profil', 'newu')) +
        `<section class="card backend-status"><div><p class="eyebrow">PENGELOLAAN AKUN</p><p>Buat email dan kata sandi di Firebase Authentication, lalu salin UID ke formulir Daftar profil.</p><p class="note">Hapus memindahkan profil ke arsip dan mencabut akses CerePresence. Akun Firebase Authentication dan riwayat PKL tetap ada. Pulihkan profil atau daftarkan UID yang sama untuk mengaktifkan kembali.</p></div><a class="btn secondary" href="https://console.firebase.google.com/project/hadir-pkl-wira/authentication/users" target="_blank" rel="noopener noreferrer">Buka Firebase ↗</a></section>` +
        `<div class="directory-intro"><strong>${active}</strong><span>akun aktif<br><small>${registered.length} profil terdaftar · ${archived.length} dihapus</small></span></div>
        <section class="card"><label class="field">Cari akun<input id="account-search" type="search" placeholder="Nama, email, peran, perusahaan"></label></section>
        <div class="account-list">${registered.map(accountRow).join('') || empty('Belum ada profil.')}</div>
        <section class="card spaced"><h2>Profil dihapus (${archived.length})</h2><p class="note">Riwayat tetap tersimpan. Pulihkan jika UID masih terdaftar di Firebase Authentication.</p><div class="account-list">${archived.map(accountRow).join('') || empty('Tidak ada profil dihapus.')}</div></section>`;
}
function filterAccounts() {
    for (const row of root.querySelectorAll('[data-account-search]')) row.hidden = !row.dataset.accountSearch.includes(accountSearch.toLowerCase());
}
function appearance() {
    return heading('Preferensi akun', 'Edit tampilan', 'Warna dan mode akunmu.') + templateMarkup('theme-template');
}
function instructorHome() {
    return heading('Perusahaan / Ruang instruktur', 'Bimbing dengan arah.', 'Pantau hanya siswa yang ditugaskan kepadamu.', btn('Muat ulang', 'reloadWorkspace', 'secondary')) +
        `<div class="directory-intro"><strong>${data.users.length}</strong><span>siswa binaan<br><small>Periode ${esc(month)}</small></span></div>` +
        stats([['Hadir', counts(data.attendance).hadir, 'Catatan bulan ini'], ['Terlambat', counts(data.attendance).terlambat, 'Catatan bulan ini'], ['Jurnal', data.journals.length, 'Kegiatan siswa'], ['Evaluasi', data.mentoring.length, 'Bulan ini']]) +
        `<section class="card"><div class="card-head"><h2>Siswa binaan</h2>${btn('Buka pembinaan', 'nav:mentoring', 'secondary')}</div>${data.users.map(u => `<div class="list-row"><div><strong>${esc(u.nama)}</strong><p class="muted">${esc(u.kelas)} · ${esc(u.tempatPKL)}</p></div>${btn('Evaluasi', 'evaluate:' + esc(u.id), 'secondary small')}</div>`).join('') || empty('Admin belum menugaskan siswa.')}</section>`;
}
function mentoring() {
    const instructor = me.role === 'instruktur';
    const pupils = data.users;
    const rows = instructor ? pupils.map(u => evaluationCard(data.mentoring.find(n => n.uid === u.id), u.nama, btn('Isi / ubah', 'evaluate:' + esc(u.id), 'secondary small'))) :
        data.mentoring.map(note => evaluationCard(note, nameOf(note.uid)));
    return heading('Ruang perusahaan', 'Pembinaan PKL', instructor ? 'Target dan evaluasi bulanan.' : 'Catatan dan nilai instruktur.', instructor ? btn('Muat ulang', 'reloadWorkspace', 'secondary') : '') +
        `<section class="card"><label for="month">Periode</label><input id="month" type="month" value="${esc(month)}"></section>` +
        (rows.join('') || empty(instructor ? 'Belum ada siswa binaan.' : 'Belum ada evaluasi untuk periode ini.'));
}
function evaluationDialog(uid) {
    if (me.role !== 'instruktur' || !data.users.some(u => u.id === uid)) return;
    const note = data.mentoring.find(n => n.uid === uid);
    dialog('Evaluasi · ' + esc(nameOf(uid)), templateMarkup('evaluation-template'));
    const form = $('#evaluation-form');
    form.elements.uid.value = uid;
    form.elements.score.value = note?.score ?? '';
    form.elements.target.value = note?.target ?? '';
    form.elements.feedback.value = note?.feedback ?? '';
}
function settings() {
    if (me.role !== 'admin')
        return '';
    const c = data.settings || defaults;
    return heading('Administrasi', 'Pengaturan PKL', 'Jadwal dan periode PKL · WIB.') + `<section class="card">
      <form id="settings-form" class="form">
      <h2>Jadwal & periode</h2>
      <div class="form-grid">${field('jamMasuk', 'Jam masuk', c.jamMasuk, 'time', 'required')}${field('batasTerlambat', 'Batas terlambat', c.batasTerlambat, 'time', 'required')}${field('jamPulang', 'Jam pulang', c.jamPulang, 'time', 'required')}${field('mulai', 'Mulai PKL', c.mulai, 'date', 'required')}${field('selesai', 'Selesai PKL', c.selesai, 'date', 'required')}</div><label>Hari kerja</label>
      <div class="weekdays">${['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((s, i) => `<label><input type="checkbox" name="hariKerja" value="${i}" ${c.hariKerja.includes(i) ? 'checked' : ''}>${s}</label>`).join('')}</div><button type="submit" class="btn">Simpan pengaturan</button>
      </form>
      </section>`;
}
function dialog(title, body, closeLabel = 'Tutup') {
    modal.innerHTML = `<h2 id="dialog-title">${title}</h2>${body}<div class="actions spaced">${btn(closeLabel, 'close', 'secondary')}</div>`;
    prepareForms(modal);
    modal.showModal();
    if (closeLabel === 'Batal') modal.querySelector('[data-act=close]')?.focus();
}
function journalDialog(j) {
    let dates = sorted(data.attendance.filter(a => a.uid === me.id && ['hadir', 'terlambat'].includes(a.status) && !data.journals.some(x => x.tanggal === a.tanggal && x.id !== j?.id)));
    if (!j && !dates.length) {
        toast('Check-in pada hari kerja sebelum menulis jurnal.', true);
        return;
    }
    dialog(j ? 'Ubah jurnal' : 'Tulis jurnal', `<form id="journal-form" class="form"><label class="field">Tanggal<select name="tanggal" ${j ? 'disabled' : ''}>${(j ? [j] : dates).map(a => `<option value="${a.tanggal}">${fmtDate(a.tanggal)}</option>`).join('')}</select></label>${field('judul', 'Judul kegiatan', j?.judul, 'text', 'required maxlength="120"')}<label class="field">Uraian kegiatan<textarea name="uraian" maxlength="4000" required>${esc(j?.uraian || '')}</textarea></label><label class="field">Foto bukti (opsional)<input name="foto" type="file" accept="image/jpeg,image/png,image/webp"><span class="note">Foto opsional. Hindari informasi rahasia.</span></label>${j ? `<label><input name="hapusFoto" type="checkbox"> Hapus foto lama</label>` : ''}<button class="btn" type="submit">Simpan jurnal</button>
      </form>`);
    modal.dataset.jid = j?.id || '';
}
function userDialog(u) {
    if (u?.role === 'admin') return;
    const restoring = u?.dihapus === true;
    dialog(restoring ? 'Pulihkan profil' : u ? 'Edit profil' : 'Daftar profil', templateMarkup('account-template'));
    const form = $('#user-form');
    for (const key of ['nama','email','role','kelas','tempatPKL','angkatan']) {
        if (u?.[key] !== undefined) form.elements[key].value = u[key];
    }
    form.elements.uid.value = u?.id || '';
    form.dataset.editing = u && !restoring ? 'yes' : 'no';
    form.elements.uid.readOnly = Boolean(u);
    form.elements.role.disabled = Boolean(u);
    form.elements.aktif.checked = restoring || u?.aktif !== false;
    if (restoring) form.querySelector('button[type=submit]').textContent = 'Pulihkan profil';
    for (const i of data.users.filter(x => x.role === 'instruktur' && x.aktif && !x.dihapus)) {
        form.elements.instrukturUid.add(new Option(i.nama + ' · ' + (i.tempatPKL || 'Perusahaan'), i.id));
    }
    form.elements.instrukturUid.value = u?.instrukturUid || '';
    function updateRoleFields() {
        const role = form.elements.role.value;
        for (const group of form.querySelectorAll('[data-roles]')) {
            const visible = group.dataset.roles.split(' ').includes(role);
            group.hidden = !visible;
            for (const control of group.querySelectorAll('input, select, textarea')) {
                control.disabled = !visible;
                control.required = visible && (control.dataset.requiredFor || '').split(' ').includes(role);
            }
        }
        const labels = { siswa: 'Tempat PKL / perusahaan', pembimbing: 'Nama sekolah / instansi', instruktur: 'Nama perusahaan' };
        form.querySelector('[data-organization-label]').textContent = labels[role] || 'Instansi';
        form.querySelector('[data-cohort-label]').textContent = role === 'pembimbing' ? 'Angkatan binaan (opsional)' : 'Angkatan';
        form.querySelector('[data-role-hint]').textContent = {
            siswa: 'Lengkapi identitas akademik dan penempatan PKL.',
            pembimbing: 'Isi sekolah dan angkatan binaan jika diperlukan. Angkatan ini hanya informasi profil, bukan batas hak akses.',
            instruktur: 'Isi perusahaan tempat membina siswa. Penugasan siswa dilakukan pada profil siswa.'
        }[role] || 'Pilih peran untuk menampilkan kolom yang sesuai.';
    }
    form.elements.role.addEventListener('change', updateRoleFields);
    updateRoleFields();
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
    let [act, id, ...rest] = b.dataset.act.split(':');
    if(act==='install') return installCerePresence(toast);
    if(act.startsWith('x-') && me) return productivity.click(act,[id,...rest],menus());
    if (act === 'login')
        return run(async () => enter(await store.login(id)));
    if (act === 'feedback' && me && !modal.open) {
        if (me.role === 'admin') return run(async () => {
            const rows = await store.feedbackList();
            dialog('Masukan pengguna', `<p class="note">50 masukan terbaru · hanya admin.</p><div class="feedback-list">${rows.map(r => `<article class="feedback-item"><div class="feedback-meta"><strong>${esc(data.users.find(u=>u.id===r.uid)?.nama || r.uid)}</strong><span class="pill">${esc(r.category)}</span></div><small class="muted">${esc(r.date)}</small><p>${esc(r.message)}</p></article>`).join('') || '<p class="empty">Belum ada masukan.</p>'}</div>`);
        });
        return dialog('Kirim masukan', `<form id="feedback-form" class="form"><label class="field">Kategori<select name="category" required><option value="web">Website</option><option value="akun">Akun</option><option value="lainnya">Lainnya</option></select></label><label class="field">Apa yang perlu diperbaiki?<textarea name="message" required minlength="5" maxlength="1000" rows="4"></textarea></label><p class="note">Hanya admin dan kamu yang dapat mengakses masukan ini. Jangan tulis kata sandi atau data rahasia. Maksimal 1 per hari.</p><p class="error" id="feedback-error" role="alert" hidden></p><button class="btn" type="submit">Kirim</button></form>`);
    }
    if (act === 'logout') {
        if (!me || modal.open) return;
        return dialog('Yakin mau keluar?', '<p>Keluar dari akun di perangkat ini?</p><div class="actions spaced">' + btn('Ya, keluar', 'confirm-logout', 'danger') + '</div>', 'Batal');
    }
    if (act === 'confirm-logout')
        return run(async () => {
            await store.logout();
            unsub?.(); stopExtra?.(); productivity.reset();
            if (modal.open) modal.close();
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
    if (act === 'leave' && own()) return productivity.click('x-leave',[id],menus());
    if (act === 'newj' && own())
        return journalDialog(null);
    if (act === 'editj' && own())
        return journalDialog(data.journals.find(j => j.id === id));
    if (act === 'review' && canReview()) {
        modal.dataset.jid = id;
        return dialog('Tinjau jurnal', `<form id="review-form" class="form"><label class="field">Keputusan<select name="status"><option value="disetujui">Disetujui</option><option value="perbaikan">Perlu perbaikan</option></select></label><label class="field">Catatan pembimbing<textarea name="catatan" maxlength="500"></textarea></label><button class="btn" type="submit">Simpan keputusan</button>
      </form>`);
    }
    if (act === 'evaluate') return evaluationDialog(id);
    if (act === 'reloadWorkspace' && me.role === 'instruktur') return run(async () => { await store.reloadWorkspace(); });
    if (act === 'color' && view === 'appearance') {
        $('#theme-form').elements.accent.value = id;
        previewTheme();
        return;
    }
    if (act === 'themeReset' && view === 'appearance') {
        $('#theme-form').elements.mode.value = defaultTheme.mode;
        $('#theme-form').elements.accent.value = defaultTheme.accent;
        previewTheme();
        return;
    }
    if (act === 'newu' && me.role === 'admin')
        return userDialog();
    if (act === 'editu' && me.role === 'admin') {
        const target = data.users.find(u => u.id === id && !u.dihapus);
        if (target) return userDialog(target);
        return;
    }
    if (act === 'restoreu' && me.role === 'admin') {
        const target = data.users.find(u => u.id === id && u.dihapus);
        if (target) return userDialog(target);
        return;
    }
    if (act === 'archiveu' && me.role === 'admin') {
        const target = data.users.find(u => u.id === id);
        if (!target || target.role === 'admin' || target.id === me.id || target.dihapus) return;
        return dialog('Hapus profil?', `<p>Hapus akses CerePresence untuk <strong>${esc(target.nama)}</strong>?</p><p class="note">Akun login Firebase, tema dan riwayat PKL tetap tersimpan. Profil dapat didaftarkan kembali dengan UID yang sama.</p>${btn('Ya, hapus profil', 'confirmArchiveu:' + esc(target.id), 'danger')}`);
    }
    if (act === 'confirmArchiveu' && me.role === 'admin') {
        return run(async () => {
            await store.userArchive(id);
            if (modal.open) modal.close();
            toast('Profil dihapus dari daftar aktif. Riwayat tetap tersimpan.');
        });
    }
    if (act === 'alfa' && me.role === 'admin')
        return dialog('Catat alfa', `<form id="alfa-form" class="form"><label class="field">Siswa<select name="uid" required>${data.users.filter(u => u.role === 'siswa').map(u => `<option value="${esc(u.id)}">${esc(u.nama)}</option>`).join('')}</select></label>${field('tanggal', 'Tanggal', shiftDay(day(), -1), 'date', `required max="${shiftDay(day(), -1)}"`)}<p class="note">Hanya hari kerja yang sudah lewat tanpa catatan presensi.</p><button class="btn" type="submit">Catat alfa</button>
      </form>`);
    if (['csv', 'xlsx', 'pdf', 'print', 'backup'].includes(act) && store.mode === 'firebase' && (!navigator.onLine || !data.synced)) {
        return toast('Tunggu data dikonfirmasi server sebelum mengekspor.', true);
    }
    if (act === 'print')
        return window.print();
    if (act === 'csv') {
        let rows = [['Nama', 'Tanggal', 'Masuk WIB', 'Pulang WIB', 'Status', 'Keterangan'], ...filtered().map(r => [nameOf(r.uid), r.tanggal, clock(r.checkIn), clock(r.checkOut), r.status, r.keterangan])];
        return download(`CerePresence-${month}.csv`, '\ufeff' + rows.map(r => r.map(csvCell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
    }
    if (act === 'xlsx') {
        const rs=filtered(), js=matchingJournals(), c=counts(rs);
        const sheets=[{name:'Ringkasan',widths:[34,65],rows:[['CerePresence — Rekap PKL','Keterangan'],['Periode',month],['Sumber',store.mode==='demo'?'SIMULASI':'Data terkonfirmasi server'],['Siswa',studentFilter?nameOf(studentFilter):own()?me.nama:'Sesuai hak akses'],['Angkatan',cohortFilter||'Semua'],['Filter presensi',statusFilter||'Semua'],...statuses.map(x=>[cap(x),c[x]]),['Kehadiran tercatat (%)',attendanceRate(rs)??'Belum ada data'],['Jurnal',js.length]]},
        {name:'Presensi',widths:[28,15,14,14,16,50],rows:[['Nama','Tanggal','Masuk WIB','Pulang WIB','Status','Keterangan'],...rs.map(r=>[nameOf(r.uid),r.tanggal,clock(r.checkIn),clock(r.checkOut),r.status,r.keterangan||''])]},
        {name:'Jurnal',widths:[28,15,34,65,22,50],rows:[['Nama','Tanggal','Judul','Uraian','Status','Catatan'],...js.map(j=>[nameOf(j.uid),j.tanggal,j.judul,j.uraian,j.statusPersetujuan,j.catatanPembimbing||''])]}];
        return download(`CerePresence-${month}.xlsx`,excelWorkbook(sheets),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    }
    if (act === 'pdf')
        return exportPDF();
    if (act === 'backup' && me.role === 'admin')
        return download(`CerePresence-backup-${month}.json`, JSON.stringify({ format: 'hadir-v1', mode: store.mode, month, ...data }, null, 2), 'application/json');
});
document.addEventListener('submit', e => {
    let form = e.target;
    const formId = form.getAttribute('id') || '';
    e.preventDefault();
    let f = new FormData(form), get = k => String(f.get(k) || '').trim();
    if (formId === 'login-form')
        return run(async () => { const u = await store.login(get('email'), String(f.get('password')), f.has('remember')); form.reset(); await enter(u); });
    if (!me)
        return;
    run(async () => {
        if (formId === 'feedback-form' && me.role !== 'admin') {
            const errorNode = form.querySelector('#feedback-error');
            errorNode.hidden = true;
            try { await store.feedbackSend(get('category'),get('message')); }
            catch (e) { errorNode.textContent = e.code === 'permission-denied' ? 'Masukan ditolak. Periksa akses dan tanggal perangkat.' : e.message || 'Gagal mengirim masukan.'; errorNode.hidden = false; return; }
            if (modal.open) modal.close();
            toast('Masukan terkirim ke admin.');
            return;
        }
        else if (formId.startsWith('x-')) await productivity.submit(formId,get);
        else if (formId === 'journal-form' && own()) {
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
        else if (formId === 'review-form' && canReview()) {
            if (get('status') === 'perbaikan' && !get('catatan'))
                throw Error('Isi catatan perbaikan');
            await store.review(modal.dataset.jid, get('status'), get('catatan'));
        }
        else if (formId === 'user-form' && me.role === 'admin') {
            await store.userSave(get('uid'), { nama: get('nama'), email: get('email'), role: form.elements.role.value, kelas: get('kelas'), tempatPKL: get('tempatPKL'), angkatan: get('angkatan'), aktif: f.has('aktif'), instrukturUid: get('instrukturUid') }, form.dataset.editing === 'yes');
        }
        else if (formId === 'evaluation-form' && me.role === 'instruktur') {
            await store.evaluate({ uid: get('uid'), month, score: Number(get('score')), target: get('target'), feedback: get('feedback') });
        }
        else if (formId === 'theme-form') {
            const next = normalizeTheme({ mode: get('mode'), accent: get('accent') });
            await store.themeSave(next);
            currentTheme = applyTheme(next);
        }
        else if (formId === 'settings-form' && me.role === 'admin') {
            let c = { jamMasuk: get('jamMasuk'), batasTerlambat: get('batasTerlambat'), jamPulang: get('jamPulang'), mulai: get('mulai'), selesai: get('selesai'), hariKerja: f.getAll('hariKerja').map(Number) };
            if (!validConfig(c))
                throw Error('Periksa urutan jam, periode dan hari kerja.');
            await store.settings(c);
        }
        else if (formId === 'alfa-form' && me.role === 'admin') {
            await store.alfa(get('uid'), get('tanggal'));
        }
        else
            return;
        if (modal.open)
            modal.close();
        toast('Data berhasil disimpan.');
    });
});
document.addEventListener('keydown',e=>{if(me&&!busy&&!modal.open&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();productivity.click('x-palette',[],menus());}});
modal.addEventListener('close', () => {
    if (me && !busy)
        refresh();
});
window.addEventListener('online', () => refresh());
window.addEventListener('offline', () => refresh());
setInterval(updateClock, 1000);
try {
    if (firebaseConfig.apiKey && firebaseConfig.projectId) {
        const { firebaseStore } = await import('./firebase-store.js?v=4.2.0');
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
