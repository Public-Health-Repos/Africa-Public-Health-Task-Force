/** The home page quotes the nightly check: how many figures, for how many measures, and when. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rereadOf } from '../src/lib/reread.ts';

const check = { level: 'ok', title: '8,755 figures read again from WHO, and all match', detail: "Tonight's share: 8 of 48 indicators, read with separate code from the daily refresh. Every indicator is checked this way every six days.", fullAt: '2026-12-22T22:20:00Z' };
const review = (over = {}) => ({ checkedAt: '2026-12-23T10:47:00Z', checks: [{ level: 'note', title: 'x', detail: '' }, { ...check, ...over }] });

test('the numbers come from the record of the check', () => {
  assert.deepEqual(rereadOf(review(), '2026-12-23T11:00:00Z'), { figures: '8,755', measures: 8, of: 48, days: 'six', when: 'last night', exact: false });
});

test('an older check gets its date', () => {
  assert.equal(rereadOf(review(), '2026-12-24T22:00:00Z').when, 'last night');
  assert.equal(rereadOf(review(), '2026-12-24T22:30:00Z').when, 'on 22 Dec 2026');
});

test('nothing is said when figures did not match, or when none were read', () => {
  assert.equal(rereadOf(review({ level: 'flag', title: '3 of 8,755 figures read again tonight do not match WHO' }), '2026-12-23T11:00:00Z'), null);
  assert.equal(rereadOf({ checkedAt: '2026-12-23T10:47:00Z', checks: [] }, '2026-12-23T11:00:00Z'), null);
});

test('the script that writes the record still uses these words', () => {
  const line = readFileSync(new URL('../scripts/review-sources.mjs', import.meta.url), 'utf8').match(/else if \(same\) add\('Cross-checks', 'ok', `(.+?)`, `(.+?)`\);/);
  assert.ok(line, 'the line in scripts/review-sources.mjs has changed: check src/lib/reread.ts');
  const fill = (s) => s.replace(/\$\{n\(same\)\}/, '8,755').replace(/\$\{tonight\.length\}/, '8').replace(/\$\{INDICATORS\.length\}/, '48');
  const r = rereadOf(review({ title: fill(line[1]), detail: fill(line[2]) }), '2026-12-23T11:00:00Z');
  // A record from before 24 December 2026 does not say "to the last digit", and the home page must not either.
  assert.deepEqual([r?.figures, r?.measures, r?.of, r?.days, r?.exact], ['8,755', 8, 48, 'six', true]);
});
