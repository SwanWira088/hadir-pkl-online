import { day, fmtDate, isWorkDate, monthRange, esc, counts, isAcceptedAttendance, lateLabel } from './core.js?v=6.0.0';

const paths = {
  support: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m3 7 9 6 9-6"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
  work: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16m6-16v16M5 8h2m4 4h2m4-3h2"/>',
  home: '<path d="m3 10 9-7 9 7v10H3z"/><path d="M9 20v-7h6v7"/>',
  attendance: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 5 3 3 5-6"/>',
  journal: '<rect x="5" y="3" width="15" height="18" rx="2"/><path d="M9 3v18M3 7h4m-4 5h4m-4 5h4m5-9h5m-5 4h5"/>',
  report: '<path d="M4 3v17h17M8 15v-4m5 4V6m5 9V9"/>',
  users: '<circle cx="10" cy="7" r="3"/><path d="M3 20v-2a7 7 0 0 1 14 0v2M17 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5"/>',
  mentoring: '<path d="M4 4h16v13H9l-5 4z"/><path d="M8 8h8m-8 4h6"/>',
  settings: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2" fill="currentColor"/><circle cx="16" cy="12" r="2" fill="currentColor"/><circle cx="10" cy="18" r="2" fill="currentColor"/>'
};

export function icon(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.home}</svg>`;
}

export function brand() {
  return `<div class="brand">
    <img src="icon.svg" alt="">
    <div class="brand-copy">
      <span class="brand-name">Cere<em>Presence</em></span>
      <small>Absensi PKL</small>
    </div>
  </div>`;
}

// Percentage is based on recorded statuses, not inferred absences.
export function attendanceRate(rows) {
  const c = counts(rows);
  const total=rows.length; return total ? Math.round((c.hadir+c.terlambat)/total*100) : null;
}

export function rateCard(rows) {
  const rate = attendanceRate(rows);
  return `<section class="card rate-card">
    <h2>Persentase kehadiran tercatat</h2>
    <strong>${rate === null ? '—' : rate + '%'}</strong>
    <div class="rate-track" aria-hidden="true"><span style="width:${rate ?? 0}%"></span></div>
    <p class="muted">Termasuk alfa sementara yang belum disetujui.</p>
  </section>`;
}

export function journalReminder(rows, journals, currentDay = day()) {
  const filled = new Set(journals.map(j => `${j.uid}_${j.tanggal}`));
  return rows.filter(a => a.tanggal <= currentDay && isAcceptedAttendance(a) && !filled.has(`${a.uid}_${a.tanggal}`));
}

export function calendar(month, rows, config) {
  const [first, last] = monthRange(month);
  const offset = (new Date(first + 'T00:00:00Z').getUTCDay() + 6) % 7;
  const today = day();
  const byDate = new Map(rows.map(row => [row.tanggal, row]));
  const cells = Array.from({ length: offset }, () => '<div aria-hidden="true"></div>');
  for (let i = 1; i <= Number(last.slice(8)); i++) {
    const date = `${month}-${String(i).padStart(2, '0')}`;
    const row=byDate.get(date);const status=row?lateLabel(row):null;
    const off = config && !isWorkDate(date, config);
    const label = `${fmtDate(date)}: ${status || (off ? 'Di luar jadwal' : 'Belum ada catatan')}`;
    cells.push(`<div class="calendar-day ${off ? 'off' : ''} ${date === today ? 'today' : ''}" aria-label="${esc(label)}" title="${esc(label)}">
      <strong>${i}</strong>${status ? `<span class="pill ${esc(status)}">${esc(status)}</span>` : ''}
    </div>`);
  }
  return `<section class="card">
    <div class="card-head"><h2>Kalender kehadiran</h2><span class="muted">${esc(month)}</span></div>
    <div class="calendar-grid">${['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map(d => `<div class="calendar-label">${d}</div>`).join('')}${cells.join('')}</div>
    <p class="note spaced">Tanggal kosong belum tercatat. Alfa otomatis diproses saat aplikasi aktif.</p>
  </section>`;
}

// Keep table semantics and attach labels for stacked mobile rows.
export function labelTables(root) {
  for (const table of root.querySelectorAll('table')) {
    const labels = Array.from(table.querySelectorAll('thead th'), th => th.textContent);
    for (const row of table.querySelectorAll('tbody tr')) {
      Array.from(row.cells).forEach((cell, i) => { cell.dataset.label = labels[i] || ''; });
    }
  }
}
