// Figures that WHO adjusts for age are never given as a plain number or share of people.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ADJUSTED, ageUnit, isAdjusted, WHY_ADJUSTED } from '../src/lib/adjusted.ts';
import { MEANINGS } from '../src/lib/dictionary.ts';
import { words } from '../src/lib/measures.ts';
import { sayMiddle } from '../src/lib/diseasewords.ts';
import { questions } from '../src/lib/guess.ts';
import { WORDS } from '../src/lib/comparewords.ts';

const { indicators } = JSON.parse(fs.readFileSync(new URL('../src/data/generated/indicators.json', import.meta.url)));
const SAYS = /adjusted for age/;

test('the list has every measure that WHO calls age-standardised, and no other', () => {
  for (const key of Object.keys(indicators)) {
    const said = /age.standardi[sz]ed/i.test(`${MEANINGS[key].official} ${indicators[key].unit}`);
    assert.equal(ADJUSTED.has(key), said, `${key}: ${MEANINGS[key].official}`);
    assert.equal(SAYS.test(MEANINGS[key].text), said, `${key}: ${MEANINGS[key].text}`);
  }
  for (const key of ADJUSTED) assert.ok(MEANINGS[key], key);
});
test('every sentence, unit and question about one of them says so', () => {
  for (const key of ADJUSTED) {
    assert.match(words[key].says, SAYS, key);
    const unit = { decimals: 1, unit: indicators[key]?.unit ?? '% of adults' };
    for (const move of [null, { from: 2000, was: 5, now: 10 }]) {
      const text = sayMiddle(key, key, unit, 2022, 10, move);
      assert.match(text, SAYS, key);
      assert.doesNotMatch(text, /killed|\} |undefined/, key);
    }
    assert.match(ageUnit(key, unit.unit), /, adjusted for age$/, key);
    assert.doesNotMatch(ageUnit(key, unit.unit), /age-standardised/, key);
    for (const q of questions.filter((x) => x.key === key)) assert.match(q.of, SAYS, key);
    for (const w of WORDS.filter((x) => x.key === key)) assert.match(w.unit, SAYS, key);
  }
  assert.equal(ageUnit('obesity', '% of adults, age-standardised'), '% of adults, adjusted for age');
  assert.equal(ageUnit('suicide', 'deaths per 100,000 population'), 'deaths per 100,000 population');
});
test('the measures that are not adjusted never claim it', () => {
  for (const [key, w] of Object.entries(words)) if (!ADJUSTED.has(key)) assert.doesNotMatch(w.says ?? '', SAYS, key);
});
test('the explanation is short', () => {
  for (const s of WHY_ADJUSTED.split(/(?<=[.?!])\s+/)) assert.ok(s.split(/\s+/).length <= 25, s);
});

test('A share that is adjusted for age is never drawn as people out of 100', () => {
  const story = fs.readFileSync(new URL('../src/lib/story.ts', import.meta.url), 'utf8');
  const drawn = [...story.slice(story.indexOf('const HUNDRED'), story.indexOf('export interface Hundred')).matchAll(/key: '(\w+)'/g)].map((m) => m[1]);
  assert.ok(drawn.length >= 6);
  assert.deepEqual(drawn.filter(isAdjusted), []);
});
