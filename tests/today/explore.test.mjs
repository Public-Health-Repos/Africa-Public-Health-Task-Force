/**
 * How WHO writes its smallest figures today. The pages say "under 500" and "0.1 or less", and put all of these last,
 * because nothing exact is ever published below them. If WHO starts to do that, or gives limits for another measure,
 * a person should look at src/lib/atmost.ts and at the words on the pages. It never stops the publishing: the pages
 * themselves can cope, and tests/explore.test.mjs checks that they do.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { limitOf } from '../../src/lib/atmost.ts';

const { indicators } = JSON.parse(readFileSync(new URL('../../src/data/generated/indicators.json', import.meta.url), 'utf8'));

test('a limit is still the end of its list, and the same four measures have them', () => {
  const have = [];
  for (const [key, m] of Object.entries(indicators)) {
    const points = [m.series, m.bySex?.F, m.bySex?.M].filter(Boolean).flatMap((s) => Object.values(s).flat().map(([, v]) => v));
    const limits = [...new Set(points)].filter((v) => limitOf(key, v));
    if (!limits.length) continue;
    have.push(key);
    const over = limits.filter((v) => limitOf(key, v) === 'over'), under = limits.filter((v) => limitOf(key, v) !== 'over');
    if (under.length) assert.deepEqual([...new Set(points)].filter((v) => v < Math.max(...under) && !under.includes(v)), [], `${key}: exact figures below ${Math.max(...under)}`);
    if (over.length) assert.deepEqual([...new Set(points)].filter((v) => v > Math.min(...over)), [], `${key}: figures above ${Math.min(...over)}`);
  }
  assert.deepEqual(have.sort(), ['art_coverage', 'hiv_deaths', 'hiv_incidence', 'hiv_prevalence']);
});
