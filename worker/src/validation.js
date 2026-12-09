// Pure input validation, shared by the callable functions and unit tests.
export const managedRoles = ['siswa', 'pembimbing', 'instruktur'];
export const validUid = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
export const validMonth = value => typeof value === 'string' && /^20\d{2}-(0[1-9]|1[0-2])$/.test(value);

function text(value, max, required = false) {
  if (typeof value !== 'string') throw Error('Teks tidak valid.');
  const result = value.trim();
  if (result.length > max || (required && !result)) throw Error('Panjang isian tidak valid.');
  return result;
}

export function validateAccount(input, create = false) {
  if (!input || !managedRoles.includes(input.role) || typeof input.aktif !== 'boolean') {
    throw Error('Peran atau status akun tidak valid.');
  }
  const email = text(input.email, 150, true).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw Error('Email tidak valid.');
  const password = input.password ?? '';
  if (typeof password !== 'string' || ((create || password) && (password.length < 8 || password.length > 128))) {
    throw Error('Kata sandi baru harus 8–128 karakter.');
  }
  const instrukturUid = input.role === 'siswa' ? (input.instrukturUid || '') : '';
  if (instrukturUid && !validUid(instrukturUid)) throw Error('Instruktur tidak valid.');
  return {
    password,
    profile: {
      nama: text(input.nama, 100, true), email, role: input.role,
      kelas: text(input.kelas ?? '', 80), tempatPKL: text(input.tempatPKL ?? '', 150),
      angkatan: text(input.angkatan ?? '', 20, true), aktif: input.aktif,
      instrukturUid, dihapus: false
    }
  };
}

export function validateEvaluation(input) {
  if (!validUid(input?.uid) || !validMonth(input?.month)) throw Error('Siswa atau periode tidak valid.');
  if (!Number.isInteger(input.score) || input.score < 0 || input.score > 100) throw Error('Nilai harus 0–100.');
  return { uid: input.uid, month: input.month, score: input.score,
    target: text(input.target, 1000, true), feedback: text(input.feedback, 2000, true) };
}

export function assignedTo(student, instructorUid) {
  return student?.role === 'siswa' && student.aktif === true && student.dihapus !== true && student.instrukturUid === instructorUid;
}
