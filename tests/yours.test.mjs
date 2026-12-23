import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextDoorLine, noticeLine, rainLine, readyLine } from '../src/lib/yours.ts';

const now = '2026-12-23T04:00:00Z';
const n = (disease, date, scope = 'country') => ({ disease, date, scope });

test('a country without a notice is never called free of outbreaks', () => {
  const s = noticeLine([n('Cholera', '2026-05-01')], now);
  assert.match(s, /^No WHO outbreak notice has been about it in the last 120 days\./);
  assert.match(s, /not the same as no outbreak/);
});
test('recent notices are listed with their date, and a notice about a region says so', () => {
  assert.equal(noticeLine([n('Ebola disease', '2026-12-18'), n('Yellow fever', '2026-12-01', 'region'), n('Cholera', '2026-01-01')], now),
    'Named in WHO outbreak notices in the last 120 days: Ebola disease (18 Dec 2026) and yellow fever (a notice about the region, 1 Dec 2026).');
});
test('an outbreak that was declared over is not shown as if it went on', () => {
  assert.equal(noticeLine([{ ...n('Ebola disease', '2026-11-20'), over: '2026-12-18' }], now), 'Named in WHO outbreak notices in the last 120 days: Ebola disease (20 Nov 2026, declared over since).');
  assert.match(noticeLine([{ ...n('Marburg virus disease', '2026-12-18'), over: '2026-12-18' }], now), /\(18 Dec 2026, declared over\)\.$/);
});
test('outbreaks next door: by disease, with the countries, and never one that is old, over or only mentioned', () => {
  const near = [
    { ...n('Ebola disease', '2026-12-18'), name: 'the Democratic Republic of the Congo' }, { ...n('Ebola disease', '2026-11-20'), name: 'Uganda', over: '2026-12-01' },
    { ...n('Yellow fever', '2026-12-18', 'region'), name: 'South Sudan' }, { ...n('Yellow fever', '2026-12-18', 'region'), name: 'the Central African Republic' },
    { ...n('Cholera', '2026-12-18', 'world'), name: 'Zambia' }, { ...n('Mpox', '2026-01-18'), name: 'Zambia' },
  ];
  assert.equal(nextDoorLine(near, now), 'Next door, in the last 120 days: Ebola disease in the Democratic Republic of the Congo (18 Dec 2026) and yellow fever in the Central African Republic and South Sudan (a notice about the region, 18 Dec 2026).');
  assert.equal(nextDoorLine([near[0], { ...n('Ebola disease', '2026-11-20'), name: 'Kenya' }], now), 'Next door, in the last 120 days: Ebola disease in the Democratic Republic of the Congo (18 Dec 2026) and Kenya (20 Nov 2026).', 'each country keeps the date of its own notice');
  assert.equal(nextDoorLine(near.slice(4), now), '');
  assert.equal(nextDoorLine([], now), '');
});
test('a notice exactly at the edge of the period still counts', () => {
  assert.match(noticeLine([n('Cholera', '2026-08-26')], '2026-12-24T00:00:00Z'), /^Named/);
  assert.match(noticeLine([n('Cholera', '2026-08-25')], '2026-12-24T00:00:00Z'), /^No WHO/);
});
test('rain: missing days are said, a trace is not rounded to nothing, and dry is dry', () => {
  const r = { city: 'Lusaka', past30: 120.4, next7: 45.2, missing: 0, missingNext: 0 };
  assert.equal(rainLine(r), 'Lusaka: 45 mm of rain forecast for the next 7 days, after 120 mm in the last 30.');
  assert.equal(rainLine({ ...r, city: 'Cairo', past30: 0, next7: 0 }), 'Cairo: no rain forecast for the next 7 days, after none in the last 30.');
  assert.match(rainLine({ ...r, next7: 0.2, missing: 1 }), /less than 1 mm of rain forecast.*\(1 day missing\)\.$/);
});
test('readiness is always called the country’s own scoring', () => {
  assert.equal(readyLine(69, 2025, 50), 'Emergency readiness 69 out of 100 by its own scoring in 2025. The middle African country scores 50.');
});
