import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filled } from '../src/lib/filled.ts';

test('a field left empty in the editor counts as not given', () => {
  assert.deepEqual(filled({ title: 'A', updated: '', page: '  ', url: null, file: undefined }), { title: 'A' });
});
test('answers that look empty stay: no, zero, and a date', () => {
  const day = new Date('2026-12-23');
  assert.deepEqual(filled({ consent: false, order: 0, date: day }), { consent: false, order: 0, date: day });
});
test('an empty row in a list goes, a full one stays', () => {
  assert.deepEqual(filled({ authors: ['moses-chisunka', ''], links: [{ label: '', url: '' }, { label: 'Paper', url: 'https://doi.org/x', note: '' }] }), { authors: ['moses-chisunka'], links: [{ label: 'Paper', url: 'https://doi.org/x' }] });
});
test('a list with nothing in it stays a list', () => {
  assert.deepEqual(filled({ countries: [], areas: [''] }), { countries: [], areas: [] });
});
