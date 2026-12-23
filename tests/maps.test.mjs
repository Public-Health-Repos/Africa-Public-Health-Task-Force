// What every map promises: a script finds it, and "no data" never looks like a figure.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (path) => fs.readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');
const css = read('styles/global.css');
/** The part of brightness that the eye compares, as WCAG defines it. */
const light = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);

test('the map is the first drawing in its box, because page scripts take the first one', () => {
  const page = read('components/AfricaMap.astro');
  const box = page.slice(page.indexOf('<div class={`map '));
  assert.ok(box.indexOf('<svg ') > 0);
  assert.ok(box.indexOf('<MapHatch') > box.indexOf('</svg>'), 'the stripes for "no data" must come after the map');
});

test('a country without a figure is striped, on the map and in the key', () => {
  assert.match(css, /\.map \.q0 \{[^}]*url\(#nodata\)/);
  assert.match(css, /\.legend i\.q0 \{[^}]*repeating-linear-gradient\([^}]*--nodata-line/);
});

test('the stripes can be seen on a light screen, on a dark one and on paper', () => {
  const pairs = [...css.matchAll(/--nodata: (#[0-9a-f]{6}); --nodata-line: (#[0-9a-f]{6})/g)].map(([, a, b]) => contrast(a, b));
  assert.ok(pairs.length >= 3, `found ${pairs.length} pairs of colours`);
  for (const c of pairs) assert.ok(c > 1.8, `the two greys differ by only ${c.toFixed(2)} to 1`);
});
