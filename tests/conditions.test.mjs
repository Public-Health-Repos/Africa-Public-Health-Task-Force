// What a figure counts and takes as given: our words say it wherever the figure stands, and never more than WHO does.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { bankNamed, conditionOf, COUNTS, estimated, fileKind, kindInside, kindWords, modelled, NOT_COMPARED, NOT_RATED, ORIGIN, rampOf, REGIONS_ARE, sayEarlyDeath } from '../src/lib/conditions.ts';
import { ageUnit } from '../src/lib/adjusted.ts';
import * as C from '../src/lib/compare.ts';
import { wordsOf } from '../src/lib/comparewords.ts';
import { longText } from '../src/lib/describe.ts';
import { MEANINGS } from '../src/lib/dictionary.ts';
import { sayMiddle } from '../src/lib/diseasewords.ts';
import * as X from '../src/lib/explore.ts';
import { allForPages } from '../src/lib/figures.ts';
import { meansOf, targets } from '../src/lib/goals.ts';
import { methodOf } from '../src/lib/methods.ts';
import { subText } from '../src/lib/outlookview.ts';
import { topics } from '../src/lib/topics.ts';
import { glossary } from '../src/data/glossary.ts';

const at = (f) => new URL(f, import.meta.url);
const read = (f) => JSON.parse(fs.readFileSync(at(f)));
const indicators = allForPages(read('../src/data/generated/indicators.json').indicators);
const countries = read('../src/data/countries.json');
const places = countries.map((c) => ({ iso: c.iso3, name: c.name, slug: c.slug, region: c.region }));
/** Everything the explorer says about a measure in its newest year. `rated: false` is what the file of an unrated measure says. */
const explorer = (key) => { const a = X.answer(X.look({ ...indicators[key], ...(NOT_RATED[key] && { rated: false }) }, null, places, { sex: 'B', region: '', year: 0, unit: 'rate' })); return { ...a, all: [a.lead, ...a.more, ...a.notes].join(' ') }; };
/** Every file with words for a page: no data, and not the record of corrections, which quotes what we wrote before. */
const files = ['pages', 'components', 'lib', 'scripts', 'data'].flatMap((d) => fs.readdirSync(at(`../src/${d}`), { recursive: true }).map((f) => `${d}/${f}`)).filter((f) => /\.(astro|ts)$/.test(f) && f !== 'data/corrections.ts');
const text = (f) => fs.readFileSync(at(`../src/${f}`), 'utf8');

test('the conditions are short sentences without a dash, and the files to download say them word for word', () => {
  const all = [...Object.entries(COUNTS), ...Object.entries(ORIGIN).map(([k, o]) => [k, o.says]), ...Object.entries(NOT_RATED), ['', REGIONS_ARE]];
  for (const [key, said] of all) {
    for (const s of said.split(/(?<=[.:])\s+/)) assert.ok(s.split(/\s+/).length <= 25, s);
    assert.doesNotMatch(said, /[—–!]|\brate\b/, said);
    if (key && key !== 'hiv_prevalence') assert.ok(MEANINGS[key].note.includes(said), `${key}: ${MEANINGS[key].note}`);
  }
  assert.match(MEANINGS.hiv_prevalence.note, /keeps people alive/);
});

