import { taskInput, leaveInput, companyInput, taskNext, safeUid, cleanText, millis, templateInput, structuredTask, resultInput, taskIsCurrent } from './expansion-core.js?v=5.3.0';
import { day, idFor, scheduleFor, autoAlfaRow } from './core.js?v=5.3.0';
export const expansionCollections=['tasks','leaveRequests','companies','placements','activityLog','taskTemplates'];
const blank=()=>Object.fromEntries(expansionCollections.map(c=>[c,[]]));
const staff=u=>['admin','pembimbing'].includes(u.role);
const pupil=(u,i)=>u?.role==='siswa'&&u.aktif===true&&!u.dihapus&&u.instrukturUid===i;
const activeStudent=u=>u?.role==='siswa'&&u.aktif===true&&!u.dihapus;
const uid=()=>crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
const MAX=100;
// All new operations are atomic, and each carries an immutable audit event.
export function firebaseExpansion(f,db,getUser){
  let stops=[],childStops=[],generation=0;
  const ref=(c,id)=>f.doc(db,c,id), stamp=()=>f.serverTimestamp();
  function stop(){generation++;stops.forEach(s=>s());childStops.forEach(s=>s());stops=[];childStops=[];}
  function watch(change,error){
    stop();const version=generation,u=getUser();if(!u)return stop;
    let values=blank(), slots=new Map(), templateRows=[], templateReady=false, expected=u.role==='admin'?5:u.role==='pembimbing'?4:u.role==='siswa'?3:Infinity;
    const notify=()=>{if(version===generation)change(values,slots.size===expected&&templateReady);};
    const attach=(c,owner,bag,key=c)=>{
      const base=f.collection(db,c), filters=owner?[f.where('uid','==',owner)]:[];
      const q=f.query(base,...filters,f.orderBy('updatedAt','desc'),f.limit(MAX));
      bag.push(f.onSnapshot(q,{includeMetadataChanges:true},s=>{
        if(version!==generation||s.metadata.fromCache||s.metadata.hasPendingWrites)return;
        slots.set(key,{c,rows:s.docs.map(d=>({id:d.id,...d.data()}))});
        values[c]=[...slots.values()].filter(x=>x.c===c).flatMap(x=>x.rows).sort((a,b)=>millis(b.updatedAt)-millis(a.updatedAt));notify();
      },e=>{if(version!==generation)return;slots.delete(key);values[c]=[...slots.values()].filter(x=>x.c===c).flatMap(x=>x.rows);notify();error(e);}));
    };
    // Template metadata is scoped by exact company name, task creation also checks stable placement ID.
    if(u.role==='admin'||u.role==='instruktur'&&u.tempatPKL){
      const q=f.query(f.collection(db,'taskTemplates'),...(u.role==='admin'?[]:[f.where('companyName','==',u.tempatPKL)]));
      stops.push(f.onSnapshot(q,{includeMetadataChanges:true},snap=>{
        if(version!==generation||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
        templateRows=snap.docs.map(d=>({id:d.id,...d.data()}));values.taskTemplates=templateRows;templateReady=true;notify();
      },e=>{if(version!==generation)return;templateRows=[];values.taskTemplates=[];templateReady=false;notify();error(e);}));
    }else templateReady=true;
    if(staff(u)){
      for(const c of ['tasks','leaveRequests','placements','companies'])attach(c,null,stops);
      if(u.role==='admin')attach('activityLog',null,stops);
    }else if(u.role==='siswa'){
      for(const c of ['tasks','leaveRequests','placements'])attach(c,u.id,stops);
    }else if(u.role==='instruktur'){
      const q=f.query(f.collection(db,'users'),f.where('role','==','siswa'),f.where('aktif','==',true),f.where('instrukturUid','==',u.id));
      let assignmentVersion=0, previous=null;
      stops.push(f.onSnapshot(q,{includeMetadataChanges:true},s=>{
        if(version!==generation||s.metadata.fromCache||s.metadata.hasPendingWrites)return;
        const ids=s.docs.filter(d=>pupil(d.data(),u.id)).map(d=>d.id).sort();
        if(ids.join('|')===previous)return;previous=ids.join('|');assignmentVersion++;expected=ids.length*2;
        childStops.forEach(fn=>fn());childStops=[];slots.clear();values=blank();values.taskTemplates=templateRows;notify();
        for(const id of ids){
          // Listen to placement first; old-company tasks never enter a new instructor's query.
          const av=assignmentVersion;let stopTasks=()=>{},taskVersion=0;
          const valid=()=>version===generation&&av===assignmentVersion;
          const update=(c,rows)=>{slots.set(c+':'+id,{c,rows});values[c]=[...slots.values()].filter(x=>x.c===c).flatMap(x=>x.rows).sort((a,b)=>millis(b.updatedAt)-millis(a.updatedAt));notify();};
          childStops.push(()=>{taskVersion++;stopTasks();});
          const pq=f.query(f.collection(db,'placements'),f.where('uid','==',id),f.orderBy('updatedAt','desc'),f.limit(MAX));
          childStops.push(f.onSnapshot(pq,{includeMetadataChanges:true},snap=>{
            if(!valid()||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
            const placements=snap.docs.map(d=>({id:d.id,...d.data()})),p=placements.find(x=>x.id===id);
            taskVersion++;stopTasks();update('tasks',[]);update('placements',placements);
            if(!p||p.companyName!==u.tempatPKL||p.instructorUid!==u.id)return;
            const tv=taskVersion,filters=[f.where('uid','==',id),f.where('companyId','==',p.companyId)];if(p.division)filters.push(f.where('division','==',p.division));
            slots.delete('tasks:'+id);notify();
            const tq=f.query(f.collection(db,'tasks'),...filters,f.orderBy('updatedAt','desc'),f.limit(MAX));
            stopTasks=f.onSnapshot(tq,{includeMetadataChanges:true},snap=>{if(valid()&&tv===taskVersion&&!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites)update('tasks',snap.docs.map(d=>({id:d.id,...d.data()})));},e=>{if(valid()&&tv===taskVersion){update('tasks',[]);error(e);}});
          },e=>{if(valid()){taskVersion++;stopTasks();update('tasks',[]);update('placements',[]);error(e);}}));
        }
      },e=>{if(version===generation){assignmentVersion++;expected=Infinity;childStops.forEach(fn=>fn());childStops=[];slots.clear();values=blank();values.taskTemplates=templateRows;notify();error(e);}}));
    }
    notify();return stop;
  }
  const online=()=>{const u=getUser();if(!u||!navigator.onLine)throw Error('Masuk kembali dan sambungkan internet.');return u;};
  function write(tx,c,id,row,u){
    const eventId=uid(), time=stamp();
    tx.set(ref(c,id),{...row,actor:u.id,eventId,updatedAt:time});
    tx.set(ref('activityLog',eventId),{collection:c,target:id,state:row.state,actor:u.id,updatedAt:time});
  }
  return {watch,stop,
    async saveTemplate(input,id=''){const u=online();if(u.role!=='admin')throw Error('Khusus admin.');const v=templateInput(input),key=id?safeUid(id):uid();await f.runTransaction(db,async tx=>{const c=await tx.get(ref('companies',v.companyId)),old=id?await tx.get(ref('taskTemplates',key)):null;if(!c.exists()||c.data().state!=='active'||id&&(!old.exists()||old.data().companyId!==v.companyId))throw Error('Perusahaan tidak aktif atau template tidak sesuai.');write(tx,'taskTemplates',key,{...v,companyName:c.data().name},u);});},
    async archiveTemplate(id){const u=online();if(u.role!=='admin')throw Error('Khusus admin.');await f.runTransaction(db,async tx=>{const t=await tx.get(ref('taskTemplates',safeUid(id)));if(!t.exists())throw Error('Template tidak ditemukan.');write(tx,'taskTemplates',id,{...t.data(),state:'inactive'},u);});},
    async createTask(input){const u=online(),v=taskInput(input),id=uid();await f.runTransaction(db,async tx=>{const s=await tx.get(ref('users',v.uid));if(!activeStudent(s.data())||!(u.role==='admin'||u.role==='instruktur'&&pupil(s.data(),u.id)))throw Error('Siswa bukan binaan aktif.');let fields={};if(input.templateId){const t=await tx.get(ref('taskTemplates',safeUid(input.templateId))),p=await tx.get(ref('placements',v.uid));if(!t.exists()||!p.exists())throw Error('Template atau penempatan belum tersedia.');const c=await tx.get(ref('companies',t.data().companyId));fields=structuredTask({id:t.id,...t.data()},s.data(),p.data(),c.data(),u,input.brief);}else if(u.role!=='admin')throw Error('Pilih template yang dibuat admin.');write(tx,'tasks',id,{...v,...fields,state:'todo',creator:u.id,feedback:''},u);});},
    async submitTaskResult(id,answers,draft=false){const u=online();if(u.role!=='siswa')throw Error('Khusus siswa.');await f.runTransaction(db,async tx=>{const t=await tx.get(ref('tasks',safeUid(id))),r=t.data(),p=await tx.get(ref('placements',u.id));if(!r||r.uid!==u.id||r.state!=='doing'||!r.templateId||!taskIsCurrent(r,p.data(),u))throw Error('Tugas tidak dapat dikirim.');write(tx,'tasks',id,{...r,answers:resultInput(r.columns,answers,!draft),state:draft?'doing':'review'},u);});},
    async editTask(id,input){const u=online();if(!['admin','instruktur'].includes(u.role))throw Error('Tidak diizinkan');await f.runTransaction(db,async tx=>{const snap=await tx.get(ref('tasks',id));if(!snap.exists())throw Error('Tugas tidak ditemukan');const r=snap.data(),v=taskInput({...input,uid:r.uid});write(tx,'tasks',id,{...r,...v},u);});},
    async deleteTask(id){const u=online();if(!['admin','instruktur'].includes(u.role))throw Error('Tidak diizinkan');await f.deleteDoc(ref('tasks',id));},
    async moveTask(id,state,feedback=''){const u=online();await f.runTransaction(db,async tx=>{const s=await tx.get(ref('tasks',id));if(!s.exists()||!taskNext(s.data().state,u.role).includes(state))throw Error('Status tugas sudah berubah atau tidak diizinkan.');const r=s.data();if(u.role==='siswa'&&r.templateId&&state==='review')throw Error('Isi hasil tugas terlebih dahulu.');if(u.role==='siswa'&&r.templateId){const p=await tx.get(ref('placements',u.id));if(!taskIsCurrent(r,p.data(),u))throw Error('Tugas penempatan sebelumnya.');}if(u.role==='siswa'&&r.uid!==u.id)throw Error('Bukan tugasmu.');write(tx,'tasks',id,{...r,state,feedback:u.role==='siswa'?r.feedback:cleanText(feedback,500,state==='doing')},u);});},
    async requestLeave(input){const u=online();if(u.role!=='siswa')throw Error('Khusus siswa.');await f.runTransaction(db,async tx=>{const cfg=await tx.get(ref('settings','config')),v=leaveInput(input,scheduleFor(cfg.data(),u)),id=idFor(u.id,v.date);const [old,att]=await Promise.all([tx.get(ref('leaveRequests',id)),tx.get(ref('attendance',id))]);if(old.exists()||(att.exists()&&!autoAlfaRow(att.data())))throw Error('Pengajuan atau presensi tanggal ini sudah ada.');write(tx,'leaveRequests',id,{...v,uid:u.id,state:'pending',reviewNote:''},u);});},
    async reviewLeave(id,state,note){const u=online();if(!staff(u)||!['approved','rejected'].includes(state))throw Error('Tidak diizinkan.');await f.runTransaction(db,async tx=>{const r=await tx.get(ref('leaveRequests',id));if(!r.exists()||r.data().state!=='pending')throw Error('Pengajuan sudah ditinjau.');const v=r.data();if(state==='approved'){const [s,a,cfg]=await Promise.all([tx.get(ref('users',v.uid)),tx.get(ref('attendance',id)),tx.get(ref('settings','config'))]);if(!activeStudent(s.data())||(a.exists()&&!autoAlfaRow(a.data())))throw Error('Siswa tidak aktif atau presensi sudah ada. Tolak pengajuan jika perlu.');leaveInput(v,scheduleFor(cfg.data(),s.data()));tx.set(ref('attendance',id),{uid:v.uid,tanggal:v.date,angkatan:s.data().angkatan,status:v.kind,checkIn:null,checkOut:null,keterangan:v.kind==='izin'?'Izin disetujui':'Sakit disetujui',createdAt:stamp()});}write(tx,'leaveRequests',id,{...v,state,reviewNote:cleanText(note,500,state==='rejected')},u);});},
    async saveCompany(input,id=''){const u=online();if(u.role!=='admin')throw Error('Khusus admin.');const v=companyInput(input);const key=id||uid();await f.runTransaction(db,async tx=>{if(id&&!(await tx.get(ref('companies',id))).exists())throw Error('Perusahaan tidak ditemukan.');write(tx,'companies',key,v,u);});},
    async place(input){const u=online();if(u.role!=='admin')throw Error('Khusus admin.');const student=safeUid(input.uid),instructor=safeUid(input.instructorUid),company=safeUid(input.companyId);await f.runTransaction(db,async tx=>{const [s,i,c]=await Promise.all([tx.get(ref('users',student)),tx.get(ref('users',instructor)),tx.get(ref('companies',company))]);if(!activeStudent(s.data())||i.data()?.role!=='instruktur'||!i.data()?.aktif||i.data()?.dihapus||c.data()?.state!=='active')throw Error('Pilih siswa, instruktur dan perusahaan aktif.');if(i.data().tempatPKL!==c.data().name)throw Error('Nama perusahaan instruktur harus sama dengan perusahaan terpilih. Edit profil instruktur dahulu.');tx.update(ref('users',student),{tempatPKL:c.data().name,instrukturUid:instructor});write(tx,'placements',student,{uid:student,companyId:company,companyName:c.data().name,instructorUid:instructor,division:cleanText(input.division,100,false),state:'placed'},u);});}
  };
}
// Demo only. No connection to production or persistent storage of personal data.
export function demoExpansion(getUser,readData){
  const rows=blank();let cb=()=>{};
  const write=(c,id,row)=>{const actor=getUser().id,updatedAt=new Date().toISOString(),eventId=uid();rows[c]=rows[c].filter(r=>r.id!==id).concat({...row,id,actor,updatedAt,eventId});rows.activityLog.unshift({id:eventId,collection:c,target:id,state:row.state,actor,updatedAt});cb();};
  const raw=()=>readData();
  return {auditProfile(id,state){rows.activityLog.unshift({id:uid(),collection:'users',target:id,state,actor:getUser().id,updatedAt:new Date().toISOString()});cb();},watch(fn){cb=()=>{const u=getUser();if(!u)return;const ids=new Set(raw().users.filter(s=>pupil(s,u.id)).map(s=>s.id));fn(Object.fromEntries(expansionCollections.map(c=>[c,rows[c].filter(r=>u.role==='admin'||u.role==='pembimbing'&&!['activityLog','taskTemplates'].includes(c)||u.role==='instruktur'&&c==='taskTemplates'&&r.companyName===u.tempatPKL||u.role==='siswa'&&r.uid===u.id||u.role==='instruktur'&&ids.has(r.uid)&&(c==='placements'||c==='tasks'&&r.templateId&&taskIsCurrent(r,rows.placements.find(p=>p.uid===r.uid),raw().users.find(s=>s.id===r.uid))))])));};cb();return ()=>{cb=()=>{};};},stop(){cb=()=>{};},
    async saveTemplate(input,id=''){const u=getUser();if(u.role!=='admin')throw Error('Khusus admin.');const v=templateInput(input),c=rows.companies.find(x=>x.id===v.companyId),old=rows.taskTemplates.find(x=>x.id===id);if(c?.state!=='active'||id&&old?.companyId!==v.companyId)throw Error('Perusahaan tidak aktif atau template tidak sesuai.');write('taskTemplates',id||uid(),{...v,companyName:c.name});},
    async archiveTemplate(id){if(getUser().role!=='admin')throw Error('Khusus admin.');const t=rows.taskTemplates.find(x=>x.id===id);if(!t)throw Error('Template tidak ditemukan.');write('taskTemplates',id,{...t,state:'inactive'});},
    async createTask(input){const u=getUser(),v=taskInput(input),s=raw().users.find(x=>x.id===v.uid);if(!activeStudent(s)||!(u.role==='admin'||u.role==='instruktur'&&pupil(s,u.id)))throw Error('Bukan siswa binaan aktif.');let fields={};if(input.templateId){const t=rows.taskTemplates.find(x=>x.id===input.templateId),p=rows.placements.find(x=>x.uid===v.uid),c=rows.companies.find(x=>x.id===t?.companyId);fields=structuredTask(t,s,p,c,u,input.brief);}else if(u.role!=='admin')throw Error('Pilih template yang dibuat admin.');write('tasks',uid(),{...v,...fields,state:'todo',creator:u.id,feedback:''});},
    async submitTaskResult(id,answers,draft=false){const u=getUser(),r=rows.tasks.find(x=>x.id===id),p=rows.placements.find(x=>x.uid===u.id);if(u.role!=='siswa'||!r||r.uid!==u.id||r.state!=='doing'||!r.templateId||!taskIsCurrent(r,p,u))throw Error('Tugas tidak dapat dikirim.');write('tasks',id,{...r,answers:resultInput(r.columns,answers,!draft),state:draft?'doing':'review'});},
    async editTask(id,input){const u=getUser(),r=rows.tasks.find(x=>x.id===id);if(!r||!(u.role==='admin'||u.role==='instruktur'&&pupil(raw().users.find(s=>s.id===r.uid),u.id)&&r.templateId&&taskIsCurrent(r,rows.placements.find(p=>p.uid===r.uid),raw().users.find(s=>s.id===r.uid))))throw Error('Tidak diizinkan');write('tasks',id,{...r,...taskInput({...input,uid:r.uid})});},
    async deleteTask(id){const u=getUser(),t=rows.tasks.find(x=>x.id===id);if(!t||!(u.role==='admin'||u.role==='instruktur'&&pupil(raw().users.find(s=>s.id===t.uid),u.id)&&t.templateId&&taskIsCurrent(t,rows.placements.find(p=>p.uid===t.uid),raw().users.find(s=>s.id===t.uid))))throw Error('Tidak diizinkan');rows.tasks=rows.tasks.filter(x=>x.id!==id);cb();},
    async moveTask(id,state,feedback=''){const u=getUser(),r=rows.tasks.find(x=>x.id===id);if(!r||!taskNext(r.state,u.role).includes(state)||u.role==='siswa'&&r.uid!==u.id||u.role==='instruktur'&&(!pupil(raw().users.find(s=>s.id===r.uid),u.id)||!r.templateId||!taskIsCurrent(r,rows.placements.find(p=>p.uid===r.uid),raw().users.find(s=>s.id===r.uid))))throw Error('Tidak diizinkan.');if(u.role==='siswa'&&r.templateId&&(state==='review'||!taskIsCurrent(r,rows.placements.find(p=>p.uid===r.uid),u)))throw Error('Isi hasil atau periksa perusahaan.');write('tasks',id,{...r,state,feedback:u.role==='siswa'?r.feedback:cleanText(feedback,500,state==='doing')});},
    hasPendingLeave(id){return rows.leaveRequests.some(r=>r.id===id&&r.state!=='rejected');},
    async requestLeave(input){const u=getUser();if(u.role!=='siswa')throw Error('Khusus siswa.');const v=leaveInput(input,scheduleFor(raw().settings,u)),id=idFor(u.id,v.date);if(rows.leaveRequests.some(x=>x.id===id)||raw().attendance.some(x=>x.id===id&&!autoAlfaRow(x)))throw Error('Data sudah ada.');write('leaveRequests',id,{...v,uid:u.id,state:'pending',reviewNote:''});},
    async reviewLeave(id,state,note){const u=getUser(),r=rows.leaveRequests.find(x=>x.id===id);if(!staff(u)||r?.state!=='pending'||!['approved','rejected'].includes(state))throw Error('Tidak diizinkan.');const reviewNote=cleanText(note,500,state==='rejected');if(state==='approved'){const s=raw().users.find(s=>s.id===r.uid);if(!activeStudent(s)||raw().attendance.some(a=>a.id===id&&!autoAlfaRow(a)))throw Error('Presensi sudah ada atau siswa tidak aktif.');leaveInput(r,scheduleFor(raw().settings,s));raw().attendance=raw().attendance.filter(a=>a.id!==id);raw().attendance.push({id,uid:r.uid,tanggal:r.date,angkatan:s.angkatan,status:r.kind,checkIn:null,checkOut:null,keterangan:r.kind==='izin'?'Izin disetujui':'Sakit disetujui'});}write('leaveRequests',id,{...r,state,reviewNote});},
    async saveCompany(v,id=''){if(getUser().role!=='admin')throw Error('Khusus admin.');write('companies',id||uid(),companyInput(v));},
    async place(v){if(getUser().role!=='admin')throw Error('Khusus admin.');const s=raw().users.find(x=>x.id===v.uid),i=raw().users.find(x=>x.id===v.instructorUid),c=rows.companies.find(x=>x.id===v.companyId);if(!activeStudent(s)||i?.role!=='instruktur'||!i.aktif||i.dihapus||c?.state!=='active'||i.tempatPKL!==c.name)throw Error('Periksa penempatan dan nama perusahaan instruktur.');s.tempatPKL=c.name;s.instrukturUid=i.id;write('placements',s.id,{uid:s.id,companyId:c.id,companyName:c.name,instructorUid:i.id,division:cleanText(v.division,100,false),state:'placed'});}
  };
}
