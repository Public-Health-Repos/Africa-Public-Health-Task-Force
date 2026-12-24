/** A figure is rounded once, when a page prints it. Until 24 December 2026 it was rounded twice, and some last digits were wrong. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { allForPages, forPages, kept, NOUGHT, rounded } from '../src/lib/figures.ts';
import { signOf } from '../src/lib/signs.ts';
import { readIndicator, readWorldBank } from '../scripts/lib/parse.mjs';
import { describe, diffSeries } from '../scripts/lib/gate.mjs';
import { measureLines } from '../scripts/lib/record.mjs';

const isos = new Set(['GHA', 'DZA', 'KEN']);
const print = (v, d) => v.toLocaleString('en-GB', { maximumFractionDigits: d, useGrouping: false });

test('WHO’s figure and its range are kept to the last digit', () => {
  const row = { SpatialDim: 'GHA', TimeDim: 2024, NumericValue: 14.546162, Low: 12.3456789, High: 16.98765432, Value: '14.5 [12.3-17.0]', Date: '2026-05-01T00:00:00Z' };
  const got = readIndicator([row], { code: 'X' }, isos);
  assert.deepEqual(got.series.B.GHA, [[2024, 14.546162]]);
  assert.deepEqual(got.range.B.GHA, [[2024, 12.3456789, 16.98765432]]);
  assert.equal(print(got.series.B.GHA[0][1], 1), '14.5');
});
test('so is the World Bank’s', () => {
  const many = Array.from({ length: 50 }, (_, i) => `C${String(i).padStart(2, '0')}`);
  const answer = [{ pages: 1, lastupdated: '2026-10-01' }, many.map((iso) => ({ indicator: { id: 'X' }, countryiso3code: iso, date: '2010', value: 1.9470588317966 }))];
  assert.deepEqual(readWorldBank(answer, { code: 'X', decimals: 1 }, new Set(many)).series.C07, [[2010, 1.9470588317966]]);
});
test('no number in our copy of the sources is shorter than it was when we read it: nothing in the code that reads them rounds a figure', () => {
  const code = readFileSync(new URL('../scripts/lib/parse.mjs', import.meta.url), 'utf8');
  const reading = code.slice(code.indexOf('export function readIndicator'), code.indexOf('export function readReadiness'));
  assert.doesNotMatch(reading.replace(/^\s*(\/\/|\*|\/\*).*$/gm, ''), /\bround\(|toFixed|toPrecision/);
});
test('a figure made shorter for a small file is still printed the same', () => {
  assert.equal(kept(14.546162), 14.546);
  assert.equal(kept(14.55), 14.55);
  assert.equal(kept(14.5), 14.5);
  assert.equal(kept(0), 0);
  // It never becomes nought. That word means "none" on the pages.
  assert.equal(kept(0.001, 1), 0.001);
  let seed = 7;
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 20_000; i++) {
    const v = next() * 10 ** Math.floor(next() * 5), x = kept(v, 2);
    for (const d of [0, 1, 2]) assert.equal(print(x, d), print(v, d), `${v} with ${d} decimals`);
    assert.ok(Math.abs(x - v) <= 0.005 + 1e-9, `${v}`);
  }
});
test('it rounds as the pages print', () => {
  for (const [v, d] of [[0.045, 2], [1.005, 2], [8.345, 2], [37.349999999999994, 1], [2.5, 0], [14.546162, 1]]) assert.equal(rounded(v, d), Number(print(v, d)), `${v}`);
});
test('what WHO prints as 0 counts as 0 on the pages, and everything else stays as it is', () => {
  const m = { label: 'x', series: { DZA: [[2012, 0.0035], [2013, 0], [2014, 0.005], [2015, 7.123456]] }, range: { DZA: [[2014, 0.0011, 0.0123456]] }, bySex: { F: { DZA: [[2014, 0.004]] }, M: { DZA: [[2014, 1.23456]] } } };
  const before = structuredClone(m), got = forPages(m);
  assert.deepEqual(got.series.DZA, [[2012, 0], [2013, 0], [2014, NOUGHT], [2015, 7.123456]]);
  assert.deepEqual(got.range.DZA, [[2014, 0, 0.0123456]]);
  assert.deepEqual(got.bySex, { F: { DZA: [[2014, 0]] }, M: { DZA: [[2014, 1.23456]] } });
  assert.equal(got.label, 'x');
  assert.ok(!('rangeBySex' in got));
  assert.deepEqual(m, before);
  assert.deepEqual(allForPages({ a: m }), { a: got });
});

const cut = { GHA: [[2023, 14.12], [2024, 14.55]], KEN: [[2024, 9.3]] };
const full = { GHA: [[2023, 14.123456], [2024, 14.546162]], KEN: [[2024, 9.2987]] };
test('a figure that only has more digits now was not revised by its publisher', () => {
  assert.equal(describe('Obesity', diffSeries(cut, full)), null);
  assert.deepEqual(measureLines({ label: 'Obesity', series: cut, range: { GHA: [[2024, 12.35, 16.99]] } }, { label: 'Obesity', series: full, range: { GHA: [[2024, 12.3456789, 16.98765432]] } }, 'Obesity'), []);
});
test('one that is another figure was, on the same day too', () => {
  const moved = structuredClone(full); moved.GHA[1][1] = 14.556162;
  assert.equal(describe('Obesity', diffSeries(cut, moved)), 'Obesity: 1 revised, in 1 country');
  // Once our copy has all the digits, every other digit counts.
  const last = structuredClone(full); last.GHA[1][1] = 14.546163;
  assert.equal(describe('Obesity', diffSeries(full, last)), 'Obesity: 1 revised, in 1 country');
  // Only the last digits that a computer makes up do not.
  assert.equal(describe('Population growth', diffSeries({ DZA: [[2010, 1.9470588317966]] }, { DZA: [[2010, 1.9470588317968]] })), null);
  // And a figure that loses digits is another figure.
  assert.equal(describe('Obesity', diffSeries(full, cut)), 'Obesity: 3 revised, in 2 countries');
});
test('a range whose two ends are the same is kept for the file, and no picture draws it', () => {
  const m = forPages({ series: { COM: [[2024, 100], [2025, 100]] }, range: { COM: [[2024, 100, 100], [2025, 100, 120]] }, signs: { COM: [[2024, '<', '<', '<'], [2025, '<', '<', '']] } });
  assert.deepEqual(m.range.COM.map(([y]) => y), [2025]);
  assert.deepEqual(m.flat.COM.map(([y]) => y), [2024]);
  assert.deepEqual(m.flat.COM[0].slice(1).map((v) => signOf(v)), ['<', '<']);
  // Where no range is flat there is no such field, and a measure that has been through it stays as it is.
  assert.equal(forPages({ series: { COM: [[2025, 5]] }, range: { COM: [[2025, 4, 6]] } }).flat, undefined);
});
