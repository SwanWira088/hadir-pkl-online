import { demoExpansion } from './expansion-store.js?v=4.2.0';
import { validateProfile, validateEvaluation } from './profile.js?v=4.2.0';
import { day, shiftDay, defaults, idFor, statusAt, isWorkDate } from './core.js?v=4.2.0';
const KEY = 'cerepresence-demo-v3';
function seed() {
    const users = [{ id: 's1', nama: 'Wira (Demo)', email: 'siswa@demo.test', role: 'siswa', kelas: 'XI RPL', tempatPKL: 'Studio Teknologi', angkatan: '2026', aktif: true }, { id: 's2', nama: 'Siswa Contoh', email: 'siswa2@demo.test', role: 'siswa', kelas: 'XI RPL', tempatPKL: 'Studio Teknologi', angkatan: '2026', aktif: true }, { id: 'p1', nama: 'Pembimbing Demo', email: 'pembimbing@demo.test', role: 'pembimbing', kelas: '', tempatPKL: '', angkatan: '2026', aktif: true }, { id: 'a1', nama: 'Admin Demo', email: 'admin@demo.test', role: 'admin', kelas: '', tempatPKL: '', angkatan: '2026', aktif: true }];
    users[0].instrukturUid = 'i1';
    users.push({ id: 'i1', nama: 'Instruktur Demo', email: 'instruktur@demo.test', role: 'instruktur', kelas: '', tempatPKL: 'Studio Teknologi', angkatan: '2026', aktif: true });
    let attendance = [], journals = [];
    for (let i = 1; i <= 12; i++) {
        let tanggal = shiftDay(day(), -i);
        if (!isWorkDate(tanggal, defaults))
            continue;
        for (let u of users.slice(0, 2)) {
            let status = i % 5 === 0 ? 'izin' : i % 3 === 0 ? 'terlambat' : 'hadir';
            attendance.push({ id: idFor(u.id, tanggal), uid: u.id, tanggal, angkatan: u.angkatan, status, checkIn: status === 'izin' ? null : tanggal + 'T' + (status === 'hadir' ? '00:52' : '01:17') + ':00Z', checkOut: status === 'izin' ? null : tanggal + 'T09:00:00Z', keterangan: status === 'izin' ? 'Keperluan keluarga' : '' });
        }
        if (i < 5)
            journals.push({ id: 's1_' + tanggal, uid: 's1', tanggal, judul: 'Pengembangan antarmuka', uraian: 'Membuat komponen dan menguji halaman website.', fotoBukti: '', statusPersetujuan: i === 1 ? 'menunggu' : 'disetujui', catatanPembimbing: '', angkatan: '2026' });
    }
    return { users, attendance, journals, mentoring: [], preferences: {}, settings: { ...defaults } };
}
export function demoStore() {
    let data;
    try {
        data = JSON.parse(localStorage.getItem(KEY)) || seed();
    }
    catch {
        data = seed();
    }
    let user = null, listener = () => { }, selectedMonth = day().slice(0, 7);
    function save() {
        try {
            localStorage.setItem(KEY, JSON.stringify(data));
        }
        catch { }
        listener();
    }
    window.addEventListener('storage', e => {
        if (e.key === KEY) {
            try { data = JSON.parse(e.newValue) || seed(); } catch { data = seed(); }
            listener();
        }
    });
    const expansion = demoExpansion(() => user, () => data);
    return { expansion, mode: 'demo', async feedbackSend(category,message) {
            if (!user || !['siswa','pembimbing','instruktur'].includes(user.role)) throw Error('Tidak diizinkan.');
            if (!['web','akun','lainnya'].includes(category) || typeof message !== 'string' || message.trim().length < 5 || message.length > 1000) throw Error('Isi masukan 5–1000 karakter.');
            const date=day(), id=idFor(user.id,date);
            data.feedback ||= [];
            if (data.feedback.some(r=>r.id===id)) throw Error('Kamu sudah mengirim masukan hari ini.');
            data.feedback.push({id,uid:user.id,date,category,message:message.trim(),createdAt:new Date().toISOString()});
            save();
        }, async feedbackList() {
            if (user?.role !== 'admin') throw Error('Tidak diizinkan.');
            return [...(data.feedback||[])].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,50);
        }, get user() {
            return user;
        }, async login(role) {
            user = data.users.find(u => u.role === role && u.aktif && !u.dihapus);
            if (!user)
                throw Error('Akun demo tidak tersedia');
            return user;
        }, async logout() {
            expansion.stop();
            user = null;
        }, watch(fn, month) {
            selectedMonth = month;
            listener = fn;
            fn();
            return () => listener = () => { };
        }, async read() {
            const visible = user.role === 'siswa' ? data.users.filter(u => u.id === user.id) : user.role === 'instruktur' ? data.users.filter(u => u.role === 'siswa' && u.aktif && u.instrukturUid === user.id) : data.users;
            const ids = new Set(visible.map(u => u.id));
            return { synced: true, settings: data.settings, users: visible,
                attendance: data.attendance.filter(r => r.tanggal.startsWith(selectedMonth) && ids.has(r.uid)),
                journals: data.journals.filter(r => r.tanggal.startsWith(selectedMonth) && ids.has(r.uid)),
                mentoring: data.mentoring.filter(r => r.month === selectedMonth && ids.has(r.uid)) };
        }, async attend(status, keterangan = '') {
            if (status !== 'checkin') throw Error('Gunakan pengajuan izin.');
            let tanggal = day(), id = idFor(user.id, tanggal);
            if (user.role !== 'siswa' || !isWorkDate(tanggal, data.settings))
                throw Error('Di luar periode/hari kerja');
            if (data.attendance.some(a => a.id === id))
                throw Error('Presensi hari ini sudah ada');
            data.attendance.push({ id, uid: user.id, tanggal, angkatan: user.angkatan, checkIn: status === 'checkin' ? new Date().toISOString() : null, checkOut: null, status: status === 'checkin' ? statusAt(new Date(), data.settings.batasTerlambat) : status, keterangan });
            save();
        }, async checkout() {
            let r = data.attendance.find(a => a.id === idFor(user.id, day()));
            if (!r?.checkIn || r.checkOut)
                throw Error('Check-out tidak tersedia');
            r.checkOut = new Date().toISOString();
            save();
        }, async journal(v) {
            let id = idFor(user.id, v.tanggal), old = data.journals.find(j => j.id === id);
            if (old?.statusPersetujuan === 'disetujui')
                throw Error('Jurnal terkunci');
            if (!data.attendance.some(a => a.id === id && ['hadir', 'terlambat'].includes(a.status)))
                throw Error('Butuh presensi hadir');
            let row = { ...v, id, uid: user.id, angkatan: user.angkatan, statusPersetujuan: 'menunggu', catatanPembimbing: '' };
            data.journals = data.journals.filter(j => j.id !== id).concat(row);
            save();
        }, async review(id, status, catatan) {
            if (!['admin', 'pembimbing'].includes(user.role))
                throw Error('Tidak diizinkan');
            let j = data.journals.find(j => j.id === id);
            if (!j || j.statusPersetujuan !== 'menunggu')
                throw Error('Jurnal sudah ditinjau');
            j.statusPersetujuan = status;
            j.catatanPembimbing = catatan;
            save();
        }, async userSave(id, v, editing = false) {
            if (user.role !== 'admin' || id === user.id) throw Error('Tidak diizinkan');
            const profile = validateProfile(id, v);
            const old = data.users.find(u => u.id === id);
            const restoring = old?.dihapus === true;
            if (editing ? (!old || restoring) : (old && !restoring)) throw Error(editing ? 'Profil tidak ditemukan atau sudah dihapus' : 'UID sudah terdaftar');
            if (old?.role === 'admin' || (old && old.role !== profile.role)) throw Error('Profil dilindungi');
            if (restoring && !profile.aktif) throw Error('Centang Akun aktif untuk memulihkan profil.');
            if (profile.instrukturUid && !data.users.some(i => i.id === profile.instrukturUid && i.role === 'instruktur' && i.aktif && !i.dihapus)) throw Error('Instruktur tidak aktif');
            data.users = data.users.filter(u => u.id !== id).concat({ ...old, ...profile, ...(restoring ? { dihapus: false } : {}), id });
            expansion.auditProfile(id,restoring?'restored':editing?'edited':'created');
            save();
        }, async userArchive(id) {
            if (!user || user.role !== 'admin' || id === user.id) throw Error('Akun administrator dilindungi.');
            const target = data.users.find(u => u.id === id);
            if (!target || target.dihapus || !['siswa','pembimbing','instruktur'].includes(target.role)) throw Error('Profil dilindungi atau sudah dihapus.');
            Object.assign(target, { aktif: false, dihapus: true, archivedAt: new Date().toISOString() });
            expansion.auditProfile(id,'archived');
            save();
        }, async themeRead() {
            return data.preferences[user.id] || null;
        }, async themeSave(value) {
            data.preferences[user.id] = value;
            save();
        }, async evaluate(value) {
            value = validateEvaluation(value);
            const pupil = data.users.find(u => u.id === value.uid);
            if (user.role !== 'instruktur' || !pupil?.aktif || pupil.instrukturUid !== user.id) throw Error('Bukan siswa binaan');
            const id = value.uid + '_' + value.month;
            data.mentoring = data.mentoring.filter(n => n.id !== id).concat({ ...value, id, instructor: user.id, instructorName: user.nama, updatedAt: new Date().toISOString() });
            save();
        }, async reloadWorkspace() { listener();
        }, async settings(v) {
            if (user.role !== 'admin')
                throw Error('Tidak diizinkan');
            data.settings = v;
            save();
        }, async alfa(uid, tanggal) {
            if (user.role !== 'admin' || tanggal >= day() || !isWorkDate(tanggal, data.settings))
                throw Error('Tanggal tidak valid');
            let id = idFor(uid, tanggal);
            if (data.attendance.some(a => a.id === id))
                throw Error('Presensi sudah ada');
            let u = data.users.find(x => x.id === uid && x.role === 'siswa');
            if (!u)
                throw Error('Siswa tidak ditemukan');
            data.attendance.push({ id, uid, tanggal, angkatan: u.angkatan, checkIn: null, checkOut: null, status: 'alfa', keterangan: 'Dicatat admin' });
            save();
        } };
}
