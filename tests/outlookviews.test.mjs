/** Every country and every goal of the Road to 2030, opened without a browser: each sentence has to make sense, whatever the figures are. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fit, slim, jump, sampleFutures, reached } from '../src/lib/forecast.ts';
import { outlookMeasures, exactOnly, lineAt, isLow, inHundred } from '../src/lib/aims.ts';
import { levelOf } from '../src/lib/levels.ts';
import * as V from '../src/lib/outlookview.ts';

const load = (f) => JSON.parse(readFileSync(new URL(`../src/data/${f}.json`, import.meta.url)));
const { indicators } = load('generated/indicators');
const countries = load('countries');
const demo = load('generated/demographics');
const latest = (key, iso) => demo.measures[key].series[iso]?.at(-1)?.[1] ?? NaN;

const sentences = (v, d) => [
  V.goalText(v), V.needText(v), V.mixText(v), V.paceNote(v), V.careText(v, d.track), V.fanText(v), V.precedentText(v), V.jumpText(v), V.chanceLine(v).head, V.chanceLine(v).text, V.playedText(v.p), V.trackText(v.goal, d.track, v.years), V.betterText(d.track),
  // A country without a figure for the year paces start from has no pace of its own. The page leaves that button out.
  ...[v.own, v.africa, v.fast, v.needPace, 0, v.paceMin / 100, v.paceMax / 100].filter(Number.isFinite).flatMap((p) => V.paceFacts(v, p).flatMap((r) => [r.label, r.value, r.note])),
].filter(Boolean);

test('a future that jumps says whose jump it copies, and a steep one does not', () => {
  assert.equal(V.suddenText([116, 115, 153, 112, 108, 105], 'Central African Republic'), 'The jump on the way copies one in WHO’s figures for the Central African Republic.');
  assert.equal(V.suddenText([116, 114, 111, 109, 106, 104], 'Ghana'), '');
  assert.equal(V.suddenText([10, 13, 17, 22, 29, 38], 'Ghana'), '', 'three tenths more every year is a trend');
  assert.equal(V.suddenText([5], 'Ghana'), '');
  assert.equal(V.suddenText([0, 0, 0], 'Ghana'), '');
});

for (const m of outlookMeasures) {
  test(`${m.short}: every country's page makes sense`, () => {
    const ind = indicators[m.key];
    const series = exactOnly(m, ind.series);
    const model = fit(series, m.scale, { line: lineAt(m), low: isLow(m) });
    const goal = { ...m, label: ind.label, unit: ind.unit };
    const jumps = Object.fromEntries(countries.flatMap((c) => { const j = jump(model, c.iso3); return j ? [[c.iso3, [j.before, j.now]]] : []; }));
    const { n, typicalMiss, caught, ratio } = model.track;
    const d = { model: slim(model), series, range: ind.range ?? {}, level: levelOf(m.key), jumps, track: { n, typicalMiss, caught, ratio } };
    let opened = 0;
    for (const c of countries) {
      const v = V.viewOf(goal, { iso: c.iso3, name: c.name, births: (latest('birth_rate', c.iso3) / 1000) * latest('population', c.iso3), population: latest('population', c.iso3) }, d);
      if (!v) continue;
      opened++;
      const where = `${c.name}, ${m.short}`;
      // "Since 2019 it fell" names where the count begins. Where WHO's figure of that year alone says something else, that is told too.
      const need = V.needText(v), way = (x) => (V.pc(x) === '0%' ? 0 : Math.sign(x));
      assert.ok(V.mixText(v).endsWith(` since ${v.since}, counted from the middle figure of ${v.since - 1} to ${v.since + 1}.`), `${where}: a speed has a beginning`);
      if (Number.isFinite(v.own)) {
        assert.equal(/counted from the middle figure of/.test(need), v.alone != null, `${where}: ${need}`);
        const other = v.alone != null && way(v.own) !== way(v.alone);
        assert.equal(/Counted from \d{4} alone, it /.test(need), other && Number.isFinite(v.alone), `${where}: ${need}`);
        assert.equal(/ In \d{4} itself it was zero\./.test(need), other && !Number.isFinite(v.alone), `${where}: ${need}`);
      }
      for (const s of sentences(v, d)) {
        assert.doesNotMatch(s, /NaN|undefined|Infinity|null|\[object|-0(?![.\d])|\s{2}| 1 points/, `${where}: “${s}”`);
        // A goal of a third of almost nothing is still a number: never "0 or less".
        assert.doesNotMatch(s, /(?<![\d.])0(\.0+)?%? or less/, `${where}: “${s}”`);
      }
      // The line under the chart names every pace that the middle path is made of.
      if (v.ownWeight >= 0.05 && Number.isFinite(v.own)) assert.match(V.mixText(v), /own recent pace \(.+\) with that of the middle African country \(.+\)\. It then allows for how much past forecasts missed\./, where);
      // And the pace that the line under the chart ends with leads from today's figure to the end of the middle path.
      // A share of people treated can pass 100%, and then there is no gap that could shrink.
      if (Number.isFinite(V.midPace(v))) assert.match(V.mixText(v), / That makes (no change|(it worse by )?[\d.]+% a year)\. Each speed is the yearly fall in the [^.]+\.$/, where);
      const led = V.fmtV(goal, v.goal.scale === 'log' ? v.o.base.value * (1 - V.midPace(v)) ** v.years : 100 - (100 - v.o.base.value) * (1 - V.midPace(v)) ** v.years);
      if (Number.isFinite(V.midPace(v))) assert.equal(led, V.fmtV(goal, v.o.middle.at(-1)), `${where}: the pace of the middle path`);
      const small = V.smallChart(v, d, v.africa);
      assert.equal(small.series.length, 3, where);
      assert.ok(small.series[2].endLabel, where);
      const chart = V.chartOf(v, d, { pace: v.needPace > 0 && v.needPace < 1 ? v.needPace : 0.05 });
      assert.doesNotMatch(chart.target.label, /(?<![\d.])0(\.0+)?%? or less/, `${where}: “${chart.target.label}”`);
      for (const s of chart.series) assert.ok(s.values.every((x) => x == null || Number.isFinite(x)), `${where}: a gap in “${s.name}”`);
      // The goal, and a country that has not reached it, never print as the same figure unless they are the same.
      if (!v.met && Math.abs(v.o.base.value / v.aim.value - 1) > 0.1) assert.notEqual(V.fmtV(goal, v.o.base.value), V.fmtV(goal, v.aim.value), where);
      // The pace the page asks for reaches the goal, and standing still does not when the goal is far.
      if (!v.met) assert.equal(V.paceFacts(v, v.needPace)[0].note, 'Goal reached', where);
      if (!v.met && Math.abs(v.o.base.value / v.aim.value - 1) > 0.1) assert.notEqual(V.paceFacts(v, 0)[0].note, 'Goal reached', where);
      // Green dots, words and the played number are one number.
      assert.equal(sampleFutures(v.o, v.aim).filter((f) => reached(v.aim, f.values.at(-1))).length, inHundred(v.p), `${where}: green dots`);
    }
    assert.ok(opened > 0, 'at least one country has a projection');
  });
}

test('a year in which nobody was missed is no start for a pace, and the page says so', () => {
  const m = outlookMeasures.find((x) => x.key === 'dtp3'), ind = indicators.dtp3;
  const series = { ...exactOnly(m, ind.series) }, last = series.TUN.at(-1)[0];
  const model = fit(series, m.scale, { line: lineAt(m), low: isLow(m) });
  const told = (figures) => {
    series.TUN = Object.entries(figures).map(([y, v]) => [Number(y), v]);
    const { n, typicalMiss, caught, ratio } = model.track;
    return V.needText(V.viewOf({ ...m, label: ind.label, unit: ind.unit }, { iso: 'TUN', name: 'Tunisia', births: 2e5, population: 12e6 }, { model: slim(fit(series, m.scale, { line: lineAt(m), low: isLow(m) })), series, range: {}, level: levelOf(m.key), jumps: {}, track: { n, typicalMiss, caught, ratio } }));
  };
  const rest = Object.fromEntries(Array.from({ length: last - 2020 }, (_, i) => [2021 + i, 97]));
  const before = Object.fromEntries(Array.from({ length: 18 }, (_, i) => [2000 + i, 95]));
  assert.match(told({ ...before, 2018: 98, 2019: 100, 2020: 96, ...rest }), / counted from the middle figure of 2018 to 2020\. In 2019 itself it was zero\.$/);
  assert.match(told({ ...before, 2018: 90, 2019: 98, 2020: 91, ...rest }), /fell .* a year, counted from the middle figure of 2018 to 2020\. Counted from 2019 alone, it rose .* a year\.$/);
  assert.doesNotMatch(told({ ...before, 2018: 90, 2019: 90, 2020: 91, ...rest }), /counted from/i);
});
