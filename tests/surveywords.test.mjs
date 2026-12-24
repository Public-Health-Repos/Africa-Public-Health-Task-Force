// The sentences of the country atlas: who is highest, among how many, how sure, and what has changed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { caution, changeWord, fig, hasSentence, inPlace, kindOf, kindWords, mainKind, oneIn, regionName, sayChanges, sayMissing, sayMonths, sayNation, sayRegion, sayRegionChange, sayWhole, sayWhy } from '../src/lib/surveywords.ts';
import { resultOf } from '../src/lib/survey.ts';

const net = { key: 'itn_children', label: 'Children sleeping under a treated net', unit: '% of children under 5', dir: 'better', decimals: 1 };
const hiv = { key: 'hiv', label: 'HIV prevalence', unit: '% of adults tested', dir: 'worse', decimals: 1 };
const under5 = { key: 'under5', label: 'Under-five mortality', unit: 'deaths per 1,000 live births', dir: 'worse', decimals: 0 };
const years = { OLD: { year: 2014, from: '2014-05', to: '2014-09' }, NEW: { year: 2024, from: '2024-05', to: '2024-09' } };
const setting = (n, then) => ({ kind: kindWords('ZMB', Array(n).fill('Province')), type: () => 'Province', year: 2024, then });
const rows = (o, n = 600) => Object.entries(o).map(([name, v]) => (Array.isArray(v) ? [name, v[0], name.toLowerCase(), v[1], v[2], null] : [name, v, name.toLowerCase(), null, null, n]));
const result = (m, now, was, n) => resultOf(m, [{ survey: 'NEW', rows: rows(now, n) }, ...(was ? [{ survey: 'OLD', rows: rows(was, n) }] : [])], years);

test('every survey measure on the site has a sentence of its own', () => {
  const data = JSON.parse(readFileSync(new URL('../src/data/generated/subnational.json', import.meta.url), 'utf8'));
  assert.ok(data.catalogue.length > 20);
  assert.deepEqual(data.catalogue.filter((m) => !hasSentence(m.key)).map((m) => m.key), []);
});

test('the highest and the lowest, among how many, and who is too close to call', () => {
  const r = result(net, { Luapula: 90.3, Northern: 88, Lusaka: 45, Eastern: 70 });
  assert.equal(sayWhole(net, r.regions, setting(4)), 'In Luapula, 90.3% of children under 5 slept under a treated net. That is the highest of the four provinces in the 2024 survey. The lowest is 45%, in Lusaka. Too close to Luapula to call: Northern.');
  const tie = result(net, { Luapula: 90, Northern: 90, Lusaka: 0, Eastern: 0, Western: 0, Southern: 0 });
  assert.equal(sayWhole(net, tie.regions, setting(6)), 'In Luapula and Northern Province, 90% of children under 5 slept under a treated net. That is the highest of the six provinces in the 2024 survey. The lowest is 0%, in four provinces.');
  assert.match(sayWhole(net, result(net, { Luapula: 100, Lusaka: 100 }).regions, setting(2)), /^In every one of the two provinces, 100% of children/);
  assert.match(sayWhole(net, result(net, { Luapula: 50, Lusaka: 49, Northern: 48 }, null, 100).regions, setting(3)), /Too close to Luapula to call: all other provinces\.$/);
  // Without a range or a number of people nothing is said about ties, and nothing is claimed about certainty.
  assert.doesNotMatch(sayWhole(net, result(net, { Luapula: 50, Lusaka: 49 }, null, null).regions, setting(2)), /Too close/);
});

