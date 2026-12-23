/**
 * Survey results by region: which regions a survey has, how sure each figure is, what place a region takes,
 * and whether a change since an earlier survey is clear.
 *
 * One set of rules for the map, the bars and the sentences of the country atlas. No data and no page code in
 * here: the build works everything out with it, the browser reads the result with it, and the tests check it
 * (tests/survey.test.mjs). What the rules assume is in src/lib/methods.ts, entry `surveys`. The words are in
 * surveywords.ts.
 */
import { Z, chanceOfChange, seedOf } from './stats.ts';

/**
 * One region as the file has it: name, figure, area on our map, low, high, and how many people or homes were asked.
 * Copies of the file from before 23 December 2026 have three items, or five where a range is published.
 */
export type SurveyRow = readonly [string, number, string | null, (number | null)?, (number | null)?, (number | null)?];
export interface SurveyRun { survey: string; rows: SurveyRow[] }

export interface Region {
  name: string;
  value: number;
  /** Its shape on our map, when the map has one with the same borders. */
  area: string | null;
  /** The 95% range: as published, or worked out from the number of people asked. */
  lo: number | null;
  hi: number | null;
  n: number | null;
  /** The region of the same list that this one lies in, such as the district around a city. */
  inside: string | null;
}

/** Older copies of the file mix two levels in these countries: Kenya's counties with its former provinces, and Nigeria's states with its six zones. */
const MIXED = new Set(['KEN', 'NGA']);

/** The regions of one survey, one level only, so that nobody is counted twice. */
export function regionsOf(run: SurveyRun, o: { iso?: string; inside?: Record<string, string> } = {}): Region[] {
  const older = run.rows.some((r) => r.length < 6);
  const mapped = run.rows.some((r) => r[2]);
  const seen = new Set<string>();
  return run.rows
    // In those two countries every county and state is on our map, and the larger regions that hold them are not.
    .filter((r) => !(older && mapped && !r[2] && MIXED.has(o.iso ?? '')))
    .map((r) => {
      const area = r[2] && !seen.has(r[2]) ? r[2] : null;
      if (area) seen.add(area);
      return { name: r[0], value: r[1], area, lo: r[3] ?? null, hi: r[4] ?? null, n: r[5] ?? null, inside: o.inside?.[r[0]] ?? null };
    });
}

// ------------------------------------------------------------------ How sure a figure is

/**
 * Surveys visit whole villages, and neighbours are alike, so a survey knows less than its number of people
 * suggests. In 48 of these surveys the margin of error was about 1.5 times that of a simple random sample, with
 * small differences between regions (Verma and Lê, 1996).
 */
export const WIDER = 1.5;
/**
 * Water, toilets and electricity are shared by everybody in a home, and often by a whole village. No published
 * value fits, so we take the worst case: every place that was visited counts as one answer. A place is about 30
 * homes (Skiles and others, 2013, for Rwanda) with five people each.
 */
export const SHARED = new Set(['water', 'sanitation', 'electricity']);
export const PLACE = 150;

/** A 95% range for a share, from the number of people asked (Wilson's score interval). It never leaves 0 to 1. */
export function wilson(p: number, n: number, z = Z[95]): [number, number] {
  const a = (z * z) / n;
  const mid = (p + a / 2) / (1 + a);
  const half = (z / (1 + a)) * Math.sqrt((p * (1 - p)) / n + a / (4 * n));
  return [Math.max(0, mid - half), Math.min(1, mid + half)];
}
/** The published range, or one worked out from the number of people asked. Null when neither is possible. */
export function rangeOf(r: Region, key: string, unit: string): [number, number] | null {
  if (r.lo != null && r.hi != null) return [r.lo, r.hi];
  if (!r.n || !unit.startsWith('%')) return null;
  const [lo, hi] = wilson(r.value / 100, r.n / (SHARED.has(key) ? PLACE : WIDER ** 2));
  return [Math.min(r.value, lo * 100), Math.max(r.value, hi * 100)];
}

// ------------------------------------------------------------------ Has it changed?

/** A change is clear when fewer than 1 in 40 believable pairs of values moved the other way: the usual 95% test. */
export const SURE = 0.975;
export type Change = 'rise' | 'fall' | 'none';
type Value = { value: number; lo: number | null; hi: number | null };
/** 'none' is "no clear change": the difference can be chance, or nobody can tell because there is no range. */
export function changeOf(was: Value, now: Value, seed = 1): Change {
  if (now.value === was.value || was.lo == null || was.hi == null || now.lo == null || now.hi == null) return 'none';
  const sure = chanceOfChange({ id: 'was', value: was.value, lo: was.lo, hi: was.hi }, { id: 'now', value: now.value, lo: now.lo, hi: now.hi }, 95, 2000, seed);
  return sure >= SURE ? (now.value > was.value ? 'rise' : 'fall') : 'none';
}

/** Child deaths by region are averages over the ten years before a survey. */
export const TEN_YEARS = new Set(['under5']);
/** The survey programme added a second test to its HIV testing around 2015 and says that this may affect trends. */
export const NEW_TEST: Record<string, number> = { hiv: 2015 };
/** HIV prevalence is never called better or worse: it also rises when treatment keeps people alive. */
export const goodEnd = (m: { key: string; dir: string }): 'high' | 'low' | null => (m.key === 'hiv' || m.dir === 'neutral' ? null : m.dir === 'better' ? 'high' : 'low');
export const tone = (m: { key: string; dir: string }, c: Change | null): 'good' | 'bad' | '' => {
  const good = goodEnd(m);
  return !good || !c || c === 'none' ? '' : (c === 'rise') === (good === 'high') ? 'good' : 'bad';
};

