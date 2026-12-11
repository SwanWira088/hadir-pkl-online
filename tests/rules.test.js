import {test,before,after} from 'node:test';import fs from 'node:fs';import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';import {doc,setDoc,getDoc,updateDoc,serverTimestamp,collection,query,where,getDocs,deleteDoc,writeBatch,orderBy,limit} from 'firebase/firestore';import {day,hm,idFor} from '../public/core.js';
let env;const today=day();const profile=(role)=>({nama:role,email:role+'@test.invalid',role,kelas:'XI RPL',tempatPKL:'Test',angkatan:'2026',aktif:true});
before(async()=>{env=await initializeTestEnvironment({projectId:'demo-hadir-pkl',firestore:{rules:fs.readFileSync('firestore.rules','utf8')}});await env.clearFirestore();await env.withSecurityRulesDisabled(async ctx=>{const db=ctx.firestore();for(let [uid,role] of [['s1','siswa'],['s2','siswa'],['p1','pembimbing'],['a1','admin']])await setDoc(doc(db,'users',uid),profile(role));await setDoc(doc(db,'settings','config'),{jamMasuk:'00:00',batasTerlambat:'23:59',jamPulang:'23:59',mulai:'2020-01-01',selesai:'2099-12-31',hariKerja:[0,1,2,3,4,5,6]})})});after(async()=>env?.cleanup());
const db=uid=>env.authenticatedContext(uid).firestore();const att=(uid)=>({uid,tanggal:today,angkatan:'2026',checkIn:serverTimestamp(),checkOut:null,status:'hadir',keterangan:'',createdAt:serverTimestamp()});
test('access restrictions and server time',async()=>{let s=db('s1');await assertFails(getDoc(doc(s,'users','s2')));await assertFails(updateDoc(doc(s,'users','s1'),{role:'admin'}));await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(),'settings','config')));let ref=doc(s,'attendance',idFor('s1',today));await assertFails(setDoc(ref,{...att('s1'),checkIn:new Date('2020-01-01')}));await assertFails(setDoc(ref,{...att('s1'),status:'terlambat'}));await assertSucceeds(setDoc(ref,att('s1')));await assertFails(setDoc(ref,att('s1')));await assertFails(getDoc(doc(db('s2'),'attendance',idFor('s1',today))));await assertSucceeds(getDoc(doc(db('p1'),'attendance',idFor('s1',today))));await assertFails(updateDoc(ref,{status:'izin'}));await assertSucceeds(updateDoc(ref,{checkOut:serverTimestamp()}));await assertFails(updateDoc(ref,{checkOut:serverTimestamp()}));});
test('journal approval only staff, approved journal locked',async()=>{let s=db('s1'),id=idFor('s1',today),j={uid:'s1',tanggal:today,angkatan:'2026',judul:'Uji',uraian:'Kegiatan',fotoBukti:'',statusPersetujuan:'menunggu',catatanPembimbing:'',updatedAt:serverTimestamp()};let ref=doc(s,'journals',id);await assertSucceeds(setDoc(ref,j));await assertFails(updateDoc(ref,{statusPersetujuan:'disetujui'}));await assertSucceeds(updateDoc(doc(db('p1'),'journals',id),{statusPersetujuan:'disetujui',catatanPembimbing:'OK',reviewedAt:serverTimestamp(),reviewedBy:'p1'}));await assertFails(setDoc(ref,j));});

