/**
 * Everything the data explorer works out, apart from drawing it: which years to offer, rates per 100,000 people, places
 * and ties, colour classes, the trend, and every sentence.
 *
 * No data and no page code in here. The first view is made with it when the site is built, the browser makes every next
 * view with the same code, and tests/explore.test.mjs checks it on every measure and country. What each statistic assumes
 * is in src/lib/methods.ts (`typical`, `totals`, `ranks`).
 */
import { classes, keyLabels, keySteps, type Classes } from './breaks.ts';
import { median, rankRanges, seedOf, type Ranged, type RankRange } from './stats.ts';
import { extremes, verdict } from './judge.ts';
import { levelOf, rangeName } from './levels.ts';
import { inWords, theName } from './format.ts';
import { amount, cell, figure, fill, listed, ordinal, rounded } from './say.ts';
import { nameInText, unitInText, words } from './measures.ts';
import type { ChartSpec } from './linechart.ts';

export type Pt = [number, number];
export type SeriesMap = Record<string, Pt[]>;
export type Sex = 'B' | 'F' | 'M';
/** Counts can be shown for every 100,000 people, or as they are. */
export type Unit = 'rate' | 'number';
/** The end of the list that places are counted from. */
export type End = 'high' | 'low';
/** Which side the truth lies on when WHO gives only a limit: '<' for "500 or fewer", '>' for "98 or more". */
export type Edge = '<' | '>';

/** One measure as /data/<key>.json gives it. */
export interface Measure {
  key: string; label: string; unit: string; group: string; dir: 'worse' | 'better'; kind: 'estimate' | 'reported';
  decimals: number; sex: boolean; code: string; sourceUpdated?: string; fetchedAt?: string;
  /** False for a measure where a higher figure is neither better nor worse. */
  rated?: boolean;
  newMethod?: { from: number; note: string } | null;
  series: SeriesMap; bySex?: { F: SeriesMap; M: SeriesMap };
  /** WHO's own range around a figure for both sexes: [year, low, high]. */
  range?: Record<string, [number, number, number][]>;
  /**
   * WHO prints its smallest HIV figures as "<500" and its open data give the number alone, so a figure that sits exactly
   * on one of these means "500 or fewer". In the same way ">98" is "98 or more".
   */
  atMost?: number[]; atLeast?: number[];
}
export interface Place { iso: string; name: string; slug: string; region: string }
export interface Choice { sex: Sex; region: string; year: number; unit: Unit }

export interface Cell {
  v: number;
  lo?: number;
  hi?: number;
  /** The figure is only a limit. */
  edge?: Edge;
  /** When `v` is a rate we worked out: the number it came from, WHO's range around that number, and the population. */
  n?: number; nlo?: number; nhi?: number; pop?: number;
}
export interface Row extends Cell {
  iso: string; name: string; region: string;
  /** Places counted from the highest and from the lowest figure. Countries with the same figure share a place. 0 when the figure is a rate of which only a limit is known. */
  high: number; low: number;
  /** How many countries share the place, this one included. */
  tied: number;
  /** The number is larger than the country's whole population. */
  over: boolean;
}
export interface Change { from: number; a: number; b: number; diff: number; share: number | null; way: 'up' | 'down' | 'same' }

/** Counts are added up. Rates and percentages never are. */
export const isCount = (unit: string): boolean => /^(reported cases|estimated deaths|people)$/.test(unit);
export const regionName = (region: string): string => (region ? `${region} Africa` : 'Africa');

// ------------------------------------------------------------------ One measure, made ready

interface Ready {
  counts: boolean; rate: boolean; decimals: number;
  at: Map<string, Map<number, Cell>>;
  /** Years that at least 3 in 10 of the countries have (and at least five), oldest first. */
  years: number[];
  /** Years that at least 8 in 10 have. */
  most: Set<number>;
  /** The newest of those. The page opens on it, and the colours are set by it. */
  full: number;
  colours: Classes;
}
const kept = new WeakMap<Measure, Map<string, Ready>>();

/** Is this figure, as WHO gives it, only a limit? */
const limitOf = (m: Measure, x: number): Edge | undefined => (m.atMost?.includes(x) ? '<' : m.atLeast?.includes(x) ? '>' : undefined);

/** Rates of very different sizes need different decimals. One number of decimals serves all years, so that figures can be compared while the slider moves. */
const rateDecimals = (rates: number[]): number => {
  const some = rates.filter((v) => v > 0);
  const mid = some.length ? median(some) : 1;
  return mid >= 1000 ? 0 : mid >= 1 ? 1 : 2;
};

