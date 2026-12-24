// The country atlas: which regions a survey has, how sure each figure is, what has clearly changed, and who is highest.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chanceOfChange } from '../src/lib/stats.ts';
import { MOVED, NEVER, SEASONAL, byChance, clearOnes, closeTo, commonKind, pack, packNation, placeOf, placeSpan, ranked, rangeOf, regionId, regionsOf, resultOf, sameSeason, shades, told, tone, unpack, unpackNation, wilson } from '../src/lib/survey.ts';

const net = { key: 'itn_children', unit: '% of children under 5', dir: 'better' };
const hiv = { key: 'hiv', unit: '% of adults tested', dir: 'worse' };
const deaths = { key: 'under5', unit: 'deaths per 1,000 live births', dir: 'worse' };
const names = (xs) => xs.map((x) => x.name);

// The file as it was until 23 December 2026: three items, or five with a published range, and two levels mixed in Kenya and Nigeria.
const oldKenya = { survey: 'KE2022DHS', rows: [['Coast', 60, null], ['Mombasa', 55, 'mombasa'], ['Kwale', 71, 'kwale'], ['North Eastern', 12, null], ['Garissa', 5.1, 'garissa'], ['Wajir', 9, 'wajir']] };
const oldNigeria = { survey: 'NG2018DHS', rows: [['North Central', 48, null], ['FCT Abuja', 31, 'fct'], ['Kano', 80, 'kano'], ['South West', 20, null, 18, 22], ['Lagos', 12, 'lagos', 10, 14]] };
// The file from then on: always six items, one level.
const newKenya = { survey: 'KE2022DHS', rows: [['Mombasa', 55, 'mombasa', null, null, 240], ['Kwale', 71, 'kwale', null, null, 310], ['Garissa', 5.1, 'garissa', null, null, 280], ['Wajir', 9, 'wajir', null, null, 330]] };
const newMalawi = { survey: 'MW2024DHS', rows: [['Lilongwe', 60, 'lilongwe', null, null, 900], ['Lilongwe City', 72, null, null, null, 300], ['Mzimba', 64, 'mzimba', null, null, 700], ['Mzuzu City', 70, null, null, null, 200]] };

test('both shapes of the file give one level of regions', () => {
  assert.deepEqual(names(regionsOf(oldKenya, { iso: 'KEN' })), ['Mombasa', 'Kwale', 'Garissa', 'Wajir']);
  assert.deepEqual(names(regionsOf(oldNigeria, { iso: 'NGA' })), ['FCT Abuja', 'Kano', 'Lagos']);
  assert.deepEqual(names(regionsOf(newKenya, { iso: 'KEN' })), names(regionsOf(oldKenya, { iso: 'KEN' })));
  // A survey that reports only by larger regions keeps them: there is nothing to mix them with.
  assert.equal(regionsOf({ survey: 'KE2008DHS', rows: [['Coast', 60, null], ['Nyanza', 41, null]] }, { iso: 'KEN' }).length, 2);
  // Elsewhere a region without a place on our map is a region of its own, such as Douala beside the provinces.
  assert.deepEqual(names(regionsOf({ survey: 'CM2018DHS', rows: [['Littoral', 50, 'littoral'], ['Douala', 61, null]] }, { iso: 'CMR' })), ['Littoral', 'Douala']);
  const [one] = regionsOf(oldNigeria, { iso: 'NGA' }).slice(-1);
  assert.deepEqual([one.lo, one.hi, one.n], [10, 14, null]);
  assert.deepEqual(regionsOf(newKenya, { iso: 'KEN' })[0], { name: 'Mombasa', value: 55, area: 'mombasa', lo: null, hi: null, n: 240, inside: null, part: null });
  // Two rows that claim the same area: the map can show one of them, the list shows both.
  assert.deepEqual(regionsOf({ survey: 'X', rows: [['Maputo', 1, 'maputo'], ['Maputo City', 2, 'maputo']] }).map((r) => r.area), ['maputo', null]);
});

