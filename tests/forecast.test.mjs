/** The site's projection code against an independent Python version (tests/reference/forecast.py). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fit, slim, sampleFutures, outlook, chance, back, forward, gapOf, yearlyCut, whatIf, precedent, reliability, recentCuts, jump } from '../src/lib/forecast.ts';
import { aimFor, outlookMeasures, chanceText, chanceShort, peopleOf, whyNone, gapText, zeroSince } from '../src/lib/aims.ts';

const load = (f) => JSON.parse(readFileSync(new URL(`./fixtures/${f}.json`, import.meta.url)));
const sample = load('series');
const expected = load('forecast-reference');
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${what}: ours ${a}, Python ${b}`);

for (const [key, { scale, series }] of Object.entries(sample)) {
  test(`${key}: same settings, same track record, same outlook as Python`, () => {
    const e = expected[key];
    const m = fit(series, scale);
    assert.equal(m.horizon, e.horizon);
    assert.equal(m.track.n, e.n);
    assert.deepEqual([m.setting.own, m.setting.africa, m.setting.years], e.setting);
    near(m.widen, e.widen, 1e-9, 'widening');
    for (const k of ['ratio', 'typicalMiss', 'caughtRaw', 'caught']) near(m.track[k], e[k], 1e-6, k);
    for (const [iso, [mid, lo, hi, half]] of Object.entries(e.live)) {
      const o = outlook(m, iso);
      near(o.middle.at(-1), mid, 1e-6, `${iso} middle`);
      near(o.low80.at(-1), lo, 1e-6, `${iso} low`);
      near(o.high80.at(-1), hi, 1e-6, `${iso} high`);
      const now = o.base.value;
      const aim = scale === 'log' ? { type: 'max', value: now / 2 } : { type: 'min', value: 100 - (100 - now) / 2 };
      near(chance(o, aim), half, 1e-9, `${iso} chance of halving the gap`);
    }
  });
}

test('a country’s own past errors never shape its own range', () => {
  const { series, scale } = sample.under5_mortality;
  const o = outlook(fit(series, scale), 'ZMB');
  assert.ok(o.futures.length > 500);
  assert.ok(o.futures.every((f) => f.iso !== 'ZMB'));
});

test('ranges widen with distance and stay possible', () => {
  for (const { series, scale } of Object.values(sample)) {
    const m = fit(series, scale);
    for (const iso of Object.keys(series)) {
      const o = outlook(m, iso);
      if (!o) continue;
      assert.equal(o.years.at(-1), 2030);
      o.years.forEach((_, h) => {
        assert.ok(o.low80[h] <= o.low50[h] && o.low50[h] <= o.high50[h] && o.high50[h] <= o.high80[h]);
        assert.ok(o.low80[h] >= 0 && (scale === 'log' || o.high80[h] <= 100));
      });
      assert.ok(o.high80.at(-1) - o.low80.at(-1) > o.high80[0] - o.low80[0]);
    }
  }
});

test('scales undo themselves', () => {
  for (const v of [0.4, 12, 95]) for (const s of ['log', 'logit']) near(back(s)(forward(s)(v)), Math.min(99.5, Math.max(s === 'logit' ? 0.5 : 0, v)), 1e-9, s);
});

test('pace, what-if and precedent agree with each other', () => {
  near(yearlyCut('log', 100, 50, 5), 1 - 0.5 ** 0.2, 1e-12, 'halving in five years');
  near(yearlyCut('logit', 60, 80, 5), 1 - 0.5 ** 0.2, 1e-12, 'halving the share missed');
  near(whatIf('log', 100, yearlyCut('log', 100, 50, 5), 5).at(-1), 50, 1e-9, 'what-if lands on the aim');
  near(whatIf('logit', 60, yearlyCut('logit', 60, 80, 5), 5).at(-1), 80, 1e-9, 'what-if lands on the aim');
  assert.equal(gapOf('logit', 80), 20);
  const s = { AAA: [[2000, 100], [2001, 90], [2005, 40]], BBB: [[2000, 100], [2005, 95]], CCC: [[2003, 10]] };
  const p = precedent(s, 'log', 0.5, 5);
  assert.deepEqual(p.countries, [{ iso: 'AAA', from: 2000, to: 2005, cut: 0.6 }]);
  assert.equal(p.of, 2);
  assert.equal(recentCuts(s, 'log', 5)[0].iso, 'AAA');
  // A country coming back from a crisis (50, up to 200, back to 45) has only improved from 50 to 45.
  const crisis = { DDD: [[2000, 50], [2003, 200], [2008, 45]] };
  const q = precedent(crisis, 'log', 0, 5);
  near(q.countries[0].cut, 0.1, 1e-9, 'recovery is not progress');
  // One odd low year that does not last is not progress either; coverage above 100% is counted as 100%.
  near(precedent({ EEE: [[2000, 50], [2005, 20], [2006, 48]] }, 'log', 0, 5).countries[0].cut, 0.04, 1e-9, 'one odd year');
  assert.equal(precedent({ FFF: [[2000, 60], [2005, 110]] }, 'logit', 0, 5).countries[0].cut, 1);
});

test('the light version sent to browsers gives the same answer', () => {
  const m = fit(sample.under5_mortality.series, 'log');
  const light = JSON.parse(JSON.stringify(slim(m)));
  for (const iso of m.isos.slice(0, 5)) {
    const a = outlook(m, iso);
    const b = outlook(light, iso);
    near(b.middle.at(-1), a.middle.at(-1), 1e-4, `${iso} middle`);
    near(b.high80.at(-1), a.high80.at(-1), 1e-3, `${iso} high`);
    const aim = { type: 'max', value: a.middle.at(-1) };
    near(chance(b, aim), chance(a, aim), 0.003, `${iso} chance`);
    const few = sampleFutures(b);
    assert.equal(new Set(few).size, 100, 'every future is used once');
    near(few.filter((f) => f.values.at(-1) <= aim.value).length / 100, chance(b, aim), 0.011, 'the 100 shown match the chance stated');
  }
});

test('a jump in the latest figure is noticed, a steady fall is not', () => {
  const years = Array.from({ length: 21 }, (_, i) => 2005 + i);
  const steady = (from) => years.map((y, i) => [y, from * 0.97 ** i]);
  const s = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`A${i}`, steady(50 + i)]));
  s.JMP = steady(80).map(([y, v], i) => [y, i === 20 ? v * 2 : v]);
  const m = fit(s, 'log');
  assert.equal(jump(m, 'A3'), null);
  assert.equal(jump(m, 'JMP').year, 2025);
  assert.ok(jump(m, 'JMP').now > 1.8 * jump(m, 'JMP').before);
});

test('stated chances are close to what happened', () => {
  const s = [];
  const h = [];
  for (const { series, scale } of Object.values(sample)) { const t = fit(series, scale).track; s.push(...t.stated); h.push(...t.happened); }
  const r = reliability(s, h);
  assert.ok(r.brier < 0.75 * r.brierBase, `Brier ${r.brier} against ${r.brierBase}`);
  for (const b of r.bands) if (b.n > 400) assert.ok(Math.abs(b.stated - b.happened) < 0.12, `stated ${b.stated.toFixed(2)}, happened ${b.happened.toFixed(2)}`);
});

test('aims and chances are worded with care', () => {
  const tb = outlookMeasures.find((m) => m.key === 'tb_incidence');
  assert.ok(Math.abs(aimFor(tb, [[2015, 300], [2025, 200]]).value - 60) < 1e-9);
  assert.equal(aimFor(tb, [[2016, 300]]), null);
  assert.equal(chanceText(0), 'under 5 in 100');
  assert.equal(chanceText(1), 'over 95 in 100');
  assert.equal(chanceText(0.42), 'about 40 in 100');
  assert.equal(chanceShort(0.97), '>95');
  const u5 = outlookMeasures.find((m) => m.key === 'under5_mortality');
  assert.equal(peopleOf(u5, 50, 1_000_000, 0), 50_000);
  const mcv = outlookMeasures.find((m) => m.key === 'mcv1');
  assert.equal(peopleOf(mcv, 80, 1_000_000, 0), 200_000);
});

test('a country with no projection says the right reason', () => {
  const malaria = outlookMeasures.find((m) => m.key === 'malaria_incidence');
  const unit = 'cases per 1,000 population at risk';
  const free = [[2010, 3], [2013, 0], [2015, 0], [2025, 0]];
  assert.equal(whyNone(malaria, free), 'free');
  assert.equal(zeroSince(free), 2013);
  assert.match(gapText(malaria, 'Algeria', unit, free), /has met this goal: WHO’s figure has been 0 since 2013\./);
  // Zero in the baseline year but back again: not free of it.
  assert.equal(whyNone(malaria, [[2015, 0], [2025, 0.8]]), 'few');
  assert.match(gapText(malaria, 'Cabo Verde', unit, [[2015, 0.05], [2018, 0], [2025, 0.8]]), /too few cases to project.*0\.8 cases per 1,000 people at risk in 2025/);
  assert.equal(whyNone(malaria, undefined), 'none');
  assert.equal(whyNone(malaria, [[2015, 40], [2020, 30]]), 'none');
  // A vaccine at 0% is not an achievement.
  assert.equal(whyNone(outlookMeasures.find((m) => m.key === 'mcv1'), [[2015, 0], [2025, 0]]), 'none');
});

test('every goal names WHO’s own page for it', () => {
  for (const m of outlookMeasures) assert.match(m.sourceUrl, /^https:\/\/(www\.who\.int\/.+|doi\.org\/.+)/, m.key);
});
