// The data explorer: what it works out and what it says, on every measure and for every country.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { geoAzimuthalEqualArea } from 'd3-geo';
import * as X from '../src/lib/explore.ts';
import { allForPages, forPages } from '../src/lib/figures.ts';
import { bare, limitOf, limitText, signed } from '../src/lib/atmost.ts';
import { chartTable } from '../src/lib/chartwords.ts';
import { standsApart } from '../src/lib/projected.ts';
import { ordering, sharedPlaces } from '../src/lib/places.ts';
import { levelOf } from '../src/lib/levels.ts';
import { seedOf } from '../src/lib/stats.ts';

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url)));
const indicators = allForPages(read('../src/data/generated/indicators.json').indicators);
// The same as src/lib/measurefile.ts, which the tests cannot load because it reads the data itself.
for (const [k, v] of Object.entries(read('../src/data/method-changes.json'))) indicators[k].newMethod = v;
const population = read('../src/data/generated/demographics.json').measures.population.series;
const countries = read('../src/data/countries.json');
const places = countries.map((c) => ({ iso: c.iso3, name: c.name, slug: c.slug, region: c.region })).sort((a, b) => a.name.localeCompare(b.name));
const regions = ['', ...new Set(places.map((p) => p.region))];
const all = Object.values(indicators);
const look = (key, c = {}) => X.look(indicators[key], population, places, { sex: 'B', region: '', year: 0, unit: 'rate', ...c });
// Tests that name a figure work on a copy of the figures of 23 December 2026, so a revision by WHO cannot break them.
// The rules, which must hold for any figure, are tested on the newest ones.
const kept = read('./fixtures/explore.json');
const then = (key, c = {}) => X.look({ ...indicators[key], range: undefined, bySex: undefined, ...forPages(kept.measures[key]) }, kept.population, places, { sex: 'B', region: '', year: 0, unit: 'rate', ...c });
// WHO can leave any country out of any measure. A test that needs "some country" takes the first one that has a figure.
const having = (v, fits = () => true) => places.filter((p) => v.at.has(p.iso) && v.at.get(p.iso).has(v.year) && fits(p));
/** Every measure, for both units, every sex and region, in its newest, its first and a middle year. */
function* views() {
  for (const m of all)
    for (const unit of X.isCount(m.unit) ? ['rate', 'number'] : ['rate'])
      for (const sex of m.sex ? ['B', 'F', 'M'] : ['B']) {
        const { years } = look(m.key, { unit, sex });
        for (const region of regions) for (const year of new Set([0, years[0], years[years.length >> 1]])) yield look(m.key, { unit, sex, region, year });
      }
}
const id = (v) => `${v.m.key} ${v.rate ? 'rate' : ''} ${v.sex} ${v.region} ${v.year}`;

test('every sentence is complete, on every measure, region, sex and year', () => {
  let n = 0;
  for (const v of views()) {
    const a = X.answer(v);
    const texts = [a.lead, ...a.more, ...a.notes, X.titleOf(v), X.underTitle(v), ...X.keyOf(v).map((k) => k.label)];
    for (const t of texts) {
      assert.doesNotMatch(t, /undefined|NaN|null|Infinity|[{}|]| {2}|\.\.|(^|[^\d,])0 deaths|-\d|(^|[^\d.])1\** (points|cases|deaths|people|years|litres)\b/, `${id(v)}: ${t}`);
      n++;
    }
    assert.match(a.lead, /^[\p{Lu}*\d].*\.$/u, id(v));
    // Where a place needs "the", it has it.
    assert.doesNotMatch(texts.join(' '), /\b(in|for|and|by) (Gambia|Comoros|Central African Republic|Democratic Republic)/, id(v));
  }
  assert.ok(n > 5000);
});
test('every country has true and complete sentences for every measure', () => {
  for (const m of all)
    for (const unit of X.isCount(m.unit) ? ['rate', 'number'] : ['rate']) {
      const v = look(m.key, { unit });
      for (const p of places) {
        const text = X.aboutCountry(v, p, 'high', v.ranged && !v.counts ? [1, 9] : undefined).join(' ');
        assert.doesNotMatch(`${text} ${X.tipOf(v, p, 'high')}`, /undefined|NaN|null|Infinity|[{}]| {2}/, `${m.key} ${p.iso}: ${text}`);
        assert.doesNotMatch(text, /(^|[.] )the /, `${m.key} ${p.iso}: ${text}`);
        assert.equal(/has no figure/.test(text), !v.of.has(p.iso), `${m.key} ${p.iso}`);
      }
    }
});

