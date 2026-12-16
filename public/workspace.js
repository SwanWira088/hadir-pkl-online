// Layout helpers. The editable templates live in index.html.
import { esc } from './core.js?v=7.0.0';

export function fillTemplate(id, slots = {}) {
  const fragment = document.getElementById(id).content.cloneNode(true);
  for (const node of fragment.querySelectorAll('[data-slot]')) {
    const value = slots[node.dataset.slot];
    if (value !== undefined) node.innerHTML = value;
  }
  return fragment;
}

export function templateMarkup(id) {
  return document.getElementById(id).innerHTML;
}

export function typewriter(node) {
  if (!node || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const phrase = node.textContent;
  if (!phrase) return;
  node.setAttribute('aria-label', phrase);
  node.textContent = '';
  let index = 0;
  const interval = setInterval(() => {
    if (!node.isConnected) return clearInterval(interval);
    node.textContent = phrase.slice(0, ++index);
    if (index >= phrase.length) clearInterval(interval);
  }, 135);
}

export function evaluationCard(note, name, editButton = '') {
  return `<article class="card evaluation">
    <div class="card-head"><div><p class="eyebrow">EVALUASI BULANAN</p><h2>${esc(name)}</h2></div>${editButton}</div>
    ${note ? `<div class="score-line"><strong>${esc(note.score)}</strong><span>/ 100 · ${esc(note.month)}</span></div>
    <div class="rate-track"><span style="width:${Math.max(0, Math.min(100, Number(note.score) || 0))}%"></span></div>
    <h3 class="spaced">Target pembinaan</h3><p class="journal-text">${esc(note.target)}</p>
    <h3>Evaluasi dan saran</h3><p class="journal-text">${esc(note.feedback)}</p>
    <p class="note">Instruktur: ${esc(note.instructorName || '—')}</p>` : '<p class="muted">Belum ada evaluasi untuk periode ini.</p>'}
  </article>`;
}

// Ordinary forms do not retain drafts. Browser autofill can override this hint.
export function prepareForms(container) {
    for (const form of container.querySelectorAll('form:not(#login-form)')) form.autocomplete = 'off';
    for (const input of container.querySelectorAll('input, textarea')) {
        if (input.closest('#login-form')) continue;
        if (['text', 'search', 'email', 'password', 'number', 'textarea'].includes(input.type)) input.autocomplete = 'off';
    }
}

// Desktop uses standard accessible buttons; only the mobile dock uses pointer gestures.
const rails = new Map();
const selector = 'button[data-act^="nav:"]';
export function bindSlidingNav(root, navigate) {
  for (const [bar, controller] of rails) {
    if (!root.contains(bar)) { controller.destroy(); rails.delete(bar); }
  }
  for (const bar of root.querySelectorAll('.nav, .bottom-nav')) {
    if (!rails.has(bar)) rails.set(bar, bar.classList.contains('bottom-nav') ? createRail(bar, navigate) : createSidebar(bar));
    rails.get(bar).sync();
  }
}
function createSidebar(bar) {
  const events = new AbortController();
  let lastActive = null;
  const buttons = () => [...bar.querySelectorAll(selector)].filter(b => !b.disabled);
  function reveal(b) {
    if (!b || !bar.clientHeight) return;
    if (b.offsetTop < bar.scrollTop) bar.scrollTop = b.offsetTop;
    else if (b.offsetTop + b.offsetHeight > bar.scrollTop + bar.clientHeight) bar.scrollTop = b.offsetTop + b.offsetHeight - bar.clientHeight;
  }
  function sync() {
    const active = buttons().find(b => b.hasAttribute('aria-current'));
    if (active && active !== lastActive && bar.clientHeight) { reveal(active); lastActive = active; }
  }
  bar.addEventListener('keydown', e => {
    const b = e.target.closest(selector);
    if (!b || !['ArrowUp','ArrowDown','Home','End'].includes(e.key)) return;
    const list=buttons(), i=list.indexOf(b);
    if(i<0)return;
    const next=list[e.key==='Home'?0:e.key==='End'?list.length-1:Math.max(0,Math.min(list.length-1,i+(e.key==='ArrowDown'?1:-1)))];
    if(next){e.preventDefault();next.focus({preventScroll:true});reveal(next);}
  }, {signal:events.signal});
  const observer = new ResizeObserver(()=>{lastActive=null;sync();});observer.observe(bar);
  return {sync,destroy(){events.abort();observer.disconnect();}};
}

// Motion is measured in CSS px/ms, decays by elapsed time and stops at either edge.
// The pointer capture owns a horizontal gesture; vertical pan and pinch zoom stay native.
export function coastStep(position, velocity, elapsed, max) {
  const dt = Math.max(0, Math.min(40, elapsed));
  const decay = Math.exp(-dt / 245);
  const next = Math.min(max, Math.max(0, position + velocity * 245 * (1-decay)));
  return {position:next,velocity: next <= 0 || next >= max ? 0 : velocity * decay};
}
function createRail(bar, navigate) {
  const buttons = [...bar.querySelectorAll(selector)];
  const indicator = document.createElement('span');
  indicator.className = 'nav-glider';indicator.setAttribute('aria-hidden','true');indicator.hidden=true;bar.prepend(indicator);
  const events=new AbortController();
  const on=(name,fn,options={})=>bar.addEventListener(name,fn,{...options,signal:events.signal});
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  let drag=null, frame=0, holdTimer=0, lastActive=null, coasting=false, suppressUntil=0;
  const HOLD_MS=380, SLOP=5, MAX_SPEED=2.8;
  const current=()=>buttons.find(b=>b.getAttribute('aria-current')==='page');
  const maxScroll=()=>Math.max(0,bar.scrollWidth-bar.clientWidth);
  const clamp=x=>Math.min(maxScroll(),Math.max(0,x));
  const geometry=b=>({left:b.offsetLeft,top:b.offsetTop,width:b.offsetWidth,height:b.offsetHeight});
  const center=b=>b.offsetLeft+b.offsetWidth/2;
  function position(g){
    if(!g||!g.width||!bar.clientWidth){indicator.hidden=true;return;}
    indicator.hidden=false;indicator.style.width=`${g.width}px`;indicator.style.height=`${g.height}px`;
    indicator.style.transform=`translate3d(${g.left}px, ${g.top}px, 0)`;
  }
  function highlight(b){for(const button of buttons)button.classList.toggle('nav-lit',button===b);}
  function stopCoast(){if(!coasting)return;coasting=false;cancelAnimationFrame(frame);frame=0;delete bar.dataset.dragging;}
  function reveal(b){if(!b||!bar.clientWidth)return;const pad=8;
    if(b.offsetLeft<bar.scrollLeft+pad)bar.scrollLeft=clamp(b.offsetLeft-pad);
    else if(b.offsetLeft+b.offsetWidth>bar.scrollLeft+bar.clientWidth-pad)bar.scrollLeft=clamp(b.offsetLeft+b.offsetWidth-bar.clientWidth+pad);
  }
  function sync(){
    const b=current();if(drag)return;
    if(coasting && b===lastActive)return;
    if(coasting)stopCoast();
    highlight(b);position(b&&geometry(b));
    if(b&&bar.clientWidth&&b!==lastActive){reveal(b);lastActive=b;}
  }
  function coast(velocity){
    if(reduce.matches||Math.abs(velocity)<.12||!maxScroll())return;
    if((bar.scrollLeft<=0&&velocity<0)||(bar.scrollLeft>=maxScroll()&&velocity>0))return;
    coasting=true;bar.dataset.dragging='momentum';let last=performance.now(),x=bar.scrollLeft,v=Math.max(-MAX_SPEED,Math.min(MAX_SPEED,velocity));
    function step(now){
      if(!coasting||!bar.isConnected||!bar.clientWidth||reduce.matches){stopCoast();return;}
      const next=coastStep(x,v,now-last,maxScroll());last=now;x=next.position;v=next.velocity;bar.scrollLeft=x;
      if(Math.abs(v)<.035){stopCoast();return;}
      frame=requestAnimationFrame(step);
    }
    frame=requestAnimationFrame(step);
  }
  function inside(x,y){const r=bar.getBoundingClientRect();return x>=r.left&&x<=r.right&&y>=r.top-14&&y<=r.bottom+14;}
  function localX(x){return x-bar.getBoundingClientRect().left-bar.clientLeft+bar.scrollLeft;}
  function preview(){
    if(!drag)return;const x=localX(drag.x)-drag.grab,available=buttons.filter(b=>!b.disabled);
    if(!available.length)return;
    const b=available.reduce((best,b)=>Math.abs(center(b)-x)<Math.abs(center(best)-x)?b:best);
    drag.target=b;highlight(b);
    const left=[...available].reverse().find(b=>center(b)<=x)||available[0],right=available.find(b=>center(b)>=x)||available.at(-1);
    const a=geometry(left),z=geometry(right),t=left===right?0:Math.max(0,Math.min(1,(x-center(left))/(center(right)-center(left))));
    const blend=k=>a[k]+(z[k]-a[k])*t;position({left:blend('left'),top:blend('top'),width:blend('width'),height:blend('height')});
  }
  function tick(now){
    if(drag?.mode!=='select'||!bar.isConnected)return;
    const r=bar.getBoundingClientRect(), dt=Math.min(32,now-(drag.lastFrame||now));drag.lastFrame=now;
    if(drag.moved&&inside(drag.x,drag.y)){
      const edge=Math.min(38,bar.clientWidth/5);
      const speed=drag.x<r.left+edge?-Math.min(.65,(r.left+edge-drag.x)/65):drag.x>r.right-edge?Math.min(.65,(drag.x-r.right+edge)/65):0;
      if(speed){drag.edgeX=clamp((drag.edgeX??bar.scrollLeft)+speed*dt);bar.scrollLeft=drag.edgeX;preview();}else drag.edgeX=null;
    }
    frame=requestAnimationFrame(tick);
  }
  function activateHold(){
    if(drag?.mode!=='pending'||!drag.button||drag.button.disabled)return;
    drag.mode='select';drag.grab=localX(drag.x)-center(drag.button);drag.target=drag.button;bar.dataset.dragging='select';
    highlight(drag.button);position(geometry(drag.button));frame=requestAnimationFrame(tick);
  }
  function sample(d,x,t){
    const last=d.samples.at(-1);if(last&&t<=last.t)return;
    d.samples.push({x,t});while(d.samples.length>1&&t-d.samples[0].t>110)d.samples.shift();
  }
  function move(e){
    if(drag?.id!==e.pointerId)return;const d=drag;d.x=e.clientX;d.y=e.clientY;
    const dx=d.x-d.startX,dy=d.y-d.startY;
    if(d.mode==='pending'&&Math.hypot(dx,dy)>=SLOP){
      clearTimeout(holdTimer);d.mode=Math.abs(dx)>=Math.abs(dy)?'scroll':'cancel';bar.dataset.dragging=d.mode;
    }
    if(d.mode==='scroll'){
      // Set position directly, never use CSS smooth scrolling during a drag.
      const next=clamp(d.startScroll-dx);bar.scrollLeft=next;sample(d,next,e.timeStamp);
    }else if(d.mode==='select'){d.moved||=Math.abs(dx)>=SLOP;if(inside(d.x,d.y))preview();}
  }
  function finish(commit,e){
    if(!drag||(e&&e.pointerId!==drag.id))return;
    if(commit&&e)move(e);const d=drag,within=commit&&e&&inside(e.clientX,e.clientY);
    const chosen=within&&(d.mode==='pending'||d.mode==='select')?(d.mode==='select'?d.target:d.button):null;
    let velocity=0;
    if(commit&&d.mode==='scroll'&&d.samples.length>1){const a=d.samples[0],z=d.samples.at(-1);if(z.t-a.t>0)velocity=(z.x-a.x)/(z.t-a.t);}
    drag=null;clearTimeout(holdTimer);cancelAnimationFrame(frame);frame=0;delete bar.dataset.dragging;
    if(bar.hasPointerCapture(d.id))bar.releasePointerCapture(d.id);
    suppressUntil=performance.now()+700;
    if(chosen&&!chosen.disabled){highlight(chosen);position(geometry(chosen));navigate(chosen.dataset.act.slice(4));}
    sync();if(commit&&d.mode==='scroll')coast(velocity);
  }
  on('pointerdown',e=>{
    if(drag||e.isPrimary===false||e.button!==0)return;const b=e.target.closest(selector);if(b?.disabled)return;
    const wasCoasting=coasting;stopCoast();
    // Prevent selection/ghost activation, not the browser's permitted vertical pan.
    e.preventDefault();
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,startScroll:bar.scrollLeft,
      button:wasCoasting?null:b,target:b,mode:'pending',moved:false,grab:0,samples:[{x:bar.scrollLeft,t:e.timeStamp}]};
    bar.dataset.dragging='pending';
    try{bar.setPointerCapture(e.pointerId);}catch{finish(false);return;}
    if(drag.button)holdTimer=setTimeout(activateHold,HOLD_MS);
  });
  on('pointermove',move);on('pointerup',e=>finish(true,e));on('pointercancel',e=>finish(false,e));on('lostpointercapture',e=>finish(false,e));
  on('keydown',e=>{
    if(e.key==='Escape'){finish(false);stopCoast();return;}
    const b=e.target.closest(selector);if(!b||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    e.preventDefault();stopCoast();const list=buttons.filter(x=>!x.disabled),i=list.indexOf(b);
    const next=list[e.key==='Home'?0:e.key==='End'?list.length-1:Math.max(0,Math.min(list.length-1,i+(e.key==='ArrowRight'?1:-1)))];
    if(next){next.focus({preventScroll:true});reveal(next);}
  });
  on('click',e=>{if(e.detail>0&&performance.now()<suppressUntil){e.preventDefault();e.stopPropagation();}}, {capture:true});
  on('contextmenu',e=>e.preventDefault());
  const observer=new ResizeObserver(()=>{if(!bar.clientWidth){finish(false);stopCoast();lastActive=null;}sync();});
  observer.observe(bar);buttons.forEach(b=>observer.observe(b));
  return {sync,destroy(){finish(false);stopCoast();events.abort();observer.disconnect();indicator.remove();}};
}