test('early death from chronic disease: "would die", and as if nothing else killed people first', () => {
  assert.equal(sayEarlyDeath({ year: 2023, value: 36.6 }), 'At 2023 death rates, about 37 of every 100 people aged 30 would die before 70 from heart disease, cancer, diabetes or lung disease. This is worked out as if nothing else killed people first.');
  assert.match(MEANINGS.ncd_premature.text, /would die before 70/);
  // The explorer opens with the figure, and the condition comes right after it.
  assert.equal(explorer('ncd_premature').more[0], 'This chance is worked out from the death rates of one year, as if nothing else killed people first.');
  assert.equal(meansOf(targets.find((t) => t.key === 'ncd_premature')), 'The chance that a person of 30 would die before 70 from heart disease, cancer, diabetes or lung disease. This chance is worked out from the death rates of one year, as if nothing else killed people first.');
  assert.equal(subText({ key: 'ncd_premature', unit: '% chance of dying between 30 and 70 from a chronic disease' }), '% chance of dying between 30 and 70 from a chronic disease. This chance is worked out from the death rates of one year, as if nothing else killed people first.');
  assert.match(glossary.find((t) => t.term === 'Premature mortality').text, /would die before 70 .* as if nothing else killed people first\./);
  for (const f of files) assert.doesNotMatch(text(f), /\bwill die before\b/, f);
});

test('suicide: not adjusted for age, and what that means between countries', () => {
  for (const s of [explorer('suicide').all, conditionOf('suicide')]) assert.match(s, /These figures are not adjusted for age\. Suicide is rarer among the young, so a country with many young people has a lower figure for that reason alone\./);
});

test('deaths from unsafe water: every cause that WHO counts is named, and hygiene too', () => {
  const page = topics.find((t) => t.indicators.includes('wash_mortality'));
  for (const s of [explorer('wash_mortality').all, MEANINGS.wash_mortality.note, `${conditionOf('wash_mortality')} ${page.reading.join(' ')}`])
    for (const cause of ['diarrhoea', 'chest infections', 'intestinal worms', 'child malnutrition', 'hygiene']) assert.ok(s.includes(cause), `${cause}: ${s}`);
  assert.doesNotMatch(page.reading.join(' '), /related causes/);
});

test('alcohol is an average of three years, in the sentence and in the unit', () => {
  assert.equal(ageUnit('alcohol', 'litres of pure alcohol per adult (15+)'), 'litres of pure alcohol per adult (15+), three-year average');
  assert.equal(ageUnit('alcohol', ageUnit('alcohol', 'litres')), 'litres, three-year average', 'said once, however often it is asked');
  assert.match(explorer('alcohol').lead, /, as a three-year average\.$/);
  assert.match(sayMiddle('alcohol', '', { decimals: 1, unit: 'litres' }, 2022, 4.4, null), /4\.4 litres of pure alcohol each in 2022, as a three-year average\.$/);
  assert.match(wordsOf.get('alcohol').unit, /three-year average/);
  assert.match(MEANINGS.alcohol.text, /three/);
});

test('neglected tropical diseases: preventive treatment of whole districts is in the number', () => {
  for (const s of [explorer('ntd_interventions').all, MEANINGS.ntd_interventions.note]) assert.match(s, /includes people who need preventive treatment because a disease is common in their district, not only people who are ill\./);
});

test('health spending is not rated, like HIV prevalence: no better end, no colour that takes a side, and the reason', () => {
  assert.deepEqual(Object.keys(NOT_RATED), ['hiv_prevalence', 'health_spending']);
  assert.match(text('lib/data.ts'), /export const notRated\b.*NOT_RATED/, 'pages and files take the list from conditions.ts');
  for (const key of Object.keys(NOT_RATED)) {
    assert.equal(rampOf(indicators[key]), 'neutral', key);
    assert.ok(!wordsOf.get(key).good, key);
    assert.ok(explorer(key).notes.includes(NOT_RATED[key]), key);
    assert.doesNotMatch(explorer(key).all, /\b(healthiest|better off|improved|got worse)\b/i, key);
  }
  assert.equal(NOT_RATED.health_spending, 'A higher share is not simply better: it can also come from a small economy or from a lot of foreign aid.');
  assert.equal(rampOf(indicators.uhc_index), 'cover');
  assert.equal(rampOf(indicators.malaria_incidence), 'burden');
  // The pictures of 100 people take no side either.
  const drawn = [...text('lib/story.ts').matchAll(/\{ key: '(\w+)'.*tone: '(\w+)' \}/g)].filter(([, key]) => NOT_RATED[key]);
  assert.ok(drawn.length >= 1 && drawn.every(([, , tone]) => tone === 'neutral'), drawn.join());
});

