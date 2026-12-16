// Presentation only: no event handlers, disabled changes, or data writes.
const paths={login:'M10 17l5-5-5-5M15 12H3M15 3h6v18h-6',arrival:'M3 12h12m-5-5 5 5-5 5M17 3h4v18h-4',departure:'M9 12h12m-5-5 5 5-5 5M7 3H3v18h4',request:'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',save:'M5 12l4 4L19 6',accept:'M5 12l4 4L19 6',reject:'M6 6l12 12M18 6 6 18',delete:'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6m4-6v6',cancel:'M6 6l12 12M18 6 6 18',detail:'M5 12h14m-6-6 6 6-6 6',export:'M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4',edit:'M4 20l4-1L20 7l-4-4L4 15zM13 6l4 4',add:'M12 5v14M5 12h14',refresh:'M20 8a8 8 0 1 0 0 8M20 3v5h-5',logout:'M10 3H4v18h6m4-14 5 5-5 5M9 12h10'};
export function classifyAction(action='',label='',form='',type='',classes=''){
 const a=action.toLowerCase(), t=label.trim().toLowerCase();
 if(a==='checkin')return 'arrival';if(a==='checkout')return 'departure';if(a==='late-checkin'||a.startsWith('x-leave')||t.startsWith('ajukan'))return 'request';
 if(/hapus|arsipkan/.test(t)||/archive|delete|hideu/.test(a)||classes.includes('danger')&&!/keluar/.test(t))return 'delete';
 if(/^tolak/.test(t))return 'reject';if(/^setujui$|^terima$/.test(t))return 'accept';
 if(/logout/.test(a))return 'logout';if(a.startsWith('login:')||form==='login-form')return 'login';
 if(a==='close'||/^(batal|tutup|kembali)$/.test(t))return 'cancel';
 if(/^(pdf|print|xlsx|csv|backup|x-export)/.test(a)||/^(unduh|ekspor|cetak)/.test(t))return 'export';
 if(a.startsWith('x-tab:')||/^(filter|cari)$/.test(t))return 'filter';
 if(/reload|more/.test(a)||/^muat/.test(t))return 'refresh';
 if(/^(edit|evaluate|admin-photo|x-edit)/.test(a)||/^(edit|ubah|isi)/.test(t))return 'edit';
 if(/^[+＋]|^daftar profil|^tulis jurnal/.test(t)||/^(newj|newu)$/.test(a))return 'add';
 if(type==='submit'||/^simpan/.test(t))return 'save';
 if(/^(nav:|viewu:|review:|late-review:|x-go:)/.test(a)||/^(lihat|buka|tinjau)/.test(t))return 'detail';
 return 'default';
}
function decorate(b){const label=b.textContent.trim(),kind=classifyAction(b.dataset.act||'',label,b.form?.id||'',b.type,b.className);if(b.dataset.cpKind===kind)return;b.dataset.cpKind=kind;b.querySelector(':scope > .cp-action-icon')?.remove();if(!paths[kind]||!label||b.querySelector('svg,i,img'))return;const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');svg.classList.add('cp-action-icon');const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',paths[kind]);svg.append(path);b.prepend(svg);}
if(typeof document!=='undefined'){const scan=()=>document.querySelectorAll('button.btn').forEach(decorate);let queued=false;const queue=()=>{if(queued)return;queued=true;queueMicrotask(()=>{queued=false;scan()})};scan();new MutationObserver(queue).observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['data-act','class']});}
