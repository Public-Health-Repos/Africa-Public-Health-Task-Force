// Two tests that show a survey to doubt: regions that have each other's names, and a survey far out of line with the others.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LASTING, SLOW, bestTotal, outOfLine, strangeNames } from '../scripts/lib/doubts.mjs';
import { SUBNATIONAL } from '../scripts/lib/catalogue.mjs';
import { NEVER, SEASONAL } from '../src/lib/survey.ts';

const { countries } = JSON.parse(readFileSync(new URL('./fixtures/survey-names.json', import.meta.url)));
/** The same surveys with other names on one survey's regions. */
const renamed = (c, survey, other) => ({ ...c, measures: Object.fromEntries(Object.entries(c.measures).map(([k, l]) => [k, l.map((s) => (s.survey !== survey ? s : { ...s, rows: s.rows.map(([n, v]) => [other(n), v]) }))])) });

test('Sierra Leone 2013: regions with each other’s names are noticed', () => {
  const { measures, surveys } = countries.SLE;
  const found = strangeNames(measures, surveys);
  assert.ok(found.some((s) => s.survey === 'SL2013DHS' && s.beside === 'SL2016MIS'));
  assert.ok(found[0].gain > 0.8);
});

test('two surveys with the right names are left alone, until the names are moved', () => {
  const c = countries.GIN;
  assert.deepEqual(strangeNames(c.measures, c.surveys), []);
  const names = c.measures.electricity[0].rows.map((r) => r[0]);
  const next = new Map(names.map((n, i) => [n, names[(i + 1) % names.length]]));
  const moved = renamed(c, 'GN2024DHS', (n) => next.get(n) ?? n);
  assert.ok(strangeNames(moved.measures, moved.surveys).some((s) => s.survey === 'GN2024DHS'));
});

test('too few regions, too few figures or too many years between them: no test, and no alarm', () => {
  const { measures, surveys } = countries.SLE;
  assert.deepEqual(strangeNames(measures, surveys, { years: 2 }), []);
  assert.deepEqual(strangeNames({ electricity: measures.electricity, water: measures.water }, surveys), []);
  assert.deepEqual(strangeNames(Object.fromEntries(Object.entries(measures).map(([k, l]) => [k, l.map((s) => ({ ...s, rows: s.rows.slice(0, 4) }))])), surveys), []);
  assert.deepEqual(strangeNames({}, {}), []);
});

test('the best way of giving out the names is the best of all ways', () => {
  const orders = (n) => (n === 1 ? [[0]] : orders(n - 1).flatMap((p) => Array.from({ length: n }, (_, i) => [...p.slice(0, i), n - 1, ...p.slice(i)])));
  let x = 7;
  const next = () => (x = (x * 48271) % 2147483647) % 30;
  for (let k = 0; k < 60; k++) {
    const n = 1 + (k % 6);
    const cost = Array.from({ length: n }, () => Array.from({ length: n }, next));
    assert.equal(bestTotal(cost), Math.min(...orders(n).map((p) => p.reduce((t, j, i) => t + cost[i][j], 0))));
  }
});

test('a survey is out of line when it is far to one side of the survey before and the survey after', () => {
  const at = (...v) => v.map(([year, value]) => ({ survey: `S${year}`, year, value }));
  // Homes with electricity in Mali. Without 2021, the survey of 2018 is in line.
  assert.deepEqual(outOfLine(at([2015, 38.1], [2018, 50.9], [2021, 29.9], [2023, 49.5])), ['S2021']);
  assert.deepEqual(outOfLine(at([2023, 49.5], [2021, 29.9], [2018, 50.9], [2015, 38.1])), ['S2021'], 'in any order');
  // A steady rise, however fast, and the newest survey, which nothing follows yet.
  assert.deepEqual(outOfLine(at([2005, 10], [2010, 35], [2015, 60], [2020, 85])), []);
  assert.deepEqual(outOfLine(at([2005, 50], [2010, 51], [2015, 90])), []);
  assert.deepEqual(outOfLine(at([2005, 50], [2010, 41], [2015, 50])), [], 'nine points are not enough');
  assert.deepEqual(outOfLine(at([2005, 50])), []);
  assert.deepEqual(outOfLine([]), []);
});

test('every measure has at most one rule about time, and every rule is about a measure that exists', () => {
  const keys = new Set(SUBNATIONAL.map((m) => m.key));
  for (const k of [...SLOW, ...LASTING, ...SEASONAL, ...NEVER]) assert.ok(keys.has(k), k);
  for (const k of SLOW) assert.ok(!SEASONAL.has(k) && !NEVER.has(k), k);
});
