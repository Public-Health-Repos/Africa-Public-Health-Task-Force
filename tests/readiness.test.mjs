// The self-assessed readiness scores: ties in the weakest area, and changes in points.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { areaName, areasAt, areasListed, otherScore, points, pointsInWords, areaSlug, bandOf, bands, sayScores, sayTwice, sayTwoScores } from '../src/lib/readiness.ts';

test('areas that share the lowest score are all named', () => {
  const s = [{ id: 'C01', value: 40 }, { id: 'C02', value: 60 }, { id: 'C03', value: 40 }, { id: 'C04', value: 80 }];
  assert.deepEqual(areasAt(s, 'low'), { value: 40, ids: ['C01', 'C03'] });
  assert.deepEqual(areasAt(s, 'high'), { value: 80, ids: ['C04'] });
});
test('area names stay apart in a sentence, also where a name has an "and" of its own', () => {
  assert.equal(areasListed(['C03', 'C05', 'C13']), 'financing, surveillance and food safety');
  assert.equal(areasListed(['C01', 'C06']), 'policy and law, and human resources');
  assert.equal(areasListed(['C04']), 'laboratories');
});
test('a change between two scores is a number of points', () => {
  assert.deepEqual([points(56, 69), points(56, 54), points(56, 56)], ['+13', '−2', '0']);
  assert.deepEqual([pointsInWords(56, 69), pointsInWords(56, 55), pointsInWords(56, 56)], ['13 points more', '1 point less', 'the same']);
});
test('an area is written in the address as words', () => {
  assert.equal(areaSlug('C06'), 'human-resources');
  assert.equal(new Set(Object.keys(areaName).map(areaSlug)).size, 15);
});
test('a score on the edge of a step belongs to the step that ends there', () => {
  assert.deepEqual([0, 20, 21, 40, 60, 61, 80, 81, 100].map(bandOf), [1, 1, 2, 2, 3, 4, 4, 5, 5]);
  assert.equal(bands[bandOf(40) - 1], '21 to 40');
});
test('the sentence names the lowest and the highest, or counts them', () => {
  const rows = [{ name: 'A', value: 20 }, { name: 'B', value: 40 }, { name: 'C', value: 40 }, { name: 'D', value: 100 }];
  assert.equal(sayScores(rows), 'The middle African country gives itself 40 out of 100. Scores run from 20 in A to 100 in D.');
  assert.equal(sayScores(rows.slice(1), 'food safety', 'Central Africa'), 'Central Africa: the middle of 3 countries gives itself 40 out of 100 for food safety. Scores run from 40 in B and C to 100 in D.');
  assert.equal(sayScores([rows[3]], 'food safety'), 'D gives itself 100 out of 100 for food safety.');
  assert.match(sayScores([...rows, { name: 'E', value: 20 }, { name: 'F', value: 20 }]), /from 20 in 3 countries to 100 in D/);
  assert.match(sayScores([rows[1], rows[2]]), /All have the same score\./);
});
test('where WHO gives two scores for radiation emergencies, the page of that country says so, and no other page does', () => {
  // As in WHO's data for 2025: Kenya has 20 as a ready-made score and 80 in the question, Sudan has only the question, Ghana has 60 twice.
  const caps = { KEN: { C14: 60, C15: 80 }, SDN: { C15: 40 }, GHA: { C15: 60 } };
  const ihr = { corrected: { C15: 2 }, official: { KEN: { C15: 20 }, SDN: { C15: null } }, countries: Object.fromEntries(Object.entries(caps).map(([iso, c]) => [iso, { caps: c }])) };
  const kenya = 'WHO’s data give two scores for radiation emergencies, 20 and 80. We show 80, which fits WHO’s own total for the country.';
  const sudan = 'WHO’s data give no score for radiation emergencies. We show 40, worked out from the country’s answers. It fits WHO’s own total for the country.';
  assert.deepEqual(['KEN', 'SDN', 'GHA'].map((iso) => sayTwoScores(ihr, iso)), [kenya, sudan, '']);
  // An older copy of the data counts these countries and does not name them. Then every page says that it is most countries.
  const { official, ...older } = ihr;
  const most = 'In most countries WHO’s data give two different scores for radiation emergencies. We show the one that fits WHO’s own total for the country.';
  assert.deepEqual(['KEN', 'SDN', 'GHA'].map((iso) => sayTwoScores(older, iso)), [most, most, most]);
  assert.equal(sayTwoScores({ ...older, corrected: {} }, 'KEN'), '');
  assert.equal(sayTwoScores({ ...ihr, official: { GHA: { C14: 20 } } }, 'GHA'), '', 'no word on an area that we show no score for');
  // The printed brief names the area without a bar. It gives WHO's other score behind the name, and nothing where the data do not say which countries are meant.
  const brief = (data, iso) => areasListed(['C05', 'C15'], (id) => otherScore(data, iso, id));
  assert.deepEqual(['KEN', 'SDN', 'GHA'].map((iso) => brief(ihr, iso)), ['surveillance and radiation emergencies (WHO’s data also give 20)', 'surveillance and radiation emergencies (left empty in WHO’s data)', 'surveillance and radiation emergencies']);
  assert.equal(brief(older, 'KEN'), 'surveillance and radiation emergencies');
  // The page with all countries says it beside that area only.
  const all = 'For 2 of 3 countries WHO’s data also give another score for this area, or none. We show the one that fits WHO’s own total for the country.';
  assert.deepEqual([sayTwice(ihr, 'C15'), sayTwice(ihr, 'C14')], [all, '']);
  for (const s of [kenya, sudan, most, all].flatMap((t) => t.split(/(?<=\.) /))) assert.ok(s.split(/\s+/).length <= 25, s);
});
test('every report by outside experts belongs to one of our countries and says when they came', () => {
  const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url)));
  const { reports } = read('../src/data/external-evaluations.json');
  const ours = new Set(read('../src/data/countries.json').map((x) => x.iso3));
  for (const [iso, r] of Object.entries(reports)) {
    assert.ok(ours.has(iso), iso);
    assert.match(r.url, /^https:\/\/www\.who\.int\//);
    assert.ok(r.year >= 2016 && r.year <= new Date().getFullYear(), iso);
  }
});
