/** A country is never shown beside a notice, or the date of a notice, that does not name it. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { groupNotices, eventsNaming, everNamed } from '../src/lib/events.ts';

const n = (date, disease, countries, more = {}) => ({ id: `${disease}-${date}`, title: '', disease, date, url: `u/${date}`, countries, regional: false, summary: '', ...more });
// Newest first, as WHO's list is stored.
const made = [
  n('2026-12-18', 'Ebola disease', ['COD']),
  n('2026-12-04', 'Ebola disease', ['COD']),
  n('2026-11-20', 'Ebola disease', ['COD', 'KEN', 'NGA']),
  n('2026-10-23', 'Ebola disease', ['COD', 'KEN', 'NGA']),
  n('2026-07-17', 'Ebola disease', ['COD', 'UGA']),
  n('2026-05-17', 'Ebola disease', ['COD', 'UGA']),
  n('2026-05-02', 'Cholera', ['AGO']),
  n('2025-09-01', 'Cholera', ['AGO', 'ZMB']),
];

test('an outbreak names only the countries in its latest notice, and the others with their own last date', () => {
  const [ebola] = groupNotices(made);
  assert.deepEqual(ebola.countries, ['COD']);
  assert.deepEqual(ebola.earlier, [{ iso: 'KEN', last: '2026-11-20' }, { iso: 'NGA', last: '2026-11-20' }, { iso: 'UGA', last: '2026-07-17' }]);
  assert.deepEqual(everNamed(ebola).sort(), ['COD', 'KEN', 'NGA', 'UGA']);
  assert.equal(ebola.first, '2026-05-17');
});

test('a gap of more than 120 days starts a new outbreak', () => {
  const cholera = groupNotices(made).filter((e) => e.disease === 'Cholera');
  assert.equal(cholera.length, 2);
  assert.deepEqual(cholera[0].earlier, []);
});

test('a country sees its own notices: its dates, its count and its link', () => {
  const [kenya] = eventsNaming('KEN', groupNotices(made));
  assert.equal(kenya.latest.date, '2026-11-20');
  assert.equal(kenya.latest.url, 'u/2026-11-20');
  assert.equal(kenya.first, '2026-10-23');
  assert.equal(kenya.notices.length, 2);
  assert.equal(kenya.total, 6);
  assert.equal(kenya.since, 2);
  assert.deepEqual(eventsNaming('GHA', groupNotices(made)), []);
});

test('in the published data, every date shown for a country comes from a notice that names it', () => {
  const { items } = JSON.parse(readFileSync(new URL('../src/data/generated/signals.json', import.meta.url)));
  const events = groupNotices(items);
  assert.equal(events.reduce((k, e) => k + e.notices.length, 0), items.length);
  for (const e of events) {
    assert.deepEqual(e.countries, e.latest.countries);
    for (const x of e.earlier) {
      assert.ok(!e.latest.countries.includes(x.iso));
      assert.equal(x.last, e.notices.find((s) => s.countries.includes(x.iso)).date);
    }
  }
  for (const iso of new Set(items.flatMap((s) => s.countries))) {
    const newest = items.find((s) => s.countries.includes(iso)).date;
    const mine = eventsNaming(iso, events);
    assert.equal(mine[0].latest.date, newest);
    for (const e of mine) for (const s of e.notices) assert.ok(s.countries.includes(iso));
  }
});
