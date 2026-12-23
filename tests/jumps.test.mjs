/** Estimates that leap everywhere at once point to a new method. Those years must not be compared. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sharedJumps } from '../scripts/lib/jumps.mjs';
import { renderLineChart } from '../src/lib/linechart.ts';

const read = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url)));
const make = (f, n = 30) => ({ kind: 'estimate', series: Object.fromEntries(Array.from({ length: n }, (_, i) => [`C${i}`, f(i)])) });

test('a leap shared by most countries is found, even across a missing year', () => {
  const ind = make((i) => [[2019, 100 + i], [2020, 101 + i], [2021, 99 + i], [2023, (99 + i) * 1.9]]);
  assert.deepEqual(sharedJumps(ind), [{ from: 2021, to: 2023, up: true, n: 30, share: 100 }]);
});

test('ordinary change, a leap in a few countries and reported case counts are left alone', () => {
  assert.deepEqual(sharedJumps(make((i) => [[2019, 100 + i], [2020, 110 + i], [2021, 90 + i]])), []);
  assert.deepEqual(sharedJumps(make((i) => [[2020, 100], [2021, i < 10 ? 300 : 101]])), []);
  assert.deepEqual(sharedJumps({ ...make(() => [[2020, 100], [2021, 300]]), kind: 'reported' }), []);
});

test('the list of changed methods is well formed', () => {
  // Whether each entry still matches WHO's figures is a question for the nightly review, which raises a flag.
  // A test must not ask it: WHO may revise a series on any day, and a failed test stops the site from being published.
  const { indicators } = read('src/data/generated/indicators.json');
  for (const [k, m] of Object.entries(read('src/data/method-changes.json'))) {
    assert.ok(indicators[k], `${k} is a measure we publish`);
    assert.ok(Number.isInteger(m.from) && m.from > 1990 && m.from < 2100, `${k} has a year`);
    assert.ok(m.note.length > 40 && m.note.endsWith('.'), `${k} has a note in plain words`);
  }
});

test('a chart draws lone points, joins gaps faintly and never joins across a new method', () => {
  const line = (values, breakAt) => renderLineChart({ x: [2018, 2019, 2020, 2021, 2022], breakAt, series: [{ name: 'a', values }] });
  const lone = line([5, null, 6, null, 7]);
  assert.equal((lone.match(/lc-dot/g) ?? []).length, 3);
  assert.equal((lone.match(/lc-gap/g) ?? []).length, 1);
  assert.equal((lone.match(/M[\d.,]+L[\d.,]+M[\d.,]+L/g) ?? []).length, 1);
  const cut = line([5, 6, 7, null, 14], 2022);
  assert.ok(!cut.includes('lc-gap'));
  assert.ok(line([5, 6, 7, null, 14]).includes('lc-gap'));
  assert.ok(!line([5, 6, 7, 8, 9]).includes('lc-dot'));
  // Without a missing year in between, the break still lifts the pen.
  assert.equal((line([5, 6, 7, 13, 14], 2021).match(/M/g) ?? []).length, 2);
});
