/** The site's projection code against an independent Python version (tests/reference/forecast.py). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fit, slim, sampleFutures, outlook, chance, back, forward, gapOf, yearlyCut, whatIf, precedent, reliability, recentCuts, jump, nearest, paceFrom } from '../src/lib/forecast.ts';
import { signed } from '../src/lib/atmost.ts';
import { aimFor, outlookMeasures, chanceText, chanceShort, chanceWord, cellColour, futuresText, inHundred, toneOf, exactOnly, peopleOf, whyNone, gapText, zeroSince } from '../src/lib/aims.ts';

const load = (f) => JSON.parse(readFileSync(new URL(`./fixtures/${f}.json`, import.meta.url)));
const sample = load('series');
const expected = load('forecast-reference');
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${what}: ours ${a}, Python ${b}`);

for (const [key, { scale, series }] of Object.entries(sample)) {
  test(`${key}: same blends, same track record, same outlook as Python`, () => {
    const e = expected[key];
    const m = fit(series, scale, { line: () => (scale === 'log' ? 25 : 90) });
    assert.equal(m.horizon, e.horizon);
    assert.equal(m.track.n, e.n);
    assert.equal(m.track.goalStated.length, e.n);
    assert.deepEqual(m.blends.map((s) => [s.own, s.africa, s.years]), e.blends);
    near(m.widen, e.widen, 1e-9, 'widening');
    assert.equal(m.track.worth, Math.round(e.worth), 'separate checks');
    near(m.track.goalStated.reduce((a, b) => a + b, 0) / e.n, e.said, 1e-6, 'chances at the goal');
    for (const k of ['ratio', 'crps', 'typicalMiss', 'caughtRaw', 'caught']) near(m.track[k], e[k], 1e-6, k);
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
  assert.ok(o.futures.length > 500 && sampleFutures(o, { type: 'max', value: 40 }).length === 100);
  assert.ok(o.futures.every((f) => f.iso !== 'ZMB'));
});

test('it learns from countries that stood at a similar level', () => {
  const cases = Array.from({ length: 100 }, (_, i) => i);
  assert.deepEqual(nearest(cases, (c) => c, 0, 0.5), cases.slice(0, 50));
  assert.equal(nearest(cases, (c) => c, 0, 0.1).length, 40, 'never fewer than 40');
  assert.equal(nearest(cases, () => 7, 7, 0.5).length, 100, 'ties are all kept, so the order of the countries cannot matter');
  const { series, scale } = sample.art_coverage;
  const m = fit(series, scale);
  const low = outlook(m, m.isos.reduce((a, b) => (m.matrix.raw[m.isos.indexOf(b)].at(-1) < m.matrix.raw[m.isos.indexOf(a)].at(-1) ? b : a)));
  const levels = low.futures.map((f) => new Map(series[f.iso]).get(f.from));
  const all = m.paths.map((p) => back(scale)(p.level));
  assert.ok(levels.reduce((a, b) => a + b, 0) / levels.length < all.reduce((a, b) => a + b, 0) / all.length);
});

test('the dip of 2020 and 2021 is never the start of a pace, and one odd year is not taken for a trend', () => {
  assert.deepEqual([[2023, 3], [2023, 5], [2024, 3], [2025, 5], [2025, 3], [2019, 3]].map(([y, k]) => paceFrom(y, k)), [2019, 2018, 2019, 2019, 2022, 2016]);
  const years = Array.from({ length: 24 }, (_, i) => 2000 + i);
  // Thirty countries that never change, except for a dip in 2020 and 2021.
  const flat = Object.fromEntries(Array.from({ length: 30 }, (_, c) => [`C${c}`, years.map((y) => [y, (20 + c) * (y === 2020 || y === 2021 ? 0.8 : 1)])]));
  const o = outlook(fit(flat, 'log'), 'C5');
  near(o.middle.at(-1), 25, 0.02, 'coming back from the dip is not a rise');
  near(recentCuts(flat, 'log')[0].cut, 0, 1e-9, 'nor in the pace shown to the reader');
  // One country had a crisis in 2018, the first year of its five.
  flat.C5 = years.map((y) => [y, y === 2018 ? 90 : 25]);
  near(recentCuts(flat, 'log').find((c) => c.iso === 'C5').cut, 0, 1e-9, 'recovery is not a pace');
  assert.equal(recentCuts(flat, 'log')[0].from, 2018);
});

test('a goal where some countries have no exact figure left still opens', () => {
  const s = { AAA: [[2018, 10], [2019, 10], [2025, 5]], BBB: [] };
  assert.deepEqual(recentCuts(s, 'log').map((c) => c.iso), ['AAA']);
  assert.deepEqual(precedent(s, 'log', 0, 5).countries, []);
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
    const few = sampleFutures(b, aim);
    assert.equal(new Set(few).size, 100, 'every future is used once');
    assert.equal(few.filter((f) => f.values.at(-1) <= aim.value).length, inHundred(chance(b, aim)), 'as many of the 100 shown reach the goal as the chance says');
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

test('a chance has one number, and every word and colour follows it', () => {
  const said = new Map();
  for (let i = 0; i <= 1000; i++) {
    const p = i / 1000;
    const short = chanceShort(p);
    const number = short === '<5' ? 'under 5' : short === '>95' ? 'over 95' : `about ${short}`;
    assert.equal(chanceText(p), `${number} in 100`);
    assert.equal(futuresText(p), `${number.replace('under', 'fewer than').replace('over', 'more than')} of 100 possible futures`);
    // What a reader can check with the legend: likely is 65 in 100 or more, unlikely is less than 35.
    const n = short === '<5' ? 0 : short === '>95' ? 100 : Number(short);
    assert.equal(toneOf(p), n >= 65 ? 'likely' : n >= 35 ? 'mid' : 'low', `${p}`);
    said.set(short, new Set([...(said.get(short) ?? []), `${chanceWord(p)} ${cellColour(p)} ${toneOf(p)}`]));
    // Files and buttons keep only the whole number out of 100. It has to give the same words.
    assert.equal(chanceShort(inHundred(p) / 100), short, `${p}`);
    assert.equal(toneOf(inHundred(p) / 100), toneOf(p), `${p}`);
  }
  for (const [short, words] of said) assert.equal(words.size, 1, `${short} in 100 has two meanings: ${[...words]}`);
});

test('a country whose every figure is only a limit is left out, not kept with an empty line', () => {
  const hiv = outlookMeasures.find((m) => m.key === 'hiv_incidence');
  assert.deepEqual(exactOnly(hiv, { DZA: [[2024, signed(0.1, '<')], [2025, signed(0.1, '<')]], ZMB: [[2025, 2.1]], ERI: [[2025, 0.1]] }), { ZMB: [[2025, 2.1]], ERI: [[2025, 0.1]] });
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
  // Next to nothing in the baseline year: the same rule as the health targets, so that two pages never disagree about one country.
  const tiny = [[2015, 0.31], [2020, 0.4], [2025, 1.96]];
  assert.equal(aimFor(malaria, tiny), null);
  assert.equal(whyNone(malaria, tiny), 'few');
  assert.equal(gapText(malaria, 'Botswana', unit, tiny), 'This goal counts from 2015, and WHO’s figure for Botswana was only 0.31 cases per 1,000 people at risk in that year. A percentage of so small a number would mislead. In 2025 the figure was 1.96.');
  assert.ok(aimFor(malaria, [[2015, 0.6], [2025, 0.5]]), 'a start that prints as 1 has a goal');
  assert.equal(whyNone(malaria, undefined), 'none');
  assert.equal(whyNone(malaria, [[2015, 40], [2020, 30]]), 'none');
  // A vaccine at 0% is not an achievement.
  assert.equal(whyNone(outlookMeasures.find((m) => m.key === 'mcv1'), [[2015, 0], [2025, 0]]), 'none');
});

test('every goal names WHO’s own page for it', () => {
  for (const m of outlookMeasures) assert.match(m.sourceUrl, /^https:\/\/(www\.who\.int\/.+|doi\.org\/.+)/, m.key);
});
