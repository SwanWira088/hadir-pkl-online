export const statuses = ['hadir', 'terlambat', 'izin', 'sakit', 'alfa'];
export const roles = ['siswa', 'pembimbing', 'instruktur', 'admin'];
export const defaults = { jamMasuk: '08:00', batasTerlambat: '08:30', jamPulang: '16:00', mulai: '2026-01-01', selesai: '2027-12-31', hariKerja: [1, 2, 3, 4, 5] };
export function day(d = new Date()) {
    return new Date(d.getTime() + 7 * 3600000).toISOString().slice(0, 10);
}
export function shiftDay(date, n) {
    return new Date(Date.parse(date + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
}
export function hm(d = new Date()) {
    return new Date(d.getTime() + 7 * 3600000).toISOString().slice(11, 16);
}
export function fmtDate(s) {
    return validDate(s) ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(s + 'T00:00:00Z')) : '—';
}
export function asDate(v) {
    return v?.toDate ? v.toDate() : v ? new Date(v) : null;
}
export function clock(v) {
    const d = asDate(v);
    return d && !isNaN(d) ? hm(d) : '—';
}
export function statusAt(d, limit) {
    return hm(d) > limit ? 'terlambat' : 'hadir';
}
export function isWorkDate(d, c) {
    return d >= c.mulai && d <= c.selesai && c.hariKerja.includes(new Date(d + 'T00:00:00Z').getUTCDay());
}
export function counts(rows) {
    return {...Object.fromEntries(statuses.map(s => [s, rows.filter(r => r.status === s && r.lateReview !== 'pending').length])), pendingLate: rows.filter(r=>r.lateReview === 'pending').length};
}
export function monthRange(m) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m))
        throw Error('Bulan tidak valid');
    return [m + '-01', shiftDay(new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 1)).toISOString().slice(0, 10), -1)];
}
export function idFor(uid, date) {
    return uid + '_' + date;
}
export function validDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value + 'T00:00:00Z');
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function validConfig(c) {
    return !!c && ['jamMasuk', 'batasTerlambat', 'jamPulang'].every(k => /^([01]\d|2[0-3]):[0-5]\d$/.test(c[k])) && c.jamMasuk <= c.batasTerlambat && c.batasTerlambat <= c.jamPulang && validDate(c.mulai) && validDate(c.selesai) && c.mulai <= c.selesai && Array.isArray(c.hariKerja) && c.hariKerja.length > 0 && c.hariKerja.length <= 7 && new Set(c.hariKerja).size === c.hariKerja.length && c.hariKerja.every(d => Number.isInteger(d) && d >= 0 && d <= 6);
}
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Company names are the existing profile/placement key (exact spelling).
export function scheduleFor(config, pupil) {
    if (!config) return null;
    if (!Object.hasOwn(config, 'jadwalPerusahaan')) return validConfig(config) ? config : null;
    const name = pupil?.tempatPKL || '';
    const c = Object.hasOwn(config.jadwalPerusahaan || {}, name) ? config.jadwalPerusahaan[name] : null;
    return validConfig(c) && c.batasTerlambat < c.jamPulang ? c : null;
}
export function attendancePhase(cfg, now = new Date()) {
    if (!cfg) return 'unset';
    if (!isWorkDate(day(now), cfg)) return 'off';
    if (minuteOf(hm(now)) >= closeMinute(cfg)) return 'closed';
    if (minuteOf(hm(now)) >= checkinCutoff(cfg)) return 'locked';
    return minuteOf(hm(now)) > 510 ? 'late' : 'open';
}
export function lateLabel(row) {
    return row.lateReview === 'pending' ? 'Alfa sementara · menunggu instruktur' : row.lateReview === 'rejected' ? 'Alfa · ditolak' : row.status;
}
export function isAcceptedAttendance(row) {
    return ['hadir','terlambat'].includes(row.status) && row.lateReview !== 'pending';
}
export function autoAlfaRow(row) {
    return row?.status === 'alfa' && row.checkIn == null && row.keterangan === 'Alfa otomatis';
}

export function minuteOf(value){const [h,m]=value.split(':').map(Number);return h*60+m;}
export function checkinCutoff(cfg){return Math.min(600,minuteOf(cfg.jamPulang));}
export function absenceDue(cfg,now=new Date()){return !!cfg && isWorkDate(day(now),cfg) && minuteOf(hm(now))>=checkinCutoff(cfg);}
export function closeMinute(cfg){return Math.min(1440,minuteOf(cfg.jamPulang)+15);}
export function canCheckout(row,cfg,now=new Date()){return !!row?.checkIn && !row.checkOut && isAcceptedAttendance(row) && checkoutDue(cfg,now) && attendancePhase(cfg,now)!=='closed';}
export function checkoutDue(cfg,now=new Date()){return !!cfg && isWorkDate(day(now),cfg) && minuteOf(hm(now))>=minuteOf(cfg.jamPulang);}
