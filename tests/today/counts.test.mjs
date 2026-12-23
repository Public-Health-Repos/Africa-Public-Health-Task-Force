/**
 * WHO's running totals, on today's notices. WHO is free to write its summaries in another way, and then our reader finds
 * no total any more. Nothing on the site becomes wrong, but the chart stops. A person should look at the new wording
 * (readCount in scripts/lib/parse.mjs).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { groupNotices } from '../../src/lib/events.ts';
import { running } from '../../src/lib/counts.ts';

test('the newest notices of an outbreak still give a total that we can read', () => {
  const { items } = JSON.parse(readFileSync(new URL('../../src/data/generated/signals.json', import.meta.url), 'utf8'));
  for (const e of groupNotices(items)) {
    const r = running(e);
    if (!r) continue;
    const since = e.notices.filter((n) => n.date > r.counts.at(-1).said).length;
    assert.ok(since < 2, `${e.disease}: the last ${since} notices gave no total. The last one we could read is up to ${r.counts.at(-1).at}.`);
  }
});
