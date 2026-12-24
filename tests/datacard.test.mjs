/**
 * What the page at /data/ writes and draws about one table (src/lib/datacard.ts), and how it reads a question.
 * Run with: npm test
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { answer, citation, esc, examples, factsHtml, figureText, mapCells, mapKey, mapScale, mapTitle, missing, newestHtml, newestText, readQuery, rowsHtml, search, stripHtml, stripText, withUnit } from '../src/lib/datacard.ts';
import { countryText } from '../src/lib/match.ts';
import { classes } from '../src/lib/breaks.ts';
import { signed } from '../src/lib/atmost.ts';

const countries = JSON.parse(readFileSync(new URL('../src/data/countries.json', import.meta.url), 'utf8'));
const places = countries.map((c) => ({ iso: c.iso3, name: c.name, text: countryText(c) }));
const names = new Map(countries.map((c) => [c.iso3, c.name]));
const file = (kind) => ({ href: `/data/x.${kind}`, full: `https://example.org/data/x.${kind}`, size: '1 KB' });
const card = (o = {}, m = {}) => ({
  id: 'malaria_incidence', title: 'Malaria incidence', text: 'T.', topic: 'Infectious diseases', slot: 1, short: 'WHO', source: 'World Health Organization', official: 'Estimated <malaria> incidence', about: 'https://www.who.int/x?a=1&b=2',
  rows: 10, updated: '2026-12-09T10:00:00Z', retrieved: '2026-12-23', files: { csv: file('csv'), xlsx: file('xlsx'), json: file('json') }, head: ['iso3', 'country', 'year', 'sex', 'value'], first: [['DZA', 'Algeria', 2000, 'both', 0], ['DZA', 'Algeria', 2001, 'both', null]],
  credit: 'WHO, Estimated malaria incidence, 2026, accessed 23 Dec 2026', terms: { label: 'WHO’s terms for its data', href: 'https://www.who.int/t' }, assume: 'ranges',
  m: { unit: 'cases per 1,000 population at risk', decimals: 0, kind: 'Estimates.', years: [2000, 2025], countries: 2, perYear: [[2000, 1], [2025, 2]], bySex: false, range: true, level: 95, newest: [['ZMB', 2025, 267.96, 202.34, 348.91], ['COD', 2021, 300]], map: { ramp: 'burden', values: [['ZMB', 267.96]], from: 2025 }, ...m },
  ...o,
});
/** A figure that WHO prints as "<100". */
const under = (v) => signed(v, '<');
const deaths = card({ id: 'hiv_deaths', title: 'HIV deaths' }, {
  unit: 'estimated deaths', decimals: 0, countries: 4, newest: [['COM', 2025, under(100), under(100), under(100)], ['ZAF', 2025, 53000, 39000, 71000], ['NGA', 2025, 41000, 25000, 60000], ['MAR', 2025, under(500), under(500), 660]],
  map: { ramp: 'burden', per: 100_000, values: [['COM', 11.35], ['ZAF', 81.88], ['NGA', 17.26], ['MAR', 1.3]], from: 2025 },
});

