import { test } from 'node:test';
import assert from 'node:assert/strict';
import { day, hm, statusAt, shiftDay, monthRange, counts, idFor, validConfig, isWorkDate, esc, defaults } from '../public/core.js';
test('WIB date rollover', () => {
    assert.equal(day(new Date('2026-11-17T17:00:00Z')), '2026-11-18');
    assert.equal(hm(new Date('2026-11-17T01:01:00Z')), '08:01');
});
test('late boundary', () => {
    assert.equal(statusAt(new Date('2026-11-17T01:00:59Z'), '08:00'), 'hadir');
    assert.equal(statusAt(new Date('2026-11-17T01:01:00Z'), '08:00'), 'terlambat');
});
test('calendar and period', () => {
    assert.deepEqual(monthRange('2024-02'), ['2024-02-01', '2024-02-29']);
    assert.equal(shiftDay('2026-12-31', 1), '2027-01-01');
    assert.equal(isWorkDate('2026-12-07', defaults), true);
    assert.equal(isWorkDate('2026-12-06', defaults), false);
});
test('status totals and stable IDs', () => {
    assert.deepEqual(counts([{ status: 'hadir' }, { status: 'izin' }, { status: 'hadir' }]), { hadir: 2, terlambat: 0, izin: 1, sakit: 0, alfa: 0, pendingLate: 0 });
    assert.equal(idFor('abc', '2026-12-08'), 'abc_2026-12-08');
});
test('setting validation', () => {
    assert.ok(validConfig(defaults));
    assert.equal(validConfig({ ...defaults, batasTerlambat: '07:00' }), false);
    assert.equal(validConfig({ ...defaults, hariKerja: [] }), false);
});
test('escape prevents markup', () => assert.equal(esc('<img onerror="x">'), '&lt;img onerror=&quot;x&quot;&gt;'));
import { attendanceRate, journalReminder, calendar } from '../public/ui.js';
test('attendance percentage uses recorded rows only', () => {
    assert.equal(attendanceRate([]), null);
    assert.equal(attendanceRate([{ status: 'hadir' }, { status: 'terlambat' }, { status: 'izin' }]), 67);
});
test('journal reminders exclude leave, future dates and completed journals', () => {
    const rows = [
        { uid: 'a', tanggal: '2026-12-01', status: 'hadir' },
        { uid: 'a', tanggal: '2026-12-02', status: 'terlambat' },
        { uid: 'a', tanggal: '2026-12-03', status: 'izin' },
        { uid: 'a', tanggal: '2026-12-05', status: 'hadir' }
    ];
    assert.deepEqual(journalReminder(rows, [{ uid: 'a', tanggal: '2026-12-01' }], '2026-12-04'), [rows[1]]);
});
test('calendar renders the correct month, status and empty date label', () => {
    const html = calendar('2024-02', [{ tanggal: '2024-02-29', status: 'hadir' }], null);
    assert.equal((html.match(/class="calendar-day /g) || []).length, 29);
    assert.ok(html.includes('29</strong>'));
    assert.ok(html.includes('Belum ada catatan'));
});

import { normalizeTheme, contrastText, contrastRatio } from '../public/theme.js';
import { validateProfile, validateEvaluation, assignedTo } from '../public/profile.js';
test('theme input is constrained and readable', () => {
    assert.deepEqual(normalizeTheme({ mode: 'script', accent: 'url(bad)' }), { mode: 'light', accent: '#800000' });
    assert.equal(contrastText('#ffffff'), '#000000');
    assert.equal(contrastText('#171717'), '#ffffff');
    assert.ok(contrastRatio('#171717', '#ffffff') > 4.5);
});
const account = { nama: 'Uji', email: 'uji@example.test', role: 'siswa', kelas: 'RPL', tempatPKL: 'Studio', angkatan: '2026', aktif: true, instrukturUid: 'i1' };
test('account creation rejects privilege escalation and bad input', () => {
    assert.throws(() => validateProfile('s1', { ...account, role: 'admin' }));
    assert.throws(() => validateProfile('../bad', account));
    assert.throws(() => validateProfile('s1', { ...account, instrukturUid: '../bad' }));
    const valid = validateProfile('s1', { ...account, password: 'ignored' });
    assert.equal(valid.instrukturUid, 'i1');
    assert.equal('password' in valid, false);
});
test('instructor assignment requires active student and exact UID', () => {
    assert.equal(assignedTo(account, 'i1'), true);
    assert.equal(assignedTo(account, 'i2'), false);
    assert.equal(assignedTo({ ...account, aktif: false }, 'i1'), false);
    assert.equal(assignedTo({ ...account, dihapus: true }, 'i1'), false);
});
test('evaluation validates score, month and text', () => {
    const value = { uid: 's1', month: '2026-12', score: 87, target: 'Tugas', feedback: 'Bagus' };
    assert.deepEqual(validateEvaluation(value), value);
    assert.throws(() => validateEvaluation({ ...value, score: 101 }));
    assert.throws(() => validateEvaluation({ ...value, month: '2026-13' }));
    assert.throws(() => validateEvaluation({ ...value, feedback: '' }));
});

import { themePalette } from '../public/theme.js';
import { validDate } from '../public/core.js';
test('all derived theme colors are legible in light and dark', () => {
    for (const mode of ['light', 'dark']) {
        for (const accent of ['#171717','#000000','#ffffff','#ffff00','#00ffff','#ff0000','#6b1f2e','#0b1a2b','#23674d','#5b49a1']) {
            const p = themePalette({mode, accent});
            for (const surface of ['surface','background','panel','subtle','input']) {
                for (const ink of ['text','muted','accent-ink','panel-ink']) assert.ok(contrastRatio(p[ink],p[surface]) >= 4.5, `${mode} ${accent} ${surface} ${ink}`);
            }
            assert.ok(contrastRatio(p.accent,p['on-accent']) >= 4.5);
        }
    }
});
test('CerePresence fixed colours: only light and dark', () => {
 const a=themePalette({mode:'light',accent:'#171717'}), b=themePalette({mode:'light',accent:'#6b1f2e'});
 assert.deepEqual(a,b);assert.equal(a.background,'#f3f5f7');assert.equal(a.accent,'#632b39');assert.equal(a.secondary,'#101c30');
 assert.notEqual(themePalette({mode:'dark'}).background,a.background);
});
test('invalid calendar dates and weekdays rejected before submitting', () => {
    assert.equal(validDate('2026-02-29'), false);
    assert.equal(validDate('2024-02-29'), true);
    assert.equal(validConfig({...defaults,mulai:'2026-02-31'}),false);
    assert.equal(validConfig({...defaults,hariKerja:[9]}),false);
    assert.equal(validConfig({...defaults,hariKerja:[1,1]}),false);
});

test('role-specific profile fields preserve existing schema', () => {
    const teacher = validateProfile('t1', {...account, role:'pembimbing', angkatan:'', tempatPKL:'Sekolah A'});
    assert.equal(teacher.kelas,''); assert.equal(teacher.angkatan,''); assert.equal(teacher.instrukturUid,'');
    assert.equal(teacher.tempatPKL,'Sekolah A');
    const instructor = validateProfile('i2', {...account, role:'instruktur', tempatPKL:'PT A'});
    assert.equal(instructor.kelas,''); assert.equal(instructor.angkatan,''); assert.equal(instructor.instrukturUid,'');
    assert.equal(instructor.tempatPKL,'PT A');
    assert.throws(()=>validateProfile('s1',{...account,angkatan:''}));
    assert.throws(()=>validateProfile('i2',{...account,role:'instruktur',tempatPKL:''}));
});

import {scheduleFor, attendancePhase, lateLabel, isAcceptedAttendance, autoAlfaRow} from '../public/core.js';
test('V4.3 company schedule and minute boundaries WIB',()=>{
 const base={jamMasuk:'08:00',batasTerlambat:'08:15',jamPulang:'17:00',mulai:'2026-01-01',selesai:'2027-12-31',hariKerja:[1,2,3,4,5]};
 const other={...base,jamMasuk:'07:00',batasTerlambat:'07:10',jamPulang:'15:00'};
 const c={...base,jadwalPerusahaan:{A:base,B:other}};
 assert.equal(scheduleFor(c,{tempatPKL:'A'}),base);assert.equal(scheduleFor(c,{tempatPKL:'B'}),other);assert.equal(scheduleFor(c,{tempatPKL:'C'}),null);
 assert.equal(scheduleFor(base,{tempatPKL:'C'}),base);
 const at=t=>new Date('2026-12-11T'+t+':00+07:00');
 assert.equal(attendancePhase(base,at('08:15')),'open');assert.equal(attendancePhase(base,at('08:30')),'open');assert.equal(attendancePhase(base,at('08:31')),'late');assert.equal(attendancePhase(base,at('09:59')),'late');assert.equal(attendancePhase(base,at('10:00')),'locked');assert.equal(attendancePhase(base,at('17:00')),'locked');assert.equal(attendancePhase(base,at('17:14')),'locked');assert.equal(attendancePhase(base,at('17:15')),'closed');assert.equal(attendancePhase(other,at('15:00')),'locked');assert.equal(attendancePhase(other,at('15:15')),'closed');
 assert.equal(attendancePhase(base,new Date('2026-12-12T10:00:00+07:00')),'off');assert.equal(attendancePhase(null,at('08:00')),'unset');
});
test('V4.3 pending review is not accepted attendance',()=>{const p={status:'terlambat',lateReview:'pending'};assert.equal(isAcceptedAttendance(p),false);assert.equal(counts([p]).terlambat,0);assert.equal(counts([p]).pendingLate,1);assert.equal(lateLabel(p),'Alfa sementara · menunggu instruktur');assert.equal(isAcceptedAttendance({...p,lateReview:'approved'}),true);assert.equal(autoAlfaRow({status:'alfa',checkIn:null,keterangan:'Alfa otomatis'}),true);assert.equal(autoAlfaRow({status:'alfa',checkIn:'x',keterangan:'Alfa otomatis'}),false);});

import {checkoutDue,closeMinute} from '../public/core.js';
test('V5.1 checkout reminder and 15 minute grace',()=>{const c={...defaults,jamPulang:'17:00',batasTerlambat:'08:15',hariKerja:[0,1,2,3,4,5,6]};const at=t=>new Date('2026-12-11T'+t+':00+07:00');assert.equal(checkoutDue(c,at('16:59')),false);assert.equal(checkoutDue(c,at('17:00')),true);assert.equal(closeMinute(c),1035);assert.equal(attendancePhase(c,at('17:14')),'locked');assert.equal(attendancePhase(c,at('17:15')),'closed');});

// V5.4 mobile dock: deterministic frame-rate independent, bounded inertia.
import { coastStep } from '../public/workspace.js';
test('V5.4 momentum continues, decelerates and never crosses bounds',()=>{
  const first=coastStep(100,1.5,16,1000);
  assert.ok(first.position>100 && first.velocity>0 && first.velocity<1.5);
  const end=coastStep(999,2.8,16,1000);
  assert.deepEqual(end,{position:1000,velocity:0});
  assert.deepEqual(coastStep(1,-2.8,16,1000),{position:0,velocity:0});
});
test('V5.4 momentum integrates equivalently at 60 and 120 Hz',()=>{
  const start={position:100,velocity:1.6};
  const a=coastStep(start.position,start.velocity,16,1000);
  const half=coastStep(start.position,start.velocity,8,1000);
  const b=coastStep(half.position,half.velocity,8,1000);
  assert.ok(Math.abs(a.position-b.position)<1e-9);
  assert.ok(Math.abs(a.velocity-b.velocity)<1e-9);
});

import {absenceDue} from '../public/core.js';
test('V6 cutoff and pending counts; checkout independent of new check-in',()=>{
 const at=t=>new Date('2026-12-11T'+t+'+07:00'),c={...defaults,jamPulang:'17:00'};
 assert.equal(absenceDue(c,at('09:59:59')),false);assert.equal(absenceDue(c,at('10:00:00')),true);
 assert.equal(attendancePhase(c,at('08:30:59')),'open');assert.equal(attendancePhase(c,at('08:31:00')),'late');
 assert.equal(attendancePhase({...c,jamPulang:'09:00'},at('09:00:00')),'locked');
 assert.equal(absenceDue(c,new Date('2026-12-12T10:00:00+07:00')),false);
 assert.equal(attendanceRate([{status:'hadir'},{status:'terlambat',lateReview:'pending'}]),50);
 assert.equal(attendanceRate([{status:'hadir'},{status:'terlambat',lateReview:'approved'}]),100);
 assert.equal(attendanceRate([{status:'hadir'},{status:'alfa',lateReview:'rejected'}]),50);
});

import {canCheckout} from '../public/core.js';
test('V7 checkout only at dismissal, approved attendance only',()=>{const c={...defaults,jamPulang:'16:00'},at=t=>new Date('2026-12-11T'+t+':00+07:00'),r={checkIn:'x',status:'hadir'};assert.equal(canCheckout(r,c,at('15:59')),false);assert.equal(canCheckout(r,c,at('16:00')),true);assert.equal(canCheckout(r,c,at('16:15')),false);assert.equal(canCheckout({...r,status:'terlambat',lateReview:'pending'},c,at('16:00')),false);assert.equal(canCheckout({...r,status:'alfa'},c,at('16:00')),false);assert.equal(canCheckout({...r,status:'terlambat',lateReview:'approved'},c,at('16:00')),true);});

import { appearanceMode, appearanceModes } from '../public/theme.js';
import { readFileSync } from 'node:fs';
test('V8 appearance supports exactly three modes; identity never enters server schema', () => {
    assert.deepEqual(appearanceModes,['light','dark','identity']);
    assert.equal(appearanceMode('identity'),'identity');
    assert.equal(appearanceMode('url(bad)'),'light');
    assert.deepEqual(normalizeTheme({mode:'identity'}),{mode:'light',accent:'#800000'});
});
test('V8 actual palette tokens meet 4.5:1 for normal text and selected controls', () => {
    const css=readFileSync(new URL('../public/studio.css',import.meta.url),'utf8');
    const get=mode=>Object.fromEntries([...css.match(new RegExp('\\[data-appearance='+mode+'\\]\\{([^}]+)\\}'))[1].matchAll(/--([\w-]+):(#(?:[0-9a-f]{6}|[0-9a-f]{3}))(?=;|$)/gi)].map(m=>[m[1],m[2].length===4?'#'+m[2].slice(1).split('').map(x=>x+x).join(''):m[2]]));
    const base=get('light');
    for(const mode of appearanceModes){const p={...base,...get(mode)};for(const [a,b] of [['ink','canvas'],['ink','paper'],['ink','soft'],['ink-muted','canvas'],['ink-muted','paper'],['ink-muted','soft'],['brand','paper'],['action-ink','action'],['selected-ink','selected'],['success','success-bg'],['danger-ink','danger-bg'],['warning-ink','warning-bg']])assert.ok(contrastRatio(p[a],p[b])>=4.5,`${mode} ${a}/${b}: ${contrastRatio(p[a],p[b])}`);}
});
