// The words of a chart: its label, its sentence and its table, all worked out from its own numbers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { exact, chartLabel, chartSentence, chartTable } from '../src/lib/chartwords.ts';
import { renderLineChart } from '../src/lib/linechart.ts';

const years = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const chart = (values, more = {}, from = 2000) => ({ x: years(from, from + values.length - 1), xFmt: 'year', series: [{ name: 'Zambia', values, slot: 1 }], ...more });

test('a number that is not zero is never written as zero', () => {
  assert.equal(exact(0.04, 1), 'under 0.1');
  assert.equal(exact(0.4, 0), 'under 1');
  assert.equal(exact(0, 1), '0');
  assert.equal(exact(-0, 0), '0');
  assert.equal(exact(1234567.4), '1,234,567');
  assert.equal(exact(12, 1), '12');
  assert.equal(exact(12, 1, true), '12.0');
});

test('the sentence says where the line starts, where it ends and its lowest year', () => {
  assert.equal(chartSentence(chart([212, 180, 150, 110, 118])), 'Fell from 212 in 2000 to 118 in 2004, with the lowest value, 110, in 2003.');
  assert.equal(chartSentence(chart([212, 180, 150, 118])), 'Fell from 212 in 2000 to 118 in 2003.');
  assert.equal(chartSentence(chart([45, 40, 85, 80], { yLabel: '% of children' })), 'Rose from 45% in 2000 to 80% in 2003, with the lowest value, 40%, in 2001 and the highest, 85%, in 2002.');
});

test('a tie names every year, or says how many there are', () => {
  assert.match(chartSentence(chart([200, 100, 150, 100, 120])), /the lowest value, 100, in 2001 and 2003\./);
  assert.match(chartSentence(chart([200, 100, 100, 100, 120])), /the lowest value, 100, from 2001 to 2003\./);
  assert.match(chartSentence(chart([200, 100, 100, 150, 100, 120])), /the lowest value, 100, in 3 different years\./);
});

test('reported numbers that jump are never told as a rise or a fall', () => {
  const s = (values, more = {}) => chartSentence(chart(values, { jumps: true, ...more }));
  assert.equal(s([572, 31, 2574, 290]), 'Was lowest in 2001 (31) and highest in 2002 (2,574). In 2003 it was 290.');
  // The latest figure is not told twice.
  assert.equal(s([572, 31, 2574]), 'Was lowest in 2001 (31) and highest in 2002 (2,574).');
  assert.equal(s([0, 0, 0, 0]), 'Was 0 in every year with a figure.');
  assert.equal(s([5, null, null]), 'Was 5 in 2000, the only year with a figure.');
  const total = chartSentence({ x: [2000, 2001, 2002, 2003], xFmt: 'year', jumps: true, series: [{ name: 'African total', values: [9, 4, 20, 7], slot: 'muted' }] });
  assert.equal(total, 'The African total was lowest in 2001 (4) and highest in 2002 (20). In 2003 it was 7.');
  assert.doesNotMatch(total, /rose|fell/);
});

test('a small difference is not called a rise or a fall', () => {
  assert.equal(chartSentence(chart([100, 101])), 'Was about the same in 2001 (101) as in 2000 (100).');
  assert.equal(chartSentence(chart([100, 60, 140, 100])), 'Was 100 in both 2000 and 2003. Between them it was lowest in 2001 (60) and highest in 2002 (140).');
  // Less than one point of a percentage, unless that is a large part of it.
  assert.match(chartSentence(chart([80, 80.8], { yLabel: '% of births', decimals: 1 })), /about the same/);
  assert.equal(chartSentence(chart([1.2, 0.6], { yLabel: '% of children', decimals: 1 })), 'Fell from 1.2% in 2000 to 0.6% in 2001.');
});

