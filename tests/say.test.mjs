// Numbers and lists as they are said in a sentence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { amount, article, cell, figure, fill, listed, ordinal, rounded, tiny } from '../src/lib/say.ts';

test('large numbers are said in words, estimates to three figures, counts in full', () => {
  assert.equal(amount(2_617_345), '2.6 million');
  assert.equal(amount(529_020_855), '529 million');
  assert.equal(amount(1_250_000_000), '1.25 billion');
  assert.equal(amount(1_000_000), '1 million');
  assert.equal(amount(999_600, true), '1 million');
  assert.equal(amount(619_462, true), '619,000');
  assert.equal(amount(189_102), '189,102');
  assert.equal(amount(437, true), '437');
  assert.equal(amount(0), '0');
});
test('a figure above zero is never written as zero', () => {
  assert.equal(figure(0, 1), '0');
  // It keeps the second decimal that tells it from nothing: 0.04, not "less than 0.1".
  assert.deepEqual([figure(0.04, 1), cell(0.04, 1), cell(0.04, 1, 0)], ['0.04', '0.04', '0.04']);
  assert.equal(figure(0.004, 1), 'less than 0.01');
  assert.equal(figure(0.3), 'less than 1');
  assert.equal(cell(0.004, 2), '<0.01');
  assert.equal(cell(0, 2), '0');
  assert.equal(figure(8, 1), '8');
  assert.deepEqual([8, 7.96].map((v) => cell(v, 1)), ['8', '8.0'], 'a zero at the end only where it was rounded to');
  assert.equal(figure(1234.5, 1), '1,234.5');
  assert.equal(tiny(0.05, 1), false);
});
test('a difference between two printed figures is worked out from the printed figures', () => {
  // 24.65 prints as 24.7, although it is stored as a little less than 24.65.
  assert.equal(rounded(24.65, 1), 24.7);
  assert.equal(figure(24.65, 1), '24.7');
  assert.equal(rounded(1234567.8), 1234568);
});
test('places, lists and articles', () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 54, 101, 111].map(ordinal), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '54th', '101st', '111th']);
  assert.equal(listed(['Kenya']), 'Kenya');
  assert.equal(listed(['Kenya', 'Mali']), 'Kenya and Mali');
  assert.equal(listed(['Kenya', 'Mali', 'Chad']), 'Kenya, Mali and Chad');
  assert.deepEqual(['8', '11', '18.8', '80', '110', '1.8', '21'].map(article), ['an', 'an', 'an', 'an', 'a', 'a', 'a']);
});
test('a sentence takes the word that fits its number', () => {
  const t = 'there {was|were} {v} new {case|cases}';
  assert.equal(fill(t, { v: '1' }), 'there was 1 new case');
  assert.equal(fill(t, { v: '0.3' }), 'there were 0.3 new cases');
  assert.equal(fill('had {a} {v}% chance', { v: '8.4' }), 'had an 8.4% chance');
});
