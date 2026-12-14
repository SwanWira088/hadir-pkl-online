import {test} from 'node:test';
import assert from 'node:assert/strict';
import {taskInput,taskNext,leaveInput,companyInput,timeline,safeUid} from '../public/expansion-core.js';
import {demoExpansion} from '../public/expansion-store.js';
import {excelWorkbook} from '../public/excel.js';
const cfg={mulai:'2026-01-01',selesai:'2026-12-31',hariKerja:[1,2,3,4,5]};
test('task fields and allowed transition matrix',()=>{
 assert.deepEqual(taskNext('todo','siswa'),['doing']);assert.deepEqual(taskNext('doing','siswa'),['review']);assert.deepEqual(taskNext('review','siswa'),[]);assert.deepEqual(taskNext('review','instruktur'),['doing','done']);assert.deepEqual(taskNext('review','pembimbing'),[]);
 assert.throws(()=>taskInput({uid:'s1',due:'2026-02-30',title:'T',description:'D'}));assert.throws(()=>taskInput({uid:'s/1',due:'2026-02-01',title:'T',description:'D'}));assert.throws(()=>taskInput({uid:'s1',due:'2026-02-01',title:' ',description:'D'}));
});
test('leave rejects future, weekends, out-of-period and missing reason',()=>{
 const v={date:'2026-12-07',kind:'sakit',reason:'Uji'};assert.deepEqual(leaveInput(v,cfg,'2026-12-09'),v);
 for(const x of [{date:'2026-12-10'},{date:'2026-12-06'},{date:'2025-12-01'},{reason:''},{kind:'alfa'}])assert.throws(()=>leaveInput({...v,...x},cfg,'2026-12-09'));
});
test('company and timeline normalize inputs and clamp calendar progress',()=>{
 assert.deepEqual(companyInput({name:' PT Uji ',location:'',state:'inactive'}),{name:'PT Uji',location:'',state:'inactive'});assert.throws(()=>companyInput({name:''}));assert.throws(()=>safeUid('a/b'));
 const p={id:'s1',tempatPKL:'PT Uji',instrukturUid:'i1'};assert.equal(timeline(p,cfg,'2025-12-01').percent,0);assert.equal(timeline(p,cfg,'2027-01-01').percent,100);assert.equal(timeline(p,null).percent,0);
});
test('demo role scopes, task review, immutable-like event history and placement',async()=>{
 const a={id:'a',role:'admin',aktif:true},i={id:'i',role:'instruktur',aktif:true,tempatPKL:'PT Uji'},other={id:'other',role:'instruktur',aktif:true,tempatPKL:'PT Uji'},s={id:'s',role:'siswa',aktif:true,instrukturUid:'i',angkatan:'2026'};let u=a,view;
 const data={users:[a,i,other,s],settings:{mulai:'2020-01-01',selesai:'2099-12-31',hariKerja:[0,1,2,3,4,5,6]},attendance:[]};const e=demoExpansion(()=>u,()=>data);const watch=()=>e.watch(v=>view=v);watch();
 await e.saveCompany({name:'PT Uji',state:'active'});await e.place({uid:'s',instructorUid:'i',companyId:view.companies[0].id});assert.equal(s.tempatPKL,'PT Uji');
 await e.createTask({uid:'s',title:'Uji',description:'Uji',due:'2026-12-10'});let id=view.tasks[0].id;u=s;watch();await assert.rejects(e.moveTask(id,'done'));await e.moveTask(id,'doing');await e.moveTask(id,'review');assert.equal(view.activityLog.length,0);u=other;watch();assert.equal(view.tasks.length,0);await assert.rejects(e.moveTask(id,'done'));u=i;watch();assert.equal(view.tasks.length,0);await assert.rejects(e.moveTask(id,'done'));u=a;watch();await e.moveTask(id,'done');assert.equal(view.tasks[0].state,'done');assert.equal(view.activityLog.length,6);
});
test('Excel generates real ZIP XLSX with formula-like input encoded as inline strings',()=>{
 const a=excelWorkbook([{name:'Uji',widths:[20,20],rows:[['A','B'],['=HYPERLINK("https://example.invalid")',10]]}]);assert.deepEqual([...a.slice(0,4)],[80,75,3,4]);const raw=new TextDecoder().decode(a);assert.match(raw,/xl\/worksheets\/sheet1.xml/);assert.match(raw,/t="inlineStr"/);assert.match(raw,/=HYPERLINK/);assert.doesNotMatch(raw,/<f>/);
});

