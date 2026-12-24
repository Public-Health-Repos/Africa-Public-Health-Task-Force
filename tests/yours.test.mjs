import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterWord, nextDoorLine, nextDoorParts, noticeLine, rainLine, readyLine, titleLine, titleNamed, titleShort, wordLines } from '../src/lib/yours.ts';
import { eventsNaming, groupNotices } from '../src/lib/events.ts';

const now = '2026-12-23T04:00:00Z';
const n = (disease, date, scope = 'country') => ({ disease, date, scope });

test('a country without a notice is never called free of outbreaks', () => {
  const s = noticeLine([n('Cholera', '2026-05-01')], now);
  assert.match(s, /^No WHO outbreak notice has been about it in the last 120 days\./);
  assert.match(s, /not the same as no outbreak/);
});
test('recent notices are listed with their date, and a notice about a region says so', () => {
  assert.equal(noticeLine([n('Ebola disease', '2026-12-18'), n('Yellow fever', '2026-12-01', 'region'), n('Cholera', '2026-01-01')], now),
    'Named in WHO outbreak notices in the last 120 days: Ebola disease (18 Dec 2026) and yellow fever (a notice about the region, 1 Dec 2026).');
});
test('an outbreak that was declared over is not shown as if it went on', () => {
  assert.equal(noticeLine([{ ...n('Ebola disease', '2026-11-20'), over: '2026-12-18' }], now), 'Named in WHO outbreak notices in the last 120 days: Ebola disease (20 Nov 2026, declared over since).');
  assert.match(noticeLine([{ ...n('Marburg virus disease', '2026-12-18'), over: '2026-12-18' }], now), /\(18 Dec 2026, declared over\)\.$/);
});
test('outbreaks next door: by disease, with the countries, and never one that is old, over or only mentioned', () => {
  const near = [
    { ...n('Ebola disease', '2026-12-18'), name: 'the Democratic Republic of the Congo' }, { ...n('Ebola disease', '2026-11-20'), name: 'Uganda', over: '2026-12-01' },
    { ...n('Yellow fever', '2026-12-18', 'region'), name: 'South Sudan' }, { ...n('Yellow fever', '2026-12-18', 'region'), name: 'the Central African Republic' },
    { ...n('Cholera', '2026-12-18', 'world'), name: 'Zambia' }, { ...n('Mpox', '2026-01-18'), name: 'Zambia' },
  ];
  assert.equal(nextDoorLine(near, now), 'Next door, in the last 120 days: Ebola disease in the Democratic Republic of the Congo (18 Dec 2026). Yellow fever in the Central African Republic and South Sudan (a notice about the region, 18 Dec 2026).');
  assert.equal(nextDoorLine([near[0], { ...n('Ebola disease', '2026-11-20'), name: 'Kenya' }], now), 'Next door, in the last 120 days: Ebola disease in the Democratic Republic of the Congo (18 Dec 2026) and Kenya (20 Nov 2026).', 'each country keeps the date of its own notice');
  assert.equal(nextDoorLine(near.slice(4), now), '');
  assert.equal(nextDoorLine([], now), '');
  // The same with an address for each disease: the newest notice about it, whichever neighbour it names.
  const linked = nextDoorParts([{ ...near[0], url: 'new' }, { ...n('Ebola disease', '2026-11-20'), name: 'Kenya', url: 'old' }, { ...near[2], url: 'region' }], now);
  assert.deepEqual(linked.map((p) => [p.disease, p.url]), [['Ebola disease', 'new'], ['Yellow fever', 'region']]);
});
test('a notice exactly at the edge of the period still counts', () => {
  assert.match(noticeLine([n('Cholera', '2026-08-26')], '2026-12-24T00:00:00Z'), /^Named/);
  assert.match(noticeLine([n('Cholera', '2026-08-25')], '2026-12-24T00:00:00Z'), /^No WHO/);
});
test('rain: missing days are said, a trace is not rounded to nothing, and dry is dry', () => {
  const r = { city: 'Lusaka', past30: 120.4, next7: 45.2, missing: 0, missingNext: 0 };
  assert.equal(rainLine(r, '2026-12-23'), 'Lusaka only: 45 mm of rain forecast for 23 to 29 December 2026, after 120 mm in the 30 days before. That is below our mark for a wet week, 50 mm.');
  // The mark is met by the figure as it is printed, so that 50 mm is never called below 50 mm.
  assert.match(rainLine({ ...r, next7: 49.6 }, '2026-12-23'), /only: 50 mm of rain.*That reaches our mark for a wet week, 50 mm\.$/);
  // Days that are missing could hold the rain that is missing to the mark.
  assert.doesNotMatch(rainLine({ ...r, missingNext: 1 }, '2026-12-23'), /mark/);
  assert.equal(rainLine({ ...r, city: 'Cairo', past30: 0, next7: 0 }, '2026-12-23'), 'Cairo only: no rain forecast for 23 to 29 December 2026, after none in the 30 days before.');
  assert.match(rainLine({ ...r, next7: 0.2, missing: 1 }, '2026-12-23'), /less than 1 mm of rain forecast.*\(1 day missing\)\. That is below/);
});
test('readiness is always called the country’s own scoring', () => {
  assert.equal(readyLine(69, 2025, 50), 'Emergency readiness 69 out of 100 by its own scoring in 2025. The middle African country scores 50.');
});

