// Checks on today's survey file that a new survey, or a person who takes one out, may break. They warn and never stop publishing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { strangeNames } from '../../scripts/lib/doubts.mjs';

const json = (p) => JSON.parse(readFileSync(new URL(`../../src/data/${p}`, import.meta.url), 'utf8'));
const { countries } = json('generated/subnational.json');
const looked = json('surveys-checked.json');

test('no survey that a person has taken out is still in the file', () => {
  const out = new Set(looked.filter((s) => !s.keep).map((s) => s.survey));
  for (const [iso, c] of Object.entries(countries)) for (const id of Object.keys(c.surveys)) assert.ok(!out.has(id), `${iso} ${id}: run npm run data -- subnational`);
});

test('the regions of every survey look like themselves in the other surveys of the country', () => {
  const fine = new Set(looked.filter((s) => s.keep).map((s) => s.survey));
  for (const [iso, c] of Object.entries(countries)) assert.deepEqual(strangeNames(c.measures, c.surveys).filter((s) => !fine.has(s.survey)), [], iso);
});

test('the months of every survey are known, so that seasons can be compared', () => {
  for (const [iso, c] of Object.entries(countries)) for (const [id, s] of Object.entries(c.surveys)) assert.ok(s.from && s.to && s.from <= s.to, `${iso} ${id}`);
});
