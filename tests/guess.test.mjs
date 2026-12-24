import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { questions, toRound, put, blank, straight, finished, mark, figure, since, explain, score, SHOWN_TO, challenge } from '../src/lib/guess.ts';
import { allForPages } from '../src/lib/figures.ts';

const data = JSON.parse(readFileSync(new URL('../src/data/generated/indicators.json', import.meta.url)));
const ind = allForPages(data.indicators);
const q = questions[0];
const line = (from, to, f) => Array.from({ length: to - from + 1 }, (_, i) => [from + i, f(from + i)]);

test('A drawing joins its points with straight lines and never leaves a gap', () => {
  const r = toRound(q, line(2000, 2020, (y) => 100 - (y - 2000)), 0);
  let d = blank(r);
  assert.equal(finished(d), false);
  d = put(d, r.years.indexOf(2010), 50);
  assert.deepEqual(d.slice(r.known - 1, r.years.indexOf(2010) + 1), [95, 86, 77, 68, 59, 50]);
  d = put(d, r.years.length - 1, 50);
  assert.ok(finished(d) && d.slice(r.known - 1).every((v) => v != null));
});

test('A perfect drawing is 0 away, and a flat line is marked as no better than a flat line', () => {
  const r = toRound(q, line(2000, 2020, (y) => 100 - 2 * (y - 2000)), 0);
  const perfect = mark(q, r, straight(r, 60));
  assert.ok(perfect.off < 1e-9 && perfect.better && perfect.close);
  const flat = mark(q, r, straight(r, r.values[r.known - 1]));
  assert.ok(Math.abs(flat.off - flat.flat) < 1e-9 && !flat.better);
  assert.equal(flat.went, 'better');
  assert.equal(mark({ ...q, up: true }, r, straight(r, r.values[r.known - 1])).went, 'worse');
});

test('The axis never gives the answer away unless the figures would not fit', () => {
  const falls = toRound(q, line(2000, 2020, (y) => 200 - 9 * (y - 2000)), 0);
  const same = toRound(q, line(2000, 2020, (y) => (y <= SHOWN_TO ? 200 - 9 * (y - 2000) : 150)), 0);
  assert.equal(falls.top, same.top);
  const rises = toRound(q, line(2000, 2020, (y) => 10 + 9 * (y - 2000)), 0);
  assert.ok(rises.top >= 190);
});

test('Every question has a long enough series for every country WHO covers, and its figures fit the axis', () => {
  for (const x of questions) {
    assert.ok(ind[x.key], x.key);
    assert.equal(ind[x.key].dir === 'better', x.up, `${x.key}: which way is good`);
    for (const [iso, s] of Object.entries(ind[x.key].series)) {
      const r = toRound(x, s, ind[x.key].decimals, ind[x.key].range?.[iso]);
      // Malaria in Egypt or Morocco: no year reaches 1, so there is nothing to draw and the question is left out.
      if (Math.max(...s.filter(([y]) => y >= 2000).map(([, v]) => v)) < 1) { assert.equal(r, null, `${x.key} ${iso}`); continue; }
      assert.ok(r, `${x.key} ${iso}`);
      assert.ok(Math.max(...r.values.map((v) => v ?? 0)) <= r.top, `${x.key} ${iso} does not fit`);
    }
  }
});

test('A drawing wins only when it is clearly closer than a flat line, and one about as good does not count', () => {
  const r = toRound(q, line(2000, 2020, (y) => (y <= SHOWN_TO ? 100 : 50)), 0);
  const at = (v) => mark(q, r, r.years.map((_, i) => (i < r.known ? null : v)));
  // A flat line stays at 100 and is 50 away, so a fifth closer is 40 and a fifth farther is 60.
  assert.equal(at(50).flat, 50);
  for (const [v, better, same] of [[50, true, false], [89, true, false], [91, false, true], [100, false, true], [109, false, true], [111, false, false]]) assert.deepEqual([at(v).better, at(v).same], [better, same], `drawn at ${v}`);
  assert.match(explain(q, r, at(100)), /A flat line from 2005 would have been 50 away\. That is about the same, so this one does not count\.$/);
  assert.match(explain(q, r, at(100), false), /50 away\. That is about the same\.$/);
  assert.match(explain(q, r, at(50)), /away, so you saw the change coming\.$/);
  // WHO publishes no figure for "the middle African country". That is our own median, and the answer says so.
  assert.match(explain(q, r, at(50)), /^You said 50 for 2020\. WHO says 50, /);
  assert.match(explain(q, r, at(50), true, true), /^You said 50 for 2020\. By WHO’s figures the middle African country was at 50, /);
  assert.match(explain(q, r, at(140)), /away, so it was closer this time\.$/);
  // Nothing changed at all, and the reader drew just that.
  const still = toRound(q, line(2000, 2020, () => 30), 0), m = mark(q, still, straight(still, 30));
  assert.deepEqual([m.off, m.flat, m.better, m.same], [0, 0, false, true]);
});

