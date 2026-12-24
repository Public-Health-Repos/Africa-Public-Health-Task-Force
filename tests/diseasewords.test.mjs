// The sentences on the disease pages: ties, limits, missing countries, and what may be compared.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { limitText, signed } from '../src/lib/atmost.ts';
import { columnUnit, countName, bigSay, change, counted, ends, figure, hasWords, hiding, list, moved, named, sayEnds, sayLeftOut, sayMiddle, sayMissing, sayNewer, sayOwn, saySwing, sayTotal, yearRuns } from '../src/lib/diseasewords.ts';

const pc = { decimals: 1, unit: '% of adults' };
const whole = { decimals: 0, unit: 'cases per 1,000 population at risk' };
const at = (name, value, under) => ({ name, value, under });
const say = (v) => String(v);

test('every measure on a disease page has a sentence of its own', () => {
  const topics = readFileSync(new URL('../src/lib/topics.ts', import.meta.url), 'utf8');
  const keys = [...topics.matchAll(/indicators: \[([^\]]+)\]/g)].flatMap((m) => [...m[1].matchAll(/'([a-z0-9_]+)'/g)].map((x) => x[1]));
  assert.ok(keys.length > 40);
  assert.deepEqual(keys.filter((k) => !hasWords(k)), []);
});

test('the middle country: the figure, its year, and a change only when there is one', () => {
  assert.equal(sayMiddle('hiv_prevalence', 'HIV prevalence', pc, 2025, 1.3, { from: 2000, was: 2.1, now: 1.3 }), 'In the middle African country, 1.3% of adults aged 15 to 49 were living with HIV in 2025, down from 2.1% in 2000.');
  assert.equal(sayMiddle('malaria_incidence', '', whole, 2025, 192, null), 'In the middle African country, there were 192 cases of malaria for every 1,000 people at risk in 2025.');
  // Where the sentence has the year inside, it is not said twice.
  assert.equal(sayMiddle('life_expectancy', '', { decimals: 1, unit: 'years' }, 2023, 65.3, null), 'In the middle African country, a baby born in 2023 could expect to live 65.3 years.');
  assert.equal(moved({ from: 2000, was: 37.7, now: 37.3 }, pc), 'about the same as in 2000 (37.7%)');
  assert.equal(moved({ from: 2000, was: 5, now: 5 }, pc), 'the same as in 2000');
  // More than 25 words become two sentences.
  assert.equal(sayMiddle('ncd_premature', '', pc, 2023, 21.1, { from: 2000, was: 23.4, now: 21.1 }), 'In the middle African country, a 30-year-old in 2023 had a 21.1% chance of dying before 70 from heart disease, cancer, diabetes or lung disease. In 2000 it was 23.4%.');
  assert.equal(sayMiddle('ncd_premature', '', pc, 2023, 23.1, { from: 2000, was: 23.4, now: 23.1 }), 'In the middle African country, a 30-year-old in 2023 had a 23.1% chance of dying before 70 from heart disease, cancer, diabetes or lung disease. That is about the same as in 2000 (23.4%).');
  assert.equal(sayMiddle('new_measure', 'New measure', pc, 2024, 4, null), 'In the middle African country, the figure for New measure was 4% in 2024.');
});

test('a total: estimates are rounded and compared, reported numbers are neither', () => {
  assert.equal(sayTotal('malaria_deaths', '', true, { year: 2025, n: 619_462, rate: 40.71, countries: 49, was: { year: 2000, n: 806_671, rate: 99.5 } }), 'Malaria killed about 619,000 people in Africa in 2025, which is 40.7 for every 100,000 people. In 2000 it was about 807,000, or 99.5 for every 100,000.');
  assert.equal(sayTotal('yellow_fever_cases', '', false, { year: 2025, n: 290, rate: 0.02, countries: 41, was: null }), 'African countries reported 290 cases of yellow fever in 2025, which is 0.02 for every 100,000 people.');
  // Countries without an estimate have the disease too, so the sentence says how many countries it covers.
  assert.match(sayTotal('hiv_deaths', '', true, { year: 2025, n: 344_240, rate: 22.8, countries: 51, was: null }), /killed about 344,000 people in the 51 African countries with a figure in 2025/);
  // From one person in a hundred up, people understand "in every 100" better.
  assert.match(sayTotal('ntd_interventions', '', false, { year: 2024, n: 529e6, rate: 34_984, countries: 54, was: null }), /^529 million people .* in 2024, which is 35 in every 100 people\.$/);
  assert.equal(bigSay(806_671, true), '807,000');
  assert.equal(bigSay(806_671), '806,671');
  assert.equal(counted('hiv_deaths'), 'deaths');
});

