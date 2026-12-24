/** Rules for reading each source, checked on real rows from WHO. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { countryFinder, diseaseReader, diseaseKey, indicatorRecord, noticeRows, readCity, readNotices, readIndicator, readReadiness, readRain, readWorldBank, sentences, signsIn, stripHtml, surveyYear } from '../scripts/lib/parse.mjs';
import { INDICATORS } from '../scripts/lib/catalogue.mjs';
import { forPages } from '../src/lib/figures.ts';
import { placeOutside } from '../src/lib/events.ts';

const countries = JSON.parse(readFileSync(new URL('../src/data/countries.json', import.meta.url)));
const notices = JSON.parse(readFileSync(new URL('./fixtures/notices.json', import.meta.url)));
const isos = new Set(countries.map((c) => c.iso3));
const find = countryFinder(countries);
const disease = diseaseReader(countries);
const NOW = Date.parse('2026-12-23T00:00:00Z');

test('a disease named after a country is not that country', () => {
  assert.deepEqual(find('Sudan virus disease – Uganda'), ['UGA']);
  assert.deepEqual(find('Sudan ebolavirus - Uganda'), ['UGA']);
  assert.deepEqual(find('Guinea-worm disease - Chad'), ['TCD']);
  assert.deepEqual(find('Crimean-Congo haemorrhagic fever - Mauritania'), ['MRT']);
  assert.deepEqual(find('Circulating vaccine-derived poliovirus type 2 (cVDPV2) - Papua New Guinea'), []);
  assert.deepEqual(find('Measles - Dominican Republic'), []);
});

test('countries whose names contain each other stay apart', () => {
  assert.deepEqual(find('Cholera - South Sudan'), ['SSD']);
  assert.deepEqual(find('Cholera - Sudan'), ['SDN']);
  assert.deepEqual(find('Cholera - Sudan and South Sudan').sort(), ['SDN', 'SSD']);
  assert.deepEqual(find('Polio - Guinea-Bissau'), ['GNB']);
  assert.deepEqual(find('Polio - Equatorial Guinea'), ['GNQ']);
  assert.deepEqual(find('Ebola - Democratic Republic of the Congo'), ['COD']);
  assert.deepEqual(find('Ebola - Republic of the Congo'), ['COG']);
  assert.deepEqual(find('Measles - Niger'), ['NER']);
  assert.deepEqual(find('Measles - Nigeria'), ['NGA']);
  assert.deepEqual(find("Dengue - Côte d'Ivoire"), ['CIV']);
});

test('every country is found by every one of its names', () => {
  for (const c of countries) for (const n of [c.name, ...c.aliases]) assert.deepEqual(find(`Cholera - ${n}`), [c.iso3], n);
});

test('a place outside Africa is not part of the name of a disease', () => {
  assert.deepEqual(['Avian Influenza A(H9N2) - Italy', 'Nipah virus infection – India', 'Middle East respiratory syndrome coronavirus - Kingdom of Saudi Arabia', 'Undiagnosed disease - Democratic Republic of the Congo'].map(disease), ['Avian Influenza A(H9N2)', 'Nipah virus infection', 'Middle East respiratory syndrome coronavirus', 'Undiagnosed disease']);
});

test('a wider notice about one place elsewhere says which', () => {
  assert.deepEqual(['Avian Influenza A(H9N2) - Italy', 'Middle East respiratory syndrome coronavirus - Kingdom of Saudi Arabia', 'Yellow fever - Global', 'Seasonal influenza - Global situation', 'Hantavirus cluster linked to cruise ship travel, Multi-country', 'Cholera – Multi-country with a focus on countries experiencing current surges', 'Chikungunya virus disease- Global situation', 'COVID-19 - Global Situation'].map(placeOutside),
    ['Italy', 'Kingdom of Saudi Arabia', '', '', '', '', '', '']);
});

test('one disease has one name however WHO writes it', () => {
  const names = ['Marburg virus disease- Ethiopia', 'Marburg Virus Disease–United Republic of Tanzania', 'Outbreak of suspected Marburg Virus Disease– United Republic of Tanzania'].map(disease);
  assert.deepEqual([...new Set(names)], ['Marburg virus disease']);
  assert.equal(new Set(names.map(diseaseKey)).size, 1);
  assert.equal(disease('Sudan virus disease - Uganda'), 'Sudan virus disease');
  assert.equal(disease('Hantavirus outbreak linked to cruise ship travel, Multi-locations'), disease('Hantavirus cluster linked to cruise ship travel, Multi-country'));
  assert.equal(disease('Broader transmission of mpox due to clade Ib MPXV – Global situation'), 'Mpox due to clade Ib MPXV');
  assert.equal(disease('Rift Valley fever- Mauritania and Senegal'), 'Rift Valley fever');
  assert.equal(disease('Ebola disease caused by Bundibugyo virus, Democratic Republic of the Congo & Uganda'), 'Ebola disease caused by Bundibugyo virus');
  assert.equal(disease('Yellow fever - WHO African Region'), 'Yellow fever');
});

test('notices go to the right list and carry the right countries', () => {
  const { items, wider } = readNotices(notices, countries, NOW);
  const at = (list, date, word) => list.find((s) => s.date === date && s.title.includes(word));
  assert.deepEqual(at(items, '2025-02-01', 'Sudan virus').countries, ['UGA']);
  assert.deepEqual(at(items, '2025-04-26', 'Sudan virus').countries, ['UGA']);
  assert.deepEqual(at(items, '2025-11-05', 'Rift Valley').countries.sort(), ['MRT', 'SEN']);
  assert.deepEqual(at(items, '2026-11-20', 'Bundibugyo').countries.sort(), ['COD', 'KEN', 'NGA']);
  // The African Region notice stays on the board and lists the countries its text names.
  const region = at(items, '2026-12-18', 'Yellow fever');
  assert.equal(region.regional, true);
  assert.deepEqual(region.countries, []);
  // Notices about many countries are kept, with WHO's own sentence, in their own list.
  const cholera = at(wider, '2025-08-29', 'Cholera');
  assert.deepEqual(cholera.named.slice().sort(), ['COD', 'COG', 'SDN', 'SSD', 'TCD']);
  assert.ok(cholera.quotes.every((q) => q.text.length > 20 && q.countries.length));
  assert.deepEqual(at(wider, '2026-04-10', 'Avian').named, ['SEN']);
  assert.ok(at(wider, '2026-06-24', 'Yellow fever').named.includes('BFA'));
  // Nothing about Africa, so in neither list.
  assert.equal(at(items, '2026-01-30', 'Nipah'), undefined);
  assert.equal(at(wider, '2026-01-30', 'Nipah'), undefined);
  assert.equal(at(items, '2025-05-20', 'poliovirus'), undefined);
});

test('what WHO’s summary says about a country that is not in the headline is kept, in WHO’s words', () => {
  const notice = (Summary, more = {}) => readNotices([{ Title: 'Ebola disease - Democratic Republic of the Congo', Summary, Overview: '', DonId: 'x', UrlName: 'x', PublicationDate: '2026-12-18T00:00:00Z', ...more }], countries, NOW).items[0];
  const kenya = 'Kenya started its 42 days countdown on 12 November and will be declared free of Ebola on 23 December 2026 if no new case is recorded.';
  assert.deepEqual(notice(`<p>Cases rose in the Democratic Republic of the Congo. ${kenya}</p>`).also, [{ text: kenya, countries: ['KEN'] }]);
  assert.equal(notice('<p>Uganda, Kenya and South Sudan are at high risk.</p>').also, undefined, 'a list of countries is about none of them');
  assert.equal(notice('<p>The outbreak in Ituri goes on, close to the border with Uganda.</p>').also, undefined, 'a neighbour is not the subject');
  assert.equal(notice('<p>In Kenya, a 34-year-old man died on 3 November.</p>').also, undefined, 'a sentence about one patient is never repeated');
  assert.equal(notice('<p>Cases rose.</p>', { Advice: `<p>${'WHO advises countries to look for cases early. '.repeat(6)}</p>` }).advice, true);
  assert.equal(notice('<p>Cases rose.</p>', { Advice: '<p>None.</p>' }).advice, undefined);
  assert.equal(notice('<p>Cases rose.</p>').advice, undefined);
});
test('old notices leave the two-year window', () => {
  const { items, wider } = readNotices(notices, countries, Date.parse('2030-01-01T00:00:00Z'));
  assert.equal(items.length + wider.length, 0);
});

test('sentences are not cut at decimals or abbreviations', () => {
  assert.deepEqual(sentences('Cases rose by 3.5 per cent (e.g. in Chad). Deaths fell.'), ['Cases rose by 3.5 per cent (e.g. in Chad).', 'Deaths fell.']);
  assert.equal(stripHtml('<p>One&nbsp;&amp; two</p><p>Three</p>'), 'One & two Three');
  assert.deepEqual(find(stripHtml('Yellow fever in C&ocirc;te d&#39;Ivoire')), ['CIV']);
  assert.deepEqual(find(stripHtml('S&atilde;o Tom&eacute; and Pr&iacute;ncipe')), ['STP']);
});

const row = (iso, year, value, extra = {}) => ({ SpatialDim: iso, TimeDim: year, NumericValue: value, Dim1: 'SEX_BTSX', Low: null, High: null, Date: '2026-05-01T00:00:00Z', ...extra });

test('an indicator split by something we did not fix is refused', () => {
  const ind = { code: 'X', sex: true };
  assert.throws(() => readIndicator([row('ZMB', 2020, 5), row('ZMB', 2020, 9, { Dim2: 'AGEGROUP_0-4' })], ind, isos), /several different values/);
  // The same value twice is harmless.
  assert.deepEqual(readIndicator([row('ZMB', 2020, 5), row('ZMB', 2020, 5)], ind, isos).series.B, { ZMB: [[2020, 5]] });
});

test('every range of WHO’s is kept, for everybody, for women and for men', () => {
  const got = readIndicator([
    row('ZMB', 2020, 5, { Low: 4, High: 7 }),
    row('ZMB', 2021, 5, { Low: 6, High: 7 }), // does not contain the value: a person is asked, and the pages leave it out
    row('ZMB', 2022, 5, { Low: 5, High: 5 }), // no width: the files have it, and the pages leave it out
    row('ZMB', 2023, 5, { Low: 4 }), // only one end
    row('ZMB', 2020, 6, { Dim1: 'SEX_FMLE', Low: 1, High: 9 }), // for women, kept apart
    row('ZMB', 2020, 4, { Dim1: 'SEX_MLE' }), // for men, without a range
    row('FRA', 2020, 1, { Low: 0, High: 2 }), // not an African country
  ], { code: 'X', sex: true }, isos);
  assert.deepEqual(got.range, { B: { ZMB: [[2020, 4, 7], [2021, 6, 7], [2022, 5, 5]] }, F: { ZMB: [[2020, 1, 9]] }, M: {} });
  assert.deepEqual([got.series.F, got.series.M], [{ ZMB: [[2020, 6]] }, { ZMB: [[2020, 4]] }]);
  assert.deepEqual(got.outside, ['ZMB 2021']);
  assert.equal(got.sourceUpdated, '2026-05-01');
  assert.equal(got.series.B.FRA, undefined);
  assert.deepEqual(forPages({ series: got.series.B, range: got.range.B }).range, { ZMB: [[2020, 4, 7]] });
});

test('readiness scores come from the indicators, not from WHO’s faulty radiation row', () => {
  const part = (cap, i, v) => ({ SpatialDim: 'KEN', TimeDim: 2025, NumericValue: v, Dim1: `IHRSPARCAPACITYLEVEL_${cap}`, Dim2: `IHRSPARINDICATORSCORE_${cap}${i ? `_${i}` : ''}` });
  const total = { SpatialDim: 'KEN', TimeDim: 2025, NumericValue: 65, Dim1: 'IHRSPARCAPACITYLEVEL_TOTL', Dim2: 'IHRSPARINDICATORSCORE_TOTL' };
  const got = readReadiness([total, part('C15', 0, 20), part('C15', 1, 80), part('C01', 0, 50), part('C01', 1, 40), part('C01', 2, 60)], isos);
  assert.deepEqual(got.countries.KEN.caps, { C01: 50, C15: 80 });
  assert.deepEqual(got.corrected, { C15: 1 });
  assert.deepEqual(got.offTotal, []);
  assert.equal(got.latestYear, 2025);
});

test('a missing day of rain stays missing', () => {
  assert.deepEqual(readRain({ time: ['a', 'b', 'c'], precipitation_sum: [0, null, 3.2] }), [['a', 0], ['b', null], ['c', 3.2]]);
});

// ------------------------------------------------------------------ WHO's own words

test('a notice for the whole region carries WHO’s own sentence for every country it names', () => {
  const region = readNotices(notices, countries, NOW).items.find((s) => s.date === '2026-12-18' && s.title.includes('Yellow fever'));
  assert.deepEqual(region.countries, []);
  // DR Congo stands in this notice only as the neighbour of Morobo county in South Sudan.
  assert.deepEqual(region.named.slice().sort(), ['BFA', 'CAF', 'CIV', 'CMR', 'GHA', 'GIN', 'LBR', 'NGA', 'SSD', 'TGO']);
  assert.deepEqual([...new Set(region.quotes.flatMap((q) => q.countries))].sort(), region.named.slice().sort());
  const said = (iso) => region.quotes.find((q) => q.countries.includes(iso))?.text;
  for (const iso of region.named) assert.ok(said(iso), iso);
  assert.equal(said('BFA'), 'In Burkina Faso, 48 confirmed yellow fever cases, including 11 deaths, had been reported in 2026, as of 2 December.');
  assert.match(said('CMR'), /Cameroon \(9, including two deaths\)/);
  // The words are WHO's: every sentence stands in the notice exactly as it is.
  const raw = stripHtml(notices.filter((r) => r.PublicationDate.startsWith('2026-12-18')).map((r) => `${r.Summary} ${r.Overview}`).join(' ')).replace(/\s+/g, ' ');
  for (const q of region.quotes) assert.ok(raw.includes(q.text), q.text);
  // A notice that names its countries in the headline needs none.
  assert.equal(readNotices(notices, countries, NOW).items.find((s) => s.title.includes('Angola')).quotes, undefined);
});

test('a sentence about one patient is never repeated, even when WHO wrote nothing else about that country', () => {
  const about = (text) => readNotices([{ DonId: 'X', UrlName: 'x', Title: 'Hantavirus - Global', PublicationDate: '2026-12-01T00:00:00Z', Summary: '', Overview: `<p>${text}</p><p>Five cases were reported from Chad.</p>` }], countries, NOW).wider[0];
  for (const text of [
    'On 2 May 2026, laboratory testing conducted in South Africa confirmed infection in one patient who is critically ill.',
    'As of 8 May, four patients are in hospital, one in intensive care in Johannesburg, South Africa.',
    'Passengers on the same flight to South Africa with one of the cases have been contacted.',
    'She subsequently deteriorated during a flight to Johannesburg, South Africa, on 25 April.',
    'The case is an adult male who returned from South Africa.',
    'A 34-year-old farmer from South Africa was admitted on 3 May.',
    'The case was admitted to hospital in South Africa on 3 May.',
    'A pregnant woman from South Africa died on 4 May.',
  ]) {
    const n = about(text);
    assert.ok(n.named.includes('ZAF'), text);
    assert.deepEqual(n.quotes.map((q) => q.countries), [['TCD']], text);
  }
  // A country named only as a neighbour is not named, in these notices either.
  assert.deepEqual(readNotices([{ DonId: 'Y', UrlName: 'y', Title: 'Hantavirus - Global', PublicationDate: '2026-12-01T00:00:00Z', Summary: '', Overview: '<p>Five cases were reported from a district of Chad that borders Cameroon.</p>' }], countries, NOW).wider[0].named, ['TCD']);
  // Numbers of people are not about one person.
  assert.equal(about('In South Africa, one laboratory-confirmed case had been reported as of 23 September 2026.').quotes.length, 2);
});

// ------------------------------------------------------------------ What we asked for

test('figures that are not what we asked for are never read', () => {
  const ind = { code: 'X' };
  assert.throws(() => readIndicator([row('ZMB', 2020, 5, { Dim1: 'SEX_FMLE' })], ind, isos), /for women only/);
  assert.throws(() => readIndicator([row('ZMB', 2020, '5,000')], ind, isos), /not a number/);
  assert.throws(() => readIndicator([row('ZMB', '2020', 5)], ind, isos), /not a number/);
  assert.throws(() => readIndicator([row('ZMB', 2020, 5, { Dim2: 'AGEGROUP_YEARS05-09' })], { code: 'X', pin: { Dim2: 'AGEGROUP_YEARSALL' } }, isos), /we asked for AGEGROUP_YEARSALL and got AGEGROUP_YEARS05-09/);
  // An answer that is empty, or holds only a few countries, is not a new version.
  assert.throws(() => indicatorRecord([], ind, isos), /only 0 countries/);
  assert.throws(() => indicatorRecord([row('ZMB', 2020, 5)], ind, isos), /only 1 country/);
  // A figure outside WHO's own range is kept in a list for the gate.
  assert.deepEqual(readIndicator([row('ZMB', 2020, 50, { Low: 4, High: 7 })], ind, isos).outside, ['ZMB 2020']);
});

test('tobacco: the year of a country’s last survey comes from WHO’s own comment, and no projected year is read', () => {
  // Real rows of M_Est_tob_curr_std, as WHO sent them on 23 December 2026.
  const real = (SpatialDim, TimeDim, NumericValue, Low, High, Comments = null) => ({ SpatialDim, TimeDim, Dim1: 'SEX_BTSX', Dim2: null, Dim3: null, NumericValue, Value: `${NumericValue} [${Low}-${High}]`, Low, High, Date: '2026-01-15T18:43:44.287+01:00', Comments });
  const got = readIndicator([
    real('ZMB', 2024, 14.3, 10.4, 18.1, 'The most recent national survey was conducted in 2018. This is a projection.'),
    real('BEN', 2024, 7.4, 5.7, 9.1),
    real('BEN', 2025, 7.2, 5.7, 8.8, 'The most recent national survey was conducted in 2023–24. This is a projection.'),
  ], INDICATORS.find((i) => i.key === 'tobacco'), isos);
  assert.deepEqual(got.series.B, { ZMB: [[2024, 14.3]], BEN: [[2024, 7.4]] });
  // WHO's own words stay with their row. Those of the year that is not read go with it.
  assert.deepEqual(got.remarks.B, [['The most recent national survey was conducted in 2018. This is a projection.', { ZMB: [2024] }]]);
  // Zambia's figure for 2024 is a projection, six years after its survey. Benin's is not.
  assert.deepEqual(got.lastSurvey, { ZMB: 2018, BEN: 2024 });
  // Where WHO has no figure for tobacco of every kind, it gives smoking alone and says so.
  assert.deepEqual(got.smokingOnly, []);
  const chad = real('TCD', 2024, 7.4, 4.8, 10, 'Tobacco use estimates are not available. Tobacco smoking estimates are substituted for missing tobacco use estimates. The most recent national survey was conducted in 2014–15. This is a projection.');
  const both = readIndicator([chad], INDICATORS.find((i) => i.key === 'tobacco'), isos);
  assert.deepEqual([both.smokingOnly, both.lastSurvey], [['TCD'], { TCD: 2015 }]);
  assert.deepEqual(['Tobacco use estimates are not available. Tobacco smoking estimates are substituted for missing tobacco use estimates.', null, 'The most recent national survey was conducted in 1999–00. This is a projection.', 'The most recent national survey was conducted in 2014-2015.'].map(surveyYear), [null, null, 2000, 2015]);
  // Other measures have comments too. They are not asked for this.
  assert.deepEqual(readIndicator([real('ZMB', 2024, 14.3, 10.4, 18.1, 'The most recent national survey was conducted in 2018.')], { code: 'X' }, isos).lastSurvey, {});
});

test('WHO’s signs are read from its text, for the figure and for both ends of its range', () => {
  const read = (text, ...numbers) => signsIn(text, numbers);
  assert.deepEqual(read('<100 [<100 - <200]', 100, 100, 200), ['<', '<', '<']);
  assert.deepEqual(read('0.1 [<0.1 - 0.2]', 0.1, 0.1, 0.2), ['', '<', '']);
  assert.deepEqual(read('&lt;0.1 [&lt;0.01 - 0.15]', 0.1, 0.01, 0.15), ['<', '<', '']);
  assert.deepEqual(read('96 [92 - >98]', 96, 92, 98), ['', '', '>']);
  assert.deepEqual(read('<1000 [<500 - 1 200]', 1000, 500, 1200), ['<', '<', '']);
  assert.deepEqual(['12.3', '12.3 [10.1 - 14.5]', '1 200 [900-1 500]', '', null, undefined].map((t) => signsIn(t)), Array(6).fill(['', '', '']));
  // What we have no words for is not read as an exact figure. A person is asked.
  for (const text of ['~1000', '≤100', '≥ 95', '100 [~50 - 200]', '±5']) assert.equal(signsIn(text), null, text);
  // A sign beside another number than its own, or in front of a number that is no round limit, is not understood either.
  assert.equal(read('<100', 640), null);
  assert.equal(read('<0.12345', 0.12345), null);
});

test('signs, remarks and warnings are kept row by row', () => {
  const usual = 'UNICEF/WHO/World Bank Joint Malnutrition Estimates - Country Level Stunting Estimates', care = 'Most recent input data is before 2000, interpret with caution';
  const names = [...isos].slice(0, 12), rows = names.flatMap((iso, i) => [2023, 2024].map((y) => row(iso, y, 0.1, { Low: 0.1, High: 0.2, Value: i % 2 ? '<0.1 [<0.1 - 0.2]' : '0.1 [0.1 - 0.2]', Comments: i ? usual : `${usual} ${care}` })));
  const got = indicatorRecord(rows, { code: 'X' }, isos);
  assert.deepEqual(Object.keys(got.signs).sort(), names.filter((_, i) => i % 2).sort());
  assert.deepEqual(got.signs[names[1]], [[2023, '<', '<', ''], [2024, '<', '<', '']]);
  assert.deepEqual(got.caution, { [names[0]]: care });
  assert.deepEqual(got.remarks.map(([text, by]) => [text, Object.keys(by).length]), [[usual, 11], [`${usual} ${care}`, 1]]);
  assert.ok(!('strange' in got) && !('signsBySex' in got) && !('remarksBySex' in got));
  // A text we cannot read is told, with its place, and a measure without any sign says that it has none.
  assert.deepEqual(indicatorRecord(rows.map((r, i) => (i ? { ...r, Value: '0.1' } : { ...r, Value: '~0.1' })), { code: 'X' }, isos).strange, [`${names[0]} 2023: ~0.1`]);
  assert.deepEqual(indicatorRecord(rows.map((r) => ({ ...r, Value: '0.1' })), { code: 'X' }, isos).signs, {});
});

test('a World Bank answer that is cut short, about another measure or not a number is never read', () => {
  const m = { code: 'SP.POP.TOTL', decimals: 0 };
  const rows = [...isos].slice(0, 50).map((iso, i) => ({ countryiso3code: iso, date: '2024', value: 1000 + i, indicator: { id: 'SP.POP.TOTL' } }));
  const head = { pages: 1, lastupdated: '2026-12-01' };
  assert.equal(Object.keys(readWorldBank([head, rows], m, isos).series).length, 50);
  assert.throws(() => readWorldBank([{ ...head, pages: 2 }, rows], m, isos), /only page 1 of 2/);
  assert.throws(() => readWorldBank([head, rows.slice(0, 40)], m, isos), /only 40 countries/);
  assert.throws(() => readWorldBank([head, rows.map((r) => ({ ...r, indicator: { id: 'SP.POP.GROW' } }))], m, isos), /the answer is about SP.POP.GROW/);
  assert.throws(() => readWorldBank([{ message: [{ value: 'Invalid value' }] }], m, isos), /unexpected reply/);
  assert.throws(() => readWorldBank([head, [...rows, { ...rows[0], value: 5 }]], m, isos), /two values/);
});

test('rain in another unit or for another place is never read', () => {
  const city = { iso3: 'ZMB', city: 'Lusaka', lat: -15.42, lon: 28.28 };
  const answer = { latitude: -15.5, longitude: 28.25, daily_units: { precipitation_sum: 'mm' }, daily: { time: ['2026-12-01'], precipitation_sum: [3] } };
  assert.deepEqual(readCity(answer, city), { iso3: 'ZMB', city: 'Lusaka', days: [['2026-12-01', 3]] });
  assert.throws(() => readCity({ ...answer, daily_units: { precipitation_sum: 'inch' } }, city), /rain in inch/);
  assert.throws(() => readCity({ ...answer, latitude: 15.5 }, city), /another place/);
});

test('outbreak notices: all of the last two years are read, however few WHO puts into one answer', async () => {
  // 300 notices, one every nine days, so 82 fall in two years.
  const all = Array.from({ length: 300 }, (_, i) => ({ UrlName: `n${i}`, PublicationDate: new Date(NOW - i * 9 * 86_400_000).toISOString() }));
  const recent = all.filter((r) => Date.parse(r.PublicationDate) >= NOW - 730 * 86_400_000).length;
  for (const size of [100, 50, 7]) {
    let asked = 0;
    const rows = await noticeRows(async (skip) => { asked++; return { value: all.slice(skip, skip + size) }; }, NOW);
    assert.ok(rows.length >= recent && rows.length < recent + size + 1, `${size} at a time: ${rows.length}`);
    assert.ok(asked <= Math.ceil(recent / size) + 1);
  }
  // A new notice comes in while we read: the list moves down by one, and none is counted twice.
  let list = all;
  const rows = await noticeRows(async (skip) => { const value = list.slice(skip, skip + 20); list = [{ UrlName: `x${skip}`, PublicationDate: new Date(NOW).toISOString() }, ...list]; return { value }; }, NOW);
  assert.equal(new Set(rows.map((r) => r.UrlName)).size, rows.length);
  assert.ok(all.slice(0, recent).every((r) => rows.some((x) => x.UrlName === r.UrlName)));
  // A source with fewer notices than that, one that repeats itself for ever, and an answer that is no list.
  assert.equal((await noticeRows(async (skip) => ({ value: all.slice(0, 5).slice(skip) }), NOW)).length, 5);
  assert.equal((await noticeRows(async () => ({ value: all.slice(0, 5) }), NOW)).length, 5);
  await assert.rejects(noticeRows(async () => ({ error: 'busy' }), NOW), /unexpected reply/);
});
