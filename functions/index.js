import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { randomUUID } from 'node:crypto';
import { validateAccount, validateEvaluation, validUid, validMonth, assignedTo } from './validation.js';

initializeApp();
const auth = getAuth();
const db = getFirestore();
const options = { region: 'asia-southeast1', maxInstances: 3, timeoutSeconds: 60 };
const users = db.collection('users');
const notes = db.collection('instructorNotes');
const fail = (code, message) => { throw new HttpsError(code, message); };
const stamp = () => FieldValue.serverTimestamp();

async function requireRole(request, role) {
  const uid = request.auth?.uid;
  if (!uid) fail('unauthenticated', 'Masuk terlebih dahulu.');
  const [profile, account] = await Promise.all([users.doc(uid).get(), auth.getUser(uid).catch(() => null)]);
  const p = profile.data();
  const tokenTime = request.auth.token.auth_time * 1000;
  if (!account || account.disabled || !p?.aktif || p.dihapus || p.role !== role ||
      !Number.isFinite(tokenTime) || tokenTime < Date.parse(account.tokensValidAfterTime || '1970-01-01')) {
    fail('permission-denied', 'Hak akses tidak tersedia. Masuk ulang jika sesi berubah.');
  }
  return uid;
}

function checked(fn) {
  try { return fn(); } catch (error) { fail('invalid-argument', error.message); }
}

async function checkAssignment(profile) {
  if (!profile.instrukturUid) return;
  const p = (await users.doc(profile.instrukturUid).get()).data();
  if (p?.role !== 'instruktur' || !p.aktif || p.dihapus) fail('failed-precondition', 'Pilih instruktur aktif.');
}

// Serialize mutations to one existing account. The lease exceeds the function timeout.
async function withAccountLock(uid, operation) {
  const ref = db.collection('_accountLocks').doc(uid);
  const token = randomUUID();
  await db.runTransaction(async tx => {
    const current = (await tx.get(ref)).data();
    if (current?.expiresAt?.toMillis() > Date.now()) fail('aborted', 'Akun sedang diproses. Coba lagi.');
    tx.set(ref, { token, expiresAt: Timestamp.fromMillis(Date.now() + 120000) });
  });
  try { return await operation(); }
  finally {
    await db.runTransaction(async tx => {
      if ((await tx.get(ref)).data()?.token === token) tx.delete(ref);
    }).catch(() => {});
  }
}

async function recordAudit(actor, action, uid) {
  await db.collection('accountAudit').add({ actor, action, uid, at: stamp() }).catch(() => {});
}

function authFailure(error) {
  if (error instanceof HttpsError) throw error;
  if (error.code === 'auth/email-already-exists') fail('already-exists', 'Email sudah terdaftar.');
  if (error.code === 'auth/invalid-password') fail('invalid-argument', 'Kata sandi ditolak oleh Authentication.');
  if (error.code === 'auth/user-not-found') fail('failed-precondition', 'Akun Auth tidak ditemukan. Hapus profil lama lalu buat akun baru.');
  fail('internal', 'Operasi gagal. Periksa log Cloud Functions; jangan mengulang tanpa memeriksa status akun.');
}

export const manageAccount = onCall(options, async request => {
  const actor = await requireRole(request, 'admin');
  const { action, uid, account } = request.data || {};
  if (action === 'create') {
    const { profile, password } = checked(() => validateAccount(account, true));
    await checkAssignment(profile);
    let created;
    try {
      created = await auth.createUser({ email: profile.email, password, displayName: profile.nama, disabled: true });
      await users.doc(created.uid).create({ ...profile, aktif: false });
      if (profile.aktif) await auth.updateUser(created.uid, { disabled: false });
      await users.doc(created.uid).update({ aktif: profile.aktif });
      await recordAudit(actor, action, created.uid);
      return { uid: created.uid };
    } catch (error) {
      if (created) {
        await users.doc(created.uid).set({ ...profile, aktif: false, dihapus: true, email: '', instrukturUid: '', authDeleted: false }, { merge: true }).catch(() => {});
        await auth.deleteUser(created.uid).then(() => users.doc(created.uid).update({ authDeleted: true })).catch(() => {});
      }
      authFailure(error);
    }
  }
  if (!['update', 'delete'].includes(action) || !validUid(uid) || uid === actor) fail('invalid-argument', 'Operasi akun tidak valid.');
  return withAccountLock(uid, async () => {
    // Never change or remove an administrator via this endpoint.
    const ref = users.doc(uid);
    const current = (await ref.get()).data();
    if (!current || current.role === 'admin') fail('permission-denied', 'Akun administrator dilindungi.');
    if (action === 'delete') {
      // Close Firestore access immediately; retain only attribution for historical reports.
      await ref.update({ aktif: false, dihapus: true, email: '', instrukturUid: '', authDeleted: false, deletedAt: stamp() });
      try { await auth.deleteUser(uid); }
      catch (error) { if (error.code !== 'auth/user-not-found') authFailure(error); }
      await ref.update({ authDeleted: true });
      await recordAudit(actor, action, uid);
      return { uid };
    }
    if (current.dihapus) fail('failed-precondition', 'Akun sudah dihapus.');
    const { profile, password } = checked(() => validateAccount(account));
    await checkAssignment(profile);
    // Validate duplicate email before closing the existing profile.
    const duplicate = await auth.getUserByEmail(profile.email).catch(error => {
      if (error.code === 'auth/user-not-found') return null;
      throw error;
    });
    if (duplicate && duplicate.uid !== uid) fail('already-exists', 'Email sudah dipakai akun lain.');
    // Firestore + Auth are not one atomic transaction. Fail closed on a partial error.
    await ref.update({ aktif: false });
    try {
      const changes = { email: profile.email, displayName: profile.nama, disabled: !profile.aktif };
      if (profile.email !== current.email) changes.emailVerified = false;
      if (password) changes.password = password;
      await auth.updateUser(uid, changes);
      if (password || !profile.aktif || current.role !== profile.role || profile.email !== current.email) {
        await auth.revokeRefreshTokens(uid);
        const refreshed = await auth.getUser(uid);
        profile.sessionAfter = Math.floor(Date.parse(refreshed.tokensValidAfterTime) / 1000);
      }
      await ref.set(profile, { merge: true });
      await recordAudit(actor, action, uid);
      return { uid };
    } catch (error) {
      // Leave profile inactive until an administrator retries a valid edit.
      authFailure(error);
    }
  });
});