test('places are among all regions of the survey, on the map or not, and a city inside a district is not counted twice', () => {
  const rs = regionsOf(newMalawi, { iso: 'MWI', inside: { 'Lilongwe City': 'Lilongwe' } });
  assert.deepEqual(names(ranked(rs)), ['Lilongwe', 'Mzimba', 'Mzuzu City']);
  const at = (name) => placeOf(rs, rs.find((r) => r.name === name));
  assert.deepEqual(at('Mzuzu City'), { high: 1, low: 3, n: 3, ties: 0 });
  assert.deepEqual(at('Mzimba'), { high: 2, low: 2, n: 3, ties: 0 });
  assert.equal(at('Lilongwe City'), null);
  // The same figure is the same place.
  const tie = regionsOf({ survey: 'X', rows: [['A', 9, 'a', null, null, 1], ['B', 9, 'b', null, null, 1], ['C', 4, 'c', null, null, 1]] });
  assert.deepEqual(placeOf(tie, tie[1]), { high: 1, low: 2, n: 3, ties: 1 });
  assert.equal(regionId(rs[1]), '~lilongwe-city');
  assert.equal(regionId(rs[0]), 'lilongwe');
});

test('a range from the number of people asked: never outside 0 to 100, wider than a simple sample, and very wide where a village shares one answer', () => {
  // Wilson's interval for 10 of 100, checked by hand: 5.5% to 17.4%.
  assert.deepEqual(wilson(0.1, 100).map((x) => +(x * 100).toFixed(1)), [5.5, 17.4]);
  const r = (value, n) => ({ name: 'A', value, area: 'a', lo: null, hi: null, n, inside: null });
  const width = ([lo, hi]) => hi - lo;
  const net500 = rangeOf(r(40, 500), 'itn_children', '% of children under 5');
  assert.ok(net500[0] < 40 && net500[1] > 40);
  // Half as wide again as a simple random sample of 500: 1.5 times 8.6 points.
  assert.ok(Math.abs(width(net500) / (width(wilson(0.4, 500)) * 100) - 1.5) < 0.03);
  assert.ok(width(rangeOf(r(40, 4000), 'water', '% of population')) > 30);
  assert.deepEqual(rangeOf(r(0, 90), 'vacc_none', '% of children')[0], 0);
  assert.equal(rangeOf(r(100, 90), 'vacc_dtp3', '% of children')[1], 100);
  // A published range is used as it is. Without a range and without a number there is none, and rates per 1,000 are not shares.
  assert.deepEqual(rangeOf({ ...r(5, 400), lo: 3, hi: 8 }, 'hiv', '% of adults tested'), [3, 8]);
  assert.equal(rangeOf(r(5, null), 'itn_children', '% of children under 5'), null);
  assert.equal(rangeOf(r(5, 300), 'fertility', 'total fertility rate'), null);
});

test('the chance of a difference is what chanceOfChange simulates, worked out exactly', () => {
  const pairs = [[{ value: 40, lo: 35, hi: 45 }, { value: 46, lo: 41, hi: 51 }], [{ value: 12, lo: 9, hi: 16 }, { value: 8, lo: 6, hi: 11 }], [{ value: 3, lo: 1.5, hi: 6 }, { value: 9, lo: 5, hi: 15 }], [{ value: 90, lo: 84, hi: 94 }, { value: 97, lo: 93, hi: 99 }]];
  for (const [a, b] of pairs) {
    const simulated = 2 * (1 - chanceOfChange({ id: 'a', ...a }, { id: 'b', ...b }, 95, 40_000, 7));
    assert.ok(Math.abs(byChance(a, b) - simulated) < 0.02, `${byChance(a, b)} and ${simulated}`);
  }
  assert.equal(byChance({ value: 4, lo: 3, hi: 5 }, { value: 4, lo: 2, hi: 6 }), 1);
  assert.equal(byChance({ value: 4, lo: null, hi: null }, { value: 9, lo: 8, hi: 10 }), null);
  // Exactly 1.96 standard errors apart is exactly 1 in 20.
  assert.ok(Math.abs(byChance({ value: 0, lo: -3, hi: 3 }, { value: 5, lo: 1, hi: 9 }) - 0.05) < 1e-6);
});

test('the more regions are compared, the clearer a change has to be', () => {
  assert.deepEqual(clearOnes([0.04]), [true]);
  // One of 47 counties at 1 in 25 is what chance alone gives.
  assert.deepEqual(clearOnes([0.04, ...Array(46).fill(0.5)]).filter(Boolean), []);
  assert.deepEqual(clearOnes([0.0005, ...Array(46).fill(0.5)]).filter(Boolean), [true]);
  // When most of them moved, the ones near the edge count too.
  assert.deepEqual(clearOnes([0.001, 0.002, 0.03, 0.04, null]), [true, true, true, true, false]);
  assert.deepEqual(clearOnes([]), []);
});