test('countries with the same figure share a place, counted from either end', () => {
  for (const v of views()) {
    const others = v.rows.slice(0, v.ranked);
    // "Under 500" may be any number below 500, so it shares its place with every figure it could hide.
    const least = Math.max(-Infinity, ...others.filter((o) => o.edge && o.edge !== 'over').map((o) => o.v)), most = Math.min(Infinity, ...others.filter((o) => o.edge === 'over').map((o) => o.v));
    const at = (o) => Math.min(most, Math.max(least, o.v));
    for (const r of v.rows) {
      if (!r.high) { assert.ok(r.edge && v.rate, id(v)); continue; }
      assert.equal(r.high, 1 + others.filter((o) => at(o) > at(r)).length, id(v));
      assert.equal(r.low, 1 + others.filter((o) => at(o) < at(r)).length, id(v));
      assert.equal(r.high + r.low + r.tied, v.ranked + 2, id(v));
    }
  }
});
test('places are within the chosen region, and the words say so', () => {
  const v = look('malaria_incidence', { region: 'West' });
  assert.ok(v.rows.every((r) => r.region === 'West') && v.rows.length < 20);
  assert.equal(v.rows[0].high, 1);
  assert.match(X.aboutCountry(v, places.find((p) => p.region === 'West' && v.at.has(p.iso)), 'high').join(' '), /of West Africa|in West Africa/);
  assert.match(X.aboutCountry(v, having(v, (p) => p.region !== 'West')[0], 'high').join(' '), /no place in the list for West Africa/);
  assert.match(X.answer(v).lead, /^In the middle country of West Africa/);
});
test('a tie is never one winner by alphabet', () => {
  const m = { ...indicators.mcv1, series: { KEN: [[2025, 90]], MLI: [[2025, 90]], TCD: [[2025, 60]], NER: [[2025, 60]], GHA: [[2025, 60]], ZMB: [[2025, 60]], EGY: [[2025, 70]] } };
  const v = X.look(m, null, places, { sex: 'B', region: '', year: 0, unit: 'rate' });
  assert.match(X.answer(v).more.join(' '), /highest in Kenya and Mali \(90% each\) and lowest in four countries \(60% each\)/);
  assert.match(X.aboutCountry(v, places.find((p) => p.iso === 'KEN'), 'high').join(' '), /Kenya shares the highest figure of the 7 countries in the list with one other\./);
  // On a profile a place of 1st is the healthiest. Here it is counted from one end of the list, so the end is said every time.
  const tip = (iso, from) => X.tipOf(v, places.find((p) => p.iso === iso), from).split('|').at(-1);
  assert.deepEqual([tip('GHA', 'high'), tip('KEN', 'high'), tip('EGY', 'high'), tip('EGY', 'low')], ['Joint 4th highest of 7', 'Joint highest of 7', '3rd highest of 7', '5th lowest of 7']);
});

test('the highest and the lowest are two sentences where one would have more than 25 words', () => {
  // Found on a made-up revision of WHO's figures (npm run test:revised). The sentence had 26 words and would have stopped all publishing.
  const at = (v) => [[2025, v]], few = signed(0.1, '<');
  const m = { ...indicators.hiv_incidence, range: undefined, bySex: undefined, series: { GMB: at(0.44), GAB: at(0.44), DZA: at(few), COM: at(few), MAR: at(few), ZMB: at(0.3) } };
  const v = X.look(m, null, places, { sex: 'B', region: '', year: 0, unit: 'rate' });
  assert.match(X.answer(v).more.join(' '), /The figure is highest in Gabon and the Gambia \([^)]*each\)\. It is lowest in Algeria, the Comoros and Morocco \(under 0\.1 per 1,000 each\)\./);
});

test('a rate is the number over the population of the same year', () => {
  const v = look('measles_cases', { year: 2019 });
  const r = v.rows[0];
  const cases = indicators.measles_cases.series[r.iso].find(([y]) => y === 2019)[1];
  const people = population[r.iso].find(([y]) => y === 2019)[1];
  assert.equal(r.n, cases);
  assert.equal(r.pop, people);
  assert.ok(Math.abs(r.v - (cases / people) * 1e5) < 1e-9);
  // All countries together: cases over people, not the average of the rates.
  const sum = (k) => v.rows.reduce((t, x) => t + x[k], 0);
  assert.ok(Math.abs(v.middle - (sum('n') / sum('pop')) * 1e5) < 1e-9);
});
test('a small country is not hidden behind a big one: by number and by rate the lists differ', () => {
  const n = then('hiv_deaths', { unit: 'number' }).of.get('NGA').high;
  const r = then('hiv_deaths').of.get('NGA').high;
  assert.ok(n <= 5 && r >= 25, `${n} ${r}`);
});
test('without the population file, counts stay numbers', () => {
  const v = X.look(indicators.malaria_deaths, null, places, { sex: 'B', region: '', year: 0, unit: 'rate' });
  assert.equal(v.rate, false);
  assert.equal(X.titleOf(v), 'Malaria deaths');
});
test('a number larger than the population is marked and explained', () => {
  const v = then('ntd_interventions', { year: 2024 });
  assert.deepEqual(v.rows.filter((r) => r.over).map((r) => r.iso), ['CAF']);
  assert.match(X.overText(v), /^The number given for the Central African Republic \(6\.7 million\) is larger than its whole population \(5\.3 million\), so it is marked with †\./);
  assert.ok(X.answer(v).notes.includes(X.overText(v)));
  assert.match(X.overText(then('ntd_interventions', { year: 2010 })), /^For \w+ countries the number given is larger/);
  assert.equal(X.overText(then('ntd_interventions', { year: 2024, unit: 'number' })), '');
});

