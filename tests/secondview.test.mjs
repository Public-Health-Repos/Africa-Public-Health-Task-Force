/** Where the World Bank gives another figure than WHO, both are named, with a reason only where we know one. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RULES, compare, gapOf, isFar, keepGaps, listGaps, sayGap, shortGap, standing, tellGap } from '../src/lib/secondview.ts';
import { rounded } from '../src/lib/figures.ts';

const rule = (key) => RULES.find((r) => r.key === key);
const deaths = rule('maternal_mortality');
const kenya = { key: 'maternal_mortality', iso: 'KEN', year: 2023, who: 378.8, bank: 149 };
const m = { key: 'maternal_mortality', label: 'Maternal mortality', unit: 'deaths per 100,000 live births', decimals: 0, series: { KEN: [[2022, 390], [2023, 378.8]], GMB: [[2023, 354]] } };

test('a gap counts only when it is wide: in years for life expectancy, as a share for rates', () => {
  assert.equal(isFar(rule('life_expectancy'), 65, 61), false);
  assert.equal(isFar(rule('life_expectancy'), 65, 60.9), true);
  assert.equal(isFar(deaths, 378.8, 149), true);
  assert.equal(isFar(deaths, 190, 149), false);
  assert.equal(isFar(deaths, 10, 0), true, 'nought at the World Bank does not divide by nought');
});
test('the same country and year are compared, with our newest figure that the World Bank has a year for', () => {
  const found = compare(deaths, { KEN: [[2022, 390], [2023, 378.8], [2024, 370]], GMB: [[2023, 354]], ZMB: [[2024, 85]] }, { KEN: { 2022: 155, 2023: 149 }, GMB: { 2023: 340 } });
  assert.deepEqual(found, { compared: 2, gaps: [kenya] });
  // The other figure is kept to the last digit, so that a pair at the very limit is the same pair when it is read again.
  const { gaps } = compare(rule('life_expectancy'), { BEN: [[2023, 65]], MLI: [[2023, 65]] }, { BEN: { 2023: 61.0004 }, MLI: { 2023: 60.9996 } });
  assert.deepEqual(gaps.map((g) => [g.iso, g.bank, isFar(rule(g.key), g.who, g.bank)]), [['MLI', 60.9996, true]]);
});
test('the other figure stands only beside the figure it was compared with', () => {
  assert.equal(gapOf([kenya], 'maternal_mortality', 'KEN', { value: 378.8, year: 2023 }), kenya);
  assert.equal(gapOf([kenya], 'maternal_mortality', 'KEN', { value: 370, year: 2024 }), null, 'another year');
  assert.equal(gapOf([kenya], 'maternal_mortality', 'KEN', { value: 160, year: 2023 }), null, 'WHO has come close since');
  assert.equal(gapOf([kenya], 'maternal_mortality', 'GMB', { value: 354, year: 2023 }), null);
  assert.equal(gapOf([kenya], 'maternal_mortality', 'KEN', null), null);
  // A page about a measure or a country also tells an older year, with WHO's figure of today.
  assert.deepEqual(standing([kenya], 'maternal_mortality', { KEN: [[2023, 380], [2024, 370]] }), [{ ...kenya, who: 380 }]);
  assert.deepEqual(standing([kenya], 'maternal_mortality', { KEN: [[2023, 160]] }), []);
  assert.deepEqual(standing([kenya], 'maternal_mortality', { KEN: [[2024, 370]] }), []);
});
test('a night without an answer keeps what was found before, for the silent measures only', () => {
  const benin = { key: 'life_expectancy', iso: 'BEN', year: 2023, who: 65, bank: 60.8 };
  assert.deepEqual(keepGaps([benin, kenya], ['maternal_mortality']), [kenya]);
  assert.deepEqual(keepGaps([benin, kenya], []), []);
  assert.deepEqual(keepGaps([], RULES.map((r) => r.key)), []);
});
test('both figures are said, and an unknown reason is called unknown', () => {
  assert.equal(shortGap(kenya, 0), 'World Bank: 149');
  assert.equal(tellGap(kenya, m, 'Kenya'), 'For maternal mortality in Kenya in 2023, WHO gives 379 and the World Bank 149.');
  assert.equal(sayGap(kenya, 0), 'The World Bank gives 149 for the same year. Both name the same United Nations estimate as their source, and we do not know why they differ.');
  assert.equal(listGaps([kenya], m, (iso) => ({ KEN: 'Kenya' })[iso]), 'The World Bank publishes maternal mortality too, and one of its figures is far from WHO’s: 149 for Kenya in 2023, where WHO gives 379. Both name the same United Nations estimate as their source, and we do not know why they differ.');
  assert.equal(listGaps([], m, String), '');
  const two = { ...m, series: { ...m.series, BEN: [[2023, 500]] } }, benin = { ...kenya, iso: 'BEN', who: 500, bank: 200 };
  assert.match(listGaps([kenya, benin], two, (iso) => ({ KEN: 'Kenya', BEN: 'Benin' })[iso]), /some of its figures are far from WHO’s: .*Kenya.*; and .*Benin/);
  for (const r of RULES) assert.match(r.why, /[.]$/);
  for (const key of ['maternal_mortality', 'under5_mortality', 'tb_incidence']) assert.doesNotMatch(rule(key).why, /method/, 'we do not claim that the methods differ where both name one source');
});
test('in the published review, every pair is a wide gap, and the list for readers names it', () => {
  const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));
  const { checks } = read('../src/data/generated/review.json');
  for (const c of checks) for (const [i, g] of (c.gaps ?? []).entries()) {
    assert.ok(isFar(rule(g.key), g.who, g.bank), `${g.key} ${g.iso}`);
    // The gap keeps WHO's full figure, and the sentence rounds it.
    assert.ok(c.items[i].includes(`WHO ${rounded(g.who, 1)}`), c.items[i]);
  }
});
