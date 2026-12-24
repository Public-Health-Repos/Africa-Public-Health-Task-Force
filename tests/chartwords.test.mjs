// The words of a chart: its label, its sentence and its table, all worked out from its own numbers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { alike, asPrinted, exact, chartLabel, chartSentence, chartTable, nameX, percent } from '../src/lib/chartwords.ts';
import { compact, layout, legendHTML, renderLineChart } from '../src/lib/linechart.ts';
import { MARGIN, verdict } from '../src/lib/judge.ts';

const years = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const chart = (values, more = {}, from = 2000) => ({ x: years(from, from + values.length - 1), xFmt: 'year', series: [{ name: 'Zambia', values, slot: 1 }], ...more });

test('a number that is not zero is never written as zero', () => {
  assert.equal(exact(0.04, 1), 'under 0.1');
  // Whole numbers, except under 1.
  assert.equal(exact(0.4, 0), '0.4');
  assert.equal(exact(0.69, 0), '0.69');
  assert.equal(exact(0.12, 0, true), '0.12');
  assert.equal(exact(0.004, 0), 'under 0.01');
  assert.equal(exact(1.4, 0), '1');
  assert.equal(exact(0, 1), '0');
  assert.equal(exact(-0, 0), '0');
  assert.equal(exact(1234567.4), '1,234,567');
  assert.equal(exact(12, 1), '12');
  assert.equal(exact(12, 1, true), '12.0');
});

test('a figure is rounded in one way everywhere: beside the finger, in the table and in the sentence', () => {
  // toFixed(1) makes 47.55 into 47.5 and 0.35 into 0.3. A reader who opens the table would find 47.6 and 0.4.
  assert.equal(compact(47.55, 1), '47.6');
  assert.equal(asPrinted(47.55, 1), 47.6);
  assert.equal(compact(1150000), '1.2M');
  assert.equal(compact(11050), '11.1K');
  for (let i = 5; i < 9995; i++) {
    const v = i / 100;
    assert.equal(compact(v, 1), v >= 100 ? exact(v, 0) : exact(v, 1), String(v));
    assert.equal(asPrinted(v, 1), Number(exact(v, 1).replace(',', '')));
  }
});

test('the sentence says where the line starts, where it ends and its lowest year', () => {
  assert.equal(chartSentence(chart([212, 180, 150, 110, 118])), 'Fell from 212 in 2000 to 118 in 2004, with the lowest value, 110, in 2003.');
  assert.equal(chartSentence(chart([212, 180, 150, 118])), 'Fell from 212 in 2000 to 118 in 2003.');
  assert.equal(chartSentence(chart([45, 40, 85, 80], { yLabel: '% of children' })), 'Rose from 45% in 2000 to 80% in 2003. Between them it was lowest in 2001 (40%) and highest in 2002 (85%).');
});

test('a tie names every year, or says how many there are', () => {
  assert.match(chartSentence(chart([200, 100, 150, 100, 120])), /the lowest value, 100, in 2001 and 2003\./);
  assert.match(chartSentence(chart([200, 100, 100, 100, 120])), /the lowest value, 100, from 2001 to 2003\./);
  assert.match(chartSentence(chart([200, 100, 100, 150, 100, 120])), /the lowest value, 100, in three different years\./);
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
  assert.match(chartSentence(chart([80, 80.8], { yLabel: '% of births', decimals: 1 })), /about the same/);
  assert.equal(chartSentence(chart([1.2, 0.6], { yLabel: '% of children', decimals: 1 })), 'Fell from 1.2% in 2000 to 0.6% in 2001.');
  // The margin is the one the rest of the site uses, so a sentence and a coloured tile cannot disagree.
  for (const now of [94.9, 95, 95.1, 100, 104.9, 105, 105.1]) assert.equal(alike(100, now, 1), verdict({ value: now }, 100, 'low').is === 'close', String(now));
  assert.equal(MARGIN, 0.05);
  // A peak that the last figure has fallen from is still named.
  assert.match(chartSentence(chart([70, 88, 85], { yLabel: '% of children' })), /with the highest value, 88%, in 2001\./);
});

