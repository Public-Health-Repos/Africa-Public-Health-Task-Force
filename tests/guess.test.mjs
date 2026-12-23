import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { questions, toRound, put, blank, straight, finished, mark, SHOWN_TO } from '../src/lib/guess.ts';

const data = JSON.parse(readFileSync(new URL('../src/data/generated/indicators.json', import.meta.url)));
const ind = data.indicators ?? data;
const q = questions[0];
const line = (from, to, f) => Array.from({ length: to - from + 1 }, (_, i) => [from + i, f(from + i)]);

test('A drawing joins its points with straight lines and never leaves a gap', () => {
  const r = toRound(q, line(2000, 2020, (y) => 100 - (y - 2000)), 0);
  let d = blank(r);
  assert.equal(finished(d), false);
  d = put(d, r.years.indexOf(2010), 50);
  assert.deepEqual(d.slice(r.known - 1, r.years.indexOf(2010) + 1), [95, 86, 77, 68, 59, 50]);
  d = put(d, r.years.length - 1, 50);
  assert.ok(finished(d) && d.slice(r.known - 1).every((v) => v != null));
});

test('A perfect drawing is 0 away, and a flat line is marked as no better than a flat line', () => {
  const r = toRound(q, line(2000, 2020, (y) => 100 - 2 * (y - 2000)), 0);
  const perfect = mark(q, r, straight(r, 60));
  assert.ok(perfect.off < 1e-9 && perfect.better && perfect.close);
  const flat = mark(q, r, straight(r, r.values[r.known - 1]));
  assert.ok(Math.abs(flat.off - flat.flat) < 1e-9 && !flat.better);
  assert.equal(flat.went, 'better');
  assert.equal(mark({ ...q, up: true }, r, straight(r, r.values[r.known - 1])).went, 'worse');
});

test('The axis never gives the answer away unless the figures would not fit', () => {
  const falls = toRound(q, line(2000, 2020, (y) => 200 - 9 * (y - 2000)), 0);
  const same = toRound(q, line(2000, 2020, (y) => (y <= SHOWN_TO ? 200 - 9 * (y - 2000) : 150)), 0);
  assert.equal(falls.top, same.top);
  const rises = toRound(q, line(2000, 2020, (y) => 10 + 9 * (y - 2000)), 0);
  assert.ok(rises.top >= 190);
});

test('Every question has a long enough series for every country WHO covers, and its figures fit the axis', () => {
  for (const x of questions) {
    assert.ok(ind[x.key], x.key);
    assert.equal(ind[x.key].dir === 'better', x.up, `${x.key}: which way is good`);
    for (const [iso, s] of Object.entries(ind[x.key].series)) {
      const r = toRound(x, s, ind[x.key].decimals, ind[x.key].range?.[iso]);
      assert.ok(r, `${x.key} ${iso}`);
      assert.ok(Math.max(...r.values.map((v) => v ?? 0)) <= r.top, `${x.key} ${iso} does not fit`);
    }
  }
});