test('the ends of a list name everyone who shares them', () => {
  const xs = [at('Kenya', 3), at('Gambia', 3), at('Mali', 1), at('Democratic Republic of the Congo', 0)];
  assert.equal(sayEnds(xs, say, 'cases'), 'The highest is 3 cases, in the Gambia and Kenya, and the lowest is 0, in the Democratic Republic of the Congo.');
  assert.equal(sayEnds([at('Mali', 5), ...['A', 'B', 'C', 'D'].map((n) => at(n, 0))], say), 'The highest is 5, in Mali, and the lowest is 0, in four countries.');
  assert.equal(sayEnds([at('Mali', 5), at('Kenya', 5)], say), 'Every country has the same figure, 5.');
  assert.equal(sayEnds([], say), '');
});

test('an upper limit is never the highest, and it hides who is lowest', () => {
  const xs = [at('Cabo Verde', 100, true), at('Mali', 60), at('Kenya', 40)];
  assert.deepEqual(ends(xs, say).high.map((x) => x.name), ['Mali']);
  assert.equal(sayEnds(xs, say, 'deaths per 100,000 people', { such: 'fewer than 500 deaths', what: 'rate' }), 'The highest is 60 deaths per 100,000 people, in Mali. For one country WHO gives only an upper limit, such as “fewer than 500 deaths”, so the lowest rate is not known.');
  // "Under 200" can lie below "under 100", so the one with the smallest limit is not named as the lowest.
  const two = [at('Mali', 900), at('Cabo Verde', 100, true), at('Djibouti', 200, true)];
  assert.deepEqual(hiding(two, say).map((x) => x.name), ['Cabo Verde', 'Djibouti']);
  assert.match(sayEnds(two, say), /^The highest is 900, in Mali\. For two countries WHO gives only an upper limit, such as “under 200”, so the lowest figure is not known\.$/);
  // All at the same, smallest limit: then it is known, and they share it.
  const same = [at('Mali', 900), at('Cabo Verde', 100, true), at('Comoros', 100, true)];
  assert.deepEqual(hiding(same, say), []);
  assert.equal(sayEnds(same, say), 'The highest is 900, in Mali, and the lowest is under 100, in Cabo Verde and the Comoros.');
  // A small figure is no limit: Egypt has 0.03 at WHO, and that is the number to read here.
  assert.equal(sayEnds([at('Lesotho', 71.2), at('Egypt', 0.03)], (v) => figure(v, { decimals: 1, unit: '' }), 'deaths per 100,000 people'), 'The highest is 71.2 deaths per 100,000 people, in Lesotho, and the lowest is 0.03, in Egypt.');
  // WHO's own limits carry their sign, so the text says it already.
  const less = (name, value) => ({ name, value: signed(value, '<'), said: true });
  const word = (v) => limitText(v);
  assert.equal(sayEnds([at('Kenya', 2.4), less('Algeria', 0.1), less('Egypt', 0.1)], word), 'The highest is 2.4, in Kenya, and the lowest is under 0.1, in Algeria and Egypt.');
  assert.match(sayEnds([at('Kenya', 2.4), less('Algeria', 0.1), less('Somalia', 0.01)], word), /For two countries WHO gives only an upper limit, such as “under 0\.1”, so the lowest figure is not known\./);
  // A plain 0.1 beside "under 0.1" is a figure of its own, and not the lowest.
  assert.equal(sayEnds([at('Kenya', 2.4), at('Libya', 0.1), less('Algeria', 0.1)], word), 'The highest is 2.4, in Kenya, and the lowest is under 0.1, in Algeria.');
});

test('missing countries are named when they are few', () => {
  assert.equal(sayMissing([], 54, 2025), 'All 54 countries have a figure for 2025.');
  assert.equal(sayMissing(['Gambia'], 54, 2025), 'The Gambia has no figure for 2025.');
  assert.equal(sayMissing(['Libya', 'Morocco'], 54, 2025), 'Libya and Morocco have no figure for 2025.');
  assert.equal(sayMissing(['a', 'b', 'c', 'd', 'e', 'f', 'g'], 54, 2025), '7 of 54 countries have no figure for 2025.');
});

test('a change can be checked by subtracting the two printed figures', () => {
  assert.equal(change(2.14, 1.26, pc), '−0.8 points');
  assert.equal(change(10, 11, pc), '+1 point');
  assert.equal(change(10, 10.04, pc), 'No change');
  assert.equal(change(328, 192, whole), '−41%');
  assert.equal(change(0, 5, whole), '');
  assert.equal(figure(0.02, pc), '0.02%');
  assert.equal(saySwing([2021, 29_104], [2019, 333_021], 'cases'), 'In the ten years before, the number of cases in a year was between 29,104 (2021) and 333,021 (2019).');
  // WHO has tetanus cases from 42 countries for 2021. That is too few for a total, and the ten years are not complete without it.
  assert.equal(saySwing([2017, 1047], [2023, 3656], 'cases', [2021]), 'In the ten years before, the number of cases in a year was between 1,047 (2017) and 3,656 (2023). That leaves out 2021, when too few countries have a figure.');
  assert.equal(list(['a', 'b', 'c']), 'a, b and c');
});