test('manual UID registration, protected profiles and instructor isolation', async () => {
    const month=today.slice(0,7), a=db('a1');
    const i={...profile('instruktur'),instrukturUid:''};
    const s={...profile('siswa'),instrukturUid:'i1'};
    await assertSucceeds(setDoc(doc(a,'users','i1'),i));
    await assertSucceeds(setDoc(doc(a,'users','i2'),{...i,email:'i2@test.invalid'}));
    await assertSucceeds(setDoc(doc(a,'users','s3'),s));
    await assertFails(setDoc(doc(a,'users','bad'),{...s,password:'never'}));
    await assertFails(setDoc(doc(a,'users','bad'),{...s,role:'admin'}));
    await assertFails(updateDoc(doc(a,'users','a1'),{aktif:false}));
    await assertFails(updateDoc(doc(a,'users','s3'),{role:'instruktur'}));
    await assertFails(updateDoc(doc(db('s3'),'users','s3'),{aktif:false}));
    await assertSucceeds(updateDoc(doc(a,'users','s3'),{nama:'Siswa binaan'}));
    await assertSucceeds(setDoc(doc(db('s1'),'preferences','s1'),{mode:'dark',accent:'#6b1f2e'}));
    await assertFails(setDoc(doc(db('s1'),'preferences','s2'),{mode:'light',accent:'#171717'}));
    await assertFails(setDoc(doc(db('s1'),'preferences','s1'),{mode:'light',accent:'url(bad)'}));
    await assertFails(getDoc(doc(a,'preferences','s1')));
    const instructor=db('i1');
    await assertSucceeds(getDocs(query(collection(instructor,'users'),where('role','==','siswa'),where('aktif','==',true),where('instrukturUid','==','i1'))));
    await assertFails(getDocs(collection(instructor,'users')));
    await assertFails(getDoc(doc(instructor,'users','s1')));
    await assertSucceeds(getDoc(doc(instructor,'users','s3')));
    await assertSucceeds(setDoc(doc(db('s3'),'attendance',idFor('s3',today)),att('s3')));
    await assertSucceeds(getDocs(query(collection(instructor,'attendance'),where('uid','==','s3'),where('tanggal','>=',today),where('tanggal','<=',today))));
    await assertFails(getDocs(query(collection(instructor,'attendance'),where('uid','==','s1'))));
    await assertFails(getDocs(collection(instructor,'attendance')));
    const journal={uid:'s3',tanggal:today,angkatan:'2026',judul:'Uji',uraian:'Kegiatan',fotoBukti:'',statusPersetujuan:'menunggu',catatanPembimbing:'',updatedAt:serverTimestamp()};
    await assertSucceeds(setDoc(doc(db('s3'),'journals',idFor('s3',today)),journal));
    await assertSucceeds(getDocs(query(collection(instructor,'journals'),where('uid','==','s3'),where('tanggal','>=',today),where('tanggal','<=',today))));
    await assertFails(getDocs(query(collection(db('i2'),'journals'),where('uid','==','s3'))));
    const note={uid:'s3',month,score:90,target:'Tugas',feedback:'Baik',instructor:'i1',instructorName:'instruktur',updatedAt:serverTimestamp()};
    await assertSucceeds(setDoc(doc(instructor,'instructorNotes','s3_'+month),note));
    await assertSucceeds(getDocs(query(collection(instructor,'instructorNotes'),where('uid','==','s3'))));
    await assertSucceeds(getDoc(doc(db('s3'),'instructorNotes','s3_'+month)));
    await assertFails(getDoc(doc(db('s2'),'instructorNotes','s3_'+month)));
    await assertFails(setDoc(doc(instructor,'instructorNotes','s1_'+month),{...note,uid:'s1'}));
    await assertSucceeds(updateDoc(doc(a,'users','s3'),{instrukturUid:'i2'}));
    await assertFails(getDoc(doc(instructor,'attendance',idFor('s3',today))));
    await assertSucceeds(getDoc(doc(db('i2'),'attendance',idFor('s3',today))));
    await assertSucceeds(updateDoc(doc(a,'users','s3'),{aktif:false}));
    await assertFails(getDoc(doc(instructor,'attendance',idFor('s3',today))));
    await assertFails(setDoc(doc(instructor,'instructorNotes','s3_'+month),note));
});

test('staff profiles can omit cohort; students must have cohort', async () => {
    const a=db('a1');
    await assertSucceeds(setDoc(doc(a,'users','teacher34'),{...profile('pembimbing'),kelas:'',angkatan:'',instrukturUid:''}));
    await assertSucceeds(setDoc(doc(a,'users','instructor34'),{...profile('instruktur'),kelas:'',angkatan:'',instrukturUid:''}));
    await assertFails(setDoc(doc(a,'users','instructorBlank34'),{...profile('instruktur'),tempatPKL:'',kelas:'',angkatan:'',instrukturUid:''}));
    await assertFails(setDoc(doc(a,'users','student34'),{...profile('siswa'),angkatan:'',instrukturUid:''}));
});