/**
 * The same region in an earlier survey. The name alone is not enough: where borders moved, the new region and the
 * old one can share a name, and only one of them is on our map.
 */
const same = (a: Region, b: Region): boolean => (a.area && b.area ? a.area === b.area : !a.area && !b.area && a.name === b.name);

export interface Found extends Region {
  /** The same region in the earlier survey. */
  was: Value | null;
  /** Null when there is nothing to compare with. */
  change: Change | null;
}
/** Why no earlier survey is shown: there is none, it divided the country in another way, the ten-year periods overlap, or the test changed. */
export type Why = 'first' | 'regions' | 'periods' | 'test';
export interface Result {
  survey: string;
  /** Highest figure first. */
  regions: Found[];
  before: string | null;
  why: Why | null;
}

/** Everything the atlas says about one measure in one country. `runs` start with the newest survey; `years` gives the year of each. */
export function resultOf(m: { key: string; unit: string }, runs: SurveyRun[], years: Record<string, number>, o: { iso?: string; inside?: Record<string, Record<string, string>> } = {}): Result {
  const read = (run: SurveyRun) => regionsOf(run, { iso: o.iso, inside: o.inside?.[run.survey] }).map((r) => {
    const [lo, hi] = rangeOf(r, m.key, m.unit) ?? [null, null];
    return { ...r, lo, hi };
  });
  const now = read(runs[0]);
  const year = years[runs[0].survey];
  let why: Why = 'first';
  let best: { survey: string; pairs: Map<Region, Region> } | null = null;
  for (const run of runs.slice(1)) {
    const then = years[run.survey];
    if (!(then < year)) continue;
    if (TEN_YEARS.has(m.key) && year - then < 10) { if (why === 'first') why = 'periods'; continue; }
    if (then < NEW_TEST[m.key] && year >= NEW_TEST[m.key]) { why = 'test'; continue; }
    const old = read(run);
    const pairs = new Map<Region, Region>();
    for (const r of now) { const p = old.find((x) => same(r, x)); if (p) pairs.set(r, p); }
    if (!pairs.size) { if (!best && why === 'first') why = 'regions'; continue; }
    // The newest survey with at least half of today's regions. Failing that, the one with most of them.
    if (!best || pairs.size > best.pairs.size) best = { survey: run.survey, pairs };
    if (pairs.size * 2 >= now.length) break;
  }
  const regions = now.map((r) => {
    const p = best?.pairs.get(r);
    const was = p ? { value: p.value, lo: p.lo, hi: p.hi } : null;
    return { ...r, was, change: was && changeOf(was, r, seedOf(`${m.key}|${r.name}`)) };
  });
  return { survey: runs[0].survey, regions: regions.sort((a, b) => b.value - a.value || a.name.localeCompare(b.name)), before: best?.survey ?? null, why: best ? null : why };
}

// ------------------------------------------------------------------ Places

export interface Place {
  /** Counted from the highest figure and from the lowest, both starting at 1. Regions with the same figure share a place. */
  high: number;
  low: number;
  /** How many regions are ranked, and how many of the others have the same figure. */
  n: number;
  ties: number;
}
/** The regions that can be ranked beside each other: a city inside a district of the same list is counted in that district already. */
export const ranked = <T extends Region>(regions: T[]): T[] => regions.filter((r) => !r.inside);
/** The place of one region among all regions of its survey, whether or not they are drawn on our map. */
export function placeOf(regions: Region[], r: Region): Place | null {
  const all = ranked(regions);
  if (r.inside || !all.some((x) => x.name === r.name)) return null;
  return {
    high: 1 + all.filter((x) => x.value > r.value).length,
    low: 1 + all.filter((x) => x.value < r.value).length,
    n: all.length,
    ties: all.filter((x) => x.value === r.value).length - 1,
  };
}

// ------------------------------------------------------------------ Names and addresses

const slug = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** What a region is called in the address of the page. A region that is not on our map, such as Douala, is found by its name. */
export const regionId = (r: { area: string | null; name: string }): string => r.area ?? `~${slug(r.name)}`;

/** The kind of area most of a country's areas are, for "Survey results by province". Null when no kind has a majority. */
export function commonKind(types: string[]): string | null {
  const count = new Map<string, number>();
  for (const t of types) count.set(t, (count.get(t) ?? 0) + 1);
  const [top] = [...count].sort((a, b) => b[1] - a[1]);
  return top && top[1] * 2 > types.length ? top[0] : null;
}

/** Surveys from before this year say little about today. They are used only to show what has changed since. */
export const OLDEST = 2010;

// ------------------------------------------------------------------ In the file the browser loads

const MARK: Record<Change, number> = { rise: 1, fall: -1, none: 0 };
/** A region as a short list, so that a country's file stays small on a slow connection. */
export type Packed = (string | number | null)[];
export function pack(r: Found, decimals: number): Packed {
  const x = (v: number | null | undefined) => (v == null ? null : Number(v.toFixed(decimals)));
  const out: Packed = [r.name, r.value, r.area, x(r.lo), x(r.hi), r.n, x(r.was?.value), x(r.was?.lo), x(r.was?.hi), r.change ? MARK[r.change] : null, r.inside];
  while (out.at(-1) == null) out.pop();
  return out;
}
export function unpack(p: Packed): Found {
  const [name, value, area, lo, hi, n, was, wasLo, wasHi, mark, inside] = p as [string, number, string | null, ...(number | null)[]];
  return {
    name, value, area: area ?? null, lo: lo ?? null, hi: hi ?? null, n: n ?? null, inside: (inside as unknown as string) ?? null,
    was: was == null ? null : { value: was, lo: wasLo ?? null, hi: wasHi ?? null },
    change: mark == null ? null : mark > 0 ? 'rise' : mark < 0 ? 'fall' : 'none',
  };
}
