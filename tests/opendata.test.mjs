/**
 * The open-data files: CSV, Excel, ZIP, the two machine-readable descriptions and the outbreak feed.
 * Run with: npm test
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { toCsv, BOM } from '../src/lib/csv.ts';
import { zip, crc32 } from '../src/lib/zip.ts';
import { xlsx, letters } from '../src/lib/xlsx.ts';
import { MEANINGS, MEASURE_COLUMNS, READINESS, SHELVES, SOURCES, TABLES, latestColumns, whoPage } from '../src/lib/dictionary.ts';
import { datapackage, catalogue, longText, WORDS } from '../src/lib/describe.ts';
import { noticeList, noticeRows, noticeFeed, aboutNotice, listed } from '../src/lib/feed.ts';
import { chanceOf, leavesOpen, places, trim, valueIs, endIs, valueSign, endSign, limitFields, sayEnd } from '../src/lib/signs.ts';

const load = (p) => JSON.parse(readFileSync(new URL(`../src/data/${p}`, import.meta.url), 'utf8'));
const indicators = load('generated/indicators.json');
const demographics = load('generated/demographics.json');
const signals = load('generated/signals.json');
const countries = load('countries.json');
const names = load('country-names.json');

/** Reads a ZIP the way any program does, from the list at its end. */
function unzip(buf) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  const out = new Map();
  let at = buf.readUInt32LE(end + 16);
  for (let i = 0; i < buf.readUInt16LE(end + 10); i++) {
    assert.equal(buf.readUInt32LE(at), 0x02014b50);
    const [packed, size, nameLen, extra, comment, start] = [buf.readUInt32LE(at + 20), buf.readUInt32LE(at + 24), buf.readUInt16LE(at + 28), buf.readUInt16LE(at + 30), buf.readUInt16LE(at + 32), buf.readUInt32LE(at + 42)];
    const name = buf.toString('utf8', at + 46, at + 46 + nameLen);
    const from = start + 30 + buf.readUInt16LE(start + 26) + buf.readUInt16LE(start + 28);
    const raw = buf.subarray(from, from + packed);
    const data = buf.readUInt16LE(at + 10) === 8 ? inflateRawSync(raw) : raw;
    assert.equal(data.length, size, `${name}: length`);
    assert.equal(crc32(data), buf.readUInt32LE(at + 16), `${name}: checksum`);
    out.set(name, data);
    at += 46 + nameLen + extra + comment;
  }
  return out;
}