test('archive and restore preserve UID/history and reject old sessions', async () => {
    const a=db('a1'), uid='archive35';
    const original={...profile('siswa'),instrukturUid:''};
    const ref=doc(a,'users',uid);
    const old=env.authenticatedContext(uid,{auth_time:1}).firestore();
    await assertSucceeds(setDoc(ref,original));
    await assertSucceeds(setDoc(doc(old,'attendance',idFor(uid,today)),att(uid)));
    await assertFails(updateDoc(doc(old,'users',uid),{aktif:false,dihapus:true,archivedAt:serverTimestamp()}));
    await assertFails(updateDoc(doc(db('p1'),'users',uid),{aktif:false,dihapus:true,archivedAt:serverTimestamp()}));
    await assertFails(updateDoc(doc(a,'users','a1'),{aktif:false,dihapus:true,archivedAt:serverTimestamp()}));
    await assertFails(deleteDoc(ref));
    await assertFails(updateDoc(ref,{aktif:true,dihapus:true,archivedAt:serverTimestamp()}));
    await assertSucceeds(updateDoc(ref,{aktif:false,dihapus:true,archivedAt:serverTimestamp()}));
    await assertFails(getDoc(doc(old,'settings','config')));
    await assertFails(updateDoc(ref,{aktif:true,dihapus:false,role:'instruktur'}));
    await assertFails(updateDoc(ref,{aktif:true,dihapus:false,archivedAt:null}));
    await assertSucceeds(updateDoc(ref,{...original,aktif:true,dihapus:false}));
    await assertFails(getDoc(doc(old,'settings','config')));
    const snapshot=await getDoc(ref);
    const fresh=env.authenticatedContext(uid,{auth_time:Math.floor(snapshot.data().archivedAt.toMillis()/1000)+1}).firestore();
    await assertSucceeds(getDoc(doc(fresh,'settings','config')));
    await assertSucceeds(getDoc(doc(fresh,'attendance',idFor(uid,today))));
    await assertSucceeds(getDoc(doc(a,'attendance',idFor(uid,today))));
});


