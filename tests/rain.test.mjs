// Rain watch: sums, circle sizes and the sentence under the map, on a small example and on today's data.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FULL, FULL_R, bars, gaps, radius, rainSays, shown, total } from '../src/lib/rain.ts';

const a = { s: 'zmb', c: 'Lusaka', n: 'Zambia', r: 'Southern', v: [0, 10, null, 5, 60, 2] };
const b = { s: 'egy', c: 'Cairo', n: 'Egypt', r: 'North', v: [0, 0, 0, 0, 0, 0] };

test('totals split at today, and a missing day is counted, not guessed', () => {
  assert.equal(shown(a, 'past', 0, 4), 15);
  assert.equal(shown(a, 'next', 0, 4), 62);
  assert.equal(shown(a, 'day', 1, 4), 10);
  assert.equal(shown(a, 'day', 2, 4), null);
  assert.equal(gaps(a.v, 0, 4), 1);
});
test('twice the rain is twice the area', () => {
  assert.equal(radius(FULL.next, 'next'), FULL_R);
  assert.ok(Math.abs(radius(40, 'next') ** 2 / radius(20, 'next') ** 2 - 2) < 1e-9);
  assert.equal(radius(0, 'day'), 0);
});
test('the sentence says forecast days as a possibility and past days as an estimate', () => {
  assert.equal(rainSays([a, b], 'next', 0, 4, ''), '1 of 2 capitals may get 50 mm or more. The most: Lusaka, 62 mm.');
  assert.equal(rainSays([a, b], 'day', 1, 4, '24 Dec'), '24 Dec: 1 of 2 capitals had 10 mm or more. The most: Lusaka, 10 mm.');
  assert.equal(rainSays([b], 'day', 1, 4, '24 Dec'), '24 Dec: 0 of 1 capital had 10 mm or more. Almost no rain anywhere.');
  assert.equal(rainSays([a], 'day', 2, 4, '25 Dec'), 'The weather service gave no figures for this day.');
});
test('two capitals with the same printed figure are both named', () => {
  const at = (c, ...v) => ({ s: c, c, n: c, r: 'Central', v });
  const two = [at('Porto-Novo', 6.91, 30), at('Brazzaville', 6.9, 29.6), at('Lomé', 6.8, 1)];
  assert.equal(rainSays(two, 'day', 0, 1, '1 Dec'), '1 Dec: 0 of 3 capitals had 10 mm or more. The most: Porto-Novo and Brazzaville, 6.9 mm each.');
  assert.equal(rainSays(two, 'next', 0, 1, ''), '0 of 3 capitals may get 50 mm or more. The most: Porto-Novo and Brazzaville, 30 mm each.');
  assert.equal(rainSays([at('A', 2), at('B', 2), at('C', 2), at('D', 2), at('E', 1)], 'past', 0, 1, ''), '0 of 5 capitals had 200 mm or more. The most: 4 capitals, 2 mm each.');
});
test('dry and missing days draw no bar', () => {
  assert.equal((bars(a.v, 0, 6, 60, 4, 30).match(/M/g) ?? []).length, 4);
});
test('today’s file has 30 past days and 7 to come for every capital, with sums that agree', () => {
  const rain = JSON.parse(fs.readFileSync(new URL('../src/data/generated/rainfall.json', import.meta.url)));
  assert.equal(rain.cities.length, 54);
  for (const c of rain.cities) {
    const today = c.days.findIndex(([d]) => d >= rain.today);
    assert.equal(today, 30, `${c.city}: ${today} past days`);
    assert.equal(c.days.length - today, 7, c.city);
    const v = c.days.map(([, x]) => x);
    assert.ok(Math.abs(total(v, 0, today) + total(v, today, v.length) - v.reduce((t, x) => t + (x ?? 0), 0)) < 0.2, c.city);
  }
});
