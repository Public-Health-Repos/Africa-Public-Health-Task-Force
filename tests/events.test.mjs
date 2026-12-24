/** A country is never shown beside a notice, or the date of a notice, that does not name it. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { groupNotices, eventsNaming, everNamed, laterWords, noticesNaming, isNamed, opened } from '../src/lib/events.ts';

const n = (date, disease, countries, more = {}) => ({ id: `${disease}-${date}`, title: '', disease, date, url: `u/${date}`, countries, regional: false, summary: '', ...more });
// Newest first, as WHO's list is stored.
const made = [
  n('2026-12-18', 'Ebola disease', ['COD']),
  n('2026-12-04', 'Ebola disease', ['COD']),
  n('2026-11-20', 'Ebola disease', ['COD', 'KEN', 'NGA']),
  n('2026-10-23', 'Ebola disease', ['COD', 'KEN', 'NGA']),
  n('2026-07-17', 'Ebola disease', ['COD', 'UGA']),
  n('2026-05-17', 'Ebola disease', ['COD', 'UGA']),
  n('2026-05-02', 'Cholera', ['AGO']),
  n('2025-09-01', 'Cholera', ['AGO', 'ZMB']),
];

test('an outbreak names only the countries in its latest notice, and the others with their own last date', () => {
  const [ebola] = groupNotices(made);
  assert.deepEqual(ebola.countries, ['COD']);
  assert.deepEqual(ebola.earlier, [{ iso: 'KEN', last: '2026-11-20' }, { iso: 'NGA', last: '2026-11-20' }, { iso: 'UGA', last: '2026-07-17' }]);
  assert.deepEqual(everNamed(ebola).sort(), ['COD', 'KEN', 'NGA', 'UGA']);
  assert.equal(ebola.first, '2026-05-17');
});

test('a gap of more than 120 days starts a new outbreak', () => {
  const cholera = groupNotices(made).filter((e) => e.disease === 'Cholera');
  assert.equal(cholera.length, 2);
  assert.deepEqual(cholera[0].earlier, []);
});

test('a country sees its own notices: its dates, its count and its link', () => {
  const [kenya] = eventsNaming('KEN', groupNotices(made));
  assert.equal(kenya.latest.date, '2026-11-20');
  assert.equal(kenya.latest.url, 'u/2026-11-20');
  assert.equal(kenya.first, '2026-10-23');
  assert.equal(kenya.notices.length, 2);
  assert.equal(kenya.total, 6);
  assert.equal(kenya.since, 2);
  assert.deepEqual(eventsNaming('GHA', groupNotices(made)), []);
});

test('WHO’s later words about a country are kept with the notice they come from, and only when they are later', () => {
  const says = (text, ...countries) => ({ also: [{ text, countries }] });
  const list = made.map((x) => (x.date === '2026-12-18' ? { ...x, ...says('Kenya will be declared free of Ebola on 23 December.', 'KEN') } : x.date === '2026-12-04' ? { ...x, ...says('Kenya has had no new case.', 'KEN') } : x.date === '2026-05-17' ? { ...x, ...says('Nigeria has no case.', 'NGA') } : x));
  const [ebola] = groupNotices(list);
  assert.deepEqual(laterWords(ebola), [{ iso: 'KEN', text: 'Kenya will be declared free of Ebola on 23 December.', date: '2026-12-18', url: 'u/2026-12-18', newest: true }], 'the newest, and nothing from before the last headline');
  assert.equal(eventsNaming('KEN', groupNotices(list))[0].word.date, '2026-12-18');
  assert.equal(eventsNaming('NGA', groupNotices(list))[0].word, undefined);
  assert.equal(eventsNaming('COD', groupNotices(list))[0].word, undefined, 'a country in the newest headline needs none');
});

test('once it is over in a country, the sentence shown is the one that says so, not a later one about the wait', () => {
  const n = (date, countries, more = {}) => ({ id: date, date, url: `u/${date}`, title: 'Ebola', disease: 'Ebola disease', countries, regional: false, summary: '', ...more });
  const [e] = eventsNaming('UGA', groupNotices([
    n('2026-08-14', ['COD'], { also: [{ text: 'The monitoring period will cease on 27 August.', countries: ['UGA'] }] }),
    n('2026-08-01', ['COD'], { over: ['UGA'], also: [{ text: 'On 28 July, Uganda declared the end.', countries: ['UGA'] }, { text: 'Kenya has none.', countries: ['KEN'] }] }),
    n('2026-07-17', ['COD', 'UGA']),
  ]));
  assert.deepEqual(e.word, { iso: 'UGA', text: 'On 28 July, Uganda declared the end.', date: '2026-08-01', url: 'u/2026-08-01' });
  // Declared over without a sentence of its own: nothing is quoted.
  const [bare] = eventsNaming('UGA', groupNotices([n('2026-08-14', ['COD'], { also: [{ text: 'The monitoring period will cease.', countries: ['UGA'] }] }), n('2026-08-01', ['COD'], { over: ['UGA'] }), n('2026-07-17', ['UGA'])]));
  assert.deepEqual([bare.over.said, bare.word], ['2026-08-01', undefined]);
});

test('in the published data, every date shown for a country comes from a notice that names it', () => {
  const { items } = JSON.parse(readFileSync(new URL('../src/data/generated/signals.json', import.meta.url)));
  const events = groupNotices(items);
  assert.equal(events.reduce((k, e) => k + e.notices.length, 0), items.length);
  for (const e of events) {
    assert.deepEqual(e.countries, e.latest.countries);
    for (const x of e.earlier) {
      assert.ok(!e.latest.countries.includes(x.iso));
      assert.equal(x.last, e.notices.find((s) => s.countries.includes(x.iso)).date);
    }
  }
  for (const iso of new Set(items.flatMap((s) => s.countries))) {
    const newest = items.find((s) => s.countries.includes(iso)).date;
    const mine = eventsNaming(iso, events);
    assert.equal(mine[0].latest.date, newest);
    for (const e of mine) for (const s of e.notices) assert.ok(s.countries.includes(iso));
  }
});

test('a country named only in the text of a regional or wider notice is never told that no notice names it', () => {
  const items = [
    { id: 'r2', title: 'Yellow fever - WHO African Region', disease: 'Yellow fever', date: '2026-12-18', url: 'u/r2', countries: [], regional: true, summary: '', named: ['GHA', 'TGO'] },
    { id: 'r1', title: 'Yellow fever - WHO African Region', disease: 'Yellow fever', date: '2026-11-06', url: 'u/r1', countries: [], regional: true, summary: '', named: ['GHA'] },
    ...made,
  ];
  const wider = [{ id: 'w', title: 'Mpox - Global', disease: 'Mpox', date: '2025-12-05', url: 'u/w', named: ['ZMB'], quotes: [] }];
  const of = (iso) => noticesNaming(iso, groupNotices(items), items, wider);
  const ghana = of('GHA');
  assert.equal(ghana.own.length, 0);
  assert.equal(ghana.regional.length, 1);
  assert.equal(ghana.regional[0].notices.length, 2);
  assert.equal(ghana.regional[0].latest.date, '2026-12-18');
  assert.equal(isNamed(ghana), true);
  assert.equal(of('TGO').regional[0].notices.length, 1);
  assert.equal(isNamed(of('ZMB')), true);
  assert.equal(isNamed(of('LSO')), false);
});

test('in the published data, every country any notice names is found', () => {
  const { items, wider } = JSON.parse(readFileSync(new URL('../src/data/generated/signals.json', import.meta.url)));
  const events = groupNotices(items);
  const everyone = new Set([...items.flatMap((s) => [...s.countries, ...(s.named ?? [])]), ...wider.flatMap((w) => w.named)]);
  for (const iso of everyone) assert.ok(isNamed(noticesNaming(iso, events, items, wider)), iso);
});

test('a short name in one of WHO’s sentences is opened once, in square brackets, and every other word stays WHO’s', () => {
  assert.equal(opened('Nigeria declared the end of its imported BVD outbreak. The BVD response goes on.'), 'Nigeria declared the end of its imported BVD [Bundibugyo virus disease, a kind of Ebola] outbreak. The BVD response goes on.');
  const own = 'Ebola disease caused by Bundibugyo virus (BVD) goes on. BVD deaths rose.';
  assert.equal(opened(own), own, 'WHO has written it out itself');
  const plain = 'As of 4 December, 12 cases of cholera have been reported.';
  assert.equal(opened(plain), plain);
  assert.equal(opened('The lifting of the PHEIC and MPXV cases').replace(/ \[[^\]]+\]/g, ''), 'The lifting of the PHEIC and MPXV cases', 'without the brackets it is the sentence of WHO again');
});
