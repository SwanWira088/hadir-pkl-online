import assert from 'node:assert/strict';
import {test,before,after} from 'node:test';import fs from 'node:fs';import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';import {doc,setDoc,getDoc,updateDoc,serverTimestamp,collection,query,where,getDocs,deleteDoc,writeBatch,orderBy,limit} from 'firebase/firestore';import {day,hm,idFor} from '../public/core.js';
let env;const today=day();const profile=(role)=>({nama:role,email:role+'@test.invalid',role,kelas:'XI RPL',tempatPKL:'Test',angkatan:'2026',aktif:true});
before(async()=>{env=await initializeTestEnvironment({projectId:'demo-hadir-pkl',firestore:{rules:fs.readFileSync('firestore.rules','utf8')}});await env.clearFirestore();await env.withSecurityRulesDisabled(async ctx=>{const db=ctx.firestore();for(let [uid,role] of [['s1','siswa'],['s2','siswa'],['p1','pembimbing'],['a1','admin']])await setDoc(doc(db,'users',uid),profile(role));await setDoc(doc(db,'settings','config'),{jamMasuk:'00:00',batasTerlambat:'23:59',jamPulang:'23:59',mulai:'2020-01-01',selesai:'2099-12-31',hariKerja:[0,1,2,3,4,5,6]})})});after(async()=>{
  try {
    if(process.env.CP_RULES_COVERAGE==='1'){
      const host=process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
      const res=await fetch('http://'+host+'/emulator/v1/projects/demo-hadir-pkl:ruleCoverage.html');
      if(res.ok){fs.writeFileSync('rules-coverage-v535.html',await res.text());console.log('Coverage: rules-coverage-v535.html');}
      else console.warn('Coverage HTTP '+res.status);
    }
  }catch(e){console.warn('Coverage unavailable: '+e.message);}finally{await env?.cleanup();}
});
const db=uid=>env.authenticatedContext(uid).firestore();const att=(uid)=>({uid,tanggal:today,angkatan:'2026',checkIn:serverTimestamp(),checkOut:null,status:'hadir',keterangan:'',createdAt:serverTimestamp()});
test('access restrictions and server time',async()=>{let s=db('s1');await assertFails(getDoc(doc(s,'users','s2')));await assertFails(updateDoc(doc(s,'users','s1'),{role:'admin'}));await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(),'settings','config')));let ref=doc(s,'attendance',idFor('s1',today));await assertFails(setDoc(ref,{...att('s1'),checkIn:new Date('2020-01-01')}));await assertFails(setDoc(ref,{...att('s1'),status:'terlambat'}));const minute=Number(hm().slice(0,2))*60+Number(hm().slice(3));if(minute<=510){await assertSucceeds(setDoc(ref,att('s1')));}else if(minute<600){await assertSucceeds(setDoc(ref,{...att('s1'),status:'terlambat',keterangan:'Uji',lateReview:'pending'}));}else{await assertFails(setDoc(ref,att('s1')));await env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),'attendance',idFor('s1',today)),att('s1')));}await assertFails(setDoc(ref,att('s1')));await assertFails(getDoc(doc(db('s2'),'attendance',idFor('s1',today))));await assertSucceeds(getDoc(doc(db('p1'),'attendance',idFor('s1',today))));await assertFails(updateDoc(ref,{status:'izin'}));if(minute===1439)await assertSucceeds(updateDoc(ref,{checkOut:serverTimestamp()}));else await assertFails(updateDoc(ref,{checkOut:serverTimestamp()}));await assertFails(updateDoc(ref,{checkOut:serverTimestamp()}));});
test('journal approval only staff, approved journal locked',async()=>{let s=db('s1'),id=idFor('s1',today),j={uid:'s1',tanggal:today,angkatan:'2026',judul:'Uji',uraian:'Kegiatan',fotoBukti:'',statusPersetujuan:'menunggu',catatanPembimbing:'',updatedAt:serverTimestamp()};let ref=doc(s,'journals',id);await env.withSecurityRulesDisabled(async ctx=>{const x=ctx.firestore();await deleteDoc(doc(x,'journals',id));await deleteDoc(doc(x,'attendance',id));});await assertFails(setDoc(ref,j));await env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),'attendance',id),att('s1')));await assertSucceeds(getDoc(doc(s,'attendance',id)));await assertSucceeds(setDoc(ref,j));await assertFails(updateDoc(ref,{statusPersetujuan:'disetujui'}));await assertSucceeds(updateDoc(doc(db('p1'),'journals',id),{statusPersetujuan:'disetujui',catatanPembimbing:'OK',reviewedAt:serverTimestamp(),reviewedBy:'p1'}));await assertFails(setDoc(ref,j));});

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
    await assertSucceeds(setDoc(doc(db('s1'),'preferences','s1'),{mode:'dark',accent:'#800000'}));
    await assertFails(setDoc(doc(db('s1'),'preferences','s2'),{mode:'light',accent:'#171717'}));
    await assertFails(setDoc(doc(db('s1'),'preferences','s1'),{mode:'light',accent:'url(bad)'}));
    await assertFails(getDoc(doc(a,'preferences','s1')));
    const instructor=db('i1');
    await assertSucceeds(getDocs(query(collection(instructor,'users'),where('role','==','siswa'),where('aktif','==',true),where('instrukturUid','==','i1'))));
    await assertFails(getDocs(collection(instructor,'users')));
    await assertFails(getDoc(doc(instructor,'users','s1')));
    await assertSucceeds(getDoc(doc(instructor,'users','s3')));
    await env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),'attendance',idFor('s3',today)),att('s3')));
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
    await env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),'attendance',idFor(uid,today)),att(uid)));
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
 await assertFails(commitAudited(i,'tasks','task4',v,'no-template','v4i'));
 v.creator='a1';await assertSucceeds(commitAudited(a,'tasks','task4',v,'ev-task1','a1'));
 await assertFails(getDocs(query(collection(i,'tasks'),where('uid','==','v4s'),orderBy('updatedAt','desc'),limit(100))));
 await assertSucceeds(getDocs(query(collection(s,'tasks'),where('uid','==','v4s'),orderBy('updatedAt','desc'),limit(100))));
 await assertFails(getDoc(doc(other,'tasks','task4')));await assertFails(getDocs(collection(i,'tasks')));
 await assertFails(commitAudited(s,'tasks','task4',{...v,state:'done'},'bad-done','v4s'));
 await assertSucceeds(commitAudited(s,'tasks','task4',{...v,state:'doing'},'ev-task2','v4s'));
 await assertSucceeds(commitAudited(s,'tasks','task4',{...v,state:'review'},'ev-task3','v4s'));
 await assertFails(commitAudited(db('p1'),'tasks','task4',{...v,state:'done'},'bad-teacher','p1'));
 await assertFails(commitAudited(i,'tasks','task4',{...v,state:'done',feedback:'Baik'},'ev-task4bad','v4i'));await assertSucceeds(commitAudited(a,'tasks','task4',{...v,state:'done',feedback:'Baik'},'ev-task4','a1'));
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
// Fixed-clock fixtures evaluate the real rules with only minuteNow() substituted.
// Never deploy the fixture rules. The actual-clock smoke test above uses the original file.
test('V6 attendance boundary, instructor-only decision, alfa and checkout',async()=>{
 const rules=fs.readFileSync('firestore.rules','utf8');
 const marker='function minuteNow(){let t=localTime();return t.hours()*60+t.minutes();}';assert.ok(rules.includes(marker));
 const a=db('a1'),cfgRef=doc(a,'settings','config'),base=(await getDoc(cfgRef)).data();
 const schedule={...base,jamMasuk:'00:00',batasTerlambat:'08:00',jamPulang:'17:00'};
 const early={...schedule,jamPulang:'09:00'};
 const pupils=['on6','late6','reject6','last6','alpha6','early6','no6','pendingLeave6'];
 await env.withSecurityRulesDisabled(async ctx=>{const d=ctx.firestore();for(const uid of pupils)await setDoc(doc(d,'users',uid),v4profile('siswa',{tempatPKL:uid==='early6'?'Early6':uid==='no6'?'Missing6':'CP6',instrukturUid:'v4i'}));});
 await assertSucceeds(setDoc(cfgRef,{...base,jadwalPerusahaan:{CP6:schedule,Early6:early}}));
 await assertFails(updateDoc(doc(db('on6'),'settings','config'),{jadwalPerusahaan:{}}));
 const row=(uid,ctx)=>doc(db(ctx||uid),'attendance',idFor(uid,today));
 const late=uid=>({...att(uid),status:'terlambat',keterangan:'Transportasi',lateReview:'pending'});
 const alpha=uid=>({...att(uid),checkIn:null,status:'alfa',keterangan:'Alfa otomatis'});
 const decision=(who,yes)=>({status:yes?'terlambat':'alfa',lateReview:yes?'approved':'rejected',lateReviewedBy:who,lateReviewedAt:serverTimestamp(),lateReviewNote:yes?'':'Ditolak'});
 // Reload rules on the same emulator project; other test fixtures remain intact.
 const fixtures=[];async function clockAt(n){const e=await initializeTestEnvironment({projectId:'demo-hadir-pkl',firestore:{rules:rules.replace(marker,'function minuteNow(){return '+n+';}')}});fixtures.push(e);}
 try{
  await clockAt(510);await assertSucceeds(setDoc(row('on6'),att('on6')));await assertFails(setDoc(row('late6'),late('late6')));await assertFails(setDoc(row('no6'),att('no6')));
  await clockAt(511);await assertFails(setDoc(row('late6'),att('late6')));await assertFails(setDoc(row('late6'),{...late('late6'),keterangan:''}));await assertFails(setDoc(row('late6'),{...late('late6'),lateReview:'approved'}));await assertSucceeds(setDoc(row('late6'),late('late6')));await assertSucceeds(setDoc(row('reject6'),late('reject6')));
  await assertFails(updateDoc(row('late6'),decision('late6',true)));await assertFails(updateDoc(row('late6','a1'),decision('a1',true)));await assertFails(updateDoc(row('late6','p1'),decision('p1',true)));await assertFails(updateDoc(row('late6','v4other'),decision('v4other',true)));await assertSucceeds(updateDoc(row('late6','v4i'),decision('v4i',true)));await assertSucceeds(updateDoc(row('reject6','v4i'),decision('v4i',false)));await assertFails(updateDoc(row('reject6'),{checkOut:serverTimestamp()}));
  await clockAt(540);await assertFails(setDoc(row('early6'),late('early6')));await assertSucceeds(setDoc(row('early6'),alpha('early6')));
  await clockAt(599);await assertSucceeds(setDoc(row('last6'),late('last6')));await assertFails(setDoc(row('alpha6'),alpha('alpha6')));
  await clockAt(600);await assertFails(setDoc(row('alpha6'),late('alpha6')));await assertFails(setDoc(row('alpha6','late6'),alpha('alpha6')));await assertSucceeds(setDoc(row('alpha6'),alpha('alpha6')));await assertFails(updateDoc(row('alpha6'),{checkOut:serverTimestamp()}));
  await clockAt(1019);await assertFails(updateDoc(row('on6'),{checkOut:serverTimestamp()}));await clockAt(1020);await assertSucceeds(updateDoc(row('on6'),{checkOut:serverTimestamp()}));await assertFails(updateDoc(row('last6'),{checkOut:serverTimestamp()}));await assertFails(updateDoc(row('on6'),{checkOut:serverTimestamp()}));await assertFails(updateDoc(row('late6','a1'),{checkOut:serverTimestamp(),autoCheckout:true}));
  await clockAt(1035);await assertFails(updateDoc(row('late6'),{checkOut:serverTimestamp()}));await assertSucceeds(updateDoc(row('late6','a1'),{checkOut:serverTimestamp(),autoCheckout:true}));await assertFails(updateDoc(row('late6','a1'),{checkOut:serverTimestamp(),autoCheckout:true}));
  const uid='alpha6',id=idFor(uid,today),v={uid,date:today,kind:'sakit',reason:'Sakit',state:'pending',reviewNote:''};
  await assertSucceeds(commitAudited(db(uid),'leaveRequests',id,v,'ev6-leave',uid));const p=db('p1'),b=writeBatch(p);b.set(doc(p,'attendance',id),{...alpha(uid),status:'sakit',keterangan:'Sakit disetujui'});audited(b,p,'leaveRequests',id,{...v,state:'approved'},'ev6-approve','p1');await assertSucceeds(b.commit());
 }finally{const e=await initializeTestEnvironment({projectId:'demo-hadir-pkl',firestore:{rules}});await e.cleanup();for(const x of fixtures)await x.cleanup();}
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
test('V5.3 unscoped legacy tasks can only be edited or deleted by administrator',async()=>{
 const a=db('a1'),i=db('v5Instructor'),other=db('v5Other'),s=db('v5Student'),uid='v5Student';
 await env.withSecurityRulesDisabled(async ctx=>{const x=ctx.firestore();for(const id of ['v5Instructor','v5Other'])await setDoc(doc(x,'users',id),v4profile('instruktur'));await setDoc(doc(x,'users',uid),v4profile('siswa',{instrukturUid:'v5Instructor'}));});
 const v={uid,title:'Judul',description:'Pekerjaan',due:today,state:'todo',creator:'v5Instructor',feedback:''};
 await assertFails(commitAudited(i,'tasks','v5Task',v,'v5NoTemplate','v5Instructor'));
 v.creator='a1';await assertSucceeds(commitAudited(a,'tasks','v5Task',v,'v5Task1','a1'));
 await assertFails(commitAudited(s,'tasks','v5Task',{...v,title:'Ubah'},'v5BadEdit','v5Student'));
 await assertFails(commitAudited(i,'tasks','v5Task',{...v,title:'Judul baru'},'v5Task2bad','v5Instructor'));
 await assertSucceeds(commitAudited(a,'tasks','v5Task',{...v,title:'Judul baru'},'v5Task2','a1'));
 await assertFails(deleteDoc(doc(other,'tasks','v5Task')));
 await assertFails(deleteDoc(doc(s,'tasks','v5Task')));
 await assertFails(deleteDoc(doc(db('p1'),'tasks','v5Task')));
 await assertFails(deleteDoc(doc(i,'tasks','v5Task')));
 await assertSucceeds(deleteDoc(doc(a,'tasks','v5Task')));
 for(const [n,state] of ['doing','review','done'].entries()){
  const id='v5TaskState'+n;await env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),'tasks',id),{...v,state,actor:'v5Instructor',eventId:'seed'+n,updatedAt:new Date(0)}));
  await assertFails(deleteDoc(doc(i,'tasks',id)));
  await assertSucceeds(deleteDoc(doc(a,'tasks',id)));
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

test('V5.2 templates and structured tasks reject cross-company and forged columns',async()=>{
 const a=db('a1'),i=db('cp52i'),s=db('cp52s'),j=db('cp52j');
 await env.withSecurityRulesDisabled(async ctx=>{const x=ctx.firestore();for(const [id,role,name,instr] of [['cp52i','instruktur','PT A',''],['cp52j','instruktur','PT B',''],['cp52s','siswa','PT A','cp52i'],['cp52b','siswa','PT B','cp52j']])await setDoc(doc(x,'users',id),v4profile(role,{tempatPKL:name,instrukturUid:instr}));for(const [id,name] of [['cp52a','PT A'],['cp52bco','PT B']])await setDoc(doc(x,'companies',id),{name,state:'active'});for(const [id,c,n,i] of [['cp52s','cp52a','PT A','cp52i'],['cp52b','cp52bco','PT B','cp52j']])await setDoc(doc(x,'placements',id),{uid:id,companyId:c,companyName:n,instructorUid:i,state:'placed'});});
 const t={companyId:'cp52a',companyName:'PT A',division:'Sales Staff',name:'Uji',columns:['Jumlah','Catatan'],state:'active'};
 await assertFails(commitAudited(i,'taskTemplates','cp52t',t,'cp52bad1','cp52i'));await assertSucceeds(commitAudited(a,'taskTemplates','cp52t',t,'cp52e1','a1'));
 await assertSucceeds(getDocs(query(collection(i,'taskTemplates'),where('companyName','==','PT A'))));await assertFails(getDoc(doc(j,'taskTemplates','cp52t')));await assertFails(getDoc(doc(s,'taskTemplates','cp52t')));
 const base={uid:'cp52s',title:'Uji',description:'Uji',due:today,state:'todo',creator:'cp52i',feedback:''};const v={...base,templateId:'cp52t',companyId:'cp52a',companyName:'PT A',division:'Sales Staff',templateName:'Uji',columns:['Jumlah','Catatan'],answers:['','']};
 await assertFails(commitAudited(i,'tasks','cp52task',base,'cp52bad2','cp52i'));await assertFails(commitAudited(i,'tasks','cp52task',{...v,columns:['Palsu','Catatan']},'cp52bad3','cp52i'));await assertFails(commitAudited(j,'tasks','cp52cross',{...v,uid:'cp52b',creator:'cp52j'},'cp52bad4','cp52j'));
 await assertSucceeds(commitAudited(i,'tasks','cp52task',v,'cp52e2','cp52i'));await assertSucceeds(commitAudited(a,'taskTemplates','cp52t',{...t,columns:['Baru'],state:'inactive'},'cp52e3','a1'));await assertFails(commitAudited(i,'tasks','cp52new',v,'cp52bad5','cp52i'));
 const doing={...v,state:'doing'};await assertSucceeds(commitAudited(s,'tasks','cp52task',doing,'cp52e4','cp52s'));await assertFails(commitAudited(s,'tasks','cp52task',{...doing,state:'review'},'cp52bad6','cp52s'));await assertFails(commitAudited(s,'tasks','cp52task',{...doing,state:'review',answers:['1',''],columns:['Palsu','Catatan']},'cp52bad7','cp52s'));const review={...doing,state:'review',answers:['1','Rekap']};await assertSucceeds(commitAudited(s,'tasks','cp52task',review,'cp52e5','cp52s'));await assertSucceeds(commitAudited(i,'tasks','cp52task',{...review,state:'done',feedback:'OK'},'cp52e6','cp52i'));
});

test('V5.3 typed task scopes, draft and transfer (two companies, two divisions)',async()=>{
 const a=db('a1'),i=db('bwI'),j=db('bwJ'),s=db('bwS'),b=db('bwB');
 await env.withSecurityRulesDisabled(async ctx=>{const x=ctx.firestore();for(const [id,role,name,instr] of [['bwI','instruktur','PT Cerebrum',''],['bwJ','instruktur','PT Lain',''],['bwS','siswa','PT Cerebrum','bwI'],['bwB','siswa','PT Cerebrum','bwI']])await setDoc(doc(x,'users',id),v4profile(role,{tempatPKL:name,instrukturUid:instr}));await setDoc(doc(x,'companies','bwC'),{name:'PT Cerebrum',state:'active'});await setDoc(doc(x,'companies','bwD'),{name:'PT Lain',state:'active'});for(const [id,division] of [['bwS','Sales Staff'],['bwB','Admin Bimbel']])await setDoc(doc(x,'placements',id),{uid:id,companyId:'bwC',companyName:'PT Cerebrum',instructorUid:'bwI',division,state:'placed'});});
 const columns=['B|select|Produk|A|Bimbel','R|checklist|Tugas|Balas|Follow up','R|long|Laporan'];const t={companyId:'bwC',companyName:'PT Cerebrum',division:'Sales Staff',name:'Sales',columns,state:'active'};await assertSucceeds(commitAudited(a,'taskTemplates','bwT',t,'bwE1','a1'));
 const v={uid:'bwS',title:'Uji',description:'Uji',due:today,state:'todo',creator:'bwI',feedback:'',templateId:'bwT',companyId:'bwC',companyName:'PT Cerebrum',division:'Sales Staff',templateName:'Sales',columns,answers:['','',''],brief:['A','','']};
 await assertFails(commitAudited(i,'tasks','bwWrong',{...v,uid:'bwB'},'bwBad1','bwI'));await assertFails(commitAudited(i,'tasks','bwWrong',{...v,brief:['X','','']},'bwBad2','bwI'));await assertSucceeds(commitAudited(i,'tasks','bwTask',v,'bwE2','bwI'));
 await assertSucceeds(getDocs(query(collection(i,'tasks'),where('uid','==','bwS'),where('companyId','==','bwC'),where('division','==','Sales Staff'),orderBy('updatedAt','desc'),limit(100))));await assertFails(getDoc(doc(j,'tasks','bwTask')));await assertFails(getDoc(doc(b,'tasks','bwTask')));
 const doing={...v,state:'doing'};await assertSucceeds(commitAudited(s,'tasks','bwTask',doing,'bwE3','bwS'));await assertSucceeds(commitAudited(s,'tasks','bwTask',{...doing,answers:['','10','']},'bwE4','bwS'));await assertFails(commitAudited(s,'tasks','bwTask',{...doing,state:'review',answers:['','10','']},'bwBad3','bwS'));await assertFails(commitAudited(s,'tasks','bwTask',{...doing,state:'review',answers:['','111','Uji']},'bwBad4','bwS'));await assertFails(commitAudited(s,'tasks','bwTask',{...doing,state:'review',answers:['','10','Uji'],brief:['Bimbel','','']},'bwBad5','bwS'));await assertSucceeds(commitAudited(s,'tasks','bwTask',{...doing,state:'review',answers:['','10','Uji']},'bwE5','bwS'));
 await env.withSecurityRulesDisabled(async ctx=>{const x=ctx.firestore();await updateDoc(doc(x,'users','bwS'),{tempatPKL:'PT Lain',instrukturUid:'bwJ'});await setDoc(doc(x,'placements','bwS'),{uid:'bwS',companyId:'bwD',companyName:'PT Lain',instructorUid:'bwJ',division:'Teknik',state:'placed'});});await assertFails(getDoc(doc(j,'tasks','bwTask')));await assertFails(getDoc(doc(i,'tasks','bwTask')));
});

// V5.3.1: exercise the real maximum-size Sales preset, not only a three-column sample.
test('V5.3.1 twelve-column Sales task: create, edit, draft, review, deny forged scope',async()=>{
 const stage=async(name,promise)=>{try{await assertSucceeds(promise);console.log('[Sales 12 OK] '+name);}catch(e){throw new Error('[Sales 12 FAIL] '+name+': '+e.message,{cause:e});}};
 const {salesPreset}=await import('../public/expansion-core.js');
 const a=db('a1'),i=db('maxI'),s=db('maxS'),other=db('maxOther');
 await env.withSecurityRulesDisabled(async ctx=>{const x=ctx.firestore();for(const [id,role,name,instr] of [['maxI','instruktur','PT Uji',''],['maxOther','instruktur','PT Lain',''],['maxS','siswa','PT Uji','maxI']])await setDoc(doc(x,'users',id),v4profile(role,{tempatPKL:name,instrukturUid:instr}));await setDoc(doc(x,'companies','maxC'),{name:'PT Uji',state:'active'});await setDoc(doc(x,'placements','maxS'),{uid:'maxS',companyId:'maxC',companyName:'PT Uji',instructorUid:'maxI',division:'Sales Staff',state:'placed'});});
 const columns=salesPreset; const t={companyId:'maxC',companyName:'PT Uji',division:'Sales Staff',name:'Sales 12',columns,state:'active'};
 await stage('create template',commitAudited(a,'taskTemplates','maxT',t,'maxE1','a1'));
 const brief=['JAGOTPA','1',today,'Closing','Info','','Target','Hot','PIC','','','Sales'];
 const v={uid:'maxS',title:'Uji',description:'Uji',due:today,state:'todo',creator:'maxI',feedback:'',templateId:'maxT',companyId:'maxC',companyName:'PT Uji',division:'Sales Staff',templateName:t.name,columns,answers:columns.map(()=>''),brief};
 await assertFails(commitAudited(i,'tasks','maxTask',{...v,division:'Admin Bimbel'},'maxBad1','maxI'));
 await assertFails(commitAudited(i,'tasks','maxTask',{...v,brief:brief.map((x,k)=>k===3?'Palsu':x)},'maxBad2','maxI'));
 // Invalid values in the second half must fail via the required audit write.
 await assertFails(commitAudited(i,'tasks','maxTask',{...v,brief:brief.map((x,k)=>k===7?'Palsu':x)},'maxTail1','maxI'));
 await assertFails(commitAudited(i,'tasks','maxTask',{...v,brief:brief.map((x,k)=>k===4?'x'.repeat(1001):x)},'maxMoved4','maxI'));
 await assertFails(commitAudited(i,'tasks','maxTask',{...v,brief:brief.map((x,k)=>k===5?'1010101':x)},'maxMoved5','maxI'));
 await assertFails(commitAudited(i,'tasks','maxTask',{...v,brief:brief.map((x,k)=>k===9?'Isi siswa palsu':x)},'maxTail2','maxI'));
 await assertFails(setDoc(doc(i,'tasks','maxTask'),{...v,eventId:'maxNoAudit',actor:'maxI',updatedAt:serverTimestamp()}));
 // V5.3.5: the audit side must reject invalid text/date and mismatched metadata.
 await assertFails(commitAudited(i,'tasks','maxTask',{...v,title:''},'maxEmptyTitle','maxI'));
 await assertFails(commitAudited(i,'tasks','maxTask',{...v,description:'x'.repeat(2001)},'maxLongDescription','maxI'));
 await assertFails(commitAudited(i,'tasks','maxTask',{...v,due:'2026-02-30'},'maxBadDate','maxI'));
 for(const [event,taskPatch,logPatch] of [
   ['maxWrongActor',{actor:'maxOther'},{}],
   ['maxWrongTime',{updatedAt:new Date(0)},{}],
   ['maxWrongState',{}, {state:'doing'}],
   ['maxWrongTarget',{}, {target:'otherTask'}],
   ['maxWrongCollection',{}, {collection:'companies'}]
 ]){
   const b=writeBatch(i);
   b.set(doc(i,'tasks','maxTask'),{...v,eventId:event,actor:'maxI',updatedAt:serverTimestamp(),...taskPatch});
   b.set(doc(i,'activityLog',event),{collection:'tasks',target:'maxTask',state:'todo',actor:'maxI',updatedAt:serverTimestamp(),...logPatch});
   await assertFails(b.commit());
 }
 await stage('create task',commitAudited(i,'tasks','maxTask',v,'maxE2','maxI'));
 await stage('read saved task',getDoc(doc(s,'tasks','maxTask')).then(snapshot=>{assert.equal(snapshot.exists(),true);assert.deepEqual(snapshot.data().brief,brief);}));
 await stage('read saved audit',getDoc(doc(a,'activityLog','maxE2')).then(snapshot=>{assert.equal(snapshot.exists(),true);assert.equal(snapshot.data().target,'maxTask');}));
 await assertFails(commitAudited(other,'tasks','maxTask',{...v,title:'Palsu'},'maxBad3','maxOther'));
 const edited={...v,title:'Judul baru'};await stage('edit title',commitAudited(i,'tasks','maxTask',edited,'maxE3','maxI'));
 const doing={...edited,state:'doing'};await stage('start task',commitAudited(s,'tasks','maxTask',doing,'maxE4','maxS'));
 const answers=columns.map((_,k)=>k===5?'1010101':k===9?'Topik umum':k===10?'Tidak ada':'');
 await stage('save draft',commitAudited(s,'tasks','maxTask',{...doing,answers},'maxE5','maxS'));
 await assertFails(commitAudited(s,'tasks','maxTask',{...doing,answers:answers.map((x,k)=>k===7?'Hot':x)},'maxTail3','maxS'));
 await assertFails(commitAudited(s,'tasks','maxTask',{...doing,answers:answers.map((x,k)=>k===9?'x'.repeat(1001):x)},'maxTail4','maxS'));
 await assertFails(commitAudited(s,'tasks','maxTask',{...doing,state:'review',answers:answers.map((x,k)=>k===10?'':x)},'maxTail5','maxS'));
 await assertFails(setDoc(doc(s,'tasks','maxTask'),{...doing,answers,eventId:'maxE5',actor:'maxS',updatedAt:serverTimestamp()}));

 await assertFails(commitAudited(s,'tasks','maxTask',{...doing,answers:answers.map((x,k)=>k===0?'Palsu':x)},'maxBad4','maxS'));
 await assertFails(commitAudited(s,'tasks','maxTask',{...doing,answers:answers.map((x,k)=>k===5?'101':x)},'maxBad5','maxS'));
 await assertFails(commitAudited(s,'tasks','maxTask',{...doing,answers,brief:brief.map((x,k)=>k===0?'Palsu':x)},'maxBad6','maxS'));
 const review={...doing,answers,state:'review'};await stage('submit review',commitAudited(s,'tasks','maxTask',review,'maxE6','maxS'));
 await stage('approve task',commitAudited(i,'tasks','maxTask',{...review,state:'done',feedback:'OK'},'maxE7','maxI'));
 await assertFails(deleteDoc(doc(other,'tasks','maxTask')));await stage('delete task',deleteDoc(doc(i,'tasks','maxTask')));
});
