/**
 * Do the texts that people write (src/content/) still agree with what the site does? A sentence that does not is a
 * job for a person, so it shows as a warning and never stops the publishing. The same rules for pages and code are
 * in tests/facts.test.mjs and do stop it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../../src/content/', import.meta.url);
const texts = readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.md')).map((f) => [f, readFileSync(new URL(f, root), 'utf8')]);
const having = (wrong) => texts.flatMap(([f, t]) => { const m = t.match(wrong); return m ? [`${f}: "${m[0]}"`] : []; });

test('no text says that our data are read once a day: it is twice', () => {
  assert.deepEqual(having(/(refreshed|updated|rebuilt|retrieved|fetched)( automatically)? (daily|every day|once a day)|\bdaily (check|outbreak page)\b|outbreak news daily|rain every day/i), []);
});
test('no text says that our rain figures are for the capital of every country: in three it is another city', () => {
  assert.deepEqual(having(/\b(54|every African|all African) capitals?\b|\beach capital city\b/i), []);
});
