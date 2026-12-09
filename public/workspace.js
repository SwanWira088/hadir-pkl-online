// Layout helpers. The editable templates live in index.html.
import { esc } from './core.js?v=3.3.0';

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

// Release-to-select: a pointer previews a tab, while keyboard clicks remain native.
let navObservers = [];
export function bindSlidingNav(root, navigate) {
    navObservers.forEach(observer => observer.disconnect());
    navObservers = [];
    for (const bar of root.querySelectorAll('.nav, .bottom-nav')) {
        let drag = null, frame = 0;
        const buttons = [...bar.querySelectorAll('button[data-act^="nav:"]')];
        const indicator = document.createElement('span');
        indicator.className = 'nav-glider';
        indicator.setAttribute('aria-hidden', 'true');
        bar.prepend(indicator);
        const current = buttons.find(b => b.hasAttribute('aria-current'));
        const position = button => {
            if (!button) { indicator.hidden = true; return; }
            indicator.hidden = false;
            indicator.style.width = `${button.offsetWidth}px`;
            indicator.style.height = `${button.offsetHeight}px`;
            indicator.style.transform = `translate(${button.offsetLeft}px, ${button.offsetTop}px)`;
        };
        const hit = (x, y) => {
            const bounds = bar.getBoundingClientRect();
            if (x < bounds.left || x > bounds.right || y < bounds.top - 12 || y > bounds.bottom + 12) return null;
            return buttons.find(b => { const r = b.getBoundingClientRect(); return !b.disabled && x >= r.left && x <= r.right; }) || null;
        };
        const preview = button => {
            buttons.forEach(b => b.classList.toggle('nav-preview', b === button));
            position(button || current);
        };
        const stop = () => {
            if (!drag) return;
            const id = drag.id;
            drag = null;
            cancelAnimationFrame(frame);
            delete bar.dataset.dragging;
            buttons.forEach(b => b.classList.remove('nav-preview'));
            position(current);
            if (bar.hasPointerCapture(id)) bar.releasePointerCapture(id);
        };
        const edgeScroll = () => {
            if (!drag || !bar.isConnected) { stop(); return; }
            const r = bar.getBoundingClientRect();
            const x = drag.x;
            if (drag.y >= r.top - 12 && drag.y <= r.bottom + 12) {
                const speed = x < r.left + 30 ? -Math.min(12, (r.left + 30 - x) / 3) : x > r.right - 30 ? Math.min(12, (x - r.right + 30) / 3) : 0;
                if (speed) { bar.scrollLeft += speed; preview(hit(x, drag.y)); }
            }
            frame = requestAnimationFrame(edgeScroll);
        };
        position(current);
        bar.addEventListener('pointerdown', e => {
            const b = e.target.closest('button[data-act^="nav:"]');
            if (!b || b.disabled || drag || !e.isPrimary || e.button !== 0) return;
            drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
            bar.dataset.dragging = 'true';
            bar.setPointerCapture(e.pointerId);
            preview(b);
            frame = requestAnimationFrame(edgeScroll);
        });
        bar.addEventListener('pointermove', e => {
            if (drag?.id !== e.pointerId) return;
            drag.x = e.clientX; drag.y = e.clientY;
            preview(hit(drag.x, drag.y));
        });
        bar.addEventListener('pointerup', e => {
            if (drag?.id !== e.pointerId) return;
            const selected = hit(e.clientX, e.clientY);
            stop();
            if (selected) navigate(selected.dataset.act.slice(4));
        });
        bar.addEventListener('pointercancel', stop);
        bar.addEventListener('lostpointercapture', stop);
        bar.addEventListener('keydown', e => { if (e.key === 'Escape') stop(); });
        // Prevent a pointer's subsequent click from committing twice. Keyboard/AT clicks have detail 0.
        bar.addEventListener('click', e => { if (e.detail > 0) { e.preventDefault(); e.stopPropagation(); } }, true);
        const observer = new ResizeObserver(() => { if (!drag && bar.isConnected) position(current); });
        observer.observe(bar);
        navObservers.push(observer);
    }
}
