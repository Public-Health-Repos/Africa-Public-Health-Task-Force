/** Every rule of the gate, on small made-up series. The rules on real updates are in gate-history.test.mjs. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { HOLD_DAYS, MISSING_DAYS, abovePopulation, compareNotices, compareSeries, fingerprint, limits, mergeNotices, missingNotices } from '../scripts/lib/gate.mjs';
import { judgeIndicator, judgeMeasure, judgeNotices, judgeRain, judgeReadiness, judgeSurveys } from '../scripts/lib/judge.mjs';

const clone = structuredClone;
const isos = Array.from({ length: 50 }, (_, i) => `C${String(i).padStart(2, '0')}`);
const day = (k, from = '2026-12-01') => new Date(Date.parse(from) + k * 86_400_000).toISOString().slice(0, 10);
/** Fifty countries with twenty calm years. `step` is how much a figure moves in a year. */
const world = (step = 0.02, level = 100) => Object.fromEntries(isos.map((iso, i) => [iso, Array.from({ length: 20 }, (_, k) => [2006 + k, +(level * (1 + i / 50) * (1 - step) ** k).toFixed(2)])]));
const rate = { key: 'x', code: 'X', unit: 'deaths per 100,000 population', kind: 'estimate' };
const share = { ...rate, unit: '% of children' };
const judge = (a, b, more = {}, c = {}) => judgeIndicator({ ...rate, ...more, series: a }, { ...rate, ...more, series: b }, { today: '2026-12-23', ...c });
const says = (v, how, words, person) => {
  assert.equal(v.action, how, v.reasons.join('; '));
  assert.match(v.reasons.join('; '), words);
  if (person != null) assert.equal(Boolean(v.held?.person), person, v.reasons.join('; '));
};
const each = (s, f) => Object.fromEntries(Object.entries(clone(s)).map(([i, l], k) => [i, f(l, i, k) ?? l]));
const newYear = (s, f = (v) => v * 0.98) => each(s, (l) => [...l, [l.at(-1)[0] + 1, +f(l.at(-1)[1]).toFixed(2)]]);

test('the same figures in another order are the same version', () => {
  const a = world();
  const turned = Object.fromEntries(Object.entries(a).reverse());
  assert.equal(fingerprint(a), fingerprint(turned));
  assert.notEqual(fingerprint(a), fingerprint(newYear(a)));
  // So a source that shuffles its answer every day still completes the three days.
  const late = clone(a);
  delete late.C07;
  let held;
  for (let k = 0; k < HOLD_DAYS; k++) {
    const v = judge(a, k % 2 ? Object.fromEntries(Object.entries(late).reverse()) : late, {}, { today: day(k), held });
    assert.equal(v.action, k < HOLD_DAYS - 1 ? 'hold' : 'accept');
    held = v.held;
  }
});

test('two countries that always had the same figures are no news, in whatever order they come', () => {
  const a = world();
  a.C07 = clone(a.C03);
  const turned = Object.fromEntries(Object.entries(newYear(a)).reverse());
  assert.equal(judge(a, turned).action, 'accept', judge(a, turned).reasons.join('; '));
  // Two that had different figures until yesterday are.
  const b = newYear(a);
  b.C09 = clone(b.C11);
  assert.match(judge(a, b).reasons.join('; '), /C09 with C11 now share the same figures/);
});