// V4 integration tests. Run against the Firestore emulator only.
function audited(batch,db,c,id,value,eventId,actor){
    batch.set(doc(db,c,id),{...value,eventId,actor,updatedAt:serverTimestamp()});
    batch.set(doc(db,'activityLog',eventId),{collection:c,target:id,state:value.state,actor,updatedAt:serverTimestamp()});
}
async function commitAudited(d,c,id,value,event,actor){const b=writeBatch(d);audited(b,d,c,id,value,event,actor);return b.commit();}
const v4profile=(role,extra={})=>({...profile(role),instrukturUid:'',...extra});
test('V4 task scope, immutable audit and valid transitions',async()=>{
 const a=db('a1'),i=db('v4i'),other=db('v4other'),s=db('v4s');
 await assertSucceeds(setDoc(doc(a,'users','v4i'),v4profile('instruktur',{tempatPKL:'V4 Company'})));
 await assertSucceeds(setDoc(doc(a,'users','v4other'),v4profile('instruktur')));
 await assertSucceeds(setDoc(doc(a,'users','v4s'),v4profile('siswa',{instrukturUid:'v4i'})));
 const v={uid:'v4s',title:'Uji',description:'Pekerjaan',due:today,state:'todo',creator:'v4i',feedback:''};
 await assertFails(setDoc(doc(i,'tasks','task4'),{...v,actor:'v4i',eventId:'noaudit',updatedAt:serverTimestamp()}));
 await assertFails(commitAudited(other,'tasks','task4',{...v,creator:'v4other'},'bad-instructor','v4other'));
 await assertSucceeds(commitAudited(i,'tasks','task4',v,'ev-task1','v4i'));
 await assertSucceeds(getDocs(query(collection(i,'tasks'),where('uid','==','v4s'),orderBy('updatedAt','desc'),limit(100))));
 await assertSucceeds(getDocs(query(collection(s,'tasks'),where('uid','==','v4s'),orderBy('updatedAt','desc'),limit(100))));
 await assertFails(getDoc(doc(other,'tasks','task4')));await assertFails(getDocs(collection(i,'tasks')));
 await assertFails(commitAudited(s,'tasks','task4',{...v,state:'done'},'bad-done','v4s'));
 await assertSucceeds(commitAudited(s,'tasks','task4',{...v,state:'doing'},'ev-task2','v4s'));
 await assertSucceeds(commitAudited(s,'tasks','task4',{...v,state:'review'},'ev-task3','v4s'));
 await assertFails(commitAudited(db('p1'),'tasks','task4',{...v,state:'done'},'bad-teacher','p1'));
 await assertSucceeds(commitAudited(i,'tasks','task4',{...v,state:'done',feedback:'Baik'},'ev-task4','v4i'));
 await assertFails(getDoc(doc(s,'activityLog','ev-task4')));await assertSucceeds(getDoc(doc(a,'activityLog','ev-task4')));
 await assertFails(updateDoc(doc(a,'activityLog','ev-task4'),{state:'todo'}));await assertFails(deleteDoc(doc(a,'activityLog','ev-task4')));
 await assertFails(setDoc(doc(s,'activityLog','fake'),{collection:'tasks',target:'task4',state:'done',actor:'v4s',updatedAt:serverTimestamp()}));
});
test('V4 leave is private and approved atomically with attendance',async()=>{
 const a=db('a1'),s=db('v4s'),i=db('v4i'),p=db('p1'),id=idFor('v4s',today);
 const v={uid:'v4s',date:today,kind:'izin',reason:'Alasan pribadi',state:'pending',reviewNote:''};
 const attendance={...att('v4s'),checkIn:null,status:'izin',keterangan:'Izin disetujui'};
 await assertFails(setDoc(doc(s,'attendance',id),{...attendance,keterangan:'Alasan pribadi'}));
 await assertSucceeds(commitAudited(s,'leaveRequests',id,v,'ev-leave1','v4s'));
 await assertFails(getDoc(doc(i,'leaveRequests',id)));await assertFails(getDoc(doc(db('s1'),'leaveRequests',id)));
 await assertSucceeds(getDocs(query(collection(s,'leaveRequests'),where('uid','==','v4s'),orderBy('updatedAt','desc'),limit(100))));
 await assertFails(commitAudited(s,'leaveRequests',id,{...v,state:'approved'},'bad-approve','v4s'));
 await assertFails(commitAudited(p,'leaveRequests',id,{...v,state:'approved'},'missing-att','p1'));
 await assertFails(setDoc(doc(p,'attendance',id),attendance));
 const b=writeBatch(p);b.set(doc(p,'attendance',id),attendance);audited(b,p,'leaveRequests',id,{...v,state:'approved'},'ev-leave2','p1');await assertSucceeds(b.commit());
 await assertSucceeds(getDoc(doc(i,'attendance',id)));const approved=await getDoc(doc(a,'attendance',id));if(approved.data().keterangan!=='Izin disetujui')throw Error('Privacy');
 await assertFails(commitAudited(p,'leaveRequests',id,{...v,state:'rejected',reviewNote:'Tidak'},'bad-repeat','p1'));
});
test('V4 company placement requires admin and profile consistency',async()=>{
 const a=db('a1'),i=db('v4i'),s=db('v4s');
 const c={name:'V4 Company',location:'Bandung',state:'active'};
 await assertFails(commitAudited(i,'companies','company4',c,'company-bad','v4i'));
 await assertSucceeds(commitAudited(a,'companies','company4',c,'company-create','a1'));
 const v={uid:'v4s',companyId:'company4',companyName:c.name,instructorUid:'v4i',state:'placed'};
 await assertFails(commitAudited(a,'placements','v4s',v,'place-no-profile','a1'));
 const b=writeBatch(a);b.update(doc(a,'users','v4s'),{tempatPKL:c.name,instrukturUid:'v4i'});audited(b,a,'placements','v4s',v,'place-ok','a1');await assertSucceeds(b.commit());
 await assertSucceeds(getDoc(doc(s,'placements','v4s')));await assertSucceeds(getDoc(doc(i,'placements','v4s')));
 await assertFails(getDoc(doc(db('v4other'),'placements','v4s')));await assertFails(getDoc(doc(s,'companies','company4')));
});
test('V4 profile audit markers bind actor and operation; archive remains reversible',async()=>{
 const a=db('a1'),id='v4auditprofile',v=v4profile('instruktur');
 await assertFails(setDoc(doc(a,'users',id),{...v,activityId:'no-event',activityAt:serverTimestamp()}));
 const create=writeBatch(a);create.set(doc(a,'users',id),{...v,activityId:'prof-created',activityAt:serverTimestamp()});create.set(doc(a,'activityLog','prof-created'),{collection:'users',target:id,state:'created',actor:'a1',updatedAt:serverTimestamp()});await assertSucceeds(create.commit());
 const archive=writeBatch(a);archive.update(doc(a,'users',id),{aktif:false,dihapus:true,archivedAt:serverTimestamp(),activityId:'prof-archived',activityAt:serverTimestamp()});archive.set(doc(a,'activityLog','prof-archived'),{collection:'users',target:id,state:'archived',actor:'a1',updatedAt:serverTimestamp()});await assertSucceeds(archive.commit());
 const restore=writeBatch(a);restore.update(doc(a,'users',id),{...v,aktif:true,dihapus:false,activityId:'prof-restored',activityAt:serverTimestamp()});restore.set(doc(a,'activityLog','prof-restored'),{collection:'users',target:id,state:'restored',actor:'a1',updatedAt:serverTimestamp()});await assertSucceeds(restore.commit());
 await assertFails(updateDoc(doc(a,'users',id),{activityId:'bad',activityAt:serverTimestamp()}));
});


