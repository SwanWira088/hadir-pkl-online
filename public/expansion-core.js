// Pure functions: shared by demo, Firebase client and tests.
import { day, validDate, isWorkDate } from './core.js?v=5.3.0';
export const taskStates = ['todo','doing','review','done'];
export const stateLabels = {todo:'Belum dikerjakan',doing:'Dikerjakan',review:'Menunggu tinjauan',done:'Selesai',pending:'Menunggu',approved:'Disetujui',rejected:'Ditolak',active:'Aktif',inactive:'Nonaktif',placed:'Ditempatkan',created:'Dibuat',edited:'Diedit',archived:'Diarsipkan',restored:'Dipulihkan'};
export function cleanText(value,max,required=true){
  const text=String(value??'').trim();
  if(text.length>max||(required&&!text)) throw Error('Isi kolom sesuai batas karakter.');
  return text;
}
export function safeUid(value){if(typeof value!=='string'||! /^[A-Za-z0-9_-]{1,128}$/.test(value)) throw Error('UID tidak valid.'); return value;}
export function taskInput(v){if(!validDate(v.due))throw Error('Tenggat tidak valid.');return {uid:safeUid(v.uid),title:cleanText(v.title,120),description:cleanText(v.description,2000),due:v.due};}
export function leaveInput(v,cfg,today=day()){
  if(!['izin','sakit'].includes(v.kind)||!validDate(v.date)||v.date>today||!cfg||!isWorkDate(v.date,cfg))throw Error('Pilih hari kerja PKL hari ini atau sebelumnya.');
  return {date:v.date,kind:v.kind,reason:cleanText(v.reason,500)};
}
export function taskNext(state,role){return role==='siswa'?({todo:['doing'],doing:['review'],review:[],done:[]}[state]||[]):['admin','instruktur'].includes(role)&&state==='review'?['doing','done']:[];}
export function companyInput(v){return {name:cleanText(v.name,150),location:cleanText(v.location,250,false),state:v.state==='inactive'?'inactive':'active'};}
export function timeline(profile,cfg,today=day()){
  const valid=cfg&&validDate(cfg.mulai)&&validDate(cfg.selesai)&&cfg.mulai<=cfg.selesai;
  const span=valid?Math.round((Date.parse(cfg.selesai)-Date.parse(cfg.mulai))/86400000)+1:0;
  const elapsed=valid?Math.max(0,Math.min(span,Math.floor((Date.parse(today)-Date.parse(cfg.mulai))/86400000)+1)):0;
  return {percent:span?Math.round(elapsed/span*100):0,elapsed,span,steps:[['Registrasi profil',!!profile?.id],['Penempatan perusahaan',!!profile?.tempatPKL],['Penugasan instruktur',!!profile?.instrukturUid],['Periode dimulai',!!valid&&today>=cfg.mulai],['Periode kalender berakhir',!!valid&&today>cfg.selesai]]};
}
export function millis(v){return v?.toMillis?.()??(Date.parse(v)||0);}

