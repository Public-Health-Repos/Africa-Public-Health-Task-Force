/**
 * "Compare two measures" (/watch/compare/): what the page works out and what it says.
 *
 * Plain functions with no data and no browser code in them, so the same code runs when the site is built,
 * in the reader's browser and in the tests (tests/compare.test.mjs). The words come from comparewords.ts,
 * the drawing from comparechart.ts. What the method assumes is written in src/lib/methods.ts under "together".
 */
import { spearman, seedOf, quantileSorted, sorted, rng } from './stats.ts';
import { conditionOf } from './conditions.ts';
import { wordsOf, inText, tieOf, WITH_INCOME, type Words, type Question } from './comparewords.ts';
import { bare, limitOf, limitText, sayLimit, type Limit } from './atmost.ts';
import { places } from './signs.ts';
import { cautionFor, projectedFrom, sayCaution, sayCautions, sayProjected, saySmoking, smokingOnly, SMOKING, standsApart } from './projected.ts';
import { fmtDate, fmtNum, capital, theName, inWords } from './format.ts';

/** A year is offered when at least this many countries have both figures for it. */
export const MIN_COUNTRIES = 25;
/** A country without a figure for the year may use one from up to this many years before. It is drawn hollow. */
export const REACH = 3;
/** Below this many countries the page says that the range is wide. */
export const FEW = 30;

export interface Place { iso: string; name: string; region: string }
/** A measure as served by /data/<key>.json. */
export interface Data {
  key: string;
  label: string;
  code: string;
  /** WHO's own page about this measure. */
  whoPage?: string;
  kind: string;
  decimals: number;
  series: Record<string, [number, number][]>;
  range?: Record<string, [number, number, number][]>;
  newMethod?: { from: number; note: string };
  /** The year of each country's last survey, for tobacco (projected.ts). */
  lastSurvey?: Record<string, number>;
  /** Countries in which WHO counts only smoking and not other tobacco, so that the full figure could be higher. */
  smokingOnly?: string[];
  /** WHO's own warning beside a country's figures, in its words. */
  caution?: Record<string, string>;
  /** When this file came from WHO. A measure whose download failed keeps its older day, and so does a copy kept on the reader’s device. */
  fetchedAt?: string;
}
/** Something known year by year: population, income. */
export interface Yearly { from: number; v: Record<string, (number | null)[]> }
export const yearly = (t: Yearly, iso: string, year: number): number | undefined => t.v[iso]?.[year - t.from] ?? undefined;
/** The newest figure at or before a year. Bubbles use it, because WHO can be a year ahead of the population figures. */
function newest(t: Yearly, iso: string, year: number): number | undefined {
  for (let y = year; y >= t.from; y--) { const v = yearly(t, iso, y); if (v != null) return v; }
  return undefined;
}

/** `who` keeps WHO’s own numbers (the figure and both ends of its range), before any division by population: a limit such as "<100" is known by them. */
export interface Figure { year: number; value: number; lo?: number; hi?: number; who: [value: number, lo?: number, hi?: number] }
/** One of the two measures, the way it is shown. */
export interface Side { w: Words; d: Data; per: boolean; at: Map<string, Map<number, Figure>> }
export interface Point { iso: string; x: Figure; y: Figure; pop: number }

export const REGIONS: { id: string; name: string }[] = [
  { id: 'North', name: 'North Africa' },
  { id: 'West', name: 'West Africa' },
  { id: 'Central', name: 'Central Africa' },
  { id: 'East', name: 'East Africa' },
  { id: 'Southern', name: 'Southern Africa' },
];
export const regionName = (id: string): string => REGIONS.find((r) => r.id === id)?.name ?? id;
const ISLANDS = new Set(['CPV', 'COM', 'MDG', 'MUS', 'STP', 'SYC']);

// ------------------------------------------------------------------ Figures and years

/** Get one measure ready. Numbers of cases, deaths or people become a rate per 100,000 people, unless `raw`. */
export function sideOf(d: Data, pop: Yearly, raw = false): Side {
  const w = wordsOf.get(d.key);
  if (!w) throw new Error(`No words for ${d.key}`);
  const per = !!w.count && !raw;
  const at: Side['at'] = new Map();
  for (const [iso, s] of Object.entries(d.series)) {
    const ends = new Map((d.range?.[iso] ?? []).map(([y, lo, hi]) => [y, [lo, hi]] as const));
    const own = new Map<number, Figure>();
    for (const [year, v] of s) {
      const k = per ? 1e5 / (yearly(pop, iso, year) ?? NaN) : 1;
      if (!Number.isFinite(k)) continue;
      const e = ends.get(year);
      own.set(year, e ? { year, value: v * k, lo: e[0] * k, hi: e[1] * k, who: [v, e[0], e[1]] } : { year, value: v * k, who: [v] });
    }
    at.set(iso, own);
  }
  return { w, d, per, at };
}
export const unitOf = (s: Side): string => (s.w.count && !s.per ? s.w.count : s.w.unit);

/** Are two years of this measure made with the same method? */
export const sameMethod = (s: Side, a: number, b: number): boolean => !s.d.newMethod || (a < s.d.newMethod.from) === (b < s.d.newMethod.from);

/** The figure for a year, or the newest from the three years before. Never across a change of method. */
export function figureFor(s: Side, iso: string, year: number): Figure | undefined {
  const own = s.at.get(iso);
  if (!own) return undefined;
  for (let y = year; y >= year - REACH && sameMethod(s, y, year); y--) {
    const f = own.get(y);
    if (f) return f;
  }
  return undefined;
}

/** The years the slider stops at: both measures have a figure for that very year in at least 25 countries. */
export function stopsOf(x: Side, y: Side): number[] {
  const n = new Map<number, number>();
  for (const [iso, own] of x.at) {
    const other = y.at.get(iso);
    if (other) for (const year of own.keys()) if (other.has(year)) n.set(year, (n.get(year) ?? 0) + 1);
  }
  return [...n].filter(([, c]) => c >= MIN_COUNTRIES).map(([year]) => year).sort((a, b) => a - b);
}

