// V7.2: local native motion. No CDN, scroll hijacking, event cancellation or data writes.
const root=document.querySelector('#app');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const fine=matchMedia('(hover: hover) and (pointer: fine)');
const active=new Set();
let pageRef, pageKey, pending=0, observer, spotFrame=0, spotTarget, spotEvent;
const animate=(el,frames,options)=>{
  if(reduced.matches||!el?.isConnected||typeof el.animate!=='function')return null;
  const a=el.animate(frames,options);active.add(a);
  const clean=()=>active.delete(a);a.addEventListener('finish',clean,{once:true});a.addEventListener('cancel',clean,{once:true});return a;
};
function reset(){observer?.disconnect();observer=null;for(const a of [...active])a.cancel();active.clear();document.querySelectorAll('.cp-ink').forEach(x=>x.remove());}
const easing='cubic-bezier(.16,1,.3,1)';
function reveal(el,i=0){
  if(!el.isConnected)return;
  animate(el,[{opacity:.65,transform:'translateY(10px)'},{opacity:1,transform:'none'}],{duration:420,delay:Math.min(i,6)*35,easing,fill:'none'});
  for(const [j,bar] of [...el.querySelectorAll('.bar')].entries())animate(bar,[{transform:'scaleY(.15)',transformOrigin:'bottom'},{transform:'scaleY(1)',transformOrigin:'bottom'}],{duration:580,delay:Math.min(j,8)*30,easing,fill:'none'});
}
function scan(){
  pending=0;
  const page=root.querySelector('.page,.signature-stage');
  const key=page?.dataset.page||'login';
  if(page===pageRef&&key===pageKey)return; // Do not replay motion on realtime data refreshes.
  reset();pageRef=page;pageKey=key;
  if(!page||reduced.matches)return;
  const candidates=page.matches('.signature-stage')?[...page.querySelectorAll('.signature-story,.login-top,.login-card,.login-foot')]:[...page.querySelectorAll('.heading,.quick-section,.card,.stat,.x-heading,.x-tabs,.x-task,.account-row,.directory-intro,.filter,.x-row')].filter(el=>!el.parentElement.closest('.card,.stat,.x-task,.account-row,.directory-intro,.filter,.x-row'));
  let index=0;
  if('IntersectionObserver' in window)observer=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){observer?.unobserve(e.target);reveal(e.target);}}, {threshold:.08});
  for(const el of candidates.slice(0,50)){
    const r=el.getBoundingClientRect();
    if(r.bottom>0&&r.top<innerHeight)reveal(el,index++);else observer?.observe(el);
  }
}
function queue(){if(!pending)pending=requestAnimationFrame(scan);}
new MutationObserver(queue).observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['data-page']});queue();
// Pointer ink starts at the contact point. No interference with native click or drag.
const buttons='button:is(.btn,.link,.help-link,.sidebar-theme,.rail-toggle,.quick-card,.notice-close,.password-toggle),.nav button,.bottom-nav button,.carousel-controls button,.x-tabs button,.bw-tools button';
document.addEventListener('pointerdown',e=>{
  if(reduced.matches||e.button!==0||!e.isPrimary)return;
  const b=e.target.closest?.(buttons);if(!b||b.disabled||b.getAttribute('aria-disabled')==='true')return;
  const r=b.getBoundingClientRect();if(!r.width||!r.height)return;
  b.querySelectorAll(':scope > .cp-ink').forEach(x=>x.remove());
  const ink=document.createElement('span');ink.className='cp-ink';ink.setAttribute('aria-hidden','true');
  const size=Math.max(r.width,r.height)*2.4;
  Object.assign(ink.style,{width:`${size}px`,height:`${size}px`,left:`${e.clientX-r.left-size/2}px`,top:`${e.clientY-r.top-size/2}px`});
  b.append(ink);
  const a=animate(ink,[{opacity:.17,transform:'scale(.03)'},{opacity:0,transform:'scale(1)'}],{duration:470,easing:'ease-out'});
  if(a){a.addEventListener('finish',()=>ink.remove(),{once:true});a.addEventListener('cancel',()=>ink.remove(),{once:true});}else ink.remove();
},{passive:true});
// Desktop pointer spotlight is decorative only; update at most once per frame.
const spots='.story-art,.stat,.card:not(.attendance-panel):not(.school-overview),.x-task,.account-row';
function clearSpot(){if(spotTarget){spotTarget.style.removeProperty('--spot-x');spotTarget.style.removeProperty('--spot-y');spotTarget=null;}spotEvent=null;}
document.addEventListener('pointermove',e=>{
  if(reduced.matches||!fine.matches||e.pointerType!=='mouse')return;
  const target=e.target.closest?.(spots);if(target!==spotTarget){clearSpot();spotTarget=target;}
  if(!target)return;spotEvent={x:e.clientX,y:e.clientY};
  if(!spotFrame)spotFrame=requestAnimationFrame(()=>{spotFrame=0;if(!spotTarget?.isConnected||!spotEvent)return;const r=spotTarget.getBoundingClientRect();if(!r.width||!r.height)return;spotTarget.style.setProperty('--spot-x',`${Math.max(0,Math.min(100,(spotEvent.x-r.left)/r.width*100))}%`);spotTarget.style.setProperty('--spot-y',`${Math.max(0,Math.min(100,(spotEvent.y-r.top)/r.height*100))}%`);});
},{passive:true});
document.addEventListener('pointerout',e=>{if(spotTarget&&(!(e.relatedTarget instanceof Node)||!spotTarget.contains(e.relatedTarget)))clearSpot();},{passive:true});
reduced.addEventListener('change',()=>{if(reduced.matches){reset();clearSpot();}});
fine.addEventListener('change',()=>{if(!fine.matches)clearSpot();});

// A visual progress line mirrors the existing carousel's actual scroll position.
function carouselProgress(track){
  const box=track.closest('[data-carousel]');if(!box)return;
  const n=track.children.length;if(!n)return;const max=track.scrollWidth-track.clientWidth;
  const fraction=max>0?Math.max(0,Math.min(1,track.scrollLeft/max)):0;
  box.style.setProperty('--carousel-progress',`${(1+(n-1)*fraction)/n*100}%`);
}
document.addEventListener('scroll',e=>{if(e.target.matches?.('[data-carousel-track]'))carouselProgress(e.target);},{capture:true,passive:true});
