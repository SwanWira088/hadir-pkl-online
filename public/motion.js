// CerePresence V8.1 — Motion System. Presentation only; no auth, Firebase, or business writes.
const cpRoot = document.querySelector('#app');
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
const durations = {enter: 580, micro: 280, swipe: 310};
const motionEase = 'cubic-bezier(.2,.82,.18,1)';
const animatedNodes = new WeakSet();
const running = new Set();
let revealObserver = null, scanFrame = 0, lastPage = null, lastKey = '', latestNav = null;
const live = (el) => Boolean(el?.isConnected);
function animate(el, frames, options={}) {
  if (!live(el) || reduce.matches || typeof el.animate!=='function') return null;
  try {
    const a = el.animate(frames, {...options, fill:'none'});
    running.add(a);
    const done = () => running.delete(a);
    a.addEventListener('finish', done, {once:true});
    a.addEventListener('cancel', done, {once:true});
    return a;
  } catch {return null;}
}
function enter(el, i) {
  if (animatedNodes.has(el) || !live(el)) return;
  animatedNodes.add(el);
  if (reduce.matches) return;
  animate(el, [
    {opacity:.38, transform:'translate3d(0,18px,0) scale(.986)', filter:'blur(2px)'},
    {opacity:1, transform:'translate3d(0,0,0) scale(1)', filter:'blur(0)'}
  ], {duration:durations.enter,delay:Math.min(i,7)*36,easing:motionEase});
  if (el.classList.contains('journey-ring') || el.querySelector('.journey-ring')) {
    const ring=el.classList.contains('journey-ring')?el:el.querySelector('.journey-ring');
    if (ring) animate(ring,[{transform:'scale(.90)'},{transform:'scale(1)'}],{duration:760,easing:motionEase});
  }
  for (const bar of el.querySelectorAll('.bar')) {
    animate(bar,[{transform:'scaleY(.18)',transformOrigin:'bottom'},{transform:'scaleY(1)',transformOrigin:'bottom'}],
      {duration:620,easing:motionEase});
  }
}
function scan() {
  scanFrame=0;
  if (!cpRoot) return;
  const page=cpRoot.querySelector('.page,.signature-stage');
  if (!page) return;
  const key=page.classList.contains('signature-stage')?'login':page.dataset.page || 'workspace';
  if (lastPage!==page || lastKey!==key) {
    revealObserver?.disconnect();
    revealObserver=null;
    lastPage=page;lastKey=key;
    if (!reduce.matches && 'IntersectionObserver' in window) {
      revealObserver=new IntersectionObserver(entries=>{
        for(const e of entries) if(e.isIntersecting){
          revealObserver?.unobserve(e.target);
          enter(e.target,0);
        }
      },{threshold:.06,rootMargin:'0px 0px 35px 0px'});
    }
  }
  const nodes=page.classList.contains('signature-stage')?
    [...page.querySelectorAll('.signature-story,.login-top,.login-theme,.login-card,.login-install,.login-foot,.story-art,.story-carousel')]:
    [...page.querySelectorAll(
      ':scope > .heading,:scope > .dashboard-grid,:scope > .quick-section,:scope > .card,'+
      ':scope > .x-heading,:scope > .x-tabs,:scope > .filter,:scope > .two,'+
      '.attendance-panel,.quick-card,.stat,.x-task,.x-lane,.x-row,.theme-option,'+
      '.profile-cover,.profile-grid,.x-timeline li,.account-row,.directory-intro'
    )];
  let stagger=0;
  for(const el of nodes.slice(0,90)){
    if(animatedNodes.has(el))continue;
    const r=el.getBoundingClientRect();
    if(r.width===0||r.height===0)continue;
    if(r.bottom>=-50 && r.top<=innerHeight+60) enter(el,stagger++);
    else revealObserver?.observe(el);
  }
}
function queueScan(){if(!scanFrame)scanFrame=requestAnimationFrame(scan);}
if(cpRoot){
  new MutationObserver(queueScan).observe(cpRoot,{
    childList:true,subtree:true,attributes:true,attributeFilter:['data-page','aria-current']
  });
  queueScan();
}
// Consistent physical feedback for mouse, keyboard and touch; does not suppress clicks.
const tactileSelector='button,a[href],summary,[role="button"],.theme-option,.quick-card,.account-row[data-act],.x-task[data-act]';
let pressing=null;
function clearPress(){
  if(!pressing)return;
  pressing.el.classList.remove('cp-down');
  pressing=null;
}
document.addEventListener('pointerdown',e=>{
  if(e.button!==0||!e.isPrimary)return;
  const el=e.target.closest?.(tactileSelector);
  if(!el||el.matches(':disabled,[aria-disabled=true]'))return;
  clearPress();pressing={el,id:e.pointerId};
  el.classList.add('cp-down');
  if(reduce.matches) return;
  const r=el.getBoundingClientRect();
  if(r.width===0||r.height===0)return;
  el.querySelector(':scope > .cp-ink')?.remove();
  const d=Math.max(r.width,r.height)*1.6;
  const x=e.clientX-r.left,y=e.clientY-r.top;
  const ink=document.createElement('span');
  ink.className='cp-ink';ink.setAttribute('aria-hidden','true');
  Object.assign(ink.style,{width:`${d}px`,height:`${d}px`,left:`${x-d/2}px`,top:`${y-d/2}px`});
  el.append(ink);
  const a=animate(ink,[{opacity:.28,transform:'scale(.06)'},{opacity:0,transform:'scale(1)'}],
    {duration:560,easing:'cubic-bezier(.15,.75,.2,1)'});
  if(a){a.addEventListener('finish',()=>ink.remove(),{once:true});a.addEventListener('cancel',()=>ink.remove(),{once:true});}
  else ink.remove();
},{capture:true,passive:true});
for(const name of ['pointerup','pointercancel','dragstart','blur']) window.addEventListener(name,clearPress,{capture:true,passive:true});
document.addEventListener('keydown',e=>{
  if(!['Enter',' '].includes(e.key)||e.repeat)return;
  const b=e.target.closest?.(tactileSelector);
  if(!b)return;
  animate(b,[{transform:'scale(.966)'},{transform:'scale(1)'}],{duration:220,easing:motionEase});
},{capture:true});
// Contextual pop/expand feedback for built-in dropdowns, tabs, and dialogs.
document.addEventListener('change',e=>{
  if(e.target.matches('select,input[type=radio],input[type=checkbox]')){
    const wrap=e.target.closest('.field,.theme-option,.filter-pair,.form-grid,label')||e.target;
    animate(wrap,[{transform:'scale(.989)'},{transform:'scale(1)'}],{duration:230,easing:motionEase});
  }
},{capture:true});
const modal=document.querySelector('#modal');
if(modal){
  new MutationObserver(()=>{
    if(modal.open)animate(modal,
      [{opacity:.35,transform:'translate3d(0,22px,0) scale(.96)'},
       {opacity:1,transform:'none'}],{duration:420,easing:motionEase});
  }).observe(modal,{attributes:true,attributeFilter:['open']});
}
document.addEventListener('click',e=>{
  const b=e.target.closest?.('.nav [data-act^="nav:"],.bottom-nav [data-act^="nav:"]');
  if(!b || reduce.matches)return;
  latestNav=b;
  animate(b,[{filter:'brightness(1.14)'},{filter:'brightness(1)'}],{duration:330,easing:motionEase});
},true);
// Dashboard gestures: mouse drag or horizontal touch swipe from content/card whitespace.
// Excludes controls, text selection, forms, tables and already-scrollable components.
const blockSwipe='button,a,input,textarea,select,label,summary,[contenteditable],'+
  '.table-wrap,.quick-deck,[data-carousel],[data-carousel-track],.x-tabs,.x-kanban,'+
  '.bottom-nav,.nav,.calendar-grid,.x-timeline,.actions,dialog,[role=slider]';