test('a figure that is only a limit is never told as an exact one', () => {
  const say = (values, more = {}) => chartSentence(chart(values, { key: 'hiv_deaths', ...more }));
  assert.equal(say([200, 100]), 'Was under 200 in 2000 and under 100 in 2001, so the change is not known.');
  assert.equal(say([100, 200, 100]), 'Was under 100 in both 2000 and 2002.');
  // From a figure above the limit it fell, whatever the true figure is. Its size and the lowest year stay open.
  assert.equal(say([1900, 2400, 500, 500]), 'Fell from 1,900 in 2000 to under 500 in 2003, with the highest value, 2,400, in 2001.');
  assert.equal(say([500, 900]), 'Rose from under 500 in 2000 to 900 in 2001.');
  assert.equal(say([300, 500]), 'Was 300 in 2000 and under 500 in 2001, so the change is not known.');
  assert.doesNotMatch(say([1900, 200, 800]), /lowest/);
  // A figure just above a limit is not "about the same": the true one can be far below.
  assert.equal(say([510, 500]), 'Fell from 510 in 2000 to under 500 in 2001.');
  const share = (key, values) => chartSentence(chart(values, { key, decimals: 1, yLabel: '% of adults' }));
  assert.equal(share('hiv_prevalence', [0.1, 0.1]), 'Was 0.1% or less in both 2000 and 2001.');
  assert.equal(share('art_coverage', [0, 98]), 'Rose from 0% in 2000 to over 98% in 2001.');
  // A rate is a limit when the number behind it is one. The measure alone would not know.
  const rate = { x: [2000, 2001], xFmt: 'year', decimals: 1, series: [{ name: 'Cabo Verde', values: [44.1, 19], limits: ['under', 'under'], slot: 1 }] };
  assert.equal(chartSentence(rate), 'Was under 44.1 in 2000 and under 19 in 2001, so the change is not known.');
  assert.match(chartLabel(rate), /Cabo Verde: under 44\.1 in 2000, under 19 in 2001/);
  assert.deepEqual(chartTable(rate).rows.map((r) => r.cells[0]), ['under 44.1', 'under 19']);
});

test('limits show in the table, the range, the line and the key', () => {
  const spec = chart([1200, 500, 100], { key: 'hiv_deaths', bands: [{ name: 'Range', lo: [500, 200, 100], hi: [2000, 780, 200] }] });
  assert.deepEqual(chartTable(spec).rows.map((r) => r.cells), [['1,200', 'under 500 to 2,000'], ['under 500', 'under 200 to 780'], ['under 100', 'under 200']]);
  assert.match(renderLineChart(spec), /class="lc-line lc-limit lc-s1" d="M[\d.,]+L[\d.,]+L[\d.,]+"/);
  assert.match(legendHTML(spec), /Only a limit is known/);
  // The same numbers of another measure are exact.
  const other = { ...spec, key: 'malaria_deaths' };
  assert.doesNotMatch(renderLineChart(other), /lc-limit/);
  assert.doesNotMatch(legendHTML(other), /limit/);
  assert.equal(chartTable(other).rows[1].cells[0], '500');
});

test('a page can bring its own words for limits, and its lines keep their style', () => {
  const spec = { x: [2024, 2025, 2026], xFmt: 'year', decimals: 0, limits: { 98: 'over 98' }, yLabel: '% of people living with HIV',
    series: [{ name: 'Botswana', values: [95, 98, null], slot: 1 }, { name: 'Middle path', values: [null, 98, 99], slot: 1, dashed: true }],
    bands: [{ name: '8 in 10 futures', lo: [null, 98, 97], hi: [null, 98, 99] }] };
  assert.match(chartLabel(spec), /Botswana: 95% in 2024, over 98% in 2025\./);
  assert.deepEqual(chartTable(spec).rows[1].cells, ['over 98', 'over 98', '98 or more']);
  assert.deepEqual(chartTable({ ...spec, bands: [{ name: 'R', lo: [98.7, 91, 97], hi: [99.2, 98, 99] }] }).rows.map((r) => r.cells[2]), ['99', '91 to 98 or more', '97 to 99']);
  assert.doesNotMatch(renderLineChart(spec), /lc-limit/);
  assert.doesNotMatch(legendHTML(spec), /Only a limit/);
});

