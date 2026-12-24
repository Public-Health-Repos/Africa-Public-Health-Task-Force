/** What the review says about the sources. Everything here is made up, except the shape of the files. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { SOURCES, asker, limitChecks, noticeChecks, peopleChecks, sourceChecks, sourceStates, summary, surveyChecks } from '../scripts/lib/review.mjs';
import { limitOf } from '../src/lib/atmost.ts';

const now = Date.parse('2026-12-23T22:30:00Z');
const fresh = (more = {}) => ({ lastSuccess: '2026-12-23T10:50:00.000Z', lastAttempt: '2026-12-23T10:50:00.000Z', ok: true, ...more });
const status = (more = {}) => ({ ...Object.fromEntries(Object.keys(SOURCES).map((k) => [k, fresh()])), ...more });
const labels = { dtp3: 'DTP3 vaccine coverage', tb_incidence: 'Tuberculosis incidence', ZMB: 'Zambia' };
const checks = (s, more = {}) => sourceChecks({ status: s, now, label: (_, p) => labels[p] ?? p, ...more });
const find = (list, words) => { const c = list.find((x) => words.test(x.title)); assert.ok(c, `${words} not in: ${list.map((x) => x.title).join(' | ')}`); return c; };
const holding = (more = {}) => ({ held: { dtp3: { fingerprint: 'abc123', days: ['2026-12-22', '2026-12-23'], reasons: ['5 countries disappeared (A, B, C and 2 more)'], ...more } }, carried: { dtp3: { since: '2026-12-21', tried: '2026-12-23', kind: 'held', why: '5 countries disappeared' } } });

test('when everything is fresh there is one line, and it is a good one', () => {
  const list = checks(status());
  assert.deepEqual(list.map((c) => [c.level, c.title]), [['ok', 'All 6 sources were read within the last two days']]);
});

test('one missed answer is a note, more than two days is a flag', () => {
  const missed = { ok: false, kind: 'no-answer', error: 'https://example.org/… failed: HTTP 503' };
  const a = find(checks(status({ rainfall: fresh(missed) })), /did not answer/);
  assert.equal(a.level, 'note');
  assert.deepEqual(a.items, ['Open-Meteo: last read on 23 December 2026']);
  assert.match(a.tech[0], /HTTP 503/);
  const old = status({ rainfall: { ...missed, lastSuccess: '2026-12-21T10:00:00.000Z' } });
  assert.equal(find(checks(old), /more than two days behind/).level, 'flag');
  // A source that was never reached in a refresh that was stopped half-way has no error at all.
  assert.equal(find(checks(status({ subnational: fresh({ lastSuccess: '2026-12-19T10:00:00.000Z' }) })), /1 of 6 sources is more than two days behind/).level, 'flag');
  assert.equal(find(checks({}), /6 of 6 sources are more than two days behind/).items[0], 'WHO Global Health Observatory: never read');
  assert.ok(!checks(old).some((c) => c.level === 'ok'));
});

test('a version that is kept back is a flag on the first day, and says what a person can do', () => {
  const look = (key, part) => [`https://who.example/${part}`, `https://api.example/${part}`];
  const list = checks(status({ indicators: fresh(holding({ figures: ['Zambia, 2024: 84, now 8.4'] })) }), { look });
  const c = find(list, /1 new version is kept back for up to three days/);
  assert.equal(c.level, 'flag');
  assert.deepEqual(c.items, ['DTP3 vaccine coverage: kept back since 22 December 2026']);
  assert.match(c.todo[0], /\*\*DTP3 vaccine coverage\*\*: Zambia, 2024: 84, now 8\.4\. Look at \[WHO Global Health Observatory\]\(https:\/\/who\.example\/dtp3\), \[the figures as the program reads them\]\(https:\/\/api\.example\/dtp3\)\. Seen on 2 of 3 days\./);
  assert.match(c.todo[1], /^If the new figures are right, do nothing\./);
  // The line can be pasted as it stands, at the top of the list, and the file still opens.
  assert.match(c.todo[2], /open \[the list of decisions\]\(https:\/\/github\.com\/[\w-]+\/[\w-]+\/edit\/main\/src\/data\/review-acknowledged\.json\)/);
  const pasted = JSON.parse(`[\n  ${c.todo[2].match(/`(\{ "refuse".*?\},)`/)[1]}\n  { "starts": "x", "why": "y" }\n]`);
  assert.deepEqual(pasted[0], { refuse: 'indicators.dtp3', version: 'abc123', why: '…' });
  // It is not said a second time as "older than the rest".
  assert.ok(!list.some((x) => /older than the rest/.test(x.title)));
});

test('a version that only a person can accept is a flag for as long as it takes', () => {
  const c = find(checks(status({ indicators: fresh(holding({ person: true, days: ['2026-12-01'] })) })), /1 new version will be used only after a person has looked/);
  assert.equal(c.level, 'flag');
  // Without figures side by side, what the program wrote down stands there, and the publisher's own page.
  assert.match(c.todo[0], /5 countries disappeared \(A, B, C and 2 more\)\. Look at \[WHO Global Health Observatory\]\(https:\/\/www\.who\.int\/data\/gho\/data\/indicators\)\.$/);
  assert.match(c.todo[1], /not sure, do nothing/);
  assert.match(c.todo[2], /"accept": "indicators\.dtp3", "version": "abc123"/);
  const no = find(checks(status({ indicators: fresh(holding({ person: true, refused: 'WHO confirmed a mistake.' })) })), /looked at by a person and not used/);
  assert.equal(no.level, 'note');
  assert.match(no.items[0], /WHO confirmed a mistake\./);
});

test('a list of notices that is kept back: new ones are still published, and the page says so', () => {
  const list = checks(status({ signals: fresh({ ok: false, kind: 'held', held: { all: { fingerprint: 'x', days: ['2026-12-23'], reasons: ['7 notices are gone'] } } }) }));
  const c = find(list, /^WHO’s list of outbreak notices looks incomplete$/);
  assert.match(c.detail, /We take nothing off our own list for now\. .* New notices are still added/);
  assert.deepEqual(c.items, ['7 notices are gone']);
  assert.match(c.todo.at(-1), /"refuse": "signals"/);
  // It is told once, in its own words, and not among the figures that are kept back.
  assert.ok(!list.some((x) => /kept back/.test(x.title)));
  const asked = find(checks(status({ signals: fresh({ ok: false, kind: 'held', held: { all: { fingerprint: 'x', person: true, days: ['2026-12-23'], reasons: ['the newest notice went back from 2026-12-18 to 2026-12-04'] } } }) })), /^A person has to look at WHO’s list of outbreak notices$/);
  assert.equal(asked.level, 'flag');
  assert.deepEqual(asked.items, ['The newest notice went back from 18 December 2026 to 4 December 2026']);
  assert.match(asked.todo.at(-1), /"accept": "signals"/);
});

test('single measures and countries that are older than the rest', () => {
  const carried = (since, kind = 'no-answer') => status({ indicators: fresh({ carried: { tb_incidence: { since, tried: '2026-12-23', kind, why: 'HTTP 503' } } }) });
  const a = find(checks(carried('2026-12-22')), /1 part of our data is older than the rest/);
  assert.equal(a.level, 'note');
  assert.deepEqual(a.items, ['Tuberculosis incidence: this copy is from 22 December 2026. WHO did not answer on 23 December 2026.']);
  assert.equal(find(checks(carried('2026-12-20')), /older than the rest/).level, 'flag');
  const r = find(checks(carried('2026-12-22', 'refused')), /older than the rest/);
  assert.equal(r.level, 'flag');
  assert.match(r.items[0], /The newer one held figures that cannot exist\.$/);
});

test('a damaged file of our own is a flag with the way to repair it', () => {
  const c = find(checks(status(), { broken: [{ file: 'indicators.json', what: 'Health indicators', why: 'our own copy is cut off' }] }), /1 of our own data files could not be read/);
  assert.equal(c.level, 'flag');
  assert.match(c.todo[0], /git checkout <commit> -- src\/data\/generated\/indicators\.json/);
});

test('figures of our own that could not be read are a flag', () => {
  assert.equal(find(checks(status(), { own: 'failure' }), /own figures could not be read/).level, 'flag');
  assert.ok(!checks(status(), { own: 'skipped' }).some((c) => /own figures/.test(c.title)));
});

test('notices that are gone from WHO’s list, or dated in the future', () => {
  const s = (id, date, more) => ({ id, title: `Cholera – ${id}`, date, ...more });
  const list = noticeChecks({ items: [s('A', '2027-12-19'), s('B', '2026-12-18')], wider: [s('C', '2026-05-04', { missing: '2026-12-22' })] }, now);
  assert.deepEqual(find(list, /no longer on WHO’s list/).items, ['Cholera – C, 4 May 2026: missing since 22 December 2026']);
  assert.deepEqual(find(list, /a date that has not come yet/).items, ['Cholera – A: 19 December 2027']);
  assert.deepEqual(noticeChecks({ items: [s('B', '2026-12-18')], wider: [] }, now), []);
});

test('figures that WHO gives only as a limit are compared with the list the pages use', () => {
  const ind = (signs, values) => ({ hiv_deaths: { key: 'hiv_deaths', label: 'HIV-related deaths', signs, series: { ZMB: values.map((v, i) => [2020 + i, v]) } } });
  assert.equal(limitChecks(ind([[100, '<', 2, 2]], [100, 100, 640]), limitOf)[0].level, 'ok');
  assert.deepEqual(find(limitChecks(ind([[1000, '<', 1, 1]], [1000, 640]), limitOf), /our pages show as exact/).items, ['HIV-related deaths: under 1,000']);
  assert.deepEqual(find(limitChecks(ind([], [100, 640]), limitOf), /and WHO no longer does/).items, ['HIV-related deaths: under 100']);
  // A copy from before the signs were kept says nothing either way.
  assert.deepEqual(limitChecks({ hiv_deaths: { key: 'hiv_deaths', label: 'x', series: {} } }, limitOf), []);
});

test('a count of people larger than the country is explained where the publisher explains it, and flagged where not', () => {
  const people = { CAF: [[2024, 5_330_690]] };
  const of = (key, label, unit) => ({ [key]: { key, label, unit, series: { CAF: [[2024, 6_697_272]] } } });
  const [a] = peopleChecks(of('ntd_interventions', 'People needing treatment', 'people'), people, () => 'Central African Republic');
  assert.equal(a.level, 'note');
  assert.deepEqual(a.items, ['People needing treatment, Central African Republic, 2024: 6,697,272 people, in a population of 5,330,690']);
  assert.match(a.detail, /WHO counts each person once/);
  const [b] = peopleChecks(of('measles_cases', 'Measles cases', 'reported cases'), people, () => 'Central African Republic');
  assert.equal(b.level, 'flag');
  assert.doesNotMatch(b.detail, /WHO/);
});

test('surveys whose regions overlap', () => {
  assert.deepEqual(surveyChecks({ countries: { UGA: { surveys: { A: { label: '2006 DHS' } }, odd: { A: 200 } } } }, () => 'Uganda')[0].items, ['Uganda, 2006 DHS: the regions add up to 200% of the people asked']);
});

test('the text for the issue on GitHub begins with the count and holds what to do', () => {
  const text = summary([...checks(status({ indicators: fresh(holding({ person: true })) }))], '2026-12-23');
  assert.match(text, /^Source review, 2026-12-23: 1 flag, 0 notes, 1 passed\.\n/);
  assert.match(text, /What to do:\n- Compare the figure we show with the new one\.\n  - \*\*DTP3 vaccine coverage\*\*: /);
  assert.match(text, /<details><summary>What the program wrote down<\/summary>/);
});

test('every sentence is plain', () => {
  const all = [
    ...checks({}, { broken: [{ file: 'ihr.json', what: 'Emergency readiness scores', why: 'y' }], own: 'failure' }),
    ...checks(status({ rainfall: fresh({ ok: false, kind: 'no-answer', error: 'x' }), indicators: fresh(holding()), demographics: fresh(holding({ person: true })), subnational: fresh({ carried: { ZMB: { since: '2026-12-22', tried: '2026-12-23', kind: 'no-answer', why: 'x' } } }) })),
  ];
  for (const c of all) for (const t of [c.title, c.detail, ...c.items]) {
    assert.doesNotMatch(t, /undefined|NaN|null|JSON|HTTP|fetch|snapshot|pipeline|gate|—|!|\bAI\b/, t);
    assert.match(t, /^[A-Z0-9]/, t);
  }
});

test('the second program asks twice, and stops asking a publisher that has gone silent', async () => {
  const asked = [], waits = [];
  let down = new Set(['a.org']);
  const ask = asker(async (url) => { asked.push(url); const { host } = new URL(url); if (down.has(host)) throw new Error(`no answer from ${host}`); return url; }, { pause: 7, wait: async (ms) => { waits.push(ms); } });
  await assert.rejects(ask('https://a.org/1'), /no answer/);
  assert.deepEqual([asked.length, waits], [2, [7]], 'one address is asked twice');
  await assert.rejects(ask('https://a.org/2'), /no answer/);
  await assert.rejects(ask('https://a.org/3'), /stopped answering/);
  assert.equal(asked.length, 4, 'the third address costs no time');
  assert.equal(await ask('https://b.org/1'), 'https://b.org/1', 'another publisher is asked as before');

  // One bad address among good ones does not count against the publisher.
  down = new Set();
  const list = [];
  const some = asker(async (url) => { list.push(url); if (/bad/.test(url)) throw new Error('404'); return 1; }, { wait: async () => {} });
  for (const p of ['bad1', 'good', 'bad2', 'good', 'bad3', 'good']) await some(`https://c.org/${p}`).catch(() => {});
  assert.equal(list.filter((u) => /good/.test(u)).length, 3);
});