test('suicide and hepatitis B in children: higher is worse, and still no country is called better or worse than another', () => {
  assert.deepEqual(Object.keys(NOT_COMPARED), ['suicide', 'hepb_under5']);
  for (const [key, why] of Object.entries(NOT_COMPARED)) {
    assert.ok(indicators[key] && !NOT_RATED[key], key);
    assert.ok(why.split(' ').length <= 5 && !/\.$/.test(why), `${key}: a few words for the small print of a table`);
  }
  // The profile, the brief and the front of a country all take their verdict and their place from this one file.
  assert.match(text('lib/standing.ts'), /\bNOT_COMPARED\b/);
});

test('the word for a figure in a file, in a tag and in a sentence is the same one, and "model" is said only where there is one', () => {
  const file = Object.fromEntries(Object.values(indicators).map((m) => [m.key, fileKind(m)]));
  assert.equal(file.malaria_incidence, 'estimate');
  assert.equal(file.measles_cases, 'country report');
  assert.equal(file.doctors, 'worked out from country reports');
  assert.equal(file.hepb_under5, 'country report or estimate');
  assert.equal(file.mcv1, 'estimate');
  // A file that has the word already keeps it.
  assert.equal(fileKind({ key: 'malaria_incidence', kind: 'country report or estimate' }), 'country report or estimate');
  for (const key of ['mcv1', 'mcv2', 'dtp3', 'hepb3', 'health_spending', 'out_of_pocket', 'uhc_index', 'doctors', 'nurses', 'ntd_interventions', 'hepb_under5']) assert.equal(modelled(indicators[key]), false, key);
  for (const key of ['malaria_incidence', 'maternal_mortality', 'ncd_premature']) assert.equal(modelled(indicators[key]), true, key);
  assert.equal(modelled(indicators.measles_cases), false);
  assert.equal(kindInside('mcv1'), 'WHO and UNICEF estimate', 'a name keeps its capitals');
  assert.equal(kindInside('doctors'), 'worked out from country reports');
  assert.equal(kindInside('malaria_incidence'), undefined);
  assert.deepEqual([{ kind: 'estimate' }, { kind: 'country report or estimate' }, { kind: 'reported' }, { kind: 'country report' }].map(estimated), [true, true, false, false]);
});

test('the World Bank’s measure is GDP per person, never income', () => {
  assert.deepEqual(bankNamed('gdp_per_head', { label: 'Income per person', unit: 'US$ a year (GDP per head)', decimals: 0 }), { label: 'GDP per person', unit: 'US$ a year', decimals: 0 });
  assert.deepEqual(bankNamed('urban', { label: 'Living in towns and cities', unit: '%' }), { label: 'Living in towns and cities', unit: '%' });
  assert.match(MEANINGS.gdp_per_head.text, /^The size of the whole economy \(GDP\) divided by the number of people/);
  // Only the module that gives the name, and the record of changes, may still know the old one.
  for (const f of files) if (!['lib/conditions.ts', 'lib/changes.ts'].includes(f)) assert.doesNotMatch(text(f), /income per person|similar incomes|allowing for income|could income explain/i, f);
});

