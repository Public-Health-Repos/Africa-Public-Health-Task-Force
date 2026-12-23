// The data explorer: what it works out and what it says, on every measure and for every country.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { geoAzimuthalEqualArea } from 'd3-geo';
import * as X from '../src/lib/explore.ts';
import { only } from '../src/lib/measures.ts';

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url)));
const { indicators } = read('../src/data/generated/indicators.json');
// The same as src/lib/measurefile.ts, which the tests cannot load because it reads the data itself.
for (const [k, v] of Object.entries(read('../src/data/method-changes.json'))) indicators[k].newMethod = v;
for (const [k, v] of Object.entries(only)) Object.assign(indicators[k], v);
const population = read('../src/data/generated/demographics.json').measures.population.series;
const countries = read('../src/data/countries.json');
const places = countries.map((c) => ({ iso: c.iso3, name: c.name, slug: c.slug, region: c.region })).sort((a, b) => a.name.localeCompare(b.name));
const regions = ['', ...new Set(places.map((p) => p.region))];
const all = Object.values(indicators);
const look = (key, c = {}) => X.look(indicators[key], population, places, { sex: 'B', region: '', year: 0, unit: 'rate', ...c });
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
      assert.doesNotMatch(t, /undefined|NaN|null|Infinity|[{}|]| {2}|\.\.|(^|[^\d,])0 deaths|-\d/, `${id(v)}: ${t}`);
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
    for (const r of v.rows) {
      if (!r.high) { assert.ok(r.edge && v.rate, id(v)); continue; }
      const others = v.rows.slice(0, v.ranked);
      if (!r.edge) {
        assert.equal(r.high, 1 + others.filter((o) => o.v > r.v).length, id(v));
        assert.equal(r.low, 1 + others.filter((o) => o.v < r.v).length, id(v));
      }
      assert.equal(r.high + r.low + r.tied, v.ranked + 2, id(v));
    }
  }
});
test('places are within the chosen region, and the words say so', () => {
  const v = look('malaria_incidence', { region: 'West' });
  assert.ok(v.rows.every((r) => r.region === 'West') && v.rows.length < 20);
  assert.equal(v.rows[0].high, 1);
  assert.match(X.aboutCountry(v, places.find((p) => p.iso === 'GHA'), 'high').join(' '), /of West Africa|in West Africa/);
  assert.match(X.aboutCountry(v, places.find((p) => p.iso === 'ZMB'), 'high').join(' '), /no place in the list for West Africa/);
  assert.match(X.answer(v).lead, /^In the middle country of West Africa/);
});
test('a tie is never one winner by alphabet', () => {
  const m = { ...indicators.mcv1, series: { KEN: [[2025, 90]], MLI: [[2025, 90]], TCD: [[2025, 60]], NER: [[2025, 60]], GHA: [[2025, 60]], ZMB: [[2025, 60]], EGY: [[2025, 70]] } };
  const v = X.look(m, null, places, { sex: 'B', region: '', year: 0, unit: 'rate' });
  assert.match(X.answer(v).more.join(' '), /highest in Kenya and Mali \(90% each\) and lowest in four countries \(60% each\)/);
  assert.match(X.aboutCountry(v, places.find((p) => p.iso === 'KEN'), 'high').join(' '), /Kenya shares the highest figure of the 7 countries in the list with one other\./);
  assert.match(X.tipOf(v, places.find((p) => p.iso === 'GHA'), 'high'), /Joint 4th of 7/);
});

