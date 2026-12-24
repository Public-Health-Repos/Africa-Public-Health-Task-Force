/** The gate on what really happened: ten years of honest updates, and the one wrong update this site published. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { replay, updatesIn } from '../scripts/lib/replay.mjs';
import { judgeIndicator } from '../scripts/lib/judge.mjs';
import { compareSeries, HOLD_DAYS } from '../scripts/lib/gate.mjs';

const fixture = (f) => readFileSync(new URL(`./fixtures/${f}`, import.meta.url));
const updates = updatesIn(fixture('editions.json.gz'));
const day = (k) => new Date(Date.parse('2026-12-09') + k * 86_400_000).toISOString().slice(0, 10);

test('ten years of real updates get through: none is refused and two in three are used the same day', () => {
  const r = replay(updates);
  assert.equal(r.total, 282);
  assert.equal(r.measures, 41);
  assert.deepEqual(r.refused, []);
  // The price of seeing a figure that is only twice too high in one country: a third of the real updates wait three days.
  assert.ok(r.atOnce.length / r.total > 0.63, `${r.atOnce.length} of ${r.total} at once`);
  // The updates that a person would have had to look at. Every one of them came with a new method or a cut in
  // the years. When a change to the gate makes this list longer or shorter, look at the figures before you change it.
  assert.deepEqual(r.person.map((u) => `${u.key} ${u.month}`).sort(), ['alcohol 2023-12', 'diabetes 2021-12', 'suicide 2017-12', 'suicide 2018-11', 'suicide 2021-12', 'tobacco 2022-12']);
});

test('the same real updates are stopped when all of their figures are ten times too high', () => {
  for (const u of updates) {
    const wrong = Object.fromEntries(Object.entries(u.after).map(([i, s]) => [i, s.map(([y, v]) => [y, v * 10])]));
    const v = compareSeries(u.before, wrong, { key: u.key, unit: u.unit, kind: u.kind });
    assert.ok(v.refuse.length || v.person?.length, `${u.key} ${u.month}`);
  }
});

// Deaths from unsafe water, December 2026: about three times too high in nearly every country, for eight days.
const { versions } = JSON.parse(fixture('unsafe-water.json'));
const version = (what) => ({ key: 'wash_mortality', code: 'SDGWSHBOD', unit: 'deaths per 100,000 population', kind: 'estimate', ...versions.find((v) => v.what === what) });

test('the wrong figures for unsafe water never reach the site, however often the source repeats them', () => {
  const [before, wrong] = [version('before'), version('wrong')];
  assert.equal(before.series.ZMB.at(-1)[1], 35.8);
  assert.equal(wrong.series.ZMB.at(-1)[1], 87.22);
  let held;
  for (let k = 0; k < 30; k++) {
    const r = judgeIndicator(before, wrong, { today: day(k), held });
    assert.equal(r.action, 'hold', day(k));
    assert.equal(r.held.person, true);
    held = r.held;
  }
  assert.equal(held.days.length, 30);
});

test('the corrected figures do get in, by themselves, when the source repeats them on three days', () => {
  const [before, corrected] = [version('before'), version('corrected')];
  let held;
  for (let k = 0; k < HOLD_DAYS; k++) {
    const r = judgeIndicator(before, corrected, { today: day(k), held });
    assert.equal(r.action, k < HOLD_DAYS - 1 ? 'hold' : 'accept', day(k));
    held = r.held;
  }
});
