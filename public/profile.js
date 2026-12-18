// Profiles mirror Firebase Authentication identities and enforce the app's role schema.
export const validUid = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
export const validMonth = value => typeof value === 'string' && /^20\d{2}-(0[1-9]|1[0-2])$/.test(value);
const roles = ['siswa', 'pembimbing', 'instruktur'];
function text(value, max, required = false) {
    if (typeof value !== 'string') throw Error('Isian tidak valid.');
    const result = value.trim();
    if (result.length > max || (required && !result)) throw Error('Periksa isian yang wajib dan panjang teks.');
    return result;
}
export function validateProfile(uid, input, allowAdmin = false) {
    if (!validUid(uid)) throw Error('Salin UID yang benar dari Firebase Authentication.');
    if (!(roles.includes(input.role) || (allowAdmin && input.role === 'admin')) || typeof input.aktif !== 'boolean') throw Error('Peran atau status tidak valid.');
    const email = text(input.email, 150, true);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw Error('Email tidak valid.');
    if (input.role === 'admin') return { nama: text(input.nama, 100, true), email, role: 'admin', kelas: '', tempatPKL: '', angkatan: '', aktif: input.aktif, instrukturUid: '' };
    const instrukturUid = input.role === 'siswa' ? input.instrukturUid || '' : '';
    if (instrukturUid && (!validUid(instrukturUid) || instrukturUid === uid)) throw Error('Instruktur tidak valid.');
    return { nama: text(input.nama, 100, true), email, role: input.role,
        kelas: input.role === 'siswa' ? text(input.kelas ?? '', 80) : '', tempatPKL: text(input.tempatPKL ?? '', 150, input.role !== 'siswa'),
        angkatan: input.role === 'instruktur' ? '' : text(input.angkatan ?? '', 20, input.role === 'siswa'), aktif: input.aktif, instrukturUid };
}
export function assignedTo(student, instructorUid) {
    return student?.role === 'siswa' && student.aktif === true && student.dihapus !== true && student.instrukturUid === instructorUid;
}
export function validateEvaluation(input) {
    if (!validUid(input?.uid) || !validMonth(input?.month)) throw Error('Siswa atau periode tidak valid.');
    if (!Number.isInteger(input.score) || input.score < 0 || input.score > 100) throw Error('Nilai harus 0–100.');
    return { uid: input.uid, month: input.month, score: input.score,
        target: text(input.target, 1000, true), feedback: text(input.feedback, 2000, true) };
}
