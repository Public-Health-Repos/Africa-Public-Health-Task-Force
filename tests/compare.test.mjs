/** Compare two measures: the strength of a link, the words for it, the years it may use, and the picture. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as C from '../src/lib/compare.ts';
import { WORDS, LEFT_OUT, TIES, QUESTIONS, inText, wordsOf, tieOf, WITH_INCOME } from '../src/lib/comparewords.ts';
import { arrowSvg, axisFor, axisText, crossSvg, figuresOf, isLog, labelsFor, layout, middle, mostPeople, nameOrder, pathOf, pathSvg, picture, scale, unusual } from '../src/lib/comparechart.ts';
import { holdRows, notesHtml, tableHtml } from '../src/lib/comparehtml.ts';
import { seedOf, spearman, spearmanRange, rng } from '../src/lib/stats.ts';
import { esc } from '../src/lib/linechart.ts';
import { signed } from '../src/lib/atmost.ts';

const read = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url)));
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

// Nothing here reads the figures of the day: these rules must hold for any data a source could honestly send, because
// one that fails stops the whole site from being published. Checks on today's data are in tests/today/compare.test.mjs.
const countries = read('../src/data/countries.json').map((c) => ({ iso: c.iso3, name: c.name, region: c.region }));
const places = new Map(countries.map((c) => [c.iso, c]));
const names = new Map(countries.map((c) => [c.iso, c.name]));
const region = new Map(countries.map((c) => [c.iso, c.region]));

// ---- Made-up figures, for one rule at a time
const isos = countries.map((c) => c.iso);
/** One measure for the first `n` countries: `f` gives the figure for a country and a year. */
const made = (key, years, f, n = 30, more = {}) => ({ key, label: key, code: key.toUpperCase(), fetchedAt: '2026-12-23T09:00:00.000Z', unit: '', decimals: 1, source: 'WHO', sourceUrl: '', series: Object.fromEntries(isos.slice(0, n).map((iso, i) => [iso, years.flatMap((y) => { const v = f(i, y); return v == null ? [] : [[y, v]]; })])), ...more });
const people = { from: 2000, v: Object.fromEntries(isos.map((iso, i) => [iso, Array.from({ length: 30 }, (_, k) => (i + 1) * 1e6 + k * 1e4)])) };
const view = (x, y, year = null, raw = false) => C.viewOf(C.sideOf(x, people, raw), C.sideOf(y, people, raw), year, people);
const years = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const most = mostPeople(people);

test('The strength of a link has to match answers worked out separately in Python for four pairs of WHO figures', () => {
  for (const p of read('./fixtures/compare-pairs.json').pairs) {
    const points = p.figures.map(([iso, x, y]) => ({ iso, x: { year: p.year, value: x, who: [x] }, y: { year: p.year, value: y, who: [y] }, pop: 1 }));
    const l = C.linkOf(points, `${p.x}|${p.y}`);
    near(l.rho, p.answer.rho, 1e-6);
    // The ranges come from other random numbers, so they agree closely and not exactly.
    near(l.lo, p.answer.low, 0.04);
    near(l.hi, p.answer.high, 0.04);
  }
});

test('The quick way to work out a range gives exactly the answer of the plain way, with ties as well', () => {
  const r = rng(7);
  const x = Array.from({ length: 40 }, () => Math.round(r() * 12));
  const y = x.map((v) => Math.round(v + r() * 15));
  const z = x.map((v) => Math.round(v * 2 + r() * 20));
  for (const [a, b] of [[x, y], [y, z], [z, x]]) {
    const quick = C.redraw([a, b], (rho) => rho(0, 1), 1000, seedOf('test'));
    const plain = spearmanRange(a, b, 1000, seedOf('test'));
    quick.forEach((v, i) => near(v, plain[i], 1e-12));
  }
});

test('What is left among countries with a similar GDP per person is zero when GDP explains everything', () => {
  const r = rng(3);
  const income = Array.from({ length: 400 }, () => r());
  const a = income.map((v) => v + 0.3 * r());
  const b = income.map((v) => v + 0.3 * r());
  assert.ok(spearman(a, b) > 0.8);
  near(C.partial(a, b, income), 0, 0.12);
});

test('One rule turns a number into a word, and it is read from the rounded figures on the page', () => {
  assert.equal(C.wordFor(0.29, 0.1, 0.5), 'none');
  assert.equal(C.wordFor(0.296, 0.1, 0.5), 'weak'); // printed as 0.30
  assert.equal(C.wordFor(-0.5, -0.7, -0.2), 'weak');
  assert.equal(C.wordFor(0.51, 0.3, 0.7), 'clear');
  assert.equal(C.wordFor(-0.7, -0.8, -0.5), 'clear');
  assert.equal(C.wordFor(0.71, 0.5, 0.8), 'strong');
  // A range that includes zero is never called a link, whatever the figure.
  assert.equal(C.wordFor(0.45, -0.02, 0.7), 'none');
  assert.equal(C.wordFor(0.45, 0.004, 0.7), 'none'); // printed as 0.00
  assert.equal(C.wordFor(NaN, NaN, NaN), 'none');
  // The short form that stands above the chart on a phone uses the same word and figure, and is silent when there is no answer.
  assert.equal(C.shortAnswer({ rho: -0.674, lo: -0.83, hi: -0.43, n: 52, word: 'clear' }), 'A clear link: \u22120.67');
  assert.equal(C.shortAnswer({ rho: 0.02, lo: -0.3, hi: 0.3, n: 52, word: 'none' }), 'No clear link: 0.02');
  assert.equal(C.shortAnswer({ rho: NaN, lo: NaN, hi: NaN, n: 30, word: 'none' }), '');
});

