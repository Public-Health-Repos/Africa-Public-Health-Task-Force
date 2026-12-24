/** Ordinary questions, typed the way people type them, and what the search box has to show first. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildIndex } from '../src/lib/findindex.ts';
import { prepare, find, wordsOf } from '../src/lib/find.ts';
import { allForPages } from '../src/lib/figures.ts';
import { closest, countryText, slips } from '../src/lib/match.ts';
import { groupNotices, noticesNaming } from '../src/lib/events.ts';
import { topics } from '../src/lib/topics.ts';
import { glossary } from '../src/data/glossary.ts';
import { sections, trustPages, downloads } from '../src/site.ts';

const read = (f) => JSON.parse(readFileSync(new URL(`../src/data/${f}`, import.meta.url), 'utf8'));
const countries = read('countries.json').sort((a, b) => a.name.localeCompare(b.name));
const signals = read('generated/signals.json'), indicators = allForPages(read('generated/indicators.json').indicators);
// The outbreaks are made up here, so that the answers do not change with the news.
const notice = (id, disease, date, isos, extra = {}) => ({ id, title: disease, disease, date, url: `https://example.org/${id}`, countries: isos, regional: false, summary: '', ...extra });
const items = [notice('4', 'Ebola disease', '2026-12-18', ['COD', 'UGA']), notice('3', 'Yellow fever', '2026-12-10', [], { regional: true, named: ['GHA', 'NGA'] }), notice('2', 'Cholera', '2026-11-02', ['AGO']), notice('1', 'Marburg virus disease', '2026-01-26', ['ETH'])];
const wider = [{ id: 'w1', title: 'Mpox, several countries', disease: 'Mpox', date: '2026-12-05', url: 'https://example.org/w1', named: ['ZMB'], quotes: [] }];
const events = groupNotices(items);
const menu = sections.flatMap((s) => s.pages);
const raw = {
  countries, areas: read('areas.json'), topics, indicators, people: read('generated/demographics.json').measures,
  pages: [...menu, ...trustPages.filter((t) => !menu.some((p) => p.href === t.href))], glossary,
  events, wider: wider.map((w) => ({ disease: w.disease, named: w.named, latest: w, notices: [w] })), noticesOf: (iso) => noticesNaming(iso, events, items, wider), since: '2024-12-27', now: '2026-12-23T12:00:00Z',
  more: [['Cholera, water and flood', 'Model', '/models/cholera-water-and-flood/', 'simulation simulator simulate', 'How a flood changes a cholera outbreak.'], ['EpiSphere', 'Software', '/software/', 'app tool program', 'Finds outbreaks in weekly counts.'], ['Biostatistician', 'Open seat', '/join/', 'volunteer seat job']],
};
const index = buildIndex(raw);
const f = prepare(index);
const ask = (q, o) => find(f, q, o);
const top = (q, o) => ask(q, o).hits[0];
/** Written "Country, measure: figure", to be compared with the data itself. */
const latest = (key, iso) => indicators[key].series[iso].at(-1)[1];

