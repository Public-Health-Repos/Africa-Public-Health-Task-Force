/**
 * WHO's sentences that our pages quote today. The reader leaves out every sentence about one patient (ONE_PERSON in
 * scripts/lib/parse.mjs, with its rules in tests/parse.test.mjs), but WHO can always write one in words it does not know.
 * Then a person should look at the sentence, and add its words to the rule.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('no sentence that we quote from WHO is about one patient', () => {
  const { items, wider } = JSON.parse(readFileSync(new URL('../../src/data/generated/signals.json', import.meta.url), 'utf8'));
  for (const q of [...items, ...wider].flatMap((s) => s.quotes ?? [])) assert.doesNotMatch(q.text, /\b(?:he|she|his|her|him)\b|\byear[- ]old\b|\b(?:one|a|the) patient\b|intensive care|\b(?:man|woman|boy|girl|infant)\b/i, q.text);
});
