/**
 * Everything the data explorer works out, apart from drawing it: which years to offer, rates per 100,000 people, places
 * and ties, colour classes, the trend, and every sentence.
 *
 * No data and no page code in here. The first view is made with it when the site is built, the browser makes every next
 * view with the same code, and tests/explore.test.mjs checks it on every measure and country. What each statistic assumes
 * is in src/lib/methods.ts (`typical`, `totals`, `ranks`).
 */
import { classes, keyLabels, keySteps, type Classes } from './breaks.ts';
import { median, seedOf, type Ranged } from './stats.ts';
import { sharedPlaces, type Place as Held } from './places.ts';
import { MARGIN, extremes, verdict } from './judge.ts';
import { bare, limitOf, type Limit } from './atmost.ts';
import { levelOf, rangeName } from './levels.ts';
import { inWords, theName } from './format.ts';
import { exact, outwards, rangeText } from './chartwords.ts';
import { rateDecimals } from './percapita.ts';
import { gapOf, sayGap, shortGap, type Gap } from './secondview.ts';
import { amount, cell, figure, fill, fine, listed, ordinal, rounded } from './say.ts';
import { nameInText, unitInText, words } from './measures.ts';
import { COUNTS, estimated, fileKind, NOT_RATED, ORIGIN, type FileKind } from './conditions.ts';
import { ageUnit, isAdjusted, WHY_ADJUSTED } from './adjusted.ts';
import { CAUTION_SHORT, PROJECTION, cautionFor, projectedFrom, projectedShort, sayCautions, sayListProjected, sayProjected, smokingOnly, standsApart } from './projected.ts';
import type { ChartSpec } from './linechart.ts';

export type Pt = [number, number];
export type SeriesMap = Record<string, Pt[]>;
/** WHO's own ranges, by country: [year, low, high]. */
export type Ranges = Record<string, [number, number, number][]>;
export type Sex = 'B' | 'F' | 'M';
/** Counts can be shown for every 100,000 people, or as they are. */
export type Unit = 'rate' | 'number';
/** The end of the list that places are counted from. */
export type End = 'high' | 'low';

/** One measure as /data/<key>.json gives it. */
export interface Measure {
  key: string; label: string; unit: string; group: string; /** 'neutral': a high figure is neither good nor bad. */ dir: 'worse' | 'better' | 'neutral'; /** Our word for a page, or the word in the measure's file (conditions.ts). */ kind: 'reported' | FileKind;
  decimals: number; sex: boolean; code: string; sourceUpdated?: string; fetchedAt?: string;
  /** WHO's own page about this measure, and the address its figures are read from. A copy from before 24 December 2026 lacks the first. */
  whoPage?: string; api?: string;
  /** False for a measure where a higher figure is neither better nor worse. */
  rated?: boolean;
  newMethod?: { from: number; note: string } | null;
  /** Set when these figures are older than the rest: what happened, in one sentence. */
  older?: string;
  series: SeriesMap; bySex?: { F: SeriesMap; M: SeriesMap };
  /** The range around a figure for both sexes, and those for women and for men. A copy from before December 2026 lacks the second. */
  range?: Ranges; rangeBySex?: { F: Ranges; M: Ranges };
  /** Ranges whose two ends are the same, such as “<100 to <100”. They are not drawn (figures.ts). */
  flat?: Ranges;
  /** For tobacco: the year of each country's last survey, and the countries where only smoking is counted (projected.ts). */
  lastSurvey?: Record<string, number>; smokingOnly?: string[];
  /** WHO's own warning beside a country's figures, in its words (projected.ts). */
  caution?: Record<string, string>;
  /** The World Bank's figure for the same country and year, where it is far from WHO's (secondview.ts). */
  bank?: Gap[];
}
export interface Place { iso: string; name: string; slug: string; region: string }
export interface Choice { sex: Sex; region: string; year: number; unit: Unit }

