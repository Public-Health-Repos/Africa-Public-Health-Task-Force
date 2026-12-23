/**
 * "Compare two measures" (/watch/compare/): what the page works out and what it says.
 *
 * Plain functions with no data and no browser code in them, so the same code runs when the site is built,
 * in the reader's browser and in the tests (tests/compare.test.mjs). The words come from comparewords.ts,
 * the drawing from comparechart.ts. What the method assumes is written in src/lib/methods.ts under "together".
 */
import { spearman, spearmanRange, seedOf, quantileSorted, sorted, rng } from './stats.ts';
import { wordsOf, inText, tieOf, type Words, type Question } from './comparewords.ts';
import { fmtNum, capital, theName, inWords } from './format.ts';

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
  kind: string;
  decimals: number;
  series: Record<string, [number, number][]>;
  range?: Record<string, [number, number, number][]>;
  newMethod?: { from: number; note: string };
}
/** Something known year by year: population, income. */
export interface Yearly { from: number; v: Record<string, (number | null)[]> }
export const yearly = (t: Yearly, iso: string, year: number): number | undefined => t.v[iso]?.[year - t.from] ?? undefined;
/** The newest figure at or before a year. Bubbles use it, because WHO can be a year ahead of the population figures. */
function newest(t: Yearly, iso: string, year: number): number | undefined {
  for (let y = year; y >= t.from; y--) { const v = yearly(t, iso, y); if (v != null) return v; }
  return undefined;
}

export interface Figure { year: number; value: number; lo?: number; hi?: number }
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
      own.set(year, e ? { year, value: v * k, lo: e[0] * k, hi: e[1] * k } : { year, value: v * k });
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

export function linkOf(points: Point[], seed: string, runs = 1000): Link {
  const x = points.map((p) => p.x.value);
  const y = points.map((p) => p.y.value);
  const rho = points.length > 2 ? spearman(x, y) : NaN;
  const [lo, hi] = Number.isFinite(rho) ? spearmanRange(x, y, runs, seedOf(seed)) : [NaN, NaN];
  return { rho, lo, hi, n: points.length, word: wordFor(rho, lo, hi) };
}
/** The same pair and year always gives the same range, whichever measure is up the side. */
export const seedFor = (x: Side, y: Side, year: number): string => `${[x.d.key, y.d.key].sort().join('|')}|${x.per || y.per ? 'rate' : ''}|${year}`;

/**
 * Take any two of the countries. How many times in 100 does the one that is higher on the first measure also
 * stand higher (or, with a falling link, lower) on the second? Pairs that tie on either measure are left out.
 */
export function pairsInHundred(points: Point[], falling: boolean): number {
  let same = 0;
  let other = 0;
  for (let i = 0; i < points.length; i++) for (let j = 0; j < i; j++) {
    const d = (points[i].x.value - points[j].x.value) * (points[i].y.value - points[j].y.value);
    if (d > 0) same++;
    else if (d < 0) other++;
  }
  return Math.round((100 * (falling ? other : same)) / (same + other));
}

// ------------------------------------------------------------------ Does the link hold up?

export interface Part extends Link { id: string; name: string }
/** The link again, with one region, or the six island states, left out each time. */
export function withoutParts(points: Point[], region: Map<string, string>, seed: string, runs = 500): Part[] {
  const parts = [...REGIONS.map((r) => ({ ...r, out: (iso: string) => region.get(iso) === r.id })), { id: 'islands', name: 'the island states', out: (iso: string) => ISLANDS.has(iso) }];
  return parts.map(({ id, name, out }) => ({ id, name, ...linkOf(points.filter((p) => !out(p.iso)), `${seed}|${id}`, runs) }));
}
export type Change = 'gone' | 'turned' | 'new' | 'weaker' | 'stronger';
/** What leaving a part out does to the link. A shift of less than 0.1 across a border between two words is not worth a line. */
export function changeOf(all: Link, part: Link): Change | null {
  if (all.word === 'none') return part.word === 'none' ? null : 'new';
  if (part.word === 'none') return 'gone';
  if (Math.sign(part.rho) !== Math.sign(all.rho)) return 'turned';
  const shift = Math.abs(two(part.rho)) - Math.abs(two(all.rho));
  return part.word !== all.word && Math.abs(shift) >= 0.095 ? (shift < 0 ? 'weaker' : 'stronger') : null;
}

