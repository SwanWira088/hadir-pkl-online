import { day, shiftDay, defaults, idFor, statusAt, isWorkDate } from './core.js';
const KEY = 'hadir-demo-v1';
function seed() {
    const users = [{ id: 's1', nama: 'Wira (Demo)', email: 'siswa@demo.test', role: 'siswa', kelas: 'XI RPL', tempatPKL: 'Studio Teknologi', angkatan: '2026', aktif: true }, { id: 's2', nama: 'Siswa Contoh', email: 'siswa2@demo.test', role: 'siswa', kelas: 'XI RPL', tempatPKL: 'Studio Teknologi', angkatan: '2026', aktif: true }, { id: 'p1', nama: 'Pembimbing Demo', email: 'pembimbing@demo.test', role: 'pembimbing', kelas: '', tempatPKL: '', angkatan: '2026', aktif: true }, { id: 'a1', nama: 'Admin Demo', email: 'admin@demo.test', role: 'admin', kelas: '', tempatPKL: '', angkatan: '2026', aktif: true }];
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
    return { users, attendance, journals, settings: { ...defaults } };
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
            data = JSON.parse(e.newValue) || seed();
            listener();
        }
    });
    return { mode: 'demo', get user() {
            return user;
        }, async login(role) {
            user = data.users.find(u => u.role === role && u.aktif);
            if (!user)
                throw Error('Akun demo tidak tersedia');
            return user;
        }, async logout() {
            user = null;
        }, watch(fn, month) {
            selectedMonth = month;
            listener = fn;
            fn();
            return () => listener = () => { };
        }, async read() {
            return { ...data, synced: true, users: user.role === 'siswa' ? data.users.filter(u => u.id === user.id) : data.users, attendance: data.attendance.filter(r => r.tanggal.startsWith(selectedMonth) && (user.role !== 'siswa' || r.uid === user.id)), journals: data.journals.filter(r => r.tanggal.startsWith(selectedMonth) && (user.role !== 'siswa' || r.uid === user.id)) };
        }, async attend(status, keterangan = '') {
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
            if (user.role === 'siswa')
                throw Error('Tidak diizinkan');
            let j = data.journals.find(j => j.id === id);
            if (!j || j.statusPersetujuan !== 'menunggu')
                throw Error('Jurnal sudah ditinjau');
            j.statusPersetujuan = status;
            j.catatanPembimbing = catatan;
            save();
        }, async userSave(id, v) {
            if (user.role !== 'admin')
                throw Error('Tidak diizinkan');
            if (id === user.id)
                throw Error('Akun sendiri tidak dapat diedit');
            data.users = data.users.filter(u => u.id !== id).concat({ ...v, id });
            save();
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
