// Google REST transport. No Node-specific SDK or public admin credentials.
import { validUid } from './validation.js';
export class ApiError extends Error {
  constructor(status, message, code = '') { super(message); this.status = status; this.code = code; }
}
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const b64url = value => btoa(String.fromCharCode(...value)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
const bytes = value => Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const json64 = value => b64url(encoder.encode(JSON.stringify(value)));
const decode = value => JSON.parse(decoder.decode(bytes(value)));
const now = () => Math.floor(Date.now() / 1000);
let tokenCache, keyCache, jwksCache;
const alg = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
const denied = () => new ApiError(401, 'Sesi tidak valid. Masuk ulang.');

export async function verifyToken(token, project, fetcher = fetch) {
  let parts, header, claims;
  try {
    if (typeof token !== 'string' || token.length > 12000) throw Error();
    parts = token.split('.');
    if (parts.length !== 3 || !parts.every(p => /^[A-Za-z0-9_-]+$/.test(p))) throw Error();
    header = decode(parts[0]); claims = decode(parts[1]);
    if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !validUid(claims.sub) ||
        claims.aud !== project || claims.iss !== `https://securetoken.google.com/${project}` ||
        ![claims.exp, claims.iat, claims.auth_time].every(Number.isInteger) ||
        claims.exp <= now() || claims.iat > now()+30 || claims.auth_time > now()+30 ||
        claims.auth_time > claims.iat + 30 || claims.firebase?.tenant) throw Error();
  } catch { throw denied(); }
  if (!jwksCache || jwksCache.expires <= now()) {
    const res = await fetcher('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com', {redirect:'error',signal:AbortSignal.timeout(10000)});
    if (!res.ok) throw new ApiError(503, 'Verifikasi Google sementara tidak tersedia.');
    const payload = await res.json();
    const maxAge = Number(res.headers.get('cache-control')?.match(/max-age=(\d+)/)?.[1] || 300);
    jwksCache = { keys: payload.keys || [], expires: now() + Math.min(maxAge, 3600), imported: new Map() };
  }
  const jwk = jwksCache.keys.find(k => k.kid === header.kid && k.kty === 'RSA');
  if (!jwk) throw denied();
  let key = jwksCache.imported.get(header.kid);
  if (!key) { key = await crypto.subtle.importKey('jwk', jwk, alg, false, ['verify']); jwksCache.imported.set(header.kid, key); }
  if (!await crypto.subtle.verify(alg, key, bytes(parts[2]), encoder.encode(parts[0]+'.'+parts[1]))) throw denied();
  return claims;
}

export async function accessToken(env, fetcher = fetch) {
  let sa;
  try { sa = JSON.parse(env.GOOGLE_SERVICE_ACCOUNT); } catch { throw new ApiError(503, 'Secret Worker belum dikonfigurasi.'); }
  if (sa.project_id !== env.FIREBASE_PROJECT || sa.type !== 'service_account' || !sa.client_email || !sa.private_key) throw new ApiError(503, 'Service account tidak sesuai project.');
  const identity = sa.client_email + ':' + sa.private_key_id;
  if (tokenCache?.identity === identity && tokenCache.expires > now()+60) return tokenCache.token;
  if (keyCache?.identity !== identity) {
    const raw = sa.private_key.replace(/-----[^-]+-----|\s/g, '');
    keyCache = { identity, key: await crypto.subtle.importKey('pkcs8', bytes(raw), alg, false, ['sign']) };
  }
  const assertion = json64({ alg: 'RS256', typ: 'JWT', kid: sa.private_key_id }) + '.' + json64({
    iss: sa.client_email, scope: 'https://www.googleapis.com/auth/cloud-platform', aud: 'https://oauth2.googleapis.com/token', iat: now(), exp: now()+3600
  });
  const signature = b64url(new Uint8Array(await crypto.subtle.sign(alg, keyCache.key, encoder.encode(assertion))));
  const res = await fetcher('https://oauth2.googleapis.com/token', { method: 'POST', redirect:'error', signal:AbortSignal.timeout(10000), body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: assertion+'.'+signature }) });
  if (!res.ok) throw new ApiError(503, 'OAuth Google gagal. Periksa secret dan status key.');
  const data = await res.json();
  if (!data.access_token) throw new ApiError(503, 'OAuth tidak mengembalikan token.');
  tokenCache = { identity, token: data.access_token, expires: now()+Number(data.expires_in || 3600) };
  return tokenCache.token;
}