function ready(m: Measure, sex: Sex, unit: Unit, population: SeriesMap | null): Ready {
  const counts = isCount(m.unit);
  const rate = counts && unit === 'rate' && population != null;
  const id = `${sex} ${rate}`;
  if (!kept.has(m)) kept.set(m, new Map());
  const have = kept.get(m)!.get(id);
  if (have) return have;

  const series = sex === 'B' || !m.bySex ? m.series : m.bySex[sex];
  const at = new Map<string, Map<number, Cell>>();
  const n = new Map<number, number>();
  for (const [iso, s] of Object.entries(series)) {
    // WHO gives its range for both sexes together only.
    const range = new Map(sex === 'B' ? (m.range?.[iso] ?? []).map(([y, lo, hi]) => [y, [lo, hi]] as const) : []);
    const pop = rate ? new Map(population![iso] ?? []) : null;
    const mine = new Map<number, Cell>();
    for (const [y, x] of s) {
      const r = range.get(y);
      const edge = limitOf(m, x);
      let c: Cell = r ? { v: x, lo: r[0], hi: r[1] } : { v: x };
      if (pop) {
        const p = pop.get(y);
        if (!p) continue;
        const per = (q: number) => (q / p) * 100_000;
        c = { v: per(x), n: x, pop: p, ...(r && { lo: per(r[0]), hi: per(r[1]), nlo: r[0], nhi: r[1] }) };
      }
      if (edge) c.edge = edge;
      mine.set(y, c);
      n.set(y, (n.get(y) ?? 0) + 1);
    }
    if (mine.size) at.set(iso, mine);
  }
  const best = Math.max(...n.values());
  const years = [...n.keys()].filter((y) => n.get(y)! >= Math.max(5, best * 0.3)).sort((a, b) => a - b);
  const most = new Set(years.filter((y) => n.get(y)! >= best * 0.8));
  const full = Math.max(...most);
  const decimals = rate ? rateDecimals([...at.values()].flatMap((c) => [...c.values()].map((x) => x.v))) : counts ? 0 : m.decimals;
  // One set of classes for every year, from the newest full one: when the slider moves, a darker map means higher figures.
  const now = [...at.values()].flatMap((c) => c.get(full) ?? []);
  const colours = classes((rate && now.some((c) => !c.edge) ? now.filter((c) => !c.edge) : now).map((c) => c.v), counts && !rate);
  const out: Ready = { counts, rate, decimals, at, years, most, full, colours };
  kept.get(m)!.set(id, out);
  return out;
}

// ------------------------------------------------------------------ One view of it

export interface View extends Ready {
  m: Measure; sex: Sex; region: string; year: number;
  /** Countries in the chosen region, with or without a figure. */
  scope: Place[];
  /** Countries with a figure this year, highest first, and by name within a tie. Those without a place come last. */
  rows: Row[];
  /** How many of them have a place. */
  ranked: number;
  of: Map<string, Row>;
  missing: Place[];
  /** The figure that stands for all of them: the middle country, or for counts the rate or the total of all countries together. */
  middle: number | null;
  /** Counts only: the number of cases, deaths or people in all these countries, and the rate that makes. */
  total: number | null;
  perPeople: number | null;
  change: Change | null;
  /** Reported counts: the lowest and highest year of the ten before. */
  swing: { lo: Pt; hi: Pt } | null;
  /** The year asked for and the first year were made with different methods. */
  crosses: boolean;
  /** At least one figure has a range from WHO. */
  ranged: boolean;
}

/** The single figure for a group of countries in one year. */
function together(r: Ready, isos: string[], year: number): { value: number; total: number | null; per: number | null } | null {
  const cells = isos.flatMap((iso) => r.at.get(iso)?.get(year) ?? []);
  if (!cells.length) return null;
  if (!r.counts) return { value: median(cells.map((c) => c.v)), total: null, per: null };
  const total = cells.reduce((t, c) => t + (c.n ?? c.v), 0);
  const people = cells.reduce((t, c) => t + (c.pop ?? 0), 0);
  const per = people ? (total / people) * 100_000 : null;
  return { value: r.rate ? per! : total, total, per };
}
/** Years in which this group of countries is complete enough to be summed up in one figure. */
function goodYears(r: Ready, m: Measure, isos: string[]): number[] {
  const n = (y: number) => isos.filter((iso) => r.at.get(iso)?.has(y)).length;
  const best = Math.max(...r.years.map(n));
  return r.years.filter((y) => n(y) > 0 && ((!r.counts && m.kind === 'estimate') || n(y) >= best * 0.8));
}

