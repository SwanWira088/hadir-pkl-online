import {test} from 'node:test';import assert from 'node:assert/strict';import {day,hm,statusAt,shiftDay,monthRange,counts,idFor,validConfig,isWorkDate,esc,defaults} from '../public/core.js';
test('WIB date rollover',()=>{assert.equal(day(new Date('2026-11-17T17:00:00Z')),'2026-11-18');assert.equal(hm(new Date('2026-11-17T01:01:00Z')),'08:01')});
test('late boundary',()=>{assert.equal(statusAt(new Date('2026-11-17T01:00:59Z'),'08:00'),'hadir');assert.equal(statusAt(new Date('2026-11-17T01:01:00Z'),'08:00'),'terlambat')});
test('calendar and period',()=>{assert.deepEqual(monthRange('2024-02'),['2024-02-01','2024-02-29']);assert.equal(shiftDay('2026-12-31',1),'2027-01-01');assert.equal(isWorkDate('2026-12-07',defaults),true);assert.equal(isWorkDate('2026-12-06',defaults),false)});
test('status totals and stable IDs',()=>{assert.deepEqual(counts([{status:'hadir'},{status:'izin'},{status:'hadir'}]),{hadir:2,terlambat:0,izin:1,sakit:0,alfa:0});assert.equal(idFor('abc','2026-12-08'),'abc_2026-12-08')});
test('setting validation',()=>{assert.ok(validConfig(defaults));assert.equal(validConfig({...defaults,batasTerlambat:'07:00'}),false);assert.equal(validConfig({...defaults,hariKerja:[]}),false)});
test('escape prevents markup',()=>assert.equal(esc('<img onerror="x">'),'&lt;img onerror=&quot;x&quot;&gt;'));
