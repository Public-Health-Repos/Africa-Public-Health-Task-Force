/** WHO's running totals: which sentences are read, which are refused, and what is said about growth. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { countryFinder, readCount } from '../scripts/lib/parse.mjs';
import { groupNotices } from '../src/lib/events.ts';
import { about, between, diedInHundred, ENOUGH, running, sayCount, sayPace } from '../src/lib/counts.ts';

const read = (f) => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
const countries = read('src/data/countries.json');
const find = countryFinder(countries);
const get = (says, out = '2026-12-18', title = ['COD']) => { const c = readCount([].concat(says), out, find, title); return c && [c.at, c.cases, c.deaths, c.of]; };

test('the ways WHO writes a running total are read', () => {
  assert.deepEqual(get('As of 15 December 2026, a total of 13 392 confirmed cases, including 6710 deaths (crude case fatality ratio: 50.1%) and 3782 recoveries, had been reported across 69 health zones.'), ['2026-12-15', 13392, 6710, 'COD']);
  assert.deepEqual(get('As of 2 December 2026, 12 550 confirmed cases, including 6209 confirmed deaths (crude case fatality ratio: 49.5%), had been reported.', '2026-12-04'), ['2026-12-02', 12550, 6209, 'COD']);
  assert.deepEqual(get('As of 6 October 2026, the country has recorded 8728 confirmed cases and 4205 confirmed deaths, corresponding to a CFR of 48.2%.', '2026-10-08'), ['2026-10-06', 8728, 4205, 'COD']);
  assert.deepEqual(get('As of 6 June, a total of 515 confirmed cases, with 91 deaths among these confirmed cases, have been reported from the Democratic Republic of the Congo; Uganda has reported 19 confirmed cases including two deaths.', '2026-06-08', ['COD', 'UGA']), ['2026-06-06', 515, 91, 'COD']);
  assert.deepEqual(get('As of 1,234 tests. As of 3 May 2026, a total of 1,234 confirmed cases, including 56 deaths, have been reported.', '2026-05-05'), ['2026-05-03', 1234, 56, 'COD']);
});

test('a total without a year belongs to the year before when its day has not come yet', () => {
  assert.equal(get('As of 28 December, a total of 40 confirmed cases, including 12 deaths, have been reported.', '2027-01-08')[0], '2026-12-28');
});

test('a sentence that leaves any doubt gives no number', () => {
  for (const [why, s, out, title] of [
    ['suspected cases', 'As of 27 May, a total of 906 suspected cases and 223 deaths among suspected cases have been reported.', '2026-05-29'],
    ['deaths among others', 'As of 27 May 2026, 40 confirmed cases and 223 deaths among suspected cases have been reported.', '2026-05-29'],
    ['something stands between the two numbers', 'As of 29 May, a total of 134 confirmed cases, including nine in Uganda, with 18 deaths among the confirmed cases, have been reported across both countries.', '2026-05-29'],
    ['a number in words', 'As of 20 October 2026, a total of nine cases of BVD including one death, has been reported in Kenya.', '2026-10-23'],
    ['more deaths than cases', 'As of 1 December 2026, a total of 12 confirmed cases, including 20 deaths, have been reported.', '2026-12-04'],
    ['a day after the notice', 'As of 20 December 2026, a total of 12 confirmed cases, including 2 deaths, have been reported.', '2026-12-18'],
    ['a day long before the notice', 'As of 20 August 2026, a total of 12 confirmed cases, including 2 deaths, have been reported.', '2026-12-18'],
    ['two countries', 'As of 1 December 2026, Kenya and Uganda have reported 12 confirmed cases, including 2 deaths.', '2026-12-04'],
    ['no day', 'A total of 842 confirmed cases and 501 deaths were added.', '2026-12-18'],
  ]) assert.equal(get(s, out, title), undefined, why);
});

test('without a country in the sentence, only a headline with one country says where', () => {
  const s = 'As of 3 November 2026, a total of 10 668 confirmed cases, including 5198 deaths, have been reported across 67 health zones.';
  assert.deepEqual(get(s, '2026-11-06', ['COD', 'KEN', 'NGA']), ['2026-11-03', 10668, 5198, undefined]);
  assert.deepEqual(get(s, '2026-11-06', ['COD']), ['2026-11-03', 10668, 5198, 'COD']);
});

/** Notices of one outbreak, oldest first: [day of the total, cases, deaths, country]. */
const outbreak = (rows) => {
  const items = rows.map(([at, cases, deaths, of = 'COD'], i) => ({
    id: `n${i}`, title: 'Ebola disease', disease: 'Ebola disease', url: `https://example.org/${i}`, date: new Date(Date.parse(at) + 2 * 86_400_000).toISOString().slice(0, 10), countries: ['COD'], regional: false, summary: '',
    ...(cases != null && { count: { at, cases, deaths, ...(of && { of }), says: 'x' } }),
  }));
  return groupNotices(items.reverse())[0];
};
const plain = [['2026-06-06', 515, 91], ['2026-06-20', 900, 230], ['2026-07-04', 1500, 460], ['2026-07-18', 2900, 1000], ['2026-08-01', 3600, 1590]];

