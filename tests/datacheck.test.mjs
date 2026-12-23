/** Every sentence at the top of "Today's data check", for good and bad days. All days here are made up. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { answers, calendar, changesByDay, dayWords, forReaders, gapDays, keptBack, lateSays, pagesPassed, recordWords } from '../src/lib/datacheck.ts';
import { SOURCES, sourceStates } from '../scripts/lib/review.mjs';

const now = Date.parse('2026-12-23T12:30:00Z');
const good = { lastSuccess: '2026-12-23T10:50:00.000Z', lastAttempt: '2026-12-23T10:50:00.000Z', ok: true };
const status = (more = {}) => ({ ...Object.fromEntries(Object.keys(SOURCES).map((k) => [k, { ...good }])), ...more });
const names = { dtp3: 'DTP3 vaccine coverage', malaria_deaths: 'Malaria deaths', tb_incidence: 'Tuberculosis incidence' };
const label = (source, part) => (part === 'all' ? SOURCES[source].what : names[part] ?? part);
const kept = (s) => keptBack(s, label, (k) => SOURCES[k].who);
const say = (s, more = {}) => Object.fromEntries(answers({ states: sourceStates(s, now), kept: kept(s), totals: { flag: 0, note: 12, ok: 10 }, checkedAt: '2026-12-23T11:00:00Z', drill: { faults: 72, caught: 72 }, ...more }).map((a) => [a.id, a]));
const line = (a) => `${a.state} ${a.word}. ${a.says}`;

test('a good day: five good answers', () => {
  const a = say(status());
  assert.equal(line(a.fresh), 'good Yes. All 6 sources were read on 23 December 2026.');
  assert.equal(line(a.held), 'good No. Everything new that our sources sent is in use.');
  assert.equal(line(a.check), 'good Yes. 23 December 2026: none of 22 findings needs a person to step in. 12 are known gaps.');
  assert.equal(line(a.drill), 'good Yes. We broke the data on purpose, in 72 ways. All 72 were caught.');
  assert.equal(line(a.pages), 'good Yes. Every page was read before this version went online. One serious fault would have stopped it.');
  // Sources read on different days are not all given the newest date.
  assert.match(say(status({ subnational: { ...good, lastSuccess: '2026-12-22T22:50:00.000Z' } })).fresh.says, /were read on 22 and 23 December 2026\.$/);
  assert.match(say(status({ ihr: { ...good, lastSuccess: '2027-01-01T00:50:00.000Z' }, signals: { ...good, lastSuccess: '2026-12-31T22:50:00.000Z' } })).fresh.says, /were read between 23 December 2026 and 1 January 2027\.$/);
  assert.match(say(status({ ihr: { ...good, lastSuccess: '2026-12-31T00:50:00.000Z' }, ...Object.fromEntries(['indicators', 'signals', 'rainfall', 'demographics', 'subnational'].map((k) => [k, { ...good, lastSuccess: '2027-01-01T00:50:00.000Z' }])) })).fresh.says, /were read on 31 December 2026 and 1 January 2027\.$/);
  assert.match(say(status({ ihr: { ...good, lastSuccess: '2026-11-30T00:50:00.000Z' } })).fresh.says, /30 November/);
});

test('one source did not answer the last time, or for days', () => {
  const failed = { lastAttempt: '2026-12-23T10:50:00.000Z', ok: false, kind: 'no-answer', error: 'https://example.org failed: HTTP 503' };
  assert.equal(line(say(status({ rainfall: { ...failed, lastSuccess: '2026-12-22T22:10:00.000Z' } })).fresh), 'watch Almost. Open-Meteo did not answer the last time we asked. We ask again within hours.');
  assert.equal(line(say(status({ rainfall: { ...failed, lastSuccess: '2026-12-20T22:10:00.000Z' } })).fresh), 'bad No. Open-Meteo has not answered since 20 December 2026. The site shows the last good copy.');
  const all = Object.fromEntries(Object.keys(SOURCES).map((k) => [k, { ...failed, lastSuccess: '2026-12-17T17:04:00.000Z' }]));
  assert.equal(line(say(all).fresh), 'bad No. None of our 6 sources has been read since 17 December 2026. The site shows the last good copies.');
  assert.equal(kept(all).length, 6);
  assert.equal(kept(all)[0].says, 'The survey programme did not answer on 23 December 2026, so this is the copy from 17 December 2026.'.replace('The survey programme', { signals: 'WHO', ihr: 'WHO', indicators: 'WHO', rainfall: 'The weather service', demographics: 'The World Bank', subnational: 'The survey programme' }[kept(all)[0].source]));
  assert.ok(kept(all).every((k) => k.raw && !k.says.includes('HTTP')));
});

const held = (part, more = {}) => ({ ...good, held: { [part]: { days: ['2026-12-22'], reasons: ['5 countries disappeared'], ...more } }, carried: { [part]: { since: '2026-12-21', tried: '2026-12-23', kind: 'held', why: '5 countries disappeared' } } });
test('a new version that is kept back is named, and who has to act', () => {
  assert.equal(line(say(status({ indicators: held('dtp3') })).held), 'watch Yes. DTP3 vaccine coverage: what was sent looks doubtful, so the last good figures stay.');
  assert.match(say(status({ indicators: held('dtp3', { person: true }) })).held.says, /A person has to look first\.$/);
  const s = status({ indicators: { ...good, held: { dtp3: { days: [], reasons: [] }, malaria_deaths: { person: true, days: [], reasons: [] } }, carried: { dtp3: { since: '2026-12-21', tried: '2026-12-23', kind: 'held', why: 'x' }, malaria_deaths: { since: '2026-12-19', tried: '2026-12-23', kind: 'held', why: 'y' }, tb_incidence: { since: '2026-12-22', tried: '2026-12-23', kind: 'no-answer', why: 'HTTP 503' } } } });
  const a = say(s);
  assert.equal(a.held.says, 'Malaria deaths and DTP3 vaccine coverage: what was sent looks doubtful, so the last good figures stay. A person has to look at 1 of them first.');
  assert.equal(a.held.href, '#older');
  assert.equal(line(a.fresh), 'watch Almost. All 6 sources answered, but tuberculosis incidence could not be read, so an older copy stays.');
  assert.deepEqual(kept(s).map((k) => [k.label, k.says]), [
    ['Malaria deaths', 'What WHO sent on 23 December 2026 differs from before more than we expect. It is being checked, so this is the copy from 19 December 2026.'],
    ['DTP3 vaccine coverage', 'What WHO sent on 23 December 2026 differs from before more than we expect. It is being checked, so this is the copy from 21 December 2026.'],
    ['Tuberculosis incidence', 'WHO did not answer on 23 December 2026, so this is the copy from 22 December 2026.'],
  ]);
});
test('a whole source that is kept back, and a version a person has turned down', () => {
  const s = status({ ihr: { ...good, ok: false, kind: 'held', lastSuccess: '2026-12-21T10:00:00Z', error: 'New version held back: 40 countries fell', held: { all: { person: true, days: ['2026-12-22'], reasons: [] } } } });
  assert.match(say(s).held.says, /^Emergency readiness scores: what was sent looks doubtful/);
  // It has answered, so nobody may read that it is silent. It is not up to date either.
  assert.equal(line(say(s).fresh), 'watch Almost. All 6 sources answered. Only what is held back is older.');
  const no = status({ indicators: held('dtp3', { refused: 'WHO has confirmed the mistake.' }) });
  assert.equal(kept(no)[0].says, 'A person has looked at what WHO sent and we do not use it. WHO has confirmed the mistake. This is the copy from 21 December 2026.');
  assert.ok(!kept(no)[0].person);
  // A list of notices we have doubts about is not a notice held back, and the words say so.
  assert.match(say(status(), { doubtfulList: true }).held.says, /New notices are still added/);
});
test('a flag, and a fault that got through, are said as they are', () => {
  assert.equal(line(say(status(), { totals: { flag: 1, note: 12, ok: 9 } }).check), 'bad No. 1 of 22 findings on 23 December 2026 needs a person to look.');
  assert.equal(line(say(status(), { totals: { flag: 3, note: 12, ok: 9 } }).check), 'bad No. 3 of 24 findings on 23 December 2026 need a person to look.');
  assert.equal(line(say(status(), { drill: { faults: 72, caught: 70 } }).drill), 'bad No. We broke the data on purpose, in 72 ways. 70 were caught, 2 got through.');
});

test('the finished pages: the result comes as a file, and small things are said', () => {
  const file = (...found) => ({ checkedAt: '2026-12-23T11:20:00Z', pages: 1312, links: 1, pictures: 1, downloads: 1, rules: found.map((n, i) => ({ id: String(i), found: n })), notes: [] });
  assert.equal(line(pagesPassed(file(0, 0))), 'good Yes. All 1,312 pages were read on 23 December 2026. Nothing was left to put right.');
  assert.equal(line(pagesPassed(file(0, 1))), 'watch Almost. All 1,312 pages were read on 23 December 2026. 1 small thing is left to put right.');
  assert.equal(line(pagesPassed(file(2, 1))), 'watch Almost. All 1,312 pages were read on 23 December 2026. 3 small things are left to put right.');
  // No file, or an empty one: what the page says of itself stays.
  assert.deepEqual(pagesPassed({ ...file(0), pages: 0 }), pagesPassed());
});

const runs = [
  { at: '2026-12-23T12:00:00Z', sources: { a: 'failed', b: 'ok' }, changes: ['2 new outbreak notices: Cholera (Zambia, 2026-12-22)'] },
  { at: '2026-12-23T01:00:00Z', sources: { a: 'ok', b: 'ok' }, changes: ['Malaria deaths: 3 revised, in 2 countries'] },
  { at: '2026-12-20T01:00:00Z', sources: { a: 'failed', b: 'hold' }, changes: [] },
  { at: '2026-12-19T01:00:00Z', sources: { a: 'ok, 2 kept' }, changes: ['Malaria deaths: 1 revised, in 1 country'] },
];
test('the record: the best answer of a day counts, and a day without a refresh is shown as one', () => {
  const c = calendar(runs, ['a', 'b']);
  assert.deepEqual(c.map((d) => [d.day.slice(8), d.cells.a, d.cells.b]), [['19', 'part', 'idle'], ['20', 'fail', 'held'], ['21', 'none', 'none'], ['22', 'none', 'none'], ['23', 'ok', 'ok']]);
  const n = { a: 'rainfall', b: 'surveys' };
  assert.deepEqual(c.map((d) => dayWords(d, n)), [
    '19 December 2026: 0 of 2 sources were read. Partly read: rainfall. Not asked: surveys.',
    '20 December 2026: 0 of 2 sources were read. New version kept back: surveys. No answer: rainfall.',
    '21 December 2026: no refresh.', '22 December 2026: no refresh.', '23 December 2026: all 2 sources were read.',
  ]);
  assert.deepEqual(recordWords(c), ['On 1 of the last 5 days, every source we asked answered.', 'On 2 days something was missing or kept back.', 'On 2 days there was no refresh.']);
  const gaps = [{ from: '2026-12-21', to: '2026-12-22', kind: 'none', why: 'Our account was locked.' }, { from: '2026-12-19', to: '2026-12-19', kind: 'unsaved', why: 'No copy was kept.' }];
  assert.equal(dayWords(c[2], n, gaps), '21 December 2026: no refresh. Our account was locked.');
  assert.equal(dayWords(c[4], n, gaps), '23 December 2026: all 2 sources were read.');
  assert.deepEqual([...gaps, { from: '2026-11-28', to: '2026-12-02' }, { from: '2026-12-30', to: '2027-01-02' }].map(gapDays), ['21 to 22 December 2026', '19 December 2026', '28 November to 2 December 2026', '30 December 2026 to 2 January 2027']);
  assert.equal(calendar(runs, ['a'], undefined, 2).length, 2);
  // A refresh that gets nothing at all leaves no record: the days after the last one are shown as days without one.
  assert.deepEqual(calendar(runs, ['a'], '2026-12-26T09:00:00Z').slice(-3).map((d) => [d.day, d.cells.a]), [['2026-12-23', 'ok'], ['2026-12-24', 'none'], ['2026-12-25', 'none']]);
  assert.deepEqual(calendar([], ['a']), []);
  assert.deepEqual(changesByDay(runs).map((d) => [d.day, d.lines.map((l) => l.text)]), [['2026-12-23', ['2 new outbreak notices: Cholera (Zambia, 22 December 2026)', 'Malaria deaths: 3 revised, in 2 countries']], ['2026-12-19', ['Malaria deaths: 1 revised, in 1 country']]]);
  // A change of our own doing says so, with a link to the entry on /corrections/.
  const ours = changesByDay([{ at: '2026-12-16T04:52:34Z', sources: {}, changes: ['Deaths from unsafe water, sanitation and hygiene: 1,204 revised, in 54 countries'] }])[0].lines[0];
  assert.match(ours.note, /our mistake/);
  assert.equal(ours.href, '/corrections/#unsafe-water');
});
test('an old page says that it is old', () => {
  assert.equal(lateSays('2026-12-20T10:00:00Z', 4), 'Nothing has been read since 20 December 2026, 4 days ago. Every figure on this site is from that day or earlier.');
});

test('the findings of the night are said in the words of the site', () => {
  assert.equal(forReaders("3 of 48 indicators have no figure newer than five years"), '3 of 48 measures have no figure newer than five years');
  assert.equal(forReaders("Tonight's share: 8 of 48 indicators. Every indicator is checked."), 'Tonight’s share: 8 of 48 measures. Every measure is checked.');
  assert.equal(forReaders('Health indicators'), 'Health figures');
  assert.equal(forReaders('Read on 2026-12-23.'), 'Read on 23 December 2026.');
  // Names stay as their owners write them, and a quotation is not an apostrophe.
  assert.equal(forReaders("World Bank World Development Indicators, the countries' own reports, Côte d'Ivoire"), 'World Bank World Development Indicators, the countries’ own reports, Côte d’Ivoire');
});
