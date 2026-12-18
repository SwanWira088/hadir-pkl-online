import { firebaseExpansion } from './expansion-store.js?v=7.0.0';
import { validateProfile, validateEvaluation, assignedTo, validUid } from './profile.js?v=7.0.0';
import { day, hm, monthRange, idFor, scheduleFor, attendancePhase, canCheckout, absenceDue, isWorkDate, validConfig, defaults } from './core.js?v=7.0.0';
const base = 'https://www.gstatic.com/firebasejs/11.10.0/';
export async function firebaseStore(config) {
    const [a, b, f] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js')]);
    const app = a.initializeApp(config), auth = b.getAuth(app), db = f.initializeFirestore(app, { localCache: f.memoryLocalCache() });
    let user = null, subs = [], cache = emptyCache(), generation = 0, instructorRefresh = null;
    function emptyCache() { return { users: [], attendance: [], journals: [], mentoring: [], settings: null, synced: false }; }
    const ref = (c, id) => f.doc(db, c, id);
    const online = () => {
        if (!navigator.onLine)
            throw Error('Offline. Sambungkan internet sebelum menyimpan.');
    };
    const archiveCutoff = value => value?.archivedAt ? Math.floor(value.archivedAt.toMillis() / 1000) + 1 : 0;
    async function profile(u) {
        if (!u)
            return null;
        let s = await f.getDocFromServer(ref('users', u.uid));
        if (!s.exists() || s.data().aktif !== true || s.data().dihapus === true || (await b.getIdTokenResult(u)).claims.auth_time < Math.max(s.data().sessionAfter || 0, archiveCutoff(s.data()))) {
            await b.signOut(auth);
            throw Error('Akun belum terdaftar atau tidak aktif. Hubungi admin.');
        }
        return { id: u.uid, ...s.data() };
    }
    function clear() {
        generation++;
        subs.forEach(stop => stop());
        subs = [];
        instructorRefresh = null;
        cache = emptyCache();
    }
    function watchProfile(err) {
        subs.push(f.onSnapshot(ref('users', user.id), { includeMetadataChanges: true }, s => {
            const next = s.data();
            const changed = next && ['nama','email','role','kelas','tempatPKL','angkatan','instrukturUid'].some(key => (next[key] ?? '') !== (user[key] ?? ''));
            if (!s.metadata.fromCache && (!s.exists() || !next.aktif || next.dihapus || changed || (next.sessionAfter || 0) > (user.sessionAfter || 0) || archiveCutoff(next) > archiveCutoff(user))) {
                expansion.stop();
                clear();
                b.signOut(auth).finally(() => location.reload());
            }
        }, err));
    }
    function listenInstructor(month, fn, err) {
        const version = generation, instructorId = user.id;
        const [start, end] = monthRange(month);
        let pending = null, revision = 0;
        const assigned = f.query(f.collection(db, 'users'), f.where('role', '==', 'siswa'),
            f.where('aktif', '==', true), f.where('instrukturUid', '==', instructorId));
        const rows = snap => snap.docs.map(d => ({ ...d.data(), id: d.id }));
        // Query one assigned UID at a time: never download the full student collection.
        const load = () => {
            if (pending) return pending;
            const round = revision;
            pending = (async () => {
                try {
                    const [pupils, settings] = await Promise.all([
                        f.getDocsFromServer(assigned), f.getDocFromServer(ref('settings', 'config'))
                    ]);
                    const users = rows(pupils).filter(p => assignedTo(p, instructorId));
                    const result = { users, attendance: [], journals: [], mentoring: [], settings: settings.data() || null, synced: true };
                    for (let i = 0; i < users.length; i += 4) {
                        await Promise.all(users.slice(i, i + 4).map(async pupil => {
                            const query = c => f.query(f.collection(db, c), f.where('uid', '==', pupil.id),
                                f.where('tanggal', '>=', start), f.where('tanggal', '<=', end));
                            const [att, journals, notes] = await Promise.all([
                                f.getDocsFromServer(query('attendance')), f.getDocsFromServer(query('journals')),
                                f.getDocsFromServer(f.query(f.collection(db, 'instructorNotes'), f.where('uid', '==', pupil.id)))
                            ]);
                            result.attendance.push(...rows(att));
                            result.journals.push(...rows(journals));
                            result.mentoring.push(...rows(notes).filter(n => n.month === month));
                        }));
                    }
                    if (version !== generation || round !== revision) return;
                    cache = result;
                    fn(true);
                } catch (error) {
                    if (version !== generation || round !== revision) return;
                    cache = emptyCache(); err(error); fn();
                } finally { pending = null; }
            })();
            return pending;
        };
        instructorRefresh = async () => { if (pending) await pending; if (version === generation) return load(); };
        watchProfile(err);
        // Invalidate cached data immediately when assignments change.
        subs.push(f.onSnapshot(assigned, { includeMetadataChanges: true }, async snap => {
            if (snap.metadata.fromCache || snap.metadata.hasPendingWrites || version !== generation) return;
            revision++;
            cache = emptyCache(); fn(false);
            if (pending) await pending;
            if (version === generation) load();
        }, error => { if (version === generation) { revision++; cache = emptyCache(); err(error); fn(false); } }));
        load();
        const timer = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 300000);
        subs.push(() => clearInterval(timer));
        return clear;
    }
    function listen(month, fn, err) {
        clear();
        if (user.role === 'instruktur') return listenInstructor(month, fn, err);
        const ready = new Set();
        const needed = user.role === 'siswa' ? 4 : 5;
        const mark = (key, s) => {
            if (s.metadata.fromCache || s.metadata.hasPendingWrites)
                ready.delete(key);
            else
                ready.add(key);
            cache.synced = ready.size === needed;
            fn(cache.synced);
        };
        const onError = error => { cache.synced = false; err(error); };
        const [start, end] = monthRange(month);
        const own = user.role === 'siswa';
        function q(c) {
            let filters = [f.where('tanggal', '>=', start), f.where('tanggal', '<=', end)];
            if (own)
                filters.unshift(f.where('uid', '==', user.id));
            return f.query(f.collection(db, c), ...filters);
        }
        for (let c of ['attendance', 'journals'])
            subs.push(f.onSnapshot(q(c), { includeMetadataChanges: true }, s => {
                cache[c] = s.docs.filter(d => !d.metadata.hasPendingWrites).map(d => ({ id: d.id, ...d.data() }));
                mark(c, s);
            }, onError));
        if (own)
            cache.users = [user];
        else
            subs.push(f.onSnapshot(f.collection(db, 'users'), { includeMetadataChanges: true }, s => {
                cache.users = s.docs.map(d => ({ id: d.id, ...d.data() }));
                mark('users', s);
            }, onError));
        subs.push(f.onSnapshot(ref('settings', 'config'), { includeMetadataChanges: true }, s => {
            cache.settings = s.exists() ? s.data() : null;
            mark('settings', s);
        }, onError));
        const noteQuery = own ? ref('instructorNotes', user.id + '_' + month) : f.query(f.collection(db, 'instructorNotes'), f.where('month', '==', month));
        subs.push(f.onSnapshot(noteQuery, { includeMetadataChanges: true }, s => {
            cache.mentoring = own ? (s.exists() ? [{ id: s.id, ...s.data() }] : []) : s.docs.map(d => ({ id: d.id, ...d.data() }));
            mark('mentoring', s);
        }, onError));
        watchProfile(onError);
        return () => clear();
    }
    const update = (c, id, v) => f.updateDoc(ref(c, id), v);
    const stamp = () => f.serverTimestamp();
    function auditProfile(tx,id,state){
        const log=f.doc(f.collection(db,'activityLog')), time=stamp();
        tx.set(log,{collection:'users',target:id,state,actor:user.id,updatedAt:time});
        return {activityId:log.id,activityAt:time};
    }
    const expansion = firebaseExpansion(f, db, () => user);
    let explicitLogout = false;
    b.onAuthStateChanged(auth, next => {
        if (!explicitLogout && user && next?.uid !== user.id) {
            expansion.stop(); clear(); user = null; location.reload();
        }
    });
    return { expansion, mode: 'firebase',
        async loginTicketSend(category,name,message){
            online();if(user)throw Error('Gunakan pengaduan dalam akun.');
            if(!['password','account','new','login','other'].includes(category)||!name.trim()||name.length>100||message.trim().length<5||message.length>1000)throw Error('Lengkapi pengaduan.');
            // Isolated anonymous session; never replace the primary account session.
            const guestApp=a.getApps().find(x=>x.name==='login-help')||a.initializeApp(config,'login-help');
            const guestAuth=b.getAuth(guestApp);await guestAuth.authStateReady();
            if(!guestAuth.currentUser){await b.setPersistence(guestAuth,b.browserLocalPersistence);await b.signInAnonymously(guestAuth);}
            const uid=guestAuth.currentUser.uid,date=day(),guestDb=f.getFirestore(guestApp);
            await f.setDoc(f.doc(guestDb,'loginTickets',idFor(uid,date)),{uid,date,category,name:name.trim(),message:message.trim(),createdAt:stamp(),handled:false});
        },
        loginTicketWatch(fn,err){if(user?.role!=='admin')return()=>{};return f.onSnapshot(f.query(f.collection(db,'loginTickets'),f.where('handled','==',false),f.limit(50)),s=>{if(!s.metadata.fromCache)fn(s.size);},err);},
        async loginTicketPage(cursor){online();if(user?.role!=='admin')throw Error('Khusus admin');const q=[f.orderBy('createdAt','desc')];if(cursor)q.push(f.startAfter(cursor));q.push(f.limit(50));const s=await f.getDocsFromServer(f.query(f.collection(db,'loginTickets'),...q));return {rows:s.docs.map(x=>({id:x.id,...x.data()})),cursor:s.size===50?s.docs.at(-1):null};},
        async loginTicketHandle(id){online();if(user?.role!=='admin')throw Error('Khusus admin');await update('loginTickets',id,{handled:true,handledAt:stamp(),handledBy:user.id});},
        async autoCheckout(uid,date){online();if(!user||!(user.role==='admin'||user.role==='siswa'&&user.id===uid))throw Error('Tidak diizinkan');const id=idFor(uid,date);await f.runTransaction(db,async tx=>{const [r,c,p]=await Promise.all([tx.get(ref('attendance',id)),tx.get(ref('settings','config')),tx.get(ref('users',uid))]);if(!r.exists()||!p.exists()||date!==day()||attendancePhase(scheduleFor(c.data(),p.data()))!=='closed')return;const v=r.data();if(!v.checkIn||v.checkOut||!['hadir','terlambat'].includes(v.status)||v.lateReview==='pending')return;tx.update(ref('attendance',id),{checkOut:stamp(),autoCheckout:true});});},
        async verifyAttendance(){online();const r=await f.getDocFromServer(ref('attendance',idFor(user.id,day())));return r.exists()?r.data():null;},
        async personalRead(uid){const r=await f.getDocFromServer(ref('personalProfiles',uid));return r.exists()?r.data():null;},
        async personalSave(value){online();await f.setDoc(ref('personalProfiles',user.id),value);},
        async heartbeat(){online();await f.setDoc(ref('presence',user.id),{lastSeen:stamp()});},
        presenceWatch(fn,err){const uid=user.id,isAdmin=user.role==='admin',target=isAdmin?f.collection(db,'presence'):ref('presence',uid);return f.onSnapshot(target,{includeMetadataChanges:true},s=>{if(user?.id!==uid||s.metadata.fromCache||s.metadata.hasPendingWrites)return;fn(isAdmin?Object.fromEntries(s.docs.map(d=>[d.id,d.data().lastSeen])):{[s.id]:s.data()?.lastSeen});},err);},
        async hideUser(id){online();if(user.role!=='admin')throw Error('Khusus admin.');await f.updateDoc(ref('users',id),{permanentlyHidden:true});}, async feedbackSend(category,message) {
            online();
            if (!user || !['siswa','pembimbing','instruktur'].includes(user.role)) throw Error('Tidak diizinkan.');
            if (!['web','akun','lainnya'].includes(category) || typeof message !== 'string' || message.trim().length < 5 || message.length > 1000) throw Error('Isi masukan 5–1000 karakter.');
            const date = day(), target = ref('feedback', idFor(user.id,date));
            await f.runTransaction(db, async tx => {
                if ((await tx.get(target)).exists()) throw Error('Kamu sudah mengirim masukan hari ini.');
                tx.set(target,{uid:user.id,date,category,message:message.trim(),createdAt:f.serverTimestamp()});
            });
        }, async feedbackOwn(date=day()){const r=await f.getDocFromServer(ref('feedback',idFor(user.id,date)));return r.exists()?{id:r.id,...r.data()}:null;},
        async feedbackReply(id,reply){online();if(user.role!=='admin'||!reply||reply.length>2000)throw Error('Jawaban tidak valid.');await f.updateDoc(ref('feedback',id),{reply,repliedAt:stamp(),repliedBy:user.id});},
        async feedbackPage(cursor){online();if(user.role!=='admin')throw Error('Tidak diizinkan');const constraints=[f.orderBy('createdAt','desc')];if(cursor)constraints.push(f.startAfter(cursor));constraints.push(f.limit(50));const snap=await f.getDocsFromServer(f.query(f.collection(db,'feedback'),...constraints));return {rows:snap.docs.map(d=>({id:d.id,...d.data()})),cursor:snap.size===50?snap.docs.at(-1):null};},
        async adminPhotos(id,value){online();if(user.role!=='admin')throw Error('Khusus admin');await f.updateDoc(ref('journals',id),value);},
        async feedbackList() {
            online();
            if (user?.role !== 'admin') throw Error('Tidak diizinkan.');
            const rows=await f.getDocsFromServer(f.query(f.collection(db,'feedback'),f.orderBy('createdAt','desc'),f.limit(50)));
            return rows.docs.map(d=>({id:d.id,...d.data()}));
        }, get user() {
            return user;
        }, async restore() {
            await auth.authStateReady();
            user = await profile(auth.currentUser);
            return user;
        }, async login(email, password, remember = true) {
            online();
            await b.setPersistence(auth, remember ? b.browserLocalPersistence : b.browserSessionPersistence);
            let x = await b.signInWithEmailAndPassword(auth, email, password);
            user = await profile(x.user);
            return user;
        }, async logout() {
            explicitLogout = true;
            try {
                await b.signOut(auth);
                expansion.stop(); clear(); user = null;
            } finally { explicitLogout = false; }
        }, async reset(email) {
            await b.sendPasswordResetEmail(auth, email);
        }, watch(fn, month, err) {
            return listen(month, fn, err);
        }, async read() {
            return cache;
        }, async attend(status, keterangan = '') {
            online();
            if (status !== 'checkin') throw Error('Gunakan pengajuan izin.');
            let tanggal = day(), id = idFor(user.id, tanggal);
            await f.runTransaction(db, async (tx) => {
                let [r, c, p, l] = await Promise.all([tx.get(ref('attendance', id)), tx.get(ref('settings', 'config')), tx.get(ref('users',user.id)),tx.get(ref('leaveRequests',id))]);
                if(l.exists()&&l.data().state!=='rejected')throw Error('Pengajuan izin/sakit sedang diproses.');
                if (r.exists()) {if(r.data().checkIn&&['hadir','terlambat'].includes(r.data().status))return;throw Error('Presensi hari ini sudah ada');}
                const cfg = scheduleFor(c.data(), p.data()), phase = attendancePhase(cfg);
                if (!['open','late'].includes(phase)) throw Error('Check-in ditutup atau jadwal belum diatur.');
                const reason = keterangan.trim();
                if (phase === 'late' && (!reason || reason.length>500)) throw Error('Isi alasan terlambat (maks. 500 karakter).');
                tx.set(ref('attendance', id), { uid: user.id, tanggal, angkatan: p.data().angkatan, status: phase==='late'?'terlambat':'hadir', checkIn: stamp(), checkOut: null, keterangan: phase==='late'?reason:'', createdAt: stamp(), ...(phase==='late'?{lateReview:'pending'}:{}) });
            });
        }, async reviewLate(id, approved, note='') {
            online();
            if (user.role!=='instruktur') throw Error('Hanya instruktur siswa yang dapat meninjau.');
            note=note.trim(); if(note.length>500 || (!approved&&!note)) throw Error('Isi catatan penolakan.');
            await update('attendance',id,{status:approved?'terlambat':'alfa',lateReview:approved?'approved':'rejected',lateReviewNote:note,lateReviewedBy:user.id,lateReviewedAt:stamp()});
            if(instructorRefresh) await instructorRefresh();
        }, async checkout() {
            online();
            let id = idFor(user.id, day());
            await f.runTransaction(db, async (tx) => {
                const [r,c,p] = await Promise.all([tx.get(ref('attendance',id)),tx.get(ref('settings','config')),tx.get(ref('users',user.id))]);
                const cfg=scheduleFor(c.data(),p.data());
                if(user.role!=='siswa'||!cfg||attendancePhase(cfg)==='closed')throw Error('Check-out tidak tersedia.');
                if(r.exists()&&r.data().checkOut&&['hadir','terlambat'].includes(r.data().status))return;
                if (!r.exists() || !canCheckout(r.data(),cfg))
                    throw Error('Check-out tidak tersedia');
                tx.update(ref('attendance', id), { checkOut: stamp() });
            });
        }, async journal(v) {
            online();
            let id = idFor(user.id, v.tanggal);
            await f.runTransaction(db, async (tx) => {
                let r = await tx.get(ref('journals', id));
                if (r.exists() && r.data().statusPersetujuan === 'disetujui')
                    throw Error('Jurnal terkunci');
                tx.set(ref('journals', id), { ...v, uid: user.id, angkatan: user.angkatan, statusPersetujuan: 'menunggu', catatanPembimbing: '', updatedAt: stamp() });
            });
        }, async review(id, status, catatan) {
            online();
            await update('journals', id, { statusPersetujuan: status, catatanPembimbing: catatan, reviewedAt: stamp(), reviewedBy: user.id });
        }, async userSave(id, v, editing = false) {
            online();
            if (user.role !== 'admin' || id === user.id) throw Error('Akun administrator dilindungi.');
            const value = validateProfile(id, v);
            await f.runTransaction(db, async tx => {
                const target = ref('users', id), old = await tx.get(target);
                const restoring = old.exists() && old.data().dihapus === true;
                if(old.exists()&&old.data().permanentlyHidden)throw Error('Profil sudah dihapus permanen.');
                if (editing ? (!old.exists() || restoring) : (old.exists() && !restoring))
                    throw Error(editing ? 'Profil tidak ditemukan atau sudah dihapus.' : 'UID sudah terdaftar. Gunakan Edit profil.');
                if (old.exists() && (old.data().role === 'admin' || old.data().role !== value.role))
                    throw Error('Profil dilindungi atau peran tidak dapat diubah.');
                if (restoring && !value.aktif) throw Error('Centang Akun aktif untuk memulihkan profil.');
                if (value.instrukturUid) {
                    const instructor = await tx.get(ref('users', value.instrukturUid));
                    if (!instructor.exists() || instructor.data().role !== 'instruktur' || !instructor.data().aktif || instructor.data().dihapus)
                        throw Error('Pilih instruktur yang aktif.');
                }
                const audit=auditProfile(tx,id,restoring?'restored':editing?'edited':'created');
                if (restoring) tx.update(target, { ...value, dihapus: false, ...audit });
                else if (editing) tx.update(target, {...value,...audit});
                else tx.set(target, {...value,...audit});
            });
        }, async userCreate(v, password) {
            online();
            if (user?.role !== 'admin') throw Error('Hanya admin yang dapat membuat akun.');
            const email = String(v.email || '').trim();
            const value = validateProfile('account', v, true);
            if (typeof password !== 'string' || password.length < 10 || password.length > 128) throw Error('Kata sandi awal harus berisi 10–128 karakter.');
            const endpoint = `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(config.apiKey)}`;
            const created = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }) });
            const auth = await created.json().catch(() => ({}));
            if (!created.ok) {
                const code = auth?.error?.message || '';
                const message = code.includes('EMAIL_EXISTS') ? 'Email sudah digunakan. Gunakan email lain.' : code.includes('WEAK_PASSWORD') ? 'Kata sandi belum memenuhi ketentuan.' : code.includes('OPERATION_NOT_ALLOWED') ? 'Pembuatan akun email belum aktif pada proyek autentikasi.' : 'Akun tidak dapat dibuat. Periksa email dan koneksi, lalu coba lagi.';
                throw Error(message);
            }
            const uid = auth.localId;
            if (!validUid(uid) || !auth.idToken) throw Error('Layanan autentikasi tidak mengembalikan akun yang valid.');
            try {
                await f.runTransaction(db, async tx => {
                    const target = ref('users', uid), old = await tx.get(target);
                    if (old.exists()) throw Error('Profil dengan ID akun ini sudah terdaftar.');
                    const audit = auditProfile(tx, uid, 'created');
                    tx.set(target, { ...value, ...audit });
                });
            } catch (error) {
                // Roll back the newly created login if its database profile could not be committed.
                try { await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${encodeURIComponent(config.apiKey)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: auth.idToken }) }); } catch { }
                throw error;
            }
        }, async userArchive(id) {
            online();
            if (!user || user.role !== 'admin' || id === user.id) throw Error('Akun administrator dilindungi.');
            await f.runTransaction(db, async tx => {
                const target = ref('users', id), old = await tx.get(target);
                if (!old.exists() || old.data().dihapus === true) throw Error('Profil tidak ditemukan atau sudah dihapus.');
                if (!['siswa','pembimbing','instruktur'].includes(old.data().role)) throw Error('Profil dilindungi.');
                tx.update(target, { aktif: false, dihapus: true, archivedAt: stamp(), ...auditProfile(tx,id,'archived') });
            });
        }, async themeRead() {
            const snap = await f.getDocFromServer(ref('preferences', user.id));
            return snap.exists() ? snap.data() : null;
        }, async themeSave(value) {
            online();
            await f.setDoc(ref('preferences', user.id), value);
        }, async evaluate(value) {
            online();
            const note = validateEvaluation(value);
            await f.setDoc(ref('instructorNotes', note.uid + '_' + note.month), { ...note, instructor: user.id, instructorName: user.nama, updatedAt: stamp() });
            if (instructorRefresh) await instructorRefresh();
        }, async reloadWorkspace() {
            if (instructorRefresh) await instructorRefresh();
        }, async settings(v) {
            online();
            await f.setDoc(ref('settings', 'config'), v);
        }, async companySchedule(name, value) {
            online(); if(user.role!=='admin'||!name||!validConfig(value)||value.batasTerlambat>=value.jamPulang) throw Error('Jadwal perusahaan tidak valid.');
            await f.runTransaction(db,async tx=>{const r=await tx.get(ref('settings','config'));const old=r.exists()?r.data():{...defaults}, schedules={...old.jadwalPerusahaan,[name]:value};tx.set(ref('settings','config'),{...old,jadwalPerusahaan:schedules});});
        }, async alfa(uid, tanggal, automatic=false) {
            online();
            let id = idFor(uid, tanggal);
            await f.runTransaction(db, async (tx) => {
                let [u, r, c, l] = await Promise.all([tx.get(ref('users', uid)), tx.get(ref('attendance', id)), tx.get(ref('settings','config')),tx.get(ref('leaveRequests',id))]);
                if(r.exists() || !u.exists() || u.data().role!=='siswa' || !u.data().aktif || u.data().dihapus || (l.exists() && l.data().state!=='rejected')) {if(automatic)return;throw Error('Presensi atau pengajuan sudah ada, atau siswa tidak aktif.');}
                const cfg=scheduleFor(c.data(),u.data());
                if(!cfg || !isWorkDate(tanggal,cfg) || (automatic ? tanggal!==day() || !absenceDue(cfg) : tanggal>=day())) {if(automatic)return;throw Error('Tanggal di luar jadwal perusahaan.');}
                tx.set(ref('attendance', id), { uid, tanggal, angkatan: u.data().angkatan, status: 'alfa', checkIn: null, checkOut: null, keterangan: automatic?'Alfa otomatis':'Dicatat admin', createdAt: stamp() });
            });
        } };
}
