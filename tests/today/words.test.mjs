/**
 * Do our own words still fit what the sources sent today? A source can add a measure's range or a new score
 * without doing anything wrong, so a failure here never stops the publishing (see deploy.yml): it tells a person
 * which words to add. Rules that must always hold are in the folder above and do stop it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rangeLevels } from '../../src/lib/levels.ts';
import { areaName } from '../../src/lib/readiness.ts';

const read = (f) => JSON.parse(readFileSync(new URL(`../../src/data/generated/${f}`, import.meta.url), 'utf8'));

test('every measure with a published range has a level in src/lib/levels.ts, and no level is left over', () => {
  const { indicators } = read('indicators.json');
  const withRange = Object.keys(indicators).filter((k) => Object.keys(indicators[k].range ?? {}).length);
  assert.deepEqual(withRange.filter((k) => !rangeLevels[k]), [], 'a range without a level');
  assert.deepEqual(Object.keys(rangeLevels).filter((k) => !withRange.includes(k)), [], 'a level without a range');
});
test('every area of the readiness score has a name for sentences in src/lib/readiness.ts', () => {
  assert.deepEqual(Object.keys(areaName), Object.keys(read('ihr.json').capacities));
});
