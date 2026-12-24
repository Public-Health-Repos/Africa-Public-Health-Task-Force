// Places in a ranking, changes between two years, and the words for both.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { sharedPlaces, placeText, spanText, shareOf, byRank, ordinal, verdictWord, verdictTone, changeOver, changeWord, cutInDoubt, shareOfPairs, SHARED, ordering, figureText, exactText, signedText, measuredText, datedMeasure, underText } from '../src/lib/places.ts';
import { verdict, tooClose } from '../src/lib/judge.ts';
import { rankRanges } from '../src/lib/stats.ts';
import { levelOf } from '../src/lib/levels.ts';
import { allForPages } from '../src/lib/figures.ts';
import { signed } from '../src/lib/atmost.ts';
import { spokenKeys, spoken, withUnit, withSign, listed, lowerFirst, noticeNote, sayNotices, sayPeople, sayUnderFive } from '../src/lib/spoken.ts';

const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url)));
const indicators = allForPages(read('../src/data/generated/indicators.json').indicators);

test('without ties, places and their ranges are the ones rankRanges gives', () => {
  const items = [['a', 10, 8, 13], ['b', 12, 9, 15], ['c', 20, 18, 22], ['d', 21, 15, 30], ['e', 40, 38, 41]].map(([id, value, lo, hi]) => ({ id, value, lo, hi }));
  for (const best of ['low', 'high']) {
    const mine = sharedPlaces(items, best, 95, 7);
    for (const r of rankRanges(items, best, 95, 1000, 7)) assert.deepEqual({ ...mine.get(r.id) }, { rank: r.rank, of: 5, sharing: 1, lo: r.lo, hi: r.hi });
  }
});
test('countries with the same figure share a place, and the next place is left empty', () => {
  const p = sharedPlaces([{ id: 'a', value: 5 }, { id: 'b', value: 5 }, { id: 'c', value: 7 }, { id: 'd', value: 1 }], 'low');
  assert.deepEqual(['d', 'a', 'b', 'c'].map((k) => [p.get(k).rank, p.get(k).sharing]), [[1, 1], [2, 2], [2, 2], [4, 1]]);
  assert.equal(p.get('a').lo, undefined);
  assert.equal(placeText(p.get('a')), '2nd of 4 (shared by 2)');
});
test('a tie that WHO’s ranges cannot break stays a tie in the simulated rankings', () => {
  const p = sharedPlaces([{ id: 'a', value: 0, lo: 0, hi: 0 }, { id: 'b', value: 0, lo: 0, hi: 0 }, { id: 'c', value: 9, lo: 8, hi: 10 }], 'low', 95);
  assert.deepEqual([p.get('a').lo, p.get('a').hi, p.get('b').lo, p.get('b').hi], [1, 1, 1, 1]);
  assert.equal(placeText(p.get('b')), '1st of 3 (shared by 2)');
});
test('a place always lies inside its own range, on the real data', () => {
  for (const [key, ind] of Object.entries(indicators)) {
    if (!Object.keys(ind.range ?? {}).length) continue;
    const items = Object.entries(ind.series).map(([id, s]) => { const [y, v] = s.at(-1); const r = (ind.range[id] ?? []).find((x) => x[0] === y); return { id, value: v, lo: r?.[1], hi: r?.[2] }; });
    for (const p of sharedPlaces(items, ind.dir === 'better' ? 'high' : 'low', levelOf(key), 3, 200).values()) assert.ok(p.lo <= p.rank && p.rank <= p.hi, key);
  }
});
test('a place is said in words', () => {
  assert.equal(placeText({ rank: 12, of: 54, sharing: 1, lo: 8, hi: 17 }), '12th of 54 (could be 8th to 17th)');
  assert.equal(placeText({ rank: 3, of: 54, sharing: 1 }), '3rd of 54');
  assert.equal(spanText({ rank: 1, of: 54, sharing: 1, lo: 1, hi: 1 }), '');
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111, 112].map(ordinal), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '111th', '112th']);
});
test('a shared first place does not go before a second place held alone', () => {
  assert.ok(shareOf({ rank: 1, of: 50, sharing: 14 }) > shareOf({ rank: 2, of: 54, sharing: 1 }));
  assert.equal(shareOf({ rank: 1, of: 54, sharing: 1 }), 0);
  assert.equal(shareOf({ rank: 54, of: 54, sharing: 1 }), 1);
  // Told by the number a reader sees: a first place, shared or not, is named before a fourth.
  const told = [{ rank: 4, of: 54, sharing: 1 }, { rank: 1, of: 50, sharing: 14 }, { rank: 1, of: 54, sharing: 1 }].sort(byRank);
  assert.deepEqual(told.map((p) => [p.rank, p.of]), [[1, 54], [1, 50], [4, 54]]);
});
test('the word beside a figure says whether a range or the margin decided', () => {
  const word = (f, good) => verdictWord(verdict(f, 50, good));
  assert.equal(word({ value: 60, lo: 45, hi: 70 }, 'low'), 'Too close to call');
  assert.equal(word({ value: 51 }, 'low'), 'About the same');
  assert.equal(word({ value: 60, lo: 55, hi: 70 }, 'low'), 'Worse');
  assert.equal(word({ value: 60, lo: 55, hi: 70 }, 'neutral'), '');
  assert.equal(verdictWord(null), '');
  assert.equal(verdictTone(verdict({ value: 60, lo: 55, hi: 70 }, 50, 'high')), 'good');
  assert.equal(verdictTone(verdict({ value: 60 }, 50, 'neutral')), null);
});
test('ten years: little change under 5%, a direction only when WHO’s ranges allow one', () => {
  assert.equal(changeOver({ value: 100 }, { value: 103 }, 'low', 95), 'same');
  assert.equal(changeOver({ value: 100 }, { value: 80 }, 'low', 95), 'better');
  assert.equal(changeOver({ value: 100 }, { value: 80 }, 'high', 95), 'worse');
  assert.equal(changeOver({ value: 100, lo: 95, hi: 105 }, { value: 80, lo: 76, hi: 84 }, 'low', 95), 'better');
  assert.equal(changeOver({ value: 100, lo: 40, hi: 240 }, { value: 90, lo: 30, hi: 260 }, 'low', 95), 'close');
});
test('errors that move together leave less doubt about a change than errors that do not', () => {
  const first = { value: 100, lo: 70, hi: 140 }, now = { value: 72, lo: 50, hi: 101 };
  const share = (shared) => shareOfPairs(first, now, 95, (a, b) => b < a, 5, shared, 6000);
  assert.ok(share(0) < share(SHARED) && share(SHARED) < share(0.95));
  assert.ok(Number.isNaN(shareOfPairs({ value: 1 }, now, 95, () => true)));
});
test('with one certain year, doubt about a cut is the same as doubt about a line', () => {
  for (const v of [40, 44, 46, 48, 52, 54, 58, 64]) {
    const now = { value: v, lo: v - 10, hi: v + 10 };
    // A certain first year leaves only the second year's error, so shared or not makes no difference.
    const other = shareOfPairs({ value: 100, lo: 100, hi: 100 }, now, 95, (a, b) => (b <= 50) !== (v <= 50), 11, 0, 20000);
    if (Math.abs(other - 0.1) > 0.012) assert.equal(other > 0.1, tooClose(now, 50, 95), `value ${v}`);
  }
  assert.equal(cutInDoubt({ value: 100 }, { value: 50 }, 0.5, 95), false);
  assert.equal(cutInDoubt({ value: 0, lo: 0, hi: 1 }, { value: 0, lo: 0, hi: 1 }, 0.5, 95), false);
});
const under = (v) => signed(v, '<'), over = (v) => signed(v, '>');
test('figures that WHO gives only as a limit are printed that way, and share a place', () => {
  assert.equal(figureText(under(0.1), 2), 'under 0.1');
  assert.equal(figureText(under(0.01), 2), 'under 0.01');
  assert.equal(figureText(under(500), 0), 'under 500');
  assert.equal(figureText(over(98), 0, '%'), 'over 98%');
  assert.equal(figureText(under(0.1), 1, '%'), 'under 0.1%');
  // The same numbers without WHO's sign are figures like any other.
  assert.equal(figureText(0.1, 1, '%'), '0.1%');
  assert.equal(figureText(0.11, 2), '0.11');
  assert.equal(figureText(100, 0, '%'), '100%');
  // Everything below the highest limit ties, whichever limit it is. A plain 0.1 stands above "under 0.1".
  const low = ordering([under(0.01), under(0.1), under(0.1), 0.1, 0.11, 0.4]);
  assert.deepEqual([under(0.01), 0.05, under(0.1), 0.1, 0.11, 0.4].map(low), [under(0.1), under(0.1), under(0.1), 0.1, 0.11, 0.4]);
  // And at the other end: "over 98%" cannot be placed below 99%.
  const high = ordering([over(98), 98, 97, 40]);
  assert.deepEqual([99, over(98), 98, 97, 40].map(high), [over(98), over(98), 98, 97, 40]);
  // Where nobody has a limit, every figure is left alone.
  assert.deepEqual([3, 0.1, 98].map(ordering([3, 0.1, 98])), [3, 0.1, 98]);
  assert.equal(ordering([0.4, 2])(0.05), 0.05);
});
test('a limit is never read as a change of its own', () => {
  const at = (first, now) => changeOver({ value: first }, { value: now }, 'low', 95, 1);
  assert.equal(at(under(0.1), under(0.1)), 'limit');
  assert.equal(at(under(0.1), under(0.01)), 'limit');
  assert.equal(at(0.4, under(0.1)), 'better');
  assert.equal(at(under(0.1), 0.3), 'worse');
  assert.equal(changeWord[at(under(0.1), under(0.1))], 'Change not known');
  // Eritrea and Sudan have a plain 0.1 in 2025. That is a figure, and it can be compared.
  assert.equal(at(0.1, 0.1), 'same');
  assert.equal(at(0.4, 0.1), 'better');
  // From "under 0.1" to a plain 0.1, or back: it may have changed a little or a lot, and nobody can say.
  assert.equal(at(under(0.1), 0.1), 'limit');
  assert.equal(at(0.1, under(0.1)), 'limit');
});
test('a small figure is never printed as nought', () => {
  assert.deepEqual([0.12, 0.69, 0.8, 0.996, 0.004, 1.4].map((v) => figureText(v, 0)), ['0.12', '0.69', '0.8', '1', '<0.01', '1'], 'and 0.69 is not 1');
  assert.equal(figureText(0, 0), '0');
  assert.equal(figureText(null, 0), 'No figure');
  // WHO gives 0.03 deaths from tuberculosis for every 100,000 people in Egypt. "<0.1" hid that number.
  assert.deepEqual([0.03, 0.05, 0.3, 0, 0.004].map((v) => figureText(v, 1)), ['0.03', '0.1', '0.3', '0', '<0.01']);
  assert.equal(exactText(0.12), '0.12');
  assert.equal(exactText(0.004), 'less than 0.01');
  assert.equal(exactText(0), '0');
  assert.equal(exactText(0.4, 2), '0.4');
  assert.equal(exactText(16.6, 2), '16.6');
  assert.deepEqual([exactText(2, 1), exactText(1.96, 1)], ['2', '2.0'], 'a zero at the end only where it was rounded to');
  assert.equal(exactText(388, 0), '388');
  assert.equal(signedText('hepb_under5', 0.1, 2), '0.1%');
  assert.equal(measuredText('mcv1', 44), '44% of one-year-olds');
  assert.equal(measuredText('hiv_incidence', under(0.1), 2), 'under 0.1 per 1,000 people without HIV');
  assert.equal(measuredText('hiv_prevalence', under(0.1), 1), 'under 0.1% of adults aged 15 to 49');
  assert.equal(measuredText('art_coverage', over(98)), 'over 98% of people living with HIV');
  assert.equal(measuredText('hiv_deaths', under(500)), 'under 500 deaths');
  assert.equal(measuredText('hiv_deaths', 500), '500 deaths');
});
test('a place in the printed brief and in the country story stands beside the year of its figure', () => {
  const place = { rank: 47, of: 54, sharing: 1, lo: 20, hi: 54 };
  assert.equal(underText(2019, null, '37.3', place), '2019. African median 37.3. 47th of 54 (could be 20th to 54th)');
  assert.equal(underText(2024, 2017, '10.3', { rank: 37, of: 44, sharing: 1 }), '2024, WHO’s projection, last survey 2017. African median 10.3. 37th of 44');
  assert.equal(underText(2024, null, '58', { rank: 52, of: 54, sharing: 3 }, 'It does not seem to be offered yet'), '2024. It does not seem to be offered yet. African median 58. 52nd of 54 (shared by 3)');
  assert.equal(datedMeasure('hypertension', 2019, null), 'high blood pressure in 2019');
  assert.equal(datedMeasure('tobacco', 2024, 2017), 'tobacco use in 2024 (WHO’s projection, last survey 2017)');
});
test('people, their ages and deaths before the age of five are told with their year', () => {
  const at = (value, year = 2025) => ({ year, value });
  assert.equal(sayPeople('Liberia', '5.7 million', 2025, at(39.4), at(3.3)), 'About 5.7 million people lived in Liberia in 2025. 39 in every 100 were under 15, and about 3 in 100 were 65 or older.');
  assert.equal(sayPeople('Zambia', '21.9 million', 2025, at(41.6), at(1.4)), 'About 21.9 million people lived in Zambia in 2025. 42 in every 100 were under 15, and about 1 in 100 was 65 or older.');
  // A share of another year says its own.
  assert.equal(sayPeople('Eritrea', '3.6 million', 2025, at(38.1, 2020), at(4.4, 2020)), 'About 3.6 million people lived in Eritrea in 2025. 38 in every 100 were under 15 in 2020, and about 4 in 100 were 65 or older in 2020.');
  assert.equal(sayPeople('the 54 countries of Africa', '1.58 billion', 2025), 'About 1.58 billion people lived in the 54 countries of Africa in 2025.');
  assert.equal(sayUnderFive(at(38.4, 2024)), 'At 2024 death rates, about 1 child in 26 dies before the age of five.');
});
test('every measure has a name and a unit for sentences', () => {
  assert.deepEqual(Object.keys(indicators).filter((k) => !spokenKeys.includes(k)), []);
  assert.deepEqual(spokenKeys.filter((k) => !indicators[k]), ['workforce']);
  for (const k of spokenKeys) {
    assert.doesNotMatch(spoken(k), /^[a-z][A-Z]|\bdTP3|\btB\b|[.:]$/, k);
    // A percentage has its sign, and nothing else does.
    if (indicators[k]) assert.equal(withSign(k, '1') === '1%', /%/.test(indicators[k].unit), `${k}: ${indicators[k].unit}`);
    assert.match(withUnit(k, '44'), /^44(%| )/, k);
  }
  assert.equal(withUnit('mcv1', '44'), '44% of one-year-olds');
});
test('names keep their capitals inside a sentence', () => {
  assert.equal(lowerFirst('Food safety'), 'food safety');
  assert.equal(lowerFirst('TB treatment'), 'TB treatment');
  assert.equal(lowerFirst('DTP3 vaccine'), 'DTP3 vaccine');
  assert.equal(lowerFirst('IHR coordination'), 'IHR coordination');
  assert.equal(listed(['a']), 'a');
  assert.equal(listed(['a', 'b', 'c']), 'a, b and c');
});
test('a country’s outbreak notices are told in short sentences', () => {
  const told = (disease, count, date, said) => ({ disease, notices: Array(count).fill({}), latest: { date }, ...(said && { over: { said } }) });
  assert.equal(sayNotices('Angola', [told('Cholera', 1, '2025-03-28')]), 'In the last two years, WHO has published one outbreak notice about Angola, on cholera. It came on 28 Mar 2025.');
  assert.equal(sayNotices('the Gambia', [told('Ebola disease', 4, '2026-07-17', '2026-08-18'), told('Cluster of deaths', 1, '2025-03-03', '2025-03-03')]),
    'In the last two years, WHO has published outbreak notices about the Gambia. The last one on Ebola disease came on 17 Jul 2026. The outbreak in the Gambia has since been declared over. The one on a cluster of deaths came on 3 Mar 2025. It said that the outbreak in the Gambia was over.');
});

test('A country that only wider notices name is not told "0 outbreaks" and nothing else', () => {
  assert.equal(noticeNote('27 Dec 2024', 0, 0), 'Since 27 Dec 2024');
  assert.equal(noticeNote('27 Dec 2024', 0, 1), 'Named in the title since 27 Dec 2024. One wider notice names it in the text');
  assert.equal(noticeNote('27 Dec 2024', 2, 0), 'Named in the title since 27 Dec 2024. 2 more in regional notices');
  assert.equal(noticeNote('27 Dec 2024', 1, 3), 'Named in the title since 27 Dec 2024. 1 more in regional notices. 3 wider notices name it in the text');
});