let drag=null, hint=null;
function canSwipe(e){
  if(!e.isPrimary||e.button!==0||!cpRoot?.querySelector('.layout'))return false;
  if(document.querySelector('dialog[open]')||e.target.closest(blockSwipe))return false;
  if(e.target.closest('.masthead,.workspace-navigation,.bottom-nav,.toast-stack'))return false;
  if(!e.target.closest('.content .page'))return false;
  if(window.getSelection()?.toString())return false;
  return true;
}
function menuButtons(){
  const navigation=cpRoot?.querySelector('.workspace-navigation .nav')||cpRoot?.querySelector('.bottom-nav');
  return [...(navigation?.querySelectorAll('button[data-act^="nav:"]')||[])].filter(b=>!b.disabled);
}
function changeTarget(direction){
  const list=menuButtons();
  const n=list.findIndex(b=>b.getAttribute('aria-current')==='page');
  if(n<0)return null;
  // Drag left goes forward; drag right goes back.
  return list[n+(direction<0?1:-1)]||null;
}
function cue(){
  if(hint)return hint;
  hint=document.createElement('div');hint.className='cp-swipe-hint';hint.setAttribute('aria-hidden','true');
  document.body.append(hint);return hint;
}
function endSwipe(commit){
  if(!drag)return;
  const d=drag;drag=null;
  const page=d.page;
  const delta=d.dx,dy=d.dy;
  const chosen=changeTarget(delta);
  const threshold=Math.min(100,innerWidth*.20);
  const good=commit&&d.engaged&&Math.abs(delta)>=threshold&&Math.abs(delta)>Math.abs(dy)*1.25&&chosen;
  if(live(page)){
    page.classList.remove('cp-swiping');
    page.style.removeProperty('--cp-swipe');
    if(!reduce.matches)animate(page,
      [{transform:`translate3d(${Math.max(-42,Math.min(42,delta*.16))}px,0,0)`},
       {transform:'none'}],{duration:durations.swipe,easing:motionEase});
  }
  cue().classList.remove('visible');
  if(good)chosen.click();
}
document.addEventListener('pointerdown',e=>{
  if(!canSwipe(e))return;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0,engaged:false,page:e.target.closest('.page')};
},{capture:true,passive:true});
document.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  drag.dx=e.clientX-drag.x;drag.dy=e.clientY-drag.y;
  if(!drag.engaged){
    if(Math.abs(drag.dy)>12&&Math.abs(drag.dy)>=Math.abs(drag.dx)) {endSwipe(false);return;}
    if(Math.abs(drag.dx)<13||Math.abs(drag.dx)<Math.abs(drag.dy)*1.35)return;
    drag.engaged=true;
    if(window.getSelection()?.rangeCount)window.getSelection().removeAllRanges();
    drag.page.classList.add('cp-swiping');
  }
  const target=changeTarget(drag.dx);
  const shift=Math.max(-40,Math.min(40,drag.dx*.17));
  drag.page.style.setProperty('--cp-swipe',`${shift}px`);
  const el=cue();el.textContent=target?
    `${drag.dx<0?'→':'←'} ${target.textContent.trim().replace(/\s+/g,' ').slice(0,36)}`:
    'Batas menu';
  el.classList.add('visible');
},{capture:true,passive:true});
document.addEventListener('pointerup',e=>{if(drag?.id===e.pointerId)endSwipe(true);},{capture:true,passive:true});
document.addEventListener('pointercancel',e=>{if(drag?.id===e.pointerId)endSwipe(false);},{capture:true,passive:true});
document.addEventListener('keydown',e=>{
  if(!e.altKey||!['ArrowLeft','ArrowRight'].includes(e.key)||e.target.closest('input,textarea,select,[contenteditable]'))return;
  if(document.querySelector('dialog[open]'))return;
  const target=changeTarget(e.key==='ArrowRight'?-1:1);
  if(target){e.preventDefault();target.click();}
});
// Subtle decorative particles. Fixed positions/drift, never follows the mouse.
let particleFrame=0,particleHost=null,particleCtx=null,particleNodes=[],particleLast=0,particleSize={w:0,h:0},particleRO=null;
function setupParticles(){
  const host=cpRoot?.querySelector('.signature-story')||cpRoot?.querySelector('.content');
  if(!host)return;
  if(host===particleHost)return;
  particleFrame&&cancelAnimationFrame(particleFrame);particleFrame=0;
  particleRO?.disconnect();particleRO=null;
  particleHost?.querySelector('.cp-ambient-canvas')?.remove();
  particleHost=host;particleCtx=null;
  const canvas=document.createElement('canvas');
  canvas.className='cp-ambient-canvas';canvas.setAttribute('aria-hidden','true');
  host.prepend(canvas);particleCtx=canvas.getContext('2d');
  particleNodes=Array.from({length:host.classList.contains('content')?19:27},(_,i)=>({
    x:((i*53+11)%97)/100,y:((i*31+17)%89)/100,
    radius:1+(i%4)*.5,speed:.000003+(i%5)*.000001,
    phase:i*1.37
  }));
  const resize=()=>{
    if(!live(canvas))return;
    const dpr=Math.min(devicePixelRatio||1,2),r=host.getBoundingClientRect();
    particleSize={w:Math.max(1,r.width),h:host.classList.contains('content')?Math.min(500,Math.max(350,r.height)):Math.max(300,r.height)};
    canvas.width=Math.round(particleSize.w*dpr);canvas.height=Math.round(particleSize.h*dpr);
    canvas.style.width=`${particleSize.w}px`;canvas.style.height=`${particleSize.h}px`;
    particleCtx.setTransform(dpr,0,0,dpr,0,0);
  };
  resize();
  const ro=new ResizeObserver(()=>{if(live(canvas))resize();else ro.disconnect()});
  particleRO=ro;ro.observe(host);
  const draw=t=>{
    if(!live(canvas)||particleHost!==host){ro.disconnect();return;}
    particleFrame=requestAnimationFrame(draw);
    if(document.hidden||t-particleLast<45)return;
    particleLast=t;
    particleCtx.clearRect(0,0,particleSize.w,particleSize.h);
    const col=getComputedStyle(host).getPropertyValue('--brand').trim()||'#79243e';
    particleCtx.fillStyle=col;
    particleNodes.forEach((n,i)=>{
      const y=(n.y*particleSize.h+Math.sin(t*n.speed+n.phase)*23);
      const x=(n.x*particleSize.w+Math.cos(t*n.speed*.8+n.phase)*18);
      particleCtx.globalAlpha=.09+(i%4)*.028;
      particleCtx.beginPath();particleCtx.arc(x,y,n.radius,0,Math.PI*2);particleCtx.fill();
    });
    particleCtx.globalAlpha=1;
    if(reduce.matches){cancelAnimationFrame(particleFrame);particleFrame=0;}
  };
  particleFrame=requestAnimationFrame(draw);
}
function queueParticles(){requestAnimationFrame(setupParticles)}
if(cpRoot)new MutationObserver(queueParticles).observe(cpRoot,{childList:true,subtree:false});
queueParticles();
reduce.addEventListener('change',()=>{
  if(reduce.matches){
    revealObserver?.disconnect();
    for(const a of running)a.cancel();
    endSwipe(false);
    particleFrame&&cancelAnimationFrame(particleFrame);particleFrame=0;
  }else{queueScan();queueParticles();}
});