test('counts are never a league table: no range of places, nothing called better or worse', () => {
  for (const m of all.filter((m) => X.isCount(m.unit)))
    for (const unit of ['rate', 'number']) {
      const v = look(m.key, { unit });
      assert.equal(X.placesQuestion(v, 'high'), null, m.key);
      assert.equal(X.colourNote(v), 'Darker means higher.');
    }
  assert.equal(X.colourNote(X.look({ ...indicators.hiv_prevalence, rated: false }, null, places, { sex: 'B', region: '', year: 0, unit: 'rate' })), 'Darker means higher.');
});
test('the range of places holds the published place, and is the same every time', () => {
  for (const m of all) {
    const v = look(m.key);
    for (const from of ['high', 'low']) {
      const q = X.placesQuestion(v, from);
      if (!q) continue;
      const a = X.placesFrom(q, X.simulate(q));
      for (const [iso, [lo, hi]] of a) {
        const r = v.of.get(iso);
        assert.ok(lo >= 1 && hi <= v.rows.length && lo <= r[from] && r[from] <= hi, `${m.key} ${iso} ${lo} ${r[from]} ${hi}`);
        assert.ok(r.lo != null, `${m.key} ${iso}: a range of places without a range from WHO`);
      }
      if (from === 'high') assert.deepEqual([...X.placesFrom(q, X.simulate(q))], [...a], m.key);
    }
  }
});
test('women and men are judged by their own ranges', () => {
  // Made-up ranges: narrow for women, and so wide for men that they hold every middle figure.
  const around = (series, part) => Object.fromEntries(Object.entries(series).map(([iso, s]) => [iso, s.map(([y, x]) => [y, x * (1 - part), x * (1 + part)])]));
  const m = { ...indicators.obesity, rangeBySex: { F: around(indicators.obesity.bySex.F, 0.001), M: around(indicators.obesity.bySex.M, 50) } };
  const of = (sex) => X.look(m, population, places, { sex, region: '', year: 0, unit: 'rate' });
  const texts = (sex) => places.map((p) => X.aboutCountry(of(sex), p, 'high').join(' ')).filter((t) => !/no figure/.test(t));
  assert.ok(texts('F').length > 40 && texts('M').length > 40);
  assert.ok(texts('F').filter((t) => /That is (higher|lower) than in/.test(t)).length > 0.9 * texts('F').length);
  assert.ok(texts('M').every((t) => /WHO’s range is too wide to say/.test(t)));
  for (const sex of ['F', 'M']) for (const r of of(sex).rows) assert.ok(r.lo <= r.v && r.v <= r.hi && r.v === new Map(m.bySex[sex][r.iso]).get(of(sex).year), `${sex} ${r.iso}`);
  // The page remembers the answer to a question by its name, so the three questions need three names.
  assert.equal(new Set(['B', 'F', 'M'].map((sex) => X.placesQuestion(of(sex), 'high').id)).size, 3);
});
test('a copy without ranges for women or men says so, and takes no side', () => {
  const bare = (key, sex) => X.look({ ...indicators[key], rangeBySex: undefined }, population, places, { sex, region: '', year: 0, unit: 'rate' });
  assert.equal(X.placesQuestion(bare('obesity', 'F'), 'high'), null);
  assert.ok(X.placesQuestion(bare('obesity', 'B'), 'high'));
  for (const m of all.filter((x) => x.sex && x.range))
    for (const sex of ['F', 'M']) {
      const v = bare(m.key, sex);
      for (const p of places) {
        const r = v.of.get(p.iso);
        if (!r || r.edge || v.middleEdge) continue;
        const text = X.aboutCountry(v, p, 'high').join(' ');
        assert.doesNotMatch(text, /That is (higher|lower|about the same)|too wide/, `${m.key} ${sex} ${p.iso}`);
        // Where WHO itself asks for care, its own words stand here instead.
        if (standsApart(m, p.iso)) continue;
        assert.match(text, /We do not have WHO’s range for (women|men|girls|boys)[a-z ]* here, so we cannot say which of the two is higher\./, `${m.key} ${sex} ${p.iso}`);
      }
    }
});

