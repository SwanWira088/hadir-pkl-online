import { day, hm, monthRange, idFor } from './core.js';
const base = 'https://www.gstatic.com/firebasejs/11.10.0/';
export async function firebaseStore(config) {
    const [a, b, f] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js')]);
    const app = a.initializeApp(config), auth = b.getAuth(app), db = f.initializeFirestore(app, { localCache: f.memoryLocalCache() });
    let user = null, subs = [], notify = () => { }, cache = { users: [], attendance: [], journals: [], settings: null, synced: false };
    const ref = (c, id) => f.doc(db, c, id);
    const online = () => {
        if (!navigator.onLine)
            throw Error('Offline. Sambungkan internet sebelum menyimpan.');
    };
    async function profile(u) {
        if (!u)
            return null;
        let s = await f.getDocFromServer(ref('users', u.uid));
        if (!s.exists() || s.data().aktif !== true) {
            await b.signOut(auth);
            throw Error('Akun belum terdaftar atau tidak aktif. Hubungi admin.');
        }
        return { id: u.uid, ...s.data() };
    }
    async function clear() {
        subs.forEach(s => s());
        subs = [];
        cache = { users: [], attendance: [], journals: [], settings: null };
    }
    function listen(month, fn, err) {
        clear();
        notify = fn;
        const ready = new Set();
        const needed = user.role === 'siswa' ? 3 : 4;
        const mark = (key, s) => {
            if (s.metadata.fromCache || s.metadata.hasPendingWrites)
                ready.delete(key);
            else
                ready.add(key);
            cache.synced = ready.size === needed;
            fn();
        };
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
            }, err));
        if (own)
            cache.users = [user];
        else
            subs.push(f.onSnapshot(f.collection(db, 'users'), { includeMetadataChanges: true }, s => {
                cache.users = s.docs.map(d => ({ id: d.id, ...d.data() }));
                mark('users', s);
            }, err));
        subs.push(f.onSnapshot(ref('settings', 'config'), { includeMetadataChanges: true }, s => {
            cache.settings = s.exists() ? s.data() : null;
            mark('settings', s);
        }, err));
        subs.push(f.onSnapshot(ref('users', user.id), s => {
            if (!s.metadata.fromCache && (!s.exists() || !s.data().aktif || s.data().role !== user.role)) {
                clear();
                b.signOut(auth);
                location.reload();
            }
        }, err));
        return () => clear();
    }
    const update = (c, id, v) => f.updateDoc(ref(c, id), v);
    const stamp = () => f.serverTimestamp();
    return { mode: 'firebase', get user() {
            return user;
        }, async restore() {
            await auth.authStateReady();
            user = await profile(auth.currentUser);
            return user;
        }, async login(email, password) {
            online();
            await b.setPersistence(auth, b.browserSessionPersistence);
            let x = await b.signInWithEmailAndPassword(auth, email, password);
            user = await profile(x.user);
            return user;
        }, async logout() {
            clear();
            await b.signOut(auth);
            user = null;
        }, async reset(email) {
            await b.sendPasswordResetEmail(auth, email);
        }, watch(fn, month, err) {
            return listen(month, fn, err);
        }, async read() {
            return cache;
        }, async attend(status, keterangan = '') {
            online();
            let tanggal = day(), id = idFor(user.id, tanggal);
            await f.runTransaction(db, async (tx) => {
                let [r, c] = await Promise.all([tx.get(ref('attendance', id)), tx.get(ref('settings', 'config'))]);
                if (r.exists())
                    throw Error('Presensi hari ini sudah ada');
                if (!c.exists())
                    throw Error('Admin belum mengatur jadwal');
                let st = status === 'checkin' ? (hm() > c.data().batasTerlambat ? 'terlambat' : 'hadir') : status;
                tx.set(ref('attendance', id), { uid: user.id, tanggal, angkatan: user.angkatan, status: st, checkIn: status === 'checkin' ? stamp() : null, checkOut: null, keterangan, createdAt: stamp() });
            });
        }, async checkout() {
            online();
            let id = idFor(user.id, day());
            await f.runTransaction(db, async (tx) => {
                let r = await tx.get(ref('attendance', id));
                if (!r.exists() || !r.data().checkIn || r.data().checkOut)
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
        }, async userSave(id, v) {
            online();
            await f.setDoc(ref('users', id), v);
        }, async settings(v) {
            online();
            await f.setDoc(ref('settings', 'config'), v);
        }, async alfa(uid, tanggal) {
            online();
            let id = idFor(uid, tanggal);
            await f.runTransaction(db, async (tx) => {
                let [u, r] = await Promise.all([tx.get(ref('users', uid)), tx.get(ref('attendance', id))]);
                if (r.exists() || !u.exists())
                    throw Error('Data sudah ada atau siswa tidak ditemukan');
                tx.set(ref('attendance', id), { uid, tanggal, angkatan: u.data().angkatan, status: 'alfa', checkIn: null, checkOut: null, keterangan: 'Dicatat admin', createdAt: stamp() });
            });
        } };
}
