/** What goes along when a reader passes a page on. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { passOn, sentenceOf } from '../src/lib/passon.ts';

test('whole sentences only, as many as fit', () => {
  const says = ['WHO has published notices on 2 outbreak events. They name 12 countries.', 'The latest is of 18 Dec 2026.'];
  assert.equal(passOn(says), 'WHO has published notices on 2 outbreak events. They name 12 countries. The latest is of 18 Dec 2026.');
  assert.equal(passOn(says, 75), 'WHO has published notices on 2 outbreak events. They name 12 countries.');
  assert.equal(passOn(says, 60), 'WHO has published notices on 2 outbreak events.');
});
test('the first sentence always goes, however long it is', () => {
  const long = `Coverage is ${'very '.repeat(80)}uneven.`;
  assert.equal(passOn([long, 'More.'], 100), long);
  assert.equal(passOn([]), '');
});
test('figures with a point, and line breaks in the page, do not cut a sentence', () => {
  assert.equal(passOn(['Zambia stands at 14.4%.\n     The middle country at 9.1%.'], 30), 'Zambia stands at 14.4%.');
});
test('parts of a view become sentences, and what is missing leaves no trace', () => {
  assert.equal(sentenceOf('Zambia: maternal deaths', '', null, 'It meets the goal.'), 'Zambia: maternal deaths. It meets the goal.');
  assert.equal(sentenceOf('Will it get there?'), 'Will it get there?');
});