test('V5.2 company template CRUD, scoped assignment, immutable columns and required results',async()=>{
 const a={id:'a',role:'admin',aktif:true},i={id:'i',role:'instruktur',aktif:true,tempatPKL:'PT A'},j={id:'j',role:'instruktur',aktif:true,tempatPKL:'PT B'},s={id:'s',role:'siswa',aktif:true,instrukturUid:'i',tempatPKL:'PT A'},b={id:'b',role:'siswa',aktif:true,instrukturUid:'j',tempatPKL:'PT B'};let u=a,view;
 const e=demoExpansion(()=>u,()=>({users:[a,i,j,s,b]}));const watch=()=>e.watch(v=>view=v);watch();
 await e.saveCompany({name:'PT A',state:'active'});const ca=view.companies.find(x=>x.name==='PT A').id;
 await e.saveCompany({name:'PT B',state:'active'});const cb=view.companies.find(x=>x.name==='PT B').id;
 await e.place({uid:'s',instructorUid:'i',companyId:ca});await e.place({uid:'b',instructorUid:'j',companyId:cb});
 const input={companyId:ca,division:'Sales Staff',name:'Contoh uji',columns:['Jumlah','Catatan'],state:'active'};
 await assert.rejects(e.saveTemplate({...input,columns:['A','a']}));await e.saveTemplate(input);const id=view.taskTemplates[0].id;
 u=j;watch();assert.equal(view.taskTemplates.length,0);await assert.rejects(e.createTask({uid:'b',templateId:id,title:'Uji',description:'Uji',due:'2026-12-20'}));
 u=i;watch();assert.equal(view.taskTemplates.length,1);await assert.rejects(e.saveTemplate(input));await assert.rejects(e.archiveTemplate(id));
 const task={uid:'s',title:'Uji',description:'Uji',due:'2026-12-20'};await assert.rejects(e.createTask(task));await e.createTask({...task,templateId:id});const tid=view.tasks[0].id;
 u=a;watch();await e.saveTemplate({...input,columns:['Kolom baru']},id);assert.deepEqual(view.tasks[0].columns,['Jumlah','Catatan']);await e.archiveTemplate(id);
 u=i;watch();await assert.rejects(e.createTask({...task,templateId:id}));u=s;watch();assert.equal(view.taskTemplates.length,0);await e.moveTask(tid,'doing');await assert.rejects(e.moveTask(tid,'review'));await assert.rejects(e.submitTaskResult(tid,['1','']));await e.submitTaskResult(tid,['12','Rekap']);assert.equal(view.tasks[0].state,'review');
 u=i;watch();await e.moveTask(tid,'doing','Perbaiki');u=s;watch();await e.submitTaskResult(tid,['13','Rekap revisi']);u=i;watch();await e.moveTask(tid,'done');assert.equal(view.tasks[0].state,'done');
});

import {salesPreset,encodeField,parseField,checklistProgress,resultInput,scopedValues} from '../public/expansion-core.js';
test('V5.3 preset uses 12 typed columns and validates checklist, date, dropdown, number',()=>{
 assert.equal(salesPreset.length,12);assert.equal(parseField(salesPreset[5]).options.length,7);
 const brief=['JAGOTPA','1','2026-10-01','Edukasi & Solusi','Instruksi','','Target','Semua Label','PIC','','','Sales'];
 assert.deepEqual(scopedValues(salesPreset,brief,'B'),brief);
 for(const [index,value] of [[1,'-1'],[2,'2026-02-30'],[3,'Palsu']]){const b=[...brief];b[index]=value;assert.throws(()=>scopedValues(salesPreset,b,'B'));}
 const answers=Array(12).fill('');answers[5]='1010101';answers[9]='Pertanyaan umum';answers[10]='Tidak ada';assert.deepEqual(resultInput(salesPreset,answers),answers);assert.deepEqual(checklistProgress({columns:salesPreset,answers}),{total:7,done:4,percent:57});
 answers[5]='111';assert.throws(()=>resultInput(salesPreset,answers));assert.throws(()=>encodeField({scope:'R',type:'select',label:'X',options:['a','a']}));
});
test('V5.3 company and division scope, draft, typed review, transfer and immutable brief',async()=>{
 const a={id:'a',role:'admin',aktif:true},i={id:'i',role:'instruktur',aktif:true,tempatPKL:'PT Cerebrum'},j={id:'j',role:'instruktur',aktif:true,tempatPKL:'PT Lain'},s={id:'s',role:'siswa',aktif:true,instrukturUid:'i',tempatPKL:'PT Cerebrum'},b={id:'b',role:'siswa',aktif:true,instrukturUid:'i',tempatPKL:'PT Cerebrum'},c={id:'c',role:'siswa',aktif:true,instrukturUid:'j',tempatPKL:'PT Lain'};let u=a,view;
 const e=demoExpansion(()=>u,()=>({users:[a,i,j,s,b,c]})),watch=()=>e.watch(v=>view=v);watch();
 await e.saveCompany({name:'PT Cerebrum'});const ca=view.companies[0].id;await e.saveCompany({name:'PT Lain'});const cb=view.companies.find(x=>x.name==='PT Lain').id;
 await e.place({uid:'s',instructorUid:'i',companyId:ca,division:'Sales Staff'});await e.place({uid:'b',instructorUid:'i',companyId:ca,division:'Admin Bimbel'});await e.place({uid:'c',instructorUid:'j',companyId:cb,division:'Teknik'});
 const input={companyId:ca,division:'Sales Staff',name:'Sales',columns:salesPreset};await e.saveTemplate(input);const id=view.taskTemplates[0].id;
 const brief=['JAGOTPA','1','2026-10-01','Edukasi & Solusi','Instruksi','','Target','Semua Label','PIC','','','Sales'];const task={uid:'s',templateId:id,title:'Tugas',description:'Uji',due:'2026-12-20',brief};
 u=i;watch();await assert.rejects(e.createTask({...task,uid:'b'}));await e.createTask(task);const tid=view.tasks[0].id;
 u=j;watch();assert.equal(view.taskTemplates.length,0);assert.equal(view.tasks.length,0);await assert.rejects(e.createTask({...task,uid:'c'}));
 u=s;watch();await e.moveTask(tid,'doing');const answers=Array(12).fill('');answers[5]='1000000';await e.submitTaskResult(tid,answers,true);assert.equal(view.tasks[0].state,'doing');assert.equal(view.tasks[0].answers[5],'1000000');assert.deepEqual(view.tasks[0].brief,brief);await assert.rejects(e.submitTaskResult(tid,answers));answers[9]='Topik';answers[10]='Kendala';await e.submitTaskResult(tid,answers);assert.equal(view.tasks[0].state,'review');
 u=i;watch();await e.moveTask(tid,'done');u=a;watch();await e.place({uid:'s',instructorUid:'j',companyId:cb,division:'Teknik'});u=j;watch();assert.equal(view.tasks.length,0);await assert.rejects(e.editTask(tid,{title:'X',description:'Y',due:'2026-12-20'}));
});