/** Rank correlation of x and y once what each shares with z is taken out (a partial rank correlation). */
export function partial(x: number[], y: number[], z: number[]): number {
  const a = spearman(x, y);
  const b = spearman(x, z);
  const c = spearman(y, z);
  return (a - b * c) / Math.sqrt((1 - b * b) * (1 - c * c));
}
export interface Given extends Link { withX: number; withY: number }
/** The link among countries with similar incomes, or null when fewer than 25 countries have an income figure. */
export function givenIncome(points: Point[], year: number, income: Yearly, seed: string, runs = 1000): Given | null {
  const rows: [number, number, number][] = [];
  for (const p of points) {
    let z: number | undefined;
    for (let y = year; y >= year - REACH && z == null; y--) z = yearly(income, p.iso, y);
    if (z != null) rows.push([p.x.value, p.y.value, z]);
  }
  if (rows.length < MIN_COUNTRIES) return null;
  const col = (r: [number, number, number][], k: number) => r.map((t) => t[k]);
  const at = (r: [number, number, number][]) => partial(col(r, 0), col(r, 1), col(r, 2));
  const rho = at(rows);
  const r = rng(seedOf(`${seed}|income`));
  const out: number[] = [];
  for (let k = 0; k < runs; k++) {
    const v = at(rows.map(() => rows[Math.floor(r() * rows.length)]));
    if (Number.isFinite(v)) out.push(v);
  }
  const s = sorted(out);
  const lo = quantileSorted(s, 0.025);
  const hi = quantileSorted(s, 0.975);
  return { rho, lo, hi, n: rows.length, word: wordFor(rho, lo, hi), withX: spearman(col(rows, 0), col(rows, 2)), withY: spearman(col(rows, 1), col(rows, 2)) };
}

/** Years needed before a country's own history is read. */
const OWN_YEARS = 8;
export interface Within { up: number; down: number; n: number; from: number; to: number }
/**
 * The same two measures inside each country, over the years. Counts the countries where they rose and fell together,
 * and those where one rose as the other fell. Years made with a new method are not mixed with earlier ones.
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
    const both = years.filter((s) => own.has(s) && other?.has(s));
    if (both.length < OWN_YEARS) continue;
    n++;
    const rho = spearman(both.map((s) => own.get(s)!.value), both.map((s) => other!.get(s)!.value));
    if (two(rho) >= 0.3) up++;
    else if (two(rho) <= -0.3) down++;
  }
  return n >= MIN_COUNTRIES ? { up, down, n, from: years[0], to: years.at(-1)! } : null;
}

/** The twelve countries closest to this one on the bottom measure, and where it stands among them on the side measure. */
export const NEAR = 12;
export function among(points: Point[], iso: string): { below: number; above: number; middle: number } | null {
  const line = points.slice().sort((a, b) => a.x.value - b.x.value || (a.iso < b.iso ? -1 : 1));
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
    near.push(left <= right ? line[a--].y.value : line[b++].y.value);
  }
  return { below: near.filter((v) => v < me.y.value).length, above: near.filter((v) => v > me.y.value).length, middle: quantileSorted(sorted(near), 0.5) };
}

// ------------------------------------------------------------------ Numbers in words

const signed = (v: number): string => two(v).toFixed(2).replace('-', '\u2212');
export const rhoText = signed;
export const rangeText = (l: { lo: number; hi: number }): string => `${signed(l.lo)} to ${signed(l.hi)}`;