test('the words of a goal move below its line when figures run above it', () => {
  const y = (values) => Number(/lc-targetlabel" x="[\d.]+" y="([\d.]+)"/.exec(renderLineChart({ x: [2000, 2001, 2002, 2003, 2004], xFmt: 'year', yMax: 100, series: [{ name: 'A', values }], target: { y: 50, label: 'Goal: 50 or less' } }))[1]);
  const line = Number(/lc-target" x1="[\d.]+" x2="[\d.]+" y1="([\d.]+)"/.exec(renderLineChart({ x: [2000, 2001], xFmt: 'year', yMax: 100, series: [{ name: 'A', values: [90, 90] }], target: { y: 50, label: 'x' } }))[1]);
  assert.ok(y([90, 90, 90, 90, 90]) < line, 'above when there is room');
  assert.ok(y([53, 53, 53, 53, 53]) > line, 'below when the line of figures runs just above the goal');
});

test('a percent sign stands behind the number, not behind the words', () => {
  assert.equal(percent('0.1 or less'), '0.1% or less');
  assert.equal(percent('over 98'), 'over 98%');
  assert.equal(percent('1,234.5'), '1,234.5%');
});

test('our own sums of estimates are given to three figures in words, and in full in the table', () => {
  const spec = { x: [2000, 2001], xFmt: 'year', rounded: true, series: [{ name: 'African total', values: [806671, 619462], slot: 'muted' }] };
  assert.equal(chartSentence(spec), 'The African total fell from 807,000 in 2000 to 619,000 in 2001.');
  assert.deepEqual(chartTable(spec).rows.map((r) => r.cells[0]), ['806,671', '619,462']);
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

test('a line joined across years without a figure is explained, and only then', () => {
  const says = (values, over) => /No figure in between/.test(legendHTML(chart(values, over)));
  assert.equal(says([1, null, 3]), true);
  // Nothing is joined before the first figure, after the last one, or across a change of method. A bar joins nothing.
  assert.equal(says([null, 2, 3]), false);
  assert.equal(says([1, 2, null]), false);
  assert.equal(says([1, null, 3], { breakAt: 2001 }), false);
  assert.equal(says([1, null, 3], { series: [{ name: 'Zambia', values: [1, null, 3], kind: 'bar' }] }), false);
});

test('the table holds every number of the picture and leaves out empty years', () => {
  const t = chartTable(chart([366, null, 268.44], { yLabel: '% of adults', decimals: 1, bands: [{ name: 'WHO’s 95% range', lo: [300, null, 200], hi: [400, null, 340] }], target: { y: 3, label: 'Goal: 3.' } }));
  assert.deepEqual(t.head, ['Year', 'Zambia', 'WHO’s 95% range']);
  assert.deepEqual(t.rows, [{ x: '2000', cells: ['366.0', '300.0 to 400.0'] }, { x: '2002', cells: ['268.4', '200.0 to 340.0'] }]);
  assert.equal(t.caption, '% of adults. Line across the chart: Goal: 3.');
  assert.equal(chartTable(chart([1, 2, 3], { yLabel: 'How many get treatment?' })).caption, 'How many get treatment?');
  // A chart by month says so, and does not leave the reader with a bare number.
  const nets = { x: [0, 1, 2], xFmt: 'month', series: [{ name: 'With nets', values: [61.2, 40, 52.7] }] };
  assert.equal(chartTable(nets).head[0], 'Month');
  assert.match(chartTable(nets).rows[1].x, /1$/);
  assert.match(chartLabel(nets), /61 in month 0, 53 in month 2/);
  assert.equal(nameX(13, nets), 'Month 13');
  assert.equal(nameX(95, { xFmt: 'num', xLabel: 'Children with both doses (%)' }), 'Children with both doses: 95%');
  assert.equal(nameX(3, { xLabel: 'People in the room' }), 'People in the room: 3');
  assert.equal(nameX(2024, { xFmt: 'year', xLabel: 'Year' }), '2024');
  const flagged = chartTable({ x: [1], xFmt: 'week', series: [{ name: 'Cases', values: [12], flags: [0] }] });
  assert.deepEqual(flagged.head, ['Week', 'Cases']);
  assert.deepEqual(flagged.rows[0].cells, ['12 (flagged)']);
});

test('there is room for the widest number of the scale, which can be the one on top', () => {
  // Up to 890 the steps are 200, and the scale ends at 1,000: five signs, where the numbers below have three.
  const room = (top) => layout({ title: 'T', x: [2000, 2001], series: [{ name: 'A', color: 'red', values: [top / 2, top] }] }, 360);
  assert.deepEqual([room(790).yTop, room(890).yTop], [800, 1000]);
  assert.ok(room(890).l - room(790).l >= 14, `${room(790).l} and ${room(890).l}`);
});
