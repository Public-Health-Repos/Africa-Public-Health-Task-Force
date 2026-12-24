/** Dates are never lost and never given to the wrong figure; a forecast says when it has grown old. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { forecastAge, forecastDays, forecastLine, longDate, olderAmong, whyOlder } from '../src/lib/ages.ts';
import { SOURCES } from '../scripts/lib/review.mjs';

test('an older copy says what happened and from when it is', () => {
  const c = { since: '2026-12-01T09:00:00.000Z', tried: '2026-12-03' };
  assert.equal(whyOlder({ ...c, kind: 'no-answer' }), 'WHO did not answer on 3 December 2026, so this is the copy from 1 December 2026.');
  assert.equal(whyOlder({ ...c, kind: 'held' }), 'What WHO sent on 3 December 2026 differs from before more than we expect. It is being checked, so this is the copy from 1 December 2026.');
  assert.equal(whyOlder({ ...c, kind: 'refused' }, SOURCES.demographics.who), 'What the World Bank sent on 3 December 2026 cannot be right, so this is the copy from 1 December 2026.');
  assert.equal(whyOlder({ ...c, kind: 'no-answer' }, SOURCES.rainfall.who), 'The weather service did not answer on 3 December 2026, so this is the copy from 1 December 2026.');
});

test('a copy from the same day is not old, and a missing date is no reason for a sentence', () => {
  assert.equal(whyOlder({ since: '2026-12-03T01:00:00Z', tried: '2026-12-03T23:00:00Z', kind: 'no-answer' }), null);
  // Read in the morning and doubted in the evening: not old, but not what WHO says now either.
  assert.equal(whyOlder({ since: '2026-12-03T01:00:00Z', tried: '2026-12-03T23:00:00Z', kind: 'held' }), 'What WHO sent on 3 December 2026 differs from before more than we expect. It is being checked, so this is still the copy from before.');
  for (const c of [{}, { since: '2026-12-01' }, { tried: '2026-12-03' }]) assert.equal(whyOlder(c), null);
});

test('one date over many measures names those that are older', () => {
  const m = (name, read) => ({ name, read });
  assert.equal(olderAmong([]), '');
  assert.equal(olderAmong([m('Measles vaccine coverage (first dose)', '2026-12-20')]), 'One measure is from an earlier copy, read on 20 December 2026: “Measles vaccine coverage (first dose)”.');
  assert.equal(olderAmong([m('Obesity', '2026-12-20T04:00:00Z'), m('Diabetes', '2026-12-20T05:00:00Z')]), '2 measures are from an earlier copy, read on 20 December 2026: “Obesity” and “Diabetes”.');
  assert.equal(olderAmong([m('A', '2026-12-21'), m('B', '2026-12-18'), m('C and D', '2026-12-21')]), '3 measures are from earlier copies, the oldest read on 18 December 2026: “A”, “B” and “C and D”.');
  assert.equal(olderAmong([...'ABCDEFG'].map((x) => m(x, '2026-12-18'))), '7 measures are from an earlier copy, read on 18 December 2026. The page “Today’s data check” names them.');
  // A printed page has room for two names.
  assert.equal(olderAmong([m('A', '2026-12-21'), m('B', '2026-12-18'), m('C', '2026-12-21')], 2), '3 measures are from earlier copies, the oldest read on 18 December 2026. The page “Today’s data check” names them.');
});

test('dates are printed in the time of the data, not of the computer', () => {
  assert.equal(longDate('2026-12-31T23:30:00Z'), '31 December 2026');
  assert.equal(longDate('2027-01-01'), '1 January 2027');
});

test('a forecast names its days', () => {
  assert.equal(forecastDays('2026-12-23'), '23 to 29 December 2026');
  assert.equal(forecastDays('2026-11-27'), '27 November to 3 December 2026');
  assert.equal(forecastDays('2026-12-30'), '30 December 2026 to 5 January 2027');
});

test('a forecast is new for two days, then says when it was made, and is covered after its last day', () => {
  const at = (d) => forecastAge('2026-12-23', d);
  assert.deepEqual(['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-29', '2026-12-30', '2027-01-20'].map(at), ['new', 'new', 'new', 'made', 'made', 'over', 'over']);
  assert.equal(forecastAge('2026-12-23', '2026-12-26', 3), 'over');
  // The hour does not matter, and neither does the change to summer time.
  assert.equal(forecastAge('2026-03-28', '2026-03-30T00:30:00'), 'made');
  assert.match(forecastLine('2026-12-23', 'made'), /made on 23 December 2026\./);
  assert.match(forecastLine('2026-12-23', 'over'), /its last day has passed/);
});
