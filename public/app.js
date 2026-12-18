import { enhanceWorkspace, enhanceLogin, notify, clearNotices, raiseNotices, showWorkspaceLoading } from './immersive.js?v=8.0.0';
import { workspaceUI } from './expansion-ui.js?v=8.0.0';
import { excelWorkbook } from './excel.js?v=7.0.0';
import { installCerePresence, startPWA } from './pwa.js?v=7.0.0';
import { firebaseConfig, allowDemo } from './firebase-config.js?v=7.0.0';
import { defaultTheme, normalizeTheme, applyTheme, appearanceMode, deviceTheme, rememberAppearance } from './theme.js?v=8.0.0';
import { fillTemplate, templateMarkup, typewriter, evaluationCard, bindSlidingNav, prepareForms } from './workspace.js?v=7.0.0';
import { demoStore } from './store.js?v=7.0.0';
import { brand, icon, rateCard, calendar, journalReminder, labelTables, attendanceRate } from './ui.js?v=7.0.0';
import { day, hm, shiftDay, fmtDate, clock, counts, defaults, isWorkDate, validConfig, esc, roles, statuses, monthRange, scheduleFor, attendancePhase, canCheckout, lateLabel, isAcceptedAttendance, autoAlfaRow, checkoutDue, absenceDue } from './core.js?v=7.0.0';
const $ = s => document.querySelector(s), root = $('#app'), modal = $('#modal');
let store, me, data, unsub, view = 'home', month = day().slice(0, 7), studentFilter = '', statusFilter = '', journalFilter = '', busy = false, err = '', refreshSeq = 0;
let extra = {tasks:[],leaveRequests:[],companies:[],placements:[],activityLog:[],taskTemplates:[]}, extraError='', extraReady=false;
let attendanceNoticeKey='';
let stopExtra, selectedCompany='', clockKey='', autoRunning=false;
let personal={}, presence={}, stopPresence, heartbeatTimer, classFilter='';
let feedbackCursor=null, feedbackRows=[];
let noticeCount=null, noticeEnabled=false, ticketCount=0, stopTickets, ticketRows=[],ticketCursor=null;
const ticketLabels={password:'Lupa sandi',account:'Lupa akun',new:'Belum punya akun',login:'Kendala masuk',other:'Lainnya'};
const roleNames={admin:'Administrator',siswa:'Siswa',pembimbing:'Pembimbing sekolah',instruktur:'Instruktur perusahaan'};
const roleHints={admin:'Kelola akun, kehadiran dan perusahaan.',siswa:'Catat kehadiran dan selesaikan tugas.',pembimbing:'Pantau siswa dan tinjau jurnal.',instruktur:'Kelola tugas dan evaluasi tim PKL.'};
const presenceText=uid=>{const t=presence[uid];const ms=t?.toMillis?.()??Date.parse(t||'');return Number.isFinite(ms)&&Date.now()-ms<300000?'Aktif baru-baru ini':'Tidak aktif / belum terdeteksi';};
const presenceBadge=uid=>`<span class="presence ${presenceText(uid).startsWith('Aktif')?'on':''}">${presenceText(uid)}</span>`;
const profilePage=()=>heading('Akun pribadi', 'Profil saya','Kelola identitas dan preferensi akun.')+`<section class="card profile-cover"><div class="profile-cover-art" aria-hidden="true"><span>CP / ID</span><img src="icon.svg" alt=""></div><div class="profile-person"><div class="profile-avatar">${personal.avatar?`<img src="${esc(personal.avatar)}" alt="Foto profil">`:esc(me.nama.slice(0,1).toUpperCase())}</div><div class="profile-identity"><span class="role-chip">${roleNames[me.role]}</span><h2>${esc(me.nama)}</h2><p>${esc(personal.nickname||me.email||'')}</p><div data-presence="${esc(me.id)}">${presenceBadge(me.id)}</div></div>${btn('Edit profil','edit-self')}</div></section><div class="profile-grid"><section class="card profile-info"><h2>Informasi akun</h2><dl>${[['Email akun',me.email],['Kelas',me.kelas],['Angkatan',me.angkatan],['Instansi',me.tempatPKL]].map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v||'—')}</dd></div>`).join('')}</dl></section><section class="card profile-preferences"><h2>Tentang saya</h2><p>${esc(personal.bio||'Belum ada bio.')}</p><div class="profile-settings"><h3>Preferensi perangkat</h3>${btn('Tema & tampilan','nav:appearance','secondary')}${btn('Aktifkan notifikasi perangkat','device-notices','secondary')}</div></section></div>`;
const autoAttempts=new Map();
const productivity = workspaceUI({getContext:()=>({me,data,extra,extraError,extraReady,store}),dialog,run,navigate,refresh,toast});
startPWA();
let viewedAccount = '';
let cohortFilter = "", renderedView = "", currentTheme = { ...defaultTheme }, accountSearch = "";
const cap = s => String(s || '').replace(/^./, c => c.toUpperCase());
const pill = s => `<span class="pill ${esc(s)}">${esc(s === 'perbaikan' ? 'Perlu perbaikan' : cap(s))}</span>`;
const btn = (label, act, cls = '', extra = '') => `<button type="button" class="btn ${cls}" data-act="${act}" ${extra}>${label}</button>`;
const field = (name, label, value = '', type = 'text', extra = '') => `<label class="field">${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
const heading = (k, t, sub, right = '') => `<div class="heading">
      <div>
      ${k ? `<span class="page-kicker">${esc(k)}</span>` : ''}
      <h1>${t}</h1>
      ${sub ? `<p class="muted">${esc(sub)}</p>` : ''}
      </div>${right}</div>`;
const empty = (s = 'Belum ada data.') => `<p class="empty">${s}</p>`;
function toast(s, e = false) { notify(s, e); }
async function loadFeedback(){const page=await store.feedbackPage(feedbackCursor);feedbackRows.push(...page.rows);feedbackCursor=page.cursor;const html=`<div class="feedback-list">${feedbackRows.map(r=>`<article class="feedback-item"><div class="feedback-meta"><strong>${esc(nameOf(r.uid))}</strong><span class="pill ${r.reply?'disetujui':'menunggu'}">${r.reply?'Terjawab':'Belum dijawab'}</span></div><small>${esc(r.date)} · ${esc(r.category)}</small><p>${esc(r.message)}</p>${r.reply?`<p class="note">Jawaban: ${esc(r.reply)}</p>`:''}${btn(r.reply?'Ubah jawaban':'Balas','feedback-reply:'+esc(r.id),'secondary small')}</article>`).join('')||empty('Belum ada pengaduan.')}</div>${feedbackCursor?btn('Muat berikutnya','feedback-more','secondary'):''}`;if(modal.open)modal.close();dialog('Pengaduan pengguna',html);}
function ticketPage(){return heading('', 'Bantuan akun','',btn('Muat ulang','tickets-reload','secondary'))+`<section class="card ticket-inbox"><div class="card-head"><h2>Pengaduan sebelum masuk</h2><span class="pill menunggu"><span data-ticket-count>${ticketCount>=50?'50+':ticketCount}</span> baru</span></div>${ticketRows.map(r=>`<article class="feedback-item"><div class="feedback-meta"><strong>${esc(r.name)}</strong><span class="pill ${r.handled?'disetujui':'menunggu'}">${r.handled?'Ditangani':'Baru'}</span></div><small>${esc(r.date)} · ${esc(ticketLabels[r.category]||r.category)}</small><p>${esc(r.message)}</p>${r.handled?'':btn('Tandai ditangani','ticket-handle:'+esc(r.id),'secondary small')}</article>`).join('')||empty('Belum ada pengaduan.')}${ticketCursor?btn('Muat berikutnya','tickets-more','secondary'):''}</section>`;}
async function loadTickets(){const page=await store.loginTicketPage(ticketCursor);ticketRows.push(...page.rows);ticketCursor=page.cursor;}
function showError(e) {
    const code = e?.code || '';
    toast(code.includes('permission-denied') ? 'Akses ditolak. Periksa jadwal dan izin akun.' : code.startsWith('auth/') ? 'Login gagal. Periksa data dan koneksi.' : e.message || String(e), true);
}
async function run(fn) {
    if (busy)
        return;
    busy = true;
    document.body.classList.add('cp-busy');
    root.setAttribute('aria-busy','true');
    const activeForm = document.activeElement?.closest('form');
    activeForm?.setAttribute('aria-busy','true');
    const submit = activeForm?.querySelector('button[type=submit]');
    submit?.classList.add('is-processing');
    const progress = document.createElement('div'); progress.className='operation-progress'; progress.setAttribute('role','status'); progress.textContent='Sedang memproses…'; document.body.append(progress);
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
        document.body.classList.remove('cp-busy');
        root.removeAttribute('aria-busy');
        activeForm?.removeAttribute('aria-busy');
        submit?.classList.remove('is-processing');
        progress.remove();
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
    applyTheme({mode:deviceTheme()||defaultTheme.mode});
    const auth = store?.mode === 'firebase' ? templateMarkup('auth-form-template') :
        store?.mode === 'demo' ? `<div class="banner">MODE DEMO · Data lokal, bukan presensi resmi.</div>
        <div class="form spaced">${roles.map(r => btn('Masuk sebagai ' + cap(r), 'login:' + r, r === 'siswa' ? '' : 'secondary')).join('')}</div><button type="button" class="link" data-act="reset">Bantuan akun / lupa sandi?</button>` :
        '<div class="subtle">Firebase belum dikonfigurasi atau gagal dimuat. Periksa konfigurasi dan koneksi.</div>';
    root.replaceChildren(fillTemplate('login-template', { brand: brand(), auth, error: err ? `<div class="error">${esc(err)}</div>` : '' }));
    root.removeAttribute('aria-busy');
    applyTheme({mode:deviceTheme()||defaultTheme.mode});
    prepareForms(root);
    enhanceLogin(root);
    bindSlidingNav(root, navigate);
    if (animate) {
        root.querySelector('.login-card')?.classList.add('view-enter');
        
    }
}
function menus() {
    const byRole={
      admin:[['home','Dashboard'],['users','Kelola akun'],['attendance','Presensi'],['journal','Jurnal'],['report','Rekap'],['work','Ruang kerja'],['mentoring','Evaluasi'],['settings','Pengaturan'],['support','Bantuan akun']],
      siswa:[['home','Beranda'],['attendance','Presensi'],['journal','Jurnal saya'],['work','Tugas'],['mentoring','Evaluasi'],['report','Rekap saya']],
      pembimbing:[['home','Binaan'],['attendance','Presensi'],['journal','Tinjau jurnal'],['report','Rekap kelas'],['mentoring','Evaluasi'],['work','Koordinasi']],
      instruktur:[['home','Tim PKL'],['work','Tugas'],['attendance','Presensi'],['journal','Jurnal'],['mentoring','Penilaian'],['report','Rekap']]
    };return [...byRole[me.role],['profile','Profil']];
}
function canReview() { return ['admin', 'pembimbing'].includes(me?.role); }
const nav = () => menus().map(([id, t]) => `<button title="${t}" aria-label="${t}" data-act="nav:${id}" ${(view === id || view==='account'&&id==='users') ? 'aria-current="page"' : ''}><span class="symbol" aria-hidden="true">${icon(id)}</span><span>${t}${id==='support'?` <span class="notification-count" data-ticket-count>${ticketCount>=50?'50+':ticketCount}</span>`:''}</span></button>`).join('');
const nameOf = uid => data.users.find(u => u.id === uid)?.nama || uid;
const sorted = rs => [...rs].sort((a, b) => b.tanggal.localeCompare(a.tanggal) || String(a.uid).localeCompare(String(b.uid)));
const own = () => me.role === 'siswa';
const matchesCohort = row => (!cohortFilter || row.angkatan === cohortFilter) && (!classFilter || data.users.find(u=>u.id===row.uid)?.kelas===classFilter);
const matchingJournals = () => sorted(data.journals.filter(j => matchesCohort(j) && (!studentFilter || j.uid === studentFilter)));
const filtered = () => sorted(data.attendance.filter(a => matchesCohort(a) && (!studentFilter || a.uid === studentFilter) && (!statusFilter || (statusFilter==='pendingLate'?a.lateReview==='pending':a.status === statusFilter))));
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
    const oldDeckScroll = view === 'home' && !animate ? root.querySelector('.quick-deck')?.scrollLeft || 0 : 0;
    const page = ({ home, attendance, journal: journals, report, users, account: accountPreview, settings, mentoring, appearance, profile:profilePage, support:ticketPage, work:()=>productivity.render() }[view] || home)();
    const status = store.mode === 'demo' ? 'Demo lokal' : !navigator.onLine ? 'Offline' : data.synced ? (me.role === 'instruktur' ? 'Data server' : '● Sinkron') : 'Belum sinkron';
    const banners = [
        store.mode === 'demo' ? '<div class="banner no-print">Mode demo · Data simulasi.</div>' : '',
        err ? `<div class="error">${esc(err)}</div>` : '',
        store.mode === 'firebase' && !data.synced ? '<div class="banner">Data belum dikonfirmasi server.</div>' : '',
        !data.settings ? '<div class="banner">Jadwal PKL belum tersedia.</div>' : ''
    ].filter(Boolean).join('');
    const n=productivity.unread();if(noticeCount!==null&&n>noticeCount)toast('Ada pemberitahuan baru. Buka menu Notifikasi.');if(noticeEnabled&&noticeCount!==null&&n>noticeCount&&window.Notification?.permission==='granted'){void (async()=>{try{const r=await navigator.serviceWorker?.getRegistration();if(r)await r.showNotification('CerePresence',{body:'Ada pemberitahuan baru.'});else new Notification('CerePresence',{body:'Ada pemberitahuan baru.'});}catch{}})();}noticeCount=n;
    const person = `<div class="header-identity"><span class="avatar">${personal.avatar?`<img src="${esc(personal.avatar)}" alt="">`:esc(me.nama.slice(0,1).toUpperCase())}</span><span class="profile-name">${esc(me.nama)}<small>${roleNames[me.role]}</small></span><span class="role-chip">${roleNames[me.role]}</span></div><div class="header-tools">${btn('Cari','x-palette','secondary small')}${btn('Notifikasi <span class="notification-count">'+productivity.unread()+'</span>','x-tab:notifications','secondary small notification-button')}${me.role==='admin'?btn('Bantuan akun <span class="notification-count" data-ticket-count>'+ (ticketCount>=50?'50+':ticketCount)+'</span>','nav:support','secondary small'):''}${btn('↓ Instal','install','small install-button')}${btn('Profil','nav:profile','secondary small')}${btn('Keluar','logout','secondary small')}</div>`;
    const slots = { brand: brand(), person, role: roleNames[me.role], roleHint: roleHints[me.role], status: esc(status), nav: nav(), crumb: esc(menus().find(item => item[0] === view)?.[1] || (view==='account'?'Lihat akun':'Tema')), today: esc(fmtDate(day())), banners, page, help: `<span>Absensi PKL</span><button type="button" class="help-link" data-act="feedback">${me.role==='admin'?'✉ Pengaduan pengguna':'✉ Pengaduan'}</button>` };
    const layout = root.querySelector('.layout');
    const menuKey = menus().map(([id, label]) => `${id}:${label}`).join('|');
    if (layout?.dataset.menuKey === menuKey) {
        // Keep both nav DOM nodes alive. Only update their active state and page content.
        for (const node of layout.querySelectorAll('[data-slot]')) {
            if (node.dataset.slot === 'nav') {
                for (const button of node.querySelectorAll('button[data-act]')) {
                    if (button.dataset.act === 'nav:' + (view==='account'?'users':view)) button.setAttribute('aria-current', 'page');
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
    root.querySelector('.layout').dataset.role=me.role;
    const themeLink=root.querySelector('.sidebar-theme');
    if(themeLink){if(view==='appearance')themeLink.setAttribute('aria-current','page');else themeLink.removeAttribute('aria-current');}
    const pageNode = root.querySelector('.page');
    pageNode.dataset.page = view;
    pageNode.setAttribute('aria-label', menus().find(item=>item[0]===view)?.[1] || 'Ruang kerja');
    enhanceWorkspace(root, {role:me.role, view, menus:menus(), icon, deckScroll:oldDeckScroll});
    root.removeAttribute('aria-busy');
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
    for(const filter of root.querySelectorAll('.filter'))for(const label of [...filter.children].filter(x=>x.tagName==='LABEL'&&x.htmlFor)){const input=filter.querySelector('#'+CSS.escape(label.htmlFor));if(input&&input.parentElement===filter){const pair=document.createElement('div');pair.className='filter-pair';label.before(pair);pair.append(label,input);}}
    labelTables(root);
    for(const wrap of root.querySelectorAll('.table-wrap')){wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label','Tabel data; geser horizontal jika diperlukan');}
    if (animate)
        root.querySelector(".page")?.classList.add("view-enter");
    if (focusId && ["account-search", "month", "studentFilter", "statusFilter", "journalFilter", "cohortFilter"].includes(focusId))
        document.getElementById(focusId)?.focus({ preventScroll: true });
    else if (navAction?.startsWith("nav:") && !focus?.isConnected)
        Array.from(root.querySelectorAll(navParent + " button")).find(b => b.dataset.act === navAction)?.focus({ preventScroll: true });
    updateClock();
}
function updateClock() {
    for(const el of root.querySelectorAll('[data-presence]')){const next=presenceBadge(el.dataset.presence);if(el.innerHTML!==next)el.innerHTML=next;}
    const key=day()+' '+hm();
    if(key!==clockKey){
        const old=clockKey;clockKey=key;
        if(old&&me&&data){
            void syncAutoAlfa();
            if(old.slice(0,10)!==day()&&view==='home'){month=day().slice(0,7);watch();}
            if(!modal.open&&!busy&&!root.querySelector('[data-dragging],form :focus,form[data-dirty=true],#account-search:focus')&&!['settings','appearance'].includes(view))refresh();
        }
    }
    if(me?.role==='siswa'&&data?.synced){const cfg=scheduleFor(data.settings,me),r=data.attendance.find(x=>x.uid===me.id&&x.tanggal===day());const phase=attendancePhase(cfg),kind=r?.status==='alfa'?'alfa':canCheckout(r,cfg)?'checkout':'';if(kind){const key=me.id+'_'+day()+'_'+kind;if(attendanceNoticeKey!==key){attendanceNoticeKey=key;const msg=kind==='alfa'?'Presensi hari ini tercatat alfa.':'Jam pulang tiba. Silakan check-out.';toast(msg,kind==='alfa');if(noticeEnabled&&window.Notification?.permission==='granted')void(async()=>{try{const sw=await navigator.serviceWorker?.getRegistration();if(sw)await sw.showNotification('CerePresence',{body:msg});else new Notification('CerePresence',{body:msg});}catch{}})();}}}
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
        void syncAutoAlfa();
        if (!modal.open && !busy && !productivity.isDragging() && !root.querySelector('[data-dragging], form :focus, form[data-dirty=true], #account-search:focus') && !(view === 'appearance' && root.querySelector('#theme-form')))
            render();
    }
    catch (e) {
        err = e.message;
        if (!data) {
            root.removeAttribute('aria-busy');
            root.replaceChildren();
            const box=document.createElement('section');box.className='boot-error card';
            box.innerHTML='<h1>Data belum dapat dimuat.</h1><p class="muted">Periksa koneksi dan coba lagi.</p><p class="error">'+esc(err)+'</p>'+btn('Coba lagi','retry-workspace')+btn('Keluar','logout','secondary');root.append(box);
        } else if (!modal.open && !root.querySelector('[data-dragging], form :focus')) render();
    }
}
// Firebase Spark: reconcile the current day only while an authorised client is open.
async function syncAutoAlfa(){
    if(autoRunning||busy||!me||!data?.synced||!navigator.onLine||document.visibilityState==='hidden'||month!==day().slice(0,7)||!['admin','siswa'].includes(me.role))return;
    const date=day(), session=me.id, rows=new Map(data.attendance.filter(a=>a.tanggal===date).map(a=>[a.uid,a]));
    const pending=new Set(extra.leaveRequests.filter(a=>a.date===date&&a.state!=='rejected').map(a=>a.uid));
    const targets=data.users.filter(u=>u.role==='siswa'&&u.aktif&&!u.dihapus&&(me.role==='admin'||u.id===me.id)).filter(u=>{const r=rows.get(u.id),cfg=scheduleFor(data.settings,u);return r? attendancePhase(cfg)==='closed'&&r.checkIn&&!r.checkOut&&isAcceptedAttendance(r):absenceDue(cfg)&&!pending.has(u.id);});
    const batch=targets.filter(u=>Date.now()-(autoAttempts.get(session+'_'+u.id+'_'+date)||0)>120000).slice(0,20);
    if(!batch.length)return;
    autoRunning=true;
    try{for(const u of batch){if(me?.id!==session||day()!==date||!navigator.onLine)break;autoAttempts.set(session+'_'+u.id+'_'+date,Date.now());try{if(rows.has(u.id))await store.autoCheckout(u.id,date);else await store.alfa(u.id,date,true);}catch(e){console.warn('Finalisasi presensi:',e.code||e.message);}}}
    finally{autoRunning=false;if(me?.id===session)refresh();}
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
    data = null;
    showWorkspaceLoading(root);
    personal={};presence={};noticeCount=null;noticeEnabled=false;stopPresence?.();clearInterval(heartbeatTimer);
    stopTickets?.();ticketCount=0;ticketRows=[];ticketCursor=null;if(u.role==='admin')stopTickets=store.loginTicketWatch(n=>{if(n>ticketCount&&root.querySelector('.layout'))toast('Ada pengaduan akun baru.');ticketCount=n;for(const el of root.querySelectorAll('[data-ticket-count]'))el.textContent=n>=50?'50+':n;},e=>console.warn('Bantuan:',e.code||e.message));
    try {personal=await store.personalRead(u.id)||{};} catch(e){console.warn('Profil:',e.message);}
    const beat=()=>{if(me?.id===u.id&&navigator.onLine&&document.visibilityState==='visible')store.heartbeat().catch(e=>console.warn('Status:',e.code||e.message));};
    try{stopPresence=store.presenceWatch(values=>{if(me?.id===u.id){presence=values;for(const el of root.querySelectorAll('[data-presence]')){el.innerHTML=presenceBadge(el.dataset.presence);} }},e=>console.warn('Status:',e.message));beat();heartbeatTimer=setInterval(beat,120000);}catch(e){console.warn(e);}
    stopExtra?.(); productivity.reset(); extra={tasks:[],leaveRequests:[],companies:[],placements:[],activityLog:[],taskTemplates:[]}; extraError=''; extraReady=false;
    currentTheme = { ...defaultTheme };
    try { currentTheme = normalizeTheme(await store.themeRead()); }
    catch { toast('Tema tersimpan belum dapat dimuat.', true); }
    currentTheme = applyTheme({mode:deviceTheme()||currentTheme.mode});
    rememberAppearance(currentTheme.mode);
    accountSearch = ''; selectedCompany=''; autoAttempts.clear();
    view = 'home';
    month = day().slice(0, 7);
    studentFilter = statusFilter = journalFilter = cohortFilter = classFilter = '';
    watch();
    stopExtra=store.expansion.watch((values,ready=true)=>{extra=values;extraReady=ready;refresh();}, e=>{extraError='Modul tambahan gagal dimuat: '+(e.code||e.message)+'. Periksa indeks dan aturan V5.3.';refresh();});
    await refresh();
}
function previewTheme() {
    const form = $('#theme-form');
    if (form) applyTheme({ mode: form.elements.mode.value, accent: form.elements.accent.value });
}
root.addEventListener('input', e => {
    if(e.target.id!=='schedule-company'&&e.target.closest('#settings-form,#theme-form'))e.target.closest('form').dataset.dirty='true';
    if (e.target.id === 'account-search') { accountSearch = e.target.value; filterAccounts(); }
    if (e.target.closest('#theme-form')) previewTheme();
});
function navigate(v) {
    if (busy || !me) return;
    if (v !== 'appearance' && !(v==='account'&&me.role==='admin') && !menus().some(m => m[0] === v))
        return;
    if (view === v) return;
    if(root.querySelector('form[data-dirty=true]')&&!confirm('Tinggalkan perubahan yang belum disimpan?'))return;
    if (view === 'appearance' && v !== 'appearance') applyTheme(currentTheme);
    view = v;
    accountSearch = '';
    if(v==='support'&&me.role==='admin'){ticketRows=[];ticketCursor=null;void run(loadTickets);}
    if (v === 'home' && month !== day().slice(0, 7)) {
        month = day().slice(0, 7);
        watch();
    }
    render();
    window.scrollTo({top:0,left:0,behavior:'instant'});
}
function stats(items) {
    return `<div class="cards stat-ledger">${items.map(([name, n, desc]) => `<section class="stat">
      <div class="muted"><i class="dot"></i>${name}</div><strong>${n}</strong>
      ${desc ? `<small>${esc(desc)}</small>` : ''}
      </section>`).join('')}</div>`;
}
function table(rows, limit = Infinity) {
    return rows.length ? `<div class="table-wrap">
      <table>
      <thead>
      <tr>${own() ? '' : '<th>Siswa</th>'}<th>Tanggal</th><th>Masuk</th><th>Pulang</th><th>Status</th><th>Keterangan</th>
      </tr>
      </thead>
      <tbody>${rows.slice(0, limit).map(a => `<tr>${own() ? '' : `<td>${esc(nameOf(a.uid))}</td>`}<td>${fmtDate(a.tanggal)}</td><td>${clock(a.checkIn)}</td><td>${clock(a.checkOut)}${a.autoCheckout?' <small>Otomatis</small>':''}</td><td>${pill(lateLabel(a))}</td><td>${esc(a.keterangan || '—')}${a.lateReviewNote ? '<p class="note">'+esc(a.lateReviewNote)+'</p>' : ''}${a.lateReview==='pending'&&me.role==='instruktur'&&data.users.some(u=>u.id===a.uid&&u.instrukturUid===me.id) ? `<div class="actions no-print">${btn('Tinjau','late-review:'+esc(a.id),'small secondary')}</div>` : ''}</td>
      </tr>`).join('')}</tbody>
      </table>
      </div>` : empty('Belum ada catatan presensi.');
}
function chart(rows) {
    let today = day(), days = Array.from({ length: 7 }, (_, i) => shiftDay(today, i - 6)).filter(d => d.startsWith(month));
    let vals = days.map(d => rows.filter(a => a.tanggal === d && isAcceptedAttendance(a)).length), max = Math.max(1, ...vals);
    return `<div class="chart" role="img" aria-label="Grafik hadir dan terlambat: ${days.map((d, i) => d + ' ' + vals[i]).join(', ')}">${days.map((d, i) => `<div class="bar-col"><span class="bar-value">${vals[i]}</span>
      <div class="bar" style="height:${Math.max(2, vals[i] / max * 77)}%">
      </div><span>${d.slice(8)}</span>
      </div>`).join('')}</div>`;
}
function attendancePanel(){
    const today=day(),cur=data.attendance.find(a=>a.uid===me.id&&a.tanggal===today),cfg=scheduleFor(data.settings,me),phase=attendancePhase(cfg),due=checkoutDue(cfg),closed=phase==='closed',cutoff=absenceDue(cfg),pending=extra.leaveRequests.some(r=>r.uid===me.id&&r.date===today&&r.state==='pending');
    const unavailable=store.mode==='firebase'&&(!navigator.onLine||!data.synced),lock=unavailable?'disabled':'';
    const recorded=cur?.checkIn&&isAcceptedAttendance(cur),complete=recorded&&cur.checkOut;
    const state=cur?lateLabel(cur):pending?'Izin/sakit menunggu':cutoff?'Alfa · finalisasi':phase==='late'?'Terlambat · perlu izin':phase==='off'?'Libur':phase==='unset'?'Jadwal belum diatur':'Belum check-in';
    const checkIn=cur||cutoff||pending?btn(recorded?'✓ Check-in tercatat':'Check-in','checkin','secondary','disabled'):phase==='late'?btn('Ajukan keterlambatan','late-checkin','',lock):btn('Check-in','checkin','',phase==='open'?lock:'disabled');
    const checkOut=complete?btn('✓ Check-out tercatat','checkout','secondary','disabled'):canCheckout(cur,cfg)?btn('Check-out sekarang','checkout','checkout-due',lock):btn(closed&&recorded?'Finalisasi otomatis':'Check-out','checkout','secondary','disabled');
    return `<section class="card hero attendance-panel"><div class="hero-ambient" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div><div class="card-head"><h2>Presensi hari ini</h2><span class="pill ${cur?.status==='alfa'||cutoff&&!cur&&!pending?'alfa-indicator':phase==='late'&&!cur||cur?.lateReview==='pending'?'late-indicator':recorded?'hadir':''}">${esc(state)}</span></div><div class="attendance-body"><div class="attendance-clock"><div class="clock" id="live-clock">${hm()}</div><div class="schedule-line"><span>WIB</span><span>${cfg?esc(cfg.jamMasuk+' – '+cfg.jamPulang):'Jadwal belum tersedia'}</span></div></div><div class="attendance-times"><div><small>Masuk</small><strong>${clock(cur?.checkIn)}</strong></div><div><small>Pulang${cur?.autoCheckout?' · otomatis':''}</small><strong>${clock(cur?.checkOut)}</strong></div></div></div>${recorded&&!complete&&due?`<p class="attendance-alert" role="status">${closed?'Check-out otomatis diproses.':'Jam pulang tiba. Silakan check-out.'}</p>`:''}${!cur&&cutoff&&!pending?'<p class="attendance-alert" role="status">Batas masuk berakhir. Alfa menunggu sinkronisasi.</p>':''}${cur?.status==='alfa'?'<p class="attendance-alert" role="status">Alfa · presensi terkunci.</p>':''}${cur?.lateReview==='pending'?'<p class="note">Alfa sementara. Menunggu keputusan instruktur.</p>':''}<div class="attendance-footer"><div class="actions attendance-actions">${checkIn}${checkOut}</div>${(!cur||autoAlfaRow(cur))&&!pending?`<div class="actions leave-actions">${btn('Ajukan izin','x-leave:izin','secondary',lock)}${btn('Ajukan sakit','x-leave:sakit','secondary',lock)}</div>`:''}</div></section>`;
}
function home() {
    if (me.role === 'instruktur') return instructorHome();
    if (me.role === 'pembimbing') return schoolHome();
    let today = day(), rows = sorted(data.attendance), now = rows.filter(a => a.tanggal === today), c = counts(own() ? rows : now), pending = data.journals.filter(j => j.statusPersetujuan === 'menunggu').length, cur = now.find(a => a.uid === me.id), cfg = own()?scheduleFor(data.settings,me):data.settings, phase = attendancePhase(cfg), work = cfg && isWorkDate(today, cfg), disabled = !work || store.mode === 'firebase' && (!navigator.onLine || !data.synced) ? 'disabled' : '';
    const pendingLeave=extra.leaveRequests.some(r=>r.uid===me.id&&r.date===today&&r.state==='pending');
    if (own())
        return heading('Beranda siswa', `Halo, ${esc(me.nama.split(' ')[0])}.`, 'Presensi dan kegiatan hari ini.') + `<div class="two">
      ${attendancePanel()}
      <section class="card">
      <div class="card-head">
      <h2>Jadwal perusahaan</h2><span class="pill">WIB</span>
      </div>
      <div class="list">${!cfg?`<div class="schedule-unset"><h3>Jadwal belum tersedia</h3><p>Hubungi admin untuk menetapkan jadwal perusahaan. Check-in tetap terkunci sampai jadwal tersedia.</p></div><div class="list-row"><span class="muted">Tempat PKL</span><strong>${esc(me.tempatPKL||'—')}</strong></div>`:[['Jam masuk', cfg?.jamMasuk], ['Batas terlambat', cfg?'08:30':'—'], ['Tutup check-in',cfg?(cfg.jamPulang<'10:00'?cfg.jamPulang:'10:00'):'—'], ['Jam pulang', cfg?.jamPulang], ['Tempat PKL', me.tempatPKL]].map(([k, v]) => `<div class="list-row"><span class="muted">${k}</span><strong>${esc(v || '—')}</strong>
      </div>`).join('')}</div>
      </section>
      </div>` + studentReminder(rows) + stats([['Hadir', c.hadir, ''], ['Terlambat', c.terlambat, ''], ['Alfa',c.alfa,''], ['Alfa sementara',c.pendingLate,'']]) + rateCard(rows) + `<section class="card">
      <div class="card-head">
      <h2>Riwayat terbaru</h2>${btn('Lihat semua', 'nav:attendance', 'secondary small')}</div>${table(rows, 5)}</section>`;
    return heading('Monitoring PKL / Ikhtisar', me.role==='pembimbing'?'Binaan sekolah':'Dashboard kehadiran', fmtDate(today) + ' · data bulan berjalan', btn('Buka rekap', 'nav:report', 'secondary')) + stats([['Hadir hari ini', c.hadir, ''], ['Terlambat', c.terlambat, ''], ['Alfa',c.alfa,''], ['Alfa sementara',c.pendingLate,'']]) + rateCard(rows) + `<div class="two">
      <section class="card">
      <div class="card-head">
      <h2>Kehadiran 7 hari</h2><span class="pill">Bulan ini</span>
      </div>
      ${chart(rows)}</section>
      <section class="card">
      <div class="card-head">
      <h2>Check-in hari ini</h2><span class="pill live">${store.mode === 'demo' ? 'Demo' : data.synced && navigator.onLine ? 'Real-time' : 'Belum sinkron'}</span>
      </div>${now.some(a => a.checkIn) ? `<div class="list">${now.filter(a => a.checkIn).sort((a, b) => clock(b.checkIn).localeCompare(clock(a.checkIn))).slice(0, 8).map(a => `<div class="list-row">
      <div><strong>${esc(nameOf(a.uid))}</strong>
      <p class="muted">${clock(a.checkIn)}</p>
      </div>${pill(lateLabel(a))}</div>`).join('')}</div>` : empty('Belum ada presensi hari ini.')}</section>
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
    return `<div class="filter no-print"><label for="month">Bulan</label><input id="month" type="month" value="${month}">${own() ? '' : `<label for="studentFilter">Siswa</label><select id="studentFilter"><option value="">Semua siswa</option>${data.users.filter(u => u.role === 'siswa').map(u => `<option value="${esc(u.id)}" ${studentFilter === u.id ? 'selected' : ''}>${esc(u.nama)}</option>`).join('')}</select>`}${own() ? '' : `<label for="cohortFilter">Angkatan</label><select id="cohortFilter"><option value="">Semua angkatan</option>${[...new Set([...data.users, ...data.attendance, ...data.journals].map(u => u.angkatan).filter(Boolean))].sort().map(y => `<option value="${esc(y)}" ${cohortFilter === y ? 'selected' : ''}>${esc(y)}</option>`).join('')}</select>`}${own()?'':`<label for="classFilter">Kelas</label><select id="classFilter"><option value="">Semua kelas</option>${[...new Set(data.users.filter(u=>u.role==='siswa').map(u=>u.kelas).filter(Boolean))].sort().map(k=>`<option ${classFilter===k?'selected':''} value="${esc(k)}">${esc(k)}</option>`).join('')}</select>`}${withStatus ? `<label for="statusFilter">Status</label><select id="statusFilter"><option value="">Semua status</option>${statuses.map(s => `<option ${statusFilter === s ? 'selected' : ''}>${s}</option>`).join('')}<option value="pendingLate" ${statusFilter==='pendingLate'?'selected':''}>Alfa sementara</option></select>` : ''}</div>`;
}
function attendance() {
    return heading('Presensi', 'Kehadiran', 'Catat presensi dan tinjau riwayat kehadiran.', me.role === 'admin' ? btn('Catat alfa', 'alfa', 'secondary') : '') + (own()?attendancePanel():'') + `<section class="card">${filters()}<div class="spaced">${table(filtered())}</div>
      </section>` + (me.role!=='instruktur'?`<section class="card">${productivity.renderLeaves()}</section>`:'') + (own() || studentFilter ? calendar(month, data.attendance.filter(a => matchesCohort(a) && (!studentFilter || a.uid === studentFilter)), scheduleFor(data.settings,own()?me:data.users.find(u=>u.id===studentFilter))) : '');
}
function journalPhotos(j){return [j?.fotoBukti,...(Array.isArray(j?.fotoTambahan)?j.fotoTambahan:[])].filter(v=>typeof v==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v));}
function photo(j) {return `<div class="photo-grid">${journalPhotos(j).map((v,i)=>`<img class="evidence" src="${esc(v)}" alt="Foto kegiatan ${i+1}" loading="lazy">`).join('')}</div>`;}
function photoFields(j,locked=false){return locked?'<p class="note">Foto terkunci setelah hari berganti.</p>':`<div class="photo-grid">${journalPhotos(j).map((v,i)=>`<label class="photo-choice"><img class="evidence" src="${esc(v)}" alt="Foto ${i+1}"><span><input type="checkbox" name="removePhoto" value="${i}"> Hapus</span></label>`).join('')}</div><label class="field">Tambah foto (maks. 4 total)<input name="foto" type="file" multiple accept="image/jpeg,image/png,image/webp"></label>`;}
async function collectPhotos(f,old,locked=false){const prev=journalPhotos(old);if(locked){if(f.getAll('foto').some(x=>x.size)||f.has('removePhoto'))throw Error('Foto sudah terkunci.');return {fotoBukti:old?.fotoBukti||'',fotoTambahan:old?.fotoTambahan||[]};}const remove=new Set(f.getAll('removePhoto').map(Number));const files=f.getAll('foto').filter(x=>x.size);const kept=prev.filter((v,i)=>!remove.has(i));if(kept.length+files.length>4)throw Error('Maksimal 4 foto.');for(const file of files)kept.push(await compress(file));return {fotoBukti:kept[0]||'',fotoTambahan:kept.slice(1)};}

function journalList(rs, controls = true) {
    return rs.length ? rs.map(j => `<article class="card">
      <div class="card-head">
      <div>
      <h2>${esc(j.judul)}</h2>
      <p class="muted">${own() ? '' : esc(nameOf(j.uid)) + ' · '}${fmtDate(j.tanggal)}</p>
      </div>${pill(j.statusPersetujuan)}</div>
      <p class="journal-text">${esc(j.uraian)}</p>${photo(j)}${j.catatanPembimbing ? `<div class="subtle">Catatan pembimbing: ${esc(j.catatanPembimbing)}</div>` : ''}${controls ? `<div class="actions spaced no-print">${me.role==='admin'?btn('Kelola foto','admin-photo:'+esc(j.id),'secondary'):''}${own() && j.statusPersetujuan !== 'disetujui' ? btn('Ubah jurnal', 'editj:' + esc(j.id), 'secondary') : canReview() && j.statusPersetujuan === 'menunggu' ? btn('Setujui / tinjau', 'review:' + esc(j.id)) : ''}</div>` : ''}</article>`).join('') : empty('Belum ada jurnal.');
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
      <div class="report-summary">${[...statuses,'pendingLate'].map(s => `<div class="card">${pill(s==='pendingLate'?'Alfa sementara':s)}<strong>${c[s]}</strong>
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
    const archived = data.users.filter(u => u.dihapus && !u.permanentlyHidden);
    const accountRow = u => `<article class="account-row" data-account-search="${esc([u.nama,u.email,u.role,u.tempatPKL,u.id,u.kelas,u.angkatan].join(' ').toLowerCase())}">
          <div class="avatar">${esc(u.nama?.slice(0,1).toUpperCase())}</div><div class="account-identity"><h2>${esc(u.nama || 'Profil lama')}</h2><p class="muted">${esc(u.email || 'Email belum diisi')} · ${esc(cap(u.role))}</p><p class="note">${esc(u.kelas||'')} ${esc(u.angkatan||'')} · ${esc(u.tempatPKL || '—')}${u.instrukturUid ? ' · Instruktur: ' + esc(nameOf(u.instrukturUid)) : ''}</p></div>
          <div>${pill(u.dihapus ? 'dihapus' : u.aktif ? 'aktif' : 'nonaktif')}${u.aktif&&!u.dihapus?`<div data-presence="${esc(u.id)}">${presenceBadge(u.id)}</div>`:''}</div>
          <div class="actions">${u.role === 'admin' || u.id === me.id ? '<span class="note">Admin dilindungi</span>' : u.dihapus ? btn('Pulihkan profil', 'restoreu:' + esc(u.id), 'secondary small')+btn('Hapus permanen','hideu:'+esc(u.id),'danger small') : btn('Lihat akun','viewu:'+esc(u.id),'secondary small')+btn('Edit profil', 'editu:' + esc(u.id), 'secondary small') + btn('Hapus', 'archiveu:' + esc(u.id), 'danger small')}</div>
        </article>`;
    return heading('Administrasi / 01', 'Direktori akun', 'Buat dan kelola akun seluruh peran dari satu tempat.', btn('＋ Buat akun', 'newu')) +
        `<section class="card backend-status"><div><p class="eyebrow">PENGELOLAAN AKUN</p><p>Akun login dan profil tersambung otomatis. Jumlah akun tidak dibatasi oleh aplikasi.</p></div><span class="pill hadir">DATABASE AKTIF</span></section>` +
        `<div class="directory-intro"><strong>${active}</strong><span>akun aktif<br><small>${registered.length} profil terdaftar · ${archived.length} dihapus</small></span></div>
        <section class="card"><label class="field">Cari akun<input id="account-search" type="search" placeholder="Nama, kelas, angkatan, perusahaan"></label></section>
        <div class="account-list">${registered.map(accountRow).join('') || empty('Belum ada profil.')}</div>
        <section class="card spaced"><h2>Profil dihapus (${archived.length})</h2><p class="note">Arsip tidak menghapus riwayat.</p><div class="account-list">${archived.map(accountRow).join('') || empty('Tidak ada profil dihapus.')}</div></section>`;
}
function accountPreview(){
    if(me.role!=='admin')return '';
    const u=data.users.find(x=>x.id===viewedAccount&&!x.dihapus);
    if(!u)return heading('','Akun tidak tersedia','',btn('Kembali','nav:users','secondary'));
    const ids=new Set(u.role==='siswa'?[u.id]:u.role==='instruktur'?data.users.filter(x=>x.role==='siswa'&&x.aktif&&!x.dihapus&&x.instrukturUid===u.id).map(x=>x.id):data.users.filter(x=>x.role==='siswa'&&x.aktif&&!x.dihapus).map(x=>x.id));
    const a=sorted(data.attendance.filter(x=>ids.has(x.uid))),j=sorted(data.journals.filter(x=>ids.has(x.uid))),t=extra.tasks.filter(x=>ids.has(x.uid)),c=counts(a),done=t.filter(x=>x.state==='done').length;
    const e=data.mentoring.filter(x=>ids.has(x.uid));
    const detail=`<dl class="preview-details"><dt>Email</dt><dd>${esc(u.email||'—')}</dd><dt>Kelas / angkatan</dt><dd>${esc(u.kelas||'—')} / ${esc(u.angkatan||'—')}</dd><dt>Instansi</dt><dd>${esc(u.tempatPKL||'—')}</dd><dt>Instruktur</dt><dd>${esc(u.instrukturUid?nameOf(u.instrukturUid):'—')}</dd></dl>`;
    const progress=t.length?Math.round(done/t.length*100):0; const taskList=t.slice(0,12).map(x=>`<div class="list-row"><strong>${esc(x.title)}</strong><span>${esc(x.state==='done'?'Selesai':x.state==='review'?'Menunggu penilaian':x.state==='doing'?'Dikerjakan':'Belum dikerjakan')}</span></div>`).join('');
    return heading('',esc(u.nama),'Lihat akun · hanya baca',btn('Kembali','nav:users','secondary'))+`<section class="card profile-cover"><div class="avatar">${esc(u.nama.slice(0,1))}</div><div><h2>${esc(roleNames[u.role])}</h2>${presenceBadge(u.id)}</div>${detail}</section><section class="card"><div class="card-head"><h2>Periode presensi dan jurnal</h2><input id="month" type="month" aria-label="Bulan laporan" value="${esc(month)}"></div></section>`+stats([['Hadir',c.hadir,''],['Terlambat',c.terlambat,''],['Alfa total',c.alfa+c.pendingLate,'Termasuk menunggu'],['Menunggu instruktur',c.pendingLate,''],['Izin / sakit',c.izin+c.sakit,''],['Jurnal disetujui',j.filter(x=>x.statusPersetujuan==='disetujui').length+'/'+j.length,'']])+rateCard(a)+`<section class="card"><h2>Progres tugas</h2><strong>${extraReady?done+' / '+t.length+' selesai · '+progress+'%':'Memuat tugas…'}</strong><div class="rate-track"><span style="width:${t.length?Math.round(done/t.length*100):0}%"></span></div>${taskList||empty('Belum ada tugas.')}</section><section class="card"><h2>Evaluasi</h2>${e.length?e.slice(0,5).map(x=>`<div class="list-row"><strong>${esc(nameOf(x.uid))}</strong><span>${esc(x.score??'—')}</span></div>`).join(''):empty('Belum ada evaluasi.')}</section><section class="card"><h2>Presensi terbaru</h2>${table(a,15)}</section><h2>Jurnal terbaru</h2>${journalList(j.slice(0,5),false)}`;
}
function filterAccounts() {
    for (const row of root.querySelectorAll('[data-account-search]')) row.hidden = !row.dataset.accountSearch.includes(accountSearch.toLowerCase());
}
function appearance() {
    return heading('Preferensi', 'Tema & tampilan', 'Sesuaikan pengalaman visualmu.') + templateMarkup('theme-template');
}
function schoolHome(){const pupils=data.users.filter(u=>u.role==='siswa'&&u.aktif&&!u.dihapus),groups=new Map();for(const u of pupils){const k=(u.kelas||'Belum ada kelas')+' · '+(u.angkatan||'—');if(!groups.has(k))groups.set(k,[]);groups.get(k).push(u);}const pending=data.journals.filter(j=>j.statusPersetujuan==='menunggu').length,late=data.attendance.filter(a=>a.lateReview==='pending').length;return heading('','Binaan sekolah','')+`<section class="card school-overview"><div><span class="eyebrow">Siswa binaan</span><strong>${pupils.length}</strong></div><div class="actions">${btn('Tinjau jurnal · '+pending,'nav:journal')}${btn('Presensi · '+late,'nav:attendance','secondary')}</div></section><section class="card"><div class="card-head"><h2>Kelas dan angkatan</h2>${btn('Rekap kelas','nav:report','secondary')}</div><div class="school-groups">${[...groups].map(([name,us])=>`<article class="school-group"><h3>${esc(name)}</h3><strong>${us.length}</strong><span class="muted">siswa</span><div class="school-names">${us.slice(0,4).map(u=>`<span>${esc(u.nama)}</span>`).join('')}${us.length>4?`<span>+${us.length-4} lainnya</span>`:''}</div></article>`).join('')||empty('Belum ada siswa.')}</div></section>${rateCard(data.attendance)}`;}
function instructorHome() {
    return heading('Perusahaan / Ruang instruktur', 'Tim PKL', 'Pantau hanya siswa yang ditugaskan kepadamu.', btn('Muat ulang', 'reloadWorkspace', 'secondary')) +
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
function companyNames(){return [...new Set([...data.users.filter(u=>u.role==='siswa'&&u.aktif&&!u.dihapus).map(u=>u.tempatPKL),...extra.companies.filter(c=>c.state==='active').map(c=>c.name),...Object.keys(data.settings?.jadwalPerusahaan||{})].filter(Boolean))].sort((a,b)=>a.localeCompare(b));}
function settings() {
    if(me.role!=='admin')return '';
    const names=companyNames();
    if(!names.includes(selectedCompany))selectedCompany=names[0]||'';
    const existing=scheduleFor(data.settings,{tempatPKL:selectedCompany}), c=existing||data.settings||defaults;
    return heading('Administrasi','Jadwal PKL','')+`<section class="card"><form id="settings-form" class="form">
      <label class="field">Perusahaan<select id="schedule-company" name="company" required><option value="" disabled ${!selectedCompany?'selected':''}>Pilih perusahaan</option>${names.map(n=>`<option value="${esc(n)}" ${n===selectedCompany?'selected':''}>${esc(n)}</option>`).join('')}</select></label>
      ${!names.length?'<p class="note">Tambahkan perusahaan atau isi tempat PKL siswa terlebih dahulu.</p>':''}
      ${existing&&data.settings?.jadwalPerusahaan?'<p class="note">Jadwal aktif · WIB</p>':'<p class="note">Belum ada jadwal khusus. Isi dan simpan.</p>'}
      <div class="form-grid">${field('jamMasuk','Jam masuk',c.jamMasuk,'time','required')}${field('batasTerlambat','Batas jadwal (kebijakan presensi 08:30)',c.batasTerlambat,'time','required')}${field('jamPulang','Jam pulang',c.jamPulang,'time','required')}${field('mulai','Mulai PKL',c.mulai,'date','required')}${field('selesai','Selesai PKL',c.selesai,'date','required')}</div><label>Hari kerja</label>
      <div class="weekdays">${['Min','Sen','Sel','Rab','Kam','Jum','Sab'].map((n,i)=>`<label><input type="checkbox" name="hariKerja" value="${i}" ${c.hariKerja.includes(i)?'checked':''}>${n}</label>`).join('')}</div>
      <p class="note">Atur seluruh perusahaan sebelum presensi. Jadwal baru tidak mengubah riwayat lama.</p>
      <button class="btn" type="submit" ${!selectedCompany?'disabled':''}>Simpan jadwal</button></form></section>
      <section class="card"><h2>Jadwal perusahaan</h2>${names.map(n=>{const j=data.settings?.jadwalPerusahaan?.[n];return `<div class="list-row"><strong>${esc(n)}</strong><span class="muted">${j?esc(j.jamMasuk+' – '+j.jamPulang+' · presensi 08:30 / 10:00'):'Belum diatur'}</span></div>`}).join('')||empty()}</section>`;
}
function dialog(title, body, closeLabel = 'Tutup') {
    modal.innerHTML = `<h2 id="dialog-title">${title}</h2>${body}<div class="actions spaced">${btn(closeLabel, 'close', 'secondary')}</div>`;
    prepareForms(modal);
    modal.showModal();
    raiseNotices();
    if (closeLabel === 'Batal') modal.querySelector('[data-act=close]')?.focus();
}
function journalDialog(j) {
    let dates = sorted(data.attendance.filter(a => a.uid === me.id && isAcceptedAttendance(a) && !data.journals.some(x => x.tanggal === a.tanggal && x.id !== j?.id)));
    if (!j && !dates.length) {
        toast('Check-in pada hari kerja sebelum menulis jurnal.', true);
        return;
    }
    dialog(j ? 'Ubah jurnal' : 'Tulis jurnal', `<form id="journal-form" class="form"><label class="field">Tanggal<select name="tanggal" ${j ? 'disabled' : ''}>${(j ? [j] : dates).map(a => `<option value="${a.tanggal}">${fmtDate(a.tanggal)}</option>`).join('')}</select></label>${field('judul', 'Judul kegiatan', j?.judul, 'text', 'required maxlength="120"')}<label class="field">Uraian kegiatan<textarea name="uraian" maxlength="4000" required>${esc(j?.uraian || '')}</textarea></label>${photoFields(j,Boolean(j&&j.tanggal!==day()))}<button class="btn" type="submit">Simpan jurnal</button>
      </form>`);
    modal.dataset.jid = j?.id || '';
    const date=modal.querySelector('[name=tanggal]'), files=modal.querySelector('[name=foto]');if(date&&files){const sync=()=>{files.disabled=date.value!==day();if(files.disabled)files.value='';};date.addEventListener('change',sync);sync();}
}
function userDialog(u) {
    if (u?.role === 'admin') return;
    const restoring = u?.dihapus === true;
    dialog(restoring ? 'Pulihkan profil' : u ? 'Edit profil' : 'Buat akun baru', templateMarkup('account-template'));
    const form = $('#user-form');
    const cohort=form.elements.angkatan;
    const year=new Date().getFullYear();
    for(const v of [...new Set([...data.users.map(x=>x.angkatan),u?.angkatan,...Array.from({length:12},(_,i)=>String(year-6+i))].filter(Boolean))].sort())cohort.add(new Option(v,v));
    cohort.add(new Option('＋ Tambah angkatan','__new'));
    cohort.addEventListener('change',()=>{if(cohort.value!=='__new')return;const v=prompt('Nama angkatan (maks. 20 karakter)')?.trim();if(v&&v.length<=20&&v!=='__new'){if(![...cohort.options].some(o=>o.value===v))cohort.add(new Option(v,v),cohort.options.length-1);cohort.value=v;}else cohort.value='';});
    for (const key of ['nama','email','role','kelas','tempatPKL','angkatan']) {
        if (u?.[key] !== undefined) form.elements[key].value = u[key];
    }
    form.elements.password.required = !u;
    form.elements.password.closest('[data-create-only]').hidden = Boolean(u);
    form.dataset.editing = u && !restoring ? 'yes' : 'no';
    form.dataset.uid = u?.id || '';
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
            line(`${r.tanggal} | ${nameOf(r.uid)} | ${lateLabel(r)} | ${clock(r.checkIn)} - ${clock(r.checkOut)} | ${r.keterangan || ''}`);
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
    if(t.id==='schedule-company'&&me?.role==='admin'){if(t.form?.dataset.dirty==='true'&&!confirm('Ganti perusahaan tanpa menyimpan perubahan?')){t.value=selectedCompany;return;}selectedCompany=t.value;render();return;}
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
    else if(t.id==='classFilter'){classFilter=t.value;studentFilter='';render();}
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
    if(act==='login-theme'&&!me){const mode=appearanceMode(id);rememberAppearance(mode);applyTheme({mode});return;}
    if(act==='toggle-password'&&!me){const input=root.querySelector('[name=password]');if(input){const visible=input.type==='password';input.type=visible?'text':'password';b.textContent=visible?'Sembunyi':'Lihat';b.setAttribute('aria-pressed',String(visible));}return;}
    if(act==='tickets-reload'&&me?.role==='admin')return run(async()=>{ticketRows=[];ticketCursor=null;await loadTickets();});
    if(act==='tickets-more'&&me?.role==='admin')return run(loadTickets);
    if(act==='ticket-handle'&&me?.role==='admin')return run(async()=>{await store.loginTicketHandle(id);const r=ticketRows.find(x=>x.id===id);if(r)r.handled=true;toast('Ditandai ditangani.');});
    if(act==='install') return installCerePresence(toast);
    if(act.startsWith('x-') && me) return productivity.click(act,[id,...rest],menus());
    if (act === 'login')
        return run(async () => enter(await store.login(id)));
    if (act === 'feedback' && me && !modal.open) {
        if(me.role==='admin')return run(async()=>{feedbackRows=[];feedbackCursor=null;await loadFeedback();});
        return run(async()=>{const row=await store.feedbackOwn();dialog('Pengaduan',(row?`<section class="feedback-item"><span class="pill">${esc(row.category)}</span><p>${esc(row.message)}</p><h3>Jawaban admin</h3><p>${esc(row.reply||'Menunggu tanggapan')}</p></section><p class="note">Satu pengaduan per hari.</p>`:`<form id="feedback-form" class="form"><label class="field">Kategori<select name="category" required><option value="web">Website</option><option value="akun">Akun</option><option value="lainnya">Lainnya</option></select></label><label class="field">Kendala<textarea name="message" required minlength="5" maxlength="1000" rows="4"></textarea></label><p class="note">Hanya kamu dan admin. Jangan tulis sandi.</p><p class="error" id="feedback-error" role="alert" hidden></p><button class="btn" type="submit">Kirim</button></form>`)+`<div class="actions spaced">${btn('Riwayat jawaban','feedback-history','secondary')}</div>`);});
    }
    if(act==='feedback-history'&&me&&me.role!=='admin'){modal.close();return dialog('Riwayat pengaduan',`<form id="feedback-history-form" class="form">${field('date','Tanggal',day(),'date',`required max="${day()}"`)}<button class="btn" type="submit">Lihat jawaban</button></form><div id="feedback-history-result" class="spaced"></div>`);}
    if(act==='feedback-more'&&me?.role==='admin')return run(loadFeedback);
    if(act==='feedback-reply'&&me?.role==='admin'){const r=feedbackRows.find(x=>x.id===id);if(!r)return;modal.close();dialog('Balas pengaduan',`<p>${esc(r.message)}</p><form id="feedback-reply-form" class="form"><input type="hidden" name="id" value="${esc(r.id)}"><label class="field">Jawaban<textarea name="reply" required maxlength="2000">${esc(r.reply||'')}</textarea></label><button class="btn" type="submit">Kirim jawaban</button></form>`,'Batal');return;}
    if(act==='device-notices'&&me){if(!('Notification' in window))return toast('Notifikasi perangkat tidak didukung.');const result=await Notification.requestPermission();noticeEnabled=result==='granted';toast(noticeEnabled?'Notifikasi saat aplikasi terbuka aktif.':'Izin notifikasi belum diberikan.');return;}
    if (act === 'logout') {
        if (!me || modal.open) return;
        return dialog('Yakin mau keluar?', '<p>Keluar dari akun di perangkat ini?</p><div class="actions spaced">' + btn('Ya, keluar', 'confirm-logout', 'danger') + '</div>', 'Batal');
    }
    if (act === 'confirm-logout')
        return run(async () => {
            await store.logout();
            unsub?.(); stopExtra?.(); stopPresence?.();stopTickets?.();clearInterval(heartbeatTimer);personal={};presence={}; productivity.reset();
            if (modal.open) modal.close();
            clearNotices();
            me = null;
            data = null;
            loginScreen();
        });
    if (act === 'retry-workspace' && me) { showWorkspaceLoading(root); return refresh(); }
    if (act === 'nav')
        return navigate(id);
    if (act === 'close') {
        modal.close();
        refresh();
        return;
    }
    if(act==='reset'&&!modal.open){return dialog('Bantuan akun',`<form id="login-support-form" class="form"><label class="field">Kendala<select name="category">${Object.entries(ticketLabels).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label>${field('name','Nama','','text','required maxlength="100"')}<label class="field">Pesan<textarea name="message" required minlength="5" maxlength="1000" rows="4"></textarea></label><p class="note">Jangan tulis kata sandi. Pesan hanya dibaca admin.</p><p id="ticket-error" role="alert" hidden></p><button class="btn" type="submit">Kirim ke admin</button></form>`,'Kembali');}
    if (!me)
        return;
    if(act==='admin-photo'&&me.role==='admin'){const j=data.journals.find(x=>x.id===id);if(!j)return;dialog('Kelola foto jurnal',`<form id="admin-photo-form" class="form">${photoFields(j)}<button class="btn" type="submit">Simpan foto</button></form>`,'Batal');modal.dataset.jid=id;return;}
    if(act==='edit-self')return dialog('Edit profil',`<form id="personal-form" class="form">${field('nickname','Nama panggilan',personal.nickname||'','text','maxlength="50"')}<label class="field">Bio<textarea name="bio" maxlength="300">${esc(personal.bio||'')}</textarea></label><label class="field">Foto profil<input type="file" name="avatar" accept="image/jpeg,image/png,image/webp"></label><label><input name="removeAvatar" type="checkbox"> Hapus foto profil</label><button class="btn" type="submit">Simpan profil</button></form>`,'Batal');
    if(act==='viewu'&&me.role==='admin'){viewedAccount=id;return navigate('account');}
    if(act==='hideu'&&me.role==='admin'){const u=data.users.find(x=>x.id===id&&x.dihapus&&!x.permanentlyHidden);if(!u)return;return dialog('Hapus permanen dari daftar?',`<p>Profil ${esc(u.nama)} tidak dapat dipulihkan dari web. Riwayat dan akun Authentication tetap ada.</p>${btn('Hapus permanen','confirm-hideu:'+esc(id),'danger')}`,'Batal');}
    if(act==='confirm-hideu'&&me.role==='admin')return run(async()=>{await store.hideUser(id);modal.close();toast('Profil disembunyikan permanen.');});
    if(act==='late-checkin'&&own()){if(data.attendance.some(a=>a.uid===me.id&&a.tanggal===day())||attendancePhase(scheduleFor(data.settings,me))!=='late')return toast('Presensi tidak tersedia.',true);return dialog('Alasan terlambat',`<form id="late-checkin-form" class="form"><label class="field">Alasan<textarea name="reason" required maxlength="500" rows="3"></textarea></label><p class="note">Instruktur menentukan kehadiran. Sementara dihitung alfa.</p><button class="btn" type="submit">Kirim & check-in</button></form>`,'Batal');}
    if(act==='late-review'&&me.role==='instruktur'){
        const r=data.attendance.find(a=>a.id===id&&a.lateReview==='pending');if(!r)return;
        return dialog('Tinjau keterlambatan',`<p><strong>${esc(nameOf(r.uid))}</strong> · ${fmtDate(r.tanggal)} · ${clock(r.checkIn)}</p><p class="journal-text">${esc(r.keterangan)}</p><form id="late-review-form" class="form"><input type="hidden" name="id" value="${esc(id)}"><label class="field">Keputusan<select name="decision"><option value="approved">Terima (terlambat)</option><option value="rejected">Tolak (alfa)</option></select></label><label class="field">Catatan (wajib jika ditolak)<textarea name="note" maxlength="500" rows="3"></textarea></label><button class="btn" type="submit">Simpan keputusan</button></form>`,'Batal');
    }
    if(act==='verify-attendance'&&own())return run(async()=>{const r=await store.verifyAttendance();const ok=id==='out'?r?.checkOut:r?.checkIn;toast(ok?'Presensi tersimpan.':'Presensi belum tercatat. Muat ulang dan coba lagi.',!ok);});
    if (act === 'checkin' || act === 'checkout') {
        if (!own())
            return;
        if(act==='checkin'&&attendancePhase(scheduleFor(data.settings,me))==='late')return document.querySelector('[data-act=late-checkin]')?.click()||render();
        return run(async () => {
            if(act==='checkin')await store.attend('checkin');else await store.checkout();
            const row=await store.verifyAttendance();if(!(act==='checkin'?row?.checkIn:row?.checkOut))throw Error('Presensi belum terkonfirmasi. Coba lagi.');toast('Presensi berhasil dicatat.');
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
        $('#theme-form').dataset.dirty='true';
        $('#theme-form').elements.accent.value = id;
        previewTheme();
        return;
    }
    if (act === 'themeReset' && view === 'appearance') {
        $('#theme-form').dataset.dirty='true';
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
        return dialog('Catat alfa', `<form id="alfa-form" class="form"><label class="field">Siswa<select name="uid" required>${data.users.filter(u => u.role === 'siswa').map(u => `<option value="${esc(u.id)}">${esc(u.nama)}</option>`).join('')}</select></label>${field('tanggal', 'Tanggal', shiftDay(day(), -1), 'date', `required max="${shiftDay(day(), -1)}"`)}<p class="note">Tidak menimpa presensi atau pengajuan yang ada.</p><button class="btn" type="submit">Catat alfa</button>
      </form>`);
    if (['csv', 'xlsx', 'pdf', 'print', 'backup'].includes(act) && store.mode === 'firebase' && (!navigator.onLine || !data.synced)) {
        return toast('Tunggu data dikonfirmasi server sebelum mengekspor.', true);
    }
    if (act === 'print')
        return window.print();
    if (act === 'csv') {
        let rows = [['Nama', 'Tanggal', 'Masuk WIB', 'Pulang WIB', 'Status', 'Keterangan'], ...filtered().map(r => [nameOf(r.uid), r.tanggal, clock(r.checkIn), clock(r.checkOut), lateLabel(r), [r.keterangan,r.lateReviewNote].filter(Boolean).join(' | ')])];
        return download(`CerePresence-${month}.csv`, '\ufeff' + rows.map(r => r.map(csvCell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
    }
    if (act === 'xlsx') {
        const rs=filtered(), js=matchingJournals(), c=counts(rs);
        const sheets=[{name:'Ringkasan',widths:[34,65],rows:[['CerePresence — Rekap PKL','Keterangan'],['Periode',month],['Sumber',store.mode==='demo'?'SIMULASI':'Data terkonfirmasi server'],['Siswa',studentFilter?nameOf(studentFilter):own()?me.nama:'Sesuai hak akses'],['Angkatan',cohortFilter||'Semua'],['Filter presensi',statusFilter||'Semua'],...statuses.map(x=>[cap(x),c[x]]),['Alfa sementara',c.pendingLate],['Kehadiran tercatat (%)',attendanceRate(rs)??'Belum ada data'],['Jurnal',js.length]]},
        {name:'Presensi',widths:[28,15,14,14,16,50],rows:[['Nama','Tanggal','Masuk WIB','Pulang WIB','Status','Keterangan'],...rs.map(r=>[nameOf(r.uid),r.tanggal,clock(r.checkIn),clock(r.checkOut),lateLabel(r),[r.keterangan,r.lateReviewNote].filter(Boolean).join(' | ')])]},
        {name:'Jurnal',widths:[28,15,34,65,22,50],rows:[['Nama','Tanggal','Judul','Uraian','Status','Catatan'],...js.map(j=>[nameOf(j.uid),j.tanggal,j.judul,j.uraian,j.statusPersetujuan,j.catatanPembimbing||''])]}];
        return download(`CerePresence-${month}.xlsx`,excelWorkbook(sheets),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    }
    if (act === 'pdf')
        return exportPDF();
    if (act === 'backup' && me.role === 'admin')
        return download(`CerePresence-backup-${month}.json`, JSON.stringify({ format: 'hadir-v1', mode: store.mode, month, ...data }, null, 2), 'application/json');
});
document.addEventListener('submit', async e => {
    let form = e.target;
    const formId = form.getAttribute('id') || '';
    e.preventDefault();
    let f = new FormData(form); if(e.submitter?.name)f.set(e.submitter.name,e.submitter.value); let get = k => String(f.get(k) || '').trim();
    if(formId==='login-support-form'&&!me){const submit=form.querySelector('button[type=submit]'),error=form.querySelector('#ticket-error');submit.disabled=true;error.hidden=true;try{await store.loginTicketSend(get('category'),get('name'),get('message'));if(modal.open&&form.isConnected){modal.close();toast('Pengaduan terkirim ke admin.');}}catch(e){if(form.isConnected){error.hidden=false;error.textContent=e.code==='auth/operation-not-allowed'?'Layanan bantuan belum diaktifkan admin.':e.code==='permission-denied'?'Pengaduan ditolak atau sudah dikirim hari ini.':'Belum terkirim. '+(e.message||'Coba lagi.');}}finally{submit.disabled=false;}return;}
    if (formId === 'login-form')
        return run(async () => { const u = await store.login(get('email'), String(f.get('password')), f.has('remember')); form.reset(); await enter(u); });
    if (!me)
        return;
    run(async () => {
        if(formId==='feedback-history-form'&&me.role!=='admin'){const r=await store.feedbackOwn(get('date'));$('#feedback-history-result').innerHTML=r?`<section class="feedback-item"><p>${esc(r.message)}</p><h3>Jawaban admin</h3><p>${esc(r.reply||'Menunggu tanggapan')}</p></section>`:empty('Tidak ada pengaduan.');return;}
        if(formId==='feedback-reply-form'&&me.role==='admin'){await store.feedbackReply(get('id'),get('reply'));}
        else if(formId==='personal-form'){let avatar=personal.avatar||'';if(f.has('removeAvatar'))avatar='';if(f.get('avatar')?.size)avatar=await compress(f.get('avatar'));const value={nickname:get('nickname'),bio:get('bio'),avatar};await store.personalSave(value);personal=value;}
        else if (formId === 'feedback-form' && me.role !== 'admin') {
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
            const old=data.journals.find(j=>j.id===modal.dataset.jid), date=old?.tanggal||get('tanggal');
            const pics=await collectPhotos(f,old,date!==day());
            if(!get('judul')||!get('uraian'))throw Error('Judul dan uraian wajib');
            await store.journal({tanggal:date,judul:get('judul'),uraian:get('uraian'),...pics});
        }else if(formId==='admin-photo-form'&&me.role==='admin'){const old=data.journals.find(j=>j.id===modal.dataset.jid);if(!old)throw Error('Jurnal tidak ditemukan');await store.adminPhotos(old.id,await collectPhotos(f,old));}
        else if (formId === 'review-form' && canReview()) {
            if (get('status') === 'perbaikan' && !get('catatan'))
                throw Error('Isi catatan perbaikan');
            await store.review(modal.dataset.jid, get('status'), get('catatan'));
        }
        else if (formId === 'user-form' && me.role === 'admin') {
            const account = { nama: get('nama'), email: get('email'), role: form.elements.role.value, kelas: get('kelas'), tempatPKL: get('tempatPKL'), angkatan: get('angkatan'), aktif: f.has('aktif'), instrukturUid: get('instrukturUid') };
            if (form.dataset.uid) await store.userSave(form.dataset.uid, account, form.dataset.editing === 'yes');
            else await store.userCreate(account, get('password'));
        }
        else if (formId === 'evaluation-form' && me.role === 'instruktur') {
            await store.evaluate({ uid: get('uid'), month, score: Number(get('score')), target: get('target'), feedback: get('feedback') });
        }
        else if (formId === 'theme-form') {
            const mode=appearanceMode(get('mode'));
            if(mode!=='identity') await store.themeSave(normalizeTheme({mode}));
            rememberAppearance(mode);
            currentTheme=applyTheme({mode});
        }
        else if(formId==='late-checkin-form'&&own()){if(data.attendance.some(a=>a.uid===me.id&&a.tanggal===day())||attendancePhase(scheduleFor(data.settings,me))!=='late')throw Error('Presensi telah ditutup atau sudah tercatat.');await store.attend('checkin',get('reason'));}
        else if(formId==='late-review-form'&&me.role==='instruktur'){await store.reviewLate(get('id'),get('decision')==='approved',get('note'));}
        else if (formId === 'settings-form' && me.role === 'admin') {
            let c = { jamMasuk: get('jamMasuk'), batasTerlambat: get('batasTerlambat'), jamPulang: get('jamPulang'), mulai: get('mulai'), selesai: get('selesai'), hariKerja: f.getAll('hariKerja').map(Number) };
            if (!validConfig(c)||c.batasTerlambat>=c.jamPulang||!companyNames().includes(get('company')))
                throw Error('Pilih perusahaan dan periksa urutan jam, periode serta hari kerja.');
            await store.companySchedule(get('company'),c);
        }
        else if (formId === 'alfa-form' && me.role === 'admin') {
            await store.alfa(get('uid'), get('tanggal'));
        }
        else
            return;
        if(form.dataset.dirty)delete form.dataset.dirty;
        if (modal.open)
            modal.close();
        toast('Data berhasil disimpan.');
    });
});
document.addEventListener('keydown',e=>{if(me&&!busy&&!modal.open&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();productivity.click('x-palette',[],menus());}});
modal.addEventListener('close', () => {
    raiseNotices();
    if (me && !busy)
        refresh();
});
window.addEventListener('online', () => refresh());
window.addEventListener('offline', () => refresh());
setInterval(updateClock, 1000);
try {
    if (firebaseConfig.apiKey && firebaseConfig.projectId) {
        const { firebaseStore } = await import('./firebase-store.js?v=7.0.0');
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