// ---------------------------------------------------------------- CSV
test('a CSV file starts with the mark that makes Excel read accents', () => {
  const csv = toCsv(['name'], [["Côte d'Ivoire"]]);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.deepEqual([...Buffer.from(csv).subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  assert.equal(csv, `${BOM}name\nCôte d'Ivoire\n`);
});
test('commas, quotes and line breaks are kept inside their column', () => {
  assert.equal(toCsv(['a', 'b'], [['x, y', 'say "hi"'], ['two\nlines', 'plain']]), `${BOM}a,b\n"x, y","say ""hi"""\n"two\nlines",plain\n`);
});
test('a figure that is not there is left empty, and a real zero stays a zero', () => {
  assert.equal(toCsv(['a', 'b', 'c', 'd'], [[null, undefined, 0, '']]), `${BOM}a,b,c,d\n,,0,\n`);
});

// ---------------------------------------------------------------- ZIP and Excel
test('the checksum matches the published check value', () => assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926));
test('a ZIP file gives back what was put in, and the same content gives the same file', () => {
  const when = new Date('2026-12-23T00:00:00Z');
  const make = () => zip([{ name: 'à lire.txt', data: 'Énergie\n'.repeat(500) }, { name: 'b.bin', data: Buffer.from([1, 2, 3]) }], when);
  const files = unzip(make());
  assert.equal(files.get('à lire.txt').toString(), 'Énergie\n'.repeat(500));
  assert.deepEqual([...files.get('b.bin')], [1, 2, 3]);
  assert.ok(make().equals(make()));
});
test('columns are lettered as Excel letters them', () => assert.deepEqual([1, 26, 27, 52, 53, 702, 703].map(letters), ['A', 'Z', 'AA', 'AZ', 'BA', 'ZZ', 'AAA']));
test('an Excel file keeps numbers, dates, accents and empty cells', () => {
  const book = unzip(xlsx([
    { name: 'One', freeze: 1, filter: true, columns: [{ title: 'Country' }, { title: '2024', format: 'one' }, { title: 'When', format: 'date' }, { title: 'Page' }], rows: [["Côte d'Ivoire", 12.345, '2026-12-23', { text: 'a & b', href: 'https://example.org/?a=1&b=2' }], ['Mali', null, null, '<b>']] },
    { name: 'About', plain: true, columns: [{ title: '' }], rows: [['text']] },
  ], { title: 'T & T', author: 'A', when: new Date('2026-12-23T00:00:00Z') }));
  const sheet = book.get('xl/worksheets/sheet1.xml').toString();
  assert.match(sheet, /<c r="B2" s="3"><v>12\.345<\/v><\/c>/, 'the number keeps its decimals, whatever is shown');
  assert.match(sheet, /<c r="C2" s="5"><v>46379<\/v><\/c>/, 'a real date: 46379 days after the end of 1899');
  assert.doesNotMatch(sheet, /r="B3"/, 'no cell at all where there is no figure');
  assert.match(sheet, /<autoFilter ref="A1:D3"\/>/);
  assert.match(sheet, /xSplit="1" ySplit="1"/);
  const strings = book.get('xl/sharedStrings.xml').toString();
  for (const s of ["Côte d'Ivoire", 'a &amp; b', '&lt;b&gt;']) assert.ok(strings.includes(s), s);
  assert.ok(book.get('xl/worksheets/_rels/sheet1.xml.rels').toString().includes('https://example.org/?a=1&amp;b=2'));
  for (const [name, data] of book) if (/\.(xml|rels)$/.test(name)) assert.ok(data.toString().startsWith('<?xml'), name);
});

// ---------------------------------------------------------------- What the columns and files mean
const every = [...Object.values(TABLES), READINESS];
test('the first eight columns of a measure stay where they always were', () => {
  assert.deepEqual(MEASURE_COLUMNS.slice(0, 8).map((c) => c.name), ['iso3', 'country', 'year', 'sex', 'value', 'indicator', 'unit', 'who_gho_code']);
  assert.deepEqual(MEASURE_COLUMNS.slice(8).map((c) => c.name), ['region', 'kind', 'low', 'high', 'range_level', 'year_method_changed', 'source_url', 'retrieved', 'measure', 'source', 'value_is', 'low_is', 'high_is']);
  assert.deepEqual(READINESS.columns.slice(0, 4).map((c) => c.name), ['iso3', 'country', 'year', 'ihr_spar_average_score']);
  assert.deepEqual(TABLES.outbreak_signals.columns.slice(0, 7).map((c) => c.name), ['date', 'disease', 'countries_iso3', 'title', 'url', 'regional', 'named_in_text_iso3']);
});
test('every measure we download is explained, and nothing is explained that we do not have', () => {
  const have = [...Object.keys(indicators.indicators ?? indicators), ...Object.keys(demographics.measures)].filter((k) => k !== 'fetchedAt').sort();
  const list = have.filter((k) => (indicators.indicators ?? indicators)[k]?.series || demographics.measures[k]);
  assert.deepEqual(Object.keys(MEANINGS).sort(), list);
});
test('every WHO measure links to WHO’s own definition of it', () => {
  for (const k of Object.keys(indicators.indicators ?? indicators)) if ((indicators.indicators ?? indicators)[k]?.series) assert.match(whoPage(k) ?? '', /^https:\/\/www\.who\.int\/data\/gho\/data\/indicators\/indicator-details\/GHO\/[^/ ]+$/, k);
});
test('explanations are whole, plain sentences', () => {
  const texts = [
    ...Object.entries(MEANINGS).flatMap(([k, m]) => [[k, m.text], [`${k} note`, m.note]]),
    ...every.flatMap((t) => [[t.id, t.text], [`${t.id} note`, t.note], ...t.columns.map((c) => [`${t.id}.${c.name}`, c.text])]),
    ...MEASURE_COLUMNS.map((c) => [c.name, c.text]),
  ].filter(([, x]) => x != null);
  assert.ok(texts.length > 200);
  for (const [where, x] of texts) {
    assert.match(x, /^[A-Z“0-9a-z]/, where);
    assert.match(x, /[.”)]$/, `${where}: ${x}`);
    assert.doesNotMatch(x, /[—!]| {2}|undefined|\bn\/a\b/i, `${where}: ${x}`);
  }
});
test('column names are safe for every program, and no table has one twice', () => {
  for (const t of [...every, { id: 'measure', columns: MEASURE_COLUMNS, key: ['iso3', 'year', 'sex'] }]) {
    const n = t.columns.map((c) => c.name);
    assert.equal(new Set(n).size, n.length, t.id);
    for (const c of n) assert.match(c, /^[a-z][a-z0-9_]*$/, `${t.id}: ${c}`);
    for (const k of t.key) assert.ok(n.includes(k), `${t.id}: key ${k}`);
  }
});
test('every table stands on a shelf that exists and names a source that exists', () => {
  const shelves = new Set(SHELVES.map((s) => s.id));
  for (const t of every) assert.ok(shelves.has(t.topic) && SOURCES[t.source], t.id);
});
test('WHO’s figures are never given a Creative Commons licence', () => {
  for (const id of ['who', 'espar', 'news']) {
    assert.doesNotMatch(`${SOURCES[id].terms} ${SOURCES[id].termsUrl}`, /creative|cc by/i);
    assert.match(SOURCES[id].termsUrl, /^https:\/\/www\.who\.int\/about\/policies\//);
  }
});
test('the list of countries has a name, a code and a capital for all 54', () => {
  const isos = countries.map((c) => c.iso3).sort();
  assert.equal(isos.length, 54);
  assert.deepEqual(Object.keys(names.countries).sort(), isos);
  const rows = Object.values(names.countries);
  assert.equal(new Set(rows.map((r) => r.iso2)).size, 54);
  for (const lang of ['fr', 'pt']) assert.equal(new Set(rows.map((r) => r[lang])).size, 54, lang);
  for (const r of rows) for (const k of ['iso2', 'fr', 'pt', 'capital']) assert.ok(r[k] && !/[’‘]/.test(r[k]), JSON.stringify(r));
});
test('one row of latest.csv has two columns for each measure', () => {
  assert.deepEqual(latestColumns([{ id: 'a', title: 'A', unit: '%' }]).slice(-2).map((c) => c.name), ['a', 'a_year']);
});

// ---------------------------------------------------------------- Figures that are only a limit
test('“<100” in WHO’s text is never handed on as exactly 100', () => {
  assert.equal(valueIs('hiv_deaths', 100), 'less than');
  assert.equal(valueIs('hiv_deaths', 101), null);
  assert.equal(valueIs('hiv_incidence', 0.1), 'this or less');
  assert.equal(valueIs('art_coverage', 98), 'more than');
  assert.equal(valueIs('tb_deaths', 100), null, 'only the measures for which WHO does this');
  assert.equal(valueIs('hiv_deaths', null), null);
});
test('the words for the ends of a range are true in the few rows where WHO means the number itself', () => {
  assert.equal(endIs('hiv_deaths', 500), 'this or less');
  assert.equal(endIs('art_coverage', 98), 'this or more');
  assert.equal(endIs('art_coverage', undefined), null);
  assert.equal(sayEnd('art_coverage', 98, '98'), '98 or more');
  assert.equal(sayEnd('hiv_deaths', 500, '500'), 'under 500');
});
test('a JSON file lists the numbers that are only limits, and lists nothing where there are none', () => {
  assert.deepEqual(limitFields('hiv_deaths', [500, 100, 101, 100]), { atMost: [100, 500] });
  assert.deepEqual(limitFields('art_coverage', [98, 97]), { atLeast: [98] });
  assert.deepEqual(limitFields('malaria_incidence', [100, 0.1]), {});
});
test('an Excel cell shows the sign and keeps the plain number', () => {
  assert.deepEqual([valueSign('hiv_deaths', 200), endSign('hiv_deaths', 200), valueSign('art_coverage', 98), endSign('art_coverage', 98), valueSign('hiv_prevalence', 0.1), valueSign('hiv_deaths', 7)], ['<', '≤', '>', '≥', '≤', '']);
  const book = unzip(xlsx([{ name: 'One', columns: [{ title: 'Deaths', format: 'whole' }], rows: [[{ value: 100, format: '<whole' }], [120]] }], { title: 'T', author: 'A', when: new Date('2026-12-23T00:00:00Z') }));
  const sheet = book.get('xl/worksheets/sheet1.xml').toString();
  const styles = book.get('xl/styles.xml').toString();
  const [, style] = sheet.match(/<c r="A2" s="(\d+)"><v>100<\/v><\/c>/);
  const formats = [...styles.match(/<cellXfs[\s\S]*?<\/cellXfs>/)[0].matchAll(/<xf numFmtId="(\d+)"/g)].map((m) => m[1]);
  assert.match(styles.match(new RegExp(`<numFmt numFmtId="${formats[+style]}" formatCode="([^"]+)"`))[1], /&lt;.*#,##0/);
});
test('a reading stays open when a limit leaves the answer open, and only then', () => {
  const hiv = (status, value, base) => leavesOpen('hiv_incidence', { status, value, base });
  assert.equal(hiv('far', 0.1, 0.43), true, 'from 0.43 to 0.1 or less: the true fall may be large enough');
  assert.equal(hiv('met', 0.01, 0.43), false, 'from 0.43 to 0.01 or less: the true fall is at least that large');
  assert.equal(hiv('far', 0.14, 0.1), false, 'from 0.1 or less to 0.14: it has not fallen');
  assert.equal(hiv('met', 0.01, 0.1), true, 'both are limits');
  assert.equal(hiv('far', 0.1, 0.1), true, 'both are limits');
  assert.equal(hiv('far', 0.14, 0.43), false, 'neither is a limit');
  assert.equal(hiv('none', 0.1, 0.1), false, 'not rated before, and not rated now: the page has said why');
  assert.equal(leavesOpen('art_coverage', { status: 'met', value: 98 }), false, 'more than 98% is above the goal of 90%');
  assert.equal(leavesOpen('tb_incidence', { status: 'far', value: 0.1, base: 100 }), false, 'only the four HIV measures have limits');
});
test('the lists that repeat such a figure repeat the word for it', () => {
  assert.deepEqual(latestColumns([{ id: 'hiv_deaths', title: 'HIV deaths', unit: 'estimated deaths' }]).slice(-3).map((c) => c.name), ['hiv_deaths', 'hiv_deaths_year', 'hiv_deaths_is']);
  const at = (t) => TABLES[t].columns.map((c) => c.name);
  assert.equal(at('health_targets')[at('health_targets').indexOf('latest_value') + 1], 'latest_value_is');
  assert.equal(at('health_targets')[at('health_targets').indexOf('start_value') + 1], 'start_value_is');
  assert.deepEqual(at('outlook_2030').slice(-2), ['latest_value_is', 'chance_is']);
});
test('a chance is a whole number from 5 to 95, and the file says when it is only a limit', () => {
  const said = [0, 0.044, 0.046, 0.05, 0.5, 0.946, 0.95, 0.954, 0.956, 1].map((p) => { const c = chanceOf(p); return [c.value, c.is]; });
  assert.deepEqual(said, [[5, 'less than'], [5, 'less than'], [5, null], [5, null], [50, null], [95, null], [95, null], [95, null], [95, 'more than'], [95, 'more than']]);
});
test('a small figure keeps enough decimals to be told apart from nought, and gets none it does not have', () => {
  const said = [[0.12, 0], [0.6, 1], [0.6, 0], [1.96, 0], [9.94, 0], [12.34, 0], [5, 0], [0, 0], [0, 2], [-0.16, 1], [0.008308, 0], [267.96, 0]].map(([v, d]) => places(v, d));
  assert.deepEqual(said, [2, 1, 1, 1, 1, 0, 0, 0, 2, 2, 2, 0]);
});
test('a figure we worked out is never rounded to nought in a file', () => {
  const kept = [[0.034, 1], [0.0004, 1], [-0.0271, 1], [0.1234, 3], [0.5, 1], [19.4871, 1], [0, 1]].map(([v, d]) => trim(v, d));
  assert.deepEqual(kept, [0.034, 0.0004, -0.027, 0.123, 0.5, 19.5, 0]);
});

// ---------------------------------------------------------------- For programs and search engines
const facts = (o = {}) => ({
  id: 'malaria_incidence', title: 'Malaria incidence', text: 'New malaria cases in a year for every 1,000 people who live where malaria spreads.', topic: 'Infectious diseases', source: 'who', official: 'Estimated malaria incidence', unit: 'cases per 1,000', kind: 'estimate',
  years: [2000, 2025], countries: 49, api: 'https://ghoapi.azureedge.net/api/X', about: 'https://www.who.int/x', columns: MEASURE_COLUMNS, key: ['iso3', 'year', 'sex'], rows: 10, updated: '2026-12-09', retrieved: '2026-12-23',
  csv: { url: 'https://example.org/data/malaria_incidence.csv', bytes: 1000 }, xlsx: { url: 'https://example.org/data/malaria_incidence.xlsx', bytes: 2000 }, json: { url: 'https://example.org/data/malaria_incidence.json', bytes: 3000 }, ...o,
});
const own = facts({ id: 'countries', title: 'List of countries', source: 'own', official: undefined, unit: undefined, kind: undefined, years: undefined, about: undefined, columns: TABLES.countries.columns, key: ['iso3'], json: undefined });
const pack = { name: 'african-health-figures', title: 'Health figures', text: 'Open data on health in 54 African countries, refreshed twice a day.', home: 'https://example.org/data/', publisher: 'Africa Public Health Task Force', date: '2026-12-23' };
test('datapackage.json names every column in the order of the file, with its key and its licence', () => {
  const p = datapackage([facts(), own], pack);
  assert.match(p.name, /^[a-z0-9._-]+$/);
  assert.deepEqual(p.resources.map((r) => r.path), ['malaria_incidence.csv', 'countries.csv']);
  const [m, c] = p.resources;
  assert.deepEqual(m.schema.fields.map((f) => f.name), MEASURE_COLUMNS.map((x) => x.name));
  assert.deepEqual(m.schema.primaryKey, ['iso3', 'year', 'sex']);
  assert.deepEqual(m.schema.missingValues, ['']);
  assert.equal(m.licenses[0].name, undefined, 'WHO’s terms have no licence code');
  assert.equal(c.licenses[0].name, 'CC-BY-4.0');
  assert.equal(m.schema.foreignKeys[0].reference.resource, 'countries');
  assert.equal(c.schema.foreignKeys, undefined);
  assert.equal(p.sources.length, 1);
});
test('a column of fixed words says which words, and the figures and notices use no others', () => {
  const field = (t, name) => datapackage([facts({ id: t, columns: TABLES[t]?.columns ?? MEASURE_COLUMNS, key: ['iso3'] })], pack).resources[0].schema.fields.find((f) => f.name === name);
  assert.deepEqual(field('malaria_incidence', 'sex').constraints, { enum: ['both', 'female', 'male'] });
  assert.deepEqual(field('outbreak_signals', 'scope').constraints, { enum: ['country', 'region', 'wider'] });
  assert.equal(field('malaria_incidence', 'value').constraints, undefined);
  for (const [key, ind] of Object.entries(indicators.indicators ?? indicators)) {
    for (const row of Object.values(ind?.series ?? {}).flat()) {
      const [v, low, high] = row.slice(1);
      for (const [column, word] of [['value_is', valueIs(key, v)], ['low_is', endIs(key, low)], ['high_is', endIs(key, high)]]) if (word) assert.ok(WORDS[column].includes(word), `${key}: ${column} ${word}`);
    }
  }
  const head = TABLES.outbreak_signals.columns.map((c) => c.name);
  for (const r of noticeRows(noticeList(signals.items, signals.wider), 'x')) for (const c of ['scope', 'regional']) assert.ok(WORDS[c].includes(r[head.indexOf(c)]), `${r[head.indexOf('id')]}: ${c}`);
  // Every word that is allowed is also explained in words, so the dictionary and the list cannot part ways.
  const columns = [...MEASURE_COLUMNS, ...Object.values(TABLES).flatMap((t) => t.columns)];
  for (const name of ['sex', 'value_is', 'scope', 'day_type', 'goal_is', 'meets_goal_now', 'chance_is']) { const text = columns.find((c) => c.name === name).text.toLowerCase(); for (const w of WORDS[name]) assert.ok(text.includes(w), `${name}: ${w}`); }
});
test('the description for search engines says only what is known', () => {
  const c = catalogue([facts(), own], pack);
  assert.equal(c['@type'], 'DataCatalog');
  const [m, o] = c.dataset;
  assert.equal(m.name, 'Malaria incidence, African countries, 2000 to 2025');
  assert.equal(m.temporalCoverage, '2000/2025');
  assert.equal(m.license, SOURCES.who.termsUrl);
  assert.equal(m.creator.name, 'World Health Organization');
  assert.deepEqual(m.distribution.map((d) => d.encodingFormat), ['text/csv', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/json']);
  assert.equal(o.temporalCoverage, undefined);
  assert.equal(o.variableMeasured, undefined);
  assert.equal(o.distribution.length, 2);
  for (const d of c.dataset) {
    assert.ok(d.description.length >= 50 && d.description.length <= 5000, d.description);
    for (const v of Object.values(d)) assert.notEqual(v, undefined);
  }
  assert.doesNotMatch(JSON.stringify(c), /undefined|null/);
});
test('the long description reads as sentences', () => {
  assert.equal(longText(facts()), 'New malaria cases in a year for every 1,000 people who live where malaria spreads. Unit: cases per 1,000. Estimates for 49 of 54 African countries, 2000 to 2025. Published by the World Health Organization, Global Health Observatory.');
});

// ---------------------------------------------------------------- Outbreak feed
const notice = (o) => ({ id: '2026-DON1', title: 'Cholera - Mali', disease: 'Cholera', date: '2026-01-02', url: 'https://www.who.int/x', countries: ['MLI'], ...o });
test('a notice is listed once, newest first, and the number decides on the same day', () => {
  const list = noticeList([notice({}), notice({ id: '2026-DON9', date: '2026-02-01' }), notice({ id: '2026-DON10', date: '2026-02-01' }), notice({})], [notice({ id: '2026-DON3', countries: undefined, named: ['ZAF'] }), notice({ id: '2026-DON4', countries: undefined, named: [] })]);
  assert.deepEqual(list.map((n) => n.id), ['2026-DON10', '2026-DON9', '2026-DON3', '2026-DON1']);
  assert.deepEqual(list.map((n) => n.scope), ['country', 'country', 'wider', 'country']);
});
test('what is written under a notice says how the countries were found', () => {
  const name = (iso) => ({ MLI: 'Mali', ZAF: 'South Africa', COD: 'the Democratic Republic of the Congo' })[iso];
  const say = (o) => aboutNotice({ ...notice({}), over: [], scope: 'country', ...o }, name);
  assert.equal(say({ countries: ['COD'] }), 'About the Democratic Republic of the Congo.');
  assert.equal(say({ countries: ['MLI', 'ZAF'] }), 'About Mali and South Africa.');
  assert.equal(say({ scope: 'region', countries: ['MLI'] }), 'About the African Region as a whole. WHO’s text names Mali.');
  assert.equal(say({ scope: 'region', countries: [] }), 'About the African Region as a whole. WHO’s text names no single country.');
  assert.equal(say({ scope: 'wider', countries: ['MLI', 'ZAF', 'COD'] }), 'The title names no African country. WHO’s text names Mali, South Africa and the Democratic Republic of the Congo.');
  assert.equal(say({ countries: ['COD'], over: ['MLI'] }), 'About the Democratic Republic of the Congo. WHO’s summary says that the outbreak in Mali has been declared over.');
  assert.equal(listed([]), '');
});
test('the CSV file holds the same notices as the feed, and says where the country was found', () => {
  const list = noticeList([notice({ over: ['MLI', 'ZAF'], count: { at: '2026-01-01', cases: 1200, deaths: 0, of: 'MLI', says: 'As of 1 January 2026' } }), notice({ id: '2026-DON5', countries: [], regional: true, named: ['KEN', 'UGA'] })], [notice({ id: '2026-DON3', countries: undefined, named: ['ZAF'] })]);
  const head = TABLES.outbreak_signals.columns.map((c) => c.name);
  const rows = noticeRows(list, '2026-12-23');
  for (const r of rows) assert.equal(r.length, head.length);
  const row = (id) => { const r = rows.find((x) => x[head.indexOf('id')] === id); return ['countries_iso3', 'regional', 'named_in_text_iso3', 'scope', 'declared_over_iso3', 'retrieved'].map((c) => r[head.indexOf(c)]); };
  assert.deepEqual(row('2026-DON1'), ['MLI', 'no', '', 'country', 'MLI ZAF', '2026-12-23']);
  const total = (id) => ['counted_until', 'confirmed_cases', 'deaths_among_confirmed', 'counted_in_iso3'].map((c) => rows.find((x) => x[head.indexOf('id')] === id)[head.indexOf(c)]);
  assert.deepEqual(total('2026-DON1'), ['2026-01-01', 1200, 0, 'MLI'], 'WHO’s running total, and no deaths is a figure too');
  assert.deepEqual(total('2026-DON5'), [undefined, undefined, undefined, undefined], 'no total is empty, never 0');
  assert.deepEqual(row('2026-DON5'), ['', 'yes', 'KEN UGA', 'region', '', '2026-12-23']);
  assert.deepEqual(row('2026-DON3'), ['', 'no', 'ZAF', 'wider', '', '2026-12-23']);
  const real = noticeList(signals.items, signals.wider);
  assert.deepEqual(noticeRows(real, 'x').map((r) => r[head.indexOf('id')]), real.map((n) => n.id));
  const ids = [...signals.items, ...signals.wider.filter((w) => w.named.length)].map((n) => n.id);
  assert.deepEqual(real.map((n) => n.id).sort(), [...new Set(ids)].sort(), 'no notice is lost or listed twice');
});
test('the feed keeps the same id for a notice for ever, and dates it as feeds expect', () => {
  const facts = { title: 'T', about: 'A & B', self: 'https://example.org/outbreaks.xml', page: 'https://example.org/', pageLabel: 'See', stylesheet: '/x.css', read: '2026-12-23T09:34:35.000Z', name: (x) => x, date: (d) => d };
  const xml = noticeFeed(noticeList([notice({ title: 'Cholera <b> & more' })], []), facts);
  assert.ok(xml.includes('<guid isPermaLink="false">who-2026-DON1</guid>'));
  assert.ok(xml.includes('<pubDate>Fri, 02 Jan 2026 00:00:00 GMT</pubDate>'));
  assert.ok(xml.includes('<title>Cholera &lt;b&gt; &amp; more</title>'));
  assert.ok(xml.includes('<lastBuildDate>Wed, 23 Dec 2026 09:34:35 GMT</lastBuildDate>'));
  assert.ok(xml.includes('rel="self" type="application/rss+xml"'));
  assert.equal(noticeFeed(noticeList([notice({})], []), facts), noticeFeed(noticeList([notice({})], []), facts));
});