const run = (survey, rows) => ({ survey, rows });
// All four were done from June to September, so the season never stands between them.
const years = Object.fromEntries(Object.entries({ A2010: 2010, B2015: 2015, C2020: 2020, D2024: 2024 }).map(([k, year]) => [k, { year, from: `${year}-06`, to: `${year}-09` }]));

test('a change is coloured only when it is clear, and never without a range or a number of people', () => {
  const was = run('C2020', [['Kwale', 40, 'kwale', null, null, 600], ['Mombasa', 50, 'mombasa', null, null, 600], ['Garissa', 30, 'garissa', null, null, 600]]);
  const now = run('D2024', [['Kwale', 70, 'kwale', null, null, 600], ['Mombasa', 52, 'mombasa', null, null, 600], ['Garissa', 15, 'garissa', null, null, 600]]);
  const r = resultOf(net, [now, was], years);
  assert.deepEqual(r.regions.map((x) => [x.name, x.was.value, x.change]), [['Kwale', 40, 'rise'], ['Mombasa', 50, 'none'], ['Garissa', 30, 'fall']]);
  assert.equal(r.before, 'C2020');
  assert.deepEqual(r.regions.map((x) => tone(net, x.change)), ['good', '', 'bad']);
  // HIV prevalence rises when treatment keeps people alive, so it is never better or worse.
  assert.equal(tone(hiv, 'rise'), '');
  // The old file has no numbers of people: however large the difference, it cannot be told from chance.
  const bare = (x) => run(x.survey, x.rows.map((y) => y.slice(0, 3)));
  const blind = resultOf(net, [bare(now), bare(was)], years).regions;
  assert.deepEqual(blind.map((x) => x.change), ['none', 'none', 'none']);
  assert.deepEqual(blind.map(told), ['unknown', 'unknown', 'unknown'], 'the reader is told that nobody can say, not that nothing changed');
  assert.deepEqual(r.regions.map(told), ['rise', 'none', 'fall']);
  assert.deepEqual(resultOf(net, [now], years).regions.map(told), ['apart', 'apart', 'apart']);
});

test('what follows the seasons is compared only with a survey from the same months', () => {
  const at = (year, from, to) => ({ year, from: `${year}-${from}`, to: `${to < from ? year + 1 : year}-${to}` });
  assert.equal(sameSeason(at(2018, '08', '12'), at(2024, '10', '12')), true);
  assert.equal(sameSeason(at(2023, '10', '12'), at(2025, '07', '11')), true, 'two of three months are shared');
  assert.equal(sameSeason(at(2018, '02', '06'), at(2024, '08', '10')), false);
  assert.equal(sameSeason(at(2018, '11', '02'), at(2024, '01', '03')), true, 'over the turn of the year');
  assert.equal(sameSeason(at(2018, '11', '02'), at(2024, '03', '06')), false);
  assert.equal(sameSeason({ year: 2018 }, at(2024, '01', '12')), false, 'unknown months are not the same season');
  assert.equal(sameSeason({ year: 2018, from: '2018-05', to: '2019-10' }, at(2024, '02', '02')), true, 'a survey of more than a year covers every season');
  // The survey before was done in the dry months, the one before that in the rains like today's.
  const rows = (v) => ['a', 'b', 'c'].map((n) => [n, v, n, 1, 99, null]);
  const when = { OLD: at(2014, '08', '10'), DRY: at(2019, '02', '05'), NEW: at(2024, '08', '11') };
  const pick = (key, ...ids) => { const r = resultOf({ key, unit: '%' }, ids.map((id) => run(id, rows(20))), when); return r.before ?? r.why; };
  for (const key of SEASONAL) assert.equal(pick(key, 'NEW', 'DRY', 'OLD'), 'OLD', key);
  assert.equal(pick('fever', 'NEW', 'DRY'), 'season');
  assert.equal(pick('stunting', 'NEW', 'DRY', 'OLD'), 'DRY');
});