export interface Cell {
  v: number;
  lo?: number;
  hi?: number;
  /** The figure is only a limit (atmost.ts): the truth lies under it or over it. */
  edge?: Limit;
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
export interface Change {
  from: number; a: Said; b: Said; diff: number; share: number | null;
  /** 'unknown' when one of the two figures is only a limit, and the truth could have gone either way. */
  way: 'up' | 'down' | 'same' | 'unknown';
  /** One of the two is only a limit: the direction can be certain, the size never is. */
  open: boolean;
}
/** A figure, and whether it is only a limit. */
export type Said = Pick<Cell, 'v' | 'edge'>;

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

/** WHO's ranges around the figures that are shown: those for everyone together, for women, or for men. */
const rangesOf = (m: Measure, sex: Sex): Ranges | undefined => (sex === 'B' ? m.range : m.rangeBySex?.[sex]);
const some = (r?: Ranges): boolean => !!r && Object.keys(r).length > 0;

/** The truth lies below this figure. */
const low = (edge?: Limit) => edge === 'under';
/**
 * How many decimals a figure needs. A small one never looks like nothing: 0.12, not 0 (the rule of targets.ts).
 * A rate that we worked out has two below 1, one below 100 and none above.
 */
export const digits = (r: Pick<Ready, 'counts' | 'rate' | 'decimals'>, x: number): number =>
  r.rate ? rateDecimals(x) : r.counts ? 0 : fine(x, r.decimals);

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
    const range = new Map((rangesOf(m, sex)?.[iso] ?? []).map(([y, lo, hi]) => [y, [lo, hi]] as const));
    const pop = rate ? new Map(population![iso] ?? []) : null;
    const mine = new Map<number, Cell>();
    for (const [y, x] of s) {
      const r = range.get(y);
      const edge = limitOf(x);
      let c: Cell = r ? { v: x, lo: r[0], hi: r[1] } : { v: x };
      if (pop) {
        const p = pop.get(y);
        if (!p) continue;
        const per = (q: number) => (bare(q) / p) * 100_000;
        c = { v: per(x), n: bare(x), pop: p, ...(r && { lo: per(r[0]), hi: per(r[1]), nlo: r[0], nhi: r[1] }) };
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
  const decimals = rate || counts ? 0 : m.decimals;
  // One set of classes for every year, from the newest full one: when the slider moves, a darker map means higher figures.
  const now = [...at.values()].flatMap((c) => c.get(full) ?? []);
  // Nobody knows where below its limit such a figure lies, so no class may begin there. As a rate it is not used at all.
  const known = rate && now.some((c) => !c.edge) ? now.filter((c) => !c.edge) : now;
  const colours = classes(known.map(level(known)), counts && !rate);
  const out: Ready = { counts, rate, decimals, at, years, most, full, colours };
  kept.get(m)!.set(id, out);
  return out;
}

/**
 * Figures that are only limits cannot be put in order: "under 200" may be more than "under 100", or less. So all of
 * them, and any figure they could hide, count as equal.
 */
const level = (cells: Cell[]): ((c: Said) => number) => {
  const least = Math.max(-Infinity, ...cells.filter((c) => low(c.edge)).map((c) => c.v));
  const most = Math.min(Infinity, ...cells.filter((c) => c.edge === 'over').map((c) => c.v));
  return (c) => Math.min(most, Math.max(least, c.v));
};
/** The middle one of several figures. It is only a limit itself when a figure it is made of is one. */
function middleCell(cells: Cell[]): Said {
  const s = [...cells].sort((a, b) => a.v - b.v);
  const k = s.length >> 1;
  const made = s.length % 2 ? [s[k]] : [s[k - 1], s[k]];
  // The middle of "<0.1" and 0.2 is under 0.15.
  const edge = made.find((c) => c.edge)?.edge;
  return { v: median(cells.map((c) => bare(c.v))), ...(edge && { edge }) };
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
  /** The middle figure is only a limit, or the total rests on limits for more than 5%. */
  middleEdge?: Limit;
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
function together(r: Ready, isos: string[], year: number): (Said & { total: number | null; per: number | null }) | null {
  const cells = isos.flatMap((iso) => r.at.get(iso)?.get(year) ?? []);
  if (!cells.length) return null;
  if (!r.counts) return { ...middleCell(cells), total: null, per: null };
  const sum = (of: Cell[]) => of.reduce((t, c) => t + (c.n ?? bare(c.v)), 0);
  const total = sum(cells);
  const people = cells.reduce((t, c) => t + (c.pop ?? 0), 0);
  const per = people ? (total / people) * 100_000 : null;
  // Each limit is counted in full. That hardly moves a large total. A small one becomes a limit itself.
  const open = sum(cells.filter((c) => c.edge)) > MARGIN * total;
  return { v: r.rate ? per! : total, total, per, ...(open && { edge: 'under' as const }) };
}
/** Years in which this group of countries is complete enough to be summed up in one figure. */
function goodYears(r: Ready, m: Measure, isos: string[]): number[] {
  const n = (y: number) => isos.filter((iso) => r.at.get(iso)?.has(y)).length;
  const best = Math.max(...r.years.map(n));
  return r.years.filter((y) => n(y) > 0 && ((!r.counts && estimated(m)) || n(y) >= best * 0.8));
}

export function look(m: Measure, population: SeriesMap | null, places: Place[], c: Choice): View {
  const sex = m.sex ? c.sex : 'B';
  const r = ready(m, sex, c.unit, population);
  const year = r.years.includes(c.year) ? c.year : r.full;
  const scope = places.filter((p) => !c.region || p.region === c.region);
  const isos = scope.map((p) => p.iso);
  const found = scope.flatMap((p) => { const x = r.at.get(p.iso)?.get(year); return x ? [{ p, x }] : []; });
  // Limits share a place. As a rate, each limit falls somewhere else among the known rates, and then such a country has
  // no place at all.
  const at = r.rate ? (x: Said) => x.v : level(found.map(({ x }) => x));
  const placed = found.filter(({ x }) => !(r.rate && x.edge)).map(({ x }) => at(x));
  const rows: Row[] = found
    .map(({ p, x }) => {
      const has = !(r.rate && x.edge);
      const q = at(x);
      return {
        ...x, iso: p.iso, name: p.name, region: p.region,
        high: has ? 1 + placed.filter((o) => o > q).length : 0,
        low: has ? 1 + placed.filter((o) => o < q).length : 0,
        tied: has ? placed.filter((o) => o === q).length : 0,
        over: x.pop != null && x.n! > x.pop,
      };
    })
    .sort((a, b) => Number(!a.high) - Number(!b.high) || at(b) - at(a) || a.name.localeCompare(b.name));
  const now = together(r, isos, year);
  const good = goodYears(r, m, isos);
  // The first year is one that at least 8 in 10 of all the countries have, so that a change is not a change in who reports.
  const from = good.find((y) => r.most.has(y)) ?? year;
  const crosses = m.newMethod != null && from < m.newMethod.from && year >= m.newMethod.from;
  const a = together(r, isos, from);
  const b = now;
  let change: Change | null = null;
  // Only between estimates made with one method. Reported figures jump from year to year, and so does the list of countries that report.
  if (a && b && from < year && estimated(m) && !crosses) {
    // Worked out from the figures as they are printed, so that a reader who subtracts one from the other gets the same.
    const diff = rounded(b.v, digits(r, b.v)) - rounded(a.v, digits(r, a.v));
    const share = a.v > 0 ? (b.v - a.v) / a.v : null;
    const open = !!(a.edge || b.edge);
    // Less than 5% either way is about the same (judge.ts).
    const same = Math.abs(diff) < 1e-9 || (share != null && Math.abs(share) < MARGIN);
    const way = same ? 'same' : b.v > a.v ? 'up' : 'down';
    // From under 1 to 2 is a rise, whatever the 1 was. From 2 to under 3 can be anything.
    const sure = way === 'up' ? a.edge !== 'over' && !low(b.edge) : way === 'down' ? !low(a.edge) && b.edge !== 'over' : false;
    change = { from, a: { v: a.v, edge: a.edge }, b: { v: b.v, edge: b.edge }, diff, share, open, way: open && !sure ? 'unknown' : way };
  }
  const before: Pt[] = r.counts && !estimated(m) ? good.filter((y) => y < year && y >= year - 10).map((y) => [y, together(r, isos, y)!.v]) : [];
  const swing = before.length > 2 ? { lo: before.reduce((p, q) => (q[1] < p[1] ? q : p)), hi: before.reduce((p, q) => (q[1] > p[1] ? q : p)) } : null;
  const of = new Map(rows.map((x) => [x.iso, x]));
  return {
    ...r, m, sex, region: c.region, year, scope, rows, ranked: placed.length, of, missing: scope.filter((p) => !of.has(p.iso)),
    middle: b?.v ?? null, middleEdge: b?.edge, total: now?.total ?? null, perPeople: now?.per ?? null, change, swing, crosses, ranged: rows.some((x) => x.lo != null),
  };
}

// ------------------------------------------------------------------ Range of places

export interface Question {
  id: string; items: Ranged[]; from: End; level: number; seed: number;
  /** Countries whose figure is only a limit. They share a place with every other figure that low, and a range of places beside them would claim to know more. */
  open: string[];
}
/**
 * What has to be simulated to say how sure the places are, or null when there is nothing to simulate: WHO gives no
 * range, or the figures are counts of cases or deaths, which are not a league table.
 */
export function placesQuestion(v: View, from: End): Question | null {
  if (v.counts || !v.ranged || v.rows.length < 2) return null;
  const at = level(v.rows);
  const end = (x?: number) => (x == null ? undefined : at({ v: x }));
  // In the order of the data and with the seed of the measure, as the country profiles do (standing.ts). A range that WHO
  // gives beside a limit takes part there too. So the same view gives the same answer to everyone, on both pages.
  const items = [...v.at.keys()].flatMap((iso) => { const r = v.of.get(iso); return r ? [{ id: iso, value: at(r), lo: end(r.lo), hi: end(r.hi) }] : []; });
  return { id: [v.m.key, v.sex, v.year, v.region, from].join(' '), items, from, level: levelOf(v.m.key), seed: seedOf(v.m.key), open: v.rows.filter((r) => r.edge).map((r) => r.iso) };
}
/** For each country, the middle 90% of the places it takes in 1,000 simulated lists: the lowest and the highest of them. */
export type Places = Map<string, [number, number]>;
export const simulate = (q: Question): Map<string, Held> => sharedPlaces(q.items, q.from, q.level, q.seed);
/**
 * The answer, ready to print. A range always holds the place that the published figures give. A country for which WHO
 * gives no range gets none here: nothing is known about how sure its place is.
 */
export function placesFrom(q: Question, answer: Map<string, Held>): Places {
  const known = q.items.filter((it) => it.lo != null && it.hi != null && !q.open.includes(it.id));
  return new Map(known.map((it) => { const p = answer.get(it.id)!; return [it.id, [p.lo!, p.hi!]]; }));
}

// ------------------------------------------------------------------ Words

const w = (v: View) => words[v.m.key];
const count = (v: View) => w(v).count!;
const who = (v: View) => w(v)?.who?.[v.sex === 'B' ? 0 : v.sex === 'F' ? 1 : 2] ?? '';
/** The same people in a line that is not a sentence: "women", "girls", "men and boys". */
export const sexName = (v: View): string => {
  const x = who(v);
  return x === 'woman' ? 'women' : x === 'man' ? 'men' : x && !x.startsWith('baby') ? x : v.sex === 'F' ? 'women and girls' : 'men and boys';
};
/** ", men" after a name or a unit. Nothing for everyone together. */
const forSex = (v: View): string => (v.sex === 'B' ? '' : `, ${sexName(v)}`);
/** WHO has a range for these figures, and our copy does not have it: one sex is shown, from a file of before December 2026. */
export const rangeWanting = (v: View): boolean => v.sex !== 'B' && some(v.m.range) && !some(rangesOf(v.m, v.sex));
/** A capital at the start, also behind a bold mark. */
const capital = (text: string) => text.replace(/^\**\p{L}/u, (c) => c.toUpperCase());
/** "under 500", "over 98": the words of sayLimit() in atmost.ts, for a rate and a total as well. */
const bound = (text: string, edge?: Limit) => (edge ? `${edge} ${text}` : text);
/** Bold marks around the figure a sentence is about: **192**, **45%**, **under 0.1%**. */
const strong = (text: string, edge?: Limit) => text.replace(/\{v\}%?/, (x) => `**${bound(x, edge)}**`);
/** A sentence about a number of people. "An estimated under 500" is no English. */
const strongCount = (text: string, edge?: Limit) => strong(edge ? text.replace('an estimated ', '') : text, edge);
/** Counts that are really made are given in full. Estimates of people are rounded to three figures. */
const people = (v: View, n: number, edge?: Limit) => bound(amount(n, estimated(v.m) || v.m.unit === 'people'), edge);
/** A figure in a sentence. The last digits of a rate in the thousands mean nothing. */
const num = (v: View, x: number, edge?: Limit) => (v.rate && x >= 1000 ? amount(x, true) : figure(outwards(x, digits(v, x), edge), digits(v, x)));
const middleOf = (v: View): Said => ({ v: v.middle!, edge: v.middleEdge });

/** "192 per 1,000", "45%", "1,253 cases", "31 per 100,000": a figure of this view with its unit, for a sentence. */
export function withUnit(v: View, c: Said): string {
  if (v.counts && !v.rate) { const n = people(v, c.v); return bound(`${n} ${count(v).unit[n === '1' ? 0 : 1]}`, c.edge); }
  const x = num(v, c.v, c.edge);
  const unit = w(v)?.unit ?? '';
  return bound(`${x}${x === '1' ? unit.replace(/^ (litre|year)s$/, ' $1') : unit}`, c.edge);
}
/** The same for a table, a map or a list: "186", "<0.01", "under 500". A limit has as many digits as WHO gives it: "under 0.1", not "under 0.10". */
export const shown = (v: View, c: Said): string =>
  bound(c.edge && !v.counts ? bare(c.v).toLocaleString('en-GB', { maximumFractionDigits: 4 }) : cell(outwards(c.v, digits(v, c.v), c.edge), digits(v, c.v), v.rate ? undefined : v.decimals), c.edge);
/** Measured in percent, so that a figure on its own can carry the sign. */
const inPercent = (v: View) => w(v)?.unit === '%';
/** The same with the sign, for a place where no unit stands beside it: "45.0%", "under 0.1%". */
export const brief = (v: View, c: Said): string => (inPercent(v) ? shown(v, c).replace(/[\d.,]*\d/, '$&%') : shown(v, c));
/** The unit of the measure in plain words: "% of adults, adjusted for age". */
const unitText = (v: View): string => unitInText(ageUnit(v.m.key, v.m.unit));
/** The line above a list of figures: what they count, and for whom. */
export const unitLine = (v: View): string => `${capital(v.rate ? 'per 100,000 people' : v.counts ? v.m.unit : unitText(v))}${forSex(v)}`;
/** The unit that follows a figure of a list, for those who hear the list. A percentage carries its sign already. */
export const unitAfter = (v: View, c: Said): string =>
  inPercent(v) ? '' : v.counts && !v.rate ? ` ${count(v).unit[c.v === 1 ? 0 : 1]}` : (w(v)?.unit ?? '');
/** WHO's range on its own, for a table: "119 to 268", "2.1% to 5.4%". '' when there is none. */
export const rangeOf = (v: View, x: Cell): string => spanText(v, x, false, '');
/** WHO's range around a figure: "119 to 268 per 1,000", "up to 780 deaths". '' when it says no more than the figure itself. */
function spanText(v: View, x: Cell, whole = false, after = w(v)?.unit ?? ''): string {
  if (x.lo == null || x.hi == null) return '';
  // The limits are limits of the number, so for a rate we look at the number it came from.
  const [lo, hi] = [{ v: x.lo, edge: limitOf(x.nlo ?? x.lo) }, { v: x.hi, edge: limitOf(x.nhi ?? x.hi) }];
  const percent = inPercent(v);
  const f = (c: Said, n?: number) => (whole && v.counts ? people(v, n ?? c.v, c.edge) : bound(`${num(v, c.v, c.edge)}${percent ? '%' : ''}`, c.edge));
  const unit = whole || percent ? '' : after;
  // Between two upper limits only the larger one says anything, and the figure itself may already have said it.
  if (low(x.edge) || (low(lo.edge) && low(hi.edge))) return x.hi > x.v ? `${low(hi.edge) ? '' : 'up to '}${f(hi, x.nhi)}${unit}` : '';
  return `${low(lo.edge) && whole ? 'from ' : ''}${f(lo, x.nlo)} to ${f(hi, x.nhi)}${unit}`;
}

/** The measure as a title: "Obesity, men". Counts per 100,000 people say so. The tab, the map and the citation use it too, so it says whose figures they are. */
export const titleOf = (v: View): string => `${v.rate ? `${v.m.label}${v.m.unit === 'people' ? ',' : ''} per 100,000 people` : v.m.label}${forSex(v)}`;
/** The line under the title: where, when and what is counted. */
export const underTitle = (v: View): string =>
  `${regionName(v.region)}, ${v.year} · ${v.counts ? { 'reported cases': 'cases that countries reported', 'estimated deaths': 'estimated deaths', people: 'number of people' }[v.m.unit] : unitText(v)}`;

const mid = (region: string) => (region ? `the middle country of ${region} Africa` : 'the middle African country');
/** One figure in its own sentence, without the place: "there were **192** malaria cases for every 1,000 people at risk in 2025". */
const saysFigure = (v: View, c: Said) =>
  fill(strong(w(v)?.says ?? 'the figure was {v} in {y}', c.edge), { v: num(v, c.v), y: String(v.year), who: who(v) });
/** "Malaria killed an estimated **8,440** people in Zambia in 2025." or "In Zambia, there were **268** malaria cases …" */
function countryFigure(v: View, c: Cell, name: string): string {
  if (!v.counts) return `In ${theName(name)}, ${saysFigure(v, c)}.`;
  const n = c.n ?? c.v;
  return `${capital(fill(strongCount(n === 0 ? count(v).none : count(v).one, c.edge), { v: people(v, n), y: String(v.year), place: theName(name) }))}.`;
}
/** "That is **41** for every 100,000 people." Very common things are also given out of 100. */
const perText = (v: View, per: number, edge?: Limit) => {
  if (per < 1000) return `That is **${bound(figure(outwards(per, rateDecimals(per), edge), rateDecimals(per)), edge)}** for every 100,000 people.`;
  return `That is **${amount(per, true)}** for every 100,000 people, ${per > 100_000 ? 'which is more than one each' : `or about ${figure(per / 1000)} in every 100`}.`;
};
const changeText = (v: View): string => {
  const c = v.change;
  if (!c) return '';
  const thing = v.counts ? (v.rate ? 'the rate' : 'the number') : 'it';
  const was = v.counts && !v.rate ? people(v, c.a.v, c.a.edge) : withUnit(v, c.a);
  if (c.way === 'same') return `In ${c.from} ${thing} was about the same (${was}).`;
  if (c.way === 'unknown') return `In ${c.from} ${thing} was ${was}. Both figures are rough, so the change is not known.`;
  const went = c.way === 'down' ? 'fallen' : 'risen';
  if (c.open) return `In ${c.from} ${thing} was ${was}, so it has ${went}. One of the two figures is rough, so how far is not known.`;
  if (c.b.v === 0) return `In ${c.from} ${thing} was ${was}, so it has fallen to zero.`;
  const how = w(v)?.change;
  const size = figure(Math.abs(c.diff), Math.max(digits(v, c.a.v), digits(v, c.b.v)));
  const by = how?.by === 'difference' ? ` by **${size} ${size === '1' ? how.one : how.many}**` : c.share == null ? '' : ` by **${figure(Math.abs(c.share) * 100)}%**`;
  return `In ${c.from} ${thing} was ${was}, so it has ${went}${by}.`;
};
const swingText = (v: View): string => {
  if (!v.swing) return '';
  const { lo, hi } = v.swing;
  const f = (x: number) => (v.rate ? num(v, x) : people(v, x));
  const what = v.rate ? 'rate' : 'total';
  return lo[1] === hi[1] ? `In the ten years before, the yearly ${what} was always ${f(lo[1])}.` : `In the ten years before, the yearly ${what} ran from ${f(lo[1])} (${lo[0]}) to ${f(hi[1])} (${hi[0]}).`;
};
/** Up to three countries by name, more as a number. */
const someOf = (rows: Row[]) => (rows.length > 3 ? `${inWords(rows.length)} countries` : listed(rows.map((r) => theName(r.name))));
/** Who is highest and lowest. A tie is a tie: nobody wins by alphabet. */
function endsText(v: View): string {
  // Where WHO counts only smoking, or asks for caution, a figure is not called the highest or the lowest of all.
  const [out, rows] = [true, false].map((is) => v.rows.slice(0, v.ranked).filter((r) => standsApart(v.m, r.iso) === is));
  if (rows.length < 2) return '';
  const text = endsOf(v, rows);
  // Egypt's 25% is only smoking, and it stands first in the list for North Africa. So the sentence says whom it leaves out.
  const beyond = out.filter((r) => r.v >= rows[0].v || r.v <= rows.at(-1)!.v);
  if (!text || !beyond.length) return text;
  return `${beyond.every((r) => smokingOnly(v.m, r.iso)) ? 'Among countries where WHO counts every kind of tobacco' : `Leaving out ${someOf(beyond)}, where WHO asks for caution`}, ${text[0].toLowerCase()}${text.slice(1)}`;
}
function endsOf(v: View, rows: Row[]): string {
  const top = rows[0];
  const end = rows.at(-1)!;
  const hi = extremes(rows, (r) => r.high, 'low');
  const lo = extremes(rows, (r) => r.low, 'low');
  const none = v.counts && end.v === 0;
  if (top.tied === rows.length) return none ? '' : top.edge ? `In all ${rows.length} countries the figure is ${withUnit(v, top)}.` : `All ${rows.length} countries have the same figure, ${withUnit(v, top)}.`;
  // Countries at different limits share a place: the widest of the limits is true for all of them.
  const at = (tie: Row[]) => `${someOf(tie)} (${withUnit(v, tie.reduce((a, b) => (b.v > a.v ? b : a)))}${tie.length > 1 ? ' each' : ''})`;
  const thing = v.counts ? (v.rate ? 'The rate' : 'The number') : 'The figure';
  // A rate of which only an upper limit is known could be the lowest of all.
  if (v.ranked < v.rows.length) return `${thing} is highest in ${at(hi)}.`;
  if (none) return `${thing} is highest in ${at(hi)}. ${capital(fill(count(v).zero, { places: someOf(lo) }))}.`;
  const high = `${thing} is highest in ${at(hi)}`, low = end.v === 0 ? `zero in ${someOf(lo)}` : `lowest in ${at(lo)}`;
  const both = `${high}${end.v === 0 ? ',' : ''} and ${low}.`;
  // Several countries on both sides, each side with its unit, can be more than 25 words. Then it is two sentences.
  return both.split(' ').length > 25 ? `${high}. It is ${low}.` : both;
}

/** More people counted than the country has. The sentence is true whatever the reason turns out to be. */
export function overText(v: View): string {
  const over = v.rows.filter((r) => r.over);
  if (!over.length) return '';
  const both = 'Both figures are shown as their sources published them.';
  if (over.length === 1) return `The number given for ${theName(over[0].name)} (${amount(over[0].n!, true)}) is larger than its whole population (${amount(over[0].pop!, true)}), so it is marked with †. ${both}`;
  return `For ${someOf(over)} the number given is larger than the whole population. They are marked with †. ${both}`;
}
/** Some small figures are given only as "under 500", and a very high one as "over 98%". */
export function limitText(v: View): string {
  const rows = v.rows.filter((r) => r.edge);
  if (!rows.length) return '';
  const widest = rows.reduce((a, b) => ((b.n ?? b.v) > (a.n ?? a.v) ? b : a));
  const example = v.counts ? bound(`${people(v, widest.n ?? widest.v)} ${count(v).unit[1]}`, widest.edge) : withUnit(v, widest);
  const one = rows.length === 1;
  // Said already, where it is true of every country in the list.
  if (!v.counts && v.rows[0].tied === v.rows.length) return '';
  return [
    `For ${one ? theName(rows[0].name) : `${inWords(rows.length)} countries`} ${one ? 'WHO gives only a limit,' : 'WHO gives only a limit, such as'} “${example}”.`,
    v.counts && v.rows.length > 1 ? `The total counts ${one ? 'it' : 'each of them'} at that limit, so it can be a little too high.` : '',
    v.rate ? `${one ? 'It has' : 'They have'} no place in the list, because ${one ? 'its rate' : 'their rates'} could be anywhere below the limit.` : '',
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
  else lead = `${capital(fill(strongCount(count(v).all, v.middleEdge), { v: people(v, v.total!), y: String(v.year), where: `in ${groupText(v)}`, group: africanCountries(v, v.rows.length) }))}.`;
  if (v.total && v.perPeople != null) more.push(perText(v, v.perPeople, v.middleEdge));
  // What the figure takes as given comes right after it, before anything is made of it.
  more.push(COUNTS[v.m.key] ?? '', changeText(v), v.crosses ? v.m.newMethod!.note : '', endsText(v), swingText(v));

  const have = v.missing.length
    ? `${v.rows.length} of the ${v.scope.length} countries${v.region ? ` of ${v.region} Africa` : ''} ${v.rows.length === 1 ? 'has' : 'have'} a figure for ${v.year}.`
    : `All ${v.rows.length} countries${v.region ? ` of ${v.region} Africa` : ''} have a figure for ${v.year}.`;
  const notes = [
    overText(v), limitText(v),
    w(v)?.over && v.rows.some((r) => (r.hi ?? r.v) > 100) ? w(v).over! : '',
    have,
    ORIGIN[v.m.key] ? ORIGIN[v.m.key].says
    : estimated(v.m) ? 'These are estimates, worked out by WHO and its partners from the records and surveys each country has.'
    : v.m.unit === 'reported cases' ? 'These are the cases that countries found and reported. A country that tests more finds more.'
    : 'Countries reported these figures themselves. Some report late, and some do not report at all.',
    ...sayListProjected(v.m, v.rows.map((r) => r.iso), v.year, (isos) => listed(isos.map((iso) => v.of.get(iso)!.name).sort().map(theName))),
    sayCautions(v.m, (iso) => theName(v.of.get(iso)!.name), v.rows.map((r) => r.iso)),
    isAdjusted(v.m.key) ? WHY_ADJUSTED : '',
    NOT_RATED[v.m.key] ?? '',
  ];
  return { lead, more: more.filter(Boolean), notes: notes.filter(Boolean) };
}

/** "12th highest of 49", "joint 12th lowest of 49", "highest of 49". Elsewhere on the site a place of 1st is the healthiest, so here the end is always said. */
export const placeText = (v: View, r: Row, from: End): string => `${r.tied > 1 ? 'joint ' : ''}${r[from] === 1 ? '' : `${ordinal(r[from])} `}${from === 'high' ? 'highest' : 'lowest'} of ${v.ranked}`;
/** The place to print beside a country, or 0. A figure that is not put in an order (projected.ts) has none, although the other places count it. */
export const placeOf = (v: View, r: Row, from: End): number => (standsApart(v.m, r.iso) ? 0 : r[from]);
/** "8th to 17th", "3rd or 4th" */
export const placesText = ([lo, hi]: [number, number]): string => (lo === hi ? ordinal(lo) : `${ordinal(lo)} ${hi - lo === 1 ? 'or' : 'to'} ${ordinal(hi)}`);
/** Where a country stands in the list, and how sure that is. */
function standing(v: View, r: Row, from: End, sure?: [number, number]): string {
  if (v.counts && r.v === 0) return r.tied > 1 ? `It is one of ${inWords(r.tied)} countries with none.` : 'It is the only country with none.';
  const Name = v.counts ? 'It' : capital(theName(r.name));
  const thing = v.counts ? (v.rate ? 'rate' : 'number') : 'figure';
  if (!r.high) return `WHO gives only ${low(r.edge) ? 'an upper' : 'a lower'} limit here, so ${theName(r.name)} has no place in the list.`;
  // Under 100 and under 500 cannot be put in order. Nor is any of them known to be the lowest.
  if (r.edge && r.tied > 1) return `WHO gives only limits for the ${inWords(r.tied)} countries with the lowest ${thing}s, so they share a place.`;
  const list = `the ${v.ranked} countries${v.region ? ` of ${v.region} Africa` : ''}${v.ranked < v.scope.length ? ' in the list' : ''}`;
  const end = r.high === 1 ? 'highest' : r.low === 1 ? 'lowest' : '';
  const place = !end
    ? `${Name} is ${placeText(v, r, from)}${v.region ? ` in ${v.region} Africa` : ''}${v.counts ? ` by ${thing}` : ''}.`
    : r.tied > 1 ? `${Name} shares the ${end} ${thing} of ${list} with ${inWords(r.tied - 1)} other${r.tied > 2 ? 's' : ''}.` : `${Name} has the ${end} ${thing} of ${list}.`;
  if (!sure) return place;
  const [lo, hi] = sure;
  return `${place} Allowing for doubt in the estimates, it ${lo === hi ? `stays ${ordinal(lo)}` : hi - lo === 1 ? `could be ${ordinal(lo)} or ${ordinal(hi)}` : `could be anywhere from ${ordinal(lo)} to ${ordinal(hi)}`}.`;
}
/** The World Bank's figure beside the one that is shown. It is for both sexes, and for the measure as WHO counts it. */
const bankOf = (v: View, iso: string, x: Cell): Gap | null => (v.sex === 'B' && !v.rate ? gapOf(v.m.bank ?? [], v.m.key, iso, { value: bare(x.v), year: v.year }) : null);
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
  if (span) out.push(`${rangeName(v.m.key)} ${/^up/.test(span) ? 'goes' : /^from/.test(span) ? 'runs' : 'is'} ${span}${v.counts ? ` ${count(v).unit[1]}` : ''}.`);
  const g = bankOf(v, p.iso, x);
  if (g) out.push(sayGap(g, v.m.decimals));
  const r = v.of.get(p.iso);
  if (!r) out.push(`${Name} is in ${regionName(p.region)}, so it has no place in the list for ${regionName(v.region)}.`);
  else if (v.ranked > 1) {
    // Smoking alone is not what the other countries count, and beside some figures WHO asks for caution. There is no place for either, as on the country's profile.
    if (!standsApart(v.m, p.iso)) out.push(standing(v, r, from, sure));
    if (!v.counts && v.ranked > 2) out.push(againstMiddle(v, r));
  }
  out.push(...sayProjected(v.m, p.iso, v.year));
  return out;
}
/** Higher or lower than the middle country, or too close to call. The rule is the one the country profiles use. */
function againstMiddle(v: View, r: Row): string {
  const m = middleOf(v);
  const middle = `${mid(v.region)} (${withUnit(v, m)})`;
  // Side by side, and neither is called higher: WHO's own warning follows.
  if (cautionFor(v.m, r.iso)) return `In ${mid(v.region)} it was ${withUnit(v, m)}.`;
  if (r.edge || m.edge) {
    // Under 1 is lower than 2, whatever it is. Under 3 is not.
    const way = r.v < m.v && r.edge !== 'over' && !low(m.edge) ? 'lower' : r.v > m.v && !low(r.edge) && m.edge !== 'over' ? 'higher' : '';
    return way ? `That is ${way} than in ${middle}.` : `That is too rough to compare with ${middle}.`;
  }
  // In six of ten such cases WHO's range for that sex holds the middle figure, so without it no side is taken.
  if (rangeWanting(v)) return `In ${mid(v.region)} it was ${withUnit(v, m)}. We do not have WHO’s range for ${sexName(v)} here, so we cannot say which of the two is higher.`;
  const a = verdict({ value: r.v, lo: r.lo, hi: r.hi }, v.middle!, 'neutral');
  // Smoking is only a part of tobacco use, so a low figure proves nothing.
  if (a.side === 'below' && smokingOnly(v.m, r.iso)) return `In ${mid(v.region)} it was ${withUnit(v, m)}, with tobacco of every kind.`;
  if (a.side !== 'same') return `That is ${a.side === 'above' ? 'higher' : 'lower'} than in ${middle}.`;
  return a.by === 'range' ? `WHO’s range is too wide to say whether that is higher or lower than in ${middle}.` : `That is about the same as in ${middle}.`;
}

/** Said after a figure in a read-out, which is often seen without its heading. */
export const AGE_NOTE = 'Adjusted for age';
/** The read-out for one country on the map or in the ranking: name, figure, place. Its parts are separated by |. */
export function tipOf(v: View, p: Place, from: End, sure?: [number, number]): string {
  const x = v.at.get(p.iso)?.get(v.year);
  if (!x) return `${p.name}|No figure for ${v.year}`;
  const r = v.of.get(p.iso);
  const span = spanText(v, x, v.counts && !v.rate);
  return [
    p.name,
    `${withUnit(v, x)}${span ? ` (${rangeName(v.m.key)}: ${span})` : ''}`,
    isAdjusted(v.m.key) ? AGE_NOTE : '',
    projectedFrom(v.m, p.iso, v.year) ? projectedShort(projectedFrom(v.m, p.iso, v.year)!) : '',
    smokingOnly(v.m, p.iso) ? 'Smoking only, without other tobacco' : '',
    cautionFor(v.m, p.iso) ? CAUTION_SHORT : '',
    bankOf(v, p.iso, x) ? shortGap(bankOf(v, p.iso, x)!, v.m.decimals) : '',
    v.rate ? `${bound(`${people(v, x.n!)} ${count(v).unit[x.n === 1 ? 0 : 1]}`, x.edge)} in all` : '',
    r?.over ? 'More than its whole population' : '',
    r?.high && v.ranked > 1 && !(v.counts && r.v === 0) && !standsApart(v.m, p.iso) ? `${capital(placeText(v, r, from))}${sure && sure[0] !== sure[1] ? `, could be ${placesText(sure)}` : ''}` : '',
  ].filter(Boolean).join('|');
}

/** What the colours stand for, palest first. */
export function keyOf(v: View): { step: number; label: string }[] {
  const c = v.colours;
  // A class can begin at 0.0034, and then the key says so.
  const labels = keyLabels(c, (x, d) => (x >= 1e6 ? amount(x) : x > 0 && x < 1 ? x.toLocaleString('en-GB', { maximumSignificantDigits: 2 }) : figure(x, d)));
  // A rate can be above zero and still smaller than the smallest one of the newest year.
  if (v.rate && c.floor && c.min === 0 && labels.length > 2) labels[1] = `under ${labels[2].split(' ')[0]}`;
  return keySteps(c).map((step, i) => ({ step, label: labels[i] }));
}
/**
 * The class of a figure, or 0 for none. Above zero is never coloured as zero. A figure that is only a limit has a colour
 * where its class is certain all the same, at the ends of the key: "under 500" below 500, "over 98" in the highest class.
 */
export function stepOf(v: View, c: Said): number {
  const { breaks, floor, min, step } = v.colours;
  if (!c.edge || !breaks.length) return step(floor && c.v > min ? Math.max(c.v, breaks[0]) : c.v);
  if (c.edge === 'over') return c.v >= breaks.at(-1)! ? step(c.v) : 0;
  return c.v <= breaks[0] ? step(c.v * (1 - 1e-9)) : 0;
}
/** What the colour for "nothing to show" means in this view. */
export const noColour = (v: View): string => (v.rows.some((r) => r.edge && !stepOf(v, r)) ? 'No figure, or only a limit' : 'No figure');
/** What a darker colour means, in words. Nothing is called better or worse for counts, or for a measure that is not rated. */
export const colourNote = (v: View): string => (v.counts || v.m.rated === false ? 'Darker means higher.' : `Darker means higher, which is ${v.m.dir === 'better' ? 'better' : 'worse'}.`);

// ------------------------------------------------------------------ Over time

/** The name of the grey line that stands for all the countries. */
export const middleName = (v: View): string => (v.counts ? (v.rate ? `${regionName(v.region)} as a whole` : v.region ? `${v.region} Africa, total` : 'African total') : v.region ? `${v.region} Africa median` : 'African median');

/** The chart, with what its words (chartwords.ts) read from it: which points are only a limit (`limits` of a line), and how its numbers may be said. */
export type Line = ChartSpec['series'][number] & { limits?: (Limit | null)[] };
export type Band = NonNullable<ChartSpec['bands']>[number] & { limits?: { lo: (Limit | null)[]; hi: (Limit | null)[] } };
export type Trend = Omit<ChartSpec, 'series' | 'bands'> & { series: Line[]; bands: Band[]; rounded?: boolean; jumps?: boolean };

/** The chart for the chosen countries. `chosen` has one entry for each colour, in order. */
export function trend(v: View, chosen: (string | null)[], places: Place[]): Trend {
  const isos = v.scope.map((p) => p.iso);
  const picked = chosen.flatMap((iso, k) => (iso ? [{ iso, slot: (k + 1) as 1 | 2 | 3 | 4 }] : []));
  // The slider leaves out years that few countries have. A chosen country is drawn with every year it has.
  const own = picked.flatMap(({ iso }) => [...(v.at.get(iso)?.keys() ?? [])]);
  const first = Math.min(v.years[0], ...own);
  const last = Math.max(v.years.at(-1)!, ...own);
  const x = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const nameOf = (iso: string) => places.find((p) => p.iso === iso)!.name;
  const cells = (iso: string) => x.map((y) => v.at.get(iso)?.get(y) ?? null);
  const line = (at: (Said | null)[]) => ({ values: at.map((c) => c?.v ?? null), ...(at.some((c) => c?.edge) && { limits: at.map((c) => c?.edge ?? null) }) });
  const series: Line[] = picked.map(({ iso, slot }) => ({ name: nameOf(iso), slot, ...line(cells(iso)) }));
  const good = new Set(goodYears(v, v.m, isos));
  const middle = x.map((y) => (good.has(y) ? together(v, isos, y) : null));
  const part = isos.some((iso) => [...(v.at.get(iso)?.keys() ?? [])].some((y) => !good.has(y)));
  // A total dwarfs single countries, so it goes once countries are compared by number.
  const all = !(v.counts && !v.rate && picked.length);
  if (all) series.push({ name: middleName(v), slot: 'muted', dashed: picked.length > 0, ...(part && { part }), ...line(middle) });
  // One country: its range is drawn. Several: the page hides the bands (explorer.css), and the ranges stand in the read-out.
  // Around a figure that is only a limit there is nothing to draw a range around.
  const bands: Band[] = picked.flatMap(({ iso, slot }) => {
    const c = cells(iso).map((q) => (q?.lo == null || q.hi == null || q.edge ? null : q));
    if (!c.some(Boolean)) return [];
    const name = picked.length > 1 ? `${nameOf(iso)}, ${rangeName(v.m.key).replace('WHO’s ', '')}` : rangeName(v.m.key);
    // The limits are limits of the number, so for a rate we look at the number it came from.
    const limits = { lo: c.map((q) => (q && limitOf(q.nlo ?? q.lo!)) ?? null), hi: c.map((q) => (q && limitOf(q.nhi ?? q.hi!)) ?? null) };
    return [{ name, slot, lo: c.map((q) => q?.lo ?? null), hi: c.map((q) => q?.hi ?? null), limits }];
  });
  // With a region chosen, every one of its countries is there as a thin line.
  const ghosts: NonNullable<ChartSpec['ghosts']> = v.region
    ? isos.filter((iso) => !chosen.includes(iso)).flatMap((iso) => {
        // A limit is not a figure, so the line stops there and begins again after it.
        const runs: { x: number[]; values: number[] }[] = [{ x: [], values: [] }];
        for (const [y, c] of [...(v.at.get(iso) ?? [])].filter(([q]) => q >= first && q <= last).sort((a, b) => a[0] - b[0])) {
          if (c.edge) { if (runs.at(-1)!.x.length) runs.push({ x: [], values: [] }); continue; }
          runs.at(-1)!.x.push(y);
          runs.at(-1)!.values.push(c.v);
        }
        return runs.filter((r) => r.x.length > 1);
      })
    : [];
  // One country: the years after its last survey are shaded, where WHO calls its own figures projections.
  const survey = picked.length === 1 ? projectedFrom(v.m, picked[0].iso, last) : null;
  const real = (list: (number | null)[]) => list.filter((q): q is number => q != null);
  const drawn = real([...series.flatMap((s) => s.values), ...ghosts.flatMap((g) => g.values), ...(picked.length === 1 ? bands.flatMap((b) => b.hi) : [])]);
  const top = Math.max(0, ...drawn);
  const decimals = v.rate ? (top >= 100 ? 0 : top >= 10 ? 1 : 2) : digits(v, top);
  // Where the figure itself is only a limit, its range is told in the table and not drawn: "<500 [<500 - 780]".
  picked.filter(({ iso }) => cells(iso).some((q) => q?.lo != null && q.hi != null && !q.edge)).forEach(({ iso }, i) => {
    bands[i].said = cells(iso).map((q) => (q?.edge && q.lo != null && q.hi != null
      ? rangeText({ lo: [q.lo], hi: [q.hi], limits: { lo: [limitOf(q.nlo ?? q.lo) ?? null], hi: [limitOf(q.nhi ?? q.hi) ?? null] } }, 0, (n, is) => exact(outwards(n, decimals, is), decimals)) : null));
  });
  return {
    x, xFmt: 'year', yLabel: v.rate ? titleOf(v) : `${v.m.label}, ${ageUnit(v.m.key, v.m.unit)}${forSex(v)}`, decimals, series, bands, ghosts, breakAt: v.m.newMethod?.from,
    // Whole numbers of cases need an axis of whole numbers. The ranges of several countries must not flatten their lines.
    ...(drawn.length ? { yMax: v.counts && !v.rate ? Math.max(4, top) : top || 1 } : {}),
    marks: x.length > 1 ? [{ x: v.year, label: String(v.year) }] : [],
    ...(survey && { projected: { after: survey, name: `${PROJECTION}, after the last survey (${survey})` } }),
    ...(v.counts && !estimated(v.m) && { jumps: true }), ...(v.counts && !v.rate && estimated(v.m) && { rounded: true }),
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

/** Every year of a count as a CSV file, with the number, the population and the rate side by side. The columns have the names they have in the other files. */
export function rateCsv(v: View, read = ''): string {
  const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const short = (x?: number) => (x == null ? '' : Number(x.toPrecision(6)));
  // The same words as in the site's other files: for the figure, and for the two ends of its range.
  const is = { under: 'less than', over: 'more than' };
  const end = (n?: number) => { const l = n == null ? undefined : limitOf(n); return l ? is[l] : ''; };
  const lines = ['iso3,country,year,number,population,per_100000_people,low_per_100000,high_per_100000,value_is,low_is,high_is,title,who_gho_code,region,kind,source,source_url,retrieved,population_source,rate_worked_out_by'];
  const from = [fileKind(v.m), 'WHO', v.m.api ?? '', (v.m.fetchedAt ?? read).slice(0, 10), q('World Bank, https://data.worldbank.org/indicator/SP.POP.TOTL'), q('Africa Public Health Task Force: number divided by population')];
  for (const p of v.scope) {
    for (const [y, c] of [...(v.at.get(p.iso) ?? [])].sort((a, b) => a[0] - b[0])) {
      // A range whose two ends are the same is not drawn, and it stands in the file all the same.
      const flat = c.lo == null && v.sex === 'B' ? v.m.flat?.[p.iso]?.find(([x]) => x === y) : undefined;
      const per = (n?: number) => (n == null || !c.pop ? undefined : (bare(n) / c.pop) * 100_000);
      const [lo, hi, nlo, nhi] = flat ? [per(flat[1]), per(flat[2]), flat[1], flat[2]] : [c.lo, c.hi, c.nlo, c.nhi];
      lines.push([p.iso, q(p.name), y, c.n, c.pop, short(c.v), short(lo), short(hi), c.edge ? is[c.edge] : '', end(nlo), end(nhi), q(titleOf(v)), v.m.code, q(regionName(p.region)), ...from].join(','));
    }
  }
  return `\ufeff${lines.join('\r\n')}\r\n`;
}
