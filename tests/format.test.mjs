// How a figure is written, on every page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { decimalsIn, fmtCompact, fmtNum } from '../src/lib/format.ts';

test('a figure that does not exist has one name on the whole site', () => {
  for (const v of [null, undefined, NaN]) for (const f of [fmtNum, fmtCompact]) assert.equal(f(v), 'No figure');
});

test('a zero is a figure', () => {
  assert.equal(fmtNum(0), '0');
  assert.equal(fmtNum(0, 1), '0');
  assert.equal(fmtCompact(0), '0');
});

test('a figure is printed with the decimals that its publisher gives it', () => {
  // WHO gives 44 deaths from tuberculosis for every 100,000 people in Angola. "44.0" would look more exact than that.
  assert.deepEqual([44, 3.1, 0.1, 1234].map((v) => fmtNum(v, 2)), ['44', '3.1', '0.1', '1,234']);
  // Something was rounded away here, and the zero says so.
  assert.deepEqual([[43.96, 1], [1.404, 2], [2.04, 1]].map(([v, d]) => fmtNum(v, d)), ['44.0', '1.40', '2.0']);
  assert.deepEqual([44, 3.25, 0.1, 37.349999999999994, 1e-9].map(decimalsIn), [0, 2, 1, 2, 0]);
});
