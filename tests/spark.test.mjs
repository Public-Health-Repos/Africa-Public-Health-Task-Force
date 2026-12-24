/** The small trend lines. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sparkPath } from '../src/lib/spark.ts';
import { signed } from '../src/lib/atmost.ts';
import { allForPages } from '../src/lib/figures.ts';

const heights = (d) => [...d.matchAll(/[ML][\d.]+ ([\d.]+)/g)].map((m) => +m[1]);

test('from “<0.1” to a plain 0.1 the line stays level: WHO’s figure has not moved in a way that anyone could draw', () => {
  const few = signed(0.1, '<');
  // Libya, Tunisia and Sudan: limits for years, and then a plain 0.1.
  const h = heights(sparkPath([[2010, few], [2011, few], [2012, 0.1], [2025, 0.1]]));
  assert.equal(new Set(h).size, 1, h.join());
  // A real change is drawn from top to bottom.
  const down = heights(sparkPath([[2010, 0.4], [2015, 0.2], [2025, few]]));
  assert.ok(down[0] < down[1] && down[1] < down[2], down.join());
});

test('no measure has a country whose line leaps although all its figures are printed the same', () => {
  const all = allForPages(JSON.parse(readFileSync(new URL('../src/data/generated/indicators.json', import.meta.url))).indicators);
  let limits = 0;
  for (const m of Object.values(all)) for (const [iso, s] of Object.entries(m.series)) {
    const numbers = s.map(([, v]) => Number(v.toPrecision(6)));
    if (s.length > 2 && new Set(numbers).size === 1) { limits++; assert.equal(new Set(heights(sparkPath(s))).size, 1, `${m.key} ${iso}`); }
  }
  assert.ok(limits > 0);
});

test('a line breaks where the method changed, and starts from zero when asked', () => {
  const s = [[2010, 5], [2015, 6], [2020, 9]];
  assert.equal((sparkPath(s, 120, 30, 2015).match(/M/g) ?? []).length, 2);
  assert.notEqual(heights(sparkPath(s))[0], heights(sparkPath(s, 120, 30, undefined, true))[0]);
  assert.equal(sparkPath([[2020, 1]]), '');
});
