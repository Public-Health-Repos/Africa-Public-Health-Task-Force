// How a figure is written, on every page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fmtCompact, fmtNum } from '../src/lib/format.ts';

test('a figure that does not exist has one name on the whole site', () => {
  for (const v of [null, undefined, NaN]) for (const f of [fmtNum, fmtCompact]) assert.equal(f(v), 'No figure');
});

test('a zero is a figure', () => {
  assert.equal(fmtNum(0), '0');
  assert.equal(fmtNum(0, 1), '0.0');
  assert.equal(fmtCompact(0), '0');
});