test('a figure that surveys count in different ways is never compared, and a survey out of line is passed over', () => {
  const rows = (v) => ['a', 'b', 'c'].map((n) => [n, v, n, null, null, 900]);
  for (const key of NEVER) {
    const r = resultOf({ key, unit: '% of population' }, [run('D2024', rows(80)), run('C2020', rows(20))], years);
    assert.deepEqual([r.before, r.why], [null, 'kinds']);
    assert.ok(r.regions.every((x) => x.was === null && told(x) === 'apart'));
  }
  const electricity = { key: 'electricity', unit: '% of population' };
  const runs = [run('D2024', rows(50)), run('C2020', rows(30)), run('B2015', rows(48))];
  assert.equal(resultOf(electricity, runs, years).before, 'C2020');
  assert.equal(resultOf(electricity, runs, years, { alone: { C2020: ['electricity'] } }).before, 'B2015');
  assert.equal(resultOf(electricity, runs.slice(0, 2), years, { alone: { C2020: ['electricity'] } }).why, 'alone');
  assert.equal(resultOf(electricity, runs, years, { alone: { C2020: ['water'] } }).before, 'C2020', 'only for the figure that is out of line');
});

test('a region that kept its name but not its area is not compared across that year', () => {
  const rows = ['Muchinga', 'Eastern', 'Lusaka', 'Southern', 'Western'].map((n) => [n, 40, n.toLowerCase(), null, null, 900]);
  const when = { Z2013: { year: 2013 }, Z2018: { year: 2018 }, Z2024: { year: 2024 } };
  const water = { key: 'water', unit: '% of population' };
  const pairs = (iso, a, b) => resultOf(water, [run(a, rows), run(b, rows)], when, { iso }).regions.filter((r) => r.was).map((r) => r.name).sort();
  assert.deepEqual(pairs('ZMB', 'Z2024', 'Z2018'), ['Lusaka', 'Southern', 'Western']);
  assert.deepEqual(pairs('ZMB', 'Z2018', 'Z2013'), ['Eastern', 'Lusaka', 'Muchinga', 'Southern', 'Western'], 'both from before the move');
  assert.deepEqual(pairs('ZWE', 'Z2024', 'Z2018'), ['Eastern', 'Lusaka', 'Muchinga', 'Southern', 'Western'], 'another country');
  // Every region in the list has to be one that a survey or our map really has, or the rule would do nothing.
  const areas = JSON.parse(readFileSync(new URL('../src/data/areas.json', import.meta.url), 'utf8'));
  for (const [iso, moves] of Object.entries(MOVED)) for (const [year, regions] of moves) {
    assert.ok(year > 1990 && year <= new Date().getFullYear(), iso);
    for (const id of regions) assert.ok(id.startsWith('~') || areas[iso].areas.some((a) => a.id === id), `${iso} ${id}`);
  }
});

test('a region of which a survey reached only a part is compared with nothing', () => {
  const rows = ['Sahel', 'Est', 'Centre', 'Nord', 'Hauts-Bassins'].map((n) => [n, 40, n.toLowerCase(), null, null, 900]);
  const later = rows.map(([n, , id]) => [n, 80, id, null, null, 900]);
  const partly = { D2024: { sahel: '28 of the 41 places chosen there were left out' }, C2020: { est: 'only its towns were visited' } };
  const m = { key: 'stunting', unit: '% of children under 5' };
  const r = resultOf(m, [run('D2024', later), run('C2020', rows)], years, { partly });
  const at = (n) => r.regions.find((x) => x.name === n);
  assert.deepEqual([at('Sahel').was, told(at('Sahel')), at('Sahel').part, at('Sahel').partThen], [null, 'apart', '28 of the 41 places chosen there were left out', null]);
  assert.deepEqual([at('Est').was, told(at('Est')), at('Est').part, at('Est').partThen], [null, 'apart', null, 'only its towns were visited'], 'also when it was the earlier survey');
  assert.deepEqual(['Centre', 'Nord', 'Hauts-Bassins'].map((n) => told(at(n))), ['rise', 'rise', 'rise']);
  // The figure itself is still shown, and it keeps its place among the regions.
  assert.equal(at('Sahel').value, 80);
  assert.equal(placeOf(r.regions, at('Sahel')).n, 5);
  // Without the note the same figures would be a clear rise.
  assert.equal(told(resultOf(m, [run('D2024', later), run('C2020', rows)], years).regions.find((x) => x.name === 'Sahel')), 'rise');
  // The browser gets both notes.
  const back = JSON.parse(JSON.stringify(r.regions.map((x) => pack(x, 1)))).map(unpack);
  assert.deepEqual(back.map((x) => [x.name, x.part, x.partThen]), r.regions.map((x) => [x.name, x.part, x.partThen]));
});