test('V4.2 feedback is private, daily, immutable and admin-readable',async()=>{
 const s=db('s1'),a=db('a1'),p=db('p1'),i=db('v4i'),other=db('s2');
 const row=uid=>({uid,date:today,category:'web',message:'Uji masukan pribadi',createdAt:serverTimestamp()});
 const key=uid=>idFor(uid,today);
 await assertFails(setDoc(doc(s,'feedback',key('s2')),row('s2')));
 await assertFails(setDoc(doc(s,'feedback','other-id'),row('s1')));
 await assertFails(setDoc(doc(s,'feedback',key('s1')),{...row('s1'),category:'invalid'}));
 await assertFails(setDoc(doc(s,'feedback',key('s1')),{...row('s1'),message:'x'}));
 await assertFails(setDoc(doc(s,'feedback',key('s1')),{...row('s1'),createdAt:new Date(0)}));
 await assertSucceeds(getDoc(doc(s,'feedback',key('s1'))));
 for(const [client,uid] of [[s,'s1'],[p,'p1'],[i,'v4i']]) await assertSucceeds(setDoc(doc(client,'feedback',key(uid)),row(uid)));
 await assertFails(setDoc(doc(a,'feedback',key('a1')),row('a1')));
 await assertFails(setDoc(doc(s,'feedback',key('s1')),row('s1')));
 await assertSucceeds(getDoc(doc(s,'feedback',key('s1'))));
 for(const client of [other,p,i,env.unauthenticatedContext().firestore()]) await assertFails(getDoc(doc(client,'feedback',key('s1'))));
 await assertFails(getDocs(query(collection(s,'feedback'),limit(50))));
 await assertSucceeds(getDocs(query(collection(a,'feedback'),orderBy('createdAt','desc'),limit(50))));
 await assertFails(getDocs(collection(a,'feedback')));
 await assertFails(updateDoc(doc(a,'feedback',key('s1')),{message:'changed'}));
 await assertFails(deleteDoc(doc(a,'feedback',key('s1'))));
 await env.withSecurityRulesDisabled(async ctx=>{await setDoc(doc(ctx.firestore(),'users','feedbackInactive'),{...profile('siswa'),aktif:false});});
 const inactive=db('feedbackInactive');await assertFails(setDoc(doc(inactive,'feedback',key('feedbackInactive')),row('feedbackInactive')));
});

