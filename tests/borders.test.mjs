/** The list of countries that touch, compared with the outlines on our own map. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { neighbours } from '../src/lib/borders.ts';

const read = (f) => JSON.parse(readFileSync(new URL(`../src/data/${f}`, import.meta.url), 'utf8'));
const isos = read('countries.json').map((c) => c.iso3);

test('a border has two sides, and both are on the list', () => {
  for (const a of isos) {
    assert.deepEqual([...neighbours(a)], [...new Set(neighbours(a))].sort(), `${a}: in order, each once`);
    for (const b of neighbours(a)) assert.ok(isos.includes(b) && b !== a && neighbours(b).includes(a), `${a} ${b}`);
  }
  assert.equal(isos.flatMap((a) => neighbours(a)).length / 2, 105);
});

test('islands touch nobody, everyone else touches someone', () => {
  assert.deepEqual(isos.filter((a) => !neighbours(a).length).sort(), ['COM', 'CPV', 'MDG', 'MUS', 'STP', 'SYC']);
});

test('the outlines on the map agree', () => {
  const points = new Map();
  for (const s of read('atlas-base.json').shapes) points.set(s.iso3, [...(points.get(s.iso3) ?? []), ...[...s.d.matchAll(/[ML]([\d.]+),([\d.]+)/g)].map((m) => `${Math.round(m[1] * 5)},${Math.round(m[2] * 5)}`)]);
  const same = (a, b) => { const p = new Set(points.get(a)); return new Set((points.get(b) ?? []).filter((x) => p.has(x))).size; };
  const drawn = isos.filter((i) => points.has(i));
  assert.ok(drawn.length >= 48);
  for (const a of drawn) for (const b of drawn) if (a < b) {
    const n = same(a, b), says = neighbours(a).includes(b);
    // Four countries nearly meet in one point on the Zambezi. Zambia and Botswana share a few hundred metres there, Namibia and Zimbabwe none.
    if (says) assert.ok(n >= 1, `${a} and ${b} are on the list, but their outlines do not touch`);
    else assert.ok(n <= 1, `${a} and ${b} touch on the map in ${n} points, but are not on the list`);
  }
});