/** question → the address that has to come first */
const FIRST = {
  // Names and short names of diseases
  malaria: '/watch/diseases/malaria/', TB: '/watch/diseases/tuberculosis/', tuberculosis: '/watch/diseases/tuberculosis/', HIV: '/watch/diseases/hiv/', AIDS: '/watch/diseases/hiv/',
  diabetes: '/watch/diseases/diabetes-and-obesity/', 'high blood pressure': '/watch/diseases/hypertension/', cancer: '/watch/diseases/heart-disease-cancer-diabetes-lung-disease/', bilharzia: '/watch/diseases/neglected-tropical-diseases/',
  malnutrition: '/watch/diseases/child-survival-and-nutrition/', smoking: '/watch/diseases/tobacco-and-air-pollution/', 'car accidents': '/watch/diseases/road-injuries/', suicide: '/watch/diseases/mental-health-and-alcohol/', measles: '/watch/diseases/measles/', 'yellow fever': /\/watch\/(diseases\/yellow-fever|signals\/#e-yellow-fever)/,
  // Outbreaks
  ebola: '/watch/signals/#e-ebola-disease-2026-12-18', cholera: '/watch/signals/#e-cholera-2026-11-02', mpox: '/watch/signals/#wider', 'marburg': '/watch/signals/#e-marburg-virus-disease-2026-01-26',
  outbreaks: '/watch/signals/', 'outbreaks near me': '/watch/signals/', 'outbreak ghana': '/watch/signals/?country=GHA#all', 'outbreaks zambia': '/watch/signals/#wider', 'ebola uganda': '/watch/signals/#e-ebola-disease-2026-12-18', 'outbreaks in uganda': '/watch/signals/?country=UGA#all',
  // Other languages
  paludisme: '/watch/diseases/malaria/', rougeole: '/watch/diseases/measles/', sarampo: '/watch/diseases/measles/', surua: '/watch/diseases/measles/', 'kifua kikuu': '/watch/diseases/tuberculosis/', ukimwi: '/watch/diseases/hiv/', 'السل': '/watch/diseases/tuberculosis/', 'الملاريا': '/watch/diseases/malaria/', tuberculose: '/watch/diseases/tuberculosis/',
  // Countries, cities and provinces
  zambia: '/watch/countries/zmb/', lusaka: '/watch/countries/zmb/', copperbelt: '/watch/countries/?c=zmb&a=copperbelt', 'ivory coast': '/watch/countries/civ/', "cote d'ivoire": '/watch/countries/civ/', drc: '/watch/countries/cod/', congo: '/watch/countries/cog/', swaziland: '/watch/countries/swz/', 'sao tome': '/watch/countries/stp/',
  Zambie: '/watch/countries/zmb/', Misri: '/watch/countries/egy/', 'África do Sul': '/watch/countries/zaf/', 'الجزائر': '/watch/countries/dza/', ZMB: '/watch/countries/zmb/', 'south sudan': '/watch/countries/ssd/', kigali: '/watch/countries/rwa/', 'the gambia': '/watch/countries/gmb/',
  'zambia brief': '/watch/countries/zmb/brief/', 'pdf kenya': '/watch/countries/ken/brief/', 'map of nigeria': '/watch/countries/?c=nga', 'kenya 2030 goals': '/watch/outlook/?c=ken', 'road to 2030 ghana': '/watch/outlook/?c=gha', 'road to 2030': '/watch/outlook/', 'zambia provinces': '/watch/countries/?c=zmb',
  // Pages
  'compare countries': '/watch/explorer/', 'download data': downloads, dataset: downloads, csv: downloads, excel: downloads, 'IHR readiness': '/watch/readiness/', seir: '/models/', 'run a model': '/models/', contact: '/contact/', 'about us': '/task-force/', partner: '/partners/', donate: '/partners/', volunteer: '/join/', latest: /^\/(watch|new)\/$/,
  quiz: '/watch/guess/', glossary: '/glossary/', 'who are you': '/task-force/', corrections: '/corrections/', 'report a mistake': /^\/(contact|corrections)\/$/, rain: '/watch/climate/', forecast: /^\/watch\/(outlook|climate)\/$/, methodology: '/methods/', 'climate change': '/climate/', 'can i trust these numbers': '/standards/', videos: '/videos/',
  // Words
  'what is incidence': '/glossary/#incidence', 'what does prevalence mean': '/glossary/#prevalence', median: '/glossary/#median', R0: '/glossary/#basic-reproduction-number', 'case fatality': '/glossary/#case-fatality-ratio',
  // Small typing mistakes
  measels: '/watch/diseases/measles/', maleria: '/watch/diseases/malaria/', zambai: '/watch/countries/zmb/', tubercolosis: '/watch/diseases/tuberculosis/', diabetis: '/watch/diseases/diabetes-and-obesity/', nigerai: '/watch/countries/nga/',
  // Files
  'malaria csv': '/data/malaria_incidence.csv', 'download malaria deaths': '/data/malaria_deaths.csv',
  // Regions
  'malaria west africa': '/watch/explorer/?i=malaria_incidence&r=West', 'hiv in southern africa': '/watch/explorer/?i=hiv_prevalence&r=Southern',
};
test('ordinary questions lead to the right place', () => {
  const wrong = [];
  for (const [q, want] of Object.entries(FIRST)) {
    const got = top(q)?.href ?? 'nothing';
    if (want instanceof RegExp ? !want.test(got) : got !== want) wrong.push(`${q} → ${got}, not ${want}`);
  }
  assert.deepEqual(wrong, []);
});

/** question → the measure and country whose figure has to come first */
const FIGURES = {
  'malaria zambia': ['malaria_incidence', 'ZMB'], 'zambia malaria': ['malaria_incidence', 'ZMB'], 'malaria in nigeria': ['malaria_incidence', 'NGA'], 'kenya hiv': ['hiv_prevalence', 'KEN'], 'malaria deaths in Nigeria': ['malaria_deaths', 'NGA'],
  'how many doctors in kenya': ['doctors', 'KEN'], 'life expectancy nigeria': ['life_expectancy', 'NGA'], 'tb cases ethiopia': ['tb_incidence', 'ETH'], 'hiv rate south africa': ['hiv_prevalence', 'ZAF'], 'maternal mortality sierra leone': ['maternal_mortality', 'SLE'], 'maternal deaths chad': ['maternal_mortality', 'TCD'],
  'infant mortality mali': ['under5_mortality', 'MLI'], 'newborn deaths ghana': ['neonatal_mortality', 'GHA'], 'measles vaccination uganda': ['mcv1', 'UGA'], 'stunting burundi': ['stunting', 'BDI'], 'clean water madagascar': ['water_basic', 'MDG'], 'obesity egypt': ['obesity', 'EGY'], 'road deaths south africa': ['road_deaths', 'ZAF'],
  'paludisme zambie': ['malaria_incidence', 'ZMB'], 'paludisme au mali': ['malaria_incidence', 'MLI'], 'malária em angola': ['malaria_incidence', 'AGO'], 'vih cameroun': ['hiv_prevalence', 'CMR'], 'malaria zam': ['malaria_incidence', 'ZMB'], 'diabetes south sud': ['diabetes', 'SSD'], 'smoking lesotho': ['tobacco', 'LSO'], 'maleria zambia': ['malaria_incidence', 'ZMB'], 'suicide lesotho': ['suicide', 'LSO'],
  'new hiv infections zambia': ['hiv_incidence', 'ZMB'], 'hiv treatment botswana': ['art_coverage', 'BWA'], 'anemia mali': ['anaemia_women', 'MLI'], 'hiv drc': ['hiv_prevalence', 'COD'], 'how many people live with hiv in kenya': ['hiv_prevalence', 'KEN'], 'road ghana': ['road_deaths', 'GHA'], 'how long do people live in nigeria': ['life_expectancy', 'NGA'],
  'eau potable Niger': ['water_basic', 'NER'], 'água potável Moçambique': ['water_basic', 'MOZ'], 'décès dus au paludisme en RDC': ['malaria_deaths', 'COD'], 'mortes por malária em Moçambique': ['malaria_deaths', 'MOZ'], 'mortalité maternelle au Tchad': ['maternal_mortality', 'TCD'], 'mortalité infantile Mali': ['under5_mortality', 'MLI'], 'mortalidade infantil Angola': ['under5_mortality', 'AGO'], 'espérance de vie Zambie': ['life_expectancy', 'ZMB'], 'médecins Sénégal': ['doctors', 'SEN'], 'high blood pressure ghana': ['hypertension', 'GHA'],
};
test('a disease or measure with a country gives the figure itself, and it is the figure in the data', () => {
  const wrong = [];
  for (const [q, want] of Object.entries(FIGURES)) {
    if (!want) continue;
    // WHO can take a country out of a measure. That is no fault of the search.
    if (!indicators[want[0]]?.series[want[1]]?.length) continue;
    const [key, iso] = want, h = top(q), v = latest(key, iso);
    // The page opens at the year of the figure that was shown.
    if (h?.href !== `/watch/explorer/?i=${key}&c=${iso}&y=${indicators[key].series[iso].at(-1)[0]}`) { wrong.push(`${q} → ${h?.title} ${h?.href}`); continue; }
    const shown = Number(h.figure.replace(/[%,]/g, ''));
    if (Math.abs(shown - v) > 0.5 * 10 ** -indicators[key].decimals + 1e-9) wrong.push(`${q}: shows ${h.figure}, the data say ${v}`);
    if (!h.note.includes(String(indicators[key].series[iso].at(-1)[0]))) wrong.push(`${q}: no year in "${h.note}"`);
  }
  assert.deepEqual(wrong, []);
});
test('people and money are answered too', () => {
  assert.equal(top('population of nigeria').href, '/watch/countries/?c=nga');
  assert.match(top('population of nigeria').figure, /^\d+(\.\d)? million$/);
  assert.equal(top('how many people live in nigeria').title, 'Population, Nigeria');
  assert.equal(top('gdp kenya').title, 'GDP per person, Kenya');
  assert.equal(top('fertility rate niger').title, 'Births per woman, Niger');
});
test('a word that is not finished yet already finds its country', () => {
  for (const [q, want] of [['zam', 'zmb'], ['nig', 'ner'], ['south s', 'ssd'], ['ken', 'ken'], ['mala', 'mwi']]) assert.ok(ask(q).hits.some((h) => h.href === `/watch/countries/${want}/`), q);
  assert.deepEqual(ask('hiv mal').hits.filter((h) => h.figure).map((h) => h.title.split(', ').at(-1)), ['Malawi', 'Mali']);
});
test('of two outbreaks of one disease, the recent one comes first', () => {
  const old = { ...index, events: [['Ebola virus disease', '2025-12-01', ['COD'], 2, '', 'e-old'], ...index.events] };
  assert.equal(find(prepare(old), 'ebola').hits[0].href, '/watch/signals/#e-ebola-disease-2026-12-18');
});
test('a figure is never given for something related but different', () => {
  for (const q of ['cholera zambia', 'depression kenya', 'stroke ghana', 'asthma egypt', 'bilharzia malawi']) {
    const figures = ask(q).hits.filter((h) => h.figure);
    assert.deepEqual(figures.map((h) => h.title), [], q);
    assert.ok(ask(q).hits.length > 1, q);
  }
});
test('every country is found by its name, its code and its names in other languages', () => {
  for (const [i, c] of index.countries.entries()) {
    for (const n of [c[2], c[0], ...c[3]]) {
      const hits = ask(n).hits.slice(0, 2).map((h) => h.href);
      assert.ok(hits.includes(`/watch/countries/${c[1]}/`), `${n} → ${hits.join(' ')}`);
    }
    assert.equal(index.measures.every((m) => m.v.length === index.countries.length), true, String(i));
  }
});
test('every measure and every disease page is found by its own name', () => {
  for (const m of index.measures) if (!m.page) assert.ok(ask(m.label).hits.slice(0, 3).some((h) => h.href === `/watch/explorer/?i=${m.key}`), m.label);
  for (const [slug, name] of index.topics) assert.ok(ask(name).hits.slice(0, 2).some((h) => h.href === `/watch/diseases/${slug}/`), name);
  for (const g of glossary) assert.ok(ask(g.term).hits.slice(0, 4).some((h) => h.kind === 'Word explained'), g.term);
});
test('two countries, a year, a country with no figure, and a country chosen before', () => {
  const two = ask('malaria zambia kenya').hits;
  assert.equal(two[0].href, '/watch/explorer/?i=malaria_incidence&c=ZMB&c=KEN');
  assert.deepEqual(two.filter((h) => h.figure).map((h) => h.title), ['Malaria incidence, Zambia', 'Malaria incidence, Kenya']);
  const old = top('malaria zambia 2010');
  assert.equal(old.href, '/watch/explorer/?i=malaria_incidence&c=ZMB&y=2010');
  assert.equal(old.figure, undefined, 'the figure of another year must not stand beside 2010');
  const none = Object.keys(indicators).find((k) => index.measures.find((m) => m.key === k).v.includes(null));
  const gap = index.countries[index.measures.find((m) => m.key === none).v.indexOf(null)][2];
  // "Congo" is answered with both countries of this name, so the figure can stand in the second line.
  assert.equal(ask(`${indicators[none].label} ${gap}`).hits.find((h) => h.figure).figure, 'No figure');
  const home = ask('malaria', { home: 'ZMB' }).hits;
  assert.equal(home[0].href, '/watch/diseases/malaria/');
  // Your own country comes second, as long as WHO has a figure for it.
  if (indicators.malaria_incidence.series.ZMB?.length) assert.deepEqual([home[1].kind, home[1].href], ['Your country', `/watch/explorer/?i=malaria_incidence&c=ZMB&y=${indicators.malaria_incidence.series.ZMB.at(-1)[0]}`]);
  else assert.ok(!home.some((h) => h.kind === 'Your country' && h.href.includes('malaria_incidence')));
  assert.equal(ask('malaria kenya', { home: 'ZMB' }).hits.some((h) => h.kind === 'Your country'), false);
});
test('a figure that is only a limit says so, and words in brackets do not decide what a measure is about', () => {
  const first = ask('HIV deaths Comoros').hits[0];
  assert.match(first.title, /^HIV-related deaths, Comoros$/);
  const last = index.measures.find((m) => m.key === 'hiv_deaths').v[countries.findIndex((c) => c.iso3 === 'COM')];
  const v = typeof last === 'number' ? last : last?.[0];
  if ([100, 200, 500].includes(v)) assert.equal(first.figure, `under ${v}`);
  assert.match(ask('tb deaths zambia').hits[0].title, /^Tuberculosis deaths/);
});

test('an answer about tobacco says when the figure is a projection, and when only smoking is counted', () => {
  const tobacco = { ...indicators.tobacco, series: { ZMB: [[2022, 14.6], [2024, 14.3]], TCD: [[2024, 7.4]], BEN: [[2024, 6.9]] }, range: {}, lastSurvey: { ZMB: 2018, TCD: 2015, BEN: 2024 }, smokingOnly: ['TCD'] };
  const own = prepare(buildIndex({ ...raw, indicators: { ...indicators, tobacco } }));
  const says = (q) => find(own, q).hits[0].note;
  assert.match(says('tobacco zambia'), /, 2024 \(WHO’s projection, last survey 2018\) · middle African country 7\.4%$/);
  assert.match(says('tobacco chad'), /, 2024 \(WHO’s projection, last survey 2015\) · Smoking only, not compared$/);
  assert.match(says('tobacco benin'), /, 2024 · middle African country 7\.4%$/);
});
test('everyday words for deaths, money, licences and jobs lead to the right place', () => {
  const figures = {
    'how many women die in kenya': ['maternal_mortality', 'ken'], 'women dying in childbirth nigeria': ['maternal_mortality', 'nga'], 'women die giving birth chad': ['maternal_mortality', 'tcd'],
    'how many children die in kenya': ['under5_mortality', 'ken'], 'how many children die in chad': ['under5_mortality', 'tcd'], 'how many children died in mali': ['under5_mortality', 'mli'],
    'under 5 deaths chad': ['under5_mortality', 'tcd'], 'kids dying mali': ['under5_mortality', 'mli'], 'how many babies die in ghana': ['neonatal_mortality', 'gha'], '95-95-95 zambia': ['art_coverage', 'zmb'],
  };
  for (const [q, [key, iso]] of Object.entries(figures)) assert.equal(top(q)?.href.replace(/&y=20\d\d$/, ''), `/watch/explorer/?i=${key}&c=${iso.toUpperCase()}`, q);
  // "CAR" is a country, and a car is a car.
  assert.equal(top('malaria CAR')?.title, 'Malaria incidence, Central African Republic');
  assert.equal(top('car accidents')?.href, '/watch/diseases/road-injuries/');
  for (const q of ['teacher', 'école', 'escola']) assert.equal(top(q)?.href, '/models/measles-school/', q);
  assert.equal(top('gdp per head kenya').title, 'GDP per person, Kenya');
  // Without a country: the pages that show income, births and population for each one.
  for (const q of ['gdp', 'gdp per head', 'gdp per capita', 'income per person']) assert.equal(top(q)?.href, '/watch/countries/', q);
  assert.equal(top('95-95-95').href, '/watch/explorer/?i=art_coverage');
  for (const q of ['licence', 'license', 'credit', 'copyright']) assert.match(top(q)?.href ?? 'nothing', /^\/(standards|data|library)\//, q);
  for (const q of ['job', 'jobs', 'vacancy', 'vacancies']) assert.equal(top(q)?.href, '/join/', q);
});
test('when there is nothing, it says so and shows a way on', () => {
  for (const q of ['covid', 'football', 'xyzxyz']) {
    const r = ask(q);
    assert.match(r.says, /^Nothing here about/, `${q}: ${r.hits.map((h) => h.title)}`);
    assert.equal(r.hits.at(-1).href, '/contact/');
  }
  assert.match(ask('measels').says, /Showing “measles”/);
  assert.equal(ask('malaria').says, '');
  assert.deepEqual(ask('').hits, []);
});
test('letters wrong, missing, added or swapped are counted', () => {
  assert.equal(slips('measels', 'measles'), 1);
  assert.equal(slips('maleria', 'malaria'), 1);
  assert.equal(slips('zambia', 'zambia'), 0);
  assert.equal(slips('kenya', 'ghana'), 3);
  assert.deepEqual(wordsOf('Côte d’Ivoire'), ['cote', 'd', 'ivoire']);
});
test('a country chooser finds a name with a slip in it, and nothing when it is no name at all', () => {
  const texts = countries.map((c) => countryText(c)), near = (q) => closest(q, texts).map((i) => countries[i].name);
  for (const [q, want] of [['zambai', 'Zambia'], ['nigerai', 'Nigeria'], ['camerun', 'Cameroon'], ['ethopia', 'Ethiopia'], ['moçambique', 'Mozambique'], ['zimbabwee', 'Zimbabwe'], ['botswanna', 'Botswana'], ['tanzanai', 'Tanzania'], ['kenia', 'Kenya'], ['senagal', 'Senegal']]) assert.ok(near(q).includes(want), `${q} → ${near(q)}`);
  for (const q of ['france', 'xyzxyz', 'brazil', 'abc']) assert.deepEqual(near(q), [], q);
});
test('a question about deaths is answered with deaths from the cause that was asked, or with no number at all', () => {
  const counted = {
    'malaria deaths zambia': 'malaria_deaths', 'how many people die of malaria in ghana': 'malaria_deaths', 'TB deaths kenya': 'tb_deaths', 'HIV deaths malawi': 'hiv_deaths', 'road deaths tanzania': 'road_deaths', 'people killed on the road ghana': 'road_deaths',
    'suicide deaths lesotho': 'suicide', 'air pollution deaths chad': 'air_pollution_deaths', 'diarrhoea deaths niger': 'wash_mortality', 'newborn deaths ghana': 'neonatal_mortality', 'child mortality sierra leone': 'under5_mortality', 'maternal deaths south sudan': 'maternal_mortality', 'premature deaths namibia': 'ncd_premature',
  };
  for (const [q, key] of Object.entries(counted)) {
    const all = ask(q).hits.filter((h) => h.figure);
    assert.equal(all.length, 1, `${q}: ${all.map((h) => h.title)}`);
    assert.match(all[0].href, new RegExp(`\\?i=${key}&`), q);
  }
  for (const q of ['diabetes deaths egypt', 'measles deaths nigeria', 'tetanus deaths chad', 'smoking deaths tunisia', 'tobacco deaths kenya', 'alcohol deaths uganda', 'hypertension deaths ghana', 'obesity deaths south africa', 'hepatitis b deaths chad', 'yellow fever deaths nigeria', 'rubella deaths kenya',
    'leprosy deaths angola', 'sleeping sickness deaths angola', 'cholera deaths angola', 'stunting deaths burundi', 'malnutrition deaths somalia', 'vaccine deaths kenya', 'ebola deaths uganda', 'covid deaths kenya', 'snake bite deaths kenya', 'deaths kenya', 'how many people die in kenya', 'mortality zambia', 'death rate nigeria'])
    assert.deepEqual(ask(q).hits.filter((h) => h.figure).map((h) => h.title), [], q);
});

test('asked about outbreaks in one country, the answer also names those next door', () => {
  const hit = ask('outbreaks in Zambia').hits.find((h) => h.kind === 'WHO notices');
  assert.match(hit.note, /Next door, in the last 120 days: Ebola disease in the Democratic Republic of the Congo \(18 Dec 2026\)\. Cholera in Angola \(2 Nov 2026\)$/);
  assert.doesNotMatch(ask('outbreaks in Madagascar').hits.find((h) => h.kind === 'WHO notices').note, /Next door/);
});

test('the answer has the figure and the middle country that the pages print, also under 1 and half-way', () => {
  const m = { ...indicators.malaria_incidence, decimals: 0, series: { ZMB: [[2025, 190.2]], SWZ: [[2025, 0.69]], ZAF: [[2025, 0.12]], CPV: [[2025, 0.001]] }, range: {} };
  const small = prepare(buildIndex({ ...raw, indicators: { malaria_incidence: m, hypertension: { ...indicators.hypertension, decimals: 1, series: { ZMB: [[2025, 37.3]], GHA: [[2025, 37.4]] }, range: {} }, tb_deaths: { ...indicators.tb_deaths, decimals: 1, series: { EGY: [[2025, 0.03]], ZMB: [[2025, 20.4]] }, range: { EGY: [[2025, 0.01, 0.09]] } } } }));
  const said = (q) => { const h = find(small, q).hits[0]; return `${h.answer ?? h.figure ?? ''} ${h.note ?? ''}`; };
  assert.match(said('malaria eswatini'), /0\.69/);
  assert.match(said('malaria south africa'), /0\.12/);
  assert.match(said('malaria cape verde'), /<0\.01/);
  assert.match(said('tuberculosis deaths egypt'), /^0\.03\b.*WHO’s range 0\.01 to 0\.1\b/);
  // 37.3 and 37.4 have 37.349999999999994 between them in every program. The pages print it as 37.3.
  assert.match(said('hypertension zambia'), /37\.3\D.*37\.3/);
});
