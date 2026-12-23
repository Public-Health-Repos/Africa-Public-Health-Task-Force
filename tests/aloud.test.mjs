// What the Listen button gives to the voice in a phone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aloud, bestVoice, sentences } from '../src/lib/aloud.ts';

test('letters, months, ranges and units are written out', () => {
  assert.equal(aloud('WHO’s latest notice, of 18 Dec 2026, is about TB.'), 'W H O’s latest notice, of 18 December 2026, is about T B.');
  assert.equal(aloud('Who is most at risk? HIV and DTP3.'), 'Who is most at risk? H I V and D T P 3.');
  assert.equal(aloud('Between 12–18 people, or 1,200–1,500.'), 'Between 12 to 18 people, or 1,200 to 1,500.');
  assert.equal(aloud('The goal is 95–90–86.'), 'The goal is 95, 90, 86.');
  assert.equal(aloud('Expect 120 mm of rain at 31°C.'), 'Expect 120 millimetres of rain at 31 degrees Celsius.');
  assert.equal(aloud('It fell by 3.4 per 1,000.'), 'It fell by 3.4 per 1,000.');
  // May is both a month and a word, and is the same when spoken.
  assert.equal(aloud('On 13 May 2025 it may rain.'), 'On 13 May 2025 it may rain.');
});

test('a passage is cut into sentences, and never inside a number', () => {
  assert.deepEqual(sentences('Rates fell to 3.4 per 1,000. That is good! Is it enough?'), ['Rates fell to 3.4 per 1,000.', 'That is good!', 'Is it enough?']);
  assert.deepEqual(sentences('WHO calls this “a leading cause.” It is.'), ['WHO calls this “a leading cause.”', 'It is.']);
  assert.deepEqual(sentences('  One line without an end  '), ['One line without an end']);
  assert.deepEqual(sentences(''), []);
});

test('the voice: African English first, then British, never one that needs the internet or a joke voice', () => {
  const v = (name, lang, localService = true, d = false) => ({ name, lang, localService, default: d });
  assert.equal(bestVoice([v('Samantha', 'en-US', true, true), v('Daniel', 'en-GB'), v('Tessa', 'en-ZA')]).name, 'Tessa');
  assert.equal(bestVoice([v('English Nigeria', 'en_NG'), v('English UK', 'en_GB')]).name, 'English Nigeria');
  assert.equal(bestVoice([v('Google UK English Female', 'en-GB', false), v('Zira', 'en-US')]).name, 'Zira');
  assert.equal(bestVoice([v('Albert', 'en-US'), v('Bad News', 'en-US'), v('Samantha', 'en-US')]).name, 'Samantha');
  assert.equal(bestVoice([v('Thomas', 'fr-FR'), v('Google US English', 'en-US', false)]), undefined);
  assert.equal(bestVoice([]), undefined);
});