function serial(value) {
  if (value && typeof value.toDate === 'function') return value.toDate().toISOString();
  return value ?? null;
}

export const instructorWorkspace = onCall(options, async request => {
  const uid = await requireRole(request, 'instruktur');
  const month = request.data?.month;
  if (!validMonth(month)) fail('invalid-argument', 'Bulan tidak valid.');
  const assigned = await users.where('instrukturUid', '==', uid).limit(31).get();
  if (assigned.size > 30) fail('resource-exhausted', 'Maksimum 30 penempatan per instruktur pada versi ini.');
  const pupils = assigned.docs.filter(d => assignedTo(d.data(), uid));
  const result = { users: [], attendance: [], journals: [], mentoring: [], settings: null };
  // Read only the selected period and explicitly assigned students.
  const settings = await db.doc('settings/config').get();
  result.settings = settings.data() ?? null;
  for (const pupil of pupils) {
    const p = pupil.data();
    const q = collection => db.collection(collection).where('uid', '==', pupil.id)
      .where('tanggal', '>=', month + '-01').where('tanggal', '<=', month + '-31').limit(32).get();
    const [att, journals, note] = await Promise.all([q('attendance'), q('journals'), notes.doc(pupil.id + '_' + month).get()]);
    // Re-check assignment after the reads to avoid returning data after reassignment.
    if (!assignedTo((await users.doc(pupil.id).get()).data(), uid)) continue;
    result.users.push({ id: pupil.id, nama: p.nama, role: 'siswa', kelas: p.kelas, tempatPKL: p.tempatPKL, angkatan: p.angkatan, aktif: true });
    for (const d of att.docs) {
      const a = d.data();
      result.attendance.push({ id: d.id, uid: pupil.id, tanggal: a.tanggal, angkatan: a.angkatan, status: a.status, checkIn: serial(a.checkIn), checkOut: serial(a.checkOut), keterangan: '' });
    }
    for (const d of journals.docs) {
      const j = d.data();
      result.journals.push({ id: d.id, uid: pupil.id, tanggal: j.tanggal, angkatan: j.angkatan, judul: j.judul, uraian: j.uraian, statusPersetujuan: j.statusPersetujuan, fotoBukti: '', catatanPembimbing: '' });
    }
    if (note.exists) result.mentoring.push({ id: note.id, ...note.data(), updatedAt: serial(note.data().updatedAt) });
  }
  await requireRole(request, 'instruktur');
  return result;
});

export const saveEvaluation = onCall(options, async request => {
  const instructor = await requireRole(request, 'instruktur');
  const evaluation = checked(() => validateEvaluation(request.data));
  const ref = notes.doc(evaluation.uid + '_' + evaluation.month);
  await db.runTransaction(async tx => {
    const [pupil, author] = await Promise.all([tx.get(users.doc(evaluation.uid)), tx.get(users.doc(instructor))]);
    if (!assignedTo(pupil.data(), instructor) || author.data()?.role !== 'instruktur' || author.data()?.aktif !== true || author.data()?.dihapus) {
      fail('permission-denied', 'Siswa bukan binaanmu atau akun tidak aktif.');
    }
    tx.set(ref, { ...evaluation, instructor, instructorName: author.data().nama, updatedAt: stamp() });
  });
  return { ok: true };
});