test('a row of totals becomes steps with a weekly pace', () => {
  const r = running(outbreak(plain));
  assert.equal(r.counts.length, 5);
  assert.equal(r.of, 'COD');
  assert.equal(r.without, 0);
  assert.deepEqual(r.steps.map((s) => [s.days, s.cases, s.deaths, s.week]), [[14, 385, 139, 192.5], [14, 600, 230, 300], [14, 1400, 540, 700], [14, 700, 590, 350]]);
  assert.equal(sayPace(r), 'Between 18 Jul and 1 Aug 2026 the count grew by about 350 confirmed cases a week. It grew fastest between 4 and 18 Jul 2026: about 700 a week.');
});

test('a number that was misread cannot bend the row, whether it is too high or too low', () => {
  const at = (i, row) => plain.map((r, k) => (k === i ? row : r));
  for (const r of [at(1, ['2026-06-20', 90000, 230]), at(3, ['2026-07-18', 29, 10]), at(4, ['2026-08-01', 1, 0])]) {
    const got = running(outbreak(r));
    assert.equal(got.counts.length, 4);
    assert.equal(got.without, 1);
    for (const s of got.steps) assert.ok(s.cases >= 0 && s.deaths >= 0 && s.days > 0);
  }
});

test('totals of another country stay out, and few totals make no chart', () => {
  const r = running(outbreak([...plain, ['2026-08-15', 4000, 1700, 'UGA'], ['2026-08-29', 4100, 1800, null]]));
  assert.deepEqual(r.counts.map((c) => c.cases), [515, 900, 1500, 2900, 3600, 4100]);
  assert.equal(running(outbreak(plain.slice(0, ENOUGH - 1))), undefined);
  assert.equal(running(outbreak(plain.map(([d]) => [d, null]))), undefined);
  assert.equal(running(outbreak(plain.map(([d, c, x]) => [d, c, x, null]))), undefined);
});

test('the sentences stay true at the edges', () => {
  const c = { at: '2026-12-15', cases: 13392, deaths: 6710, says: '' };
  assert.equal(sayCount(c, 'Democratic Republic of the Congo'), 'By 15 Dec 2026 WHO had counted 13,392 confirmed cases in the Democratic Republic of the Congo. 6,710 of these people had died.');
  assert.match(sayCount({ ...c, cases: 1, deaths: 1 }, 'Kenya'), /1 confirmed case in Kenya\. One of these people had died\.$/);
  assert.match(sayCount({ ...c, cases: 9, deaths: 0 }, 'Kenya'), /None of these people had died\.$/);
  assert.equal(diedInHundred(c), 50);
  assert.equal(between('2026-12-28', '2027-01-09'), '28 Dec 2026 and 9 Jan 2027');
  assert.deepEqual([about(453.4), about(47.6), about(0)], ['450', '48', '0']);
  const still = running(outbreak([...plain, ['2026-08-15', 3600, 1600]]));
  assert.match(sayPace(still), /^Between 1 and 15 Aug 2026 no confirmed case was added\. It grew fastest/);
  const rising = running(outbreak(plain.slice(0, 4)));
  assert.match(sayPace(rising), /as fast as it has ever grown\.$/);
});

test('in the notices we hold, each total stands in the sentence kept with it', () => {
  const { items } = read('src/data/generated/signals.json');
  for (const s of items.filter((x) => x.count)) {
    const figures = s.count.says.replace(/(\d)[ ,](?=\d{3}\b)/g, '$1');
    assert.ok(figures.includes(String(s.count.cases)) && figures.includes(String(s.count.deaths)), s.id);
    assert.ok(s.count.at <= s.date && s.count.deaths <= s.count.cases, s.id);
  }
  for (const e of groupNotices(items)) {
    const r = running(e);
    if (r) for (const s of r.steps) assert.ok(s.days > 0 && s.cases >= 0 && s.deaths >= 0, e.disease);
  }
});