test('a change is given only between estimates made with one method', () => {
  for (const v of views()) {
    if (v.m.kind === 'reported') assert.equal(v.change, null, id(v));
    if (v.change) assert.ok(!v.crosses && v.change.from < v.year, id(v));
  }
  const air = then('air_pollution_deaths');
  assert.equal(air.year, 2023);
  assert.equal(air.change, null);
  assert.ok(X.answer(air).more.includes(indicators.air_pollution_deaths.newMethod.note));
  assert.ok(then('air_pollution_deaths', { year: 2021 }).change);
});
test('a change in a percentage is given in points, and matches the two figures printed', () => {
  const v = then('mcv1');
  const said = X.answer(v).more.join(' ').match(/In (\d+) it was (\d+)%, so it has risen by \*\*(\d+) points\*\*/);
  assert.ok(said);
  assert.equal(Number(said[3]), Math.round(v.middle) - Number(said[2]));
});
test('reported counts are set beside the ten years before', () => {
  const v = look('yellow_fever_cases', { unit: 'number' });
  assert.match(X.answer(v).more.join(' '), /In the ten years before, the yearly total ran from [\d,]+ \(\d{4}\) to [\d,]+ \(\d{4}\)\./);
  assert.ok(v.swing.lo[1] <= v.swing.hi[1] && v.swing.lo[0] >= v.year - 10 && v.swing.hi[0] < v.year);
});

test('above zero is never coloured as zero, and the key has one label for each colour', () => {
  for (const v of views()) {
    const key = X.keyOf(v);
    assert.equal(new Set(key.map((k) => k.step)).size, key.length, id(v));
    if (v.counts && v.colours.floor) for (const r of v.rows) assert.equal(X.stepOf(v, r) === key[0].step, r.v === 0, `${id(v)} ${r.iso}`);
    for (const r of v.rows) assert.ok(key.some((k) => k.step === X.stepOf(v, r)) || (r.edge && !X.stepOf(v, r)), id(v));
  }
});
test('the colours mean the same in every year', () => {
  assert.deepEqual(X.keyOf(look('malaria_deaths', { year: 2005 })), X.keyOf(look('malaria_deaths')));
});

test('the trend: one country has WHO’s range, two have none, a region shows all its countries', () => {
  const v = look('malaria_incidence');
  const [a, b] = having(v, (p) => v.m.range[p.iso]?.length);
  const one = X.trend(v, [a.iso], places);
  assert.equal(one.bands.length, 1);
  assert.equal(one.bands[0].name, 'WHO’s 95% range');
  // With several, the page hides the bands and the read-out gives the ranges, each under the name of its country.
  const two = X.trend(v, [a.iso, null, b.iso], places);
  assert.deepEqual(two.bands.map((x) => [x.name, x.slot]), [[`${a.name}, 95% range`, 1], [`${b.name}, 95% range`, 3]]);
  assert.deepEqual(two.series.map((s) => [s.name, s.slot]), [[a.name, 1], [b.name, 3], ['African median', 'muted']]);
  // Their height is that of the lines alone.
  assert.equal(two.yMax, Math.max(...two.series.flatMap((s) => s.values).filter((x) => x != null)));
  const west = look('malaria_incidence', { region: 'West' });
  // A country without a figure for the newest year is not in the list, and still has its line.
  const [first, ...others] = west.scope.filter((p) => west.at.has(p.iso));
  assert.equal(X.trend(west, [first.iso], places).ghosts.length, others.length);
  assert.equal(X.trend(west, [first.iso], places).series.at(-1).name, 'West Africa median');
  // A total would dwarf single countries.
  const [some] = having(look('measles_cases'));
  assert.equal(X.trend(look('measles_cases', { unit: 'number' }), [some.iso], places).series.length, 1);
  assert.equal(X.trend(look('measles_cases'), [some.iso], places).series.at(-1).name, 'Africa as a whole');
});
test('the trend knows which of its points are only a limit', () => {
  const n = X.trend(then('hiv_deaths', { unit: 'number' }), ['STP'], places);
  assert.equal(limitText(n.series[0].values.at(-1)), 'under 100');
  // A rate has digits of its own, so its sign stands beside it.
  const r = X.trend(then('hiv_deaths'), ['STP'], places);
  assert.equal(limitOf(r.series[0].values.at(-1)), undefined);
  assert.equal(r.series[0].limits.at(-1), 'under');
  assert.match(chartTable(r).rows.at(-1).cells[0], /^under \d/);
  assert.equal(limitText(X.trend(then('art_coverage'), ['BWA'], places).series[0].values.at(-1)), 'over 98');
  // One case a year does not make an axis with halves.
  const rare = X.look({ ...indicators.yellow_fever_cases, series: Object.fromEntries(places.slice(0, 10).map((p) => [p.iso, [[2021, 1], [2022, 0], [2023, 1]]])) }, population, places, { sex: 'B', region: '', year: 0, unit: 'number' });
  assert.equal(X.trend(rare, [places[0].iso], places).yMax, 4);
});
test('around a limit the chart draws no range, and an end of a range that is only a limit is marked', () => {
  // Cabo Verde: "fewer than 100" or "fewer than 200" deaths every year, some with a range between two more limits.
  assert.deepEqual(X.trend(then('hiv_deaths'), ['CPV'], places).bands, []);
  assert.deepEqual(X.trend(then('hiv_deaths', { unit: 'number' }), ['CPV'], places).bands, []);
  // Eritrea in 2012: 770 deaths, and a range from "fewer than 500" to 1,200.
  const t = X.trend(then('hiv_deaths'), ['ERI'], places);
  const k = t.x.indexOf(2012);
  assert.deepEqual([t.bands[0].limits.lo[k], t.bands[0].limits.hi[k]], ['under', null]);
  assert.ok(t.bands[0].lo[k] > 0 && t.bands[0].hi[k] > t.bands[0].lo[k]);
  let drawn = 0;
  for (const [key, unit] of [['hiv_deaths', 'rate'], ['hiv_deaths', 'number'], ['hiv_incidence', 'rate'], ['hiv_prevalence', 'rate'], ['art_coverage', 'rate']]) {
    const v = look(key, { unit });
    for (const p of places) {
      const { x, bands } = X.trend(v, [p.iso], places);
      for (const b of bands) b.lo.forEach((lo, i) => { if (lo != null) { drawn++; assert.ok(!v.at.get(p.iso).get(x[i]).edge, `${key} ${p.iso} ${x[i]}`); } });
    }
  }
  assert.ok(drawn > 1000, `${drawn} years with a range`);
});

