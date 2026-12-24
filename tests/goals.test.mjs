// The 13 health targets, and the one stated rule for each.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { targets, dated, benchmarks, judge, workforceOf, aimText, rowOf, lineOf, changeText, statusLabel, MAX_AGE } from '../src/lib/goals.ts';
import { allForPages } from '../src/lib/figures.ts';
import { signed } from '../src/lib/atmost.ts';

const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url)));
const indicators = allForPages(read('../src/data/generated/indicators.json').indicators);
const T = (id) => targets.find((t) => t.id === id);
const facts = (value, more = {}) => ({ now: { value, year: 2025, ...more.now }, newest: 2025, level: 95, ...more, ...(more.now ? { now: { value, year: 2025, ...more.now } } : {}) });
const cut = (first, now, more = {}) => ({ first: { value: first, year: 2015, ...more.first }, now: { value: now, year: 2025, ...more.now }, newest: 2025, level: 95 });

test('11 targets have a date and 2 are benchmarks', () => {
  assert.equal(targets.length, 13);
  assert.deepEqual(benchmarks.map((t) => t.id), ['mcv', 'hwf']);
  assert.equal(dated.length, 11);
  assert.equal(new Set(targets.map((t) => t.id)).size, 13);
  for (const t of targets) {
    assert.ok(t.key === 'workforce' || indicators[t.key], t.id);
    assert.match(t.sourceUrl, /^https:\/\/(www\.who\.int|doi\.org)\//);
    assert.ok(t.kind === 'cut' ? t.cut > 0 && t.baseYear : t.threshold > 0, t.id);
    assert.equal(/\bby 20\d\d\b/.test(t.goal), t.due != null, `${t.id}: a goal says its year, and a benchmark has none`);
  }
});
test('a figure never reads as the line it has just missed', () => {
  // "Close" ends at 18 for newborn deaths. 18.07 is past it, so it is not printed as 18.
  const past = judge(T('nmr'), facts(18.07)), on = judge(T('nmr'), facts(18));
  assert.deepEqual([past.status, on.status], ['far', 'near']);
  assert.match(past.note, /^18\.1 /);
  assert.match(on.note, /^18 /);
  assert.equal(past.brief, '18.1 in 2025');
  assert.match(judge(T('nmr'), facts(12.04)).note, /^12\.0 .* Target: 12 or less/, 'the line keeps its own form');
  assert.match(judge(T('nmr'), facts(11.96)).note, /^12 /, 'a figure on the good side reads as it is');
  assert.match(judge(T('mcv'), facts(94.96)).note, /^95\.0%/);
  assert.match(judge(T('u5'), facts(43)).note, /^43 /);
});
test('the measles target is for two doses', () => {
  assert.equal(T('mcv').key, 'mcv2');
  assert.match(T('mcv').quote, /two measles vaccine doses/);
  assert.equal(judge(T('mcv'), facts(95)).status, 'met');
  assert.equal(judge(T('mcv'), facts(86)).status, 'near');
  assert.equal(judge(T('mcv'), facts(85)).status, 'far');
});
test('0% with two doses is never told as 0% vaccinated', () => {
  const none = judge(T('mcv'), facts(0));
  assert.equal(none.note, '0% of children with two doses in 2025. Benchmark: 95% or more.');
  assert.match(T('mcv').short, /two doses/);
});
test('a second measles dose that a country does not offer is told as that, not as a failure to reach children', () => {
  const never = judge(T('mcv'), facts(0, { allZero: true }));
  assert.equal(never.status, 'far');
  assert.equal(never.label, 'No second dose yet');
  // The zeros are all we hold, so the words do not state what is in a country's programme.
  assert.match(never.why, /^WHO gives 0% in every year, so the second dose does not seem to be offered there yet\.$/);
  assert.equal(judge(T('mcv'), facts(0)).label, statusLabel.far, 'a single year of 0% is a figure like any other');
  assert.equal(judge(T('u5'), facts(0, { allZero: true })).status, 'met', 'and zeros mean something else for other targets');
});
test('a target in a few words, for the printed brief', () => {
  assert.deepEqual(['mmr', 'mcv', 'hbv', 'hiv', 'ncd', 'hwf'].map((id) => aimText(T(id))), ['Target: 140 or less', 'Benchmark: 95% or more', 'Target: 0.1% or less', 'Target: 90% lower', 'Target: one third lower', 'Benchmark: 44.5 or more']);
});
test('a row of the printed brief: what is counted, the figure, its year, and what to reach', () => {
  const row = (id, now, more = {}) => { const t = T(id), x = rowOf(t, judge(t, facts(now, more))); return [x.name, x.per, x.now, x.when, x.goal].join(' | '); };
  assert.equal(row('mmr', 85), 'Maternal deaths | per 100,000 births | 85 | in 2025 | 140 or less');
  assert.equal(row('mcv', 0, { allZero: true }), 'Measles vaccine, two doses |  | No second dose yet |  | 95% or more');
  assert.equal(row('hwf', 18.3), 'Health workers | per 10,000, our own sum | 18.3 | in 2025 | 44.5 or more', 'WHO gives doctors and nurses apart, so the total is not its figure');
  assert.equal(row('hiv', 3.5, { first: { value: 10, year: 2010 } }), 'New HIV infections | since 2010 | 65% lower |  | 90% lower');
  assert.equal(row('tbi', 10.02, { first: { value: 10, year: 2015 } }), 'New TB cases | since 2015 | No change |  | 80% lower', 'one line in a narrow column');
  assert.equal(row('ncd', 25, { first: { value: 10, year: 2015 } }), 'Early chronic-disease death | since 2015 | 2.5 times as high |  | a third lower');
  assert.equal(row('mal', 0, { first: { value: 0, year: 2015 }, allZero: true }), 'Malaria | since 2015 | No malaria |  | 90% lower');
  assert.equal(row('mal', 2, { first: { value: 0, year: 2015 } }), 'Malaria | since 2015 | Too few cases |  | 90% lower', 'three lines in that column cost the sheet its room');
  // Whatever a country's figures are, every row says something in its name, its figure and its goal.
  for (const t of targets) for (const r of [judge(t, facts(1)), judge(t, { newest: 2025, level: 95 }), judge(t, { ...facts(1), newest: 2032 })]) { const x = rowOf(t, r); for (const said of [x.name, x.now, x.goal]) assert.match(said, /[a-z0-9]/i); }
});
test('a closed line on a phone says what is counted', () => {
  const line = (id, now, more = {}) => { const t = T(id); return lineOf(t, judge(t, facts(now, more))); };
  assert.equal(line('u5', 85), '85 per 1,000 births in 2025');
  assert.equal(line('mmr', 85), '85 per 100,000 births in 2025');
  assert.equal(line('hwf', 18.3), '18.3 per 10,000 people in 2025');
  assert.equal(line('mcv', 91), '91% in 2025', 'a share has its sign already');
  assert.match(line('hiv', 3.5, { first: { value: 10, year: 2010 } }), /^65% lower than in 2010$/);
  for (const t of targets) assert.match(lineOf(t, judge(t, { newest: 2025, level: 95 })), /[a-z]/i, `${t.id} without a figure`);
});
test('a limit is met at the line, close up to half above it, and far beyond', () => {
  assert.equal(judge(T('u5'), facts(25)).status, 'met');
  assert.equal(judge(T('u5'), facts(25.4)).status, 'near');
  assert.equal(judge(T('u5'), facts(37.5)).status, 'near');
  assert.equal(judge(T('u5'), facts(38)).status, 'far');
});
test('a figure whose range leaves the answer open is too close to call, on both sides of the line', () => {
  for (const v of [23, 27]) {
    const r = judge(T('u5'), facts(v, { now: { lo: v - 6, hi: v + 6 } }));
    assert.deepEqual([r.status, r.label, r.tooClose], ['near', 'Too close to call', true]);
    assert.match(r.why, /1 chance in 10/);
  }
  assert.equal(judge(T('u5'), facts(15, { now: { lo: 12, hi: 18 } })).status, 'met');
});
test('a range that goes above 100% is explained, because a share cannot', () => {
  const tb = judge(T('tbt'), facts(75, { now: { lo: 46, hi: 150 } }));
  assert.match(tb.why, /WHO’s range, 46% to 150%, leaves more than 1 chance in 10 .* Above 100% means that more people were treated than WHO thinks fell ill\.$/);
  assert.doesNotMatch(judge(T('tbt'), facts(88, { now: { lo: 80, hi: 97 } })).why, /Above 100%/);
});
test('an end of WHO’s range that is only a limit is not told as an exact figure', () => {
  const hiv = targets.find((t) => t.key === 'art_coverage');
  assert.match(judge(hiv, facts(91, { now: { lo: 84, hi: signed(98, '>') } })).why, /^WHO’s range, 84% to over 98%, leaves/);
  assert.match(judge(hiv, facts(91, { now: { lo: 84, hi: 98 } })).why, /^WHO’s range, 84% to 98%, leaves/);
});
test('an old figure is not rated', () => {
  const r = judge(T('hwf'), { now: { value: 84, year: 2025 - MAX_AGE - 1 }, newest: 2025, level: 95 });
  assert.deepEqual([r.status, r.label, r.old], ['none', 'Old figure', true]);
  assert.equal(judge(T('hwf'), { now: { value: 84, year: 2025 - MAX_AGE }, newest: 2025, level: 95 }).status, 'met');
});
test('doctors, nurses and midwives are added up for one year, the newest that has both figures', () => {
  // As WHO gives them: the newest figure for doctors in Liberia is from 2022, and the newest for nurses and midwives from 2024.
  const doctors = { LBR: [[2021, 1.5], [2022, 1.78]], KEN: [[2024, 2.4]], AAA: [[2020, 1]] };
  const nurses = { LBR: [[2022, 10.07], [2024, 8.35]], KEN: [[2024, 12]], AAA: [[2021, 9]] };
  const lbr = workforceOf('LBR', doctors, nurses);
  assert.deepEqual(lbr.now, { year: 2022, value: 11.85 }, 'not 10.13, which is no year’s figure');
  assert.equal(lbr.newest, 2024, 'the newest year that any country has both for');
  assert.equal(judge(T('hwf'), lbr).note, '11.9 per 10,000 people in 2022. Benchmark: 44.5 or more.');
  assert.match(T('hwf').means, /our own sum of two WHO figures for the same year\.$/);
  // Two figures that share no year make no total, and the words do not say that WHO has no figure.
  const none = judge(T('hwf'), workforceOf('AAA', doctors, nurses));
  assert.deepEqual([none.label, none.note], ['No figure', 'WHO gives no year that has both figures, one for doctors and one for nurses and midwives.']);
  assert.equal(workforceOf('BBB', doctors, nurses).now, undefined);
  // The same on WHO's real figures: every total is the sum of two figures of its own year, and no later year has both.
  const [d, n] = [indicators.doctors.series, indicators.nurses.series];
  for (const iso of Object.keys(d)) {
    const { now } = workforceOf(iso, d, n);
    const at = (s) => s[iso]?.find(([y]) => y === now?.year)?.[1];
    if (now) assert.ok(Math.abs(at(d) + at(n) - now.value) < 1e-9, `${iso} in ${now.year}`);
    assert.ok(!d[iso].some(([y]) => y > (now?.year ?? 0) && n[iso]?.some(([x]) => x === y)), iso);
  }
});
test('the words under the targets do not call every figure new', async () => {
  // Fifteen countries have a total for health workers from 2022 or before (Sudan's is from 2015).
  const { methodOf } = await import('../src/lib/methods.ts');
  const says = methodOf('targets').assumes.find((x) => x.includes('years old'));
  assert.equal(says, 'Most of the latest figures are one to three years old, and some for health workers are older. Recent gains and setbacks do not show yet.');
});
test('a cut with a step: behind it, past it, and complete', () => {
  assert.equal(judge(T('mal'), cut(100, 40)).label, 'Behind the 2025 step');
  assert.equal(judge(T('mal'), cut(100, 40)).status, 'far');
  assert.equal(judge(T('mal'), cut(100, 20)).label, 'Past the 2025 step');
  assert.equal(judge(T('mal'), cut(100, 20)).status, 'near');
  assert.equal(judge(T('mal'), cut(100, 10)).status, 'met');
  assert.equal(judge(T('tbi'), cut(100, 50)).label, 'Past the 2025 step');
  assert.equal(judge(T('tbi'), cut(100, 51, { first: { lo: 60, hi: 150 }, now: { lo: 30, hi: 80 } })).label, '2025 step: too close to call');
});
test('a cut without a step is close at nine tenths of it', () => {
  const hiv = (a, b) => judge(T('hiv'), { first: { value: a, year: 2010 }, now: { value: b, year: 2025 }, newest: 2025, level: 95 });
  assert.equal(hiv(10, 1).status, 'met');
  assert.equal(hiv(10, 1.9).status, 'near');
  assert.equal(hiv(10, 2).status, 'far');
  assert.match(T('hiv').note, /step for 2025 is a single number for the whole world/);
});
test('no malaria is not a missed target, and a start close to nought gives no percentage', () => {
  const none = judge(T('mal'), { first: { value: 0, year: 2015 }, now: { value: 0, year: 2025 }, newest: 2025, level: 95, allZero: true });
  assert.deepEqual([none.status, none.label], ['none', 'No malaria']);
  const few = judge(T('mal'), cut(0.05, 0.8));
  assert.deepEqual([few.status, few.label], ['none', 'Too few cases to compare']);
  for (const r of [none, few]) assert.doesNotMatch(`${r.note} ${r.why} ${r.brief}`, /\d%/);
});
test('a figure that WHO gives only as a limit is not read as exact', () => {
  const hiv = (first, now) => judge(T('hiv'), { first: { value: first, year: 2010 }, now: { value: now, year: 2025 }, newest: 2025, level: 95 });
  const few = signed(0.1, '<');
  // The start, the latest figure, or both are only "under 0.1": nobody knows how far there is to go.
  for (const [first, now] of [[few, few], [few, signed(0.01, '<')], [0.43, few], [few, 0.05]]) {
    const r = hiv(first, now);
    assert.deepEqual([r.status, r.label, r.limit, r.fall, r.need], ['none', 'Only a limit is known', true, undefined, undefined], `${first} to ${now}`);
    assert.match(r.note, /That is too rough to say how far there is to go\.$/);
    assert.doesNotMatch(`${r.note} ${r.brief}`, /%|lower|higher/);
  }
  assert.equal(hiv(0.43, few).note, '0.43 in 2010 and under 0.1 per 1,000 people without HIV in 2025. That is too rough to say how far there is to go.');
  assert.equal(hiv(few, few).brief, 'Under 0.1 in 2025');
  // From "under 0.1" to a plain 0.1, as in Sudan: by how much it rose nobody knows, but it has not fallen.
  for (const [now, says] of [[0.1, '0.1'], [0.3, '0.3']]) {
    const r = hiv(few, now);
    assert.deepEqual([r.status, r.label, r.why, r.brief, r.fall, r.need, r.limit], ['far', 'Far from target', 'Nothing has been cut yet.', 'Not lower than in 2010', undefined, undefined, undefined]);
    assert.equal(r.note, `Not lower than in 2010: from under 0.1 to ${says} per 1,000 people without HIV in 2025. Target: 90% lower by 2030.`);
  }
  // A plain 0.1, as WHO gives it for Eritrea, is a figure like any other.
  assert.deepEqual([hiv(0.43, 0.1).label, hiv(0.43, 0.1).limit], ['Far from target', undefined]);
  // Unless the limit itself already meets the goal.
  const met = hiv(1.2, few);
  assert.deepEqual([met.status, met.brief], ['met', 'At least 92% lower than in 2010']);
  assert.match(met.note, /from 1\.2 to under 0\.1 per 1,000 people without HIV in 2025/);
  const art = judge(T('art'), facts(signed(98, '>')));
  assert.deepEqual([art.status, art.brief], ['met', 'Over 98% in 2025']);
  assert.match(art.note, /^Over 98% of people living with HIV in 2025\. Target: 90% or more by 2025\.$/);
});
test('a change is never written as a percentage above 100', () => {
  assert.equal(changeText(100, 69, 2015), '31% lower than in 2015');
  assert.equal(changeText(100, 112, 2015), '12% higher than in 2015');
  assert.match(changeText(2.6, 56, 2015), /^2\d times as high as in 2015$/);
  assert.doesNotMatch(changeText(0.05, 0.8, 2015), /%/);
});
test('every country gets a mark or a reason on every target, in clean words', () => {
  const isos = read('../src/data/countries.json').map((c) => c.iso3);
  for (const t of targets.filter((x) => x.key !== 'workforce')) {
    const ind = indicators[t.key];
    const newest = Math.max(...Object.values(ind.series).map((s) => s.at(-1)[0]));
    for (const iso of isos) {
      const s = ind.series[iso] ?? [];
      const get = (p) => { if (!p) return undefined; const r = (ind.range?.[iso] ?? []).find((x) => x[0] === p[0]); return { value: p[1], year: p[0], lo: r?.[1], hi: r?.[2] }; };
      const since = s.filter(([y]) => y >= (t.baseYear ?? 0));
      const r = judge(t, { now: get(s.at(-1)), first: get(s.find(([y]) => y === t.baseYear)), newest, level: 95, allZero: t.kind === 'cut' && since.length > 0 && since.every(([, v]) => v === 0) });
      const all = `${r.label}. ${r.note} ${r.why} ${r.brief}`;
      assert.doesNotMatch(all, /NaN|undefined|null|Infinity|\.\.|  | ,|-\d/, `${t.id} ${iso}: ${all}`);
      assert.ok(r.status === 'none' || statusLabel[r.status], iso);
      assert.ok(r.label.length <= 30, r.label);
    }
  }
});