test('a jump of everything is never accepted by waiting, only by a person', () => {
  const a = world();
  const wrong = newYear(a, (v) => v * 3);
  let held;
  for (let k = 0; k < 20; k++) {
    const v = judge(a, wrong, {}, { today: day(k), held });
    says(v, 'hold', /the middle country's newest figure is 3\.0 times/, true);
    held = v.held;
  }
  assert.equal(held.days.length, 20);
  // The line that a person adds names one version. It lets through that version and no other.
  const approved = [{ version: held.fingerprint, why: 'WHO changed its method; see its note of 1 December.' }];
  const v = judge(a, wrong, {}, { today: day(20), held, approved });
  assert.equal(v.action, 'accept');
  assert.equal(v.approved, approved[0].why);
  assert.equal(judge(a, newYear(a, (x) => x * 3.1), {}, { today: day(20), held, approved }).action, 'hold');
  // Figures that cannot exist are not let through by anybody.
  const impossible = newYear(a, () => 200_000);
  const print = fingerprint({ series: impossible, bySex: null, range: null });
  assert.equal(judge(a, impossible, {}, { approved: [{ version: print, why: 'a slip' }] }).action, 'refuse');
});

test('the limit follows the measure: what is a leap for one is an ordinary year for another', () => {
  const calm = world(0.01);
  const wild = each(world(0.01), (l, _, i) => l.map(([y, v], k) => [y, +(v * (1 + 0.9 * Math.abs(Math.sin(i + k * 2.1)))).toFixed(2)]));
  assert.ok(limits(calm, rate).middle(1) < 1.25);
  assert.ok(limits(wild, rate).middle(1) > limits(calm, rate).middle(1));
  assert.equal(limits(calm, rate).single, 1.4);
  assert.ok(limits(wild, rate).single > 3);
  const up = (s) => newYear(s, (v) => v * 1.4);
  says(judge(calm, up(calm)), 'hold', /middle country/, true);
  // One country with three times the figure: too far for the calm measure, possible for the wild one.
  const one = (s) => each(s, (l, i) => (i === 'C03' ? [...l.slice(0, -1), [l.at(-1)[0], l.at(-1)[1] * 3]] : l));
  says(judge(calm, one(calm)), 'hold', /the newest figure of one country moved much further/, false);
  assert.equal(judge(wild, one(wild)).action, 'accept');
  // In a calm measure one figure at half of what it should be is seen, and a fall by a quarter is an ordinary year.
  const at = (s, f) => each(s, (l, i) => (i === 'C03' ? [...l.slice(0, -1), [l.at(-1)[0], l.at(-1)[1] * f]] : l));
  says(judge(calm, at(calm, 0.5)), 'hold', /the newest figure of one country moved much further than before \(C03/, false);
  assert.equal(judge(calm, at(calm, 0.75)).action, 'accept');
});

test('countries that disappear: a few wait, many need a person', () => {
  const a = world();
  const without = (k) => Object.fromEntries(Object.entries(a).slice(k));
  says(judge(a, without(1)), 'hold', /C00 disappeared/, false);
  says(judge(a, without(5)), 'hold', /5 countries disappeared/, false);
  says(judge(a, without(25)), 'hold', /25 countries disappeared/, true);
  assert.equal(judge(a, {}).action, 'refuse');
  // Three countries that lose only their newest year.
  says(judge(a, each(a, (l, _, i) => (i < 3 ? l.slice(0, -1) : l))), 'hold', /3 countries lost their newest figure/, false);
  says(judge(a, each(a, (l) => l.slice(0, -1))), 'hold', /the newest year went back from 2025 to 2024/, true);
});

test('years: a repeated year, a year to come and last year’s figures under a new date', () => {
  const a = world();
  assert.equal(judge(a, each(a, (l) => [...l, l.at(-1)])).action, 'refuse');
  assert.match(judge(a, each(a, (l) => [...l, [2062, 5]])).reasons.join(), /a year that cannot be right/);
  says(judge(a, newYear(a, (v) => v)), 'hold', /the figures for 2026 are the same as the year before in 100% of countries/, true);
  // Vaccine coverage stays the same from one year to the next in many countries. Where eight in ten have done so before, nine in ten are no surprise.
  const still = Object.fromEntries(isos.map((iso, i) => [iso, Array.from({ length: 20 }, (_, k) => [2006 + k, 60 + (i % 9) + Math.floor((k + (i % 5)) / 5)])]));
  assert.equal(judge(still, each(still, (l, _, i) => [...l, [2026, l.at(-1)[1] + (i % 10 ? 0 : 1)]]), share).action, 'accept');
  says(judge(still, newYear(still, (v) => v), share), 'hold', /the same as the year before in 100% of countries/, true);
});

test('a share in place of per cent, and figures that all fall to nought', () => {
  const a = world(0.01, 45);
  says(judge(a, each(a, (l) => [...l.slice(0, -1), [l.at(-1)[0], +(l.at(-1)[1] / 100).toFixed(2)]]), share), 'hold', /1\.0% of the last one/, true);
  says(judge(a, newYear(a, () => 0), share), 'hold', /fell to 0 in 50 of 50 countries/, true);
});

test('two countries that changed places', () => {
  const a = each(world(), (l, _, i) => l.map(([y, v], k) => [y, +(v + i * 3 + ((i * k) % 7)).toFixed(2)]));
  const b = clone(a);
  [b.C04, b.C05] = [b.C05, b.C04];
  says(judge(a, b), 'hold', /the figures of C04 and C05 changed places/, true);
  // In the newest year only. That can be a coincidence, so it waits for three days, and for close figures not even that.
  const newest = (i, j) => { const d = clone(a); [d[i].at(-1)[1], d[j].at(-1)[1]] = [d[j].at(-1)[1], d[i].at(-1)[1]]; return d; };
  const far = isos.find((i) => a[i].at(-1)[1] / a.C04.at(-1)[1] > 1.25 && a[i].at(-1)[1] / a.C04.at(-1)[1] < 1.38);
  says(judge(a, newest('C04', far)), 'hold', new RegExp(`the newest figures of C04 and ${far} changed places`), false);
  assert.ok(Math.abs(Math.log(a.C05.at(-1)[1] / a.C04.at(-1)[1])) < Math.log(1.2));
  assert.equal(judge(a, newest('C04', 'C05')).action, 'accept');
});

test('figures under another year, for every country or for one', () => {
  const a = each(world(), (l, _, i) => l.map(([y, v], k) => [y, +(v + ((i * k) % 7) / 10).toFixed(2)]));
  const late = (l, by) => { const m = new Map(l); return l.map(([y, v]) => [y, m.get(y - by) ?? v]); };
  for (const [by, words] of [[1, 'one year later'], [3, '3 years later'], [5, '5 years later'], [-1, 'one year earlier'], [-2, '2 years earlier']]) {
    says(judge(a, each(a, (l) => late(l, by))), 'hold', new RegExp(`of the figures are the ones we had, now dated ${words}`), true);
    says(judge(a, each(a, (l, i) => (i === 'C11' ? late(l, by) : l))), 'hold', new RegExp(`the figures of C11 are the ones we had for it, now dated ${words}`), true);
  }
  // Where a figure stays the same for years, "the one we had a year before" means nothing.
  const still = Object.fromEntries(isos.map((iso, i) => [iso, Array.from({ length: 20 }, (_, k) => [2006 + k, 60 + (i % 9) + Math.floor(k / 10)])]));
  assert.equal(judge(still, each(still, (l, i) => (i === 'C11' ? late(l, 1) : l)), share).action, 'accept');
});

test('WHO’s ranges do not vanish or shrink, and neither do its notes on surveys', () => {
  const series = world(), wide = (s, w = 0.2) => each(s, (l) => l.map(([y, v]) => [y, +(v * (1 - w)).toFixed(2), +(v * (1 + w)).toFixed(2)]));
  const surveys = Object.fromEntries(isos.map((i, k) => [i, 2010 + (k % 12)])), c = { today: '2026-12-23' };
  const have = { ...rate, series, range: wide(series), lastSurvey: surveys, smokingOnly: ['C01', 'C02', 'C03', 'C04', 'C05'] };
  const with_ = (more) => judgeIndicator(have, { ...have, ...more }, c);
  const some = (o, keep) => Object.fromEntries(Object.entries(o).filter(([i]) => keep(i)));
  assert.equal(with_({ series: newYear(series), range: wide(newYear(series)) }).action, 'accept');
  // Every figure doubled in level is another matter; a range that grows with its figure is not.
  assert.equal(with_({ range: wide(series, 0.25) }).action, 'accept');
  says(with_({ range: undefined }), 'hold', /WHO's range is missing for 100% of the figures that had one/, true);
  says(with_({ range: wide(series, 0.02) }), 'hold', /WHO's ranges now have 10% of the width they had/, true);
  says(with_({ range: some(have.range, (i) => i !== 'C09') }), 'hold', /WHO's range is missing for C09/, false);
  says(with_({ lastSurvey: undefined }), 'hold', /WHO no longer says when the last survey was in C00/, true);
  says(with_({ lastSurvey: some(surveys, (i) => i !== 'C09') }), 'hold', /WHO no longer says when the last survey was in C09/, false);
  says(with_({ smokingOnly: ['C01', 'C02', 'C03', 'C04'] }), 'hold', /WHO no longer says that only smoking was counted in C05/, false);
  says(with_({ smokingOnly: undefined }), 'hold', /WHO no longer says that only smoking was counted/, true);
  // A warning that WHO writes beside a figure is one of a kind: without it a country can get a place that it must not have.
  const warned = { ...have, caution: { C09: 'interpret with caution' } };
  assert.equal(judgeIndicator(warned, { ...warned }, c).action, 'accept');
  says(judgeIndicator(warned, { ...have }, c), 'hold', /C09/, true);
  // A country with a new survey, and one that now counts all tobacco because of it, is what a person would add by hand.
  assert.equal(with_({ lastSurvey: { ...surveys, C09: 2025 } }).action, 'accept');
  // A country that WHO no longer lists at all is told once, as a country that disappeared.
  const without = some(series, (i) => i !== 'C09');
  says(with_({ series: without, range: some(have.range, (i) => i !== 'C09'), lastSurvey: some(surveys, (i) => i !== 'C09') }), 'hold', /^C09 disappeared$/, false);
});

test('women, men and everybody', () => {
  const both = world();
  const F = each(both, (l) => l.map(([y, v]) => [y, +(v * 0.8).toFixed(2)]));
  const M = each(both, (l) => l.map(([y, v]) => [y, +(v * 1.2).toFixed(2)]));
  const at = (series, bySex, outside) => ({ ...rate, series, bySex, ...(outside && { outside }) });
  const c = { today: '2026-12-23' };
  const old = at(both, { F, M });
  assert.equal(judgeIndicator(old, at(newYear(both), { F: newYear(F), M: newYear(M) }), c).action, 'accept');
  says(judgeIndicator(old, at(both, { F: M, M: F }), c), 'hold', /women and men changed places/, true);
  says(judgeIndicator(old, at(F, { F, M }), c), 'hold', /the figures for everybody are the figures for women/, true);
  says(judgeIndicator(old, at(each(both, (l) => l.map(([y, v]) => [y, v * 1.3])), { F, M }), c), 'hold', /do not lie between women and men/, true);
  says(judgeIndicator(old, at(both, { F, M }, ['C01 2020']), c), 'hold', /outside WHO's own range/, true);
});

test('an odd figure that a person has accepted is not asked about again, but another one is', () => {
  const both = world(), at = (series, F, M, outside) => ({ ...rate, series, bySex: { F, M }, ...(outside && { outside }) }), c = { today: '2026-12-23' };
  const F = each(both, (l) => l.map(([y, v]) => [y, +(v * 0.8).toFixed(2)])), M = each(both, (l) => l.map(([y, v]) => [y, +(v * 1.2).toFixed(2)]));
  // On the site since a person looked at it: one country above both women and men in 2020, and outside WHO's range in 2021.
  const odd = each(both, (l, i) => (i === 'C07' ? l.map(([y, v]) => [y, y === 2020 ? +(v * 1.3).toFixed(2) : v]) : l));
  const have = at(odd, F, M, ['C07 2021']);
  const later = (more) => at(newYear(odd), newYear(F), newYear(M), more ?? ['C07 2021']);
  // Without this the next honest version would wait for a person again, and again after that.
  assert.equal(judgeIndicator(have, later(), c).action, 'accept');
  says(judgeIndicator(have, later(['C07 2021', 'C08 2021']), c), 'hold', /^1 figure lies outside WHO's own range \(C08 2021\)/, true);
  // The same figure with another value, and a second country.
  const moved = later();
  moved.series.C07 = moved.series.C07.map(([y, v]) => [y, y === 2020 ? +(v * 1.02).toFixed(2) : v]);
  says(judgeIndicator(have, moved, c), 'hold', /^1 figure for everybody does not lie between women and men \(C07 2020/, true);
  // A measure in which women and men are alike in most cases, accepted as such.
  const alike = at(both, both, both);
  says(judgeIndicator(have, at(both, both, both), c), 'hold', /women and men have the same figure in 100% of cases/, true);
  assert.equal(judgeIndicator(alike, at(newYear(both), newYear(both), newYear(both)), c).action, 'accept');
});

test('a count of people that has grown larger than the country', () => {
  const people = Object.fromEntries(isos.map((i) => [i, [[2024, 1_000_000], [2025, 1_020_000]]]));
  const unit = { unit: 'people', kind: 'reported', key: 'need' };
  const a = Object.fromEntries(isos.map((i, k) => [i, [[2023, 400_000 + k * 1000], [2024, 410_000 + k * 1000], [2025, 420_000 + k * 1000]]]));
  const b = clone(a);
  b.C09.at(-1)[1] = 1_300_000;
  says(judge(a, b, unit, { people }), 'hold', /the count for C09 is larger than the population/, false);
  assert.deepEqual(abovePopulation(b, people), [{ iso: 'C09', year: 2025, value: 1_300_000, people: 1_020_000 }]);
  // Once it is published it is on the list for the readers, and it does not stop the next update.
  assert.equal(judge(b, newYear(b, (v) => v * 1.01), unit, { people }).action, 'accept');
  // A country that was larger years ago, and whose newest figure was not, is news again.
  const past = clone(a);
  past.C09[0][1] = 1_200_000;
  const again = clone(past);
  again.C09.at(-1)[1] = 1_300_000;
  says(judge(past, again, unit, { people }), 'hold', /the count for C09 is larger than the population/, false);
  // Where the newest figure was larger already, one more year of the same is not.
  const known = clone(a);
  known.C09.at(-1)[1] = 1_300_000;
  assert.equal(judge(known, newYear(known, (v) => v * 1.01), unit, { people }).action, 'accept');
});

test('a World Bank measure in another unit', () => {
  const people = Object.fromEntries(isos.map((i, k) => [i, Array.from({ length: 10 }, (_, y) => [2016 + y, Math.round((2_000_000 + k * 300_000) * 1.025 ** y)])]));
  const m = (series) => ({ key: 'population', unit: 'people', series });
  assert.equal(judgeMeasure(m(people), m(newYear(people, (v) => v * 1.025)), { today: '2026-12-23' }).action, 'accept');
  assert.equal(judgeMeasure(m(people), m(each(people, (l) => l.map(([y, v]) => [y, v / 1000]))), { today: '2026-12-23' }).action, 'refuse');
  const percent = { key: 'poverty', unit: '% of population' };
  const p = each(world(), (l) => l.map(([y, v]) => [y, v / 4]));
  assert.equal(judgeMeasure({ ...percent, series: p }, { ...percent, series: each(p, (l) => l.map(([y, v]) => [y, v * 100])) }, { today: '2026-12-23' }).action, 'refuse');
});

// ------------------------------------------------------------------ Notices

const notice = (id, date, more = {}) => ({ id, url: `https://who/${id}`, title: id, date, countries: ['ZMB'], ...more });
const board = (...items) => ({ items, wider: [] });

test('a new notice is published even when the list it came in is doubted', () => {
  const had = board(notice('d', '2026-12-18'), notice('c', '2026-12-10'), notice('b', '2026-11-20'), notice('a', '2026-11-01'));
  // WHO answers with an old list and one notice that is new to us.
  const now = board(notice('new', '2026-12-12'), notice('a', '2026-11-01'));
  const v = judgeNotices(had, now, { today: '2026-12-23' });
  says(v, 'hold', /the newest notice went back from 2026-12-18 to 2026-12-12/, true);
  assert.deepEqual(v.list.items.map((s) => s.id), ['d', 'new', 'c', 'b', 'a']);
  assert.deepEqual(missingNotices(v.list).map((s) => [s.id, s.missing]), [['d', '2026-12-23'], ['c', '2026-12-23'], ['b', '2026-12-23']]);
});

test('one notice that is no longer on WHO’s list stays, marked, and leaves after three days', () => {
  let shown = board(notice('d', '2026-12-18'), notice('c', '2026-12-10'), notice('b', '2026-11-20'));
  const now = board(notice('d', '2026-12-18'), notice('b', '2026-11-20'));
  for (let k = 0; k < MISSING_DAYS; k++) {
    const v = judgeNotices(shown, now, { today: day(k, '2026-12-23') });
    assert.equal(v.action, 'accept');
    shown = v.list;
    assert.deepEqual(missingNotices(shown).map((s) => [s.id, s.missing]), [['c', '2026-12-23']], `day ${k}`);
  }
  shown = judgeNotices(shown, now, { today: day(MISSING_DAYS, '2026-12-23') }).list;
  assert.deepEqual(shown.items.map((s) => s.id), ['d', 'b']);
  // A notice that comes back loses its mark.
  const back = mergeNotices(board(notice('d', '2026-12-18'), notice('c', '2026-12-10', { missing: '2026-12-23' })), board(notice('d', '2026-12-18'), notice('c', '2026-12-10')), '2026-12-24');
  assert.deepEqual(missingNotices(back), []);
});

test('many notices gone at once: the list is doubted although a new notice stands on top', () => {
  let shown = board(notice('e', '2026-12-18'), notice('d', '2026-12-10'), notice('c', '2026-11-20'), notice('b', '2026-11-10'), notice('a', '2026-11-01'));
  const now = board(notice('new', '2026-12-22'), notice('e', '2026-12-18'), notice('a', '2026-11-01'));
  let held;
  for (let k = 0; k < HOLD_DAYS; k++) {
    const v = judgeNotices(shown, now, { today: day(k, '2026-12-23'), held });
    if (k < HOLD_DAYS - 1) says(v, 'hold', /3 notices that we had are no longer on WHO's list/, false);
    else assert.equal(v.action, 'accept');
    assert.ok(v.list.items.some((s) => s.id === 'new'), 'the new notice is shown on the first day');
    assert.equal(missingNotices(v.list).length, 3);
    [shown, held] = [v.list, v.held];
  }
  // WHO's answer was the same on three days, so the three leave with the next refresh.
  assert.deepEqual(judgeNotices(shown, now, { today: day(HOLD_DAYS, '2026-12-23') }).list.items.map((s) => s.id), ['new', 'e', 'a']);
});

test('a list that was cut short waits for a person, however long, and new notices still come in', () => {
  const all = Array.from({ length: 30 }, (_, i) => notice(`n${String(i).padStart(2, '0')}`, day(-10 * i, '2026-12-20')));
  let shown = board(...all), held;
  for (let k = 0; k < 40; k++) {
    // WHO sends only its newest ten, and one more every week.
    const now = board(...Array.from({ length: Math.floor(k / 7) + 1 }, (_, w) => notice(`w${w}`, day(7 * w, '2026-12-23'))).reverse(), ...all.slice(0, 10));
    const v = judgeNotices(shown, now, { today: day(k, '2026-12-23'), held });
    says(v, 'hold', /20 notices that we had are no longer on WHO's list/, true);
    [shown, held] = [v.list, v.held];
  }
  assert.equal(shown.items.length, 30 + 6);
  assert.equal(held.days.length, 40);
  // A person has looked. The line names this doubt, so it still fits although new notices have come in since.
  const approved = [{ version: held.fingerprint, why: 'WHO now lists only its newest notices.' }];
  const now = board(notice('w9', '2027-01-31'), ...all.slice(0, 10));
  assert.deepEqual(judgeNotices(shown, now, { today: '2027-02-01', held, approved: [{ version: 'another', why: 'x' }] }).action, 'hold');
  const later = judgeNotices(shown, board(notice('w9', '2027-01-31'), ...shown.items.filter((s) => s.id.startsWith('w')), ...all.slice(0, 10)), { today: '2027-02-01', held, approved });
  assert.equal(later.action, 'accept');
  assert.equal(later.list.items.length, 10 + 6 + 1);
});

test('the dates of notices: one correction is taken over, today’s date on all of them is not, and none comes from the future', () => {
  const all = Array.from({ length: 12 }, (_, i) => notice(`n${i}`, day(-20 * i, '2026-12-18'))), today = '2026-12-23';
  const one = judgeNotices(board(...all), board(...all.map((s) => (s.id === 'n4' ? { ...s, date: '2026-10-09' } : s))), { today });
  assert.equal(one.action, 'accept');
  assert.equal(one.list.items.find((s) => s.id === 'n4').date, '2026-10-09');
  const each_ = judgeNotices(board(...all), board(...all.map((s) => ({ ...s, date: today }))), { today });
  says(each_, 'hold', /12 notices that we had now carry another date/, true);
  assert.deepEqual(each_.list.items.map((s) => s.date), all.map((s) => s.date));
  // A slip in the year. The notice keeps the date we had for it; one that is new to us gets the day we first saw it, and keeps that.
  const slip = judgeNotices(board(...all), board(notice('new', '2028-01-02'), ...all.map((s) => (s.id === 'n7' ? { ...s, date: '2027-12-05' } : s))), { today });
  assert.equal(slip.action, 'accept');
  assert.deepEqual(slip.list.items.slice(0, 2).map((s) => [s.id, s.date]), [['new', today], ['n0', '2026-12-18']]);
  assert.equal(slip.list.items.find((s) => s.id === 'n7').date, all[7].date);
  const next = judgeNotices(slip.list, board(notice('new', '2028-01-02'), ...all), { today: '2026-12-24' });
  assert.equal(next.action, 'accept');
  assert.equal(next.list.items[0].date, today);
});

test('an empty list of notices is refused, and a date in the future does not count as the newest', () => {
  const had = board(notice('d', '2026-12-18'), notice('b', '2026-11-20'));
  const v = judgeNotices(had, board(), { today: '2026-12-23' });
  assert.equal(v.action, 'refuse');
  assert.equal(v.list, null);
  const slip = board(notice('z', '2027-12-19'), notice('b', '2026-11-20'));
  assert.match(compareNotices(had, slip, Date.parse('2026-12-23T12:00:00Z')).hold.join(), /went back from 2026-12-18 to 2026-11-20/);
  assert.deepEqual(compareNotices(slip, board(notice('d', '2026-12-18'), notice('b', '2026-11-20'), notice('z', '2027-12-19')), Date.parse('2026-12-23T12:00:00Z')).hold, []);
});

// ------------------------------------------------------------------ Rain, readiness, surveys

const rain = (today, f = (i, k) => ((i * 7 + k * 5) % 11 > 6 ? (i + k) % 23 : 0)) => ({ today, cities: isos.map((iso3, i) => ({ iso3, city: iso3, days: Array.from({ length: 37 }, (_, k) => { const d = day(k - 30, today); return [d, f(i, Math.round(Date.parse(d) / 86_400_000) % 400)]; }) })) });

test('rain: past days do not change, days follow each other and cities differ', () => {
  const a = rain('2026-12-22'), c = { today: '2026-12-23', cities: 50 };
  assert.equal(judgeRain(a, rain('2026-12-23'), c).action, 'accept');
  const wet = (i, k) => ((i * 7 + k * 5) % 11 > 6 ? (i + k) % 23 : 0);
  says(judgeRain(a, rain('2026-12-23', (i, k) => wet(i, k) * 25.4), c), 'hold', /rain that fell on past days is now 25 times what it was/, true);
  says(judgeRain(a, rain('2026-12-23', (i, k) => wet(i + 1, k + 3)), c), 'hold', /past rainy days now have another amount/, true);
  assert.match(judgeRain(a, rain('2026-12-23', (_, k) => k % 9), c).reasons.join(), /every city has the same rain/);
  assert.match(judgeRain(a, rain('2026-10-01'), c).reasons.join(), /today, 2026-12-23, is not among the days/);
  const gap = rain('2026-12-23');
  gap.cities[3].days.splice(10, 1);
  assert.match(judgeRain(a, gap, c).reasons.join(), /the days do not follow each other/);
  const short = rain('2026-12-23');
  short.cities.pop();
  assert.match(judgeRain(a, short, c).reasons.join(), /1 city is missing/);
  // The coming days: ten times the rain that was forecast yesterday for the same days, and no rain anywhere.
  const ahead = (f) => { const b = rain('2026-12-23'); for (const x of b.cities) x.days = x.days.map(([d, v]) => [d, d >= '2026-12-23' ? f(v) : v]); return judgeRain(a, b, c); };
  says(ahead((v) => v * 10), 'hold', /the rain forecast for the same days is now 10 times what it was, all cities together/, true);
  assert.equal(ahead((v) => v * 1.5).action, 'accept');
  assert.match(ahead(() => 0).reasons.join(), /no rain in any city for all of the coming days/);
});

test('a wrong forecast does not let itself in after a week, when no day of it is one we had', () => {
  const a = rain('2026-12-22'), wrong = (today, k) => { const b = rain(today); for (const x of b.cities) x.days = x.days.map(([d, v]) => [d, d >= today ? v * k : v]); return b; };
  let held;
  for (let i = 1; i <= 12; i++) {
    const today = day(i, '2026-12-22'), v = judgeRain(a, wrong(today, 10), { today, cities: 50, held });
    says(v, 'hold', /an average day ahead has \d+ times the rain of an average day in the past month, all cities together/, true);
    held = v.held;
  }
  assert.equal(judgeRain(a, rain('2027-01-03'), { today: '2027-01-03', cities: 50, held }).action, 'accept');
  // A week with twice the rain of the month before it is weather.
  assert.equal(judgeRain(a, wrong('2027-01-03', 2), { today: '2027-01-03', cities: 50 }).action, 'accept');
  assert.equal(judgeRain(a, wrong('2027-01-03', 0.2), { today: '2027-01-03', cities: 50 }).action, 'hold');
});
test('rain in inches does not let itself in when our copy has grown too old to compare', () => {
  const a = rain('2026-12-22'), wet = (i, k) => ((i * 7 + k * 5) % 11 > 6 ? (i + k) % 23 : 0);
  let held;
  const prints = new Set();
  for (let k = 0; k < 90; k++) {
    const today = day(k, '2026-12-23');
    const v = judgeRain(a, rain(today, (i, x) => wet(i, x) / 25.4), { today, cities: 50, held });
    says(v, 'hold', /of what it was/, true);
    held = v.held;
    if (k < 25) prints.add(held.fingerprint);
  }
  // A person who accepts a version has more than three weeks for it.
  assert.equal(prints.size, 1);
  // The right unit again within a month: our copy still knows some of the days, and the new one goes through by itself.
  assert.equal(judgeRain(a, rain('2027-01-10'), { today: '2027-01-10', cities: 50, held }).action, 'accept');
  // After that nothing can be compared any more, and the question stays with a person.
  says(judgeRain(a, rain('2027-03-10'), { today: '2027-03-10', cities: 50, held }), 'hold', /of what it was/, true);
});

test('readiness: scores sent on another scale and countries that are missing', () => {
  const caps = Object.fromEntries(Array.from({ length: 15 }, (_, k) => [`C${k + 1}`, 40 + k * 3]));
  const a = { latestYear: 2025, countries: Object.fromEntries(isos.map((i, k) => [i, { total: [[2023, 40 + k], [2024, 42 + k], [2025, 43 + k]], capYear: 2025, caps }])) };
  const levels = clone(a);
  for (const x of Object.values(levels.countries)) { x.total = x.total.map(([y, v]) => [y, Math.round(v / 20)]); x.caps = Object.fromEntries(Object.entries(x.caps).map(([k, v]) => [k, Math.round(v / 20)])); }
  const c = { today: '2026-12-23' };
  says(judgeReadiness(a, levels, c), 'hold', /the middle score for one capacity is 5\.\d% of what it was/, true);
  const less = clone(a);
  delete less.countries.C00;
  delete less.countries.C01;
  says(judgeReadiness(a, less, c), 'hold', /2 countries disappeared/, false);
  const old = clone(a);
  for (const x of Object.values(old.countries)) x.total.pop();
  old.latestYear = 2024;
  says(judgeReadiness(a, old, c), 'hold', /the newest year went back from 2025 to 2024/, true);
});

test('readiness, area by area: one that falls everywhere, and scores under the name of another area', () => {
  const names = Object.fromEntries(Array.from({ length: 15 }, (_, k) => [`C${k + 1}`, `Area ${k + 1}`]));
  const score = (i, k) => 20 * (1 + ((i * 3 + k * 7 + ((i * k) % 5)) % 5));
  const a = { latestYear: 2025, capacities: names, countries: Object.fromEntries(isos.map((iso, i) => [iso, { total: [[2025, 40 + i]], capYear: 2025, caps: Object.fromEntries(Object.keys(names).map((c, k) => [c, score(i, k)])) }])) };
  const c = { today: '2026-12-23' };
  const change = (f) => { const b = clone(a); Object.values(b.countries).forEach((x, i) => { x.caps = f(x.caps, i); }); return judgeReadiness(a, b, c); };
  says(change((l) => ({ ...l, C4: Math.max(0, l.C4 - 20) })), 'hold', /^the average country moved in Area 4 by 20 points$/, true);
  says(change((l) => Object.fromEntries(Object.keys(l).map((k, i, all) => [k, l[all[(i + 1) % all.length]]]))), 'hold', /^Area 1 has the scores that Area 2 had/, true);
  // An ordinary year: every third country moves by one step, up or down, in some of the areas.
  assert.equal(change((l, i) => Object.fromEntries(Object.entries(l).map(([k, v], j) => [k, (i + j) % 3 ? v : Math.min(100, Math.max(20, v + ((i + j) % 2 ? 20 : -20)))]))).action, 'accept');
});

test('surveys: published figures do not change, and a county is not listed beside its province', () => {
  const units = { fever: '% of young children', stunting: '% of children under 5' };
  const rows = (f = (v) => v) => Array.from({ length: 30 }, (_, i) => [`Area ${i}`, +f(10 + i).toFixed(1), `area-${i}`, null, null, 200 + i]);
  const country = (more = {}) => ({ surveys: { S1: { year: 2014, label: '2014 DHS' }, S2: { year: 2022, label: '2022 DHS' } }, odd: {}, measures: { fever: [{ survey: 'S2', rows: rows() }, { survey: 'S1', rows: rows((v) => v + 3) }], stunting: [{ survey: 'S2', rows: rows((v) => v + 9) }] }, ...more });
  const c = { today: '2026-12-23', units };
  const a = country();
  assert.equal(judgeSurveys(a, country(), c).action, 'accept');
  // The regions of one survey seem to have each other's names: only a person can say whether that is so, and waiting does not let it in.
  const mixed = judgeSurveys(a, country(), { ...c, mixed: 'the names may be mixed up', held: { fingerprint: fingerprint(country().measures), days: ['2026-12-01', '2026-12-02', '2026-12-03'] } });
  assert.deepEqual([mixed.action, mixed.held.person], ['hold', true]);
  const change = (f) => { const b = clone(a); f(b); return judgeSurveys(a, b, c); };
  says(change((b) => { for (const r of b.measures.fever[0].rows.slice(0, 9)) r[1] += 2; }), 'hold', /9 of 90 figures of surveys already published changed/, false);
  says(change((b) => { for (const l of Object.values(b.measures)) for (const s of l) for (const r of s.rows) r[1] *= 1.6; }), 'hold', /the middle figure of surveys already published is 1\.60 times what it was/, true);
  assert.equal(change((b) => { for (const l of Object.values(b.measures)) for (const s of l) for (const r of s.rows) r[1] *= 10; }).action, 'refuse');
  says(change((b) => { b.odd = { S2: 200 }; }), 'hold', /more people than the whole country \(2022 DHS: 200%\)/, true);
  says(change((b) => { b.measures.fever[0].rows.splice(0, 8); }), 'hold', /8 of 90 regional figures disappeared/, false);
  says(change((b) => { b.measures.fever.pop(); delete b.surveys.S1; }), 'hold', /a survey disappeared \(2014 DHS\)/, false);
  // The figure for the whole country is new in our file. That it appears is no change, and one that is impossible is.
  assert.equal(change((b) => { for (const l of Object.values(b.measures)) for (const s of l) s.whole = [20, null, null, 900]; }).action, 'accept');
  assert.equal(change((b) => { b.measures.fever[0].whole = [240, null, null, 900]; }).action, 'refuse');
  // A region that only got another name, and a new survey, are ordinary.
  assert.equal(change((b) => { for (const r of b.measures.fever[0].rows) r[0] = `${r[0]} (new name)`; }).action, 'accept');
  assert.equal(change((b) => { b.surveys.S3 = { year: 2026, label: '2026 DHS' }; b.measures.fever.unshift({ survey: 'S3', rows: rows((v) => v / 2) }); }).action, 'accept');
});

test('a new survey in another unit waits for a person, and one that is only far from the last one waits three days', () => {
  const keys = ['fever', 'stunting', 'water', 'electricity', 'anc4', 'wasting', 'ari'], units = Object.fromEntries(keys.map((k) => [k, '% of people']));
  const rows = (f = 1) => Array.from({ length: 12 }, (_, i) => [`Area ${i}`, +((20 + i) * f).toFixed(3), `area-${i}`, null, null, 200 + i]);
  const a = { surveys: { S1: { year: 2020, label: '2020 DHS' } }, odd: {}, measures: Object.fromEntries(keys.map((k) => [k, [{ survey: 'S1', rows: rows() }]])) };
  const next = (f) => ({ surveys: { ...a.surveys, S2: { year: 2026, label: '2026 DHS' } }, odd: {}, measures: Object.fromEntries(keys.map((k) => [k, [{ survey: 'S2', rows: rows(f) }, ...a.measures[k]]])) });
  const c = { today: '2026-12-23', units };
  says(judgeSurveys(a, next(0.01), c), 'hold', /the new survey \(2026 DHS\) is 1\.0% of the survey before it/, true);
  says(judgeSurveys(a, next(0.5), c), 'hold', /the new survey \(2026 DHS\) is 50% of the survey before it/, false);
  assert.equal(judgeSurveys(a, next(0.8), c).action, 'accept');
});

test('an ordinary update of a normal measure goes through at once', () => {
  const a = world();
  assert.deepEqual(judge(a, newYear(a)), { action: 'accept', reasons: [] });
  // WHO works out the whole past again: small changes everywhere.
  assert.equal(judge(a, each(newYear(a), (l, _, i) => l.map(([y, v]) => [y, +(v * (1 + ((i % 7) - 3) / 60)).toFixed(2)]))).action, 'accept');
  assert.deepEqual(compareSeries(a, newYear(a), rate), { refuse: [], hold: [] });
});
