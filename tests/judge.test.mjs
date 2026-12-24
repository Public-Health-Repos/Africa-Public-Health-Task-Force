// The rules behind "better", "met" and "too close to call", and the shared country matcher.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { verdict, tooClose, cutTooClose, extremes } from '../src/lib/judge.ts';
import { drawFromRange, rng } from '../src/lib/stats.ts';
import { levelOf, rangeName } from '../src/lib/levels.ts';
import { norm, everyName, fits } from '../src/lib/match.ts';
import { countryWords } from '../src/data/otherwords.ts';

const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url)));

test('better or worse is said only when the whole range lies on one side of the middle', () => {
  assert.equal(verdict({ value: 60, lo: 55, hi: 70 }, 50, 'low').is, 'worse');
  assert.equal(verdict({ value: 60, lo: 55, hi: 70 }, 50, 'high').is, 'better');
  assert.equal(verdict({ value: 60, lo: 45, hi: 70 }, 50, 'low').is, 'close');
  assert.equal(verdict({ value: 40, lo: 30, hi: 49 }, 50, 'low').is, 'better');
  assert.deepEqual(verdict({ value: 40, lo: 30, hi: 49 }, 50, 'neutral'), { is: 'unrated', side: 'below', by: 'range' });
});
test('without a range the 5% margin decides, on both sides', () => {
  assert.equal(verdict({ value: 104 }, 100, 'high').is, 'close');
  assert.equal(verdict({ value: 106 }, 100, 'high').is, 'better');
  assert.equal(verdict({ value: 94 }, 100, 'high').is, 'worse');
  assert.equal(verdict({ value: 94, lo: null, hi: null }, 100, 'low').by, 'margin');
  assert.equal(verdict({ value: 0 }, 0, 'low').is, 'close');
});
test('"too close to call" agrees with drawing values from the range, at every level and on both sides', () => {
  for (const level of [80, 90, 95]) for (const line of [100, 104, 107, 109, 112, 116, 97, 94, 91, 86]) {
    const f = { value: 100, lo: 88, hi: 114 };
    const r = rng(level * 1000 + line);
    let other = 0;
    const runs = 60000;
    for (let k = 0; k < runs; k++) { const v = drawFromRange(r, f.value, f.lo, f.hi, level); if (line >= f.value ? v > line : v < line) other++; }
    const share = other / runs;
    if (Math.abs(share - 0.1) > 0.006) assert.equal(tooClose(f, line, level), share > 0.1, `level ${level}, line ${line}, share ${share}`);
  }
  assert.equal(tooClose({ value: 100 }, 101, 95), false);
});
test('a cut is too close to call when both ends are vague, and clear when they are not', () => {
  assert.equal(cutTooClose({ value: 100, lo: 98, hi: 102 }, { value: 10, lo: 9.8, hi: 10.2 }, 0.5, 95), false);
  assert.equal(cutTooClose({ value: 100, lo: 60, hi: 150 }, { value: 49, lo: 30, hi: 80 }, 0.5, 95), true);
  assert.equal(cutTooClose({ value: 100 }, { value: 49 }, 0.5, 95), false);
});
test('ties are all reported', () => {
  const a = [{ n: 'a', v: 0 }, { n: 'b', v: 3 }, { n: 'c', v: 0 }];
  assert.deepEqual(extremes(a, (x) => x.v, 'low').map((x) => x.n), ['a', 'c']);
  assert.deepEqual(extremes(a, (x) => x.v, 'high').map((x) => x.n), ['b']);
  assert.deepEqual(extremes([], (x) => x.v, 'low'), []);
});
test('a range is named with the level WHO gives it, and without one when WHO gives none', () => {
  assert.equal(levelOf('maternal_mortality'), 80);
  assert.equal(levelOf('under5_mortality'), 90);
  assert.equal(rangeName('healthy_life_expectancy'), 'WHO’s range');
});
test('a country is found under the names people type', () => {
  const countries = read('../src/data/countries.json');
  const names = read('../src/data/country-names.json').countries;
  // The same names as in data.ts, which cannot be read here.
  const text = new Map(countries.map((c) => [c.iso3, everyName(c, [names[c.iso3].fr, names[c.iso3].pt, ...(countryWords[c.iso3] ?? [])])]));
  const find = (q) => countries.filter((c) => fits(q, text.get(c.iso3))).map((c) => c.iso3);
  const one = { cote: 'CIV', ivory: 'CIV', 'cote d’ivoire': 'CIV', "côte d'ivoire": 'CIV', drc: 'COD', swaziland: 'SWZ', 'cape verde': 'CPV', 'sao tome': 'STP', lusaka: 'ZMB', zmb: 'ZMB', bissau: 'GNB', 'Burkina': 'BFA' };
  for (const [q, iso] of Object.entries(one)) assert.deepEqual(find(q), [iso], q);
  // Short names, former names, names as they stand in other people's lists, and names in French and Portuguese.
  const more = { CAR: 'CAF', Centrafrique: 'CAF', RSA: 'ZAF', 'Afrique du Sud': 'ZAF', RDC: 'COD', Zaire: 'COD', 'Congo, Dem. Rep.': 'COD', 'Congo-Kinshasa': 'COD', 'Congo (Brazzaville)': 'COG', 'Gambia, The': 'GMB', 'Tanzania, United Republic of': 'TZA', Tchad: 'TCD', Cameroun: 'CMR', Maroc: 'MAR', Moçambique: 'MOZ', 'Guiné-Bissau': 'GNB', 'Soudan du Sud': 'SSD', 'Costa do Marfim': 'CIV',
    'République démocratique du Congo': 'COD', RCA: 'CAF', 'Egypt, Arab Rep.': 'EGY', 'Somalia, Fed. Rep.': 'SOM', 'Sao Tome & Principe': 'STP', 'Libyan Arab Jamahiriya': 'LBY', 'Île Maurice': 'MUS', Suazilândia: 'SWZ', Djibuti: 'DJI', 'Union of the Comoros': 'COM' };
  for (const [q, iso] of Object.entries(more)) assert.deepEqual(find(q), [iso], q);
  assert.deepEqual(find('D.R. Congo').sort(), ['COD', 'COG']);
  for (const c of countries) for (const q of [c.name, names[c.iso3].fr, names[c.iso3].pt, c.iso3]) assert.ok(find(q).includes(c.iso3), `${q} finds ${c.iso3}`);
  assert.deepEqual(find('niger').sort(), ['NER', 'NGA']);
  assert.deepEqual(find('sudan').sort(), ['SDN', 'SSD']);
  assert.deepEqual(find('mali'), ['MLI']);
  assert.equal(find('').length, 54);
  assert.deepEqual(find('qqq'), []);
  assert.equal(norm('  Côte-d’Ivoire '), "cote d'ivoire");
});
