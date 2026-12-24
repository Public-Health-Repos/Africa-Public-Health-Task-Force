/** "<100" is not 100. The sign that WHO prints in front of a number may never get lost without our noticing. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { hasSigns, marked, turnedSigns } from '../scripts/lib/signs.mjs';
import { compareIndicator, versionOf, fingerprint } from '../scripts/lib/gate.mjs';
import { measureLines } from '../scripts/lib/record.mjs';
import { limitChecks } from '../scripts/lib/review.mjs';

const isos = Array.from({ length: 50 }, (_, i) => `C${String(i).padStart(2, '0')}`);
/** Fifty countries with ten years each. In the first `limits` of them WHO prints "<100 [<100 - <200]". */
const copy = (limits, more = {}) => {
  const years = Array.from({ length: 10 }, (_, i) => 2015 + i), small = (i) => i < limits;
  return {
    key: 'hiv_deaths', code: 'X', label: 'HIV-related deaths', unit: 'estimated deaths', kind: 'estimate', decimals: 0,
    series: Object.fromEntries(isos.map((iso, i) => [iso, years.map((y) => [y, small(i) ? 100 : 1000 + 37 * i])])),
    range: Object.fromEntries(isos.map((iso, i) => [iso, years.map((y) => (small(i) ? [y, 100, 200] : [y, 900 + 30 * i, 1200 + 40 * i]))])),
    signs: Object.fromEntries(isos.filter((_, i) => small(i)).map((iso) => [iso, years.map((y) => [y, '<', '<', '<'])])),
    ...more,
  };
};
const old = { ...copy(10), signs: [[100, '<', 100, 100]] };

test('the signs of one copy, each with its number and its place', () => {
  const all = marked(copy(2));
  assert.equal(all.size, 2 * 10 * 3);
  assert.deepEqual([all.get('C00|2020||0'), all.get('C01|2024||2')], [[100, '<'], [200, '<']]);
  assert.equal(hasSigns(old), false);
  assert.equal(marked(old).size, 0);
  const women = marked({ series: {}, bySex: { F: { C00: [[2024, 98]] }, M: {} }, signs: {}, signsBySex: { F: { C00: [[2024, '>', '', '']] }, M: {} } });
  assert.deepEqual([...women], [['C00|2024|F|0', [98, '>']]]);
});
test('a sign that is gone while its number stayed the same is found, and so is a new one', () => {
  assert.deepEqual(turnedSigns(copy(10), copy(10)), { had: 300, gone: [], come: [] });
  const one = copy(10); one.signs.C03 = one.signs.C03.slice(0, 9);
  assert.deepEqual(turnedSigns(copy(10), one).gone, ['C03|2024||0', 'C03|2024||1', 'C03|2024||2']);
  assert.deepEqual(turnedSigns(one, copy(10)).come, ['C03|2024||0', 'C03|2024||1', 'C03|2024||2']);
  // A figure that is another figure now needs no sign any more. That is an ordinary revision.
  const revised = copy(10); revised.series.C03[9][1] = 140; revised.signs.C03 = revised.signs.C03.map((r) => (r[0] === 2024 ? [2024, '', '<', '<'] : r));
  assert.deepEqual(turnedSigns(copy(10), revised).gone, []);
  // Nothing can be said beside a copy from before the signs were kept row by row.
  assert.equal(turnedSigns(old, copy(10)), null);
});
test('the gate asks a person when the signs of a measure are gone, and waits when it is one in ten', () => {
  const bare = compareIndicator(copy(10), copy(10, { signs: {} }), { today: '2026-12-24' });
  assert.ok(bare.person.length, JSON.stringify(bare));
  assert.match(bare.hold.join(), /the sign for a limit, such as "<", is gone from 300 of 300 numbers/);
  const some = copy(10); delete some.signs.C00;
  const v = compareIndicator(copy(10), some, { today: '2026-12-24' });
  assert.ok(!v.person?.length);
  assert.match(v.hold.join(), /gone from 30 of 300 numbers/);
  assert.deepEqual(compareIndicator(copy(10), copy(10), { today: '2026-12-24' }).hold, []);
  // The first copy that has them row by row, beside one that has only the list.
  assert.deepEqual(compareIndicator(old, copy(10), { today: '2026-12-24' }).hold, []);
});
test('a sign we cannot read and a warning that is gone are held back too', () => {
  const strange = compareIndicator(copy(0), copy(0, { strange: ['C07 2024: ~1259'] }), { today: '2026-12-24', name: (iso) => (iso === 'C07' ? 'Kenya' : iso) });
  assert.match(strange.hold.join(), /WHO prints 1 figure in a way that we cannot read \(Kenya 2024: ~1259\)/);
  assert.ok(strange.person.length);
  // The same one tomorrow is no news.
  assert.deepEqual(compareIndicator(copy(0, { strange: ['C07 2024: ~1259'] }), copy(0, { strange: ['C07 2024: ~1259'] }), { today: '2026-12-25' }).hold, []);
  const warned = copy(0, { caution: { C07: 'interpret with caution' } });
  assert.match(compareIndicator(warned, copy(0), { today: '2026-12-24' }).hold.join(), /WHO no longer says that the figures need care in C07/);
  assert.deepEqual(compareIndicator(copy(0), warned, { today: '2026-12-24' }).hold, []);
  assert.notEqual(fingerprint(versionOf(warned)), fingerprint(versionOf(copy(0))));
  assert.equal(fingerprint(versionOf(copy(0))), fingerprint(versionOf({ ...copy(0), signs: undefined })));
});
test('the record of changes says when a limit became an exact figure', () => {
  const some = copy(10); delete some.signs.C00;
  assert.deepEqual(measureLines(copy(10), some, 'HIV-related deaths'), ['HIV-related deaths: 30 revised from a limit such as “<100” to an exact figure']);
  assert.deepEqual(measureLines(some, copy(10), 'HIV-related deaths'), ['HIV-related deaths: 30 revised from an exact figure to a limit such as “<100”']);
  assert.deepEqual(measureLines(copy(10), copy(10), 'HIV-related deaths'), []);
  assert.deepEqual(measureLines(old, copy(10), 'HIV-related deaths'), []);
});
test('ranges whose two ends are the same, which we ourselves left out until 24 December 2026, are not called new', () => {
  const now = copy(10); now.range.C20 = now.range.C20.map(([y]) => [y, 1740, 1740]);
  const before = { ...copy(10), signs: [[100, '<', 100, 100]], range: { ...copy(10).range } }; delete before.range.C20;
  assert.deepEqual(measureLines(before, now, 'HIV-related deaths'), []);
  // Once our copy has them all, one that WHO adds is new.
  assert.match(measureLines({ ...before, signs: copy(10).signs }, now, 'HIV-related deaths').join(), /ranges: 10 new ranges/);
});
test('the nightly check counts the signs and names every warning', () => {
  const name = (iso) => (iso === 'C07' ? 'Kenya' : iso);
  const [ok] = limitChecks({ a: copy(10), b: copy(0) }, name);
  assert.equal(ok.level, 'ok');
  assert.match(ok.detail, /We found 100 such figures, and 200 such ends of a range, in 1 measure\./);
  const [flag, note] = limitChecks({ a: copy(10, { strange: ['C07 2024: ~1259'], caution: { C07: 'interpret with caution' } }) }, name);
  assert.deepEqual([flag.level, flag.items], ['flag', ['HIV-related deaths, Kenya 2024: ~1259']]);
  assert.deepEqual([note.level, note.items], ['note', ['HIV-related deaths, Kenya: “interpret with caution”']]);
  assert.deepEqual(limitChecks({ a: old }, name), []);
});