// ---------------------------------------------------------------- Words
test('a figure is written with its unit as it is read aloud', () => {
  assert.equal(withUnit(267.96, 'cases per 1,000 population at risk', 0), '268 cases per 1,000 population at risk');
  assert.equal(withUnit(7.96, '% of adults', 1), '8.0% of adults');
  assert.equal(withUnit(1234.5, 'US$ a year', 0), 'US$ 1,235 a year');
  assert.equal(withUnit(1, 'reported cases', 0), '1 reported case');
  assert.equal(withUnit(4.32, 'total fertility rate', 1), '4.3 children per woman');
});
test('a figure that is only a limit is never written as a figure', () => {
  assert.equal(withUnit(under(100), 'estimated deaths', 0), 'under 100 estimated deaths');
  assert.equal(withUnit(under(0.1), '% of adults', 1), 'under 0.1% of adults');
  assert.equal(withUnit(signed(98, '>'), '% of people with HIV', 0), 'over 98% of people with HIV');
  assert.equal(figureText(under(0.01), 1), 'under 0.01');
  assert.equal(figureText(101, 0), '101');
  // The same numbers without a sign are figures.
  assert.equal(withUnit(100, 'estimated deaths', 0), '100 estimated deaths');
  assert.equal(withUnit(0.1, '% of adults', 1), '0.1% of adults');
});
test('a small figure is never printed as nought', () => {
  assert.equal(withUnit(0.12, 'cases per 1,000 population at risk', 0), '0.12 cases per 1,000 population at risk');
  assert.equal(withUnit(4.4, 'people per square kilometre', 0), '4.4 people per square kilometre');
  assert.equal(withUnit(0.6, '% of adults', 1), '0.6% of adults', 'no added nought: the publisher gives one decimal');
  assert.equal(withUnit(0, 'reported cases', 0), '0 reported cases');
  assert.equal(figureText(0.03, 1), '0.03');
  const rare = card({ id: 'yellow_fever_cases' }, { unit: 'reported cases', range: false, newest: [['CMR', 2025, 2], ['TCD', 2025, 1], ['KEN', 2025, 0], ['GHA', 2025, 700]], map: { ramp: 'burden', per: 100_000, values: [['CMR', 0.006694], ['TCD', 0.0021], ['KEN', 0], ['GHA', 2.04]], from: 2025 } });
  const tips = mapCells(rare, names, classes([0, 0.0021, 0.0067, 2.04], false));
  assert.deepEqual(['CMR', 'TCD', 'KEN', 'GHA'].map((x) => tips.get(x).tip.split('|')[1]), ['0.007 for every 100,000 people', '0.002 for every 100,000 people', '0 for every 100,000 people', '2.0 for every 100,000 people']);
  assert.match(newestHtml(rare, new Map([['TCD', 'Chad']])), /<td class="num">1<\/td><td class="num">0.002<\/td>/);
});
test('a country whose figure is too old for the map has no rate, and the table says so', () => {
  const cases = card({ id: 'yellow_fever_cases' }, { unit: 'reported cases', range: false, newest: [['CMR', 2025, 36], ['BDI', 2011, 0]], map: { ramp: 'burden', per: 100_000, values: [['CMR', 0.12]], from: 2022 } });
  const html = newestHtml(cases, new Map([['CMR', 'Cameroon'], ['BDI', 'Burundi']]));
  assert.ok(html.startsWith('<caption>There is no rate for a figure from before 2022.</caption><thead>'));
  assert.match(html, /Burundi<\/th><td class="num">2011<\/td><td class="num">0<\/td><td class="num"><\/td>/);
  assert.ok(!newestHtml(deaths, names).includes('<caption>'), 'nothing to explain when every figure has its rate');
  assert.ok(!newestHtml(card(), names).includes('<caption>'), 'a measure that is a rate already has no such column');
});
test('the key of the map never shows the same number twice', () => {
  const many = [...Array(20).fill(0), ...[0.0002, 0.0008, 0.002, 0.004, 0.006, 0.009, 0.01, 0.02, 0.03, 0.04, 0.05, 0.08, 0.12, 0.3, 0.9]];
  const key = mapKey(classes(many, false));
  assert.equal(key[0], '0');
  assert.match(key[1], /^up to 0\.\d\d$/);
  assert.equal(new Set(key).size, key.length);
  assert.ok(key.every((l) => { const n = l.match(/[\d.]+/g); return n.length < 2 || n[0] !== n[1]; }), key.join(' | '));
  assert.deepEqual(mapKey(classes([10, 20, 30, 40, 50, 60, 70, 80, 90, 100], false))[0].slice(0, 6), 'under ');
});
test('one number for one country, with its range, its age or its limit', () => {
  assert.equal(answer(card(), 'ZMB', 'Zambia'), 'Zambia, 2025: 268 cases per 1,000 population at risk. WHO’s 95% range: 202 to 349.');
  assert.equal(answer(card(), 'COD', 'DR Congo'), 'DR Congo, 2021: 300 cases per 1,000 population at risk. Nothing newer has been published.');
  assert.equal(answer(card(), 'GMB', 'Gambia'), 'There is no figure for the Gambia.');
  assert.equal(answer(deaths, 'COM', 'Comoros'), 'Comoros, 2025: under 100 estimated deaths. WHO gives only a limit for very low figures.');
  assert.equal(answer(deaths, 'ZAF', 'South Africa'), 'South Africa, 2025: 53,000 estimated deaths. WHO’s 95% range: 39,000 to 71,000.');
});
test('countries without a figure are named when they are few, and counted when they are many', () => {
  assert.equal(missing(card(), new Map([['ZMB', 'Zambia'], ['COD', 'DR Congo'], ['MLI', 'Mali']])), 'none for Mali');
  assert.equal(missing(card(), new Map([['ZMB', 'Zambia'], ['MLI', 'Mali'], ['GMB', 'Gambia']])), 'none for Mali and the Gambia');
  assert.equal(missing(card(), names), 'none for 52 countries');
  assert.equal(missing(card(), new Map([['ZMB', 'Zambia']])), '');
});
test('the credit line ends with the day the reader took the file', () => assert.equal(citation(card(), '2026-12-23'), 'WHO, Estimated malaria incidence, 2026, accessed 23 Dec 2026, downloaded 23 Dec 2026.'));

