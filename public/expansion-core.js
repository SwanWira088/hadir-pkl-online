// Pure functions: shared by demo, Firebase client and tests.
import { day, validDate, isWorkDate } from './core.js?v=4.0.0';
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
