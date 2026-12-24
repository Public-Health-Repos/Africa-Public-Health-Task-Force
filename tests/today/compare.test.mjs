/**
 * "Compare two measures" on today's figures. New data can honestly break any of these: a measure is added, a year goes
 * missing, a question no longer shows what it was picked for. So a failure here is a job for a person and never stops
 * the publishing. The rules that must hold for any data are in tests/compare.test.mjs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as C from '../../src/lib/compare.ts';
import { allForPages } from '../../src/lib/figures.ts';
import { WORDS, LEFT_OUT, QUESTIONS, START, wordsOf } from '../../src/lib/comparewords.ts';
import { axesSvg, figuresOf, labelsFor, layout, middle, mostPeople, nameOrder } from '../../src/lib/comparechart.ts';

const read = (f) => JSON.parse(readFileSync(new URL(`../../src/data/${f}`, import.meta.url), 'utf8'));
const indicators = allForPages(read('generated/indicators.json').indicators);
const { measures } = read('generated/demographics.json');
const breaks = read('method-changes.json');
const countries = read('countries.json');
const names = new Map(countries.map((c) => [c.iso3, c.name]));
const table = (m) => ({ from: 2000, v: Object.fromEntries(Object.entries(m.series).map(([iso, s]) => { const at = new Map(s); return [iso, Array.from({ length: 40 }, (_, i) => at.get(2000 + i) ?? null)]; })) });
const pop = table(measures.population);
const income = table(measures.gdp_per_head);
const side = (key, raw = false) => C.sideOf({ ...indicators[key], ...(breaks[key] && { newMethod: breaks[key] }) }, pop, raw);

test('every measure on the site can be picked, or has a reason why not', () => {
  assert.deepEqual(Object.keys(indicators).filter((k) => !wordsOf.has(k) && !LEFT_OUT[k]), [], 'measures without words in src/lib/comparewords.ts');
  assert.deepEqual(WORDS.filter((w) => !indicators[w.key]).map((w) => w.key), [], 'words without a measure');
});

test('every two measures have a year in common', () => {
  const sides = WORDS.map((w) => side(w.key));
  const none = [];
  for (const [i, x] of sides.entries()) for (const y of sides.slice(0, i)) if (!C.stopsOf(x, y).length) none.push(`${y.d.key} and ${x.d.key}`);
  assert.deepEqual(none, []);
});

test('no figure or range is printed as 0 when it is not', () => {
  for (const w of WORDS) for (const raw of [false, true]) {
    const s = side(w.key, raw);
    for (const own of s.at.values()) for (const f of own.values()) for (const v of [f.value, f.lo, f.hi]) if (v) assert.ok(Number(C.fmt(s, v).replaceAll(',', '')) > 0, `${w.key} ${f.year}: ${v} is printed as ${C.fmt(s, v)}`);
  }
});

test('the questions still show what they were picked for', () => {
  const answers = QUESTIONS.map((q) => {
    const v = C.viewOf(side(q.x), side(q.y), null, pop);
    const seed = C.seedFor(v.x, v.y, v.year);
    return { q, v, trap: C.trapText(v, q, C.givenIncome(v.points, v.year, income, seed), C.withinCountries(v.x, v.y, v.stops)) };
  });
  assert.notEqual(answers.find((a) => a.q === START).v.link.word, 'none', 'the first question has no clear link any more');
  assert.ok(answers.some((a) => a.v.link.word === 'none'), 'no question ends in "no clear link" any more');
  for (const { q, trap } of answers) if (q.trap) assert.ok(trap, `the warning that comes with “${q.ask}” is no longer borne out`);
});

test('on every question the bubbles stay on the chart, names keep apart and no number on an axis is repeated', () => {
  for (const q of QUESTIONS) {
    const v = C.viewOf(side(q.x), side(q.y), null, pop, C.linkOf([], ''));
    for (const size of [{ w: 320, h: 330 }, { w: 372, h: 332 }, { w: 700, h: 420 }, { w: 900, h: 400 }]) {
      const l = layout(v, size, mostPeople(pop));
      for (const b of l.bubbles) assert.ok(b.x >= l.plot.l - 1 && b.x <= l.plot.r + 1 && b.y >= l.plot.t - 1 && b.y <= l.plot.b + 1, `${b.iso} lies outside in ${q.id}`);
      const labels = labelsFor(l.bubbles, nameOrder(l, middle(l.bubbles), size.w > 500), names, l.plot, [], [], undefined, figuresOf(v, l.bubbles));
      assert.ok(labels.length >= 3, `${q.id} has ${labels.length} names at ${size.w}`);
      for (const [i, a] of labels.entries()) for (const b of labels.slice(0, i)) assert.ok(a.box.l >= b.box.r || b.box.l >= a.box.r || a.box.t >= b.box.b || b.box.t >= a.box.b, `${a.iso} covers ${b.iso} in ${q.id} at ${size.w}`);
      const svg = axesSvg(v, l);
      for (const end of ['end', 'middle']) { const t = [...svg.matchAll(new RegExp(`text-anchor="${end}">([^<]+)<`, 'g'))].map((m) => m[1]); assert.equal(new Set(t).size, t.length, `${q.id} at ${size.w}: ${t.join(' ')}`); }
    }
  }
});