// ---------------------------------------------------------------- Pieces of the card
test('names and addresses from outside cannot become part of the page', () => {
  assert.equal(esc('<b> & "c"'), '&lt;b&gt; &amp; &quot;c&quot;');
  const facts = factsHtml(card(), names);
  assert.ok(facts.includes('Estimated &lt;malaria&gt; incidence'));
  assert.ok(facts.includes('https://www.who.int/x?a=1&amp;b=2'));
});
test('a real zero is shown as 0 and a gap as the word empty', () => {
  const html = rowsHtml(card());
  assert.ok(html.includes('<td class="num">0</td>'));
  assert.ok(html.includes('<span class="dl-none">empty</span>'));
});
test('a year without figures keeps its place in the row of bars', () => {
  assert.equal(stripHtml(card()).match(/<i /g).length, 26);
  assert.ok(stripHtml(card()).includes('aria-label="2001: 0 of 54 countries"'));
  assert.equal(stripText(card()), 'Between 1 and 2 countries have a figure, depending on the year.');
});
test('the table of newest figures has a row for every country, and says limits in words', () => {
  const html = newestHtml(deaths, names);
  assert.equal(html.match(/<tr data-iso/g).length, 54);
  assert.ok(html.includes('<td class="num">under 100</td>'));
  assert.ok(html.includes('<td class="num">under 11.4</td>'), 'and so is the rate worked out from it');
  const text = newestText(deaths, names, '2026-12-23').split('\n');
  assert.equal(text[0], 'Country\tCode\tYear\tHIV deaths (estimated deaths)\tFigure is\tLow\tHigh');
  assert.ok(text.includes('Comoros\tCOM\t2025\t100\tless than\t<100\t<100'));
  assert.ok(text.includes('Morocco\tMAR\t2025\t500\tless than\t<500\t660'));
  assert.ok(text.includes('South Africa\tZAF\t2025\t53000\t\t39000\t71000'));
  assert.ok(text.includes('Kenya\tKEN\t\t\t\t\t'), 'a country without a figure has empty cells');
  assert.equal(text.length, 57);
});
test('what WHO says beside a figure goes with it: in the one number, in the table and in the copied table', () => {
  const by = { smokingOnly: ['EGY'], caution: { MUS: 'Most recent input data is before 2000, interpret with caution' } };
  const some = card({ id: 'x', title: 'X' }, { unit: '% of children', decimals: 1, countries: 2, range: false, newest: [['MUS', 2024, 7.8], ['ZMB', 2024, 32.6]], map: { ramp: 'burden', values: [['MUS', 7.8], ['ZMB', 32.6]], from: 2024 }, by });
  assert.match(answer(some, 'MUS', 'Mauritius'), /interpret with caution/);
  assert.doesNotMatch(answer(some, 'ZMB', 'Zambia'), /caution/);
  assert.match(newestHtml(some, names), /Mauritius<small class="muted">[^<]*caution/);
  const lines = newestText(some, names, '2026-12-24').split('\n');
  assert.match(lines[0], /\tGood to know$/);
  assert.match(lines.find((l) => l.startsWith('Mauritius')), /interpret with caution/);
  assert.match(lines.find((l) => l.startsWith('Zambia')), /\t$/, 'an empty cell');
  // A measure without such words has no column for them.
  assert.doesNotMatch(newestText(deaths, names, '2026-12-24'), /Good to know/);
});
test('a limit is shaded on the map only when every figure below it has the same shade', () => {
  const scale = mapScale(deaths);
  assert.ok(!scale.includes(11.35), 'a rate from a limit does not set the colours');
  const cells = mapCells(deaths, names, classes([1, 5, 10, 20, 50, 80, 90, 120], false));
  assert.equal(cells.get('COM').step, 0);
  assert.equal(cells.get('COM').limit, true);
  assert.equal(cells.get('COM').tip, 'Comoros|under 11.4 for every 100,000 people|2025. No shade: WHO gives only a limit');
  assert.equal(cells.get('MAR').step, 1, 'the lowest shade is right however low the true figure is');
  assert.ok(cells.get('ZAF').step > 1);
  assert.equal(cells.get('KEN').tip, 'Kenya|No recent figure');
});
test('the heading of the map says what is shown and for which years', () => {
  assert.equal(mapTitle(card()), 'Newest figure, 2025');
  assert.equal(mapTitle(card({}, { map: { ramp: 'burden', per: 100_000, values: [], from: 2022 } })), 'Newest number for every 100,000 people, 2022 to 2025');
});

