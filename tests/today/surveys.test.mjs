// Checks on today's survey file that a new survey, or a person who takes one out, may break. They warn and never stop publishing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { strangeNames } from '../../scripts/lib/doubts.mjs';
import { OLDEST, regionId, resultOf } from '../../src/lib/survey.ts';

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

test('every region in our list of partly visited ones is in the survey that it names', () => {
  for (const s of json('surveys-partly.json').part) {
    const c = countries[s.iso];
    assert.ok(c?.surveys[s.survey], `${s.survey} is no longer in the file: take it out of surveys-partly.json, or find out why it went`);
    const own = new Set(Object.values(c.measures).flat().filter((r) => r.survey === s.survey).flatMap((r) => r.rows.map((x) => regionId({ name: x[0], area: x[2] ?? null }))));
    assert.deepEqual(Object.keys(s.left).filter((id) => !own.has(id)), [], s.survey);
  }
});

test('a person has looked whether each survey that we use could visit every region', () => {
  const { part, named, all, unknown } = json('surveys-partly.json');
  const looked = new Set([...part.map((s) => s.survey), ...named, ...all, ...unknown]);
  const { catalogue } = json('generated/subnational.json');
  const used = new Set();
  for (const [iso, c] of Object.entries(countries)) for (const m of catalogue) {
    const runs = c.measures[m.key] ?? [];
    if (!runs.length || c.surveys[runs[0].survey].year < OLDEST) continue;
    const r = resultOf(m, runs, c.surveys, { iso, inside: c.inside, alone: c.alone, partly: Object.fromEntries(part.map((s) => [s.survey, s.left])) });
    for (const id of [r.survey, r.before]) if (id) used.add(id);
  }
  assert.deepEqual([...used].filter((id) => !looked.has(id)), [], 'read what the report says about places that were not visited, and add the survey to src/data/surveys-partly.json');
});

test('the months of every survey are known, so that seasons can be compared', () => {
  for (const [iso, c] of Object.entries(countries)) for (const [id, s] of Object.entries(c.surveys)) assert.ok(s.from && s.to && s.from <= s.to, `${iso} ${id}`);
});
