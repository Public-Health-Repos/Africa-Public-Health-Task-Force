/** Statistics and the measles model, checked against known answers. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { quantile, median, rng, normal, binomial, drawFromRange, rankRanges, placesOf, ranks, spearman, spearmanRange, chanceOfChange, mean, seedOf } from '../src/lib/stats.ts';
import { outbreaks, exactFinalSize, classroom, unprotected, firstSpread } from '../src/lib/measles.ts';

const near = (a, b, tol, what = '') => assert.ok(Math.abs(a - b) <= tol, `${what} got ${a}, wanted ${b}`);

test('quantiles match R and NumPy', () => {
  assert.equal(quantile([1, 2, 3, 4], 0.25), 1.75);
  assert.equal(quantile([3, 1, 2], 0.9), 2.8);
  assert.equal(median([5, 1, 3, 9]), 4);
});

test('random numbers repeat, and have the right shape', () => {
  assert.deepEqual(Array.from({ length: 3 }, rng(7)), Array.from({ length: 3 }, rng(7)));
  assert.notEqual(seedOf('ZMB'), seedOf('NGA'));
  const r = rng(1);
  const z = Array.from({ length: 40000 }, () => normal(r));
  near(mean(z), 0, 0.02, 'mean');
  near(mean(z.map((v) => v * v)), 1, 0.03, 'variance');
  const b = Array.from({ length: 20000 }, () => binomial(r, 30, 0.2));
  near(mean(b), 6, 0.06, 'binomial mean');
});

test('draws from a published range leave the right share outside each end', () => {
  const r = rng(3);
  for (const level of [80, 90, 95]) {
    const d = Array.from({ length: 40000 }, () => drawFromRange(r, 100, 90, 140, level));
    const tail = (100 - level) / 200;
    near(d.filter((v) => v < 90).length / d.length, tail, 0.006, `below, ${level}%`);
    near(d.filter((v) => v > 140).length / d.length, tail, 0.006, `above, ${level}%`);
    near(median(d), 100, 0.6, 'middle');
  }
});

test('ranks are certain when ranges do not overlap, and vague when they do', () => {
  const apart = rankRanges([{ id: 'a', value: 10, lo: 9, hi: 11 }, { id: 'b', value: 50, lo: 48, hi: 52 }, { id: 'c', value: 90, lo: 88, hi: 92 }], 'low', 95);
  assert.deepEqual(apart.map((x) => [x.rank, x.lo, x.hi]), [[1, 1, 1], [2, 2, 2], [3, 3, 3]]);
  const same = rankRanges(Array.from({ length: 10 }, (_, i) => ({ id: String(i), value: 50 + i * 0.01, lo: 30, hi: 70 })), 'high', 95);
  assert.ok(same.every((x) => x.lo <= 2 && x.hi >= 9));
  assert.equal(same[9].rank, 1);
});

test('places watched one draw at a time give the same range as the printed one', () => {
  const items = Array.from({ length: 12 }, (_, i) => ({ id: String(i), value: 40 + i * 3, lo: 25 + i * 3, hi: 62 + i * 3 }));
  items[4] = { id: '4', value: 52 }; // one country without a range
  for (const best of ['low', 'high']) {
    const printed = rankRanges(items, best, 80);
    for (const id of ['0', '4', '7', '11']) {
      const g = placesOf(items, id, best, 80);
      const seen = Array.from({ length: 1000 }, () => g.next().value).sort((a, b) => a - b);
      const want = printed.find((x) => x.id === id);
      assert.deepEqual([Math.round(quantile(seen, 0.05)), Math.round(quantile(seen, 0.95))], [want.lo, want.hi], `${best} ${id}`);
    }
  }
});

test('rank correlation matches worked examples', () => {
  assert.deepEqual(ranks([10, 20, 20, 5]), [2, 3.5, 3.5, 1]);
  near(spearman([1, 2, 3, 4, 5], [5, 6, 7, 8, 7]), 0.8207826817, 1e-9); // R: cor(..., method = "spearman")
  assert.equal(spearman([1, 2, 3], [9, 4, 1]), -1);
  const x = Array.from({ length: 54 }, (_, i) => i);
  const r = rng(5);
  const [lo, hi] = spearmanRange(x, x.map((v) => v + 40 * r()));
  assert.ok(lo > 0.4 && hi < 0.98 && lo < hi);
});

test('a change inside the ranges is not called a change', () => {
  near(chanceOfChange({ id: '', value: 50, lo: 40, hi: 60 }, { id: '', value: 51, lo: 41, hi: 61 }, 95), 0.5, 0.12);
  assert.ok(chanceOfChange({ id: '', value: 50, lo: 48, hi: 52 }, { id: '', value: 30, lo: 28, hi: 32 }, 95) > 0.99);
});

test('measles: simulated outbreak sizes match the exact chances', () => {
  // Twelve children, none vaccinated, each case would infect 1.5 of them.
  const exact = exactFinalSize(12, 1.5 / 12);
  near(exact.reduce((a, b) => a + b, 0), 1, 1e-9, 'chances add to one');
  const runs = 60000;
  const { totals } = outbreaks({ size: 12, dose1: 0, dose2: 0, spread: 1.5 }, runs, 11);
  exact.forEach((p, k) => near(totals.filter((t) => t === k).length / runs, p, 0.008, `final size ${k}`));
});

test('measles: more vaccine never means bigger outbreaks', () => {
  const at = (d1, d2) => outbreaks({ size: 400, dose1: d1, dose2: d2 }, 3000, 2);
  const steps = [at(0.4, 0.1), at(0.6, 0.4), at(0.8, 0.6), at(0.95, 0.9)];
  for (let i = 1; i < steps.length; i++) assert.ok(steps[i].middle <= steps[i - 1].middle && steps[i].large <= steps[i - 1].large);
  near(unprotected({ size: 1, dose1: 1, dose2: 1 }), 0.059, 1e-9);
  near(unprotected({ size: 1, dose1: 0.5, dose2: 0.9 }), 1 - 0.5 * 0.941, 1e-9, 'second dose cannot exceed the first');
  near(firstSpread({ size: 400, dose1: 0, dose2: 0 }), 15, 1e-9);
});

test('measles: the picture tells the same story as the numbers', () => {
  const setup = { size: 100, dose1: 0.7, dose2: 0.5 };
  const pictures = Array.from({ length: 3000 }, (_, i) => classroom(setup, i).children.filter((c) => c.caught > 0).length).sort((a, b) => a - b);
  const numbers = outbreaks(setup, 3000, 9);
  near(quantile(pictures, 0.5), numbers.middle, 1.5, 'middle size');
  const one = classroom(setup, 42);
  assert.equal(one.children.filter((c) => c.caught > 0).length, one.generations.slice(1).reduce((a, b) => a + b, 0));
  assert.ok(one.children.every((c) => c.caught < 0 || c.open));
  assert.deepEqual(classroom(setup, 42), one);
});

test('a middle value that ends on an exact half is not pushed down by the computer', () => {
  // High blood pressure in 2024: the two middle countries have 37.2 and 37.5. Added up in a computer that gives 37.349999999999994.
  assert.equal(median([37.5, 37.2]), 37.35);
  assert.equal(median([38.3, 38.4]), 38.35);
  assert.equal(median([1, 2, 4]), 2);
});