export function pointsAt(x: Side, y: Side, year: number, pop: Yearly): Point[] {
  const out: Point[] = [];
  for (const iso of x.at.keys()) {
    const a = figureFor(x, iso, year);
    const b = figureFor(y, iso, year);
    const p = newest(pop, iso, year);
    if (a && b && p) out.push({ iso, x: a, y: b, pop: p });
  }
  return out.sort((a, b) => (a.iso < b.iso ? -1 : 1));
}
/** Does this country stand on an older figure than the year shown? */
export const isLate = (p: Point, year: number): boolean => p.x.year !== year || p.y.year !== year;

// ------------------------------------------------------------------ Figures that are only a limit

/** Does WHO give only a limit here, such as "<100"? */
export const limitAt = (_: Side, f: Figure): Limit | undefined => limitOf(f.who[0]);
/**
 * A rate worked out from a limit. "Under 100 deaths" says little about a small country: divided by its population it
 * can stand above countries where thousands died. Its place in the order is not known. "Under 0.1%" is different:
 * nothing stands below it but another limit.
 */
export const isOpen = (s: Side, f: Figure): boolean => s.per && !!limitAt(s, f);
/** Which of two figures is higher: 1 the first, −1 the second, 0 neither, NaN when a limit leaves it open. */
export function higher(s: Side, a: Figure, b: Figure): number {
  const [openA, openB] = [isOpen(s, a), isOpen(s, b)];
  if (openA && openB) return NaN;
  if (openA) return b.value >= a.value ? -1 : NaN;
  if (openB) return a.value >= b.value ? 1 : NaN;
  // Under 0.1 and under 0.01: either can be the higher one.
  if (limitAt(s, a) && limitAt(s, b) && a.value !== b.value) return NaN;
  return Math.sign(a.value - b.value);
}
/** The link again with every open rate counted as zero, the furthest it could be from the limit. Null when there is none. */
export function limitsAtZero(v: Pick<View, 'x' | 'y' | 'points'>, seed: string, runs = RUNS): Link | null {
  const zero = (s: Side, f: Figure): Figure => (isOpen(s, f) ? { ...f, value: 0 } : f);
  return v.points.some((p) => isOpen(v.x, p.x) || isOpen(v.y, p.y)) ? linkOf(v.points.map((p) => ({ ...p, x: zero(v.x, p.x), y: zero(v.y, p.y) })), `${seed}|zero`, runs) : null;
}

// ------------------------------------------------------------------ The strength of the link

export type Strength = 'none' | 'weak' | 'clear' | 'strong';
export interface Link { rho: number; lo: number; hi: number; n: number; word: Strength }

/** Two decimals, and never minus zero. */
export const two = (v: number): number => Math.round(v * 100) / 100 + 0;
/** Judged from the rounded figures a reader sees, so that the word and the number never disagree. */
export function wordFor(rho: number, lo: number, hi: number): Strength {
  const a = Math.abs(two(rho));
  if (!(a >= 0.3) || (two(lo) <= 0 && two(hi) >= 0)) return 'none';
  return a <= 0.5 ? 'weak' : a <= 0.7 ? 'clear' : 'strong';
}
export const STRENGTH: Record<Strength, string> = { none: 'no clear link', weak: 'a weak link', clear: 'a clear link', strong: 'a strong link' };

/** How many times the list of countries is redrawn for a range. */
export const RUNS = 1000;
/**
 * The middle 95% of a statistic over many redrawn lists of countries. It is the bootstrap of stats.ts made quick
 * enough for a phone: the same seed draws the same countries and gives the same answer, which the tests check. A
 * redrawn list only changes how often each country is in it, so the places are counted here instead of sorted.
 * `of` gets a function that gives the rank correlation between two of the columns.
 */
export function redraw(columns: number[][], of: (rho: (a: number, b: number) => number) => number, runs: number, seed: number): [number, number] {
  const r = rng(seed);
  const n = columns[0].length;
  const middle = (n + 1) / 2;
  const times = new Uint16Array(n);
  // Each column as a ladder of its different values: which step every country stands on.
  const ladders = columns.map((c) => {
    const values = [...new Set(c)].sort((a, b) => a - b);
    const step = new Map(values.map((v, i) => [v, i]));
    return { on: c.map((v) => step.get(v)!), count: new Uint16Array(values.length), place: new Float64Array(values.length) };
  });
  const rho = (a: number, b: number): number => {
    const [p, q] = [ladders[a], ladders[b]];
    let ab = 0, aa = 0, bb = 0;
    for (let i = 0; i < n; i++) {
      const t = times[i];
      if (!t) continue;
      const u = p.place[p.on[i]];
      const w = q.place[q.on[i]];
      ab += t * u * w;
      aa += t * u * u;
      bb += t * w * w;
    }
    return aa && bb ? ab / Math.sqrt(aa * bb) : NaN;
  };
  const out: number[] = [];
  for (let k = 0; k < runs; k++) {
    times.fill(0);
    for (let i = 0; i < n; i++) times[Math.floor(r() * n)]++;
    for (const l of ladders) {
      l.count.fill(0);
      for (let i = 0; i < n; i++) l.count[l.on[i]] += times[i];
      // Everyone on a step shares its average place, measured from the middle of the list.
      for (let i = 0, below = 0; i < l.count.length; below += l.count[i++]) l.place[i] = below + (l.count[i] + 1) / 2 - middle;
    }
    const v = of(rho);
    if (Number.isFinite(v)) out.push(v);
  }
  const s = sorted(out);
  return [quantileSorted(s, 0.025), quantileSorted(s, 0.975)];
}

/**
 * A link needs countries that differ. In 2000 the share of people with HIV on treatment was zero in all but two countries:
 * those two would decide the answer alone. With fewer than this many away from the most common figure, none is worked out.
 */