/** A figure without its unit. Rates we work out ourselves keep two or three figures that mean something. */
export function fmt(s: Side, v: number): string {
  if (!s.per) return fmtNum(v, s.d.decimals);
  const a = Math.abs(v);
  return fmtNum(v, a === 0 || a >= 100 ? 0 : a >= 1 ? 1 : a >= 0.1 ? 2 : 3);
}
/** "84% of people", "115 per 1,000 live births", "4,120 reported cases" */
export const withUnit = (s: Side, v: number): string => `${fmt(s, v)}${unitOf(s).startsWith('%') ? '' : ' '}${unitOf(s)}`;
/** "84%", "115": for places where the unit is written elsewhere. */
export const short = (s: Side, v: number): string => `${fmt(s, v)}${unitOf(s).startsWith('%') ? '%' : ''}`;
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
  if (!Number.isFinite(l.rho)) return { says: `${x.w.name} and ${inText(y.w.name)} cannot be compared for ${v.year}: every country has the same figure on one of them.`, strength: '' };
  if (l.word === 'none') {
    return {
      says: `${x.w.name} and ${inText(y.w.name)} ${past ? `showed no clear link in ${v.year}` : 'show no clear link'}.`,
      strength: Math.abs(two(l.rho)) >= 0.3 ? `There could be one, but it could also be chance: ${figures}` : `Knowing one tells you little about the other: ${figures}`,
    };
  }
  return {
    says: `${past ? `In ${v.year}, countries` : 'Countries'} with ${x.w.more} ${past ? 'tended' : 'tend'} to have ${l.rho > 0 ? y.w.more : y.w.less}.`,
    strength: `The link ${past ? 'was' : 'is'} ${l.word}: ${figures}`,
  };
}

/** What the number means, for someone who has never met a correlation. */
export function pairsText(v: View): string {
  const { link: l, x, y } = v;
  if (!Number.isFinite(l.rho)) return '';
  const falling = l.rho < 0;
  const n = pairsInHundred(v.points, falling);
  const past = isPast(v);
  return `Take any two of these countries. The one with ${x.w.more} ${past ? 'had' : 'has'} ${falling ? y.w.less : y.w.more} ${n} times in 100${n <= 60 ? ', not far from tossing a coin' : ''}.`;
}

/** "Both measures: 2024", or the years of each when some countries stand on an older figure. */
export function yearsText(v: View): string {
  const xs = v.points.map((p) => p.x.year);
  const ys = v.points.map((p) => p.y.year);
  const all = [...xs, ...ys];
  if (all.every((y) => y === v.year)) return `Both measures: ${v.year}`;
  return `${v.y.w.name}: ${spanOf(ys)} · ${v.x.w.name}: ${spanOf(xs)}`;
}

export interface Warning { id: 'tie' | 'count' | 'parts' | 'method' | 'reported' | 'few' | 'more'; says: string; link?: string }

/** One line about the region that matters most, or null when the link holds whichever is left out. */
export function partsText(all: Link, parts: Part[]): string | null {
  const found = parts.map((p) => ({ p, c: changeOf(all, p) })).filter((f): f is { p: Part; c: Change } => f.c !== null);
  for (const c of ['turned', 'gone', 'new', 'weaker', 'stronger'] as Change[]) {
    const these = found.filter((f) => f.c === c).sort((a, b) => Math.abs(b.p.rho - all.rho) - Math.abs(a.p.rho - all.rho));
    if (!these.length) continue;
    const { p } = these[0];
    const names = these.length === 1 ? `Without ${p.name}` : `Without ${listed(these.map((f) => f.p.name), 'or')}`;
    if (c === 'gone') return `${names} the link disappears${these.length === 1 ? `: ${signed(p.rho)}` : ''}.`;
    if (c === 'turned') return `${names} the link turns round${these.length === 1 ? `: ${signed(p.rho)}` : ''}.`;
    if (c === 'new') return these.length === 1 ? `${names} there is ${STRENGTH[p.word]}: ${signed(p.rho)}.` : `${names} a link appears.`;
    return `Without ${p.name} the link is ${c}: ${signed(p.rho)}, ${STRENGTH[p.word]}.`;
  }
  return null;
}