export function look(m: Measure, population: SeriesMap | null, places: Place[], c: Choice): View {
  const sex = m.sex ? c.sex : 'B';
  const r = ready(m, sex, c.unit, population);
  const year = r.years.includes(c.year) ? c.year : r.full;
  const scope = places.filter((p) => !c.region || p.region === c.region);
  const isos = scope.map((p) => p.iso);
  const found = scope.flatMap((p) => { const x = r.at.get(p.iso)?.get(year); return x ? [{ p, x }] : []; });
  // "500 or fewer", "200 or fewer" and anything else up to 500 cannot be put in order, so they share a place. As a rate,
  // each limit falls somewhere else among the known rates, and then such a country has no place at all.
  const least = r.rate ? -Infinity : Math.max(-Infinity, ...(m.atMost ?? []));
  const most = r.rate ? Infinity : Math.min(Infinity, ...(m.atLeast ?? []));
  const level = (x: Cell) => Math.min(most, Math.max(least, x.v));
  const placed = found.filter(({ x }) => !(r.rate && x.edge)).map(({ x }) => level(x));
  const rows: Row[] = found
    .map(({ p, x }) => {
      const has = !(r.rate && x.edge);
      const q = level(x);
      return {
        ...x, iso: p.iso, name: p.name, region: p.region,
        high: has ? 1 + placed.filter((o) => o > q).length : 0,
        low: has ? 1 + placed.filter((o) => o < q).length : 0,
        tied: has ? placed.filter((o) => o === q).length : 0,
        over: x.pop != null && x.n! > x.pop,
      };
    })
    .sort((a, b) => Number(!a.high) - Number(!b.high) || level(b) - level(a) || a.name.localeCompare(b.name));
  const now = together(r, isos, year);
  const good = goodYears(r, m, isos);
  // The first year is one that at least 8 in 10 of all the countries have, so that a change is not a change in who reports.
  const from = good.find((y) => r.most.has(y)) ?? year;
  const crosses = m.newMethod != null && from < m.newMethod.from && year >= m.newMethod.from;
  const a = together(r, isos, from)?.value ?? null;
  const b = now?.value ?? null;
  let change: Change | null = null;
  // Only between estimates made with one method. Reported figures jump from year to year, and so does the list of countries that report.
  if (a != null && b != null && from < year && m.kind === 'estimate' && !crosses) {
    const diff = rounded(b, r.decimals) - rounded(a, r.decimals);
    const share = a > 0 ? ((b - a) / a) * 100 : null;
    const same = rounded(Math.abs(diff), r.decimals) === 0 || (words[m.key]?.change?.by !== 'difference' && share != null && Math.abs(share) < 1);
    change = { from, a, b, diff, share, way: same ? 'same' : b > a ? 'up' : 'down' };
  }
  const before: Pt[] = r.counts && m.kind === 'reported' ? good.filter((y) => y < year && y >= year - 10).map((y) => [y, together(r, isos, y)!.value]) : [];
  const swing = before.length > 2 ? { lo: before.reduce((p, q) => (q[1] < p[1] ? q : p)), hi: before.reduce((p, q) => (q[1] > p[1] ? q : p)) } : null;
  const of = new Map(rows.map((x) => [x.iso, x]));
  return {
    ...r, m, sex, region: c.region, year, scope, rows, ranked: placed.length, of, missing: scope.filter((p) => !of.has(p.iso)),
    middle: b, total: now?.total ?? null, perPeople: now?.per ?? null, change, swing, crosses, ranged: rows.some((x) => x.lo != null),
  };
}

// ------------------------------------------------------------------ Range of places

export interface Question { id: string; items: Ranged[]; from: End; level: number; seed: number }
/**
 * What has to be simulated to say how sure the places are, or null when there is nothing to simulate: WHO gives no
 * range, or the figures are counts of cases or deaths, which are not a league table.
 */
export function placesQuestion(v: View, from: End): Question | null {
  if (v.counts || !v.ranged || v.rows.length < 2) return null;
  const least = Math.max(-Infinity, ...(v.m.atMost ?? []));
  const up = (x?: number) => (x == null ? undefined : Math.max(least, x));
  // Always in the same order and with the same seed, so that the same view gives the same answer to everyone.
  const items = v.rows.map((r) => ({ id: r.iso, value: up(r.v)!, lo: up(r.lo), hi: up(r.hi) })).sort((a, b) => (a.id < b.id ? -1 : 1));
  return { id: [v.m.key, v.year, v.region, from].join(' '), items, from, level: levelOf(v.m.key), seed: seedOf(v.m.key) };
}
/** Lowest and highest place of each country in 95 of 100 simulated lists. */
export type Places = Map<string, [number, number]>;
export const simulate = (q: Question): RankRange[] => rankRanges(q.items, q.from, q.level, 1000, q.seed);
/**
 * The answer, ready to print. A range always holds the place that the published figures give. A country for which WHO
 * gives no range gets none here: nothing is known about how sure its place is.
 */
export function placesFrom(q: Question, answer: RankRange[]): Places {
  const of = new Map(answer.map((x) => [x.id, x]));
  return new Map(q.items.filter((it) => it.lo != null && it.hi != null).map((it) => {
    const place = 1 + q.items.filter((o) => (q.from === 'high' ? o.value > it.value : o.value < it.value)).length;
    const r = of.get(it.id)!;
    return [it.id, [Math.min(place, r.lo), Math.max(place, r.hi)]];
  }));
}

// ------------------------------------------------------------------ Words