// ---------------------------------------------------------------- Examples
test('the examples name columns that are in the file', () => {
  const ex = examples(card(), 'COD', names);
  assert.equal(ex.excel, 'https://example.org/data/x.csv');
  assert.equal(ex.sheets, '=IMPORTDATA("https://example.org/data/x.csv")');
  assert.match(ex.sheetsOne, /^=QUERY\(IMPORTDATA\("https:\/\/example\.org\/data\/x\.csv"\), "select Col3, Col5 where Col1 = 'COD' and Col4 = 'both'", 1\)$/);
  assert.match(ex.r, /fileEncoding = "UTF-8-BOM"\)\none <- subset\(malaria_incidence, iso3 == "COD" & sex == "both"\)  # only the Democratic Republic of the Congo\n/);
  assert.match(ex.python, /\.query\("iso3 == 'COD' and sex == 'both'"\)/);
  assert.doesNotMatch(Object.values(ex).join('\n'), /undefined|null|NaN/);
  assert.match(examples(card(), 'ZMB', names).js, /data\.series\.ZMB\.at\(-1\); \/\/ \[2025, 267\.96\]: the newest year and figure$/);
  // A limit is not passed on as a figure, and a country without one is replaced by a country that has one.
  assert.match(examples(deaths, 'COM', names).js, /data\.series\.COM\.at\(-1\); \/\/ \[2025, 100\]: the newest year and a limit\. WHO says only "under 100"$/);
  assert.match(examples(card(), 'CIV', names).js, /data\.series\.ZMB\./);
  assert.match(examples(deaths, 'CIV', names).js, /data\.series\.COM\./);
});