test('the list of partly visited regions names real regions, says what was left out, and gives its source', () => {
  const read = (p) => JSON.parse(readFileSync(new URL(`../src/data/${p}`, import.meta.url), 'utf8'));
  const [{ part: list, named, all, unknown, doubts }, areas] = [read('surveys-partly.json'), read('areas.json')];
  const every = [...list.map((s) => s.survey), ...named, ...all, ...unknown];
  assert.equal(new Set(every).size, every.length, 'each survey stands in one place only');
  for (const s of list) {
    assert.match(s.source, /^https:\/\/\S+$/, s.survey);
    assert.match(s.looked, /^\d{4}-\d\d-\d\d$/, s.survey);
    assert.ok(s.year > 1990 && Math.abs(s.year - s.survey.slice(2, 6)) <= 1, s.survey);
    assert.ok(Object.keys(s.left).length, s.survey);
    for (const [id, left] of Object.entries(s.left)) {
      assert.ok(/^~[a-z0-9-]+$/.test(id) || areas[s.iso].areas.some((a) => a.id === id), `${s.survey} ${id}`);
      // It stands after a colon and before a full stop.
      assert.match(left, /^[^A-Z.].*[^.\s]$/, `${s.survey} ${id}`);
      assert.ok(left.split(' ').length <= 20, `${s.survey} ${id}: too long to read beside a figure`);
    }
  }
  for (const d of doubts) {
    assert.ok(every.includes(d.survey) && areas[d.iso] && d.says.includes(String(d.year)), d.survey);
    assert.match(d.says, /^[A-Z].*[^.]\.$/, d.survey);
    for (const s of d.says.split(/(?<=\.) /)) assert.ok(s.split(' ').length <= 25, `${d.survey}: too long`);
    assert.match(d.source, /^https:\/\/\S+$/, d.survey);
  }
});