/** Only the warnings that apply to this pair and year, the most serious first. */
export function warnings(v: View, parts?: Part[]): Warning[] {
  const out: Warning[] = [];
  const { x, y, points, link: l } = v;
  const tie = tieOf(x.d.key, y.d.key);
  if (tie) {
    const twins = points.length > 0 && points.every((p) => p.x.value === p.y.value);
    out.push({ id: 'tie', says: `${tie.says}${twins ? ` In all ${points.length} countries the two figures are the same.` : ''}`, link: tie.link });
  }
  const raw = [y, x].filter((s) => s.w.count && !s.per);
  if (raw.length) out.push({ id: 'count', says: `${raw.length === 2 ? 'These are plain numbers' : `${raw[0].w.name} is a plain number`}, so countries with many people come out high whatever their health.` });
  const reported = [y, x].filter((s) => s.w.count === 'reported cases');
  if (reported.length) out.push({ id: 'reported', says: 'Reported cases also show how well a country finds and counts a disease. A high number can come from a careful search.' });
  if (parts) {
    const says = partsText(l, parts);
    if (says) out.push({ id: 'parts', says });
  }
  for (const s of [y, x]) if (s.d.newMethod && v.year >= s.d.newMethod.from && v.stops[0] < s.d.newMethod.from) out.push({ id: 'method', says: `WHO’s figures for ${inText(s.w.name)} from ${s.d.newMethod.from} on are not comparable with earlier ones. The jump you would see is most likely a new method.` });
  const over = [y, x].flatMap((s, k) => (s.per ? points.filter((p) => (k ? p.x : p.y).value > 1e5).map((p) => p.iso) : []));
  if (over.length) out.push({ id: 'more', says: `In ${inWords(over.length)} ${over.length === 1 ? 'country' : 'countries'} more people are said to need treatment than the World Bank counts in the whole country. Read those rates with care.` });
  if (l.n < FEW) out.push({ id: 'few', says: `Only ${countries(l.n)} have both figures, so the range is wide.` });
  return out;
}

/** How the link looks among countries with similar incomes. Empty when there is nothing to explain and nothing hidden. */
export function incomeText(l: Link, g: Given | null): string {
  if (!g || !Number.isFinite(g.rho)) return '';
  const now = `${signed(g.rho)}, ${STRENGTH[g.word]}`;
  const drop = Math.abs(two(l.rho)) - Math.abs(two(g.rho));
  if (l.word === 'none') return g.word === 'none' ? `Among countries with similar incomes there is no clear link either: ${signed(g.rho)}.` : `Among countries with similar incomes there is ${STRENGTH[g.word]}: ${signed(g.rho)}.`;
  if (g.word !== 'none' && Math.sign(g.rho) !== Math.sign(l.rho)) return `Among countries with similar incomes the link turns round: ${now}.`;
  if (drop >= 0.095) return `Income could account for part of it. Among countries with similar incomes the link is ${g.word === 'none' ? 'gone' : 'weaker'}: ${now}.`;
  return `Income does not account for it. Among countries with similar incomes the link is ${drop <= -0.095 ? 'stronger' : 'about the same'}: ${now}.`;
}

/** What happened inside countries over the years, which can point the other way. */
export function withinText(v: View, w: Within | null): string {
  if (!w || !Number.isFinite(v.link.rho)) return '';
  const { x, y, link: l } = v;
  const down = w.down >= w.up;
  const n = Math.max(w.down, w.up);
  const years = `${w.from} to ${w.to}`;
  if (n * 2 < w.n) return `Inside countries, from ${years}, there is no common pattern.`;
  const other = l.word !== 'none' && down !== l.rho < 0;
  return `${other ? 'Inside countries the picture turns round.' : 'Inside countries, over time:'} ${other ? 'From' : 'from'} ${years}, years with ${x.w.more} also had ${down ? y.w.less : y.w.more} in ${n} of ${w.n} countries.`;
}

/** The warning that comes with a question chosen to show how a link can mislead. */
export function trapText(v: View, q: Question, g: Given | null, w: Within | null): string {
  if (!q.trap) return '';
  const proof = q.trap.proof === 'income' ? (g ? `Among countries with similar incomes the link is ${signed(g.rho)}.` : '') : withinText(v, w);
  return `${q.trap.says}${proof ? ` ${proof}` : ''}`;
}

// ------------------------------------------------------------------ One country

export interface CardRow { name: string; value: string; unit: string; range: string; year: number; late: boolean }
export interface Card { iso: string; name: string; region: string; people: string; rows: CardRow[]; near: string }

