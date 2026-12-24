/** The gate must let normal updates through and stop broken ones. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { compareSeries, compareNotices, checkRain, compareReadiness, decide, diffSeries, describe, HOLD_DAYS } from '../scripts/lib/gate.mjs';

const make = (f, years = 20, n = 30) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`C${i}`, Array.from({ length: years }, (_, k) => [2000 + k, f(i, k)])]));
const base = make((i, k) => 50 + i - k * 0.5);

test('a normal yearly update passes', () => {
  const next = make((i, k) => (50 + i - k * 0.5) * 1.02, 21);
  assert.deepEqual(compareSeries(base, next, { unit: '% of children' }), { refuse: [], hold: [] });
});

test('impossible values are refused outright', () => {
  const next = structuredClone(base);
  next.C3[4][1] = -2;
  assert.match(compareSeries(base, next, {}).refuse[0], /impossible/);
  next.C3[4][1] = 480;
  assert.match(compareSeries(base, next, { unit: '% of adults' }).refuse[0], /impossible/);
  assert.deepEqual(compareSeries(base, next, { unit: 'cases' }).refuse, []);
  assert.match(compareSeries(base, {}, {}).refuse[0], /empty/);
});

test('missing countries, lost years and a changed unit are held', () => {
  const fewer = structuredClone(base);
  for (const c of ['C1', 'C2', 'C3']) delete fewer[c];
  assert.ok(compareSeries(base, fewer, {}).hold.some((r) => /countries disappeared/.test(r)));
  assert.ok(compareSeries(base, make((i, k) => 50 + i - k * 0.5, 15), {}).hold.some((r) => /went back/.test(r)));
  assert.ok(compareSeries(base, make((i, k) => (50 + i - k * 0.5) * 10), {}).hold.some((r) => /moved by more than/.test(r)));
});

test('a held version is accepted only when it keeps coming back', () => {
  const v = { refuse: [], hold: ['3 countries disappeared'] };
  let held;
  for (let d = 1; d < HOLD_DAYS; d++) {
    const r = decide(v, { a: 1 }, held, `2026-12-0${d}`);
    assert.equal(r.action, 'hold');
    held = r.held;
  }
  // Several runs on one day count once.
  assert.equal(decide(v, { a: 1 }, held, held.days.at(-1)).action, 'hold');
  assert.equal(decide(v, { a: 1 }, held, '2026-12-09').action, 'accept');
  // Another doubt about another version starts the count again.
  assert.equal(decide({ refuse: [], hold: ['4 countries disappeared'] }, { a: 2 }, held, '2026-12-09').action, 'hold');
  // The same doubt goes on. A source that corrects some other figure every day would otherwise be kept waiting for ever.
  assert.equal(decide(v, { a: 2 }, held, '2026-12-09').action, 'accept');
  assert.equal(decide({ refuse: ['x'], hold: [] }, { a: 1 }, held, '2026-12-09').action, 'refuse');
});

test('outbreak notices cannot go back in time', () => {
  const now = Date.parse('2026-12-23');
  const n = (date, i) => ({ date, url: `u${i}` });
  const prev = { items: [n('2026-12-18', 1), n('2026-12-04', 2), n('2026-11-06', 3), n('2026-10-06', 4), n('2026-09-06', 5)] };
  assert.deepEqual(compareNotices(prev, { items: [n('2026-12-20', 9), ...prev.items] }, now), { refuse: [], hold: [] });
  assert.equal(compareNotices(prev, { items: prev.items.slice(1) }, now).hold.length, 1);
  assert.equal(compareNotices(prev, { items: [] }, now).refuse.length, 1);
  // A notice that moves to the wider list has not disappeared.
  assert.deepEqual(compareNotices(prev, { items: prev.items.slice(0, 1), wider: prev.items.slice(1) }, now).hold, []);
});

test('rainfall needs every capital, enough days and believable amounts', () => {
  const city = (v = 1, days = 37) => ({ days: Array.from({ length: days }, (_, i) => [`d${i}`, v]) });
  assert.deepEqual(checkRain({ cities: [city(), city()] }, 2).refuse, []);
  assert.equal(checkRain({ cities: [city()] }, 2).refuse.length, 1);
  assert.equal(checkRain({ cities: [city(null), city()] }, 2).refuse.length, 1);
  assert.equal(checkRain({ cities: [city(9999), city()] }, 2).refuse.length, 1);
  assert.equal(checkRain({ cities: [city(1, 10), city()] }, 2).refuse.length, 1);
});

test('readiness scores stay between 0 and 100', () => {
  const list = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`C${i}`, { total: [[2025, 50]], caps: { C01: 40 } }]));
  assert.deepEqual(compareReadiness(null, { countries: list, latestYear: 2025 }), { refuse: [], hold: [] });
  const bad = structuredClone(list);
  bad.C1.caps.C01 = 140;
  assert.equal(compareReadiness(null, { countries: bad, latestYear: 2025 }).refuse.length, 1);
  assert.equal(compareReadiness({ countries: list, latestYear: 2026 }, { countries: list, latestYear: 2025 }).hold.length, 1);
});

test('changes are counted and put into words', () => {
  const next = structuredClone(base);
  next.C0[0][1] += 1;
  next.C1.push([2020, 7]);
  next.C2.pop();
  const d = diffSeries(base, next);
  assert.deepEqual([d.added, d.revised, d.removed, d.countries, d.newest], [1, 1, 1, 3, 2020]);
  assert.equal(describe('Measles', d), 'Measles: 1 new figure (to 2020), 1 revised, 1 withdrawn, in 3 countries');
  assert.equal(describe('Measles', diffSeries(base, base)), null);
});
