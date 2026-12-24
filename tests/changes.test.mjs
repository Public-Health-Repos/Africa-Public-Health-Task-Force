import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { changesOf, lastFigureChange, OURS } from '../src/lib/changes.ts';
import { describe, diffSeries } from '../scripts/lib/gate.mjs';

const runs = [
  { at: '2026-12-23T08:06:47.538Z', changes: ['Measles vaccine coverage (second dose): 1,393 new figures (to 2025), in 54 countries'] },
  { at: '2026-12-23T03:56:18.561Z', changes: ['2 new outbreak notices: Yellow fever (African Region, 2026-12-18)', 'Income: 200 revised, in 33 countries'] },
  { at: '2026-12-16T12:00:00.000Z', changes: ['Income: 200 revised, in 33 countries'] },
  { at: '2026-12-16T04:52:34.791Z', changes: ['Deaths from unsafe water, sanitation and hygiene: 1,204 revised, in 54 countries', 'Income: 200 revised, in 33 countries'] },
  { at: '2026-12-09T12:11:51.160Z', changes: ['New survey for Burkina Faso: 2010 DHS'] },
];

test('a change that came from us is not blamed on the publisher', () => {
  const all = changesOf(runs, () => '18 Dec 2026');
  assert.equal(all[0].text, 'New on this site: Measles vaccine coverage (second dose), 1,393 figures (to 2025), in 54 countries');
  const water = all.find((c) => c.text.startsWith('Deaths from unsafe water'));
  assert.match(water.note, /our mistake/i);
  assert.equal(water.href, '/corrections/#unsafe-water');
  assert.equal(all.at(-1).text, 'Older survey added for Burkina Faso: 2010 DHS');
});
test('a publisher’s own change stays as it is, with its date in words, and once a day', () => {
  const all = changesOf(runs, () => '18 Dec 2026');
  assert.equal(all[1].text, '2 new outbreak notices: Yellow fever (African Region, 18 Dec 2026)');
  assert.equal(all[1].note, undefined);
  assert.equal(all.filter((c) => c.text.startsWith('Income')).length, 2);
});
test('the World Bank’s GDP per person has its right name, also in the lines from before', () => {
  assert.equal(changesOf([{ at: '2026-12-22T04:00:00Z', changes: ['Income per person (World Bank): 200 revised, in 33 countries'] }])[0].text, 'GDP per person (World Bank): 200 revised, in 33 countries');
});
test('the last change is the newest that a publisher gives or that we saw, never one of our own', () => {
  const at = (day, ...changes) => ({ at: `${day}T04:00:00Z`, changes });
  const record = [
    at('2026-12-23', 'Measles vaccine coverage (second dose): 1,393 new figures (to 2025), in 54 countries', '2 new outbreak notices: Yellow fever (African Region, 2026-12-18)'),
    at('2026-12-22', 'Income per person (World Bank): 200 revised, in 33 countries'),
    at('2026-12-16', 'Deaths from unsafe water, sanitation and hygiene: 1,204 revised, in 54 countries'),
    at('2026-12-10', 'Malaria deaths: 49 new figures (to 2025), 1 withdrawn, in 50 countries'),
  ];
  assert.equal(lastFigureChange(record, ['2026-12-16T09:00:00Z', undefined, '2025-08-02']), '2026-12-22', 'the publisher left its date where it was');
  assert.equal(lastFigureChange(record.slice(2), ['2026-12-01']), '2026-12-10', 'the end of our own mistake is not a change at the source');
  assert.equal(lastFigureChange([], ['2026-12-16']), '2026-12-16');
});
test('every day on the list is still in the record, and every link goes to an entry that exists', () => {
  const history = JSON.parse(readFileSync(new URL('../src/data/generated/history.json', import.meta.url), 'utf8'));
  const first = history.runs.at(-1).at.slice(0, 10);
  const entries = readFileSync(new URL('../src/data/corrections.ts', import.meta.url), 'utf8');
  for (const o of OURS) {
    // The record keeps a limited number of refreshes. A day that has left it needs no note any more, and the oldest
    // day may be cut in half: some of its refreshes are gone already, and the one with this change can be among them.
    if (o.day > first) assert.ok(history.runs.some((r) => r.at.startsWith(o.day) && r.changes.some((c) => c.startsWith(o.starts))), `${o.day} ${o.starts}`);
    if (o.href) assert.ok(entries.includes(`id: '${o.href.split('#')[1]}'`), o.href);
  }
});
test('a measure that was not read before is called new on this site, not new figures', () => {
  assert.equal(describe('Measles', diffSeries(undefined, { ZMB: [[2024, 80], [2025, 82]], KEN: [[2025, 90]] })), 'New on this site: Measles, 3 figures (to 2025), in 2 countries');
  assert.equal(describe('Measles', diffSeries({ ZMB: [[2024, 80]] }, { ZMB: [[2024, 80], [2025, 82]] })), 'Measles: 1 new figure (to 2025), in 1 country');
});