test('regions are compared only when they have the same borders', () => {
  // Songwe was cut out of Mbeya: the name stayed, the place did not, so only one of the two is on our map.
  const now = run('D2024', [['Mbeya', 60, null, null, null, 500], ['Songwe', 20, null, null, null, 500], ['Iringa', 40, 'iringa', null, null, 500], ['Lindi', 41, 'lindi', null, null, 500], ['Douala', 9, null, null, null, 500]]);
  const was = run('C2020', [['Mbeya', 20, 'mbeya', null, null, 500], ['Iringa', 41, 'iringa', null, null, 500], ['Lindi', 40, 'lindi', null, null, 500], ['Douala', 30, null, null, null, 500]]);
  const r = resultOf(net, [now, was], years);
  assert.deepEqual(Object.fromEntries(r.regions.map((x) => [x.name, x.change])), { Mbeya: null, Songwe: null, Iringa: 'none', Lindi: 'none', Douala: 'fall' });
  // One region of many says nothing about a country, so the earlier survey is left out.
  const few = resultOf(net, [run('D2024', ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'].map((n) => [n, 5, n, null, null, 90])), run('C2020', [['a', 9, 'a', null, null, 90], ['old', 5, null, null, null, 90]])], years);
  assert.equal(few.before, null);
  assert.equal(few.why, 'regions');
  // The Comoros: the same three islands, but the earlier survey has no figure for one of them. The borders are not the reason.
  const islands = (...ns) => ns.map((n) => [n, 30, n, null, null, 400]);
  assert.equal(resultOf(net, [run('D2024', islands('a', 'b', 'c')), run('C2020', islands('a', 'b'))], years).why, 'gaps');
  assert.equal(resultOf(net, [run('D2024', islands('a', 'b', 'c')), run('C2020', islands('a', 'b', 'x'))], years).why, 'regions');
  // Malawi: the newest earlier survey has other regions. The one before it has today's, but was done in other months. That is the reason to give.
  const when = { ...years, B2015: { year: 2015, from: '2015-11', to: '2016-02' } };
  assert.equal(resultOf(net, [run('D2024', islands('a', 'b', 'c')), run('C2020', islands('x', 'y', 'z')), run('B2015', islands('a', 'b', 'c'))], when).why, 'season');
  assert.equal(resultOf(net, [run('D2024', islands('a', 'b', 'c')), run('C2020', islands('x', 'y', 'z')), run('B2015', islands('x', 'y', 'w'))], when).why, 'regions', 'none has them: the newest one tells');
});

test('which earlier survey is compared with', () => {
  const rows = (v) => ['a', 'b', 'c', 'd'].map((n) => [n, v, n, 1, 99, null]);
  const pick = (m, ...ids) => { const r = resultOf(m, ids.map((id, i) => run(id, rows(10 + i))), years); return r.before ?? r.why; };
  assert.equal(pick(net, 'D2024', 'C2020', 'B2015'), 'C2020');
  assert.equal(pick(net, 'D2024'), 'first');
  // Child deaths are averages over ten years, so two surveys need ten years between them.
  assert.equal(pick(deaths, 'D2024', 'C2020', 'B2015'), 'periods');
  assert.equal(pick(deaths, 'D2024', 'C2020', 'B2015', 'A2010'), 'A2010');
  // The HIV test changed around 2015, so a survey from 2015 or before stands apart from the later ones.
  assert.equal(pick(hiv, 'D2024', 'B2015', 'A2010'), 'test');
  assert.equal(pick(hiv, 'B2015', 'A2010'), 'test');
  assert.equal(pick(hiv, 'D2024', 'C2020'), 'C2020');
  // The newest one with half of the regions, before a newer one with fewer.
  const some = run('C2020', [['a', 1, 'a', 0, 2, null], ['x', 1, null, 0, 2, null]]);
  const r = resultOf(net, [run('D2024', rows(10)), { ...some, rows: [...some.rows, ['b', 1, 'b', 0, 2, null], ['c', 1, 'c', 0, 2, null]] }, run('B2015', rows(9))], years);
  assert.equal(r.before, 'C2020');
});

test('places and near ties once the margin of error is allowed for', () => {
  const rs = regionsOf(run('X', [['A', 50, 'a', 45, 55, null], ['B', 49, 'b', 44, 54, null], ['C', 48, 'c', 43, 53, null], ['D', 10, 'd', 8, 12, null]]));
  assert.deepEqual(placeSpan(rs, rs[0], 'k'), [1, 3]);
  assert.deepEqual(placeSpan(rs, rs[3], 'k'), [1, 1]);
  assert.deepEqual(names(closeTo(rs, rs[0])), ['B', 'C']);
  assert.deepEqual(closeTo(rs, rs[3]), []);
  const bare = regionsOf(run('X', [['A', 50, 'a'], ['B', 49, 'b']]));
  assert.equal(placeSpan(bare, bare[0], 'k'), null);
  assert.equal(closeTo(bare, bare[0]), null);
  // Regions that share the lowest figure share its place in the simulation too.
  const none = regionsOf(run('X', [['A', 0, 'a', 0, 2, null], ['B', 0, 'b', 0, 2, null], ['C', 0, 'c', 0, 2, null], ['D', 30, 'd', 25, 35, null]]));
  assert.equal(placeSpan(none, none[2], 'k')[0], 1);
});

test('the whole country is compared only when both surveys reached all of it', () => {
  const at = (id, rows, whole) => ({ survey: id, rows: rows.map(([n, v]) => [n, v, n, null, null, 600]), whole: whole && [whole, null, null, 1800] });
  const now = at('D2024', [['a', 60], ['b', 50], ['c', 40]], 50.4), then = at('C2020', [['a', 50], ['b', 42], ['c', 33]], 41.8);
  const { whole } = resultOf(net, [now, then], years);
  assert.deepEqual([whole.value, whole.was.value, whole.change, told(whole)], [50.4, 41.8, 'rise', 'rise']);
  assert.ok(whole.lo > 46 && whole.hi < 55, 'its margin is worked out from everybody who was asked');
  assert.deepEqual(unpackNation(JSON.parse(JSON.stringify(packNation(whole, 1)))), { value: 50.4, lo: 46.9, hi: 53.9, was: { value: 41.8, lo: 38.4, hi: 45.2 }, change: 'rise' });
  // Little has changed.
  assert.equal(resultOf(net, [now, at('C2020', [['a', 60], ['b', 49], ['c', 41]], 49.9)], years).whole.change, 'none');
  // One of the two left a region out, or reached only a part of it: the figure is not about the same people.
  const apart = (r) => [r.whole.value, r.whole.was, r.whole.change, told(r.whole)];
  const alone = [50.4, null, null, 'apart'];
  const four = at('D2024', [['a', 60], ['b', 50], ['c', 40], ['d', 20]], 50.4);
  assert.deepEqual(apart(resultOf(net, [four, then], years)), alone);
  assert.deepEqual(apart(resultOf(net, [now, at('C2020', [['a', 50], ['b', 42], ['c', 33], ['d', 9]], 41.8)], years)), alone);
  assert.deepEqual(apart(resultOf(net, [now, then], years, { partly: { C2020: { a: 'half of it was left out' } } })), alone);
  // A border that moved between two provinces changes nothing for the country.
  const zambia = resultOf(net, [at('D2024', [['muchinga', 60], ['eastern', 50], ['a', 40], ['b', 40], ['c', 40]], 45), at('C2020', [['muchinga', 60], ['eastern', 50], ['a', 40], ['b', 40], ['c', 40]], 45)], years, { iso: 'ZMB' });
  assert.deepEqual([zambia.regions.filter((r) => !r.was).length, zambia.whole.was.value, zambia.whole.change], [2, 45, 'none']);
  // A file from before 24 December 2026 has none, and a figure without a margin of error cannot be judged.
  assert.equal(resultOf(net, [at('D2024', [['a', 1], ['b', 2]]), then], years).whole, null);
  const births = resultOf({ key: 'fertility', unit: 'total fertility rate' }, [now, then], years).whole;
  assert.deepEqual([births.lo, told(births)], [null, 'unknown']);
  assert.deepEqual(unpackNation(packNation(births, 1)), births);
});

test('the short form for the browser keeps everything the page needs', () => {
  const r = resultOf(net, [run('D2024', [['Kwale', 70, 'kwale', null, null, 600], ['Lilongwe City', 7, null, null, null, 90]]), run('C2020', [['Kwale', 40, 'kwale', null, null, 600], ['Lilongwe City', 7, null, null, null, 90]])], years, { inside: { D2024: { 'Lilongwe City': 'Lilongwe' } } });
  const back = JSON.parse(JSON.stringify(r.regions.map((x) => pack(x, 1)))).map(unpack);
  back.forEach((x, i) => {
    assert.deepEqual([x.name, x.value, x.area, x.n, x.change, x.inside, x.was.value], [r.regions[i].name, r.regions[i].value, r.regions[i].area, r.regions[i].n, r.regions[i].change, r.regions[i].inside, r.regions[i].was.value]);
    assert.ok(Math.abs(x.lo - r.regions[i].lo) < 0.051 && Math.abs(x.was.hi - r.regions[i].was.hi) < 0.051);
  });
  assert.equal(commonKind(['Province', 'Province', 'City']), 'Province');
  assert.equal(commonKind(['Region', 'District']), null);
});

test('few regions: a colour for each figure, and the figure itself in the key', () => {
  const say = (v, d) => v.toFixed(d);
  // The three islands of the Comoros. With classes for many countries the key would say "42.9 to 43.0".
  const islands = shades([49.7, 34.8, 42.9], say, 1);
  assert.deepEqual(islands.key, [[1, '34.8'], [3, '42.9'], [5, '49.7']]);
  assert.deepEqual([34.8, 42.9, 49.7].map(islands.step), [1, 3, 5]);
  // The same figure everywhere: one colour, from the middle of the scale.
  assert.deepEqual(shades([7, 7, 7], say, 0).key, [[3, '7']]);
  assert.equal(shades([7, 7], say, 0).step(7), 3);
  // From six figures on, the same classes as every other map, and every region has a colour that the key names.
  const many = [4, 5, 6.1, 6.6, 7.3, 8.2, 10, 11.6, 12, 12.1];
  const c = shades(many, say, 1);
  assert.equal(c.key.length, 5);
  for (const v of many) assert.ok(c.key.some(([step]) => step === c.step(v)), String(v));
});
