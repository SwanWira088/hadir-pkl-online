import { ApiError, accessToken, verifyToken, google, filter } from './google.js';
import { validateAccount, validateEvaluation, validUid, validMonth, assignedTo } from './validation.js';
const fail = (status, message) => { throw new ApiError(status, message); };
const checked = fn => { try { return fn(); } catch(e) { fail(400,e.message); } };
const seconds = () => Math.floor(Date.now()/1000);
const active = (p,role,claims) => p?.aktif === true && !p.dihapus && p.role === role && claims.auth_time >= (p.sessionAfter || 0);
async function authorize(g, claims, role) {
  const [p,a] = await Promise.all([g.get('users',claims.sub),g.lookup(claims.sub)]);
  if (!active(p?.data,role,claims) || !a || a.disabled || a.localId !== claims.sub || claims.auth_time < Number(a.validSince || 0)) fail(403,'Hak akses tidak tersedia. Masuk ulang.');
  return p.data;
}
async function checkAssignment(g,p,uid = null) {
  if (!p.instrukturUid) return;
  const i = (await g.get('users',p.instrukturUid))?.data;
  if (i?.role !== 'instruktur' || i.aktif !== true || i.dihapus) fail(409,'Pilih instruktur aktif.');
  const placements = await g.query('users', [filter('instrukturUid','EQUAL',p.instrukturUid)], null, 31);
  if (placements.filter(row => row.id !== uid).length >= 30) fail(409,'Instruktur sudah memiliki 30 penempatan. Pindahkan penempatan lama dahulu.');
}
// One mutation per existing UID at a time, guarded by a Firestore precondition.
async function lock(g,uid,operation) {
  const old = await g.get('_accountLocks',uid);
  if (old && Date.parse(old.data.expiresAt)>Date.now()) fail(409,'Akun sedang diproses. Coba lagi.');
  const lease = await g.patch('_accountLocks',uid,{expiresAt:new Date(Date.now()+180000)},old?{updateTime:old.updateTime}:{exists:false});
  try { return await operation(); }
  finally { await g.remove('_accountLocks',uid,{updateTime:lease.updateTime}).catch(()=>{}); }
}
async function audit(g,actor,action,uid) {
  await g.patch('accountAudit',crypto.randomUUID(),{actor,action,uid,at:new Date()},{exists:false}).catch(()=>{});
}
export async function manageAccount(g,claims,input) {
  const actor = claims.sub;
  await authorize(g,claims,'admin');
  const {action,uid,account} = input || {};
  if (action === 'create') {
    const {profile,password} = checked(()=>validateAccount(account,true));
    await checkAssignment(g,profile);
    const id = crypto.randomUUID();
    // Explicit unique UID: uncertain network failures never accidentally delete an existing account.
    let created = false;
    try {
      const result = await g.createAuth({localId:id,email:profile.email,password,displayName:profile.nama,disabled:true});
      if (result.localId !== id) fail(502,'UID hasil pembuatan tidak cocok. Periksa Authentication.');
      created = true;
      await g.patch('users',id,{...profile,aktif:false},{exists:false});
      if (profile.aktif) await g.auth('update',{localId:id,disableUser:false});
      await g.patch('users',id,{aktif:profile.aktif});
      await audit(g,actor,action,id);
      return {uid:id};
    } catch(e) {
      // A timed-out creation can still have succeeded upstream. The UID was randomly chosen for this request.
      if (!created) {
        const existing = await g.lookup(id).catch(() => null);
        created = existing?.localId === id && existing?.email === profile.email && existing.disabled === true;
      }
      if (created) {
        await g.patch('users',id,{...profile,aktif:false,dihapus:true,email:'',instrukturUid:'',authDeleted:false},{ }).catch(()=>{});
        await g.auth('delete',{localId:id}).then(()=>g.patch('users',id,{authDeleted:true})).catch(()=>{});
      }
      throw e;
    }
  }
  if (!['update','delete'].includes(action) || !validUid(uid) || uid===actor) fail(400,'Operasi akun tidak valid.');
  return lock(g,uid,async()=>{
    const current = (await g.get('users',uid))?.data;
    if (!current || current.role==='admin') fail(403,'Akun administrator dilindungi.');
    if (action==='delete') {
      await g.patch('users',uid,{aktif:false,dihapus:true,email:'',instrukturUid:'',authDeleted:false,deletedAt:new Date()});
      const existing = await g.lookup(uid);
      if (existing) await g.auth('delete',{localId:uid}).catch(e=>{if(e.code!=='USER_NOT_FOUND') throw e;});
      await g.patch('users',uid,{authDeleted:true});
      await audit(g,actor,action,uid);
      return {uid};
    }
    if (current.dihapus) fail(409,'Akun sudah dihapus.');
    const {profile,password} = checked(()=>validateAccount(account));
    await checkAssignment(g,profile,uid);
    const target = await g.lookup(uid);
    if (!target) fail(409,'Akun Authentication tidak ditemukan.');
    const duplicate = await g.byEmail(profile.email);
    if (duplicate && duplicate.localId!==uid) fail(409,'Email sudah dipakai akun lain.');
    await g.patch('users',uid,{aktif:false});
    const changes = {localId:uid,displayName:profile.nama,email:profile.email,disableUser:!profile.aktif};
    if (target.email!==profile.email) changes.emailVerified=false;
    if (password) changes.password=password;
    // Revoke old sessions on security-sensitive changes; client rules check auth_time too.
    if (password || !profile.aktif || !current.aktif || current.role!==profile.role || target.email!==profile.email) {
      const cutoff=seconds(); changes.validSince=String(cutoff); profile.sessionAfter=Math.max(current.sessionAfter || 0,cutoff+1);
    }
    await g.auth('update',changes);
    if (changes.validSince) {
      const updated = await g.lookup(uid);
      if (!updated) fail(502,'Akun tidak dapat dikonfirmasi setelah edit.');
      profile.sessionAfter = Math.max(profile.sessionAfter, Number(updated.validSince || 0));
    }
    // Keep profile inactive if a previous step failed; retry the edit after checking state.
    await g.patch('users',uid,profile);
    await audit(g,actor,action,uid);
    return {uid};
  });
}
export async function instructorWorkspace(g,claims,input) {
  await authorize(g,claims,'instruktur');
  const month=input?.month;
  if(!validMonth(month)) fail(400,'Bulan tidak valid.');
  const assigned=await g.query('users',[filter('instrukturUid','EQUAL',claims.sub)],null,31);
  if(assigned.length>30) fail(409,'Maksimum 30 penempatan per instruktur.');
  const ids=assigned.filter(p=>assignedTo(p.data,claims.sub)).map(p=>p.id);
  const settings=(await g.get('settings','config'))?.data || null;
  const result={users:[],attendance:[],journals:[],mentoring:[],settings};
  if(!ids.length) return result;
  // IN queries reuse V3 indexes, projection omits pictures/private leave reasons.
  const criteria=[filter('uid','IN',ids),filter('tanggal','GREATER_THAN_OR_EQUAL',month+'-01'),filter('tanggal','LESS_THAN_OR_EQUAL',month+'-31')];
  const [att,journals,notes]=await Promise.all([
    g.query('attendance',criteria,['uid','tanggal','angkatan','status','checkIn','checkOut'],931),
    g.query('journals',criteria,['uid','tanggal','angkatan','judul','uraian','statusPersetujuan'],931),
    g.batchGet('instructorNotes',ids.map(id=>id+'_'+month))
  ]);
  if(att.length>930 || journals.length>930) fail(409,'Jumlah catatan melebihi batas workspace.');
  const current=(await g.batchGet('users',ids)).filter(p=>assignedTo(p.data,claims.sub));
  await authorize(g,claims,'instruktur');
  const allowed=new Set(current.map(p=>p.id));
  result.users=current.map(({id,data:p})=>({id,nama:p.nama,role:'siswa',kelas:p.kelas,tempatPKL:p.tempatPKL,angkatan:p.angkatan,aktif:true}));
  result.attendance=att.filter(p=>allowed.has(p.data.uid)).map(({id,data})=>({id,...data,keterangan:''}));
  result.journals=journals.filter(p=>allowed.has(p.data.uid)).map(({id,data})=>({id,...data,fotoBukti:'',catatanPembimbing:''}));
  result.mentoring=notes.filter(p=>allowed.has(p.data.uid)).map(({id,data})=>({id,...data}));
  return result;
}
export async function saveEvaluation(g,claims,input) {
  await authorize(g,claims,'instruktur');
  const evaluation=checked(()=>validateEvaluation(input));
  const tx=await g.begin();
  try {
    const [pupil,author]=await Promise.all([g.get('users',evaluation.uid,tx),g.get('users',claims.sub,tx)]);
    if(!assignedTo(pupil?.data,claims.sub)||!active(author?.data,'instruktur',claims)) fail(403,'Siswa bukan binaanmu atau akun tidak aktif.');
    await g.commit(tx,'instructorNotes',evaluation.uid+'_'+evaluation.month,{...evaluation,instructor:claims.sub,instructorName:author.data.nama,updatedAt:new Date()});
    return {ok:true};
  } catch(e){await g.rollback(tx).catch(()=>{});throw e;}
}
// Read-only authenticated integration probe. No credentials or user data returned.
export async function backendCheck(g, claims) {
  await authorize(g, claims, 'admin');
  await g.get('settings', 'config');
  return { ok: true, version: '3.2-hybrid' };
}
const routes = { manageAccount, instructorWorkspace, saveEvaluation, backendCheck };
function headers(origin) {
  return {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin',...(origin?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, GET, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Max-Age':'600'}:{})};
}
const json=(data,status,origin)=>new Response(JSON.stringify(data),{status,headers:headers(origin)});
// Dependency injection is used only by local tests; deployed Worker uses actual Google REST.
export function createHandler(deps={verifyToken,accessToken,google}) {
  return async function handle(request,env) {
    const origin=request.headers.get('Origin');
    const allowed=String(env.ALLOWED_ORIGINS||'').split(',').map(x=>x.trim());
    if(origin && !allowed.includes(origin)) return json({error:{message:'Origin ditolak.'}},403,null);
    const path=new URL(request.url).pathname;
    if(request.method==='OPTIONS') return new Response(null,{status:204,headers:headers(origin)});
    if(request.method==='GET'&&path==='/health') return json({ok:true,version:'3.2-hybrid',project:env.FIREBASE_PROJECT},200,origin);
    const route=path.slice(1);
    if(request.method!=='POST'||!Object.hasOwn(routes,route)) return json({error:{message:'Endpoint tidak ditemukan.'}},404,origin);
    try {
      const bearer=request.headers.get('Authorization')||'';
      if(!bearer.startsWith('Bearer ')) fail(401,'Masuk terlebih dahulu.');
      const claims=await deps.verifyToken(bearer.slice(7),env.FIREBASE_PROJECT);
      if(!validUid(claims.sub)) fail(401,'Sesi tidak valid.');
      if(!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) fail(415,'Gunakan JSON.');
      const len=Number(request.headers.get('Content-Length')||0);
      if(len>16384) fail(413,'Permintaan terlalu besar.');
      // Bound streamed body too, even if Content-Length is missing.
      const reader=request.body?.getReader();
      if(!reader) fail(400,'Isi permintaan diperlukan.');
      let size=0;const chunks=[];
      while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>16384){await reader.cancel();fail(413,'Permintaan terlalu besar.');}chunks.push(value);}
      let payload;
      try{const body=new Uint8Array(size);let offset=0;for(const chunk of chunks){body.set(chunk,offset);offset+=chunk.byteLength;}payload=JSON.parse(new TextDecoder().decode(body));}catch{fail(400,'JSON tidak valid.');}
      if(!payload||typeof payload!=='object'||Array.isArray(payload)) fail(400,'Data tidak valid.');
      const g=deps.google(env.FIREBASE_PROJECT,await deps.accessToken(env));
      return json({data:await routes[route](g,claims,payload)},200,origin);
    } catch(e) {
      // Do not log request bodies, ID tokens, passwords or upstream responses.
      if(!(e instanceof ApiError)) return json({error:{message:'Operasi gagal. Periksa status akun sebelum mengulang.'}},500,origin);
      return json({error:{message:e.message}},e.status,origin);
    }
  };
}
export default {fetch:createHandler()};