// REST Firestore typed values. Timestamps become ISO strings in responses.
export function encodeValue(v) {
  if (v === null) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'number' && Number.isSafeInteger(v)) return { integerValue: String(v) };
  if (typeof v === 'number' && Number.isFinite(v)) return { doubleValue: v };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(encodeValue) } };
  if (v && typeof v === 'object') return { mapValue: { fields: encodeFields(v) } };
  throw Error('Unsupported Firestore value');
}
export const encodeFields = obj => Object.fromEntries(Object.entries(obj).map(([k,v]) => [k, encodeValue(v)]));
export function decodeValue(v) {
  if ('nullValue' in v) return null;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decodeValue);
  if ('mapValue' in v) return decodeFields(v.mapValue.fields || {});
  throw Error('Unsupported Firestore response');
}
const decodeFields = fields => Object.fromEntries(Object.entries(fields).map(([k,v]) => [k,decodeValue(v)]));
const doc = d => ({ id: d.name.split('/').at(-1), data: decodeFields(d.fields || {}), updateTime: d.updateTime });
export const filter = (fieldPath, op, value) => ({ fieldFilter: { field: { fieldPath }, op, value: encodeValue(value) } });
export const and = filters => filters.length === 1 ? filters[0] : { compositeFilter: { op: 'AND', filters } };

export function google(project, token, fetcher = fetch) {
  const authBase = 'https://identitytoolkit.googleapis.com/v1/projects/'+project;
  const root = `projects/${project}/databases/(default)/documents`;
  const base = 'https://firestore.googleapis.com/v1/'+root;
  async function request(url, method, body, missing = false) {
    const res = await fetcher(url, { method, redirect: 'error', signal: AbortSignal.timeout(10000), headers: { Authorization: 'Bearer '+token, 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    if (missing && res.status === 404) return null;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const code = String(data.error?.message || '').split(' : ')[0];
      if (code === 'EMAIL_EXISTS') throw new ApiError(409, 'Email sudah terdaftar.', code);
      if (code === 'USER_NOT_FOUND') throw new ApiError(404, 'Akun Auth tidak ditemukan.', code);
      if (code.startsWith('WEAK_PASSWORD') || code === 'INVALID_EMAIL') throw new ApiError(400, 'Email atau password ditolak Authentication.', code);
      if (res.status === 409 || res.status === 412 || data.error?.status === 'ABORTED' || data.error?.status === 'ALREADY_EXISTS' || (data.error?.status === 'FAILED_PRECONDITION' && /precondition|condition|already exists/i.test(code))) throw new ApiError(409, 'Data berubah atau operasi sedang berlangsung. Muat ulang.', 'CONFLICT');
      // Never return upstream messages, which may include private data or credentials.
      throw new ApiError(502, `Layanan Google gagal (${res.status}). Periksa IAM, API, indeks dan kuota.`, 'GOOGLE');
    }
    return data;
  }
  const path = (c,id) => `${c}/${encodeURIComponent(id)}`;
  const auth = (action, body) => request(`${authBase}/accounts:${action}`, 'POST', body);
  const api = {
    auth,
    // This is the privileged signup endpoint used by Firebase Admin SDK.
    createAuth: body => request(authBase+'/accounts', 'POST', body),
    lookup: async uid => (await auth('lookup',{localId:[uid]}).catch(e=>{if(e.code==='USER_NOT_FOUND')return {};throw e;})).users?.[0] || null,
    byEmail: async email => (await auth('lookup',{email:[email]}).catch(e=>{if(e.code==='USER_NOT_FOUND')return {};throw e;})).users?.[0] || null,
    get: async (c,id,transaction) => { const d = await request(base+'/'+path(c,id)+(transaction?'?transaction='+encodeURIComponent(transaction):''),'GET',undefined,true); return d ? doc(d):null; },
    async batchGet(c,ids) {
      if (!ids.length) return [];
      const out = await request(base+':batchGet','POST',{documents:ids.map(id=>root+'/'+path(c,id))});
      return out.filter(r=>r.found).map(r=>doc(r.found));
    },
    async query(c, filters, fields, limit) {
      const q = { from:[{collectionId:c}], ...(filters.length ? {where:and(filters)} : {}), limit };
      if (fields) q.select={fields:fields.map(fieldPath=>({fieldPath}))};
      const out = await request(base+':runQuery','POST',{structuredQuery:q});
      return out.filter(r=>r.document).map(r=>doc(r.document));
    },
    async patch(c,id,values,condition={exists:true}) {
      const q = new URLSearchParams();
      for (const k of Object.keys(values)) q.append('updateMask.fieldPaths',k);
      for (const [k,v] of Object.entries(condition)) q.set('currentDocument.'+k,String(v));
      return doc(await request(base+'/'+path(c,id)+'?'+q,'PATCH',{fields:encodeFields(values)}));
    },
    async remove(c,id,condition={}) {
      const q = new URLSearchParams(Object.entries(condition).map(([k,v])=>['currentDocument.'+k,String(v)]));
      return request(base+'/'+path(c,id)+'?'+q,'DELETE',undefined,true);
    },
    begin: async () => (await request(base+':beginTransaction','POST',{options:{readWrite:{}}})).transaction,
    rollback: transaction => request(base+':rollback','POST',{transaction}),
    commit: (transaction,c,id,values) => request(base+':commit','POST',{transaction,writes:[{update:{name:root+'/'+path(c,id),fields:encodeFields(values)}}]})
  };
  return api;
}