// ---------------------------------------------------------------- Search
test('a country is taken out of the question, however it is called', () => {
  const read = (q) => readQuery(q, places);
  assert.deepEqual(read('malaria zambia'), { iso: 'ZMB', rest: 'malaria' });
  assert.deepEqual(read('doctors in Nigeria?'), { iso: 'NGA', rest: 'doctors' });
  assert.deepEqual(read('Cote d’Ivoire malaria'), { iso: 'CIV', rest: 'malaria' });
  assert.deepEqual(read('hiv south africa'), { iso: 'ZAF', rest: 'hiv' });
  assert.equal(read('south sudan measles').iso, 'SSD');
  assert.equal(read('niger water').iso, 'NER');
  assert.equal(read('nigeria water').iso, 'NGA');
});
test('the two Congos are never mixed up', () => {
  for (const q of ['DR Congo measles', 'measles in dr congo', 'D.R. Congo measles', 'democratic republic of congo measles', 'DRC measles', 'measles congo (DRC)', 'congo kinshasa measles', 'democratic congo measles']) assert.deepEqual(readQuery(q, places), { iso: 'COD', rest: 'measles' }, q);
  for (const q of ['congo measles', 'Republic of the Congo measles', 'republic of congo measles', 'congo brazzaville measles', 'congo-brazzaville measles']) assert.deepEqual(readQuery(q, places), { iso: 'COG', rest: 'measles' }, q);
});
test('neighbours with names in common are never mixed up', () => {
  for (const [q, iso] of [['guinea malaria', 'GIN'], ['guinea bissau malaria', 'GNB'], ['Guinea-Bissau malaria', 'GNB'], ['equatorial guinea malaria', 'GNQ'], ['sudan malaria', 'SDN'], ['south sudan malaria', 'SSD'], ['south africa malaria', 'ZAF'], ['niger malaria', 'NER'], ['nigeria malaria', 'NGA'], ['mali malaria', 'MLI'], ['malawi malaria', 'MWI']])
    assert.deepEqual(readQuery(q, places), { iso, rest: 'malaria' }, q);
});
test('the start of a country’s name counts while it is being typed, if no measure is called by it', () => {
  const knows = (w) => ['malaria', 'water'].some((x) => x.startsWith(w));
  assert.equal(readQuery('malaria zam', places).iso, '');
  assert.deepEqual(readQuery('water central afr', places, knows), { iso: 'CAF', rest: 'water' });
  assert.deepEqual(readQuery('malaria in zam', places, knows), { iso: 'ZMB', rest: 'malaria' });
  assert.deepEqual(readQuery('burkina malaria', places, knows), { iso: 'BFA', rest: 'malaria' });
  // Two countries begin like this, so neither is taken, and the measure is still found.
  assert.deepEqual(readQuery('malaria south', places, knows), { iso: '', rest: 'malaria' });
});
test('the search answers slips, plurals, half a question and another topic', () => {
  const texts = ['malaria incidence | paludisme | infectious', 'malaria deaths | paludisme | infectious', 'tuberculosis deaths | tb | infectious', 'dtp3 vaccine coverage | vaccination | vaccine preventable', 'diabetes prevalence | chronic', 'nurses and midwives | health systems'];
  const ask = (q, here) => search(q, places, texts, here);
  assert.deepEqual(ask('malaria zambia'), { iso: 'ZMB', hits: [0, 1], how: 'fits', said: undefined });
  assert.deepEqual(ask('malaria zam').iso, 'ZMB');
  assert.deepEqual(ask(''), { iso: '', hits: [0, 1, 2, 3, 4, 5], how: 'fits', said: undefined });
  assert.equal(ask('vaccines ethiopia').how, 'fits');
  assert.deepEqual(ask('vaccines ethiopia').hits, [3]);
  assert.deepEqual(ask('tubercolosis'), { iso: '', hits: [2], how: 'respelt', said: 'tuberculosis' });
  // The words that were right stay as they were typed.
  assert.deepEqual(ask('chronic diabetis comoros'), { iso: 'COM', hits: [4], how: 'respelt', said: 'chronic diabetes comoros' });
  for (const q of ['malaria comoros', 'malaria seychelles', 'malaria mauritius']) assert.match(ask(q).iso, /^(COM|SYC|MUS)$/, q);
  assert.deepEqual(ask('malria zambai'), { iso: 'ZMB', hits: [0, 1], how: 'respelt', said: 'malaria zambia' });
  assert.deepEqual(ask('diabetes insulin'), { iso: '', hits: [4], how: 'partly', said: undefined });
  assert.deepEqual(ask('asdfgh'), { iso: '', hits: [], how: 'nothing' });
  // A whole question, as people type it.
  assert.deepEqual(ask('What is the malaria rate in Mali?'), { iso: 'MLI', hits: [0, 1], how: 'fits', said: undefined });
  assert.deepEqual(ask('how many nurses are there in Ghana'), { iso: 'GHA', hits: [5], how: 'fits', said: undefined });
  assert.deepEqual(ask('data for Zambia').iso, 'ZMB');
  assert.equal(ask('data for Zambia').hits.length, texts.length);
  // A chosen topic never hides an answer that another topic has.
  assert.deepEqual(ask('malaria', (i) => i === 0), { iso: '', hits: [0], how: 'fits', said: undefined });
  assert.deepEqual(ask('malaria', (i) => i === 4), { iso: '', hits: [0, 1], how: 'elsewhere', said: undefined });
});
test('half a word is never taken for a country', () => {
  for (const q of ['mal', 'malar', 'malaria', 'malarial']) assert.equal(readQuery(q, places).iso, '', q);
  assert.deepEqual(readQuery('malaria', places), { iso: '', rest: 'malaria' });
  assert.deepEqual(readQuery('', places), { iso: '', rest: '' });
});