const rowOf = (s: Side, f: Figure, year: number): CardRow => ({
  name: s.w.name,
  value: short(s, f.value),
  unit: unitOf(s).replace(/^% ?/, ''),
  range: f.lo != null && f.hi != null ? `${fmt(s, f.lo)} to ${short(s, f.hi)}` : '',
  year: f.year,
  late: f.year !== year,
});

export function cardOf(v: View, place: Place): Card | null {
  const p = v.points.find((q) => q.iso === place.iso);
  if (!p) return null;
  const name = capital(theName(place.name));
  const a = among(v.points, place.iso);
  const rows = [rowOf(v.y, p.y, v.year), rowOf(v.x, p.x, v.year)];
  let near = '';
  if (a) {
    const has = isPast(v) ? 'had' : 'has';
    const closest = `${NEAR} countries closest to it on ${inText(v.x.w.name)}`;
    const than = (n: number) => (n === NEAR ? `all ${closest}` : `${n} of the ${closest}`);
    if (a.below >= 9) near = `${name} ${has} ${v.y.w.more} than ${than(a.below)}.`;
    else if (a.above >= 9) near = `${name} ${has} ${v.y.w.less} than ${than(a.above)}.`;
    else near = `On ${inText(v.y.w.name)}, ${theName(place.name)} ${isPast(v) ? 'was' : 'is'} near the middle of the ${closest}.`;
  }
  return { iso: place.iso, name: place.name, region: regionName(place.region), people: people(p.pop), rows, near };
}
/** Why a chosen country is not on the chart. */
export function missingText(v: View, place: Place): string {
  const none = [v.y, v.x].filter((s) => !figureFor(s, place.iso, v.year));
  const what = none.length ? listed(none.map((s) => inText(s.w.name)), 'or') : 'its population';
  return `${capital(theName(place.name))} is not on the chart: there is no figure on ${what} for ${v.year} or the three years before it.`;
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

export interface Credit { source: string; sourceUrl: string; people: string; peopleUrl: string; retrieved: string; page: string }
/** The table as a CSV file: the same countries in the same order, with the source under them. */
export function csvOf(v: View, rows: Point[], places: Map<string, Place>, c: Credit): string {
  const q = (t: string | number) => (typeof t === 'number' ? String(t) : /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t);
  const tidy = (s: Side, n: number) => (s.per ? Number(n.toPrecision(4)) : n);
  const sides: [Side, (p: Point) => Figure][] = [[v.y, (p) => p.y], [v.x, (p) => p.x]];
  const ranged = (s: Side) => !!s.d.range && Object.keys(s.d.range).length > 0;
  const head = ['Country', 'ISO3', 'Region', ...sides.flatMap(([s]) => [`${s.w.name} (${unitOf(s)})`, ...(ranged(s) ? [`${s.w.name}: low end of range`, `${s.w.name}: high end of range`] : []), `${s.w.name}: year`]), 'Population', 'Population: year'];
  const lines = rows.map((p) => [places.get(p.iso)!.name, p.iso, regionName(places.get(p.iso)!.region), ...sides.flatMap(([s, f]) => { const g = f(p); return [tidy(s, g.value), ...(ranged(s) ? [g.lo == null ? '' : tidy(s, g.lo), g.hi == null ? '' : tidy(s, g.hi)] : []), g.year]; }), p.pop, v.year]);
  const foot = [
    '',
    `Source: ${c.source}. ${sides.map(([s]) => `${s.d.label} (${s.d.code})`).join('; ')}. Retrieved ${c.retrieved}. ${c.sourceUrl}`,
    `Population: ${c.people}. ${c.peopleUrl}`,
    ...(sides.some(([s]) => s.per) ? ['Rates per 100,000 people: the number divided by the population of the same year. Our calculation.'] : []),
    ...(Number.isFinite(v.link.rho) ? [`Link between the two: ${two(v.link.rho).toFixed(2)} (range ${two(v.link.lo).toFixed(2)} to ${two(v.link.hi).toFixed(2)}). Rank correlation of ${v.link.n} countries. Our calculation.`] : []),
    `From: ${c.page}`,
  ];
  return `\ufeff${[head, ...lines].map((r) => r.map(q).join(',')).join('\r\n')}\r\n${foot.map((f) => (f ? q(f) : '')).join('\r\n')}\r\n`;
}