export const APART = 12;
/** The figure that most countries share, and how many share it. */
export function mostCommon(values: number[]): { value: number; n: number } {
  const count = new Map<number, number>();
  let best = { value: NaN, n: 0 };
  for (const value of values) { const n = (count.get(value) ?? 0) + 1; count.set(value, n); if (n > best.n) best = { value, n }; }
  return best;
}
const differ = (values: number[]): boolean => values.length - mostCommon(values).n >= APART;

const columns = (points: Point[]): [number[], number[]] => [points.map((p) => p.x.value), points.map((p) => p.y.value)];
const rhoOf = ([x, y]: [number[], number[]]): number => (differ(x) && differ(y) ? spearman(x, y) : NaN);

/** `rho` is not a number when the countries differ too little to look for a link. */
export function linkOf(points: Point[], seed: string, runs = RUNS): Link {
  const [x, y] = columns(points);
  const rho = rhoOf([x, y]);
  const [lo, hi] = Number.isFinite(rho) ? redraw([x, y], (r) => r(0, 1), runs, seedOf(seed)) : [NaN, NaN];
  return { rho, lo, hi, n: points.length, word: wordFor(rho, lo, hi) };
}
/** The same pair and year always gives the same range, whichever measure is up the side. */
export const seedFor = (x: Side, y: Side, year: number): string => `${[x.d.key, y.d.key].sort().join('|')}|${x.per || y.per ? 'rate' : ''}|${year}`;

/**
 * Take any two of the countries. How many times in 100 does the one that is higher on the first measure also stand
 * higher (or, with a falling link, lower) on the second? Pairs that tie, and pairs whose order a limit leaves open,
 * are not counted.
 */
export function pairsInHundred({ x, y, points }: Pick<View, 'x' | 'y' | 'points'>, falling: boolean): number {
  let same = 0;
  let other = 0;
  for (let i = 0; i < points.length; i++) for (let j = 0; j < i; j++) {
    const d = higher(x, points[i].x, points[j].x) * higher(y, points[i].y, points[j].y);
    if (d > 0) same++;
    else if (d < 0) other++;
  }
  return Math.round((100 * (falling ? other : same)) / (same + other));
}

// ------------------------------------------------------------------ Does the link stay the same?

export interface Part extends Link { id: string; name: string }
/** The link again, with one region, or the six island states, left out each time. */
export function withoutParts(points: Point[], region: Map<string, string>, seed: string, runs = RUNS): Part[] {
  const parts = [...REGIONS.map((r) => ({ ...r, out: (iso: string) => region.get(iso) === r.id })), { id: 'islands', name: 'the island states', out: (iso: string) => ISLANDS.has(iso) }];
  return parts.map(({ id, name, out }) => ({ id, name, ...linkOf(points.filter((p) => !out(p.iso)), `${seed}|${id}`, runs) }));
}
export type Change = 'gone' | 'turned' | 'new' | 'weaker' | 'stronger';
/** What leaving a part out does to the link. A shift of less than 0.1 across a border between two words is not worth a line. */
export function changeOf(all: Link, part: Link): Change | null {
  if (!Number.isFinite(all.rho) || !Number.isFinite(part.rho)) return null;
  if (all.word === 'none') return part.word === 'none' ? null : 'new';
  if (part.word === 'none') return 'gone';
  if (Math.sign(part.rho) !== Math.sign(all.rho)) return 'turned';
  const shift = Math.abs(two(part.rho)) - Math.abs(two(all.rho));
  return part.word !== all.word && Math.abs(shift) >= 0.095 ? (shift < 0 ? 'weaker' : 'stronger') : null;
}

/** What is left of a link between x and y once what each shares with z is taken out, from the three correlations. */
const without = (xy: number, xz: number, yz: number): number => (xy - xz * yz) / Math.sqrt((1 - xz * xz) * (1 - yz * yz));
/** Rank correlation of x and y once what each shares with z is taken out (a partial rank correlation). */
export const partial = (x: number[], y: number[], z: number[]): number => without(spearman(x, y), spearman(x, z), spearman(y, z));
export interface Given extends Link { withX: number; withY: number }
/** The link among countries with a similar GDP per person, or null when fewer than 25 countries have a figure for it. */
export function givenIncome(points: Point[], year: number, income: Yearly, seed: string, runs = RUNS): Given | null {
  const rows: [number, number, number][] = [];
  for (const p of points) {
    let z: number | undefined;
    for (let y = year; y >= year - REACH && z == null; y--) z = yearly(income, p.iso, y);
    if (z != null) rows.push([p.x.value, p.y.value, z]);
  }
  const [x, y, z] = [0, 1, 2].map((k) => rows.map((r) => r[k]));
  if (rows.length < MIN_COUNTRIES || !differ(x) || !differ(y)) return null;
  const rho = partial(x, y, z);
  const [lo, hi] = redraw([x, y, z], (r) => without(r(0, 1), r(0, 2), r(1, 2)), runs, seedOf(`${seed}|income`));
  return { rho, lo, hi, n: rows.length, word: wordFor(rho, lo, hi), withX: spearman(x, z), withY: spearman(y, z) };
}

/** Years needed before a country's own history is read. */
const OWN_YEARS = 8;
export interface Within { up: number; down: number; n: number; from: number; to: number }
/**
 * The same two measures inside each country, over the years. Counts the countries where they rose and fell together,
 * and those where one rose as the other fell. Years made with a new method are not mixed with earlier ones, and a rate
 * worked out from a limit is left out: "under 100 deaths" every year would seem to fall as the population grows.
 */
export function withinCountries(x: Side, y: Side, stops: number[]): Within | null {
  const last = stops.at(-1);
  if (last == null) return null;
  const newest = stops.filter((s) => sameMethod(x, s, last) && sameMethod(y, s, last));
  const older = stops.filter((s) => !newest.includes(s));
  const years = newest.length >= OWN_YEARS ? newest : older;
  let up = 0, down = 0, n = 0;
  for (const [iso, own] of x.at) {
    const other = y.at.get(iso);
    const both = years.flatMap((s) => { const a = own.get(s); const b = other?.get(s); return a && b && !isOpen(x, a) && !isOpen(y, b) ? [[a.value, b.value]] : []; });
    if (both.length < OWN_YEARS) continue;
    n++;
    const rho = spearman(both.map((p) => p[0]), both.map((p) => p[1]));
    if (two(rho) >= 0.3) up++;
    else if (two(rho) <= -0.3) down++;
  }
  return n >= MIN_COUNTRIES ? { up, down, n, from: years[0], to: years.at(-1)! } : null;
}

