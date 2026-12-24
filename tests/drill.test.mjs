/**
 * The fault drill. It runs with all tests before every publication: when a fault gets through, nothing is published.
 *
 * It tests our program, so it runs on a stored copy of our data (scripts/freeze-drill.mjs) and not on what a source
 * sent this morning. After every refresh the same drill runs once more on the new figures (scripts/run-drill.mjs). What
 * it finds there is shown on the page /sources/ and goes to the task force, and does not stop the publishing.
 *
 * Never delete a fault or loosen the gate to make this pass. When a fault gets through, the gate has a hole. When an
 * honest update is stopped, the gate has become too strict: replay the real updates (tests/gate-history.test.mjs) first.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { FAULTS, HONEST, OUTCOMES, blindSpots, drill, oneCountry } from '../scripts/lib/drill.mjs';
import { judgeIndicator } from '../scripts/lib/judge.mjs';
import { limitOf } from '../src/lib/atmost.ts';

const copies = { ...JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/drill.json.gz', import.meta.url))).toString('utf8')), limitOf };
const before = JSON.stringify(copies);
const result = drill(copies);

test('every fault is caught', () => {
  assert.deepEqual(result.faults.filter((f) => f.how === 'missed').map((f) => `${f.name}: ${f.why || 'it got through'}`), []);
  assert.equal(result.caught, FAULTS.length);
});

test('every honest update gets through', () => {
  assert.deepEqual(result.honest.filter((h) => !h.ok).map((h) => `${h.name}: ${h.why}`), []);
  assert.equal(result.passed, HONEST.length);
});

test('the drill works on copies and leaves ours alone', () => {
  assert.equal(JSON.stringify(copies), before);
});

test('a fault that does nothing, one that cannot be made and one that only waits are all counted as missed', () => {
  const m = (k) => k.measure('malaria_deaths');
  const faults = [
    { id: 'nothing', group: 'x', name: 'No fault at all', run: (k) => k.judge(m(k), m(k).series) },
    { id: 'broken', group: 'x', name: 'A fault that cannot be made', run: () => { throw new Error('no such measure'); } },
    { id: 'waits', group: 'x', all: true, name: 'A fault in all countries that is let in on the third day', run: () => ({ how: 'held', why: 'it waits' }) },
    { id: 'real', group: 'x', name: 'A real fault', run: (k) => k.judge(m(k), {}) },
  ];
  const r = drill(copies, { faults, honest: [{ id: 'h', name: 'An honest update that is stopped', run: () => ({ how: 'held', why: 'too strict' }) }] });
  assert.deepEqual(r.faults.map((f) => f.how), ['missed', 'missed', 'missed', 'refused']);
  assert.equal(r.caught, 1);
  assert.equal(r.passed, 0);
});

test('names are plain and each fault has its own', () => {
  const all = [...FAULTS, ...HONEST];
  assert.equal(new Set(all.map((f) => f.id)).size, all.length);
  assert.equal(new Set(all.map((f) => f.name)).size, all.length);
  for (const f of all) {
    assert.match(f.name, /^[A-Z“]/, f.name);
    assert.ok(f.name.length >= 12 && f.name.length <= 90, f.name);
    assert.doesNotMatch(f.name, /JSON|HTTP|status 200|null|NaN|schema|fingerprint|'|—/, f.name);
  }
  for (const f of result.faults) assert.ok(OUTCOMES[f.how], f.how);
});

test('what the drill cannot promise is worked out as well: slips that look like an outbreak', () => {
  const blind = blindSpots(copies);
  const keys = blind.map((b) => b.key);
  // Counts of an epidemic disease go from nothing to thousands in a year. Nobody can tell that from a slip by the figure alone.
  assert.ok(keys.includes('measles_cases'));
  // Yearly death rates do not.
  assert.ok(!keys.includes('under5_mortality'));
  assert.ok(!keys.includes('maternal_mortality'));
  assert.ok(blind.every((b) => b.noticed < b.of));
  // One country's figure at a tenth of what it should be is nearly always noticed, at half of it in about every second case.
  const [tenth, half] = [0.1, 0.5].map((t) => oneCountry(copies, t));
  assert.ok(tenth.of > 900 && tenth.noticed / tenth.of > 0.85, `${tenth.noticed} of ${tenth.of}`);
  assert.ok(half.noticed / half.of > 0.4 && half.noticed / half.of < 0.7, `${half.noticed} of ${half.of}`);
});

// What the review of 24 December 2026 found: on some days the drill called a fault missed although nothing was wrong. A
// notice that is two years old leaves the list by itself, and the drill wanted to see it kept.
test('the drill gives the same answer on every day of the year', () => {
  const plus = (d, n) => new Date(Date.parse(d) + n * 86_400_000).toISOString().slice(0, 10);
  const faults = FAULTS.filter((f) => f.id.startsWith('notice'));
  assert.ok(faults.length >= 7);
  for (let k = 0; k < 60; k++) {
    // As if every notice had come out k days earlier. The last ones then reach two years, one after the other.
    const earlier = (l) => l.map((s) => ({ ...s, date: plus(s.date, -k) }));
    const r = drill({ ...copies, signals: { ...copies.signals, items: earlier(copies.signals.items), wider: earlier(copies.signals.wider) } }, { faults, honest: [] });
    assert.deepEqual(r.faults.filter((f) => f.how === 'missed').map((f) => f.name), [], `${k} days earlier`);
  }
});

// What the audit of 23 December 2026 found: the gate looked at the newest figure of each country only when a year had
// been added, and it accepted anything at all on the third day.
test('no fault that hits all countries is let in by waiting', () => {
  const m = copies.indicators.indicators.wash_mortality;
  const wrong = { ...m, series: Object.fromEntries(Object.entries(m.series).map(([i, s]) => [i, s.map(([y, v]) => [y, +(v * 3.1).toFixed(2)])])) };
  let held;
  for (let k = 0; k < 40; k++) {
    const v = judgeIndicator(m, wrong, { today: new Date(Date.parse('2026-12-23') + k * 86_400_000).toISOString().slice(0, 10), held });
    assert.notEqual(v.action, 'accept');
    held = v.held;
  }
});
