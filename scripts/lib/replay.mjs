/**
 * Ten years of real updates, played through the gate again. This shows the other half of
 * what the fault drill shows: the gate stops broken data (drill.mjs) and lets honest
 * revisions through.
 *
 * The record is tests/fixtures/editions.json.gz: the yearly editions of 41 measures from
 * the World Bank's archive of its World Development Indicators (CC BY 4.0). Each update is
 * one edition compared with the one before it, as the refresh compares a new copy with ours.
 */
import { gunzipSync } from 'node:zlib';
import { compareSeries } from './gate.mjs';

/** A country is stored as [first year, figure, figure, null, figure]. */
const series = (packed) => Object.fromEntries(Object.entries(packed).map(([iso, [first, ...figures]]) => [iso, figures.flatMap((v, k) => (v == null ? [] : [[first + k, v]]))]));

/** Every update in the record: the measure, the month of the new edition, and both versions. */
export function updatesIn(gz) {
  const { measures } = JSON.parse(gunzipSync(gz).toString('utf8'));
  return Object.entries(measures).flatMap(([key, m]) => {
    const months = Object.keys(m.editions).sort();
    return months.slice(1).map((month, i) => ({ key, name: m.name, unit: m.unit, kind: m.kind, month, before: series(m.editions[months[i]]), after: series(m.editions[month]) }));
  });
}

/**
 * What the gate would have done with each of them:
 *   atOnce   used the same day
 *   waited   used after the source had repeated it on three days
 *   person   kept back until a person had looked
 *   refused  never used
 */
export function replay(updates) {
  const out = { atOnce: [], waited: [], person: [], refused: [] };
  for (const u of updates) {
    const v = compareSeries(u.before, u.after, { key: u.key, unit: u.unit, kind: u.kind });
    const how = v.refuse.length ? 'refused' : v.person?.length ? 'person' : v.hold.length ? 'waited' : 'atOnce';
    out[how].push({ key: u.key, name: u.name, month: u.month, why: [...v.refuse, ...v.hold] });
  }
  return { ...out, total: updates.length, measures: new Set(updates.map((u) => u.key)).size, from: updates.map((u) => u.month).sort()[0], to: updates.map((u) => u.month).sort().at(-1) };
}
