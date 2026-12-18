import { demoExpansion } from './expansion-store.js?v=7.0.0';
import { validateProfile, validateEvaluation } from './profile.js?v=7.0.0';
import { day, shiftDay, defaults, idFor, statusAt, isWorkDate, scheduleFor, attendancePhase, canCheckout, absenceDue, isAcceptedAttendance, validConfig } from './core.js?v=7.0.0';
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
    return { expansion, mode: 'demo',
        async loginTicketSend(category,name,message){if(user)throw Error('Keluar dahulu');data.loginTickets||=[];const date=day(),id='guest_'+date;if(data.loginTickets.some(r=>r.id===id))throw Error('Pengaduan hari ini sudah dikirim.');data.loginTickets.push({id,date,category,name,message,createdAt:new Date().toISOString(),handled:false});save();},
        loginTicketWatch(fn){const tick=()=>{if(user?.role==='admin')fn(Math.min(50,(data.loginTickets||[]).filter(x=>!x.handled).length));};tick();const t=setInterval(tick,1000);return()=>clearInterval(t);},
        async loginTicketPage(cursor){if(user?.role!=='admin')throw Error('Khusus admin');const a=[...(data.loginTickets||[])].reverse(),i=cursor||0;return {rows:a.slice(i,i+50),cursor:i+50<a.length?i+50:null};},
        async loginTicketHandle(id){if(user?.role!=='admin')throw Error('Khusus admin');const r=data.loginTickets?.find(x=>x.id===id);if(!r)throw Error('Tidak ditemukan');r.handled=true;save();},
        async autoCheckout(uid,date){if(!(user?.role==='admin'||user?.id===uid&&user.role==='siswa'))throw Error('Tidak diizinkan');const p=data.users.find(x=>x.id===uid),r=data.attendance.find(x=>x.id===idFor(uid,date));if(date===day()&&attendancePhase(scheduleFor(data.settings,p))==='closed'&&r?.checkIn&&!r.checkOut&&['hadir','terlambat'].includes(r.status)&&r.lateReview!=='pending'){r.checkOut=new Date().toISOString();r.autoCheckout=true;save();}},
        async verifyAttendance(){return data.attendance.find(x=>x.id===idFor(user.id,day()))||null;},
        async personalRead(uid){if(user.role!=='admin'&&uid!==user.id)throw Error('Tidak diizinkan');return data.personalProfiles?.[uid]||null;},
        async personalSave(v){data.personalProfiles||={};data.personalProfiles[user.id]=v;save();},
        async heartbeat(){data.presence||={};data.presence[user.id]=new Date().toISOString();try{localStorage.setItem(KEY,JSON.stringify(data));}catch{}},
        presenceWatch(fn){const tick=()=>{if(user)fn(user.role==='admin'?data.presence||{}:{[user.id]:data.presence?.[user.id]});};tick();const timer=setInterval(tick,1500);return()=>clearInterval(timer);},
        async hideUser(id){const u=data.users.find(x=>x.id===id);if(user.role!=='admin'||!u?.dihapus||u.aktif||u.role==='admin')throw Error('Tidak diizinkan');u.permanentlyHidden=true;save();}, async feedbackSend(category,message) {
            if (!user || !['siswa','pembimbing','instruktur'].includes(user.role)) throw Error('Tidak diizinkan.');
            if (!['web','akun','lainnya'].includes(category) || typeof message !== 'string' || message.trim().length < 5 || message.length > 1000) throw Error('Isi masukan 5–1000 karakter.');
            const date=day(), id=idFor(user.id,date);
            data.feedback ||= [];
            if (data.feedback.some(r=>r.id===id)) throw Error('Kamu sudah mengirim masukan hari ini.');
            data.feedback.push({id,uid:user.id,date,category,message:message.trim(),createdAt:new Date().toISOString()});
            save();
        }, async feedbackOwn(date=day()){return (data.feedback||[]).find(r=>r.uid===user.id&&r.date===date)||null;},
        async feedbackReply(id,reply){if(user.role!=='admin'||!reply||reply.length>2000)throw Error('Tidak diizinkan');const r=data.feedback?.find(x=>x.id===id);if(!r)throw Error('Tidak ditemukan');Object.assign(r,{reply,repliedAt:new Date().toISOString(),repliedBy:user.id});save();},
        async feedbackPage(cursor){if(user.role!=='admin')throw Error('Tidak diizinkan');const start=cursor||0,all=[...(data.feedback||[])].sort((a,b)=>b.createdAt.localeCompare(a.createdAt));return {rows:all.slice(start,start+50),cursor:start+50<all.length?start+50:null};},
        async adminPhotos(id,value){if(user.role!=='admin')throw Error('Tidak diizinkan');const row=data.journals.find(j=>j.id===id);if(!row)throw Error('Jurnal tidak ditemukan');Object.assign(row,value);save();},
        async feedbackList() {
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
            const phase=attendancePhase(scheduleFor(data.settings,user));
            if(expansion.hasPendingLeave?.(id))throw Error('Pengajuan izin/sakit sedang diproses.');
            if (user.role !== 'siswa' || !['open','late'].includes(phase)) throw Error('Check-in tidak tersedia.');
            if(phase==='late'&&(!keterangan.trim()||keterangan.length>500))throw Error('Isi alasan terlambat.');
            const old=data.attendance.find(a=>a.id===id);if(old){if(old.checkIn&&['hadir','terlambat'].includes(old.status))return;throw Error('Presensi hari ini sudah ada');}
            data.attendance.push({ id, uid: user.id, tanggal, angkatan: user.angkatan, checkIn: status === 'checkin' ? new Date().toISOString() : null, checkOut: null, status: phase==='late'?'terlambat':'hadir', keterangan:phase==='late'?keterangan.trim():'', ...(phase==='late'?{lateReview:'pending'}:{}) });
            save();
        }, async reviewLate(id, approved, note='') {
            const r=data.attendance.find(a=>a.id===id), p=data.users.find(u=>u.id===r?.uid);
            if(!r||r.lateReview!=='pending'||!(user.role==='instruktur'&&p?.instrukturUid===user.id&&p.aktif&&!p.dihapus))throw Error('Tidak diizinkan.');
            note=note.trim();if(note.length>500||(!approved&&!note))throw Error('Isi catatan penolakan.');
            Object.assign(r,{status:approved?'terlambat':'alfa',lateReview:approved?'approved':'rejected',lateReviewNote:note,lateReviewedBy:user.id,lateReviewedAt:new Date().toISOString()});save();
        }, async checkout() {
            let r = data.attendance.find(a => a.id === idFor(user.id, day()));
            if(r?.checkOut&&['hadir','terlambat'].includes(r.status))return;
            if (user.role!=='siswa'||!canCheckout(r,scheduleFor(data.settings,user)))
                throw Error('Check-out tidak tersedia');
            r.checkOut = new Date().toISOString();
            save();
        }, async journal(v) {
            let id = idFor(user.id, v.tanggal), old = data.journals.find(j => j.id === id);
            if(v.tanggal!==day()&&(v.fotoBukti!==(old?.fotoBukti||'')||JSON.stringify(v.fotoTambahan||[])!==JSON.stringify(old?.fotoTambahan||[])))throw Error('Foto terkunci');
            if (old?.statusPersetujuan === 'disetujui')
                throw Error('Jurnal terkunci');
            if (!data.attendance.some(a => a.id === id && isAcceptedAttendance(a)))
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
            const profile = validateProfile(id, v, !editing && v.role === 'admin');
            const old = data.users.find(u => u.id === id);
            const restoring = old?.dihapus === true;
            if (editing ? (!old || restoring) : (old && !restoring)) throw Error(editing ? 'Profil tidak ditemukan atau sudah dihapus' : 'UID sudah terdaftar');
            if (old?.permanentlyHidden || old?.role === 'admin' || (old && old.role !== profile.role)) throw Error('Profil dilindungi');
            if (restoring && !profile.aktif) throw Error('Centang Akun aktif untuk memulihkan profil.');
            if (profile.instrukturUid && !data.users.some(i => i.id === profile.instrukturUid && i.role === 'instruktur' && i.aktif && !i.dihapus)) throw Error('Instruktur tidak aktif');
            data.users = data.users.filter(u => u.id !== id).concat({ ...old, ...profile, ...(restoring ? { dihapus: false } : {}), id });
            expansion.auditProfile(id,restoring?'restored':editing?'edited':'created');
            save();
        }, async userCreate(v) {
            if (user?.role !== 'admin') throw Error('Hanya admin yang dapat membuat akun.');
            const id = 'demo_' + crypto.randomUUID().replaceAll('-', '');
            await this.userSave(id, v, false);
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
        }, async companySchedule(name,value) {
            if(user.role!=='admin'||!name||!validConfig(value)||value.batasTerlambat>=value.jamPulang)throw Error('Jadwal tidak valid.');
            data.settings={...data.settings,jadwalPerusahaan:{...data.settings.jadwalPerusahaan,[name]:value}};save();
        }, async alfa(uid, tanggal, automatic=false) {
            if (user.role !== 'admin' && !(automatic&&user.role==='siswa'&&uid===user.id))throw Error('Tidak diizinkan.');
            let id=idFor(uid,tanggal), u=data.users.find(x=>x.id===uid&&x.role==='siswa'&&x.aktif&&!x.dihapus), cfg=scheduleFor(data.settings,u);
            if (!u||!cfg||!isWorkDate(tanggal,cfg)||(automatic?(tanggal!==day()||!absenceDue(cfg)):tanggal>=day())) {if(automatic)return;throw Error('Tanggal tidak valid');}
            if(data.attendance.some(a=>a.id===id)||expansion.hasPendingLeave?.(id)){if(automatic)return;throw Error('Presensi atau pengajuan sudah ada');}
            data.attendance.push({id,uid,tanggal,angkatan:u.angkatan,checkIn:null,checkOut:null,status:'alfa',keterangan:automatic?'Alfa otomatis':'Dicatat admin'});
            save();
        } };
}
