// The self-assessed readiness scores: ties in the weakest area, and changes in points.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { areaName, areasAt, points, pointsInWords } from '../src/lib/readiness.ts';

const ihr = JSON.parse(fs.readFileSync(new URL('../src/data/generated/ihr.json', import.meta.url)));

test('every area of the self-assessment has a name for sentences', () => {
  assert.deepEqual(Object.keys(areaName), Object.keys(ihr.capacities));
});
test('areas that share the lowest score are all named', () => {
  const s = [{ id: 'C01', value: 40 }, { id: 'C02', value: 60 }, { id: 'C03', value: 40 }, { id: 'C04', value: 80 }];
  assert.deepEqual(areasAt(s, 'low'), { value: 40, ids: ['C01', 'C03'] });
  assert.deepEqual(areasAt(s, 'high'), { value: 80, ids: ['C04'] });
});
test('a change between two scores is a number of points', () => {
  assert.deepEqual([points(56, 69), points(56, 54), points(56, 56)], ['+13', '−2', '0']);
  assert.deepEqual([pointsInWords(56, 69), pointsInWords(56, 55), pointsInWords(56, 56)], ['13 points more', '1 point less', 'the same']);
});
