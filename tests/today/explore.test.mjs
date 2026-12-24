/**
 * How WHO writes its smallest and highest figures today: "<100", ">98". The pages keep WHO's own sign for every figure, and
 * put these at the end of a list, because hardly anything exact is ever published beyond them. If WHO starts to do that, or
 * prints signs in another measure, a person should look at the words on the pages. It never stops the publishing: the pages
 * themselves can cope, and tests/explore.test.mjs checks that they do.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bare, limitOf } from '../../src/lib/atmost.ts';
import { allForPages } from '../../src/lib/figures.ts';

const indicators = allForPages(JSON.parse(readFileSync(new URL('../../src/data/generated/indicators.json', import.meta.url), 'utf8')).indicators);

test('a limit is still the end of its list, and the same four measures have them', () => {
  const have = [];
  for (const [key, m] of Object.entries(indicators)) {
    const points = [m.series, m.bySex?.F, m.bySex?.M].filter(Boolean).flatMap((s) => Object.values(s).flat().map(([, v]) => v));
    const limits = points.filter((v) => limitOf(v));
    if (!limits.length) continue;
    have.push(key);
    const exact = points.filter((v) => !limitOf(v)), under = limits.filter((v) => limitOf(v) === 'under').map(bare), over = limits.filter((v) => limitOf(v) === 'over').map(bare);
    if (under.length) assert.deepEqual([...new Set(exact.filter((v) => v < Math.min(...under)))], [], `${key}: exact figures below the lowest limit, ${Math.min(...under)}`);
    if (over.length) assert.deepEqual([...new Set(exact.filter((v) => v > Math.max(...over)))], [], `${key}: exact figures above the highest limit, ${Math.max(...over)}`);
  }
  assert.deepEqual(have.sort(), ['art_coverage', 'hiv_deaths', 'hiv_incidence', 'hiv_prevalence']);
});