test('the whole country comes first, and beside a region it says whether the two can be told apart', () => {
  const r = result(net, { Luapula: 90.3, Northern: 88, Lusaka: 45, Eastern: 70 });
  const whole = { value: 71.2, lo: 68, hi: 74, was: { value: 60.1, lo: 57, hi: 63 }, change: 'rise' };
  const s = { ...setting(4, 2018), whole };
  assert.equal(sayWhole(net, r.regions, s), 'In the whole country, 71.2% of children under 5 slept under a treated net (about 7 in 10). Of the four provinces in the 2024 survey, Luapula has the highest figure, 90.3%. Lusaka has the lowest, 45%. Too close to Luapula to call: Northern.');
  const tie = result(net, { Luapula: 90, Northern: 90, Lusaka: 0, Eastern: 0, Western: 0, Southern: 0 });
  assert.match(sayWhole(net, tie.regions, { ...setting(6), whole }), /Of the six provinces in the 2024 survey, Luapula and Northern Province have the highest figure, 90%\. Four provinces have the lowest, 0%\.$/);
  const at = (name) => sayRegion(net, r.regions, r.regions.find((x) => x.name === name), s);
  assert.match(at('Eastern'), /The figure for the whole country is 71\.2%\. The two are too close to call\.$/);
  assert.match(at('Lusaka'), /The figure for the whole country is 71\.2%\.$/);
  // A survey that left places out does not speak for the whole country.
  const partly = r.regions.map((x, i) => (i ? x : { ...x, part: 'half of it was left out' }));
  assert.match(sayWhole(net, partly, s), /^In the parts of the country that were visited, 71\.2% of/);
  // Then and now.
  assert.equal(sayNation(net, s), 'The whole country went from 60.1% in 2018 to 71.2% in 2024: clearly better.');
  assert.equal(sayNation(net, { ...s, whole: { ...whole, change: 'none' } }), 'The whole country went from 60.1% in 2018 to 71.2% in 2024: no clear change.');
  assert.equal(sayNation(hiv, { ...s, whole }), 'The whole country went from 60.1% in 2018 to 71.2% in 2024: a clear rise.');
  assert.equal(sayNation(net, { ...s, whole: { ...whole, lo: null, hi: null } }), 'The whole country went from 60.1% in 2018 to 71.2% in 2024. Without a margin of error we cannot say whether that is more than chance.');
  assert.equal(sayNation(net, { ...s, whole: { ...whole, was: { ...whole.was, value: 71.2 }, change: 'none' } }), 'In the whole country the figure is the same in both surveys, 71.2%.');
  assert.equal(sayNation(net, { ...s, whole: { ...whole, was: null, change: null } }), '');
  assert.equal(sayNation(net, setting(4, 2018)), '');
});

test('one region: its figure, its place, and the margin of error of both', () => {
  const r = result(net, { Luapula: 90.3, Northern: 88, Lusaka: 45, Eastern: 70 });
  const at = (name) => sayRegion(net, r.regions, r.regions.find((x) => x.name === name), setting(4));
  assert.equal(at('Eastern'), 'In Eastern Province, 70% of children under 5 slept under a treated net (about 7 in 10). That is the 2nd lowest of the four provinces in the 2024 survey. With its margin of error the figure is between 64.2% and 75.2%.');
  assert.match(at('Luapula'), /^In Luapula, 90\.3% .* \(about 9 in 10\)\. That is the highest of the four provinces in the 2024 survey\. With its margin of error the figure is between 86\.\d% and 93\.\d%, and its place between the highest and the 2nd highest\.$/);
  assert.match(sayRegion(under5, result(under5, { Luapula: [110, 90, 130], Lusaka: [50, 40, 60] }).regions, { name: 'Lusaka', value: 50, area: 'lusaka', lo: 40, hi: 60, n: null, inside: null }, setting(2)), /^In Lusaka, 50 of every 1,000 children born alive died before the age of five, on average over the ten years before the survey\./);
  assert.match(sayRegion(net, [...r.regions, { name: 'Kitwe', value: 60, area: null, lo: null, hi: null, n: null, inside: 'Copperbelt' }], { name: 'Kitwe', value: 60, area: null, lo: null, hi: null, n: null, inside: 'Copperbelt' }, setting(4)), /Kitwe is counted in Copperbelt too, so it has no place of its own\.$/);
});

