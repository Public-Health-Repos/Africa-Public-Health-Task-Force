// Cases and deaths for every 100,000 people: how a rate is worked out, written and added up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { per100k, rateDecimals, rateSeries, rateText, sayRate, together } from '../src/lib/percapita.ts';

test('a rate needs the population of the same year', () => {
  assert.equal(per100k(50, 1_000_000), 5);
  assert.equal(per100k(0, 1_000_000), 0);
  for (const people of [null, undefined, 0]) assert.equal(per100k(50, people), null);
  // The population of 2001 is not known, so 2001 has no rate. A neighbouring year is never used instead.
  assert.deepEqual(rateSeries([[2000, 10], [2001, 20], [2002, 30]], [[2000, 100_000], [2002, 200_000]]), [[2000, 10], [2002, 15]]);
  assert.deepEqual(rateSeries([[2000, 10]], undefined), []);
});

test('small rates keep their digits, and none is written as zero unless it is', () => {
  assert.deepEqual([214.4, 8, 0.04, 0.004, 0].map(sayRate), ['214', '8', '0.04', '0.004', '0']);
  assert.deepEqual([214.4, 8, 0.04, 0.004, 0].map(rateText), ['214', '8', '0.04', '0.004', '0']);
  assert.deepEqual([0, 0.0004, 0.002, 0.5, 1, 99.9, 100].map(rateDecimals), [0, 4, 3, 2, 1, 1, 0]);
});

test('several countries together are all cases over all people, and never the average of the rates', () => {
  const t = together([{ n: 100, people: 1_000_000 }, { n: 900, people: 1_000_000 }, { n: 0, people: 8_000_000 }]);
  assert.deepEqual([t.n, t.people, t.rate], [1000, 10_000_000, 10]);
  // A country whose population is not known is left out of both sides.
  assert.equal(together([{ n: 100, people: 1_000_000 }, { n: 5000, people: null }]).rate, 10);
  assert.equal(together([]).rate, null);
});