test('The score counts wins and leaves out drawings about as good as a flat line', () => {
  const [win, lose, same] = [{ better: true, same: false }, { better: false, same: false }, { better: false, same: true }];
  assert.equal(score([]), 'Can you beat “nothing changes”?');
  assert.equal(score([win, lose, win]), 'You beat “nothing changes” on 2 of 3.');
  assert.equal(score([win, lose, same]), 'You beat “nothing changes” on 1 of 2. One more was about the same and does not count.');
  assert.equal(score([win, same, same]), 'You beat “nothing changes” on 1 of 1. Two more were about the same and do not count.');
  assert.equal(score([same]), 'That was about the same as “nothing changes”, so it does not count.');
  assert.equal(score([same, same]), 'Both were about the same as “nothing changes”, so they do not count.');
});

test('A small figure never reads as 0, and a change is said only where there is one', () => {
  const m = questions.find((x) => x.key === 'malaria_incidence'), pct = questions.find((x) => x.suffix === '%');
  assert.deepEqual([0, 0.004, 0.12, 0.8, 3.17, 41.6].map((v) => figure(m, v, 0)), ['0', 'under 0.01', '0.12', '0.8', '3.2', '42']);
  const from = (a, b, question = m) => since(question, toRound(question, line(2000, 2020, (y) => a + ((b - a) * (y - 2000)) / 20), 0));
  assert.equal(from(100, 60), '40% lower than in 2000');
  assert.equal(from(100, 160), '60% higher than in 2000');
  assert.equal(from(100, 97), 'about the same as in 2000');
  assert.equal(from(100, 0), '100% lower than in 2000');
  assert.equal(from(1000, 1), 'more than 99% lower than in 2000');
  assert.equal(from(0, 40), 'from 0 in 2000');
  assert.equal(from(20, 48, pct), 'from 20% in 2000');
});

test('A friend hears how far off the line was, and never the answer', () => {
  const m = (off, better = true) => ({ off, flat: 10, better, same: false, end: 1, real: 48, year: 2024, close: false, went: 'better', inRange: null });
  const by = (key) => questions.find((x) => x.key === key);
  assert.equal(challenge(by('under5_mortality'), m(30.2), 'Zambia'), 'How many children die before their fifth birthday? I drew my guess for Zambia. On average my line was 30 deaths per 1,000 births away from WHO’s figures. Can you come closer?');
  assert.match(challenge(by('mcv1'), m(1), 'the middle African country'), / my line was 1 point away /);
  assert.match(challenge(by('life_expectancy'), m(2.34), 'Kenya'), / 2\.3 years away /);
  for (const q of questions) assert.doesNotMatch(challenge(q, m(12), 'Mali'), /48|undefined|  /, q.key);
  // At the end the whole score goes along, but one or two answers are no score.
  assert.equal(challenge(by('mcv1'), m(3), 'Mali', [m(1), m(2), m(3, false)]), 'I drew what happened to health in Mali since 2000, and saw the change coming in 2 of 3 charts. How many will you see coming?');
  assert.match(challenge(by('mcv1'), m(3), 'Mali', [m(1, false), m(2, false), m(3, false)]), /did not see the change coming in any of 3 charts/);
  assert.match(challenge(by('mcv1'), m(3), 'Mali', [m(1)]), /^How many babies/);
});

test('No answer on the page is broken, for any country or question, whatever is drawn', () => {
  for (const x of questions) for (const [iso, s] of Object.entries(ind[x.key].series)) {
    const r = toRound(x, s, ind[x.key].decimals, ind[x.key].range?.[iso]);
    if (!r) continue;
    for (const v of [0, r.values[r.known - 1], r.top / 2, r.top]) {
      const says = explain(x, r, mark(x, r, straight(r, v)));
      assert.doesNotMatch(says, /NaN|undefined|Infinity|null|\b1 %|--/, `${x.key} ${iso}: ${says}`);
    }
  }
});