const w = (v: View) => words[v.m.key];
const count = (v: View) => w(v).count!;
const who = (v: View) => w(v)?.who?.[v.sex === 'B' ? 0 : v.sex === 'F' ? 1 : 2] ?? '';
export const sexName = (sex: Sex): string => (sex === 'F' ? 'women and girls' : sex === 'M' ? 'men and boys' : '');
/** A capital at the start, also behind a bold mark. */
const capital = (text: string) => text.replace(/^\**\p{L}/u, (c) => c.toUpperCase());
/** A figure, and whether it is only a limit. */
type Said = Pick<Cell, 'v' | 'edge'>;
const orLess = (edge?: Edge, less = 'less') => (edge === '<' ? ` or ${less}` : edge === '>' ? ' or more' : '');
/** Bold marks around the figure a sentence is about: **192**, **45%**, **0.1% or less**. */
const strong = (text: string, edge = '') => text.replace(/\{v\}%?/, `**$&${edge}**`);
/** Counts that are really made are given in full. Estimates of people are rounded to three figures. */
const people = (v: View, n: number, edge?: Edge) => `${amount(n, v.m.kind === 'estimate' || v.m.unit === 'people')}${orLess(edge, 'fewer')}`;
/** The middle figure. When most countries of a region are at WHO's lowest limit, so is the middle one. */
const middleOf = (v: View, x = v.middle!): Said => ({ v: x, edge: v.counts ? undefined : limitOf(v.m, x) });

/** "192 per 1,000", "45%", "1,253 cases", "31 per 100,000": a figure of this view with its unit, for a sentence. */
export function withUnit(v: View, c: Said): string {
  if (v.counts && !v.rate) { const n = people(v, c.v); return `${n} ${count(v).unit[n === '1' ? 0 : 1]}${orLess(c.edge, 'fewer')}`; }
  const x = figure(c.v, v.decimals);
  const unit = w(v)?.unit ?? '';
  return `${x}${x === '1' ? unit.replace(/^ (litre|year)s$/, ' $1') : unit}${orLess(c.edge)}`;
}
/** The same for a table, a map or a list: "186", "<0.1", "500 or fewer". */
export const shown = (v: View, c: Said): string => `${cell(c.v, v.decimals)}${orLess(c.edge, v.counts ? 'fewer' : 'less')}`;
/** WHO's range around a figure: "119 to 268 per 1,000", "up to 780 deaths". '' when it says no more than the figure itself. */
function spanText(v: View, x: Cell, whole = false): string {
  if (x.lo == null || x.hi == null) return '';
  // The limits are limits of the number, so for a rate we look at the number it came from.
  const [lo, hi] = [{ v: x.lo, edge: limitOf(v.m, x.nlo ?? x.lo) }, { v: x.hi, edge: limitOf(v.m, x.nhi ?? x.hi) }];
  const f = (c: Said, n?: number) => (whole && v.counts ? people(v, n ?? c.v, c.edge) : `${figure(c.v, v.decimals)}${w(v)?.unit === '%' ? '%' : ''}${orLess(c.edge, v.counts ? 'fewer' : 'less')}`);
  const unit = whole || w(v)?.unit === '%' ? '' : w(v)?.unit ?? '';
  if (x.edge === '<') return x.hi > x.v ? `up to ${f({ v: x.hi }, x.nhi)}${unit}` : '';
  return `${lo.edge === '<' && whole ? 'from ' : ''}${f(lo, x.nlo)} to ${f(hi, x.nhi)}${unit}`;
}

/** The measure as a title. Counts per 100,000 people say so. */
export const titleOf = (v: View): string => (v.rate ? `${v.m.label}${v.m.unit === 'people' ? ',' : ''} per 100,000 people` : v.m.label);
/** The line under the title: what is counted, for whom, where and when. */
export const underTitle = (v: View): string =>
  [`${v.counts ? { 'reported cases': 'Cases that countries reported', 'estimated deaths': 'Estimated deaths', people: 'Number of people' }[v.m.unit] : unitInText(v.m.unit)}${v.sex === 'B' ? '' : `, ${sexName(v.sex)}`}`, regionName(v.region), v.year].join(' · ');

const mid = (region: string) => (region ? `the middle country of ${region} Africa` : 'the middle African country');
/** One figure in its own sentence, without the place: "there were **192** malaria cases for every 1,000 people at risk in 2025". */
const saysFigure = (v: View, c: Said) =>
  fill(strong(w(v)?.says ?? 'the figure was {v} in {y}', orLess(c.edge, w(v)?.unit === '%' ? 'less' : 'fewer')), { v: figure(c.v, v.decimals), y: String(v.year), who: who(v) });