test('single years of a measure stay in the trend', () => {
  const [{ iso }] = having(look('tobacco'));
  const t = X.trend(look('tobacco'), [iso], places);
  assert.equal(t.series[0].values.filter((x) => x != null).length, indicators.tobacco.series[iso].length);
});

test('no sentence is longer than 25 words, with the name of a country counted as one', () => {
  const names = places.map((p) => p.name).sort((a, b) => b.length - a.length);
  const check = (text, where) => {
    for (const q of names.reduce((t, n) => t.replaceAll(n, 'Name'), text.replaceAll('**', '')).split(/(?<=[.?!])\s+(?=[“\p{Lu}\d])/u)) assert.ok(q.split(/\s+/).length <= 25, `${where}: ${q}`);
  };
  for (const v of views()) { const a = X.answer(v); check([a.lead, ...a.more, ...a.notes].join(' '), id(v)); }
  for (const m of all) { const v = look(m.key); for (const p of places) check(X.aboutCountry(v, p, 'high', v.ranged && !v.counts ? [2, 9] : undefined).join(' '), `${m.key} ${p.iso}`); }
});
test('a small figure is never shown as nothing', () => {
  for (const v of views())
    for (const r of v.rows) {
      if (r.v > 0) for (const t of [X.shown(v, r), X.withUnit(v, r)]) assert.doesNotMatch(t, /(^|[^\d.,])0(\.0+)?(%| |$)/, `${id(v)} ${r.iso}: ${t}`);
      else assert.equal(X.shown(v, r), '0');
    }
  // Two decimals below 1, one below 10: the rule of targets.ts. No zeros are added to what WHO publishes.
  const say = (x) => X.shown({ counts: false, rate: false, decimals: 0 }, { v: x });
  assert.deepEqual([0.03, 0.123, 0.5, 4.26, 5, 45.6].map(say), ['0.03', '0.12', '0.5', '4.3', '5', '46']);
});
test('a change under 5% either way is about the same', () => {
  const m = (a, b) => ({ ...indicators.maternal_mortality, series: Object.fromEntries(places.slice(0, 10).map((p) => [p.iso, [[2000, a], [2020, b]]])), range: undefined });
  const way = (a, b) => X.look(m(a, b), null, places, { sex: 'B', region: '', year: 2020, unit: 'rate' }).change.way;
  assert.deepEqual([way(100, 104.9), way(100, 95.1), way(100, 105.1), way(100, 94.9)], ['same', 'same', 'up', 'down']);
});

