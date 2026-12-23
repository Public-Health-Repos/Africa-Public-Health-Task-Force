// The list of land borders behind "Beside its neighbours", checked against the borders of the map data.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { besideOf, kmBetween } from '../src/lib/neighbours.ts';

const require = createRequire(import.meta.url);
const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url)));
const { land } = read('../src/data/neighbours.json');
const countries = read('../src/data/countries.json');

test('all 54 countries are listed, and every border is listed on both sides', () => {
  assert.deepEqual(Object.keys(land), countries.map((c) => c.iso3).sort());
  for (const [a, bs] of Object.entries(land)) {
    assert.equal(new Set(bs).size, bs.length, a);
    for (const b of bs) { assert.notEqual(a, b); assert.ok(land[b]?.includes(a), `${a} lists ${b}, but not the other way round`); }
  }
  assert.deepEqual(Object.keys(land).filter((k) => !land[k].length), ['COM', 'CPV', 'MDG', 'MUS', 'STP', 'SYC']);
  assert.equal(Object.values(land).flat().length, 210);
});
test('the list agrees with the borders in the map data', () => {
  const { neighbors } = require('topojson-client');
  const world = require('world-atlas/countries-10m.json');
  const shapes = world.objects.countries.geometries;
  const byNum = new Map(countries.map((c) => [String(c.num).padStart(3, '0'), c.iso3]));
  const iso = (g) => byNum.get(String(g.id).padStart(3, '0')) ?? (g.properties.name === 'Somaliland' ? 'SOM' : null);
  const onMap = new Set();
  neighbors(shapes).forEach((list, i) => { for (const j of list) { const [a, b] = [iso(shapes[i]), iso(shapes[j])]; if (a && b && a !== b) onMap.add(`${a}-${b}`); } });
  const mine = new Set(Object.entries(land).flatMap(([a, bs]) => bs.map((b) => `${a}-${b}`)));
  assert.deepEqual([...onMap].filter((p) => !mine.has(p)), []);
  // Botswana and Zambia meet for about 150 metres at Kazungula, too short for the map.
  assert.deepEqual([...mine].filter((p) => !onMap.has(p)).sort(), ['BWA-ZMB', 'ZMB-BWA']);
});
test('a country stands beside its largest neighbours, and an island beside the nearest countries of its region', () => {
  const people = { TZA: 70, COD: 113, AGO: 39, MWI: 22, MOZ: 35, ZWE: 17, BWA: 3, NAM: 3 };
  assert.deepEqual(besideOf('ZMB', land, countries, (i) => people[i] ?? 0), { isos: ['COD', 'TZA', 'AGO'], by: 'land', total: 8 });
  assert.deepEqual(besideOf('GMB', land, countries, () => 1), { isos: ['SEN'], by: 'land', total: 1 });
  const cv = besideOf('CPV', land, countries, () => 1);
  assert.deepEqual([cv.isos[0], cv.by, cv.isos.length], ['SEN', 'near', 3]);
  const km = kmBetween({ lat: 0, lon: 0 }, { lat: 0, lon: 90 });
  assert.ok(Math.abs(km - 10007.5) < 1);
});