/** "Malaria killed an estimated **8,440** people in Zambia in 2025." or "In Zambia, there were **268** malaria cases …" */
function countryFigure(v: View, c: Cell, name: string): string {
  if (!v.counts) return `In ${theName(name)}, ${saysFigure(v, c)}.`;
  const n = c.n ?? c.v;
  const text = strong(n === 0 ? count(v).none : count(v).one);
  return `${capital(fill(c.edge ? text.replace('an estimated ', '') : text, { v: people(v, n, c.edge), y: String(v.year), place: theName(name) }))}.`;
}
/** "That is **41** for every 100,000 people." Very common things are also given out of 100. */
const perText = (v: View, per: number, edge?: Edge) => {
  if (per < 1000) return `That is **${figure(per, v.rate ? v.decimals : per >= 1 ? 1 : 2)}${orLess(edge, 'fewer')}** for every 100,000 people.`;
  return `That is **${amount(per, true)}** for every 100,000 people, ${per > 100_000 ? 'which is more than one each' : `or about ${figure(per / 1000)} in every 100`}.`;
};
const changeText = (v: View): string => {
  const c = v.change;
  if (!c) return '';
  const thing = v.counts ? (v.rate ? 'the rate' : 'the number') : 'it';
  const a = middleOf(v, c.a);
  const was = v.counts && !v.rate ? people(v, c.a) : withUnit(v, a);
  if (c.way === 'same') return `In ${c.from} ${thing} was about the same (${was}).`;
  // From or to a limit, the direction is known and the size is not.
  if (a.edge || middleOf(v, c.b).edge) return `In ${c.from} ${thing} was ${was}, so it has ${c.way === 'down' ? 'fallen' : 'risen'}.`;
  const how = w(v)?.change;
  const size = figure(Math.abs(c.diff), v.decimals);
  const by = how?.by === 'difference' ? ` by **${size} ${size === '1' ? how.one : how.many}**` : c.share == null ? '' : ` by **${figure(Math.abs(c.share))}%**`;
  return `In ${c.from} ${thing} was ${was}, so it has ${c.way === 'down' ? 'fallen' : 'risen'}${by}.`;
};
const swingText = (v: View): string => {
  if (!v.swing) return '';
  const { lo, hi } = v.swing;
  const f = (x: number) => (v.rate ? figure(x, v.decimals) : people(v, x));
  const what = v.rate ? 'rate' : 'total';
  return lo[1] === hi[1] ? `In the ten years before, the yearly ${what} was always ${f(lo[1])}.` : `In the ten years before, the yearly ${what} ran from ${f(lo[1])} (${lo[0]}) to ${f(hi[1])} (${hi[0]}).`;
};
/** Up to three countries by name, more as a number. */
const someOf = (rows: Row[]) => (rows.length > 3 ? `${inWords(rows.length)} countries` : listed(rows.map((r) => theName(r.name))));
/** Who is highest and lowest. A tie is a tie: nobody wins by alphabet. */
function endsText(v: View): string {
  const rows = v.rows.slice(0, v.ranked);
  if (rows.length < 2) return '';
  const top = rows[0];
  const end = rows.at(-1)!;
  const hi = extremes(rows, (r) => r.high, 'low');
  const lo = extremes(rows, (r) => r.low, 'low');
  const none = v.counts && end.v === 0;
  if (top.tied === rows.length) return none ? '' : `All ${rows.length} countries have the same figure, ${withUnit(v, top)}.`;
  // Countries at different limits share a place: the widest of the limits is true for all of them.
  const at = (tie: Row[]) => `${someOf(tie)} (${withUnit(v, tie.reduce((a, b) => (b.v > a.v ? b : a)))}${tie.length > 1 ? ' each' : ''})`;
  const thing = v.counts ? (v.rate ? 'The rate' : 'The number') : 'The figure';
  // A rate of which only an upper limit is known could be the lowest of all.
  if (v.ranked < v.rows.length) return `${thing} is highest in ${at(hi)}.`;
  if (none) return `${thing} is highest in ${at(hi)}. ${capital(fill(count(v).zero, { places: someOf(lo) }))}.`;
  return `${thing} is highest in ${at(hi)}${end.v === 0 ? `, and zero in ${someOf(lo)}` : ` and lowest in ${at(lo)}`}.`;
}