test('a number that WHO gives only as "<500" is said as a limit, and shares the last place', () => {
  const v = then('hiv_deaths', { year: 2025, unit: 'number' });
  const dza = places.find((p) => p.iso === 'DZA');
  assert.match(X.aboutCountry(v, dza, 'high')[0], /^\*\*Under 500\*\* people died of HIV-related causes in Algeria in 2025\.$/);
  assert.match(X.tipOf(v, dza, 'high'), /\|under 500 deaths/);
  assert.equal(X.shown(v, v.of.get('DZA')), 'under 500');
  const tie = v.rows.filter((r) => r.edge);
  assert.ok(tie.length > 5 && tie.every((r) => r.low === 1 && r.tied === tie.length), 'none of these can be put in order');
  assert.match(X.answer(v).more.join(' '), new RegExp(`lowest in ${tie.length === 11 ? 'eleven' : tie.length} countries \\(under 500 deaths each\\)`));
  assert.match(X.aboutCountry(v, dza, 'high').join(' '), /WHO gives only limits for the \w+ countries with the lowest numbers, so they share a place\./);
  // Its class is certain, because no class begins below the limit.
  assert.equal(X.stepOf(v, v.of.get('DZA')), X.keyOf(v)[0].step);
});
test('a rate of which only a limit is known has no place, and nobody is called lowest', () => {
  const v = then('hiv_deaths', { year: 2025 });
  const stp = places.find((p) => p.iso === 'STP');
  assert.equal(v.of.get('STP').high, 0);
  assert.equal(v.ranked, v.rows.filter((r) => !r.edge).length);
  assert.ok(v.rows.slice(v.ranked).every((r) => r.edge), 'they come last');
  assert.match(X.aboutCountry(v, stp, 'high').join(' '), /That is \*\*under [\d.]+\*\* for every 100,000 people\. WHO gives only an upper limit here, so São Tomé and Príncipe has no place in the list\./);
  assert.doesNotMatch(X.tipOf(v, stp, 'high'), / of \d+/);
  assert.doesNotMatch(X.answer(v).more.join(' '), /lowest/);
  assert.match(X.answer(v).notes.join(' '), /WHO gives only a limit, such as “under 500 deaths”\. The total counts each of them at that limit/);
  // It has a colour only where the limit lies in the lowest class.
  for (const r of v.rows.filter((q) => q.edge)) assert.equal(X.stepOf(v, r), r.v <= v.colours.breaks[0] ? 1 : 0, r.iso);
  assert.equal(X.noColour(v), 'No figure, or only a limit');
  assert.equal(X.noColour(look('mcv1')), 'No figure');
});
test('limits in percentages, at both ends', () => {
  const p = then('hiv_prevalence', { year: 2025, region: 'North' });
  assert.match(X.answer(p).lead, /\*\*under 0\.1%\*\* of adults aged 15 to 49/);
  const a = then('art_coverage', { year: 2025 });
  assert.match(X.aboutCountry(a, places.find((q) => q.iso === 'BWA'), 'high')[0], /\*\*over 98%\*\* of people living with HIV/);
});
test('a figure is said as a limit exactly where WHO prints a sign', () => {
  for (const [key, m] of Object.entries(kept.measures)) {
    const v = then(key, { unit: 'number' });
    for (const [iso, list] of Object.entries(m.series)) for (const [year, x] of list) {
      const sign = m.signs?.[iso]?.find(([y]) => y === year)?.[1] ?? '', f = v.at.get(iso).get(year);
      assert.equal(f.edge ?? '', { '<': 'under', '>': 'over', '': '' }[sign], `${key} ${iso} ${year}`);
      const text = X.shown(v, f);
      assert.equal(/^(under|over) /.exec(text)?.[1] ?? '', f.edge ?? '', `${key} ${iso} ${year}: ${text}`);
      assert.equal(bare(f.v), x);
    }
  }
  // Two countries with the same number in the same year: "<0.1" for Algeria, and a plain 0.1 for Libya.
  const p = then('hiv_prevalence', { year: 2025 });
  assert.deepEqual(['DZA', 'LBY'].map((iso) => X.shown(p, p.at.get(iso).get(2025))), ['under 0.1', '0.1']);
});
test('no change is worked out from a limit', () => {
  const m = (a, b) => ({ ...indicators.hiv_prevalence, series: Object.fromEntries(places.slice(0, 10).map((p) => [p.iso, [[2000, a], [2020, b]]])), range: undefined });
  const v = (a, b) => X.look(m(a, b), null, places, { sex: 'B', region: '', year: 2020, unit: 'rate' });
  const say = (a, b) => X.answer(v(a, b)).more.join(' ');
  const few = signed(0.1, '<');
  assert.equal(v(few, few).change.way, 'unknown');
  assert.match(say(few, few), /Both figures are rough, so the change is not known\./);
  // From under 0.1 to 0.5 is a rise, whatever the first figure was. How large it is, nobody knows.
  assert.equal(v(few, 0.5).change.way, 'up');
  assert.match(say(few, 0.5), /so it has risen\. One of the two figures is rough, so how far is not known\./);
  assert.equal(v(0.5, few).change.way, 'down');
  for (const t of [say(few, few), say(few, 0.5), say(0.5, few)]) assert.doesNotMatch(t, /\*\*/);
  // Between two plain figures of 0.1 nothing is rough.
  assert.doesNotMatch(say(0.1, 0.1), /rough/);
  // A middle figure halfway between a limit and a figure is a limit too.
  const half = { ...indicators.hiv_prevalence, series: Object.fromEntries(places.slice(0, 10).map((p, i) => [p.iso, [[2020, i < 5 ? few : 0.3]]])), range: undefined };
  assert.match(X.answer(X.look(half, null, places, { sex: 'B', region: '', year: 2020, unit: 'rate' })).lead, /\*\*under 0\.2%\*\*/);
});
test('a small total that rests on limits is a limit itself', () => {
  assert.match(X.answer(then('hiv_deaths', { region: 'North', unit: 'number' })).lead, /\*\*Under [\d,]+\*\* people died/);
  assert.doesNotMatch(X.answer(then('hiv_deaths', { unit: 'number' })).lead, /under|or fewer/i);
});
test('a country with only a limit has no range of places', () => {
  const v = look('hiv_prevalence');
  const q = X.placesQuestion(v, 'high');
  const sure = X.placesFrom(q, X.simulate(q));
  for (const r of v.rows) if (r.edge) assert.ok(!sure.has(r.iso), r.iso);
  assert.ok(sure.size > 20);
});

