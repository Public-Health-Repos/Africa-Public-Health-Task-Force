import test from 'node:test';
import assert from 'node:assert/strict';
import { targets, judge, kindOf, closeMeans, slugOf, colOf } from '../src/lib/goals.ts';
import { signed } from '../src/lib/atmost.ts';
import { cellOf, scaleOf, placeOn, shortFigure, tallyKinds, sayTally, byMet, byTarget, EDGE } from '../src/lib/onescale.ts';

const T = (id) => targets.find((t) => t.id === id);
const fig = (value, year = 2024, lo, hi) => ({ value, year, ...(lo != null ? { lo, hi } : {}) });
const read = (id, now, first) => { const t = T(id), r = judge(t, { now, first, newest: 2024, level: 80 }); return cellOf(t, r, kindOf(r)); };

test('every target has an address of its own and a short column name', () => {
  assert.equal(new Set(targets.map(slugOf)).size, 13);
  assert.ok(targets.every((t) => /^[a-z0-9-]+$/.test(slugOf(t))));
  assert.ok(targets.every((t) => colOf(t).length <= 18), 'a name that is too long for its column');
});

test('what "Close" means is said for each target, with its own number', () => {
  const say = Object.fromEntries(targets.map((t) => [t.id, closeMeans(t)]));
  assert.deepEqual(say, {
    mmr: 'up to 210', u5: 'up to 37.5', nmr: 'up to 18', mcv: '86% or more', dtp: '81% or more', hbv: 'up to 0.15%', art: '81% or more', hiv: 'at least 81% lower',
    tbt: '81% or more', tbi: 'at least 50% lower, the step set for 2025', mal: 'at least 75% lower, the step set for 2025', ncd: 'at least 30% lower', hwf: '40.1 or more',
  });
});

test('a limit is drawn from 0 to a little past the largest figure and its range', () => {
  const cells = [read('mmr', fig(993, 2023, 718, 1540)), read('mmr', fig(37, 2023, 30, 45))];
  const s = scaleOf(T('mmr'), cells);
  assert.equal(s.min, 0);
  assert.ok(Math.abs(s.max - 1540 * 1.02) < 1e-9);
  assert.equal(s.good, 'left');
  assert.deepEqual(s.ticks.map((t) => t.text), ['0', '500', '1,000', '1,500']);
  assert.ok(Math.abs(s.goal - 140 / s.max) < 1e-12);
  assert.deepEqual(placeOn(s, 993), { at: 993 / s.max, beyond: false });
});

test('one very wide range does not squeeze every country into a corner', () => {
  const s = scaleOf(T('nmr'), [read('nmr', fig(39, 2024, 12, 124)), read('nmr', fig(20, 2024, 15, 30))]);
  assert.ok(Math.abs(s.max - 78 * 1.02) < 1e-9);
  assert.equal(placeOn(s, 124).beyond, true);
  assert.equal(placeOn(s, 39).beyond, false);
});

test('a share of people reached always runs to 100', () => {
  const s = scaleOf(T('dtp'), [read('dtp', fig(41)), read('dtp', fig(99))], '%');
  assert.equal(s.max, 100);
  assert.equal(s.goal, 0.9);
  assert.equal(s.good, 'right');
  assert.deepEqual(s.ticks.map((t) => t.text), ['0%', '20%', '40%', '60%', '80%', '100%']);
});

test('a cut is drawn as the change since the first year, and what lies beyond the edge gets an arrow', () => {
  const cells = [read('mal', fig(54), fig(8, 2015)), read('mal', fig(20), fig(100, 2015)), read('mal', fig(110), fig(100, 2015))];
  const s = scaleOf(T('mal'), cells);
  assert.equal(s.min, -1);
  assert.equal(s.max, EDGE);
  assert.ok(Math.abs(s.goal - 0.1 / 1.5) < 1e-9 && Math.abs(s.step - 0.25 / 1.5) < 1e-9 && Math.abs(s.zero - 1 / 1.5) < 1e-9);
  assert.deepEqual(s.ticks.map((t) => t.text), ['−100%', '−50%', '0', '+50%']);
  assert.deepEqual(placeOn(s, cells[0].x), { at: 1, beyond: true });
  assert.ok(Math.abs(placeOn(s, cells[1].x).at - 0.2 / 1.5) < 1e-9);
});

