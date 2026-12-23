// Who stands beside a country on its profile. The list of borders has its own test (borders.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { besideOf, kmBetween } from '../src/lib/neighbours.ts';
import { neighbours } from '../src/lib/borders.ts';

const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url)));
const countries = read('../src/data/countries.json');
const land = Object.fromEntries(countries.map((c) => [c.iso3, [...neighbours(c.iso3)]]));

test('a country stands beside its largest neighbours, and an island beside the nearest countries of its region', () => {
  const people = { TZA: 70, COD: 113, AGO: 39, MWI: 22, MOZ: 35, ZWE: 17, BWA: 3, NAM: 3 };
  assert.deepEqual(besideOf('ZMB', land, countries, (i) => people[i] ?? 0), { isos: ['COD', 'TZA', 'AGO'], by: 'land', total: 8 });
  assert.deepEqual(besideOf('GMB', land, countries, () => 1), { isos: ['SEN'], by: 'land', total: 1 });
  const cv = besideOf('CPV', land, countries, () => 1);
  assert.deepEqual([cv.isos[0], cv.by, cv.isos.length], ['SEN', 'near', 3]);
  const km = kmBetween({ lat: 0, lon: 0 }, { lat: 0, lon: 90 });
  assert.ok(Math.abs(km - 10007.5) < 1);
});
