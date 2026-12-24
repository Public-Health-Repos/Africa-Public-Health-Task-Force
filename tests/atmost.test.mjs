/** Figures that are only a limit: "<100" must never be read, ranked or projected as exactly 100. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { bare, limitOf, limitText, sayLimit, signed } from '../src/lib/atmost.ts';
import { forPages } from '../src/lib/figures.ts';
import { outlookMeasures, aimFor, exactOnly, whyNone, gapText, gapShort } from '../src/lib/aims.ts';

const LIMITS = [0.01, 0.1, 1, 98, 100, 200, 500, 1000, 2000, 5000];
test('a figure carries the sign that WHO prints in front of it, and a plain one of the same size does not', () => {
  for (const v of LIMITS) {
    assert.equal(limitOf(signed(v, '<')), 'under', `<${v}`);
    assert.equal(limitOf(signed(v, '>')), 'over', `>${v}`);
    assert.equal(limitOf(signed(v, '')), undefined, String(v));
    assert.equal(limitOf(v), undefined, String(v));
    for (const sign of ['<', '>']) {
      assert.equal(bare(signed(v, sign)), v);
      // It prints with the same digits, and going through a file does not change it.
      for (const d of [0, 1, 2, 4]) assert.equal(signed(v, sign).toFixed(d), v.toFixed(d));
      assert.equal(limitOf(JSON.parse(JSON.stringify(signed(v, sign)))), limitOf(signed(v, sign)));
      // One that has its sign already does not get a second one.
      assert.equal(signed(signed(v, sign), sign), signed(v, sign));
    }
    // "Under 0.1" stands before a plain 0.1 in a list, and "over 98" behind a plain 98.
    assert.ok(signed(v, '<') < v && v < signed(v, '>'));
  }
  // The middle of two such figures is a limit too: half of the way between "under 0.1" and 0.2.
  assert.equal(limitOf((signed(0.1, '<') + 0.2) / 2), 'under');
  assert.equal(limitOf((0.1 + 0.2) / 2), undefined);
});
test('ordinary figures are never taken for a limit', () => {
  let seed = 11;
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 50_000; i++) { const v = next() * 10 ** Math.floor(next() * 7 - 2); assert.equal(limitOf(v), undefined, String(v)); assert.equal(bare(v), v); }
  for (const v of [0, 1, 14.546162, 0.1 + 0.2, 1 / 3, 1e9]) assert.equal(limitOf(v), undefined, String(v));
});
test('a limit is said in WHO’s own words and digits', () => {
  assert.equal(sayLimit(signed(500, '<'), '500'), 'under 500');
  assert.equal(sayLimit(signed(98, '>'), '98%'), 'over 98%');
  assert.equal(sayLimit(1200, '1,200'), '1,200');
  assert.equal(limitText(signed(0.1, '<')), 'under 0.1');
  assert.equal(limitText(signed(0.01, '<')), 'under 0.01');
  assert.equal(limitText(signed(1000, '<')), 'under 1,000');
  assert.equal(limitText(signed(98, '>'), '%'), 'over 98%');
});
test('the pages know a limit by its own row, not by its number', () => {
  // As WHO gives HIV prevalence in 2025: "<0.1" for Algeria, "0.1 [0.1 - 0.1]" for Libya, "0.1 [<0.1 - 0.2]" for Tunisia.
  const m = { series: { DZA: [[2025, 0.1]], LBY: [[2025, 0.1]], TUN: [[2025, 0.1]] }, range: { DZA: [[2025, 0.1, 0.1]], LBY: [[2025, 0.1, 0.1]], TUN: [[2025, 0.1, 0.2]] }, signs: { DZA: [[2025, '<', '<', '<']], TUN: [[2025, '', '<', '']] } };
  const got = forPages(m);
  assert.deepEqual(['DZA', 'LBY', 'TUN'].map((iso) => limitOf(got.series[iso][0][1])), ['under', undefined, undefined]);
  assert.deepEqual(got.range, { TUN: [[2025, signed(0.1, '<'), 0.2]] }, 'a range whose ends are the same says nothing');
  assert.ok(!('signs' in got));
  // Twice does no harm, and the copy itself is not touched.
  assert.deepEqual(forPages(got), got);
  assert.equal(m.series.DZA[0][1], 0.1);
});
test('a copy from before the signs were kept row by row still says which of its figures are limits', () => {
  const old = forPages({ series: { DZA: [[2024, 0.12], [2025, 0.1]] }, signs: [[0.1, '<', 100, 120]] });
  assert.deepEqual(old.series.DZA.map(([, v]) => limitOf(v)), [undefined, 'under']);
});

test('a country with only a limit gets no projection, and the reason is given', () => {
  const hiv = outlookMeasures.find((m) => m.key === 'hiv_incidence');
  const unit = 'per 1,000 uninfected population';
  // The baseline is known but the latest figure is not: the country may or may not be near its goal.
  const few = signed(0.1, '<'), fell = [[2010, 0.43], [2024, 0.12], [2025, few]];
  assert.equal(whyNone(hiv, fell), 'limit');
  assert.equal(gapShort.limit, 'too few exact figures', 'true for Sudan too: 0.1 for 2025, and only limits before');
  assert.match(gapText(hiv, 'Benin', unit, fell), /WHO’s figure for Benin was under 0\.1 per 1,000 uninfected people in 2025\./);
  // A plain 0.1 is a figure like any other.
  assert.equal(whyNone(hiv, [[2010, 0.43], [2024, 0.12], [2025, 0.1]]) === 'limit', false);
  // Eritrea in 2025: an exact figure at last, after years of limits. It has a figure, so nobody may write that it has none.
  const once = [[2010, 0.11], [2023, few], [2024, few], [2025, 0.1]];
  assert.equal(whyNone(hiv, once), 'limit');
  assert.equal(gapText(hiv, 'Eritrea', 'per 1,000 uninfected population', once), 'WHO’s figure for Eritrea was 0.1 per 1,000 uninfected people in 2025. For 2024 and other recent years WHO gives only a limit, “under 0.1”. So nobody can say how fast it is changing, and there is no projection.');
  // The baseline is itself a limit: there is no goal to measure against.
  assert.equal(aimFor(hiv, [[2010, few], [2025, few]]), null);
  assert.equal(whyNone(hiv, [[2010, few], [2025, 0.3]]), 'limit');
  assert.deepEqual(exactOnly(hiv, { BEN: fell, ZMB: [[2010, 5.2], [2025, 1.5]] }), { BEN: [[2010, 0.43], [2024, 0.12]], ZMB: [[2010, 5.2], [2025, 1.5]] });
  // For coverage, "over 98%" is close enough to 98% to be used.
  const art = outlookMeasures.find((m) => m.key === 'art_coverage');
  const near = { BWA: [[2024, 97], [2025, signed(98, '>')]] };
  assert.deepEqual(exactOnly(art, near), near);
});