test('Numbers of cases, deaths and people are divided by the population of the same year', () => {
  const x = made('measles_cases', [2010, 2020], () => 500);
  const s = C.sideOf(x, people);
  assert.ok(s.per);
  assert.equal(C.unitOf(s), 'per 100,000 people');
  near(s.at.get(isos[1]).get(2010).value, (500 / 2.1e6) * 1e5, 1e-9);
  near(s.at.get(isos[1]).get(2020).value, (500 / 2.2e6) * 1e5, 1e-9);
  const plain = C.sideOf(x, people, true);
  assert.equal(plain.at.get(isos[1]).get(2020).value, 500);
  assert.equal(C.unitOf(plain), 'reported cases');
  // Rates and percentages are left alone, and plain numbers bring a warning.
  assert.ok(!C.sideOf(made('obesity', [2020], () => 5), people).per);
  const v = view(x, made('obesity', [2020], (i) => i), null, true);
  assert.ok(C.warnings(v).some((w) => w.id === 'count' && /whatever their health/.test(w.says)));
  assert.ok(!C.warnings(view(x, made('obesity', [2020], (i) => i))).some((w) => w.id === 'count'));
});

test('Tobacco figures that WHO projects from an older survey are named, and counted', () => {
  const lastSurvey = Object.fromEntries(isos.slice(0, 30).map((iso, i) => [iso, i < 4 ? 2020 : 2014]));
  const says = (year) => C.warnings(view(made('tobacco', [2014, 2020], (i) => i, 30, { lastSurvey }), made('obesity', [2014, 2020], (i) => i), year)).find((w) => w.id === 'projected')?.says;
  assert.match(says(2020), /^In 26 of the 30 countries the figure for .*tobacco.* is WHO’s projection from an older survey\.$/);
  // In the year of the surveys themselves nothing is a projection.
  assert.equal(says(2014), undefined);
});

test('A year needs both figures in 25 countries, and a country may stand on a figure from up to three years before, never on a later one', () => {
  const x = made('obesity', years(2010, 2020), (i, y) => (i < 24 && y === 2020 ? null : i + y / 1000));
  const y = made('diabetes', years(2010, 2020), (i, yr) => (i === 0 && yr > 2016 ? null : i === 1 && yr > 2017 ? null : i));
  const v = view(x, y, 2020);
  assert.deepEqual(v.stops, years(2010, 2019)); // only 6 of the 30 have both figures for 2020
  assert.equal(v.year, 2019);
  assert.ok(v.points.some((p) => p.iso === isos[0] && p.y.year === 2016 && C.isLate(p, 2019)));
  assert.equal(view(x, y, 2016).points.find((p) => p.iso === isos[0]).y.year, 2016);
  const early = view(x, y, 2012);
  assert.ok(early.points.every((p) => p.x.year <= 2012 && p.y.year <= 2012));
  const s = C.sideOf(y, people);
  assert.equal(C.figureFor(s, isos[0], 2020), undefined); // four years is too long
  assert.equal(C.figureFor(s, isos[1], 2020).year, 2017);
  assert.equal(view(x, made('diabetes', [2015], (i) => i, 24)), null); // 24 countries are too few
});

