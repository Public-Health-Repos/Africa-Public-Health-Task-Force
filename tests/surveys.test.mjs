/** Survey results by region: one level of regions for each survey, nobody counted twice, and the right area on the map. Checked on real lists. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dropSurveys, readSurveys } from '../scripts/lib/parse.mjs';
import { CITY_APART, SUBNATIONAL, OLD_MAP } from '../scripts/lib/catalogue.mjs';

const { columns, surveys } = JSON.parse(readFileSync(new URL('./fixtures/surveys.json', import.meta.url)));
const areas = JSON.parse(readFileSync(new URL('../src/data/areas.json', import.meta.url)));
const read = (id, change = (rows) => rows, more = {}) => {
  const s = surveys[id];
  const rows = s.rows.map((r) => ({ SurveyId: id, SurveyYear: s.year, SurveyYearLabel: s.yearLabel, SurveyType: s.type, ...Object.fromEntries(columns.map((c, i) => [c, r[i]])) }));
  const whole = s.whole.map(([IndicatorId, Value, DenominatorUnweighted, IsPreferred]) => ({ SurveyId: id, IndicatorId, Value, DenominatorUnweighted, IsPreferred }));
  return readSurveys(change(rows), { whole, measures: SUBNATIONAL, areas: areas[s.iso].areas, oldMap: OLD_MAP[s.iso], apart: CITY_APART[s.iso], ...more });
};
const names = (o, key) => o.measures[key][0].rows.map((r) => r[0]);
const area = (o, key, name) => o.measures[key][0].rows.find((r) => r[0] === name)?.[2];
const asked = (t) => t.rows.reduce((a, r) => a + r[5], 0);

test('Kenya: the 47 counties stay and the seven old provinces above them go', () => {
  const o = read('KE2025DHS');
  assert.deepEqual(o.left.KE2025DHS, ['Coast', 'North Eastern', 'Eastern', 'Central', 'Rift Valley', 'Western', 'Nyanza']);
  for (const [key, [t]] of Object.entries(o.measures)) {
    assert.equal(t.rows.length, 47, key);
    assert.ok(names(o, key).includes('Nairobi'), 'Nairobi is a county with nothing below it');
    assert.equal(asked(t), t.asked, `${key}: the counties hold everybody who was asked, once`);
  }
});

test('dots alone do not make a region part of the one above it', () => {
  // Uganda's 2011 AIDS survey writes "Mid Eastern" and then "..West Nile", which is on the other side of the country.
  const o = read('UG2011AIS');
  assert.deepEqual(o.left, {});
  assert.equal(o.measures.hiv[0].rows.length, 10);
  assert.equal(asked(o.measures.hiv[0]), 19528);
});

test('DR Congo: provinces that were never divided are listed elsewhere in the survey, and are not lost', () => {
  const o = read('CD2013DHS');
  assert.deepEqual(o.added.CD2013DHS, ['Kinshasa', 'Bas-Congo', 'Nord-Kivu', 'Maniema', 'Sud-Kivu']);
  assert.equal(names(o, 'fever').length, 26);
  assert.ok(!names(o, 'fever').includes('Katanga'));
  assert.equal(asked(o.measures.fever[0]), 17228);
});

test('Malawi: a city listed beside its own district is marked, and never drawn as that district', () => {
  const o = read('MW2024DHS');
  assert.deepEqual(o.inside.MW2024DHS, { 'Lilongwe City': 'Lilongwe', 'Blantyre City': 'Blantyre', 'Zomba City': 'Zomba' });
  assert.equal(area(o, 'malaria_children', 'Lilongwe City'), null);
  assert.ok(area(o, 'malaria_children', 'Lilongwe'));
  const rows = o.measures.malaria_children[0].rows;
  assert.equal(new Set(rows.filter((r) => r[2]).map((r) => r[2])).size, rows.filter((r) => r[2]).length, 'one figure for each area on the map');
});

test('a region that is reported without its city is not drawn as the whole region', () => {
  // On our map Lomé lies in Maritime. The survey gives Maritime without Lomé, and Lomé beside it.
  const togo = read('TG2017MIS');
  assert.equal(area(togo, 'electricity', 'Maritime (excluding Lomé)'), null);
  assert.ok(names(togo, 'electricity').includes('Lomé') && !names(togo, 'electricity').includes('Maritime'));
  // The same for Mzimba and Mzuzu City in Malawi, in both surveys. In 2015 the city is listed apart from the districts.
  for (const [id, key] of [['MW2015DHS', 'electricity'], ['MW2024DHS', 'malaria_children']]) {
    const o = read(id);
    assert.equal(area(o, key, 'Mzimba (excluding Mzuzu City)'), null, id);
    assert.ok(names(o, key).includes('Mzuzu City'), id);
  }
  const malawi = read('MW2015DHS');
  assert.deepEqual(malawi.added.MW2015DHS, ['Mzuzu City']);
  for (const [key, [t]] of Object.entries(malawi.measures)) assert.equal(asked(t), t.asked, `${key}: with the city, everybody who was asked is there once`);
  // Without a city in the list the region is whole.
  assert.ok(area(read('MW2015DHS', (rows) => rows.filter((r) => !/Mzuzu/.test(r.CharacteristicLabel))), 'electricity', 'Mzimba'));
});

test('DR Congo 2007: the four large regions of the HIV figures hold everybody', () => {
  const [t] = read('CD2007DHS').measures.hiv;
  assert.equal(asked(t), t.asked);
  assert.equal(t.rows.length, 4);
});

test('a survey that a person has taken out is not read, and leaves an earlier copy too', () => {
  const o = read('SL2016MIS', undefined, { leaveOut: new Set(['SL2016MIS']) });
  assert.deepEqual([o.surveys, o.measures], [{}, {}]);
  const copy = { surveys: { A: { year: 2013 }, B: { year: 2019 } }, measures: { fever: [{ survey: 'B', rows: [] }, { survey: 'A', rows: [] }], hiv: [{ survey: 'A', rows: [] }] }, inside: { A: {} }, odd: {} };
  const rest = dropSurveys(copy, new Set(['A']));
  assert.deepEqual(rest, { surveys: { B: { year: 2019 } }, measures: { fever: [{ survey: 'B', rows: [] }] }, inside: {}, odd: {}, alone: {} });
  assert.equal(copy.measures.fever.length, 2, 'the copy itself is not changed');
});

test('a subtotal and a second way of dividing the country are left out', () => {
  assert.deepEqual(read('TD1997DHS').left.TD1997DHS, ['Ensemble urbain']);
  assert.deepEqual(read('MD2013MIS').left.MD2013MIS, ['Hautes Terres Centrales', 'Marges', 'Est', 'Ouest', 'Sud']);
});

test('a survey whose regions hold twice as many people as the country gives no number of people asked', () => {
  const o = read('UG2006DHS');
  assert.equal(o.odd.UG2006DHS, 200);
  assert.ok(o.measures.fever[0].rows.every((r) => r.length === 6 && r[5] === null));
});

test('a region with new borders is drawn only where the map has those borders', () => {
  const senegal = read('SN2010DHS');
  assert.equal(area(senegal, 'fever', 'Kaolack'), 'kaolack');
  assert.equal(names(senegal, 'fever').length, 14);
  const sierraLeone = read('SL2016MIS');
  assert.equal(area(sierraLeone, 'malaria_children', 'Western Urban'), 'western-area-urban');
  assert.equal(area(sierraLeone, 'malaria_children', 'Western Rural'), 'western-area-rural');
  // Congo writes the mark without brackets. Its map has the 12 departments from before 2024.
  const list = (labels) => labels.map((CharacteristicLabel, i) => ({ SurveyId: 'CG2011DHS', SurveyYear: 2011, SurveyYearLabel: '2011-12', SurveyType: 'DHS', IndicatorId: 'CH_FEVR_C_FEV', CharacteristicLabel, CharacteristicOrder: i, Value: 20 + i, IsPreferred: 1, LevelRank: 1 }));
  const congo = readSurveys(list(['Brazzaville 2009', 'Sud', '..Kouilou', '..Pool before 2024', 'Nord', '..Cuvette-Ouest']), { measures: SUBNATIONAL, areas: areas.COG.areas, oldMap: OLD_MAP.COG });
  assert.deepEqual(congo.measures.fever[0].rows.map((r) => [r[0], r[2]]), [['Brazzaville 2009', null], ['Kouilou', 'kouilou'], ['Pool', 'pool'], ['Cuvette-Ouest', 'cuvette-ouest']]);
});

test('the whole country: the survey’s own figure for the same years, and none that cannot be the average of its regions', () => {
  const kenya = read('KE2025DHS');
  assert.deepEqual(kenya.measures.itn_children[0].whole, [41.7, null, null, 12151]);
  assert.equal(Object.values(kenya.measures).filter(([t]) => t.whole).length, surveys.KE2025DHS.whole.length);
  // Child deaths come over five years and over ten. The regions are over ten, so the preferred figure is not theirs.
  const years = (n) => `${n} years preceding the survey`;
  const rows = [['Coast', 60], ['Lake', 110]].map(([CharacteristicLabel, Value], i) => ({ SurveyId: 'XX2020DHS', SurveyYear: 2020, SurveyYearLabel: '2020', SurveyType: 'DHS', IndicatorId: 'CM_ECMR_C_U5M', CharacteristicLabel, Value, CharacteristicOrder: i, LevelRank: 1, IsPreferred: 1, CILow: Value - 9, CIHigh: Value + 9, DenominatorUnweighted: '', ByVariableLabel: years('Ten') }));
  const nation = (label, Value, IsPreferred, more = {}) => ({ SurveyId: 'XX2020DHS', IndicatorId: 'CM_ECMR_C_U5M', Value, IsPreferred, CILow: Value - 4, CIHigh: Value + 5, DenominatorUnweighted: '', ByVariableLabel: years(label), ...more });
  const from = (whole) => readSurveys(rows, { whole, measures: SUBNATIONAL }).measures.under5[0].whole;
  assert.deepEqual(from([nation('Five', 71, 1), nation('Ten', 84, 0)]), [84, 80, 89, null]);
  assert.equal(from([nation('Five', 71, 1)]), undefined, 'the figure for other years is not shown in its place');
  assert.equal(from([nation('Ten', 84, 0), nation('Ten', 79, 0)]), undefined, 'two different answers are none');
  assert.equal(from([nation('Ten', 8.4, 0)]), undefined, 'an average lies between the lowest and the highest');
  assert.deepEqual(from([nation('Ten', 84, 0, { CILow: '', CIHigh: '' })]), [84, null, null, null]);
});

test('one country figure outside its regions is left out, and when it is two of a survey, all are', () => {
  const id = 'KE2025DHS', s = surveys[id];
  const country = (wrong) => {
    const kept = s.whole;
    s.whole = kept.map((w, i) => (i < wrong ? [w[0], 0, ...w.slice(2)] : w));
    try { return Object.values(read(id).measures).filter(([t]) => t.whole).length; } finally { s.whole = kept; }
  };
  assert.deepEqual([country(0), country(1), country(2)], [3, 2, 0]);
});

test('every row has six items, with nothing in place of what the survey does not give', () => {
  for (const id of Object.keys(surveys)) for (const list of Object.values(read(id).measures)) for (const t of list) for (const r of t.rows) {
    assert.equal(r.length, 6);
    assert.equal(typeof r[0], 'string');
    assert.equal(typeof r[1], 'number');
    for (const x of r.slice(3)) assert.ok(x === null || typeof x === 'number', JSON.stringify(r));
    assert.equal(r[3] === null, r[4] === null);
    if (r[3] !== null) assert.ok(r[3] < r[4] && r[3] <= r[1] && r[1] <= r[4], JSON.stringify(r));
  }
  // The same list without a single number of people asked: the dots decide.
  const o = read('KE2025DHS', (rows) => rows.map((r) => ({ ...r, DenominatorUnweighted: '' })));
  assert.equal(names(o, 'contraception').length, 47);
  assert.ok(o.measures.contraception[0].rows.every((r) => r[5] === null));
});

test('in the published file, no area on a map has two figures and no row is short', () => {
  const data = JSON.parse(readFileSync(new URL('../src/data/generated/subnational.json', import.meta.url)));
  for (const [iso, c] of Object.entries(data.countries)) for (const [key, list] of Object.entries(c.measures)) for (const t of list) {
    const ids = t.rows.map((r) => r[2]).filter(Boolean);
    assert.equal(new Set(ids).size, ids.length, `${iso} ${key} ${t.survey}`);
    for (const r of t.rows) assert.equal(r.length, 6, `${iso} ${key} ${t.survey} ${r[0]}`);
    for (const id of ids) assert.ok(areas[iso]?.areas.some((a) => a.id === id), `${iso} ${id}`);
  }
});