/** More people counted than the country has. The sentence is true whatever the reason turns out to be. */
export function overText(v: View): string {
  const over = v.rows.filter((r) => r.over);
  if (!over.length) return '';
  const both = 'Both figures are shown as their sources published them.';
  if (over.length === 1) return `The number given for ${theName(over[0].name)} (${amount(over[0].n!, true)}) is larger than its whole population (${amount(over[0].pop!, true)}). ${both}`;
  return `For ${someOf(over)} the number given is larger than the whole population. They are marked with †. ${both}`;
}
/** Some small figures are given only as "500 or fewer". */
export function limitText(v: View): string {
  const rows = v.rows.filter((r) => r.edge);
  if (!rows.length) return '';
  const widest = rows.reduce((a, b) => ((b.n ?? b.v) > (a.n ?? a.v) ? b : a));
  const example = v.counts ? `${people(v, widest.n ?? widest.v)} ${count(v).unit[1]}${orLess(widest.edge, 'fewer')}` : withUnit(v, widest);
  const one = rows.length === 1;
  return [
    one ? `For ${theName(rows[0].name)} WHO gives only a limit, “${example}”.` : `For ${inWords(rows.length)} countries WHO gives only a limit, such as “${example}”.`,
    v.counts && v.rows.length > 1 ? `The total uses ${one ? 'that limit' : 'these limits'}.` : '',
    v.rate ? `On the map ${one ? 'it has' : 'they have'} the colour of the limit, and in the list ${one ? 'it has' : 'they have'} no place.` : '',
  ].filter(Boolean).join(' ');
}
const africanCountries = (v: View, n: number) => `${n} ${v.region ? `countries of ${v.region} Africa` : 'African countries'}`;
/** "the 49 African countries with a figure", "all 16 countries of West Africa" */
const groupText = (v: View) => (v.missing.length ? `the ${africanCountries(v, v.rows.length)} with a figure` : `all ${africanCountries(v, v.rows.length)}`);

export interface Answer {
  /** The one sentence that answers "what do the figures say?" */
  lead: string;
  /** Change, highest and lowest. */
  more: string[];
  /** What a careful reader needs beside it. */
  notes: string[];
}
/** The view in words. ** marks the figures to print in bold. */
export function answer(v: View): Answer {
  if (!v.rows.length) return { lead: `No country in ${regionName(v.region)} has a figure for ${nameInText(v.m)} in ${v.year}.`, more: ['Try another year or region.'], notes: [] };
  const only = v.rows.length === 1 ? v.rows[0] : null;
  const more: string[] = [];
  let lead: string;
  if (only) lead = countryFigure(v, only, only.name);
  else if (!v.counts) lead = `In ${mid(v.region)}, ${saysFigure(v, middleOf(v))}.`;
  else if (v.total === 0) lead = `${capital(fill(count(v).zero, { places: groupText(v) }))} for ${v.year}.`;
  else lead = `${capital(fill(strong(count(v).all), { v: people(v, v.total!), y: String(v.year), where: `in ${groupText(v)}`, group: africanCountries(v, v.rows.length) }))}.`;
  if (v.total && v.perPeople != null) more.push(perText(v, v.perPeople));
  more.push(changeText(v), v.crosses ? v.m.newMethod!.note : '', endsText(v), swingText(v));

  const have = v.missing.length
    ? `${v.rows.length} of the ${v.scope.length} countries${v.region ? ` of ${v.region} Africa` : ''} ${v.rows.length === 1 ? 'has' : 'have'} a figure for ${v.year}.`
    : `All ${v.rows.length} countries${v.region ? ` of ${v.region} Africa` : ''} have a figure for ${v.year}.`;
  const notes = [
    overText(v), limitText(v),
    w(v)?.over && v.rows.some((r) => (r.hi ?? r.v) > 100) ? w(v).over! : '',
    have,
    v.m.kind === 'estimate' ? 'These are estimates, worked out by WHO and its partners from the records and surveys each country has.'
    : v.m.unit === 'reported cases' ? 'These are the cases that countries found and reported. A country that tests more finds more.'
    : 'Countries reported these figures themselves. Some report late, and some do not report at all.',
    /age-standardised/.test(v.m.unit) ? '“Age-standardised” means adjusted for age, so that countries with younger and older people can be compared.' : '',
  ];
  return { lead, more: more.filter(Boolean), notes: notes.filter(Boolean) };
}

