// Layout helpers. The editable templates live in index.html.
import { esc } from './core.js?v=4.1.0';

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
    for (const form of container.querySelectorAll('form')) form.autocomplete = 'off';
    for (const input of container.querySelectorAll('input, textarea')) {
        if (['text', 'search', 'email', 'password', 'number', 'textarea'].includes(input.type)) input.autocomplete = 'off';
    }
}

// A stable rail: pointer movement previews, release commits, cancellation restores.
const rails = new Map();
const selector = 'button[data-act^="nav:"]';
export function bindSlidingNav(root, navigate) {
  for (const [bar, controller] of rails) {
    if (!root.contains(bar)) { controller.destroy(); rails.delete(bar); }
  }
  for (const bar of root.querySelectorAll('.nav, .bottom-nav')) {
    if (!rails.has(bar)) rails.set(bar, createRail(bar, navigate));
    rails.get(bar).sync();
  }
}

function createRail(bar, navigate) {
  const buttons = [...bar.querySelectorAll(selector)];
  const indicator = document.createElement('span');
  indicator.className = 'nav-glider';
  indicator.setAttribute('aria-hidden', 'true');
  indicator.hidden = true;
  bar.prepend(indicator);
  const events = new AbortController();
  const on = (name, fn, options = {}) => bar.addEventListener(name, fn, { ...options, signal: events.signal });
  let drag = null, frame = 0, suppressClick = false, lastActive = null;
  const current = () => buttons.find(b => b.getAttribute('aria-current') === 'page');
  const geometry = b => ({ left: b.offsetLeft, top: b.offsetTop, width: b.offsetWidth, height: b.offsetHeight });
  const center = b => b.offsetLeft + b.offsetWidth / 2;
  function position(g) {
    if (!g || !g.width || !bar.clientWidth) { indicator.hidden = true; return; }
    indicator.hidden = false;
    indicator.style.width = `${g.width}px`;
    indicator.style.height = `${g.height}px`;
    indicator.style.transform = `translate3d(${g.left}px, ${g.top}px, 0)`;
  }
  function highlight(b) {
    for (const button of buttons) button.classList.toggle('nav-lit', button === b);
  }
  function sync() {
    if (drag) return;
    const b = current();
    highlight(b);
    position(b && geometry(b));
    if (b && bar.clientWidth && b !== lastActive) {
      if (b.offsetLeft < bar.scrollLeft) bar.scrollLeft = b.offsetLeft;
      else if (b.offsetLeft + b.offsetWidth > bar.scrollLeft + bar.clientWidth) bar.scrollLeft = b.offsetLeft + b.offsetWidth - bar.clientWidth;
      lastActive = b;
    }
  }
  function inside(x,y) {
    const r = bar.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top - 14 && y <= r.bottom + 14;
  }
  function localX(x) { return x - bar.getBoundingClientRect().left - bar.clientLeft + bar.scrollLeft; }
  function nearest(x) {
    return buttons.filter(b => !b.disabled).reduce((best,b) => !best || Math.abs(center(b)-x) < Math.abs(center(best)-x) ? b : best, null);
  }
  function preview() {
    if (!drag) return;
    // Hit-test stable layout coordinates, including gaps; never use transformed bounds.
    const x = localX(drag.x) - drag.grab;
    const b = nearest(x);
    if (!b) return;
    drag.target = b;
    highlight(b);
    // Interpolate between adjacent button centers, then snap on release.
    const available = buttons.filter(button => !button.disabled);
    const left = [...available].reverse().find(button => center(button) <= x) || available[0];
    const right = available.find(button => center(button) >= x) || available.at(-1);
    if (!left || !right) return;
    const a = geometry(left), z = geometry(right);
    const t = left === right ? 0 : Math.max(0, Math.min(1, (x-center(left))/(center(right)-center(left))));
    const blend = key => a[key] + (z[key]-a[key])*t;
    position({left:blend('left'), top:blend('top'), width:blend('width'), height:blend('height')});
  }
  function tick() {
    if (!drag || !bar.isConnected) return;
    const r = bar.getBoundingClientRect();
    if (inside(drag.x,drag.y)) {
      const edge = Math.min(38, bar.clientWidth / 5);
      const speed = drag.x < r.left + edge ? -Math.min(10,(r.left+edge-drag.x)/4) : drag.x > r.right-edge ? Math.min(10,(drag.x-r.right+edge)/4) : 0;
      if (speed) {
        const before = bar.scrollLeft;
        bar.scrollLeft += speed;
        if (bar.scrollLeft !== before) preview();
      }
    }
    frame = requestAnimationFrame(tick);
  }
  function finish(commit, e) {
    if (!drag) return;
    const id = drag.id;
    if (e && e.pointerId !== id) return;
    if (commit && e && inside(e.clientX,e.clientY)) { drag.x=e.clientX; drag.y=e.clientY; preview(); }
    const chosen = commit && e && inside(e.clientX,e.clientY) ? drag.target : null;
    drag = null;
    suppressClick = true;
    cancelAnimationFrame(frame);
    delete bar.dataset.dragging;
    if (bar.hasPointerCapture(id)) bar.releasePointerCapture(id);
    // Commit the preview directly; do not animate back to the old page first.
    if (chosen) {
      highlight(chosen); position(geometry(chosen));
      navigate(chosen.dataset.act.slice(4));
    }
    sync();
  }
  on('pointerdown', e => {
    const b = e.target.closest(selector) || nearest(localX(e.clientX));
    if (!b || b.disabled || drag || e.isPrimary === false || e.button !== 0) return;
    suppressClick = false;
    e.preventDefault();
    drag = { id:e.pointerId, x:e.clientX, y:e.clientY, target:b, grab:localX(e.clientX)-center(b) };
    bar.dataset.dragging = 'true';
    try { bar.setPointerCapture(e.pointerId); } catch { finish(false); return; }
    highlight(b); position(geometry(b));
    frame = requestAnimationFrame(tick);
  });
  on('pointermove', e => { if (drag?.id === e.pointerId) { drag.x=e.clientX; drag.y=e.clientY; if (inside(drag.x,drag.y)) preview(); } });
  on('pointerup', e => finish(true,e));
  on('pointercancel', e => finish(false,e));
  on('lostpointercapture', e => finish(false,e));
  on('keydown', e => {
    if (e.key === 'Escape') { finish(false); return; }
    const b = e.target.closest(selector);
    if (!b || !['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
    e.preventDefault();
    const list=buttons.filter(x=>!x.disabled), i=list.indexOf(b);
    const next=list[e.key==='Home'?0:e.key==='End'?list.length-1:Math.max(0,Math.min(list.length-1,i+(e.key==='ArrowRight'?1:-1)))];
    if (!next) return;
    next.focus({preventScroll:true});
    if (next.offsetLeft < bar.scrollLeft) bar.scrollLeft=next.offsetLeft;
    else if (next.offsetLeft+next.offsetWidth>bar.scrollLeft+bar.clientWidth) bar.scrollLeft=next.offsetLeft+next.offsetWidth-bar.clientWidth;
  });
  // Keyboard and assistive technology clicks are left to the app's click handler.
  on('click', e => {
    if (e.detail > 0 && suppressClick) { suppressClick = false; e.preventDefault(); e.stopPropagation(); }
  }, {capture:true});
  on('contextmenu', e => { if (drag) e.preventDefault(); });
  const observer = new ResizeObserver(sync);
  observer.observe(bar); buttons.forEach(b=>observer.observe(b));
  return { sync, destroy() { finish(false); events.abort(); observer.disconnect(); indicator.remove(); } };
}