test('since the earlier survey: only clear changes are named, and grey means that the difference can be chance', () => {
  const r = result(net, { Luapula: 90, Lusaka: 45, Eastern: 60, Northern: 20 }, { Luapula: 60, Lusaka: 44, Eastern: 61, Northern: 55 });
  assert.equal(sayChanges(net, r.regions, setting(4, 2014)), 'Since 2014 the figure is clearly better in one of the four provinces (Luapula) and clearly worse in one (Northern). In the other two there is no clear change: the difference can be chance.');
  assert.equal(sayRegionChange(net, r.regions.find((x) => x.name === 'Northern'), setting(4, 2014)), 'In Northern Province, the figure was 55% in the 2014 survey and is 20% in the 2024 survey. That is clearly worse.');
  assert.equal(sayRegionChange(net, r.regions.find((x) => x.name === 'Lusaka'), setting(4, 2014)), 'In Lusaka, the figure was 44% in the 2014 survey and is 45% in the 2024 survey. That is no clear change: the difference can be chance.');
  const all = result(net, { Luapula: 90, Lusaka: 85, Eastern: 80 }, { Luapula: 40, Lusaka: 44, Eastern: 31 });
  assert.equal(sayChanges(net, all.regions, setting(3, 2014)), 'Since 2014 the figure is clearly better in all of the three provinces.');
  const none = result(net, { Luapula: 50, Lusaka: 50, Eastern: 50 }, { Luapula: 49, Lusaka: 51, Eastern: 50 });
  assert.equal(sayChanges(net, none.regions, setting(3, 2014)), 'Since 2014 there is no clear change in any of the three provinces. The differences can be chance.');
  const bare = result(net, { Luapula: 90, Lusaka: 50, Eastern: 50 }, { Luapula: 10, Lusaka: 51, Eastern: 50 }, null);
  assert.match(sayChanges(net, bare.regions, setting(3, 2014)), /^The surveys give no margin of error for this figure, so we cannot tell which changes since 2014 are real\.$/);
  // HIV prevalence is told as higher or lower, never as better or worse.
  const h = result(hiv, { Luapula: [5, 4, 6], Lusaka: [12, 11, 13], Eastern: [7, 6, 8] }, { Luapula: [9, 8, 10], Lusaka: [12, 11, 13], Eastern: [7, 6, 8] });
  assert.equal(h.why, 'test');
  const later = resultOf(hiv, [{ survey: 'NEW', rows: rows({ Luapula: [5, 4, 6], Lusaka: [12, 11, 13], Eastern: [7, 6, 8] }) }, { survey: 'OLD', rows: rows({ Luapula: [9, 8, 10], Lusaka: [12, 11, 13], Eastern: [7, 6, 8] }) }], { NEW: { year: 2024 }, OLD: { year: 2018 } });
  assert.match(sayChanges(hiv, later.regions, setting(3, 2018)), /^Since 2018 the figure is clearly lower in one of the three provinces \(Luapula\)\./);
  assert.equal(changeWord(hiv, 'fall'), 'Clear fall');
  assert.equal(changeWord(net, 'apart'), 'Not compared');
  assert.equal(changeWord(net, 'unknown'), 'Cannot say');
  // Some regions with a margin of error, one without, one that is new.
  const some = resultOf(net, [
    { survey: 'NEW', rows: [...rows({ Luapula: 90, Lusaka: 45, Eastern: 60 }), ['Northern', 20, 'northern', null, null, null], ['Muchinga', 30, 'muchinga', null, null, 600]] },
    { survey: 'OLD', rows: [...rows({ Luapula: 60, Lusaka: 44, Eastern: 61 }), ['Northern', 55, 'northern', null, null, null]] },
  ], years);
  assert.equal(sayChanges(net, some.regions, setting(5, 2014)), 'Since 2014 the figure is clearly better in one of the three provinces that can be compared (Luapula). In the other two there is no clear change: the difference can be chance. For one province the surveys give no margin of error, so we cannot say. One province cannot be compared: the borders changed, or one of the surveys has no figure.');
  assert.match(sayRegionChange(net, some.regions.find((x) => x.name === 'Northern'), setting(5, 2014)), /we cannot tell whether the change is real\.$/);
});