// These cases use the emulator's actual server minute. Skip only at the midnight edge.
test('V4.3 per-company time, late review and automatic alfa permissions',async(t)=>{
 const now=hm(),minute=Number(now.slice(0,2))*60+Number(now.slice(3));
 if(minute<20||minute>1436){t.skip('Jendela uji terlalu dekat tengah malam WIB');return;}
 const format=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
 const a=db('a1'),cfgRef=doc(a,'settings','config'),base=(await getDoc(cfgRef)).data();
 const late={...base,jamMasuk:'00:00',batasTerlambat:format(minute-2),jamPulang:format(Math.min(1439,minute+3))};
 const open={...base,jamMasuk:'00:00',batasTerlambat:format(minute+2),jamPulang:format(Math.min(1439,minute+3))};
 const closed={...base,jamMasuk:'00:00',batasTerlambat:format(minute-18),jamPulang:format(minute-16)};
 const users=[['late43','Late43'],['lateReject43','Late43'],['open43','Open43'],['closed43','Closed43'],['missing43','Missing43']];
 await env.withSecurityRulesDisabled(async ctx=>{const d=ctx.firestore();for(const [uid,company] of users)await setDoc(doc(d,'users',uid),v4profile('siswa',{tempatPKL:company,instrukturUid:'v4i'}));});
 await assertSucceeds(setDoc(cfgRef,{...base,jadwalPerusahaan:{Late43:late,Open43:open,Closed43:closed}}));
 await assertFails(updateDoc(doc(db('late43'),'settings','config'),{jadwalPerusahaan:{}}));
 const row=(uid,ctx)=>doc(db(ctx||uid),'attendance',idFor(uid,today));
 const pending=uid=>({...att(uid),status:'terlambat',keterangan:'Transportasi',lateReview:'pending'});
 const alpha=uid=>({...att(uid),checkIn:null,status:'alfa',keterangan:'Alfa otomatis'});
 const decision=(who,yes)=>({status:yes?'terlambat':'alfa',lateReview:yes?'approved':'rejected',lateReviewedBy:who,lateReviewedAt:serverTimestamp(),lateReviewNote:yes?'':'Alasan tidak diterima'});
 await assertFails(setDoc(row('late43'),att('late43')));
 await assertFails(setDoc(row('late43'),{...pending('late43'),keterangan:''}));
 await assertFails(setDoc(row('late43'),{...pending('late43'),lateReview:'approved'}));
 await assertSucceeds(setDoc(row('late43'),pending('late43')));
 await assertFails(updateDoc(row('late43'),decision('late43',true)));
 await assertFails(updateDoc(row('late43','v4other'),decision('v4other',true)));
 await assertSucceeds(updateDoc(row('late43','v4i'),decision('v4i',true)));
 await assertFails(updateDoc(row('late43','a1'),decision('a1',false)));
 await assertSucceeds(setDoc(row('lateReject43'),pending('lateReject43')));
 await assertSucceeds(updateDoc(row('lateReject43','p1'),decision('p1',false)));
 await assertFails(updateDoc(row('lateReject43'),{checkOut:serverTimestamp()}));
 await assertFails(setDoc(row('open43'),alpha('open43')));
 await assertSucceeds(setDoc(row('open43'),att('open43')));
 await assertFails(setDoc(row('closed43'),pending('closed43')));
 await assertFails(setDoc(row('closed43','late43'),alpha('closed43')));
 await assertSucceeds(setDoc(row('closed43'),alpha('closed43')));
 await assertFails(updateDoc(row('open43','a1'),{checkOut:serverTimestamp(),autoCheckout:true}));
 await env.withSecurityRulesDisabled(async ctx=>{const d=ctx.firestore();await setDoc(doc(d,'users','auto51'),v4profile('siswa',{tempatPKL:'Closed43',instrukturUid:'v4i'}));await setDoc(doc(d,'attendance',idFor('auto51',today)),{...att('auto51'),checkIn:new Date(Date.now()-3600000),createdAt:new Date(Date.now()-3600000)});});
 await assertFails(updateDoc(row('auto51','late43'),{checkOut:serverTimestamp(),autoCheckout:true}));
 await assertSucceeds(updateDoc(row('auto51','a1'),{checkOut:serverTimestamp(),autoCheckout:true}));
 await assertFails(updateDoc(row('auto51','a1'),{checkOut:serverTimestamp(),autoCheckout:true}));
 await assertFails(setDoc(row('missing43'),att('missing43')));
 // A valid later leave review can replace only the automatic absence, never an actual check-in.
 const uid='closed43',id=idFor(uid,today),v={uid,date:today,kind:'sakit',reason:'Sakit',state:'pending',reviewNote:''};
 await assertSucceeds(commitAudited(db(uid),'leaveRequests',id,v,'ev43-leave','closed43'));
 const p=db('p1'),b=writeBatch(p);b.set(doc(p,'attendance',id),{...alpha(uid),status:'sakit',keterangan:'Sakit disetujui'});audited(b,p,'leaveRequests',id,{...v,state:'approved'},'ev43-approve','p1');await assertSucceeds(b.commit());
});