test('a rate is the number over the population of the same year', () => {
  const v = look('measles_cases', { year: 2019 });
  const r = v.of.get('COD');
  const cases = indicators.measles_cases.series.COD.find(([y]) => y === 2019)[1];
  const people = population.COD.find(([y]) => y === 2019)[1];
  assert.equal(r.n, cases);
  assert.equal(r.pop, people);
  assert.ok(Math.abs(r.v - (cases / people) * 1e5) < 1e-9);
  // All countries together: cases over people, not the average of the rates.
  const sum = (k) => v.rows.reduce((t, x) => t + x[k], 0);
  assert.ok(Math.abs(v.middle - (sum('n') / sum('pop')) * 1e5) < 1e-9);
});
test('a small country is not hidden behind a big one: by number and by rate the lists differ', () => {
  const n = look('hiv_deaths', { unit: 'number' }).of.get('NGA').high;
  const r = look('hiv_deaths').of.get('NGA').high;
  assert.ok(n <= 5 && r >= 25, `${n} ${r}`);
});
test('without the population file, counts stay numbers', () => {
  const v = X.look(indicators.malaria_deaths, null, places, { sex: 'B', region: '', year: 0, unit: 'rate' });
  assert.equal(v.rate, false);
  assert.equal(X.titleOf(v), 'Malaria deaths');
});
test('a number larger than the population is marked and explained', () => {
  const v = look('ntd_interventions', { year: 2024 });
  assert.deepEqual(v.rows.filter((r) => r.over).map((r) => r.iso), ['CAF']);
  assert.match(X.overText(v), /^The number given for the Central African Republic \(6\.7 million\) is larger than its whole population \(5\.3 million\)\./);
  assert.ok(X.answer(v).notes.includes(X.overText(v)));
  assert.match(X.overText(look('ntd_interventions', { year: 2010 })), /^For \w+ countries the number given is larger/);
  assert.equal(X.overText(look('ntd_interventions', { year: 2024, unit: 'number' })), '');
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
test('women or men alone have no range from WHO, so their places stand alone', () => {
  assert.equal(X.placesQuestion(look('obesity', { sex: 'F' }), 'high'), null);
  assert.ok(X.placesQuestion(look('obesity'), 'high'));
});

test('a change is given only between estimates made with one method', () => {
  for (const v of views()) {
    if (v.m.kind === 'reported') assert.equal(v.change, null, id(v));
    if (v.change) assert.ok(!v.crosses && v.change.from < v.year, id(v));
  }
  const air = look('air_pollution_deaths');
  assert.equal(air.year, 2023);
  assert.equal(air.change, null);
  assert.ok(X.answer(air).more.includes(indicators.air_pollution_deaths.newMethod.note));
  assert.ok(look('air_pollution_deaths', { year: 2021 }).change);
});
test('a change in a percentage is given in points, and matches the two figures printed', () => {
  const v = look('mcv1');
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
    for (const r of v.rows) assert.ok(key.some((k) => k.step === X.stepOf(v, r)), id(v));
  }
});
test('the colours mean the same in every year', () => {
  assert.deepEqual(X.keyOf(look('malaria_deaths', { year: 2005 })), X.keyOf(look('malaria_deaths')));
});

test('the trend: one country has WHO’s range, two have none, a region shows all its countries', () => {
  const v = look('malaria_incidence');
  const one = X.trend(v, ['ZMB'], places);
  assert.equal(one.bands.length, 1);
  assert.equal(one.bands[0].name, 'WHO’s 95% range');
  const two = X.trend(v, ['ZMB', null, 'KEN'], places);
  assert.equal(two.bands.length, 0);
  assert.deepEqual(two.series.map((s) => [s.name, s.slot]), [['Zambia', 1], ['Kenya', 3], ['African median', 'muted']]);
  assert.ok(two.series[0].lo.some((x) => x != null));
  const west = look('malaria_incidence', { region: 'West' });
  assert.equal(X.trend(west, ['GHA'], places).ghosts.length, west.rows.length - 1);
  assert.equal(X.trend(west, ['GHA'], places).series.at(-1).name, 'West Africa median');
  // A total would dwarf single countries.
  assert.equal(X.trend(look('measles_cases', { unit: 'number' }), ['ZMB'], places).series.length, 1);
  assert.equal(X.trend(look('measles_cases'), ['ZMB'], places).series.at(-1).name, 'Africa as a whole');
});
test('single years of a measure stay in the trend', () => {
  const t = X.trend(look('tobacco'), ['KEN'], places);
  assert.equal(t.series[0].values.filter((x) => x != null).length, indicators.tobacco.series.KEN.length);
});

test('a number WHO gives only as "<500" is said as a limit, and shares the last place', () => {
  const v = look('hiv_deaths', { year: 2025, unit: 'number' });
  const dza = places.find((p) => p.iso === 'DZA');
  assert.match(X.aboutCountry(v, dza, 'high')[0], /^\*\*500 or fewer\*\* people died of HIV-related causes in Algeria in 2025\.$/);
  assert.match(X.tipOf(v, dza, 'high'), /\|500 deaths or fewer/);
  assert.equal(X.shown(v, v.of.get('DZA')), '500 or fewer');
  const tie = v.rows.filter((r) => r.edge);
  assert.ok(tie.length > 5 && tie.every((r) => r.low === 1 && r.tied === tie.length), 'none of these can be put in order');
  assert.match(X.answer(v).more.join(' '), new RegExp(`lowest in ${tie.length === 11 ? 'eleven' : tie.length} countries \\(500 deaths or fewer each\\)`));
  // The colour of "500 or fewer" is that of a figure below 500.
  assert.equal(X.stepOf(v, v.of.get('DZA')), X.keyOf(v)[0].step);
});
test('a rate of which only a limit is known has no place, and nobody is called lowest', () => {
  const v = look('hiv_deaths', { year: 2025 });
  const stp = places.find((p) => p.iso === 'STP');
  assert.equal(v.of.get('STP').high, 0);
  assert.equal(v.ranked, v.rows.filter((r) => !r.edge).length);
  assert.ok(v.rows.slice(v.ranked).every((r) => r.edge), 'they come last');
  assert.match(X.aboutCountry(v, stp, 'high').join(' '), /WHO gives only an upper limit here, so São Tomé and Príncipe has no place in the list\./);
  assert.doesNotMatch(X.tipOf(v, stp, 'high'), / of \d+/);
  assert.doesNotMatch(X.answer(v).more.join(' '), /lowest/);
  assert.match(X.answer(v).notes.join(' '), /WHO gives only a limit, such as “500 deaths or fewer”\. The total uses these limits\. On the map/);
});
test('limits in percentages, at both ends', () => {
  const p = look('hiv_prevalence', { year: 2025, region: 'North' });
  assert.match(X.answer(p).lead, /\*\*0\.1% or less\*\* of adults aged 15 to 49/);
  const a = look('art_coverage', { year: 2025 });
  assert.match(X.aboutCountry(a, places.find((q) => q.iso === 'BWA'), 'high')[0], /\*\*98% or more\*\* of people living with HIV/);
  // Every figure on a limit really is the end of its list: no other figure lies beyond it.
  for (const [key, { atMost = [], atLeast = [] }] of Object.entries(only)) {
    const all = Object.values(indicators[key].series).flat().map(([, x]) => x);
    if (atMost.length) assert.ok(all.every((x) => atMost.includes(x) || x > Math.max(...atMost)), key);
    if (atLeast.length) assert.ok(all.every((x) => x <= Math.min(...atLeast)), key);
  }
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
  assert.equal(lines.length - 1, Object.values(indicators.malaria_deaths.series).reduce((n, s) => n + s.length, 0));
  assert.ok(lines[0].startsWith('\ufeffiso3,country'));
  assert.ok(lines.some((l) => l.includes("Côte d'Ivoire")));
});
