// Colour classes on the maps.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { classes, keyLabels, keySteps } from '../src/lib/breaks.ts';
import { allForPages } from '../src/lib/figures.ts';

const indicators = allForPages(JSON.parse(fs.readFileSync(new URL('../src/data/generated/indicators.json', import.meta.url))).indicators);
const latest = (key) => Object.values(indicators[key].series).map((s) => s.at(-1)[1]);
const isCount = (key) => /^(reported cases|estimated deaths|people)$/.test(indicators[key].unit);
const fmt = (v, d) => v.toFixed(d);

test('zero has its own class when many countries report none', () => {
  const c = classes([...Array(20).fill(0), 1, 3, 5, 8, 40, 90, 200, 300, 15273, 14, 186, 60], true);
  assert.equal(c.floor, true);
  assert.deepEqual(keyLabels(c, fmt).slice(0, 2), ['0', '1 to 9']);
  assert.equal(c.step(0), 1);
  assert.ok(c.step(1) > 1);
  assert.equal(c.step(15273), 5);
  assert.notEqual(c.step(15273), c.step(300));
});
test('on every measure the classes rise, every value has a class, and the key matches', () => {
  for (const key of Object.keys(indicators)) {
    const v = latest(key);
    const c = classes(v, isCount(key));
    assert.ok(c.breaks.every((b, i, a) => i === 0 || b > a[i - 1]), key);
    const steps = [...v].sort((a, b) => a - b).map(c.step);
    assert.ok(steps.every((s, i) => s >= 1 && s <= 5 && (i === 0 || s >= steps[i - 1])), key);
    assert.equal(keyLabels(c, fmt).length, keySteps(c).length, key);
    assert.deepEqual([...new Set(steps)].sort(), keySteps(c), `${key} has a class with no country in it`);
    // One colour is right only when every country has the same figure, for example none with yellow fever.
    assert.ok(new Set(steps).size > 1 || new Set(v).size === 1, `${key} would be one colour`);
    assert.ok(v.includes(c.max) && c.step(c.max) === 5 || c.breaks.length < 4, key);
  }
});
test('a figure too small for two decimals is not written as nothing', () => {
  const labels = keyLabels(classes([0.001, 0.002, 0.004, 0.2, 0.4, 0.9, 1.4, 2.2, 3.1, 4]), fmt);
  assert.ok(labels.every((l) => !/^0\.0+( to|$)/.test(l)), labels.join(' | '));
});
test('few or equal values do not break it', () => {
  assert.deepEqual(classes([]).breaks, []);
  assert.deepEqual(classes([4, 4, 4]).breaks, []);
  assert.equal(classes([4, 4, 4]).step(4), 3);
  assert.equal(keyLabels(classes([4, 4]), fmt)[0], '4');
});