const row = (id, date, countries, over) => ({ id, date, url: `https://who.int/${id}`, title: `Ebola disease ${id}`, disease: 'Ebola disease', countries, ...(over && { over }) });
test('the lists on a country’s own pages count titles, and never say what the other notices leave out', () => {
  const [e] = eventsNaming('UGA', groupNotices([row('4', '2026-10-20', ['COD']), row('3', '2026-08-01', ['COD'], ['UGA']), row('2', '2026-07-17', ['COD', 'UGA']), row('1', '2026-05-16', ['UGA'])]));
  assert.equal(titleLine(e), 'In the title of 2 of 4 notices, last on 17 Jul 2026. Declared over since');
  assert.equal(titleShort(e), 'Last in a title 17 Jul 2026 · 2 of 4 notices · declared over (notice of 1 Aug 2026)');
  assert.equal(titleNamed(e), 'Ebola disease (last on 17 Jul 2026, declared over since)');
});
test('a day that WHO named and that has passed is said to have passed, once', () => {
  const kenya = { date: '2026-12-18', text: 'Kenya started its 42 days countdown on 12 November and will be declared free of Ebola on 23 December 2026 if no new case is recorded during that period.', newest: true };
  assert.equal(afterWord(kenya, '2026-12-23T22:00:00Z'), '', 'not before the day is over');
  assert.equal(afterWord(kenya, '2026-12-24T05:00:00Z'), 'That day has passed. By 24 Dec 2026 we had found no newer WHO notice about this outbreak.');
  assert.equal(afterWord({ ...kenya, newest: undefined }, '2027-01-04'), 'That day has passed.', 'nothing about notices when there are newer ones');
  assert.equal(afterWord({ date: '2026-08-14', text: 'The enhanced monitoring period will cease on 27 August.' }, '2026-08-28'), 'That day has passed.', 'a day without its year');
  assert.equal(afterWord({ date: '2026-12-18', text: 'The countdown ends on 5 January.' }, '2026-12-24'), '', 'next year’s day is still ahead');
  assert.equal(afterWord({ date: '2026-12-18', text: 'It ends on 20 December or, with a new case, on 31 January 2027.' }, '2026-12-24'), '', 'one of two days is still ahead');
  assert.equal(afterWord({ date: '2026-12-18', text: 'On 7 December 2026, Nigeria declared the end of its imported outbreak.' }, '2026-12-24'), '', 'news about the past needs nothing');
});
test('WHO’s later words come with the disease, and leave with the notices they belong to', () => {
  const word = (date, text) => ({ disease: 'Ebola disease', word: { iso: 'UGA', date, text, url: 'u' } });
  assert.deepEqual(wordLines([word('2026-12-18', 'On 7 December, Uganda declared the end.'), { disease: 'Cholera' }], now), ['WHO wrote on 18 Dec 2026 about Ebola disease: “On 7 December, Uganda declared the end.”']);
  assert.deepEqual(wordLines([word('2026-08-14', 'The monitoring period will cease on 27 August.')], now), []);
});
test('a country named in every title, and one whose only notice says it is over', () => {
  const all = eventsNaming('COD', groupNotices([row('2', '2026-08-18', ['COD']), row('1', '2026-05-16', ['COD'])]))[0];
  assert.equal(titleLine(all), '2 notices since 16 May 2026');
  assert.equal(titleShort(all), 'Last notice 18 Aug 2026 · 2 notices');
  const one = eventsNaming('ETH', groupNotices([row('1', '2026-01-26', ['ETH'], ['ETH'])]))[0];
  assert.equal(titleLine(one), '1 notice. Declared over');
  assert.equal(titleShort(one), 'Notice of 26 Jan 2026 · declared over');
  assert.equal(titleNamed(one), 'Ebola disease (last on 26 Jan 2026, declared over)');
});
test('no country page says that later notices do not name the country: their text often does', () => {
  for (const f of ['src/pages/watch/countries/[slug].astro', 'src/pages/watch/countries/[slug]/brief.astro', 'src/lib/story.ts', 'src/lib/yours.ts', 'src/lib/find.ts', 'src/components/SignalBoard.astro'])
    assert.doesNotMatch(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), /(do|does) not name |[Ll]ast named|have named /, f);
});