test('Estimates made with different methods are never mixed, joined by a line or read as a change', () => {
  const newMethod = { from: 2018, note: '' };
  const x = made('air_pollution_deaths', years(2010, 2022), (i, y) => (i === 0 && y === 2018 ? null : (i + 1) * (y < 2018 ? 1 : 3) + (y - 2010) * 0.01), 30, { newMethod });
  const y = made('obesity', years(2010, 2022), (i, yr) => i + (yr - 2010) * 0.02);
  const s = C.sideOf(x, people);
  assert.equal(C.figureFor(s, isos[0], 2018), undefined); // 2017 was made with the old method
  const v = view(x, y);
  const { svg } = pathSvg(v, layout(v, { w: 800, h: 400 }, most), isos[1]);
  // The eight old years and the five new ones are lines of their own, each drawn once in full and once up to the year shown.
  assert.deepEqual([...svg.matchAll(/<path class="[\w-]+" d="([^"]+)"/g)].map((m) => m[1].match(/[ML]/g).length), [8, 8, 5, 5]);
  const w = C.withinCountries(v.x, v.y, v.stops);
  assert.equal(w.to, 2017); // five years with the new method are too few to read, so the eight before it are used
  assert.ok(C.warnings(v).some((n) => n.id === 'method'));
});

test('When nearly all countries share one figure there is no link to speak of, and the page says so', () => {
  const x = made('art_coverage', [2000, 2020], (i, y) => (y === 2000 && i > 3 ? 0 : i + 1), 30, { decimals: 0 });
  const y = made('hiv_deaths', [2000, 2020], (i) => 5000 - i * 7);
  const v = view(x, y, 2000);
  assert.ok(Number.isNaN(v.link.rho) && v.link.word === 'none');
  assert.deepEqual(C.answer(v), { says: 'In 2000, 26 of 30 countries had the same figure for HIV treatment: 0%.', strength: 'The countries differ too little to look for a link.' });
  assert.equal(C.pairsText(v), '');
  assert.equal(C.partsText(v.link, C.withoutParts(v.points, region, 'test')), null);
  assert.ok(Number.isFinite(view(x, y, 2020).link.rho));
  // With zero in just over half of them there is an answer, and a note about it.
  const half = view(made('yellow_fever_cases', [2020], (i) => (i < 16 ? 0 : i)), made('obesity', [2020], (i) => i));
  assert.match(C.warnings(half).find((w) => w.id === 'same').says, /^In 16 of 30 countries the figure for reported yellow fever is 0, so the answer depends on the other 14\.$/);
});

// ---- Figures that are only a limit
const under = (v) => signed(v, '<');
const deaths = (n = 30) => made('hiv_deaths', years(2010, 2020), (i) => (i < 3 ? under(100) : 1000 * i), n, { decimals: 0, range: Object.fromEntries(isos.slice(0, n).map((iso, i) => [iso, years(2010, 2020).map((y) => [y, i < 3 ? under(100) : 900 * i, i === 0 ? under(100) : i < 3 ? under(200) : 1100 * i])])) });
const share = (n = 30) => made('hiv_prevalence', years(2010, 2020), (i) => (i < 5 ? under(0.1) : i), n, { decimals: 1 });

test('A figure that is only a limit is said as a limit wherever it is written', () => {
  const v = view(deaths(), share());
  const [one, two] = isos;
  const p = v.points.find((q) => q.iso === two);
  // 100 deaths among 2.2 million people are 4.55 per 100,000. Rounded up, so that "under" stays true.
  assert.equal(C.say(v.x, p.x), 'under 4.6');
  assert.equal(C.sayRange(v.x, p.x), 'under 9.1');
  assert.equal(C.say(v.y, p.y), 'under 0.1%');
  assert.equal(C.sayRange(v.x, v.points.find((q) => q.iso === one).x), 'under 8.4'); // both ends are the same limit
  assert.match(C.limitsText(v), /^For five countries WHO’s figure is rough: “under 0\.1%” or “under 100 deaths”\./);
  const card = C.cardOf(v, places.get(two));
  assert.deepEqual(card.rows.map((r) => r.value), ['under 0.1%', 'under 4.6']);
  assert.match(C.spoken(v, places.get(two)), /under 4\.6 per 100,000 people/);
  assert.match(tableHtml(v, places, 'name', false), /under 4\.6/);
  const csv = C.csvOf(v, v.points, places, { source: 'WHO', sourceUrl: '', people: 'World Bank', peopleUrl: '', page: '' });
  assert.match(csv, new RegExp(`,${two},.*under 100 deaths; low end under 100 deaths; high end under 200 deaths`));
  // "Over 98%" lies the other way.
  const art = C.sideOf(made('art_coverage', [2020], () => signed(98, '>'), 30, { decimals: 0, range: { [one]: [[2020, 91, signed(98, '>')]] } }), people);
  assert.equal(C.say(art, C.figureFor(art, one, 2020)), 'over 98%');
  assert.equal(C.sayRange(art, C.figureFor(art, one, 2020)), '91% to over 98%');
});

test('A rate worked out from a limit has no known place, so nothing is claimed about it', () => {
  const v = view(deaths(), share());
  const [a, b] = [v.points.find((q) => q.iso === isos[0]), v.points.find((q) => q.iso === isos[3])];
  assert.ok(C.isOpen(v.x, a.x) && !C.isOpen(v.y, a.y)); // "under 0.1%" is the lowest there is
  assert.equal(C.higher(v.x, a.x, v.points.find((q) => q.iso === isos[1]).x), NaN);
  assert.equal(C.higher(v.x, a.x, b.x), -1); // 75 per 100,000 is above any figure under 10
  assert.equal(C.higher(v.x, { ...b.x, value: 2 }, a.x), NaN); // 2 may be more or less than "under 10"
  assert.equal(pathOf(v, isos[0]).length, 0);
  assert.equal(pathOf(v, isos[4]).length, 11);
  assert.equal(C.among(v, isos[0]), null);
  assert.equal(C.withinCountries(v.x, v.y, v.stops).n, 27);
  const l = layout(v, { w: 800, h: 400 }, most);
  assert.ok(!unusual(l.bubbles, middle(l.bubbles)).includes(isos[0]));
  // It is drawn at the limit, with an arrow that points to where the true figure lies.
  const drawn = l.bubbles.find((q) => q.iso === isos[0]);
  assert.deepEqual([drawn.limX, drawn.limY], [-1, -1]);
  assert.equal(arrowSvg(drawn).match(/<path/g).length, 2);
  assert.equal(arrowSvg(l.bubbles.find((q) => q.iso === isos[9])), '');
  assert.deepEqual(figuresOf(v, l.bubbles).get(isos[0]), ['under 0.1%', 'under 8.4']);
  assert.match(crossSvg(v, a, l), /class="tip"/);
  // The link is worked out again with zero in place of the limits.
  const zero = C.limitsAtZero(v, 'seed');
  assert.ok(Number.isFinite(zero.rho));
  assert.ok(holdRows(v, [], null, [], zero).some((r) => r.id === 'zero'));
  assert.equal(C.limitsAtZero(view(made('obesity', [2020], (i) => i), made('diabetes', [2020], (i) => i)), 'seed'), null);
});

test('A note appears when the word for a link depends on what the limits stand for', () => {
  const v = view(deaths(), share());
  const with_ = (rho, lo, hi) => ({ rho, lo, hi, n: 30, word: C.wordFor(rho, lo, hi) });
  const at = { ...v, link: with_(0.4, 0.1, 0.6) };
  assert.match(C.warnings(at, [], with_(0.2, -0.1, 0.4)).find((w) => w.id === 'limit').says, /For three countries WHO’s figure is rough\. With zero in its place there is no clear link: 0\.20\./);
  assert.ok(!C.warnings(at, [], with_(0.38, 0.1, 0.6)).some((w) => w.id === 'limit'));
});

// ---- The picture
test('A log scale is used only for figures that span more than two powers of ten, is named on the axis, and never holds a zero', () => {
  const wide = C.sideOf(made('leprosy_cases', [2020], (i) => (i < 4 ? 0 : 3 ** (i / 2))), people);
  assert.ok(isLog(wide));
  const all = [...wide.at.values()].map((m) => m.get(2020).value);
  const axis = axisFor(wide, all, 5);
  assert.ok(axis.log && axis.zero && axis.lo > 0 && axis.ticks.every((t) => t > 0));
  assert.match(axisText(wide, axis).log, /^Log scale: each line is .+ the one before$/);
  const to = scale(axis, 0, 500);
  const zero = to(0);
  assert.ok(Number.isFinite(zero.p) && zero.off === 0 && zero.p < to(axis.lo).p); // zeros sit in a strip of their own
  const narrow = C.sideOf(made('obesity', [2020], (i) => 5 + i), people);
  assert.ok(!isLog(narrow));
  assert.equal(axisText(narrow, axisFor(narrow, [5, 34], 5)).log, '');
  // Counts are never called better or worse, and neither is HIV prevalence.
  assert.equal(axisText(C.sideOf(made('hiv_deaths', [2020], (i) => i), people, true), axis).better, '');
  assert.equal(axisText(C.sideOf(made('hiv_prevalence', [2020], (i) => i), people), axis).better, '');
  assert.equal(axisText(C.sideOf(made('hiv_deaths', [2020], (i) => i), people), axis).better, 'lower is better');
});

test('Every bubble lies inside the plot, and no name covers another, for eight made-up sets of figures and four widths', () => {
  for (let seed = 1; seed <= 8; seed++) {
    const r = rng(seed);
    // Rising, falling and shapeless clouds. Every fourth has figures that crowd at one end, as many real ones do.
    const x = made('obesity', [2020], () => 2 + 40 * (seed % 4 ? r() : r() ** 6), 54);
    const at = new Map(Object.entries(x.series).map(([iso, s]) => [iso, s[0][1]]));
    const y = made('diabetes', [2020], (i) => [at.get(isos[i]), 50 - at.get(isos[i]), 20][seed % 3] + 14 * r(), 54);
    const v = C.viewOf(C.sideOf(x, people), C.sideOf(y, people), null, people, C.linkOf([], ''));
    for (const size of [{ w: 320, h: 330 }, { w: 372, h: 332 }, { w: 700, h: 420 }, { w: 900, h: 400 }]) {
      const l = layout(v, size, most);
      for (const b of l.bubbles) assert.ok(b.x >= l.plot.l - 1 && b.x <= l.plot.r + 1 && b.y >= l.plot.t - 1 && b.y <= l.plot.b + 1, `${b.iso} lies outside in set ${seed}`);
      const labels = labelsFor(l.bubbles, nameOrder(l, middle(l.bubbles), size.w > 500), names, l.plot, [], [], undefined, figuresOf(v, l.bubbles));
      assert.ok(labels.length >= 2, `set ${seed} has ${labels.length} names at ${size.w}`);
      for (const [i, a] of labels.entries()) for (const b of labels.slice(0, i)) assert.ok(a.box.l >= b.box.r || b.box.l >= a.box.r || a.box.t >= b.box.b || b.box.t >= a.box.b, `${a.iso} covers ${b.iso} in set ${seed} at ${size.w}`);
    }
  }
});

test('A bubble’s area follows population', () => {
  const x = made('obesity', [2020], (i) => i);
  const l = layout(view(x, made('diabetes', [2020], (i) => i)), { w: 900, h: 400 }, 1e8);
  const r = (people_) => l.bubbles.find((b) => view(x, made('diabetes', [2020], (i) => i)).points.find((p) => p.iso === b.iso).pop === people_)?.r;
  const [big, quarter] = [r(28.2e6), r(7.2e6)];
  near((big / quarter) ** 2, 28.2 / 7.2, 0.01);
});

// ---- Words
test('A small figure is never printed as 0, and never with more decimals than WHO gives', () => {
  const s = C.sideOf(made('malaria_incidence', [2020], () => 1, 30, { decimals: 0 }), people);
  for (const [v, text] of [[0, '0'], [0.02, '0.02'], [0.0054, '0.01'], [0.4, '0.4'], [0.3986, '0.4'], [0.75, '0.75'], [0.99992, '1'], [3.04, '3.0'], [7, '7'], [12.6, '13']]) assert.equal(C.fmt(s, v), text);
  const rate = C.sideOf(made('measles_cases', [2020], () => 1), people);
  for (const [v, text] of [[0, '0'], [0.00043, '0.0004'], [0.0067, '0.007'], [0.05, '0.05'], [0.432, '0.43'], [3.04, '3.0'], [312.4, '312']]) assert.equal(C.fmt(rate, v), text);
});

test('Every measure has all its words, and a name that keeps a sentence whole', () => {
  for (const w of WORDS) assert.ok(w.name && w.unit && w.more && w.less && w.more !== w.less && !LEFT_OUT[w.key], w.key);
  assert.equal(new Set(WORDS.map((w) => w.name)).size, WORDS.length);
  for (const w of WORDS) assert.ok(!inText(w).includes(','), `“${inText(w)}” would break a sentence in two`);
  for (const k of ['hiv_prevalence', 'health_spending']) assert.ok(!wordsOf.get(k).good, k);
  for (const w of WORDS) if (w.count === 'reported cases') assert.ok(!w.good, `${w.key} is a reported count and has no better end`);
});

test('Pairs that WHO ties together are known, whichever way round they are chosen, and carry a link', () => {
  for (const t of TIES) { for (const k of [...t.a, ...t.b]) assert.ok(wordsOf.has(k), k); assert.match(t.link, /^https:\/\//); assert.ok(t.says.length < 200, t.says); }
  assert.equal(tieOf('under5_mortality', 'neonatal_mortality'), tieOf('neonatal_mortality', 'under5_mortality'));
  assert.ok(tieOf('life_expectancy', 'under5_mortality') && tieOf('hiv_deaths', 'hiv_prevalence') && tieOf('malaria_incidence', 'malaria_deaths'));
  assert.equal(tieOf('water_basic', 'obesity'), undefined);
  for (const q of QUESTIONS) assert.ok(wordsOf.has(q.x) && wordsOf.has(q.y) && q.ask.endsWith('?'));
  assert.ok(QUESTIONS.length >= 6 && QUESTIONS.length <= 8 && QUESTIONS.some((q) => q.trap));
});

test('The warning that comes with a misleading question is given only while the figures bear it out', () => {
  const q = QUESTIONS.find((o) => o.id === 'wealth');
  const v = { ...view(made('water_basic', [2020], (i) => i), made('obesity', [2020], (i) => i)), link: { rho: 0.8, lo: 0.7, hi: 0.9, n: 30, word: 'strong' } };
  const given = (rho, withX, withY) => ({ rho, lo: rho - 0.1, hi: rho + 0.1, n: 30, word: C.wordFor(rho, rho - 0.1, rho + 0.1), withX, withY });
  assert.match(C.trapText(v, q, given(0.5, 0.7, 0.7), null), /weaker: 0\.50\.$/);
  assert.equal(C.trapText(v, q, given(0.79, 0.7, 0.7), null), ''); // income explains nothing
  assert.equal(C.trapText(v, q, given(0.5, 0.1, 0.7), null), ''); // one of the two does not follow income
  const t = QUESTIONS.find((o) => o.id === 'treatment');
  const u = { ...view(made('art_coverage', [2020], (i) => i), made('hiv_deaths', [2020], (i) => 1000 * i + 600)), link: v.link };
  assert.match(C.trapText(u, t, null, { up: 2, down: 40, n: 50, from: 2000, to: 2020 }), /^This does not show that treatment fails\. Inside 40 of 50 countries, years with a higher share of people with HIV on treatment had fewer HIV-related deaths\.$/);
  assert.equal(C.trapText(u, t, null, { up: 30, down: 10, n: 50, from: 2000, to: 2020 }), '');
});

test('A limit is written the way WHO writes it, and a range that only repeats the figure stays out of the table', () => {
  const x = made('hiv_incidence', [2020], (i) => (i === 0 ? under(0.1) : 1 + i / 10), 30, { decimals: 2, range: { [isos[0]]: [[2020, under(0.1), under(0.1)]], [isos[1]]: [[2020, 0.9, 1.4]] } });
  const v = view(x, made('water_basic', [2020], (i) => 40 + i));
  const p = v.points.find((q) => q.iso === isos[0]);
  assert.equal(C.say(v.x, p.x), 'under 0.1');
  assert.equal(C.whoSays(v.x, p.x), 'under 0.1');
  assert.match(C.limitsText(v), /“under 0\.1”/);
  const html = tableHtml(v, places, 'name', false);
  assert.match(html, />under 0\.1<\/td>/);
  assert.match(html, />1\.1<small>0\.9 to 1\.4<\/small><\/td>/);
});

test('Very strong links are counted in their newest year, up or down, and the ones built in by the method apart', () => {
  const sides = [
    made('under5_mortality', [2010, 2020], (i, y) => (y === 2020 ? i : 5)), made('neonatal_mortality', [2010, 2020], (i) => i), // tied by the method
    made('water_basic', [2020], (i) => 90 - i), // as strong, downwards, and not tied
    made('tobacco', [2020], (i) => (i * 11) % 30), made('suicide', [2015], (i) => i), // no link, and no year in common
  ].map((d) => C.sideOf(d, people));
  assert.deepEqual(C.strongPairs(sides, people), { pairs: 6, strong: 3, tied: 1 });
  assert.match(C.strongText({ pairs: 1081, strong: 23, tied: 22 }), /^You can pick 1,081 pairs here\. In their newest year 23 of them have a very strong link, .* In 22 of those, /);
  assert.match(C.strongText({ pairs: 6, strong: 3, tied: 3 }), /In all of those, /);
  assert.equal(C.strongText({ pairs: 6, strong: 3, tied: 0 }), '');
});

test('The check on GDP is called weaker where WHO already uses GDP or income to work a measure out', () => {
  for (const k of Object.keys(WITH_INCOME)) assert.ok(wordsOf.has(k), k);
  const says = (a, b, g) => C.incomeText({ ...view(made(a, [2020], (i) => i), made(b, [2020], (i) => i)), link: { rho: 0.6, lo: 0.5, hi: 0.7, n: 30, word: 'clear' } }, g);
  const g = { rho: 0.4, lo: 0.2, hi: 0.6, n: 30, word: 'weak', withX: 0.5, withY: 0.5 };
  assert.match(says('nurses', 'maternal_mortality', g), /weaker: 0\.40, a weak link\. WHO’s model of deaths of mothers already uses GDP per person, so this check says less\.$/);
  assert.match(says('anaemia_women', 'maternal_mortality', g), /WHO’s models of both already use (an index with income in it or GDP per person|GDP per person or an index with income in it), so/);
  assert.match(says('water_basic', 'obesity', g), /weaker: 0\.40, a weak link\.$/);
  assert.equal(says('nurses', 'maternal_mortality', null), '');
});

test('No sentence claims a cause, and every sentence is whole and short, for all pairs of measures', () => {
  const span = years(2011, 2020);
  const income = { from: 2000, v: Object.fromEntries(isos.map((iso, i) => [iso, Array.from({ length: 30 }, (_, k) => 500 + ((i * 17) % 54) * 90 + k)])) };
  // Three shapes for each measure up the side: with the one along the bottom, against it, and neither.
  const shapes = [(i, y) => i + 1 + (y - 2010) * 0.2, (i, y) => 60 - i - (y - 2010) * 0.2, (i, y) => ((i * 23 + y * 5) % 54) + 1.5];
  const big = (w, f) => (w.count ? (i, y) => Math.round(f(i, y) * 900) : f);
  const along = WORDS.map((w) => C.sideOf(made(w.key, span, big(w, shapes[0]), 54), people));
  const up = shapes.map((f) => WORDS.map((w) => C.sideOf(made(w.key, span, big(w, f), 53), people)));
  const long = places.get('COD');
  const none = { ...long, iso: 'none' };
  let n = 0;
  for (const [i, x] of along.entries()) for (const j of along.keys()) {
    if (i === j) continue;
    const y = up[(i + j + (i > j ? 1 : 0)) % shapes.length][j]; // each pair in two of the three shapes, one for each way round
    const v = C.viewOf(x, y, n % 2 ? null : 2015, people, C.linkOf(C.pointsAt(x, y, n % 2 ? 2020 : 2015, people), 'test', 20), span);
    const parts = n % 5 ? undefined : C.withoutParts(v.points, region, 'test', 20);
    const { says, strength } = C.answer(v);
    const tie = tieOf(x.d.key, y.d.key)?.says;
    const lines = [says, strength, C.pairsText(v), C.yearsText(v), C.limitsText(v), C.incomeText(v, C.givenIncome(v.points, v.year, income, 'test', 20)), C.withinText(v, C.withinCountries(x, y, span)), C.cardOf(v, long).near, C.missingText(v, none), C.spoken(v, long), ...C.warnings(v, parts).map((w) => w.says)];
    for (const s of lines) {
      // The notes on how WHO makes the figures speak of “deaths by cause”.
      if (!tie || !s.startsWith(tie)) assert.doesNotMatch(s, /\b(affects?|leads? to|causes?|caused|results? in|drives?|thanks to|due to)\b/i, s);
      assert.doesNotMatch(s, /undefined|\bNaN|\bnull\b|Infinity|  |\.\.|[—!]/, s);
      assert.ok(s === '' || /^[A-ZÀ-Þ0-9(]/.test(s), s);
      // Nobody should have to read a sentence twice. Two long names push a few of them one word over 25.
      if (s !== lines[9]) for (const one of s.split(/(?<=[.:?])\s+(?=[A-Z“])/)) assert.ok(one.split(/\s+/).length <= 26, one);
    }
    n++;
  }
  assert.equal(n, WORDS.length * (WORDS.length - 1));
  // The fixed texts too: the questions with the notes they bring, and the notes on how WHO makes the figures, which may say “deaths by cause”.
  const claim = /\b(affects?|leads? to|results? in|drives?|thanks to|due to|because of)\b/i;
  for (const s of QUESTIONS.flatMap((q) => [q.ask, q.trap?.says ?? ''])) { assert.doesNotMatch(s, claim, s); assert.doesNotMatch(s, /\bcaus/i, s); }
  for (const { says } of TIES) assert.doesNotMatch(says.replaceAll('deaths by cause', ''), /\bcaus|\b(affects?|leads? to|results? in|drives?|due to)\b/i, says);
});

test('The warnings name what applies to a pair and stay silent otherwise', () => {
  const few = view(made('obesity', [2020], (i) => i, 27), made('tobacco', [2020], (i) => (i * 7) % 27, 27));
  assert.ok(C.warnings(few).some((w) => w.id === 'few' && /Only 27 countries/.test(w.says)));
  const many = view(made('obesity', [2020], (i) => i), made('tobacco', [2020], (i) => (i * 7) % 30));
  assert.deepEqual(C.warnings(many), []);
  // One region makes the whole link: without it there is none.
  const all = { rho: 0.45, lo: 0.2, hi: 0.6, n: 50, word: 'weak' };
  const part = { id: 'North', name: 'North Africa', rho: 0.1, lo: -0.2, hi: 0.4, n: 44, word: 'none' };
  assert.equal(C.partsText(all, [part]), 'Without North Africa the link disappears: 0.10.');
  assert.equal(C.partsText(all, [part, { ...part, name: 'the island states', rho: 0.2 }]), 'Without North Africa, or without the island states, there is no clear link.');
  assert.equal(C.partsText(all, [{ ...part, rho: 0.41, lo: -0.01 }]), 'Without North Africa there is no clear link: 0.41.');
  assert.match(C.partsText(all, [part, part, part]), /^This answer is not steady\. Leave out any one of three groups of countries and there is no clear link\.$/);
  assert.equal(C.partsText(all, [{ ...part, rho: 0.44, lo: 0.2, hi: 0.6, word: 'weak' }]), null);
  assert.equal(notesHtml([]), '');
});

test('A link is called gone only when almost nothing is left of it, not when its range merely takes in zero', () => {
  const v = view(made('obesity', [2020], (i) => i), made('tobacco', [2020], (i) => (i * 7) % 30));
  v.link = { rho: -0.64, lo: -0.8, hi: -0.4, n: 50, word: 'clear' };
  const left = (rho, word = 'none') => C.incomeText(v, { rho, lo: -0.6, hi: 0.03, n: 50, word, withX: 0.5, withY: 0.5 });
  assert.equal(left(-0.33), 'GDP per person could explain part of it. Among countries with a similar GDP per person the link is no longer clear: −0.33.');
  assert.equal(left(-0.04), 'GDP per person could explain part of it. Among countries with a similar GDP per person the link is gone: −0.04.');
  assert.match(left(-0.4, 'weak'), /the link is weaker: −0\.40, a weak link\.$/);
  const all = { rho: -0.45, lo: -0.6, hi: -0.2, n: 50, word: 'weak' };
  assert.equal(C.partsText(all, [{ id: 'S', name: 'Southern Africa', rho: -0.28, lo: -0.5, hi: 0.01, n: 44, word: 'none' }]), 'Without Southern Africa there is no clear link: −0.28.');
});

// ---- Taking it away
test('The table can be taken away as a file that opens in Excel, with its source and the address of the view', () => {
  const v = view(made('water_basic', [2020], (i) => 40 + i, 54), made('under5_mortality', [2020], (i) => 120 - i, 54));
  const csv = C.csvOf(v, C.sortPoints(v.points, places, 'name', false), places, { source: 'WHO', sourceUrl: 'https://www.who.int/data/gho', people: 'World Bank', peopleUrl: 'https://data.worldbank.org/', page: 'https://example.org/watch/compare/?y=a&x=b' });
  assert.equal(csv.charCodeAt(0), 0xfeff);
  const lines = csv.slice(1).split('\r\n');
  assert.ok(lines[0].startsWith('Country,ISO3,Region,"Deaths under five (per 1,000 live births)",')); // the comma in the unit is kept inside quotes
  assert.equal(lines.findIndex((l) => l === ''), v.points.length + 1);
  assert.match(csv, /Source: WHO\. .*\. Retrieved 23 Dec 2026\. https/);
  // The day belongs to the figures, not to the page: one download can fail, and a phone can use the copy it kept.
  const late = view(made('water_basic', [2020], (i) => 40 + i, 54, { fetchedAt: '2026-12-09T09:00:00.000Z' }), made('under5_mortality', [2020], (i) => 120 - i, 54));
  assert.equal(C.fetchedText(late), '23 Dec 2026 (Deaths under five) and 9 Dec 2026 (Basic drinking water)');
  assert.equal(C.fetchedText(view(made('obesity', [2020], (i) => i, 30, { fetchedAt: undefined }), made('diabetes', [2020], (i) => i))), '23 Dec 2026 (Diabetes)');
  assert.match(csv, /https:\/\/example\.org\/watch\/compare\/\?y=a&x=b/);
  // What WHO says beside a figure stands in a column of its own, and only where there is something to say.
  assert.doesNotMatch(lines[0], /good to know/);
  const said = view(made('stunting', [2020], (i) => 10 + i, 54, { caution: { MUS: 'Most recent input data is before 2000, interpret with caution' } }), made('under5_mortality', [2020], (i) => 120 - i, 54));
  const with_ = C.csvOf(said, C.sortPoints(said.points, places, 'name', false), places, { source: 'WHO', sourceUrl: '', people: '', peopleUrl: '', page: '' }).split('\r\n');
  assert.match(with_[0], /: good to know/);
  assert.match(with_.find((l) => l.includes(',MUS,')), /interpret with caution/);
  assert.doesNotMatch(with_.find((l) => l.includes(',ZMB,')), /caution/);
  const cote = lines.find((l) => l.includes(',CIV,'));
  assert.ok(cote.startsWith('Côte d’Ivoire') || cote.startsWith("Côte d'Ivoire"));
});

test('The picture made when the site is built says what it shows', () => {
  const v = view(made('water_basic', [2020], (i) => 40 + i, 54), made('under5_mortality', [2020], (i) => 120 - i, 54));
  const svg = picture(v, { w: 900, h: 400 }, most, region, names, 'A <b> & "c"');
  assert.ok(svg.startsWith(`<svg viewBox="0 0 900 400" role="img" aria-label="${esc('A <b> & "c"')}">`));
  assert.equal(svg.match(/<circle/g).length, v.points.length);
});

test('Where WHO counts only smoking, a country is never said to use less tobacco than another', () => {
  // The first country has the lowest figure of all, and WHO counts only smoking there. In the second it counts only smoking too.
  const smokingOnly = [isos[0], isos[20]];
  const tobacco = (more) => made('tobacco', [2020], (i) => i, 30, more), obesity = made('obesity', [2020], (i) => i);
  const plain = view(obesity, tobacco()), v = view(obesity, tobacco({ smokingOnly }));
  const at = (w, k) => C.cardOf(w, places.get(isos[k])).near;
  assert.match(at(plain, 0), /It has less tobacco use than all of them\.$/);
  assert.equal(at(v, 0), 'WHO counts only smoking here, and not other tobacco, so the full figure could be higher.');
  assert.deepEqual(C.among(v, isos[0]), { below: 0, above: 0, open: 12 });
  // A country just above the second one: that one could really be higher, so it is left open.
  assert.equal(C.among(plain, isos[21]).open, 0);
  assert.equal(C.among(v, isos[21]).open, 1);
  // More than others is certain, because the full figure can only be higher still.
  assert.match(at(view(obesity, made('tobacco', [2020], (i) => 100 - i, 30, { smokingOnly })), 0), /^WHO counts only smoking here, .* It has more tobacco use than all of them\.$/);
  // On the bottom measure nobody can say which countries are closest to it.
  assert.equal(C.among(view(tobacco({ smokingOnly }), obesity), isos[0]), null);
  const says = C.warnings(v, undefined, undefined, (iso) => names.get(iso)).find((w) => w.id === 'smoking').says;
  for (const iso of smokingOnly) assert.ok(says.includes(names.get(iso)), says);
  assert.match(says, / WHO counts only smoking, and not other tobacco\.$/);
  assert.ok(!C.warnings(plain).some((w) => w.id === 'smoking'));
});