test('the reader’s own country is placed without a judgement', () => {
  const own = (value, text = String(value)) => ({ value, text });
  assert.equal(sayOwn(own(38.5), 'deaths per 100,000 people', 2025, [50, 60, 1]), '38.5 deaths per 100,000 people in 2025. 2 of the 4 countries with a figure have a higher one.');
  assert.equal(sayOwn(own(10.2), '%', 2025, [11, 1, 2]), '10.2% in 2025. 1 of the 4 countries with a figure has a higher one.');
  assert.equal(sayOwn(own(9), '%', 2025, [1, 2]), '9% in 2025. No other country has a higher figure.');
  assert.equal(sayOwn(own(0), 'cases', 2025, [1, 2]), '0 cases in 2025. Every other country with a figure has a higher one.');
  assert.equal(sayOwn(own(signed(100, '<'), 'under 100'), 'deaths', 2025, [1, 2]), 'under 100 deaths in 2025. WHO gives only an upper limit, so its place among the other countries is not known.');
  assert.equal(sayOwn(own(signed(0.1, '<'), 'under 0.1'), '%', 2025, [1, signed(0.1, '<')]), 'under 0.1% in 2025. 1 of the 3 countries with a figure has a higher one.');
  assert.equal(sayOwn(own(signed(98, '>'), 'over 98'), '%', 2025, [90, 80]), 'over 98% in 2025. No other country has a higher figure.');
  assert.equal(sayOwn(null, '%', 2025, [1, 2]), 'no figure for 2025.');
  // Our own rounding is not a limit of WHO's: two cases of rubella in Egypt are 0.0018 for every 100,000 people, whatever words we find for it.
  assert.equal(sayOwn(own(0.0018, 'under 0.01'), 'cases per 100,000 people', 2025, [0, 0.4]), 'under 0.01 cases per 100,000 people in 2025. 1 of the 3 countries with a figure has a higher one.');
  // WHO counts only smoking in Egypt, and writes a warning beside the figure of Mauritius. Neither gets a place.
  assert.equal(sayOwn(own(25), '%', 2024, [30, 1], 'WHO counts only smoking here.'), '25% in 2024. WHO counts only smoking here. So it gets no place among the others.');
});

test('a name with its unit does not say a word twice', () => {
  assert.equal(named('Road traffic deaths', 'deaths per 100,000 people'), 'Road traffic deaths per 100,000 people');
  assert.equal(named('Deaths from air pollution', 'deaths per 100,000 people'), 'Deaths from air pollution, per 100,000 people');
  assert.equal(named('Suicide rate', 'deaths per 100,000 people'), 'Suicide rate, deaths per 100,000 people');
  assert.equal(named('Life expectancy at birth', 'years'), 'Life expectancy at birth, years');
  assert.equal(named('Health spending', columnUnit('% of GDP', '%')), 'Health spending, % of GDP');
  assert.equal(columnUnit('% of adults aged 30 to 79, age-standardised', '%'), '% of adults aged 30 to 79');
  assert.equal(columnUnit('% chance of dying between 30 and 70 from heart disease, cancer, diabetes or lung disease', '%'), '%');
  assert.equal(columnUnit('index, 0 to 100', 'out of 100'), 'out of 100');
  assert.equal(countName('HIV-related deaths', 'estimated deaths'), 'HIV-related deaths, estimated');
  assert.equal(countName('People needing treatment for neglected tropical diseases', 'people'), 'People needing treatment for neglected tropical diseases');
  assert.equal(countName('Leprosy', 'new cases'), 'Leprosy, new cases');
});

test('years left out of a line, and newer figures than the page shows, are both told', () => {
  assert.equal(yearRuns([2000, 2001, 2002, 2003, 2005, 2023, 2024]), '2000 to 2003, 2005, 2023 and 2024');
  assert.equal(yearRuns([2000]), '2000');
  assert.equal(yearRuns([]), '');
  assert.equal(sayLeftOut([2000]), 'The line for Africa leaves out 2000. Too few countries have a figure for that year.');
  assert.equal(sayLeftOut([2000, 2001, 2002]), 'The line for Africa leaves out 2000 to 2002. Too few countries have a figure for those years.');
  assert.equal(sayLeftOut([]), '');
  assert.equal(sayNewer(41, 2022), '41 countries have a newer figure than 2022. It is on the country’s own page, and in the line over time when you choose the country.');
  assert.match(sayNewer(1, 2022), /^One country has a newer figure/);
  assert.match(sayNewer(4, 2022), /^Four countries have/);
  assert.equal(sayNewer(0, 2022), '');
});