/**
 * The twelve countries closest to this one on the bottom measure: how many of them stand below it on the side measure,
 * how many above, and for how many a limit leaves it open. Ties are in none of the three. Null when it is not known
 * who is closest. Where WHO counts only smoking the full figure could be higher, so nothing is said to stand above it.
 * Where WHO asks for caution, nothing is said to stand above or below.
 */
export const NEAR = 12;
export function among({ x, y, points }: Pick<View, 'x' | 'y' | 'points'>, iso: string): { below: number; above: number; open: number } | null {
  const line = points.filter((p) => !isOpen(x, p.x) && !standsApart(x.d, p.iso)).sort((a, b) => a.x.value - b.x.value || (a.iso < b.iso ? -1 : 1));
  const i = line.findIndex((p) => p.iso === iso);
  if (i < 0 || line.length <= NEAR) return null;
  const me = line[i];
  // Nearest by value, taken outwards from the country itself.
  let a = i - 1;
  let b = i + 1;
  const near: number[] = [];
  while (near.length < NEAR) {
    const left = a >= 0 ? me.x.value - line[a].x.value : Infinity;
    const right = b < line.length ? line[b].x.value - me.x.value : Infinity;
    const you = left <= right ? line[a--] : line[b++];
    const is = higher(y, me.y, you.y);
    near.push(smokingOnly(y.d, is > 0 ? you.iso : is < 0 ? me.iso : '') || cautionFor(y.d, you.iso) || cautionFor(y.d, me.iso) ? NaN : is);
  }
  return { below: near.filter((h) => h > 0).length, above: near.filter((h) => h < 0).length, open: near.filter(Number.isNaN).length };
}

// ------------------------------------------------------------------ Numbers in words

const signed = (v: number): string => two(v).toFixed(2).replace('-', '\u2212');
export const rhoText = signed;
export const rangeText = (l: { lo: number; hi: number }): string => `${signed(l.lo)} to ${signed(l.hi)}`;

/**
 * A figure without its unit. A small one keeps the decimals that tell it apart from nought, as in targets.ts, but never
 * more than WHO gives: 0.02 and not 0, 0.7 and not 0.70. Rates we work out ourselves keep two or three figures that mean something.
 */
export function fmt(s: Side, v: number): string {
  const a = Math.abs(v);
  // The place of the first figure that is not nought: 1 for 0.4, 3 for 0.004.
  const first = a ? Math.ceil(-Math.log10(a)) : 0;
  if (!s.per) return fmtNum(v, places(v, s.d.decimals));
  return fmtNum(v, a === 0 || a >= 100 ? 0 : a >= 1 ? 1 : a >= 0.1 ? 2 : Math.max(3, first));
}
const mark = (s: Side): string => (unitOf(s).startsWith('%') ? '%' : '');
/** A limit divided by a population, in two figures, rounded so that it stays true: up for "under", down for "over". */
function roundLimit(v: number, is: Limit): string {
  const e = Math.floor(Math.log10(v));
  const k = 10 ** (1 - e);
  return fmtNum((is === 'over' ? Math.floor : Math.ceil)(Number((v * k).toPrecision(9))) / k, Math.max(0, 1 - e));
}
/**
 * A figure as the page prints it, with the unit left to the words around it: "84%", "115", "under 43", "under 0.1%".
 * `part` picks the figure itself (0) or the low (1) or high (2) end of WHO’s range, which can be limits as well.
 */