/** "12th of 49", "joint 12th of 49" */
export const placeText = (v: View, r: Row, from: End): string => `${r.tied > 1 ? 'joint ' : ''}${ordinal(r[from])} of ${v.ranked}`;
/** "8th to 17th", "3rd or 4th" */
export const placesText = ([lo, hi]: [number, number]): string => (lo === hi ? ordinal(lo) : `${ordinal(lo)} ${hi - lo === 1 ? 'or' : 'to'} ${ordinal(hi)}`);
/** Where a country stands in the list, and how sure that is. */
function standing(v: View, r: Row, from: End, sure?: [number, number]): string {
  if (v.counts && r.v === 0) return r.tied > 1 ? `It is one of ${inWords(r.tied)} countries with none.` : 'It is the only country with none.';
  const Name = v.counts ? 'It' : capital(theName(r.name));
  const thing = v.counts ? (v.rate ? 'rate' : 'number') : 'figure';
  if (!r.high) return `WHO gives only ${r.edge === '<' ? 'an upper' : 'a lower'} limit here, so ${theName(r.name)} has no place in the list.`;
  const list = `the ${v.ranked} countries${v.region ? ` of ${v.region} Africa` : ''}${v.ranked < v.scope.length ? ' in the list' : ''}`;
  const end = r.high === 1 ? 'highest' : r.low === 1 ? 'lowest' : '';
  const place = !end
    ? `${Name} is ${placeText(v, r, from)}${v.region ? ` in ${v.region} Africa` : ''}${v.counts ? ` by ${thing}` : ''}, counting from the ${from === 'high' ? 'highest' : 'lowest'}.`
    : r.tied > 1 ? `${Name} shares the ${end} ${thing} of ${list} with ${inWords(r.tied - 1)} other${r.tied > 2 ? 's' : ''}.` : `${Name} has the ${end} ${thing} of ${list}.`;
  if (!sure) return place;
  const [lo, hi] = sure;
  return `${place} Allowing for doubt in the estimates, it ${lo === hi ? `stays ${ordinal(lo)}` : hi - lo === 1 ? `could be ${ordinal(lo)} or ${ordinal(hi)}` : `could be anywhere from ${ordinal(lo)} to ${ordinal(hi)}`}.`;
}
/** Everything there is to say about one chosen country, a sentence at a time. */
export function aboutCountry(v: View, p: Place, from: End, sure?: [number, number]): string[] {
  const Name = capital(theName(p.name));
  const x = v.at.get(p.iso)?.get(v.year);
  if (!x) {
    const mine = [...(v.at.get(p.iso)?.keys() ?? [])];
    return [mine.length ? `${Name} has no figure for ${v.year}. Its newest is from ${Math.max(...mine)}.` : `${Name} has no figure for this measure.`];
  }
  const out = [countryFigure(v, x, p.name)];
  if (v.counts && x.pop && x.n! > 0) out.push(perText(v, (x.n! / x.pop) * 100_000, x.edge));
  const span = spanText(v, x, v.counts);
  if (span) out.push(`${rangeName(v.m.key)} ${/^up/.test(span) ? 'goes' : /^from/.test(span) ? 'runs' : 'is'} ${span}.`);
  const r = v.of.get(p.iso);
  if (!r) out.push(`${Name} is in ${regionName(p.region)}, so it has no place in the list for ${regionName(v.region)}.`);
  else if (v.ranked > 1) {
    out.push(standing(v, r, from, sure));
    if (!v.counts && v.ranked > 2) out.push(againstMiddle(v, r));
  }
  return out;
}
/** Higher or lower than the middle country, or too close to call. The rule is the one the country profiles use. */
function againstMiddle(v: View, r: Row): string {
  const middle = `${mid(v.region)} (${withUnit(v, middleOf(v))})`;
  if (r.edge && middleOf(v).edge) return `That is about the same as in ${middle}.`;
  const a = verdict({ value: r.v, lo: r.lo, hi: r.hi }, v.middle!, 'neutral');
  if (a.side !== 'same') return `That is ${a.side === 'above' ? 'higher' : 'lower'} than in ${middle}.`;
  return a.by === 'range' ? `WHO’s range is too wide to say whether that is higher or lower than in ${middle}.` : `That is about the same as in ${middle}.`;
}

/** The read-out for one country on the map or in the ranking: name, figure, place. Its parts are separated by |. */
export function tipOf(v: View, p: Place, from: End, sure?: [number, number]): string {
  const x = v.at.get(p.iso)?.get(v.year);
  if (!x) return `${p.name}|No figure for ${v.year}`;
  const r = v.of.get(p.iso);
  const span = spanText(v, x);
  return [
    p.name,
    `${withUnit(v, x)}${span ? ` (${rangeName(v.m.key)}: ${span})` : ''}`,
    v.rate ? `${people(v, x.n!)} ${count(v).unit[x.n === 1 ? 0 : 1]}${orLess(x.edge, 'fewer')} in all` : '',
    r?.over ? 'More than its whole population' : '',
    r?.high && v.ranked > 1 && !(v.counts && r.v === 0) ? `${capital(placeText(v, r, from))}${sure && sure[0] !== sure[1] ? `, could be ${placesText(sure)}` : ''}` : '',
  ].filter(Boolean).join('|');
}

/** What the colours stand for, palest first. */
export function keyOf(v: View): { step: number; label: string }[] {
  const c = v.colours;
  const labels = keyLabels(c, (x, d) => (x >= 1e6 ? amount(x) : figure(x, d)));
  // A rate can be above zero and still smaller than the smallest one of the newest year.
  if (v.rate && c.floor && c.min === 0 && labels.length > 2) labels[1] = `under ${labels[2].split(' ')[0]}`;
  return keySteps(c).map((step, i) => ({ step, label: labels[i] }));
}
/** The class of a figure. Above zero is never coloured as zero, and "500 or fewer" belongs below 500. */
export function stepOf(v: View, c: Said): number {
  const x = c.edge === '<' ? c.v * (1 - 1e-9) : c.v;
  return v.colours.step(v.colours.floor && x > v.colours.min ? Math.max(x, v.colours.breaks[0]) : x);
}
/** What a darker colour means, in words. Nothing is called better or worse for counts, or for a measure that is not rated. */
export const colourNote = (v: View): string => (v.counts || v.m.rated === false ? 'Darker means higher.' : `Darker means higher, which is ${v.m.dir === 'better' ? 'better' : 'worse'}.`);

