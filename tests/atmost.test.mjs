/** Figures that are only a limit: "<100" must never be read, ranked or projected as exactly 100. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { limitOf, sayLimit } from '../src/lib/atmost.ts';
import { outlookMeasures, aimFor, exactOnly, whyNone, gapText, gapShort } from '../src/lib/aims.ts';

test('the figures for which WHO writes a sign are known, and the rest are left alone', () => {
  for (const v of [100, 200, 500]) assert.equal(limitOf('hiv_deaths', v), 'under');
  assert.equal(limitOf('hiv_deaths', 510), undefined);
  assert.equal(limitOf('hiv_incidence', 0.01), 'under');
  assert.equal(limitOf('hiv_incidence', 0.1), 'or less');
  assert.equal(limitOf('hiv_incidence', 0.11), undefined);
  assert.equal(limitOf('hiv_prevalence', 0.1), 'or less');
  assert.equal(limitOf('art_coverage', 98), 'over');
  // The same numbers mean what they say in every other measure.
  for (const key of ['malaria_deaths', 'measles_cases', 'tb_incidence', 'mcv1']) for (const v of [0.1, 98, 100, 200, 500]) assert.equal(limitOf(key, v), undefined);
});

test('a limit is said in words', () => {
  assert.equal(sayLimit('hiv_deaths', 500, '500'), 'under 500');
  assert.equal(sayLimit('hiv_incidence', 0.1, '0.1'), '0.1 or less');
  assert.equal(sayLimit('art_coverage', 98, '98%'), 'over 98%');
  assert.equal(sayLimit('hiv_deaths', 1200, '1,200'), '1,200');
});

test('a country with only a limit gets no projection, and the reason is given', () => {
  const hiv = outlookMeasures.find((m) => m.key === 'hiv_incidence');
  const unit = 'per 1,000 uninfected population';
  // The baseline is known but the latest figure is not: the country may or may not be near its goal.
  const fell = [[2010, 0.43], [2024, 0.12], [2025, 0.1]];
  assert.equal(whyNone(hiv, fell), 'limit');
  assert.equal(gapShort.limit, 'too low to measure');
  assert.match(gapText(hiv, 'Benin', unit, fell), /WHO gives only a limit for Benin: 0\.1 or less per 1,000 uninfected people in 2025\./);
  // The baseline is itself a limit: there is no goal to measure against.
  assert.equal(aimFor(hiv, [[2010, 0.1], [2025, 0.1]]), null);
  assert.equal(whyNone(hiv, [[2010, 0.1], [2025, 0.3]]), 'limit');
  assert.deepEqual(exactOnly(hiv, { BEN: fell, ZMB: [[2010, 5.2], [2025, 1.5]] }), { BEN: [[2010, 0.43], [2024, 0.12]], ZMB: [[2010, 5.2], [2025, 1.5]] });
  // For coverage, "over 98%" is close enough to 98% to be used.
  const art = outlookMeasures.find((m) => m.key === 'art_coverage');
  assert.deepEqual(exactOnly(art, { BWA: [[2024, 97], [2025, 98]] }), { BWA: [[2024, 97], [2025, 98]] });
});
