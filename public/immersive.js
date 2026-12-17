// Presentation and interaction only. No database access, permissions or account changes.
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const node = (tag, cls, text) => { const el = document.createElement(tag); if(cls) el.className=cls; if(text) el.textContent=text; return el; };
let compact = false;
try { compact = localStorage.getItem('cp-rail-compact') === '1'; } catch {}
const initialized = new WeakSet();
const notices = new Map();
const toastHost = () => document.getElementById('toast');
export function raiseNotices(){
  const host=toastHost(); if(!host||!notices.size)return;
  try { if(host.matches(':popover-open'))host.hidePopover(); host.showPopover(); } catch { host.classList.add('toast-fallback'); }
}
function dismiss(el, immediate=false){
  clearTimeout(notices.get(el)); notices.delete(el);
  const remove=()=>{el.remove();const host=toastHost();if(!host.children.length){try{host.hidePopover();}catch{}host.classList.remove('toast-fallback');}};
  if(immediate||reduced())remove();else{el.classList.add('toast-leave');setTimeout(remove,230);}
}
export function clearNotices(){for(const el of [...notices.keys()])dismiss(el,true);toastHost()?.replaceChildren();try{toastHost().hidePopover();}catch{}}
export function notify(message,error=false){
  const host=toastHost();if(!host)return;
  while(notices.size>=3)dismiss(notices.keys().next().value,true);
  const card=node('article','floating-notice'+(error?' is-error':''));
  const mark=node('span','notice-mark',error?'!':'✓');mark.setAttribute('aria-hidden','true');
  const copy=node('div','notice-copy');copy.append(node('strong','',error?'Perlu perhatian':'Pemberitahuan'),node('p','',String(message)));copy.setAttribute('role',error?'alert':'status');
  const close=node('button','notice-close','×');close.type='button';close.setAttribute('aria-label','Tutup pemberitahuan');close.addEventListener('click',()=>dismiss(card));
  card.append(mark,copy,close);host.append(card);
  const schedule=()=>{if(card.classList.contains('toast-leave')||!card.isConnected)return;clearTimeout(notices.get(card));notices.set(card,setTimeout(()=>dismiss(card),error?10000:6500));};
  schedule();raiseNotices();card.addEventListener('pointerenter',()=>clearTimeout(notices.get(card)));card.addEventListener('pointerleave',schedule);card.addEventListener('focusin',()=>clearTimeout(notices.get(card)));card.addEventListener('focusout',schedule);
}
export function showWorkspaceLoading(root){
  root.setAttribute('aria-busy','true');
  const shell=node('div','workspace-loading');shell.setAttribute('role','status');
  const rail=node('aside','skeleton-rail');rail.setAttribute('aria-hidden','true');for(let i=0;i<8;i++)rail.append(node('i','skeleton-block'));
  const main=node('div','skeleton-main');main.append(node('strong','','Menyiapkan ruang kerja…'),node('p','muted','Memuat profil, jadwal dan data akun.'));
  const visual=node('div','skeleton-dashboard');visual.setAttribute('aria-hidden','true');for(let i=0;i<7;i++)visual.append(node('i','skeleton-block'));
  main.append(visual);shell.append(rail,main);root.replaceChildren(shell);
}
// Native touch scrolling plus mouse drag. No auto-advance; user controls the pace.
function carousel(box){
  if(initialized.has(box))return;initialized.add(box);
  const track=box.querySelector('[data-carousel-track]'), prev=box.querySelector('[data-carousel-prev]'),next=box.querySelector('[data-carousel-next]'),count=box.querySelector('[data-carousel-count]');
  if(!track)return;let drag=null,suppress=0;
  const items=()=>[...track.children];
  const max=()=>Math.max(0,track.scrollWidth-track.clientWidth);
  const positions=()=>items().map(x=>Math.min(max(),x.offsetLeft));
  const active=()=>positions().reduce((best,x,i,a)=>Math.abs(x-track.scrollLeft)<Math.abs(a[best]-track.scrollLeft)?i:best,0);
  const update=()=>{const i=active();if(prev)prev.disabled=track.scrollLeft<2;if(next)next.disabled=track.scrollLeft>=max()-2;if(count)count.textContent=`${String(i+1).padStart(2,'0')} / ${String(items().length).padStart(2,'0')}`;};
  const go=dir=>{const p=positions();const x=track.scrollLeft;const target=dir>0?p.find(v=>v>x+3):[...p].reverse().find(v=>v<x-3);track.scrollTo({left:target??(dir>0?max():0),behavior:reduced()?'instant':'smooth'});};
  prev?.addEventListener('click',()=>go(-1));next?.addEventListener('click',()=>go(1));track.addEventListener('scroll',update,{passive:true});
  track.addEventListener('keydown',e=>{if(e.target!==track||!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();go(e.key==='ArrowRight'?1:-1);});
  track.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse'||e.button!==0)return;drag={id:e.pointerId,x:e.clientX,scroll:track.scrollLeft,moved:false};});
  track.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;const dx=e.clientX-drag.x;if(!drag.moved&&Math.abs(dx)>6){drag.moved=true;track.setPointerCapture(e.pointerId);track.dataset.dragging='true';}if(drag.moved){e.preventDefault();track.scrollLeft=drag.scroll-dx;}});
  const finish=e=>{if(!drag||drag.id!==e.pointerId)return;const moved=drag.moved;drag=null;delete track.dataset.dragging;if(moved){suppress=performance.now()+400;if(track.hasPointerCapture(e.pointerId))track.releasePointerCapture(e.pointerId);const p=positions();track.scrollTo({left:p[active()]||0,behavior:reduced()?'instant':'smooth'});}};
  track.addEventListener('pointerup',finish);track.addEventListener('pointercancel',finish);track.addEventListener('lostpointercapture',finish);track.addEventListener('pointerleave',e=>{if(drag&&!drag.moved)finish(e);});
  track.addEventListener('click',e=>{if(e.detail&&performance.now()<suppress){e.preventDefault();e.stopPropagation();}},{capture:true});
  // The observer is released once the carousel leaves the DOM (no global listeners).
  const ro=new ResizeObserver(()=>{if(!box.isConnected){ro.disconnect();return;}update();});ro.observe(track);update();
}
export function enhanceLogin(root){root.querySelectorAll('[data-carousel]').forEach(carousel);}
const quick={admin:[['users','Kelola akun','Profil dan akses'],['report','Buka rekap','Laporan presensi'],['journal','Tinjau jurnal','Persetujuan kegiatan'],['work','Ruang kerja','Tugas dan perusahaan']],siswa:[['attendance','Presensi saya','Masuk dan pulang'],['journal','Jurnal saya','Catatan kegiatan'],['work','Tugas PKL','Pekerjaan hari ini'],['mentoring','Evaluasi','Arahan instruktur']],instruktur:[['work','Ruang tugas','Kelola pekerjaan'],['mentoring','Evaluasi siswa','Target dan penilaian'],['attendance','Presensi','Tinjau keterlambatan'],['journal','Jurnal siswa','Pantau kegiatan']],pembimbing:[['journal','Tinjau jurnal','Persetujuan kegiatan'],['report','Rekap binaan','Laporan kelas'],['attendance','Presensi','Pantau kehadiran'],['mentoring','Evaluasi','Catatan instruktur']]};
const roleLabel={admin:'Pusat kendali',siswa:'Ruang pribadi',instruktur:'Ruang perusahaan',pembimbing:'Ruang pembinaan'};
function quickDeck(role,icon,scroll){
  const box=node('section','quick-section');box.dataset.carousel='';box.setAttribute('aria-label','Akses cepat');
  const head=node('div','section-head');const title=node('div');title.append(node('span','section-kicker','SHORTCUTS'),node('h2','','Akses cepat'));const controls=node('div','carousel-controls');
  for(const [dir,label,arrow] of [['prev','Sebelumnya','←'],['next','Berikutnya','→']]){const b=node('button','',arrow);b.type='button';b.setAttribute('data-carousel-'+dir,'');b.setAttribute('aria-label',label);controls.append(b);}head.append(title,controls);
  const track=node('div','quick-deck');track.dataset.carouselTrack='';track.tabIndex=0;track.setAttribute('aria-label','Geser akses cepat');
  for(const [id,label,sub] of quick[role]||[]){const b=node('button','quick-card');b.type='button';b.dataset.act='nav:'+id;const symbol=node('span','quick-symbol');symbol.innerHTML=icon(id);const copy=node('span','quick-copy');copy.append(node('strong','',label),node('small','',sub));b.append(symbol,copy,node('span','quick-arrow','↗'));track.append(b);}
  box.append(head,track);return {box,track,scroll};
}
function dashboard(page,role,icon,scroll){
  const heading=page.querySelector(':scope > .heading');if(heading){heading.classList.add('dashboard-heading');heading.prepend(node('span','dashboard-index',roleLabel[role]||'Ruang kerja'));}
  const original=[...page.children].filter(el=>el!==heading);const deck=quickDeck(role,icon,scroll);
  const grid=node('div','dashboard-grid dashboard-'+role);
  const slot=(el,cls)=>{if(el){el.classList.add(cls);grid.append(el);}};
  if(role==='admin'){
    const [stats,rate,pair,journal]=original;slot(stats,'dash-stats');slot(pair?.children[0],'dash-chart');slot(rate,'dash-rate');slot(pair?.children[0],'dash-checkin');slot(journal,'dash-journal');
  }else if(role==='siswa'){
    const pair=original.find(x=>x.classList.contains('two'));const attendance=pair?.children[0];const schedule=pair?.children[1];slot(attendance,'dash-attendance');slot(schedule,'dash-schedule');grid.append(deck.box);slot(original.find(x=>x.classList.contains('reminder')),'dash-reminder');slot(original.find(x=>x.classList.contains('stat-ledger')),'dash-stats');slot(original.find(x=>x.classList.contains('rate-card')),'dash-rate');slot(original.find(x=>x.classList.contains('card')&&!x.classList.contains('rate-card')&&!x.classList.contains('reminder')),'dash-history');
  }else if(role==='instruktur'){
    slot(original[0],'dash-team');slot(original[1],'dash-stats');slot(original[2],'dash-roster');
  }else if(role==='pembimbing'){
    slot(original[0],'dash-school');slot(original[2],'dash-rate');slot(original[1],'dash-groups');
  }
  // Preserve any new/unknown content rather than silently dropping it.
  for(const el of original)if(el.parentElement===page){if(el.classList.contains('two')&&!el.children.length)el.remove();else slot(el,'dash-extra');}
  if(role==='siswa')page.append(grid);else page.append(deck.box,grid);carousel(deck.box);deck.track.scrollLeft=scroll;
}
export function enhanceWorkspace(root,{role,view,icon,deckScroll=0}){
  const layout=root.querySelector('.layout'),page=root.querySelector('.page');if(!layout||!page)return;
  const toggle=layout.querySelector('[data-rail-toggle]');const apply=()=>{layout.classList.toggle('rail-compact',compact);if(toggle){toggle.textContent=compact?'›':'‹';toggle.setAttribute('aria-expanded',String(!compact));toggle.setAttribute('aria-label',compact?'Perluas sidebar':'Ringkas sidebar');}};
  if(!initialized.has(layout)){initialized.add(layout);toggle?.addEventListener('click',()=>{compact=!compact;try{localStorage.setItem('cp-rail-compact',compact?'1':'0');}catch{}apply();});}apply();
  if(view==='home')dashboard(page,role,icon,deckScroll);
  else {
    const heading=page.querySelector(':scope > .heading');if(heading)heading.classList.add('module-heading');
    if(view==='journal'||view==='mentoring'){
      const cards=[...page.querySelectorAll(view==='journal'?':scope > article.card':':scope > article.evaluation')];
      if(cards.length){const grid=node('div','module-card-grid');cards[0].before(grid);grid.append(...cards);}
    }
    if(view==='users'){
      const summary=page.querySelector(':scope > .directory-intro'),backend=page.querySelector(':scope > .backend-status');
      if(summary&&backend){const band=node('div','directory-band');backend.before(band);band.append(summary,backend);}
    }
    if(view==='settings'){
      const cards=[...page.querySelectorAll(':scope > .card')];if(cards.length===2){const grid=node('div','settings-grid');cards[0].before(grid);grid.append(...cards);}
    }
  }
}
