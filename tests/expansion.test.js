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
 await e.createTask({uid:'s',title:'Uji',description:'Uji',due:'2026-12-10'});let id=view.tasks[0].id;u=s;watch();await assert.rejects(e.moveTask(id,'done'));await e.moveTask(id,'doing');await e.moveTask(id,'review');assert.equal(view.activityLog.length,0);u=other;watch();assert.equal(view.tasks.length,0);await assert.rejects(e.moveTask(id,'done'));u=i;watch();await e.moveTask(id,'done');u=a;watch();assert.equal(view.tasks[0].state,'done');assert.equal(view.activityLog.length,6);
});
test('Excel generates real ZIP XLSX with formula-like input encoded as inline strings',()=>{
 const a=excelWorkbook([{name:'Uji',widths:[20,20],rows:[['A','B'],['=HYPERLINK("https://example.invalid")',10]]}]);assert.deepEqual([...a.slice(0,4)],[80,75,3,4]);const raw=new TextDecoder().decode(a);assert.match(raw,/xl\/worksheets\/sheet1.xml/);assert.match(raw,/t="inlineStr"/);assert.match(raw,/=HYPERLINK/);assert.doesNotMatch(raw,/<f>/);
});