// V5 additions: test privacy, editing scope, irreversible hiding, photo lock, and support contact.
test('V5.1 personal profile, presence, and retired public contact are scoped',async()=>{
 const a=db('a1'),s=db('s1'),other=db('s2'),anon=env.unauthenticatedContext().firestore();
 const pp={nickname:'Nama',bio:'Bio',avatar:''};
 await assertSucceeds(setDoc(doc(s,'personalProfiles','s1'),pp));
 await assertSucceeds(getDoc(doc(a,'personalProfiles','s1')));
 await assertFails(getDoc(doc(other,'personalProfiles','s1')));
 await assertFails(setDoc(doc(s,'personalProfiles','s2'),pp));
 await assertFails(setDoc(doc(s,'personalProfiles','s1'),{...pp,role:'admin'}));
 await assertFails(setDoc(doc(s,'personalProfiles','s1'),{...pp,avatar:'https://invalid.example/photo.jpg'}));
 await assertSucceeds(setDoc(doc(s,'presence','s1'),{lastSeen:serverTimestamp()}));
 await assertFails(setDoc(doc(s,'presence','s1'),{lastSeen:serverTimestamp()}));
 await assertFails(setDoc(doc(s,'presence','s2'),{lastSeen:serverTimestamp()}));
 await assertFails(getDoc(doc(other,'presence','s1')));
 await assertSucceeds(getDocs(collection(a,'presence')));
 await assertFails(setDoc(doc(a,'publicConfig','loginSupport'),{email:'support@example.test'}));
 await assertFails(getDoc(doc(anon,'publicConfig','loginSupport')));
 await assertFails(setDoc(doc(anon,'publicConfig','loginSupport'),{email:'x@example.test'}));
 await assertFails(setDoc(doc(s,'publicConfig','loginSupport'),{email:'x@example.test'}));
 await assertFails(setDoc(doc(a,'publicConfig','loginSupport'),{email:'support@example.test',password:'secret'}));
});
test('V5 permanently hidden archive cannot be restored from web',async()=>{
 const a=db('a1'),id='v5Archived',old={...v4profile('siswa'),aktif:false,dihapus:true,archivedAt:new Date(0)};
 await env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),'users',id),old));
 await assertFails(updateDoc(doc(db('s1'),'users',id),{permanentlyHidden:true}));
 await assertSucceeds(updateDoc(doc(a,'users',id),{permanentlyHidden:true}));
 await assertFails(updateDoc(doc(a,'users',id),{permanentlyHidden:false}));
 await assertFails(updateDoc(doc(a,'users',id),{aktif:true,dihapus:false}));
 await assertFails(updateDoc(doc(a,'users','a1'),{permanentlyHidden:true}));
});
test('V5 journal photo edits lock after WIB day and admin photo edits cannot alter text',async()=>{
 const a=db('a1'),s=db('s1'),p=db('p1'),d=new Date(Date.now()-86400000+7*3600000).toISOString().slice(0,10),id=idFor('s1',d),pic='data:image/jpeg;base64,AAAA';
 const j={uid:'s1',tanggal:d,angkatan:'2026',judul:'Foto lama',uraian:'Kegiatan',fotoBukti:pic,fotoTambahan:[pic],statusPersetujuan:'menunggu',catatanPembimbing:'',updatedAt:new Date(0)};
 await env.withSecurityRulesDisabled(async ctx=>{const x=ctx.firestore();await setDoc(doc(x,'journals',id),j);await setDoc(doc(x,'attendance',id),{...att('s1'),tanggal:d});});
 await assertFails(setDoc(doc(s,'journals',id),{...j,fotoTambahan:[],updatedAt:serverTimestamp()}));
 await assertSucceeds(setDoc(doc(s,'journals',id),{...j,uraian:'Revisi teks',updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(doc(p,'journals',id),{fotoTambahan:[]}));
 await assertFails(updateDoc(doc(a,'journals',id),{fotoTambahan:[],uraian:'Diubah'}));
 await assertFails(updateDoc(doc(a,'journals',id),{fotoTambahan:[pic,pic,pic,pic]}));
 await assertSucceeds(updateDoc(doc(a,'journals',id),{fotoBukti:'',fotoTambahan:[]}));
 const tid=idFor('s2',today),tj={...j,uid:'s2',tanggal:today,fotoBukti:pic,fotoTambahan:[pic,pic,pic],updatedAt:serverTimestamp()};
 await env.withSecurityRulesDisabled(async ctx=>{const x=ctx.firestore();await deleteDoc(doc(x,'journals',tid));await setDoc(doc(x,'attendance',tid),att('s2'));});
 await assertSucceeds(setDoc(doc(db('s2'),'journals',tid),tj));
 await assertSucceeds(setDoc(doc(db('s2'),'journals',tid),{...tj,fotoTambahan:[],updatedAt:serverTimestamp()}));
});
test('V5 task editing and deletion restricted to administrator and assigned instructor',async()=>{
 const a=db('a1'),i=db('v5Instructor'),other=db('v5Other'),s=db('v5Student'),uid='v5Student';
 await env.withSecurityRulesDisabled(async ctx=>{const x=ctx.firestore();for(const id of ['v5Instructor','v5Other'])await setDoc(doc(x,'users',id),v4profile('instruktur'));await setDoc(doc(x,'users',uid),v4profile('siswa',{instrukturUid:'v5Instructor'}));});
 const v={uid,title:'Judul',description:'Pekerjaan',due:today,state:'todo',creator:'v5Instructor',feedback:''};
 await assertSucceeds(commitAudited(i,'tasks','v5Task',v,'v5Task1','v5Instructor'));
 await assertFails(commitAudited(s,'tasks','v5Task',{...v,title:'Ubah'},'v5BadEdit','v5Student'));
 await assertSucceeds(commitAudited(i,'tasks','v5Task',{...v,title:'Judul baru'},'v5Task2','v5Instructor'));
 await assertFails(deleteDoc(doc(other,'tasks','v5Task')));
 await assertFails(deleteDoc(doc(s,'tasks','v5Task')));
 await assertFails(deleteDoc(doc(db('p1'),'tasks','v5Task')));
 await assertSucceeds(deleteDoc(doc(i,'tasks','v5Task')));
 for(const [n,state] of ['doing','review','done'].entries()){
  const id='v5TaskState'+n;await env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),'tasks',id),{...v,state,actor:'v5Instructor',eventId:'seed'+n,updatedAt:new Date(0)}));
  await assertSucceeds(deleteDoc(doc(i,'tasks',id)));
 }
});
test('V5 only admin can respond to feedback, owner can read response',async()=>{
 const a=db('a1'),s=db('s1'),id=idFor('s1',today),row={uid:'s1',date:today,category:'web',message:'Bantuan',createdAt:new Date(0)};
 await env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),'feedback',id),row));
 const reply={reply:'Sudah ditangani',repliedAt:serverTimestamp(),repliedBy:'a1'};
 await assertFails(updateDoc(doc(s,'feedback',id),reply));
 await assertFails(updateDoc(doc(a,'feedback',id),{...reply,message:'Mengubah keluhan'}));
 await assertSucceeds(updateDoc(doc(a,'feedback',id),reply));
 await assertSucceeds(getDoc(doc(s,'feedback',id)));
 await assertFails(getDoc(doc(db('s2'),'feedback',id)));
});

test('V5.1 anonymous login tickets are create-only and admin inbox is private',async()=>{const guest=env.authenticatedContext('guest51',{firebase:{sign_in_provider:'anonymous'}}).firestore(),a=db('a1'),s=db('s1'),anon=env.unauthenticatedContext().firestore();const id=idFor('guest51',today),v={uid:'guest51',date:today,category:'password',name:'Guest',message:'Lupa sandi akun',createdAt:serverTimestamp(),handled:false};await assertFails(setDoc(doc(anon,'loginTickets',id),v));await assertFails(setDoc(doc(s,'loginTickets',id),v));await assertFails(setDoc(doc(guest,'loginTickets',id),{...v,handled:true}));await assertSucceeds(setDoc(doc(guest,'loginTickets',id),v));await assertFails(getDoc(doc(guest,'loginTickets',id)));await assertFails(setDoc(doc(guest,'loginTickets',id),v));await assertFails(getDoc(doc(s,'loginTickets',id)));await assertSucceeds(getDocs(query(collection(a,'loginTickets'),where('handled','==',false),limit(50))));await assertSucceeds(updateDoc(doc(a,'loginTickets',id),{handled:true,handledAt:serverTimestamp(),handledBy:'a1'}));});