export function say(s: Side, f: Figure, part: 0 | 1 | 2 = 0): string {
  const v = [f.value, f.lo, f.hi][part]!;
  const own = f.who[part]!;
  const is = limitOf(own);
  return is ? (s.per ? sayLimit(own, roundLimit(v, is)) : limitText(own, mark(s))) : `${fmt(s, v)}${mark(s)}`;
}
/** "61 to 79%". When the low end is only a limit it could be zero, so the range reads "up to 5.0" or "under 85". Empty when WHO gives none. */
export function sayRange(s: Side, f: Figure): string {
  if (f.lo == null || f.hi == null) return '';
  const [lo, hi] = [say(s, f, 1), say(s, f, 2)];
  const [from, to] = [1, 2].map((k) => limitOf(f.who[k]!));
  if (lo === hi) return hi;
  if (from && from !== 'over') return to ? hi : `up to ${hi}`;
  return `${to ? lo : lo.replace(/%$/, '')} to ${hi}`;
}
/** A limit in WHO’s own numbers, before any division by population: "under 100 deaths", "under 0.1%". */
export function whoSays(s: Side, f: Figure, part: 0 | 1 | 2 = 0): string {
  const own = f.who[part]!;
  const sign = s.w.unit.startsWith('%') ? '%' : '';
  return `${limitOf(own) ? limitText(own, sign) : `${fmtNum(own, s.d.decimals)}${sign}`}${s.w.count ? ` ${s.w.count.replace('estimated ', '')}` : ''}`;
}
export function people(n: number): string {
  if (n >= 1e7) return `${fmtNum(n / 1e6)} million people`;
  if (n >= 1e6) return `${fmtNum(n / 1e6, 1)} million people`;
  return `${fmtNum(Math.round(n / 1000) * 1000)} people`;
}
const spanOf = (years: number[]): string => {
  const a = Math.min(...years);
  const b = Math.max(...years);
  return a === b ? String(a) : `${a} to ${b}`;
};
export const listed = (xs: string[], word = 'and'): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${word} ${xs.at(-1)}`);
/** "2000 to 2024", or "2004, 2018 and 2022 to 2024" when years are missing in between. */
export function yearList(stops: number[]): string {
  const runs: number[][] = [];
  for (const y of stops) if (runs.length && y === runs.at(-1)!.at(-1)! + 1) runs.at(-1)!.push(y); else runs.push([y]);
  return listed(runs.flatMap((r) => (r.length === 2 ? r.map(String) : [spanOf(r)])));
}

// ------------------------------------------------------------------ The view, and what it says

export interface View { x: Side; y: Side; stops: number[]; year: number; points: Point[]; link: Link }

/** Everything about one pair in one year. `year` null means the newest. Null when no year has enough countries. */
export function viewOf(x: Side, y: Side, year: number | null, pop: Yearly, link?: Link, stops = stopsOf(x, y)): View | null {
  if (!stops.length) return null;
  const at = year != null && stops.includes(year) ? year : stops.at(-1)!;
  const points = pointsAt(x, y, at, pop);
  return { x, y, stops, year: at, points, link: link ?? linkOf(points, seedFor(x, y, at)) };
}
const isPast = (v: View): boolean => v.year !== v.stops.at(-1);
const countries = (n: number): string => `${n} ${n === 1 ? 'country' : 'countries'}`;

/** The answer in one sentence, then how strong the link is. */
export function answer(v: View): { says: string; strength: string } {
  const { link: l, x, y } = v;
  const past = isPast(v);
  const figures = `${signed(l.rho)} (range ${rangeText(l)}), ${countries(l.n)}.`;
  if (!Number.isFinite(l.rho)) {
    const [s, of] = differ(v.points.map((p) => p.x.value)) ? ([y, 'y'] as const) : ([x, 'x'] as const);
    const { value, n } = mostCommon(v.points.map((p) => p[of].value));
    const same = say(s, v.points.find((p) => p[of].value === value)![of]);
    return { says: `${past ? `In ${v.year}, ` : ''}${n} of ${v.points.length} countries ${past ? 'had' : 'have'} the same figure for ${inText(s.w)}: ${same}.`, strength: 'The countries differ too little to look for a link.' };
  }
  if (l.word === 'none') {
    return {
      says: `${capital(inText(x.w))} and ${inText(y.w)} ${past ? `showed no clear link in ${v.year}` : 'show no clear link'}.`,
      strength: Math.abs(two(l.rho)) >= 0.3 ? `There could be one, but it could also be chance: ${figures}` : `Knowing one tells you little about the other: ${figures}`,
    };
  }
  return {
    says: `${past ? `In ${v.year}, countries` : 'Countries'} with ${x.w.more} ${past ? 'tended' : 'tend'} to have ${l.rho > 0 ? y.w.more : y.w.less}.`,
    strength: `The link ${past ? 'was' : 'is'} ${l.word}: ${figures}`,
  };
}

/** The answer in three words and a number, for the line above the chart on a phone, where the sentence lies below the first screen. */
export const shortAnswer = (l: Link): string => (Number.isFinite(l.rho) ? `${capital(STRENGTH[l.word])}: ${signed(l.rho)}` : '');

/** What the number means, for someone who has never met a correlation. */
export function pairsText(v: View): string {
  const { link: l, x, y } = v;
  if (!Number.isFinite(l.rho)) return '';
  const falling = l.rho < 0;
  const n = pairsInHundred(v, falling);
  const past = isPast(v);
  return `Take any two of these countries. The one with ${x.w.more} ${past ? 'had' : 'has'} ${falling ? y.w.less : y.w.more} ${n} times in 100. Chance alone would give 50.`;
}

/** "Both measures: 2024", or the years of each when some countries stand on an older figure. */
export function yearsText(v: View): string {
  const xs = v.points.map((p) => p.x.year);
  const ys = v.points.map((p) => p.y.year);
  const all = [...xs, ...ys];
  if (all.every((y) => y === v.year)) return `Both measures: ${v.year}`;
  return `${v.y.w.name}: ${spanOf(ys)} · ${v.x.w.name}: ${spanOf(xs)}`;
}

/** What the small arrows on the chart stand for, or nothing when every figure is a full one. */
export function limitsText(v: View): string {
  const words = new Map<string, number>();
  const who = new Set<string>();
  for (const p of v.points) for (const [s, f] of [[v.y, p.y], [v.x, p.x]] as const) if (limitAt(s, f)) { who.add(p.iso); const w = whoSays(s, f); words.set(w, (words.get(w) ?? 0) + 1); }
  if (!who.size) return '';
  const such = [...words].sort((a, b) => b[1] - a[1]).map(([w]) => `“${w}”`);
  return `For ${inWords(who.size)} ${who.size === 1 ? 'country' : 'countries'} WHO’s figure is rough${such.length > 2 ? ', such as ' : ': '}${listed(such.slice(0, 2), 'or')}. An arrow shows which way the true figure can lie.`;
}

export interface Warning { id: 'tie' | 'count' | 'parts' | 'condition' | 'method' | 'reported' | 'few' | 'more' | 'limit' | 'same' | 'projected' | 'smoking' | 'caution'; says: string; link?: string }

/**
 * "Gone" and "disappears" are kept for a link of nearly zero. When only the range takes in zero, a good part of the link
 * may be left: then we can no longer tell, which is not the same as knowing that there is nothing.
 */
const isNothing = (rho: number): boolean => Math.abs(two(rho)) <= 0.1;
/** What is left among countries with a similar GDP per person: "gone", "no longer clear" or "weaker". */
const leftOver = (g: Given): string => (g.word !== 'none' ? 'weaker' : isNothing(g.rho) ? 'gone' : 'no longer clear');

/** One line about the region that matters most, or null when the link holds whichever is left out. */
export function partsText(all: Link, parts: Part[]): string | null {
  const found = parts.map((p) => ({ p, c: changeOf(all, p) })).filter((f): f is { p: Part; c: Change } => f.c !== null);
  for (const c of ['turned', 'gone', 'new', 'weaker', 'stronger'] as Change[]) {
    const these = found.filter((f) => f.c === c).sort((a, b) => Math.abs(b.p.rho - all.rho) - Math.abs(a.p.rho - all.rho));
    if (!these.length) continue;
    const { p } = these[0];
    if (c === 'weaker' || c === 'stronger') return `Without ${p.name} the link is ${c}: ${signed(p.rho)}, ${STRENGTH[p.word]}.`;
    // One that only slips under the line, or whose range now takes in zero, is said plainly.
    const fades = isNothing(p.rho) && Math.abs(two(all.rho)) - Math.abs(two(p.rho)) >= 0.095;
    if (these.length === 1) return `Without ${p.name} ${c === 'turned' ? 'the link reverses' : c === 'gone' && fades ? 'the link disappears' : `there is ${STRENGTH[p.word]}`}: ${signed(p.rho)}.`;
    const then = { gone: 'there is no clear link', turned: 'the link reverses', new: 'a link appears' }[c];
    if (these.length === 2) return `Without ${p.name}, or without ${these[1].p.name}, ${then}.`;
    // The rows under "Does the link stay the same?" show which.
    return `This answer is not steady. Leave out any one of ${inWords(these.length)} groups of countries and ${then}.`;
  }
  return null;
}

/** Only the warnings that apply to this pair and year, the most serious first. `zero` is the link with WHO’s limits counted as zero, `name` gives a country’s name. */
export function warnings(v: View, parts?: Part[], zero?: Link | null, name = (iso: string): string => iso): Warning[] {
  const out: Warning[] = [];
  const { x, y, points, link: l } = v;
  const tie = tieOf(x.d.key, y.d.key);
  if (tie) {
    const twins = points.length > 0 && points.every((p) => p.x.value === p.y.value);
    out.push({ id: 'tie', says: `${tie.says}${twins ? ` In all ${points.length} countries the two figures are the same.` : ''}`, link: tie.link });
  }
  const raw = [y, x].filter((s) => s.w.count && !s.per);
  if (raw.length) out.push({ id: 'count', says: `${raw.length === 2 ? 'These are plain numbers' : `The figures for ${inText(raw[0].w)} are plain numbers`}, so countries with many people come out high whatever their health.` });
  const reported = [y, x].filter((s) => s.w.count === 'reported cases');
  if (reported.length) out.push({ id: 'reported', says: 'Reported cases also show how well a country finds and counts a disease. A high number can come from a careful search.' });
  if (parts) {
    const says = partsText(l, parts);
    if (says) out.push({ id: 'parts', says });
  }
  const shift = zero && changeOf(l, zero);
  if (shift) {
    const n = points.filter((p) => isOpen(x, p.x) || isOpen(y, p.y)).length;
    const then = { gone: 'there is no clear link', turned: 'the link reverses', new: `there is ${STRENGTH[zero.word]}`, weaker: `the link is only ${zero.word}`, stronger: `the link is ${zero.word}` }[shift];
    out.push({ id: 'limit', says: `For ${inWords(n)} ${n === 1 ? 'country' : 'countries'} WHO’s figure is rough. With zero in its place ${then}: ${signed(zero.rho)}.` });
  }
  // What a figure counts or takes as given. Doctors and nurses have the same note, so for the two together it stands once.
  const told = new Map<string, string>();
  for (const s of [y, x]) { const c = conditionOf(s.d.key); if (c) told.set(c, [told.get(c), s.w.name].filter(Boolean).join(', ')); }
  for (const [c, names] of told) out.push({ id: 'condition', says: `${names}: ${c}` });
  for (const [s, of] of [[y, 'y'], [x, 'x']] as const) {
    const n = points.filter((p) => projectedFrom(s.d, p.iso, p[of].year)).length;
    if (n) out.push({ id: 'projected', says: `In ${n} of the ${points.length} countries the figure for ${inText(s.w)} is WHO’s projection from an older survey.` });
    const smoking = saySmoking(s.d, points.map((p) => p.iso), (isos) => listed(isos.map((iso) => theName(name(iso)))));
    if (smoking) out.push({ id: 'smoking', says: smoking });
    const caution = sayCautions(s.d, (iso) => theName(name(iso)), points.map((p) => p.iso), `the figure on ${inText(s.w)}`);
    if (caution) out.push({ id: 'caution', says: caution });
  }
  for (const s of [y, x]) if (s.d.newMethod && v.year >= s.d.newMethod.from && v.stops[0] < s.d.newMethod.from) out.push({ id: 'method', says: `WHO’s figures for ${inText(s.w)} from ${s.d.newMethod.from} on are not comparable with earlier ones. The jump you would see is most likely a new method.` });
  const over = [y, x].flatMap((s, k) => (s.per ? points.filter((p) => (k ? p.x : p.y).value > 1e5).map((p) => p.iso) : []));
  if (over.length) out.push({ id: 'more', says: `In ${inWords(over.length)} ${over.length === 1 ? 'country' : 'countries'} more people are said to need treatment than the World Bank counts in the whole country. Read those rates with care.` });
  if (Number.isFinite(l.rho)) for (const [s, of] of [[y, 'y'], [x, 'x']] as const) {
    const { value, n } = mostCommon(points.map((p) => p[of].value));
    if (n * 2 >= points.length) out.push({ id: 'same', says: `In ${n} of ${points.length} countries the figure for ${inText(s.w)} is ${say(s, points.find((p) => p[of].value === value)![of])}, so the answer depends on the other ${points.length - n}.` });
  }
  if (l.n < FEW) out.push({ id: 'few', says: `Only ${countries(l.n)} have both figures, so the range is wide.` });
  return out;
}

/** How the link looks among countries with a similar GDP per person. Empty when there is no link to look at or too few figures for GDP. */
export function incomeText(v: Pick<View, 'x' | 'y' | 'link'>, g: Given | null): string {
  const says = incomeSays(v.link, g);
  const inIt = [v.y, v.x].filter((s) => WITH_INCOME[s.d.key]);
  return says && inIt.length ? `${says} WHO’s ${inIt.length === 2 ? 'models of both already use' : `model of ${inText(inIt[0].w)} already uses`} ${listed(inIt.map((s) => WITH_INCOME[s.d.key]), 'or')}, so this check says less.` : says;
}

function incomeSays(l: Link, g: Given | null): string {
  if (!g || !Number.isFinite(g.rho) || !Number.isFinite(l.rho)) return '';
  const now = `${signed(g.rho)}, ${STRENGTH[g.word]}`;
  const drop = Math.abs(two(l.rho)) - Math.abs(two(g.rho));
  if (l.word === 'none') return g.word === 'none' ? `Among countries with a similar GDP per person there is no clear link either: ${signed(g.rho)}.` : `Among countries with a similar GDP per person there is ${STRENGTH[g.word]}: ${signed(g.rho)}.`;
  if (g.word !== 'none' && Math.sign(g.rho) !== Math.sign(l.rho)) return `Among countries with a similar GDP per person the link reverses: ${now}.`;
  if (drop >= 0.095) return `GDP per person could explain part of it. Among countries with a similar GDP per person the link is ${leftOver(g)}: ${signed(g.rho)}${g.word === 'none' ? '' : `, ${g.word === l.word ? 'still ' : ''}${STRENGTH[g.word]}`}.`;
  if (g.word === 'none') return `Among countries with a similar GDP per person the link is a little weaker: ${now}.`;
  return `GDP per person does not seem to explain it. Among countries with a similar GDP per person the link is ${drop <= -0.095 ? 'stronger' : 'about the same'}: ${now}.`;
}

/** What happened inside countries over the years, which can point the other way. */
export function withinText(v: View, w: Within | null): string {
  if (!w) return '';
  const { x, y, link: l } = v;
  const down = w.down >= w.up;
  const n = Math.max(w.down, w.up);
  const span = `over time, from ${w.from} to ${w.to}.`;
  if (n * 2 <= w.n) return `Countries show no common pattern ${span}`;
  const start = l.word === 'none' ? 'Most countries do show a pattern' : down === l.rho < 0 ? 'Most countries show the same' : 'Most countries show the opposite';
  return `${start} ${span} In ${n} of ${w.n}, years with ${x.w.more} had ${down ? y.w.less : y.w.more}.`;
}

/** The warning that comes with a question chosen to show how a link can mislead. Empty when the figures no longer bear it out. */
export function trapText(v: View, q: Question, g: Given | null, w: Within | null): string {
  const { x, y, link: l } = v;
  if (!q.trap || l.word === 'none') return '';
  if (q.trap.proof === 'income') {
    const shared = g && Math.min(two(g.withX), two(g.withY)) >= 0.3 && Math.abs(two(l.rho)) - Math.abs(two(g.rho)) >= 0.095;
    return shared ? `${q.trap.says} Among countries with a similar GDP per person the link is ${leftOver(g)}: ${signed(g.rho)}.` : '';
  }
  const back = w && (l.rho > 0 ? w.down : w.up);
  return back && back * 2 > w.n ? `${q.trap.says} Inside ${back} of ${w.n} countries, years with ${x.w.more} had ${l.rho > 0 ? y.w.less : y.w.more}.` : '';
}

/** The links of 0.8 or more among all pairs, each in its newest year, and how many of them are built in by the way the figures are made. */
export interface Strong { pairs: number; strong: number; tied: number }
export function strongPairs(sides: Side[], pop: Yearly): Strong {
  const out = { pairs: 0, strong: 0, tied: 0 };
  for (const [i, x] of sides.entries()) for (const y of sides.slice(0, i)) {
    const year = stopsOf(x, y).at(-1);
    if (year === undefined) continue;
    out.pairs++;
    if (!(Math.abs(two(rhoOf(columns(pointsAt(x, y, year, pop))))) >= 0.8)) continue;
    out.strong++;
    if (tieOf(x.d.key, y.d.key)) out.tied++;
  }
  return out;
}
export function strongText({ pairs, strong, tied }: Strong): string {
  if (!tied) return '';
  return `You can pick ${fmtNum(pairs)} pairs here. In their newest year ${strong} of them have a very strong link, 0.8 or more in either direction. In ${tied === strong ? 'all' : tied} of those, one measure is worked out from the other, or both start from the same data. Then some or all of the link is built in, and the page says so when you pick one.`;
}

// ------------------------------------------------------------------ One country

export interface CardRow { name: string; value: string; unit: string; range: string; year: number; late: boolean }
export interface Card { iso: string; name: string; region: string; people: string; rows: CardRow[]; near: string }

const rowOf = (s: Side, f: Figure, year: number): CardRow => ({
  name: s.w.name,
  value: say(s, f),
  unit: unitOf(s).replace(/^% ?/, ''),
  range: sayRange(s, f),
  year: f.year,
  late: f.year !== year,
});

export function cardOf(v: View, place: Place): Card | null {
  const p = v.points.find((q) => q.iso === place.iso);
  if (!p) return null;
  const a = among(v, place.iso);
  const rows = [rowOf(v.y, p.y, v.year), rowOf(v.x, p.x, v.year)];
  let near = '';
  if (a) {
    const has = isPast(v) ? 'had' : 'has';
    const look = `Look at the ${NEAR} countries closest to ${theName(place.name)} on ${inText(v.x.w)}.`;
    const than = (n: number) => (n === NEAR ? 'all of them' : `${n} of them`);
    if (a.below >= 9) near = `${look} It ${has} ${v.y.w.more} than ${than(a.below)}.`;
    else if (a.above >= 9) near = `${look} It ${has} ${v.y.w.less} than ${than(a.above)}.`;
    else if (Math.max(a.below, a.above) + a.open < 9) near = `${look} On ${inText(v.y.w)}, it ${isPast(v) ? 'was' : 'is'} near the middle of them.`;
  }
  if ([v.y, v.x].some((s) => smokingOnly(s.d, place.iso))) near = [SMOKING, near].filter(Boolean).join(' ');
  near = [...[v.y, v.x].map((s) => sayCaution(s.d, place.iso, `its figure on ${inText(s.w)}`)), near].filter(Boolean).join(' ');
  return { iso: place.iso, name: place.name, region: regionName(place.region), people: people(p.pop), rows, near };
}
/** Why a chosen country is not on the chart. */
export function missingText(v: View, place: Place): string {
  const none = [v.y, v.x].filter((s) => !figureFor(s, place.iso, v.year));
  const what = none.length > 1 ? 'either measure' : none.length ? inText(none[0].w) : 'its population';
  return `${capital(theName(place.name))} is not on the chart. There is no figure on ${what} for ${v.year} or the three years before it.`;
}
/** A bubble read out loud. */
export function spoken(v: View, place: Place): string {
  const c = cardOf(v, place);
  return c ? `${c.name}. ${c.rows.map((r) => `${r.name} ${r.value}${r.unit ? ` ${r.unit}` : ''}, ${r.year}`).join('. ')}. ${c.people}.` : `${place.name}: no figure`;
}

// ------------------------------------------------------------------ The numbers

export type SortKey = 'name' | 'y' | 'x' | 'pop' | 'region';
export function sortPoints(points: Point[], places: Map<string, Place>, key: SortKey, down: boolean): Point[] {
  const of = (p: Point): number | string => (key === 'x' ? p.x.value : key === 'y' ? p.y.value : key === 'pop' ? p.pop : key === 'region' ? places.get(p.iso)!.region : places.get(p.iso)!.name);
  const cmp = (a: Point, b: Point) => { const p = of(a), q = of(b); return typeof p === 'number' ? p - (q as number) : p.localeCompare(q as string, 'en'); };
  return points.slice().sort((a, b) => (down ? -1 : 1) * cmp(a, b) || places.get(a.iso)!.name.localeCompare(places.get(b.iso)!.name, 'en'));
}

/** The day the figures on screen came from WHO, or both days with their measures when they differ. */
export function fetchedText({ y, x }: Pick<View, 'x' | 'y'>): string {
  const days = [y, x].flatMap((s) => (s.d.fetchedAt ? [{ day: fmtDate(s.d.fetchedAt), name: s.w.name }] : []));
  return new Set(days.map((d) => d.day)).size < 2 && days.length !== 1 ? (days[0]?.day ?? '') : days.map((d) => `${d.day} (${d.name})`).join(' and ');
}

export interface Credit { source: string; sourceUrl: string; people: string; peopleUrl: string; page: string }
/** The table as a CSV file: the same countries in the same order, with the source under them. */
export function csvOf(v: View, rows: Point[], places: Map<string, Place>, c: Credit): string {
  const q = (t: string | number) => (typeof t === 'number' ? String(t) : /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t);
  const tidy = (s: Side, n: number) => (s.per ? Number(n.toPrecision(4)) : bare(n));
  const sides: [Side, (p: Point) => Figure][] = [[v.y, (p) => p.y], [v.x, (p) => p.x]];
  const ranged = (s: Side) => !!s.d.range && Object.keys(s.d.range).length > 0;
  // A figure that is only a limit looks like any other number in a spreadsheet, so WHO’s own words stand beside it.
  const limits = (s: Side, f: Figure): string => [f.who[0], f.who[1], f.who[2]].flatMap((own, k) => (own != null && limitOf(own) ? [`${['', 'low end ', 'high end '][k]}${whoSays(s, f, k as 0 | 1 | 2)}`] : [])).join('; ');
  const limited = (s: Side, f: (p: Point) => Figure) => rows.some((p) => limits(s, f(p)));
  // The same for a projection, for a country where WHO counts only smoking, and for a figure that WHO warns of.
  const known = (s: Side, iso: string, g: Figure) => sayProjected(s.d, iso, g.year).join(' ');
  const noted = (s: Side, f: (p: Point) => Figure) => rows.some((p) => known(s, p.iso, f(p)));
  const head = ['Country', 'ISO3', 'Region', ...sides.flatMap(([s, f]) => [`${s.w.name} (${unitOf(s)})`, ...(ranged(s) ? [`${s.w.name}: low end of range`, `${s.w.name}: high end of range`] : []), ...(limited(s, f) ? [`${s.w.name}: only a limit`] : []), `${s.w.name}: year`, ...(noted(s, f) ? [`${s.w.name}: good to know`] : [])]), 'Population', 'Population: year'];
  const lines = rows.map((p) => [places.get(p.iso)!.name, p.iso, regionName(places.get(p.iso)!.region), ...sides.flatMap(([s, f]) => { const g = f(p); return [tidy(s, g.value), ...(ranged(s) ? [g.lo == null ? '' : tidy(s, g.lo), g.hi == null ? '' : tidy(s, g.hi)] : []), ...(limited(s, f) ? [limits(s, g)] : []), g.year, ...(noted(s, f) ? [known(s, p.iso, g)] : [])]; }), p.pop, v.year]);
  const day = fetchedText(v);
  const foot = [
    '',
    `Source: ${c.source}. ${sides.map(([s]) => `${s.d.label} (${s.d.code})`).join('; ')}. ${day && `Retrieved ${day}. `}${[...new Set(sides.map(([s]) => s.d.whoPage ?? c.sourceUrl))].join(' and ')}`,
    `Population: ${c.people}. ${c.peopleUrl}`,
    ...(sides.some(([s, f]) => limited(s, f)) ? ['Only a limit: WHO prints a sign, such as “<100”, and no exact figure. The number in the table is then the limit, not the figure.'] : []),
    ...(sides.some(([s]) => s.per) ? ['Rates per 100,000 people: the number divided by the population of the same year. Our calculation.'] : []),
    ...(Number.isFinite(v.link.rho) ? [`Link between the two: ${two(v.link.rho).toFixed(2)} (range ${two(v.link.lo).toFixed(2)} to ${two(v.link.hi).toFixed(2)}). Rank correlation of ${v.link.n} countries. Our calculation.`] : []),
    `From: ${c.page}`,
  ];
  return `\ufeff${[head, ...lines].map((r) => r.map(q).join(',')).join('\r\n')}\r\n${foot.map((f) => (f ? q(f) : '')).join('\r\n')}\r\n`;
}
