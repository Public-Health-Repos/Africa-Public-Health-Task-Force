// The map of each country and the list of its provinces, counties or districts. Both files are made by scripts/build-geo.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const json = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const lists = json('src/data/areas.json');
const maps = Object.fromEntries(Object.keys(lists).map((iso) => [iso, json(`public/geo/${iso.toLowerCase()}.json`)]));

test('every country has a map, and every map belongs to a country', () => {
  assert.deepEqual(Object.keys(lists).sort(), json('src/data/countries.json').map((c) => c.iso3).sort());
  assert.deepEqual(readdirSync(new URL('../public/geo/', import.meta.url)).sort(), Object.keys(lists).map((iso) => `${iso.toLowerCase()}.json`).sort());
});

test('the map and the list name the same areas, and thank the same source', () => {
  for (const [iso, list] of Object.entries(lists)) {
    const short = (l) => l.map((a) => [a.id, a.name, a.type]).sort((x, y) => (x[0] < y[0] ? -1 : 1));
    assert.deepEqual(short(maps[iso].areas), short(list.areas), iso);
    assert.equal(maps[iso].credit, list.credit, iso);
  }
});

test('no two areas of a country have the same name', () => {
  // In Mozambique and Malawi a city once had the name of the province or district around it, so nobody could tell them apart.
  for (const [iso, map] of Object.entries(maps)) for (const by of ['id', 'name']) {
    const all = map.areas.map((a) => a[by]);
    assert.deepEqual(all.filter((x, i) => all.indexOf(x) !== i), [], `${iso} ${by}`);
  }
});

test('every area has an outline and a size, and its name stands in the middle of it', () => {
  for (const [iso, map] of Object.entries(maps)) for (const a of map.areas) {
    assert.match(a.d, /^M[-\d.]/, `${iso} ${a.id}`);
    assert.ok(a.km2 > 0, `${iso} ${a.id}`);
    assert.ok(a.c[0] >= a.box[0] && a.c[0] <= a.box[2] && a.c[1] >= a.box[1] && a.c[1] <= a.box[3], `${iso} ${a.id}`);
  }
});