test('figures made with an older method are never compared with newer ones', () => {
  const s = chartSentence(chart([100, 90, 300, 280], { breakAt: 2002 }));
  assert.equal(s, 'Fell from 300 in 2002 to 280 in 2003. Figures before 2002 were made with another method, so they are not compared.');
  assert.doesNotMatch(s, /from 100/);
  assert.match(chartSentence(chart([100, 90, 300], { breakAt: 2002 })), /^Was 300 in 2002, the only year made with this method\./);
});

test('a line is named when the picture holds more than one', () => {
  const two = { x: [2000, 2001], xFmt: 'year', series: [{ name: 'Gambia', values: [10, 20], slot: 1 }, { name: 'African median', values: [30, 20], slot: 'muted' }] };
  assert.equal(chartSentence(two), 'In the Gambia it rose from 10 in 2000 to 20 in 2001.');
  assert.equal(chartSentence({ ...two, series: [two.series[1]] }), 'The African median fell from 30 in 2000 to 20 in 2001.');
  assert.equal(chartSentence({ ...two, series: [{ name: 'Kenya', values: [null, null], slot: 1 }, two.series[1]] }), 'Kenya has no figures.');
  assert.equal(chartSentence({ ...two, series: [{ name: 'x', values: [1, 2], slot: 4, says: 'The African median' }, { name: 'y', values: [9, 9], slot: 'muted', says: '' }] }), 'The African median rose from 1 in 2000 to 2 in 2001.');
  const three = { ...two, series: [two.series[0], { name: 'Kenya', values: [4, null], slot: 2 }] };
  assert.equal(chartSentence(three), 'In the Gambia it rose from 10 in 2000 to 20 in 2001. In Kenya it was 4 in 2000, the only year with a figure.');
});

test('a projection or a simulation gets no sentence of its own', () => {
  assert.equal(chartSentence(chart([1, 2, 3], { ahead: { x: 2001, label: 'Projection' } })), '');
  assert.equal(chartSentence({ x: [0, 1], xFmt: 'day', series: [{ name: 'Infected', values: [1, 2] }] }), '');
});

test('the label of the picture gives the first and the last value of every line', () => {
  const spec = chart([366, null, 268], { yLabel: 'Malaria deaths, estimated', bands: [{ name: 'WHO’s 95% range', lo: [300, null, 200], hi: [400, null, 340] }] });
  const label = 'Malaria deaths, estimated by year. Zambia: 366 in 2000, 268 in 2002. WHO’s 95% range: 200 to 340 in 2002.';
  assert.equal(chartLabel(spec), label);
  assert.ok(renderLineChart(spec).includes(`role="img" aria-label="${label}"`));
  assert.equal(chartLabel(chart([1, 2, 3], { yLabel: 'How many children die?' })), 'How many children die? Zambia: 1 in 2000, 3 in 2002.');
  const model = { x: [0, 1, 2, 3], xFmt: 'day', xLabel: 'Days since first cases', yLabel: 'People infectious', series: [{ name: 'No response', values: [10, 900, 300, 0] }] };
  assert.equal(chartLabel(model), 'People infectious by days since first cases. No response: 10 on day 0, highest 900 on day 1, 0 on day 3.');
});

test('the table holds every number of the picture and leaves out empty years', () => {
  const t = chartTable(chart([366, null, 268.44], { yLabel: '% of adults', decimals: 1, bands: [{ name: 'WHO’s 95% range', lo: [300, null, 200], hi: [400, null, 340] }], target: { y: 3, label: 'Goal: 3.' } }));
  assert.deepEqual(t.head, ['Year', 'Zambia', 'WHO’s 95% range']);
  assert.deepEqual(t.rows, [{ x: '2000', cells: ['366.0', '300.0 to 400.0'] }, { x: '2002', cells: ['268.4', '200.0 to 340.0'] }]);
  assert.equal(t.caption, '% of adults. Line across the chart: Goal: 3.');
  const flagged = chartTable({ x: [1], xFmt: 'week', series: [{ name: 'Cases', values: [12], flags: [0] }] });
  assert.deepEqual(flagged.head, ['Week', 'Cases']);
  assert.deepEqual(flagged.rows[0].cells, ['12 (flagged)']);
});