test('a region that a survey reached only in part: what was left out stands beside its figure', () => {
  const now = rows({ Luapula: 90, Lusaka: 45, Eastern: 60, Northern: 20, Western: 50 });
  const was = rows({ Luapula: 60, Lusaka: 44, Eastern: 61, Northern: 55, Western: 51 });
  const partly = { NEW: { luapula: '28 of the 41 places chosen there were left out' }, OLD: { northern: 'only its towns were visited' } };
  const r = resultOf(net, [{ survey: 'NEW', rows: now }, { survey: 'OLD', rows: was }], years, { partly });
  const at = (name) => r.regions.find((x) => x.name === name);
  const s = setting(5, 2014);
  assert.match(sayRegion(net, r.regions, at('Luapula'), s), /^In Luapula, 90% of children under 5 slept under a treated net \(about 9 in 10\)\. .*The 2024 survey reached only a part of Luapula: 28 of the 41 places chosen there were left out\.$/);
  assert.doesNotMatch(sayRegion(net, r.regions, at('Northern'), s), /reached only a part/, 'the newest survey went everywhere there');
  assert.match(sayWhole(net, r.regions, s), /The lowest is 20%, in Northern Province\. The survey reached only a part of Luapula\./);
  assert.equal(sayRegionChange(net, at('Luapula'), s), 'In Luapula, 90% of children under 5 slept under a treated net. The 2024 survey reached only a part of Luapula: 28 of the 41 places chosen there were left out. So we do not compare the two surveys there.');
  assert.equal(sayRegionChange(net, at('Northern'), s), 'In Northern Province, 20% of children under 5 slept under a treated net. The 2014 survey reached only a part of Northern: only its towns were visited. So we do not compare the two surveys there.');
  assert.equal(sayChanges(net, r.regions, s), 'Since 2014 there is no clear change in any of the three provinces that can be compared. The differences can be chance. Two provinces (Luapula and Northern) cannot be compared: a survey reached only a part of them.');
  // One more is new, so there are two reasons.
  const more = resultOf(net, [{ survey: 'NEW', rows: [...now, ['Muchinga', 30, 'muchinga', null, null, 600]] }, { survey: 'OLD', rows: was }], years, { partly: { OLD: partly.OLD } });
  assert.match(sayChanges(net, more.regions, setting(6, 2014)), /One province \(Northern\) cannot be compared: a survey reached only a part of it\. One province cannot be compared: the borders changed, or one of the surveys has no figure\.$/);
});

test('why a figure is missing or not compared, and when people were visited', () => {
  assert.equal(sayMissing('Kidal', 2024, false), 'The 2024 survey gives no figure for Kidal.');
  assert.equal(sayMissing('Sidama', 2024, true), 'The 2024 survey has no figure for Sidama with the borders on this map. The survey’s own regions are in the list.');
  for (const why of ['first', 'regions', 'gaps', 'periods', 'test', 'season', 'kinds', 'alone']) assert.match(sayWhy(why, 2024), /^No change is shown: .*\.$|^This is the first|^\S.*\.$/, why);
  assert.equal(new Set(['first', 'regions', 'gaps', 'periods', 'test', 'season', 'kinds', 'alone'].map((w) => sayWhy(w, 2024))).size, 8, 'every reason has words of its own');
  assert.equal(sayMonths({ year: 2019, from: '2019-05', to: '2019-09' }), 'from May to September');
  assert.equal(sayMonths({ year: 2023, from: '2023-11', to: '2024-02' }), 'from November 2023 to February 2024');
  assert.equal(sayMonths({ year: 2020, from: '2019-06', to: '2019-06' }), 'in June 2019');
  assert.equal(sayMonths({ year: 2020 }), '');
  assert.match(caution('fever', true), /same time of year/);
  assert.equal(caution('fever', false), '');
});