test('a small cut gets a scale of its own, not the one for malaria', () => {
  const s = scaleOf(T('ncd'), [read('ncd', fig(18), fig(20, 2015)), read('ncd', fig(23), fig(20, 2015))]);
  assert.ok(s.min >= -0.5 && s.max <= 0.3, `${s.min} to ${s.max}`);
  assert.ok(s.goal > 0 && s.goal < 0.5);
});

test('nothing is placed on the scale when it has no mark', () => {
  assert.equal(read('hiv', fig(signed(0.1, '<')), fig(0.4, 2010)).x, null, 'WHO gives only a limit');
  assert.ok(read('hiv', fig(0.1), fig(0.4, 2010)).x < 0, 'a plain 0.1 is a figure');
  assert.equal(read('mal', undefined).x, null);
  assert.equal(read('mmr', fig(100, 2019)).x, null);
});

test('a figure and its year come apart, and a change drops the year it is counted from', () => {
  assert.deepEqual(shortFigure('139 in 2023'), { figure: '139', year: '2023' });
  assert.deepEqual(shortFigure('under 0.1 in 2025'), { figure: 'under 0.1', year: '2025' });
  assert.deepEqual(shortFigure('31% lower than in 2015'), { figure: '31% lower', year: '' });
  assert.deepEqual(shortFigure('6.8 times as high as in 2015'), { figure: '6.8 times as high', year: '' });
  assert.deepEqual(shortFigure('About the same as in 2015'), { figure: 'About the same', year: '' });
  assert.deepEqual(shortFigure('0 in 2015 and 0 in 2025'), { figure: '0 in 2015 and 0 in 2025', year: '' });
  assert.deepEqual(shortFigure('No figure'), { figure: 'No figure', year: '' });
});

test('the counts are said in words, with one and none read correctly', () => {
  assert.equal(sayTally(tallyKinds(['met', 'met', 'near', 'open', 'far', 'far', 'none'])), '2 of 7 countries meet the target. 1 is close, 1 is too close to call, 2 are far from it and 1 is not rated.');
  assert.equal(sayTally(tallyKinds(['met', 'far', 'far']), 'North Africa', 'benchmark'), 'North Africa: 1 of 3 countries meets the benchmark. 2 are far from it.');
  assert.equal(sayTally(tallyKinds(['far', 'far'])), 'None of 2 countries meets the target yet. 2 are far from it.');
  assert.equal(sayTally(tallyKinds(['met', 'met'])), '2 of 2 countries meet the target.');
});

test('the order: most met first, ties by those nearly there and then by name; no mark goes last both ways', () => {
  const c = (k, x = null) => ({ k, label: k, brief: '', x });
  const rows = [
    { name: 'Benin', cells: [c('far', 300), c('far', 1)] }, { name: 'Chad', cells: [c('met', 90), c('none')] },
    { name: 'Angola', cells: [c('met', 120), c('open', 2)] }, { name: 'Djibouti', cells: [c('none'), c('far', 9)] },
  ];
  const names = (f) => [...rows].sort(f).map((r) => r.name[0]).join('');
  assert.equal(names(byMet('best')), 'ACBD');
  assert.equal(names(byMet('worst')), 'BDCA');
  assert.equal(names(byMet('name')), 'ABCD');
  assert.equal(names(byTarget(0, 'left', 'best')), 'CABD');
  assert.equal(names(byTarget(0, 'left', 'worst')), 'BACD');
  assert.equal(names(byTarget(1, 'right', 'best')), 'DABC');
});