test('the arrow keys reach every country on the map', () => {
  const project = geoAzimuthalEqualArea().rotate([-18, -3]).scale(700);
  const points = countries.map((c) => { const [x, y] = project([c.lon, c.lat]); return { id: c.iso3, x, y }; });
  const ways = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const start of ['DZA', 'ZAF', 'MUS', 'CPV']) {
    const seen = new Set([start]);
    const next = [start];
    while (next.length) for (const [dx, dy] of ways) { const n = X.neighbour(points, next[0], dx, dy); if (n && !seen.has(n)) { seen.add(n); next.push(n); } if (dy === -1) next.shift(); }
    assert.equal(seen.size, 54, `from ${start}`);
  }
  assert.equal(X.neighbour(points, 'ZMB', 0, 1), 'ZWE');
  assert.equal(X.neighbour(points, 'MUS', 1, 0), null);
});

test('the CSV of rates has a line for every figure', () => {
  const v = look('malaria_deaths');
  const lines = X.rateCsv(v).split('\r\n').filter(Boolean);
  // A rate needs the population of the same year, which can come out later than the deaths.
  const known = (iso, year) => population[iso]?.some(([y]) => y === year);
  assert.equal(lines.length - 1, Object.entries(indicators.malaria_deaths.series).reduce((n, [iso, s]) => n + s.filter(([y]) => known(iso, y)).length, 0));
  assert.ok(lines[0].startsWith('\ufeffiso3,country'));
  // Whoever opens the file later still finds who published the figure, when it was read and who worked out the rate.
  const head = lines[0].split(',');
  for (const c of ['kind', 'source', 'source_url', 'retrieved', 'population_source', 'rate_worked_out_by']) assert.ok(head.includes(c), c);
  // The day is that on which this measure was read. A file from before every measure had a day of its own gives that of the whole reading.
  for (const [own, all] of [['2027-03-05T05:01:00Z', '2027-03-09T05:01:00Z'], [undefined, '2027-03-05T22:01:00Z']]) {
    const dated = X.rateCsv({ ...v, m: { ...v.m, fetchedAt: own } }, all).split('\r\n')[1];
    assert.match(dated, /,estimate,WHO,.*,2027-03-05,"World Bank, https:\/\/data\.worldbank\.org\/indicator\/SP\.POP\.TOTL","Africa Public Health Task Force: number divided by population"$/);
  }
  assert.ok(lines.some((l) => l.includes("Côte d'Ivoire")) || !indicators.malaria_deaths.series.CIV);
  // Limits have the same marks as in the site's other files, for the figure and for both ends of its range.
  const hiv = X.rateCsv(then('hiv_deaths')).replace('\ufeff', '').split('\r\n');
  const at = (iso, year) => { const row = hiv.find((l) => l.startsWith(`${iso},`) && l.split(',')[2] === String(year)).split(','); return ['value_is', 'low_is', 'high_is'].map((c) => row[hiv[0].split(',').indexOf(c)]); };
  assert.deepEqual(at('ERI', 2012), ['', 'less than', '']);
  assert.deepEqual(at('CPV', 2010), ['less than', 'less than', 'less than']);
  assert.deepEqual(at('ZMB', 2020), ['', '', '']);
});

test('with one sex chosen, the title, the unit and the chart name the same people as the sentence', () => {
  assert.equal(X.titleOf(look('obesity', { sex: 'F' })), `${indicators.obesity.label}, women`);
  assert.match(X.titleOf(look('ncd_premature', { sex: 'M' })), /, men$/);
  assert.match(X.titleOf(look('stunting', { sex: 'F' })), /, girls$/);
  assert.match(X.titleOf(look('life_expectancy', { sex: 'F' })), /, women and girls$/);
  for (const m of all.filter((x) => x.sex)) {
    const texts = (v) => [X.titleOf(v), X.unitLine(v), X.trend(v, [], places).yLabel];
    for (const t of [...texts(look(m.key)), X.underTitle(look(m.key))]) assert.doesNotMatch(t, /, (women|girls|men|boys)/, m.key);
    for (const t of texts(look(m.key, { sex: 'M' }))) assert.match(t, /, (men|boys|men and boys)$/, m.key);
  }
});
test('the explorer and the country pages give the same range of places', () => {
  // The country pages ask sharedPlaces() with the newest figures, in the order of the data and with the seed of the measure (standing.ts).
  let compared = 0, open = 0;
  for (const m of all) {
    const v = look(m.key), q = X.placesQuestion(v, 'low');
    if (!q || v.rows.length !== Object.values(m.series).filter((s) => s.at(-1)[0] === v.year).length) continue;
    const by = ordering(q.items.map((it) => new Map(m.series[it.id]).get(v.year)));
    const items = Object.keys(m.series).filter((iso) => v.of.has(iso)).map((id) => { const r = new Map((m.range[id] ?? []).map(([y, ...two]) => [y, two])).get(v.year); return { id, value: by(new Map(m.series[id]).get(v.year)), lo: r && by(r[0]), hi: r && by(r[1]) }; });
    const theirs = sharedPlaces(items, 'low', levelOf(m.key), seedOf(m.key));
    for (const [iso, [lo, hi]] of X.placesFrom(q, X.simulate(q))) { compared++; const p = theirs.get(iso); assert.deepEqual([lo, hi], [p.lo, p.hi], `${m.key} ${iso}`); }
    for (const iso of q.open) { open++; assert.ok(!X.placesFrom(q, X.simulate(q)).has(iso), `${m.key} ${iso}: only a limit, so no range of places beside it`); }
  }
  assert.ok(compared > 300 && open > 5, `${compared} compared, ${open} open`);
});

