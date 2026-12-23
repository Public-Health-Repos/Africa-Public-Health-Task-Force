/**
 * The dates in the sitemap (src/lib/pagedates.mjs).
 * Run with: npm test
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dateOf, entryDate, pageDates } from '../src/lib/pagedates.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const found = pageDates(root);

test('an article has the day it was last changed, and a draft has none', () => {
  assert.equal(entryDate('---\ntitle: A\ndate: 2026-12-03\nupdated: 2026-12-23\n---\ntext'), '2026-12-23');
  assert.equal(entryDate('---\ntitle: A\ndate: "2026-12-03"\n---\ndate: 2030-01-01'), '2026-12-03');
  assert.equal(entryDate('---\ndate: 2026-12-03\ndraft: true\n---\n'), undefined);
  assert.equal(entryDate('no front matter'), undefined);
});
test('the page that lists articles changes with the newest of them', () => {
  const briefings = [...found.dates].filter(([p]) => /^\/briefings\/.+/.test(p)).map(([, d]) => d);
  assert.ok(briefings.length > 0);
  assert.equal(found.dates.get('/briefings/'), briefings.sort().at(-1));
});
test('a page with figures has the day they were last read, below a sub-address too', () => {
  const read = JSON.parse(readFileSync(`${root}src/data/generated/indicators.json`, 'utf8')).fetchedAt.slice(0, 10);
  assert.ok(found.read >= read);
  for (const path of ['', 'watch/', 'watch/countries/zmb/', 'data/', 'sources/']) {
    assert.equal(dateOf(`https://example.org/${path}`, '/', found), found.read, path);
    assert.equal(dateOf(`https://example.org/Some-Site/${path}`, '/Some-Site/', found), found.read, path);
  }
});
test('a page whose date is not known gets none', () => {
  for (const path of ['partners/', 'methods/', 'task-force/', 'data-and-more/']) assert.equal(dateOf(`https://example.org/${path}`, '/', found), undefined, path);
});