test('doctors, nurses and hepatitis B: WHO works the figures out, and we say from what', () => {
  for (const key of ['doctors', 'nurses']) {
    const { all } = explorer(key);
    assert.doesNotMatch(all, /reported these figures themselves/, key);
    assert.match(all, /WHO may also use other official sources\. WHO divides that number by the United Nations’ figure for the population\. Some sources count everyone who is registered, others only those who are working\./, key);
    assert.equal(kindWords(indicators[key]), 'Worked out from country reports');
  }
  for (const s of [explorer('hepb_under5').all, targets.find((t) => t.key === 'hepb_under5').note]) assert.match(s, /WHO mixes figures that countries sent in with estimates from a model, and its data do not say which is which\. Compare countries with care\./);
  assert.doesNotMatch(explorer('hepb_under5').all, /These are estimates, worked out by WHO/);
  assert.equal(kindWords(indicators.hepb_under5), 'Country reports and estimates');
  assert.equal(kindWords(indicators.malaria_incidence), 'Modelled estimate');
  assert.equal(kindWords(indicators.measles_cases), 'Reported by countries');
  const file = { id: 'doctors', title: '', text: 'Doctors.', source: 'who', kind: 'country report', years: [2000, 2023], countries: 54 };
  assert.match(longText(file), /^Doctors\. Worked out from country reports for 54 of 54 African countries, 2000 to 2023\./);
});

test('the comparison gives the condition with the name of its measure, and one that two measures share once', () => {
  const made = (key) => ({ key, label: key, code: key, fetchedAt: '2026-12-23T09:00:00.000Z', unit: '', decimals: 1, source: 'WHO', sourceUrl: '', series: Object.fromEntries(countries.slice(0, 30).map((c, i) => [c.iso3, [[2020, i + 1]]])) });
  const people = { from: 2000, v: Object.fromEntries(countries.map((c) => [c.iso3, Array.from({ length: 30 }, () => 1e6)])) };
  const said = (x, y) => C.warnings(C.viewOf(C.sideOf(made(x), people), C.sideOf(made(y), people), null, people)).filter((w) => w.id === 'condition').map((w) => w.says);
  assert.deepEqual(said('obesity', 'suicide'), [`Suicide: ${conditionOf('suicide')}`]);
  assert.deepEqual(said('nurses', 'doctors'), [`Doctors, Nurses and midwives: ${conditionOf('doctors')}`]);
  assert.deepEqual(said('obesity', 'tobacco'), []);
});

test('regions: every page where one can be chosen says whose they are, and the methods give the lists', () => {
  assert.equal(REGIONS_ARE, 'The five regions are the African Union’s. WHO groups countries differently.');
  // The list of countries above the map groups them by region. It stands on the page of all countries, which has the line.
  const choose = files.filter((f) => f.endsWith('.astro') && f !== 'components/Atlas.astro' && /(^|[^.\w])regions\.map\(|regionsHtml\(\)/.test(text(f)));
  assert.ok(choose.length >= 8 && choose.includes('pages/watch/countries/index.astro'), choose.join());
  for (const f of choose) assert.match(text(f), /\bREGIONS_ARE\b[^;]*[\]}]/, f);
  assert.equal(methodOf('regions').line, REGIONS_ARE);
  const steps = methodOf('regions').steps.join(' ');
  const n = (r) => countries.filter((c) => c.region === r).length;
  assert.ok(steps.includes(`North Africa has ${n('North')} countries, West Africa ${n('West')}, Central Africa ${n('Central')}, East Africa ${n('East')} and Southern Africa ${n('Southern')}.`), steps);
  const inIt = (r, names) => { for (const name of names) assert.equal(countries.find((c) => c.name === name)?.region, r, name); };
  inIt('North', ['Mauritania']); inIt('Central', ['Burundi', 'Chad']); inIt('East', ['Madagascar', 'Rwanda', 'South Sudan', 'Sudan']);
  // WHO's own rows name the region of each country: seven of the 54 were in its Eastern Mediterranean Region on 24 December 2026.
  const east = steps.match(/Eastern Mediterranean Region: (.+)\.$/)[1].split(/, | and /);
  assert.deepEqual(east, ['Djibouti', 'Egypt', 'Libya', 'Morocco', 'Somalia', 'Sudan', 'Tunisia']);
  assert.ok(steps.includes(`WHO puts ${countries.length - east.length} of the ${countries.length} countries in its African Region. The other seven`), steps);
});
