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
import { amount, cell, figure, fill, listed, ordinal, rounded, tiny } from './say.ts';
import { nameInText, unitInText, words } from './measures.ts';
import type { ChartSpec } from './linechart.ts';

export type Pt = [number, number];
export type SeriesMap = Record<string, Pt[]>;
export type Sex = 'B' | 'F' | 'M';
/** Counts can be shown for every 100,000 people, or as they are. */
export type Unit = 'rate' | 'number';
/** The end of the list that places are counted from. */
export type End = 'high' | 'low';
/** '<' when the source gives the figure only as "fewer than", '>' for "more than". */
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
  /** Figures that WHO gives only as "<100" or ">98": the years, by sex and country. */
  edge?: Partial<Record<Sex, Record<string, [number, Edge][]>>>;
}
export interface Place { iso: string; name: string; slug: string; region: string }
export interface Choice { sex: Sex; region: string; year: number; unit: Unit }

export interface Cell {
  v: number;
  lo?: number;
  hi?: number;
  edge?: Edge;
  /** When `v` is a rate we worked out: the number it came from, WHO's range around that number, and the population. */
  n?: number; nlo?: number; nhi?: number; pop?: number;
}
export interface Row extends Cell {
  iso: string; name: string; region: string;
  /** Places counted from the highest and from the lowest figure. Countries with the same figure share a place. */
  high: number; low: number;
  /** How many countries have exactly this figure, this one included. */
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
    const edges = new Map(m.edge?.[sex]?.[iso] ?? []);
    const pop = rate ? new Map(population![iso] ?? []) : null;
    const mine = new Map<number, Cell>();
    for (const [y, x] of s) {
      const r = range.get(y);
      const edge = edges.get(y);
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
  const colours = classes([...at.values()].flatMap((c) => c.get(full)?.v ?? []), counts && !rate);
  const out: Ready = { counts, rate, decimals, at, years, most, full, colours };
  kept.get(m)!.set(id, out);
  return out;
}

// ------------------------------------------------------------------ One view of it

export interface View extends Ready {
  m: Measure; sex: Sex; region: string; year: number;
  /** Countries in the chosen region, with or without a figure. */
  scope: Place[];
  /** Countries with a figure this year, highest first, and by name within a tie. */
  rows: Row[];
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
/** Order by figure. "Fewer than 100" comes below 100. */
const edgeOf = (c: Cell) => (c.edge === '<' ? -1 : c.edge === '>' ? 1 : 0);
const compare = (a: Cell, b: Cell) => a.v - b.v || edgeOf(a) - edgeOf(b);

export function look(m: Measure, population: SeriesMap | null, places: Place[], c: Choice): View {
  const sex = m.sex ? c.sex : 'B';
  const r = ready(m, sex, c.unit, population);
  const year = r.years.includes(c.year) ? c.year : r.full;
  const scope = places.filter((p) => !c.region || p.region === c.region);
  const isos = scope.map((p) => p.iso);
  const found = scope.flatMap((p) => { const x = r.at.get(p.iso)?.get(year); return x ? [{ p, x }] : []; });
  const rows: Row[] = found
    .map(({ p, x }) => ({
      ...x, iso: p.iso, name: p.name, region: p.region,
      high: 1 + found.filter((o) => compare(o.x, x) > 0).length,
      low: 1 + found.filter((o) => compare(o.x, x) < 0).length,
      tied: found.filter((o) => compare(o.x, x) === 0).length,
      over: x.pop != null && x.n! > x.pop,
    }))
    .sort((a, b) => compare(b, a) || a.name.localeCompare(b.name));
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
    ...r, m, sex, region: c.region, year, scope, rows, of, missing: scope.filter((p) => !of.has(p.iso)),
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
  // Always in the same order and with the same seed, so that the same view gives the same answer to everyone.
  const items = v.rows.map((r) => ({ id: r.iso, value: r.v, lo: r.lo, hi: r.hi })).sort((a, b) => (a.id < b.id ? -1 : 1));
  return { id: [v.m.key, v.year, v.region, from].join(' '), items, from, level: levelOf(v.m.key), seed: seedOf(`${v.m.key} ${v.year}`) };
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
/** Bold marks around the figure a sentence is about: **192**, **45%**. */
const strong = (text: string) => text.replace(/\{v\}%?/, '**$&**');
/** Counts that are really made are given in full. Estimates of people are rounded to three figures. */
const people = (v: View, n: number, edge?: Edge) => `${edge === '<' ? 'fewer than ' : edge === '>' ? 'more than ' : ''}${amount(n, v.m.kind === 'estimate' || v.m.unit === 'people')}`;
/** A figure for a sentence, with the source's own "less than". */
const say = (v: View, c: Pick<Cell, 'v' | 'edge'>) => `${c.edge === '<' && !tiny(c.v, v.decimals) ? 'less than ' : c.edge === '>' ? 'more than ' : ''}${figure(c.v, v.decimals)}`;

/** "192 per 1,000", "45%", "1,253 cases", "31 per 100,000": a figure of this view with its unit, for a sentence. */
export function withUnit(v: View, c: Pick<Cell, 'v' | 'edge'>): string {
  if (v.counts && !v.rate) { const n = people(v, c.v, c.edge); return `${n} ${count(v).unit[n === '1' ? 0 : 1]}`; }
  const x = say(v, c);
  const unit = w(v)?.unit ?? '';
  return `${x}${x === '1' ? unit.replace(/^ (litre|year)s$/, ' $1') : unit}`;
}
/** The same for a table, a map or a list: "186", "<0.1", "1,253". */
export const shown = (v: View, c: Pick<Cell, 'v' | 'edge'>): string => `${c.edge && !tiny(c.v, v.decimals) ? c.edge : ''}${cell(c.v, v.decimals)}`;
/** "119 to 268 per 1,000" */
const spanText = (v: View, lo: number, hi: number) => (w(v)?.unit === '%' ? `${figure(lo, v.decimals)}% to ${figure(hi, v.decimals)}%` : `${figure(lo, v.decimals)} to ${figure(hi, v.decimals)}${w(v)?.unit ?? ''}`);

/** The measure as a title. Counts per 100,000 people say so. */
export const titleOf = (v: View): string => (v.rate ? `${v.m.label}${v.m.unit === 'people' ? ',' : ''} per 100,000 people` : v.m.label);
/** The line under the title: what is counted, for whom, where and when. */
export const underTitle = (v: View): string =>
  [`${v.counts ? { 'reported cases': 'Cases that countries reported', 'estimated deaths': 'Estimated deaths', people: 'Number of people' }[v.m.unit] : unitInText(v.m.unit)}${v.sex === 'B' ? '' : `, ${sexName(v.sex)}`}`, regionName(v.region), v.year].join(' · ');

const mid = (region: string) => (region ? `the middle country of ${region} Africa` : 'the middle African country');
/** One figure in its own sentence, without the place: "there were **192** malaria cases for every 1,000 people at risk in 2025". */
const saysFigure = (v: View, c: Pick<Cell, 'v' | 'edge'>) => fill(strong(w(v)?.says ?? 'the figure was {v} in {y}'), { v: say(v, c), y: String(v.year), who: who(v) });
/** "Malaria killed an estimated **8,440** people in Zambia in 2025." or "In Zambia, there were **268** malaria cases …" */
function countryFigure(v: View, c: Cell, name: string): string {
  if (!v.counts) return `In ${theName(name)}, ${saysFigure(v, c)}.`;
  const n = c.n ?? c.v;
  const text = strong(n === 0 ? count(v).none : count(v).one);
  return `${capital(fill(c.edge ? text.replace('an estimated ', '') : text, { v: people(v, n, c.edge), y: String(v.year), place: theName(name) }))}.`;
}
/** "That is **41** for every 100,000 people." Very common things are also given out of 100. */
const perText = (v: View, per: number) => {
  if (per < 1000) return `That is **${figure(per, v.rate ? v.decimals : per >= 1 ? 1 : 2)}** for every 100,000 people.`;
  return `That is **${amount(per, true)}** for every 100,000 people, ${per > 100_000 ? 'which is more than one each' : `or about ${figure(per / 1000)} in every 100`}.`;
};
const changeText = (v: View): string => {
  const c = v.change;
  if (!c) return '';
  const thing = v.counts ? (v.rate ? 'the rate' : 'the number') : 'it';
  const was = v.counts && !v.rate ? people(v, c.a) : withUnit(v, { v: c.a });
  if (c.way === 'same') return `In ${c.from} ${thing} was about the same (${was}).`;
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
  if (v.rows.length < 2) return '';
  const top = v.rows[0];
  const end = v.rows.at(-1)!;
  const hi = extremes(v.rows, (r) => r.high, 'low');
  const lo = extremes(v.rows, (r) => r.low, 'low');
  const none = v.counts && end.v === 0;
  if (compare(top, end) === 0) return none ? '' : `All ${v.rows.length} countries have the same figure, ${withUnit(v, top)}.`;
  const at = (rows: Row[]) => `${someOf(rows)} (${withUnit(v, rows[0])}${rows.length > 1 ? ' each' : ''})`;
  const thing = v.counts ? (v.rate ? 'The rate' : 'The number') : 'The figure';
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
  else if (!v.counts) lead = `In ${mid(v.region)}, ${saysFigure(v, { v: v.middle! })}.`;
  else if (v.total === 0) lead = `${capital(fill(count(v).zero, { places: groupText(v) }))} for ${v.year}.`;
  else lead = `${capital(fill(strong(count(v).all), { v: people(v, v.total!), y: String(v.year), where: `in ${groupText(v)}`, group: africanCountries(v, v.rows.length) }))}.`;
  if (v.total && v.perPeople != null) more.push(perText(v, v.perPeople));
  more.push(changeText(v), v.crosses ? v.m.newMethod!.note : '', endsText(v), swingText(v));

  const have = v.missing.length
    ? `${v.rows.length} of the ${v.scope.length} countries${v.region ? ` of ${v.region} Africa` : ''} ${v.rows.length === 1 ? 'has' : 'have'} a figure for ${v.year}.`
    : `All ${v.rows.length} countries${v.region ? ` of ${v.region} Africa` : ''} have a figure for ${v.year}.`;
  const notes = [
    overText(v),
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
export const placeText = (v: View, r: Row, from: End): string => `${r.tied > 1 ? 'joint ' : ''}${ordinal(r[from])} of ${v.rows.length}`;
/** "8th to 17th" */
export const placesText = ([lo, hi]: [number, number]): string => (lo === hi ? ordinal(lo) : `${ordinal(lo)} to ${ordinal(hi)}`);
/** Where a country stands in the list, and how sure that is. */
function standing(v: View, r: Row, from: End, sure?: [number, number]): string {
  if (v.counts && r.v === 0) return r.tied > 1 ? `It is one of ${inWords(r.tied)} countries with none.` : 'It is the only country with none.';
  const Name = v.counts ? 'It' : capital(theName(r.name));
  const thing = v.counts ? (v.rate ? 'rate' : 'number') : 'figure';
  const list = `the ${v.rows.length} countries${v.region ? ` of ${v.region} Africa` : ''}${v.missing.length ? ' in the list' : ''}`;
  const end = r.high === 1 ? 'highest' : r.low === 1 ? 'lowest' : '';
  const place = !end
    ? `${Name} is ${placeText(v, r, from)}${v.region ? ` in ${v.region} Africa` : ''}${v.counts ? ` by ${thing}` : ''}, counting from the ${from === 'high' ? 'highest' : 'lowest'}.`
    : r.tied > 1 ? `${Name} shares the ${end} ${thing} of ${list} with ${inWords(r.tied - 1)} other${r.tied > 2 ? 's' : ''}.` : `${Name} has the ${end} ${thing} of ${list}.`;
  if (!sure) return place;
  return `${place} Allowing for doubt in the estimates, it ${sure[0] === sure[1] ? `stays ${ordinal(sure[0])}` : `could be anywhere from ${ordinal(sure[0])} to ${ordinal(sure[1])}`}.`;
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
  if (v.counts && x.pop && x.n! > 0) out.push(perText(v, (x.n! / x.pop) * 100_000));
  if (x.lo != null && x.hi != null) {
    const top = v.counts ? people(v, x.nhi ?? x.hi) : withUnit(v, { v: x.hi });
    const all = v.counts ? `${people(v, x.nlo ?? x.lo)} to ${top}` : spanText(v, x.lo, x.hi);
    out.push(`${rangeName(v.m.key)} ${x.edge === '<' && x.lo === x.v ? `goes up to ${top}` : `is ${all}`}.`);
  }
  const r = v.of.get(p.iso);
  if (!r) out.push(`${Name} is in ${regionName(p.region)}, so it has no place in the list for ${regionName(v.region)}.`);
  else if (v.rows.length > 1) {
    out.push(standing(v, r, from, sure));
    if (!v.counts && v.rows.length > 2) out.push(againstMiddle(v, r));
  }
  return out;
}
/** Higher or lower than the middle country, or too close to call. The rule is the one the country profiles use. */
function againstMiddle(v: View, r: Row): string {
  const middle = `${mid(v.region)} (${withUnit(v, { v: v.middle! })})`;
  const a = verdict({ value: r.v, lo: r.lo, hi: r.hi }, v.middle!, 'neutral');
  if (a.side !== 'same') return `That is ${a.side === 'above' ? 'higher' : 'lower'} than in ${middle}.`;
  return a.by === 'range' ? `WHO’s range is too wide to say whether that is higher or lower than in ${middle}.` : `That is about the same as in ${middle}.`;
}

/** The read-out for one country on the map or in the ranking: name, figure, place. Its parts are separated by |. */
export function tipOf(v: View, p: Place, from: End, sure?: [number, number]): string {
  const x = v.at.get(p.iso)?.get(v.year);
  if (!x) return `${p.name}|No figure for ${v.year}`;
  const r = v.of.get(p.iso);
  return [
    p.name,
    `${withUnit(v, x)}${x.lo != null && x.hi != null ? ` (${rangeName(v.m.key)}: ${spanText(v, x.lo, x.hi)})` : ''}`,
    v.rate ? `${people(v, x.n!, x.edge)} ${count(v).unit[x.n === 1 ? 0 : 1]} in all` : '',
    r?.over ? 'More than its whole population' : '',
    r && v.rows.length > 1 && !(v.counts && r.v === 0) ? `${capital(placeText(v, r, from))}${sure && sure[0] !== sure[1] ? `, could be ${placesText(sure)}` : ''}` : '',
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
/** The class of a figure. Above zero is never coloured as zero. */
export const stepOf = (v: View, x: number): number => v.colours.step(v.colours.floor && x > v.colours.min ? Math.max(x, v.colours.breaks[0]) : x);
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
  const lines = ['iso3,country,region,year,number,population,per_100000_people,low_per_100000,high_per_100000,indicator,who_gho_code'];
  for (const p of v.scope)
    for (const [y, c] of [...(v.at.get(p.iso) ?? [])].sort((a, b) => a[0] - b[0]))
      lines.push([p.iso, q(p.name), q(regionName(p.region)), y, c.n, c.pop, short(c.v), short(c.lo), short(c.hi), q(v.m.label), v.m.code].join(','));
  return `\ufeff${lines.join('\r\n')}\r\n`;
}