// V5.3: schema strings preserve V5.3 snapshots; new fields use B/R|type|label|options.
export const businessTypes=['text','long','number','date','select','checklist','checkbox','link','table'];
export function parseField(raw){
 const parts=String(raw).split('|');
 if(!/^[BR]\|/.test(String(raw)))return {scope:'R',type:'long',label:cleanText(raw,80),options:[]};
 const [scope,type,label,...options]=parts;
 if(!['B','R'].includes(scope)||!businessTypes.includes(type)||!label||label.length>80||options.length>12||options.some(x=>!x||x.length>150)||new Set(options).size!==options.length||type==='select'&&options.some(o=>[scope,type,label].includes(o))||(['select','checklist'].includes(type)?options.length<1:options.length>0))throw Error('Format kolom tidak valid.');
 return {scope,type,label,options};
}
export function encodeField(f){const raw=[f.scope,f.type,cleanText(f.label,80),...(f.options||[]).map(x=>cleanText(x,150))].join('|');parseField(raw);return raw;}
export function isBusiness(columns){return columns.some(x=>/^[BR]\|/.test(x));}
export function templateInput(v){
 const columns=Array.isArray(v.columns)?v.columns.map(x=>cleanText(x,1400)):[];
 const business=isBusiness(columns),fields=columns.map(parseField);
 if(columns.length<1||columns.length>12||(!business&&columns.length>8)||new Set(fields.map(x=>x.label.toLowerCase())).size!==columns.length||!fields.some(x=>x.scope==='R')||business&&columns.some(x=>! /^[BR]\|/.test(x)))throw Error('Isi 1–12 kolom unik, minimal satu kolom hasil siswa.');
 return {companyId:safeUid(v.companyId),division:cleanText(v.division,100),name:cleanText(v.name,120),columns,state:v.state==='inactive'?'inactive':'active'};
}
export function eligibleTemplate(t,s,p){return !!(t&&s&&p&&t.state==='active'&&t.companyId===p.companyId&&t.companyName===s.tempatPKL&&p.companyName===s.tempatPKL&&p.instructorUid===s.instrukturUid&&(p.division?t.division===p.division:!isBusiness(t.columns)));}
export function validateValue(f,value,required=true){
 const v=cleanText(value,1000,required);if(!v)return v;
 if(f.type==='select'&&!f.options.includes(v)||f.type==='number'&&(!/^\d+(\.\d{1,4})?$/.test(v)||!Number.isFinite(Number(v)))||f.type==='date'&&!validDate(v)||f.type==='checkbox'&&!['0','1'].includes(v)||f.type==='checklist'&&(!/^[01]+$/.test(v)||v.length!==f.options.length)||f.type==='link'&&!/^https?:\/\/[^\s]+$/i.test(v))throw Error('Periksa kolom '+f.label+'.');
 return v;
}
export function scopedValues(columns,values,scope,required=true){
 if(!Array.isArray(values)||values.length!==columns.length)throw Error('Jumlah kolom tidak sesuai.');
 return columns.map((c,i)=>{const f=parseField(c);return f.scope===scope?validateValue(f,values[i],required):'';});
}
export function structuredTask(template,student,placement,company,user,brief){
 if(!eligibleTemplate(template,student,placement)||company?.state!=='active'||template.companyName!==company.name||user.role==='instruktur'&&user.tempatPKL!==company.name)throw Error('Template tidak aktif atau tidak sesuai perusahaan/divisi.');
 const columns=[...template.columns];return {templateId:safeUid(template.id),companyId:template.companyId,companyName:template.companyName,division:template.division,templateName:template.name,columns,answers:columns.map(()=>''),...(isBusiness(columns)?{brief:scopedValues(columns,brief,'B')}: {})};
}
export function resultInput(columns,answers,required=true){return scopedValues(columns,answers,'R',required);}
export function taskIsCurrent(t,p,u){return !t.templateId||!!(p&&p.companyId===t.companyId&&p.companyName===u.tempatPKL&&p.instructorUid===u.instrukturUid&&(!p.division?!isBusiness(t.columns):p.division===t.division));}
export function checklistProgress(t){let total=0,done=0;(t.columns||[]).forEach((c,i)=>{const f=parseField(c);if(f.scope==='R'&&f.type==='checklist'){total+=f.options.length;done+=(t.answers[i]||'').split('').filter(x=>x==='1').length;}});return {total,done,percent:total?Math.round(done/total*100):0};}
// Preset berdasarkan screenshot JAGOTPA Oktober; pilihan lain adalah usulan yang dapat diedit admin.
export const salesPreset=[
 ['B','text','Produk'],['B','number','Minggu'],['B','date','Tanggal'],['B','select','Fokus Hari','Edukasi & Solusi','Closing'],['B','long','Informasi Sales'],['R','checklist','Tugas Sales','Balas chat WA, IG, TikTok','Follow up semua chat yang masuk kemarin','Label pesan (Hot, Warm, Cold, lainnya sesuaikan)','Selalu memberikan pertanyaan kembali saat membalas pesan','Membuat interaksi ke grup','Balas grup','Kirim rekapan yang kumplit di bagian keterangan'],['B','long','Target Harian'],['B','select','Prioritas Leads','Semua Label','Hot','Warm','Cold'],['B','text','PIC'],['R','long','Pertanyaan / Topik Customer'],['R','long','Kendala Internal / Eksternal'],['B','text','Sales']
].map(([scope,type,label,...options])=>encodeField({scope,type,label,options}));
