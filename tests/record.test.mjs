/** What our record says about outbreak notices and surveys. All notices here are made up. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { noticeLines, surveyLines } from '../scripts/lib/record.mjs';
import { changesOf, lastFigureChange } from '../src/lib/changes.ts';

const NAMES = { COD: 'DR Congo', UGA: 'Uganda', TCD: 'Chad', ZMB: 'Zambia' };
const name = (iso) => NAMES[iso];
const LONG = 'Ebola disease caused by Bundibugyo virus';
const notice = (id, more = {}) => ({ id, url: `https://who.example/${id}`, title: 'x', disease: 'Ebola', date: '2026-12-04', countries: ['COD'], regional: false, summary: 'x', ...more });
const count = (cases, deaths, says = `a total of ${cases} confirmed cases, including ${deaths} deaths`, at = '2026-12-01') => ({ at, cases, deaths, of: 'COD', says });
const list = (...items) => ({ items, wider: [] });
const lines = (a, b) => noticeLines(a, b, name);

test('new notices are named, and nothing is said about a copy that has not changed', () => {
  const old = list(notice('1'), notice('2', { count: count(10, 2), over: ['UGA'], named: ['TCD'] }));
  assert.deepEqual(lines(old, structuredClone(old)), []);
  assert.deepEqual(lines(undefined, old), [], 'the first copy has nothing to compare with');
  assert.deepEqual(lines(old, list(...old.items, notice('3', { disease: 'Cholera', countries: ['ZMB'], date: '2026-12-22' }))), ['1 new outbreak notice: Cholera (Zambia, 2026-12-22)']);
  assert.deepEqual(lines(old, list(...old.items, ...[3, 4, 5, 6, 7, 8].map((i) => notice(String(i), { countries: [], regional: true, disease: `D${i}` })))), ['6 new outbreak notices: D3 (African Region, 2026-12-04); D4 (African Region, 2026-12-04); D5 (African Region, 2026-12-04); D6 (African Region, 2026-12-04); D7 (African Region, 2026-12-04); and more']);
});

test('a notice we already had that comes back with another date, other countries or an end is one line', () => {
  const old = list(notice('1'), notice('2'), notice('3', { countries: [], named: ['TCD', 'ZMB'] }), notice('4', { over: ['UGA'] }));
  const now = list(notice('1', { date: '2026-12-03' }), notice('2', { date: '2026-12-02', over: ['COD'] }), notice('3', { countries: [], named: ['ZMB'] }), notice('4'));
  assert.deepEqual(lines(old, now), ['4 outbreak notices read again: another date for 2, other countries for 1, an outbreak declared over for 1, an outbreak no longer declared over for 1']);
  assert.deepEqual(lines(list(notice('1')), list(notice('1', { countries: ['UGA'] }))), ['1 outbreak notice read again: other countries for 1']);
  // The order of the countries, and WHO's sentences that we quote, are not a change in what the notice says.
  assert.deepEqual(lines(list(notice('3', { named: ['TCD', 'ZMB'], quotes: [] })), list(notice('3', { named: ['ZMB', 'TCD'], quotes: [{ text: 'x', countries: ['TCD'] }] }))), []);
  // The same notice under a new address keeps its number, and is not a new one.
  assert.deepEqual(lines(list(notice('1')), list(notice('1', { url: 'https://who.example/new' }))), []);
  // A notice about the whole world that names African countries is looked at too.
  assert.deepEqual(lines({ items: [], wider: [notice('9', { countries: undefined, named: ['TCD'] })] }, { items: [], wider: [notice('9', { countries: undefined, named: ['TCD', 'ZMB'] })] }), ['1 outbreak notice read again: other countries for 1']);
});

test('a total that changed is given with both figures, and who changed it', () => {
  const at = (c) => list(notice('1', c && { count: c }));
  assert.deepEqual(lines(at(count(12550, 6010)), at(count(12560, 6010))), ['WHO changed the total in its notice of 2026-12-04 (Ebola). Confirmed cases: 12,550, now 12,560']);
  // The same sentence, read as another number: that was us, not WHO.
  assert.deepEqual(lines(at(count(1, 1, 'the same words')), at(count(12, 2, 'the same words'))), ['We read the total in WHO’s notice of 2026-12-04 (Ebola) again. Confirmed cases: 1, now 12. Deaths: 1, now 2']);
  assert.deepEqual(lines(at(count(10, 2)), at(count(10, 2, 'other words', '2026-12-02'))), ['WHO changed the day of the total in its notice of 2026-12-04 (Ebola). It was 2026-12-01, now 2026-12-02']);
  assert.deepEqual(lines(at(count(10, 2)), at(null)), ['We can no longer read a total in WHO’s notice of 2026-12-04 (Ebola). It was 10 confirmed cases and 2 deaths']);
  assert.deepEqual(lines(at(null), at(count(10, 2))), ['1 outbreak notice read again: a total we did not have for 1']);
});

test('a notice that WHO took off its list is said once, on the first day', () => {
  const old = list(notice('1'), notice('2')), now = list(notice('1'), notice('2', { missing: '2026-12-23' }));
  assert.deepEqual(lines(old, now), ['1 outbreak notice no longer on WHO’s list: Ebola (DR Congo, 2026-12-04)']);
  assert.deepEqual(lines(now, structuredClone(now)), []);
  const world = (more) => ({ items: [], wider: [notice('9', { countries: undefined, named: ['TCD'], disease: 'Mpox', ...more })] });
  assert.deepEqual(lines(world(), world({ missing: '2026-12-23' })), ['1 outbreak notice no longer on WHO’s list: Mpox (worldwide, 2026-12-04)']);
});

test('these lines are about notices, so none of them counts as a change in the figures', () => {
  const old = list(notice('1', { disease: LONG, count: count(13392, 6710) }), notice('2', { count: count(10, 2) }), notice('3'));
  const now = list(notice('1', { disease: LONG, count: count(13400, 6712), date: '2026-12-05', over: ['COD'] }), notice('2'), notice('3', { missing: '2026-12-23' }), notice('4'));
  const run = { at: '2026-12-23T04:00:00Z', changes: lines(old, now) };
  assert.equal(run.changes.length, 5);
  assert.equal(lastFigureChange([run], ['2026-12-01']), '2026-12-01');
  // The site puts every date inside a line into words.
  assert.ok(changesOf([run], () => '4 Dec 2026').every((c) => !/\d{4}-\d\d-\d\d/.test(c.text)));
  // No sentence of ours has more than 25 words.
  for (const l of run.changes) for (const s of l.split(/\. /)) assert.ok(s.split(/\s+/).length <= 25, s);
});

test('the notices we hold now give no line against themselves', () => {
  const now = JSON.parse(readFileSync(new URL('../src/data/generated/signals.json', import.meta.url), 'utf8'));
  assert.deepEqual(noticeLines(now, structuredClone(now), (iso) => iso), []);
});

test('a survey older than the newest we had is not called new', () => {
  const surveys = (...l) => ({ surveys: Object.fromEntries(l.map(([year, label]) => [label, { year, label }])) });
  const had = surveys([2021, '2021 DHS'], [2017, '2017-18 MIS']);
  assert.deepEqual(surveyLines(had, surveys([2021, '2021 DHS'], [2010, '2010 DHS'], [2025, '2025 DHS']), 'Burkina Faso'), ['Older survey added for Burkina Faso: 2010 DHS', 'New survey for Burkina Faso: 2025 DHS']);
  // A survey that leaves because only the last three are kept is not a change worth a line.
  assert.deepEqual(surveyLines(had, surveys([2021, '2021 DHS']), 'Burkina Faso'), []);
  assert.deepEqual(surveyLines({ surveys: {} }, surveys([2010, '2010 DHS']), 'Chad'), ['New survey for Chad: 2010 DHS']);
  assert.deepEqual(surveyLines(undefined, had, 'Chad'), []);
});