test('child deaths say that they are averages over ten years', () => {
  const r = result(under5, { Luapula: [60, 50, 70], Lusaka: [40, 30, 50], Eastern: [55, 45, 65] }, { Luapula: [120, 110, 130], Lusaka: [42, 32, 52], Eastern: [58, 48, 68] });
  assert.match(sayChanges(under5, r.regions, setting(3, 2014)), /^Since 2014 the figure is clearly better in one of the three provinces \(Luapula\)\./);
  assert.equal(caution('under5', true), 'Each survey gives the average of the ten years before it.');
  assert.match(caution('under5', false), /ten years/);
  assert.match(sayWhy('periods', 2024), /ten years before it, and those periods overlap/);
});

test('what areas are called, and what 37 of them are in Nigeria', () => {
  assert.deepEqual(kindWords('KEN', Array(47).fill('County')), { one: 'county', many: 'counties' });
  assert.equal(kindWords('CMR', ['Province', 'Province', null]).many, 'survey regions');
  assert.equal(kindWords('CMR', ['Province', 'Province']).many, 'regions');
  assert.equal(kindWords('NGA', Array(37).fill('State')).note, '36 states and the Federal Capital Territory');
  assert.equal(kindWords('ZWE', ['City', 'Province']).many, 'provinces');
  assert.equal(kindWords('MLI', ['District', 'Region']).many, 'areas');
  // Two words with a bar between them came straight from the map file of Libya.
  assert.equal(kindOf('LBY', 'Municipality|Governarate'), 'Area');
  assert.equal(kindOf('TCD', 'Préfecture'), 'Province');
  assert.equal(mainKind('ZWE', ['City', 'City', 'Province', 'Province', 'Province']), 'Province');
  assert.equal(inPlace('Northern', 'Province'), 'Northern Province');
  assert.equal(inPlace('Western Area Rural', 'District'), 'Western Area Rural');
  assert.equal(inPlace('Luapula', 'Province'), 'Luapula');
  assert.equal(inPlace('Lake endemic'), 'the lake endemic zone');
  const zones = result(net, { 'Lake endemic': 50, 'Semi-arid, seasonal': 48, 'Low risk': 47.5 });
  assert.match(sayWhole(net, zones.regions, { ...setting(3), kind: kindWords('KEN', [null]) }), /Too close to the lake endemic zone to call: all other survey regions\.$/);
  const four = result(net, { 'Lake endemic': 50, 'Semi-arid, seasonal': 48, 'Low risk': 47.5, 'Coast endemic': 5 });
  assert.match(sayWhole(net, four.regions, { ...setting(4), kind: kindWords('KEN', [null]) }), /Too close to the lake endemic zone to call: the semi-arid, seasonal zone and the low risk zone\.$/);
  assert.equal(regionName('Brazzaville 2009'), 'Brazzaville');
  assert.equal(regionName('Volta (pre 2022)'), 'Volta (before 2022)');
  assert.equal(regionName('Sud sans Abidjan'), 'Sud without Abidjan');
  assert.equal(kindWords('COM', ['Area', 'Area', 'Area']).many, 'islands');
  assert.equal(inPlace(regionName('Urban Governorates')), 'the urban governorates');
});

test('figures and shares', () => {
  assert.equal(fig(net, 45), '45%');
  assert.equal(fig(under5, 96), '96');
  assert.equal(oneIn(65.8), 'about 7 in 10');
  assert.equal(oneIn(8.3), 'about 1 in 12');
  assert.equal(oneIn(97), 'almost all');
  assert.equal(oneIn(0), '');
});