// ------------------------------------------------------------------ Over time

/** The name of the grey line that stands for all the countries. */
export const middleName = (v: View): string => (v.counts ? (v.rate ? `${regionName(v.region)} as a whole` : v.region ? `${v.region} Africa, total` : 'African total') : v.region ? `${v.region} Africa median` : 'African median');

/** A line that also knows WHO's range around its figures, for the read-out. */
export type Line = ChartSpec['series'][number] & { lo?: (number | null)[]; hi?: (number | null)[] };
export type Trend = Omit<ChartSpec, 'series'> & { series: Line[] };

/** The chart for the chosen countries. `chosen` has one entry for each colour, in order. */
export function trend(v: View, chosen: (string | null)[], places: Place[]): Trend {
  const first = v.years[0];
  const last = v.years.at(-1)!;
  const x = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const isos = v.scope.map((p) => p.iso);
  const picked = chosen.flatMap((iso, k) => (iso ? [{ iso, slot: (k + 1) as 1 | 2 | 3 | 4 }] : []));
  const along = (iso: string, k: 'v' | 'lo' | 'hi') => x.map((y) => v.at.get(iso)?.get(y)?.[k] ?? null);
  const series: Line[] = picked.map(({ iso, slot }) => ({ name: places.find((p) => p.iso === iso)!.name, slot, values: along(iso, 'v'), lo: along(iso, 'lo'), hi: along(iso, 'hi') }));
  const good = new Set(goodYears(v, v.m, isos));
  // A total dwarfs single countries, so it goes once countries are compared by number.
  if (!(v.counts && !v.rate && picked.length)) series.push({ name: middleName(v), slot: 'muted', dashed: picked.length > 0, values: x.map((y) => (good.has(y) ? together(v, isos, y)?.value ?? null : null)) });
  const bands: NonNullable<ChartSpec['bands']> = picked.length === 1 && series[0].lo!.some((e) => e != null) ? [{ name: rangeName(v.m.key), slot: picked[0].slot, lo: series[0].lo!, hi: series[0].hi! }] : [];
  // With a region chosen, every one of its countries is there as a thin line.
  const ghosts: NonNullable<ChartSpec['ghosts']> = v.region
    ? isos.filter((iso) => !chosen.includes(iso)).flatMap((iso) => {
        const pts = [...(v.at.get(iso) ?? [])].filter(([y]) => y >= first && y <= last).sort((a, b) => a[0] - b[0]);
        return pts.length > 1 ? [{ x: pts.map(([y]) => y), values: pts.map(([, c]) => c.v) }] : [];
      })
    : [];
  const all = [...series.flatMap((s) => s.values), ...bands.flatMap((b) => b.hi), ...ghosts.flatMap((g) => g.values)].filter((q): q is number => q != null);
  return {
    x, xFmt: 'year', yLabel: v.rate ? titleOf(v) : `${v.m.label}, ${v.m.unit}`, decimals: v.decimals, series, bands, ghosts, breakAt: v.m.newMethod?.from,
    ...(ghosts.length && all.length ? { yMax: Math.max(...all) } : {}),
    marks: x.length > 1 ? [{ x: v.year, label: String(v.year) }] : [],
  };
}

// ------------------------------------------------------------------ Moving about the map

export interface Point { id: string; x: number; y: number }
/** The country next to this one in a direction (dx, dy): the nearest one that lies mostly that way. */
export function neighbour(points: Point[], from: string, dx: number, dy: number): string | null {
  const a = points.find((p) => p.id === from);
  if (!a) return null;
  let best: string | null = null;
  let cost = Infinity;
  for (const p of points) {
    const along = (p.x - a.x) * dx + (p.y - a.y) * dy;
    const across = Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx);
    // More than 60 degrees off the line is another direction.
    if (p.id === from || along <= 0 || across > along * 1.75) continue;
    const c = along + across * 1.6;
    if (c < cost) { cost = c; best = p.id; }
  }
  return best;
}

// ------------------------------------------------------------------ To take away

/** Every year of a count as a CSV file, with the number, the population and the rate side by side. */
export function rateCsv(v: View): string {
  const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const short = (x?: number) => (x == null ? '' : Number(x.toPrecision(6)));
  const lines = ['iso3,country,region,year,number,population,per_100000_people,low_per_100000,high_per_100000,only_an_upper_limit,indicator,who_gho_code'];
  for (const p of v.scope)
    for (const [y, c] of [...(v.at.get(p.iso) ?? [])].sort((a, b) => a[0] - b[0]))
      lines.push([p.iso, q(p.name), q(regionName(p.region)), y, c.n, c.pop, short(c.v), short(c.lo), short(c.hi), c.edge === '<' ? 'yes' : '', q(v.m.label), v.m.code].join(','));
  return `\ufeff${lines.join('\r\n')}\r\n`;
}