test('"lowest" and "highest" in the line of a country count every figure that WHO has for it', () => {
  let told = 0, wider = 0;
  for (const m of all) {
    const v = look(m.key);
    for (const p of places) {
      const has = v.at.get(p.iso);
      if (!has) continue;
      const t = X.trend(v, [p.iso, null, null], places);
      const mine = t.series[0].values.filter((q) => q != null);
      assert.equal(mine.length, has.size, `${m.key} ${p.name}: a figure is missing from its line`);
      if (t.x[0] < v.years[0] || t.x.at(-1) > v.years.at(-1)) wider++;
      told++;
    }
    // The line for Africa says which years it speaks of when it leaves some out.
    const africa = X.trend(v, [null, null, null], places).series[0];
    const shown = new Set(X.trend(v, [null, null, null], places).x.filter((_, k) => africa.values[k] != null));
    const some = [...v.at.values()].some((c) => [...c.keys()].some((y) => !shown.has(y)));
    assert.equal(!!africa.part, some, `${m.key}: years left out of the line for Africa`);
  }
  assert.ok(told > 1500 && wider > 0, `${told} lines, ${wider} wider than the slider`);
});

test('the sentence about the highest and the lowest never contradicts the list beside it', () => {
  let left = 0;
  for (const m of all) for (const region of ['', 'North', 'West', 'Central', 'East', 'Southern']) for (const sex of m.bySex ? ['B', 'F', 'M'] : ['B']) {
    const v = look(m.key, { region, sex });
    const a = X.answer(v), text = [a.lead, ...a.more].join(' ');
    const said = text.match(/(Among countries where WHO counts every kind of tobacco|Leaving out [^,]+, where WHO asks for caution), /);
    const rows = v.rows.slice(0, v.ranked), clear = rows.filter((r) => !standsApart(v.m, r.iso));
    if (clear.length < 2) continue;
    const apart = rows.filter((r) => standsApart(v.m, r.iso) && (r.v >= clear[0].v || r.v <= clear.at(-1).v));
    if (/ is highest in /.test(text)) assert.equal(!!said, apart.length > 0, `${m.key} ${region} ${sex}: ${text}`);
    if (said) left++;
  }
  assert.ok(left > 0, 'tobacco in North Africa: Egypt stands first in the list and counts only smoking');
});

test('WHO’s range is told in the unit of the figure, and beside a limit too', () => {
  const m = indicators.hiv_deaths;
  const number = look('hiv_deaths', { unit: 'number' }), rate = look('hiv_deaths');
  let seen = 0;
  for (const p of places) {
    assert.doesNotMatch(X.tipOf(number, p, 'high').split('|')[1], /per 100,000/, `${p.name}: a range of deaths is not a rate`);
    // A year with only a limit has its range in the table, unless both ends say the same as the figure.
    const t = X.trend(number, [p.iso, null, null], places), table = chartTable(t);
    for (const [y, lo, hi] of m.range?.[p.iso] ?? []) {
      const v = m.series[p.iso].find((q) => q[0] === y)?.[1];
      if (v == null || !limitOf(v) || !t.bands.length) continue;
      const row = table.rows.find((r) => r.x === String(y));
      assert.ok(row.cells.at(-1), `${p.name} ${y}: ${lo} to ${hi} is missing`);
      seen++;
    }
  }
  if (Object.values(m.series).flat().some(([, v]) => limitOf(v))) assert.ok(seen > 0);
  // The rate of a limit is rounded outwards: never below the number that WHO's limit allows.
  for (const r of rate.rows) if (r.edge === 'under') { const shown = Number(X.shown(rate, r).replace('under ', '').replace(',', '')); assert.ok(shown >= r.v * (1 - 1e-9), `${r.iso}: ${shown} is less than ${r.v}`); }
});
