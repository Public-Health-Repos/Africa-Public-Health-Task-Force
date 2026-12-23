import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { toSave, sameAs, mark, standing } from '../src/lib/record.ts';
import { outlookMeasures } from '../src/lib/aims.ts';
import { METHOD } from '../src/lib/forecast.ts';

const dir = new URL('../src/data/generated/forecasts/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
const read = (f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
const m = outlookMeasures.find((x) => x.key === 'under5_mortality');
/** Thirty made-up countries that fall by 1 to 5% a year, with a small wave so that there is something to be wrong about. */
const world = (last) => Object.fromEntries(Array.from({ length: 30 }, (_, k) => [`C${String(k).padStart(2, '0')}`, Array.from({ length: last - 1999 }, (_, t) => [2000 + t, 120 * Math.exp(-(0.01 + 0.04 * (k / 29)) * t + 0.05 * Math.sin(t / 2 + k))])]));

test('a projection is saved with where it starts, its path, its range and its chance', () => {
  const s = toSave(m, world(2024), '2026-12-23', '2026-03-01');
  assert.equal(s.method, METHOD);
  assert.equal(Object.keys(s.rows).length, 30);
  for (const r of Object.values(s.rows)) {
    assert.equal(r.from[0], 2024);
    assert.equal(r.mid.length, 6);
    r.mid.forEach((v, i) => assert.ok(r.lo[i] <= v && v <= r.hi[i]));
    assert.ok(r.p >= 0 && r.p <= 1);
    assert.equal(r.aim, 25);
  }
});
test('the same figures give the same copy, and one changed figure gives a new one', () => {
  const a = toSave(m, world(2024), '2026-12-23'), again = toSave(m, world(2024), '2027-02-01');
  assert.ok(sameAs(a, again));
  const w = world(2024); w.C07.at(-1)[1] *= 1.1;
  assert.ok(!sameAs(a, toSave(m, w, '2027-02-01')));
  assert.ok(!sameAs(undefined, a));
});
test('nothing is marked until a figure for a later year appears, and then it is right or wrong', () => {
  const s = toSave(m, world(2024), '2026-12-23');
  assert.deepEqual(mark(s, world(2024)), []);
  const next = world(2025);
  next.C03.at(-1)[1] = s.rows.C03.hi[0] * 1.5;
  const k = mark(s, next);
  assert.equal(k.length, 30);
  assert.ok(k.every((x) => x.year === 2025));
  assert.equal(k.find((x) => x.iso === 'C03').held, false);
  const [line] = standing([s], () => next);
  assert.deepEqual([line.projections, line.marked], [30, 30]);
  assert.equal(line.held, k.filter((x) => x.held).length);
});
test('every file on the record is whole: named after its goal and its day, and dated before any answer', () => {
  assert.ok(files.length >= outlookMeasures.length);
  for (const f of files) {
    const s = read(f);
    assert.equal(f, `${s.goal}.${s.saved}.json`);
    assert.ok(Object.keys(s.rows).length > 0, f);
    for (const [iso, r] of Object.entries(s.rows)) {
      assert.ok(r.from[0] <= +s.saved.slice(0, 4) && r.from[0] + r.mid.length === 2030, `${f} ${iso}`);
      assert.ok([...r.mid, ...r.lo, ...r.hi, r.p, r.aim].every(Number.isFinite), `${f} ${iso}`);
    }
  }
});
