/**
 * Survey results by region: which regions a survey has, how sure each figure is, what place a region takes,
 * and whether a change since an earlier survey is clear.
 *
 * One set of rules for the map, the bars and the sentences of the country atlas. No data and no page code in
 * here: the build works everything out with it, the browser reads the result with it, and the tests check it
 * (tests/survey.test.mjs). What the rules assume is in src/lib/methods.ts, entry `surveys`. The words are in
 * surveywords.ts.
 */
import { SPREAD, classes, keyLabels, keySteps } from './breaks.ts';
import { asPrinted } from './chartwords.ts';
import { Z, placesOf, quantile, seedOf } from './stats.ts';

/**
 * One region as the file has it: name, figure, area on our map, low, high, and how many people or homes were asked.
 * Copies of the file from before 23 December 2026 have three items, or five where a range is published.
 */
export type SurveyRow = readonly [string, number, string | null, (number | null)?, (number | null)?, (number | null)?];
/** The same survey's figure for the whole country: figure, low, high, people or homes asked. Copies of the file from before 24 December 2026 do not have it. */
export type SurveyNation = readonly [number, (number | null)?, (number | null)?, (number | null)?];
export interface SurveyRun { survey: string; rows: SurveyRow[]; whole?: SurveyNation }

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
  /** What was left out, where the survey reached only a part of this region: "two of its four provinces were left out". */
  part: string | null;
}

/** Older copies of the file mix two levels in these countries: Kenya's counties with its former provinces, and Nigeria's states with its six zones. */
const MIXED = new Set(['KEN', 'NGA']);

/** The regions of one survey, one level only, so that nobody is counted twice. */
export function regionsOf(run: SurveyRun, o: { iso?: string; inside?: Record<string, string>; partly?: Record<string, string> } = {}): Region[] {
  const older = run.rows.some((r) => r.length < 6);
  const mapped = run.rows.some((r) => r[2]);
  const seen = new Set<string>();
  return run.rows
    // In those two countries every county and state is on our map, and the larger regions that hold them are not.
    .filter((r) => !(older && mapped && !r[2] && MIXED.has(o.iso ?? '')))
    .map((r) => {
      const area = r[2] && !seen.has(r[2]) ? r[2] : null;
      if (area) seen.add(area);
      return { name: r[0], value: r[1], area, lo: r[3] ?? null, hi: r[4] ?? null, n: r[5] ?? null, inside: o.inside?.[r[0]] ?? null, part: o.partly?.[regionId({ area, name: r[0] })] ?? null };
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
export const SHARED = new Set(['water', 'sanitation', 'no_toilet', 'electricity']);
export const PLACE = 150;
/**
 * In reading, neighbours are more alike than in health. The women of a region hardly learn or forget to read within
 * three years, but between two surveys that close the figures moved about 1.8 times as far as the usual margin allows
 * (259 regions, 23 December 2026). So their margin is 2.5 times that of a simple random sample.
 */
export const ALIKE: Record<string, number> = { literacy_women: 2.5 };

/** A 95% range for a share, from the number of people asked (Wilson's score interval). It never leaves 0 to 1. */
export function wilson(p: number, n: number, z = Z[95]): [number, number] {
  const a = (z * z) / n;
  const mid = (p + a / 2) / (1 + a);
  const half = (z / (1 + a)) * Math.sqrt((p * (1 - p)) / n + a / (4 * n));
  return [Math.max(0, mid - half), Math.min(1, mid + half)];
}
/** The published range, or one worked out from the number of people asked. Null when neither is possible. */
export function rangeOf(r: Pick<Region, 'value' | 'lo' | 'hi' | 'n'>, key: string, unit: string): [number, number] | null {
  if (r.lo != null && r.hi != null) return [r.lo, r.hi];
  if (!r.n || !unit.startsWith('%')) return null;
  const [lo, hi] = wilson(r.value / 100, r.n / (SHARED.has(key) ? PLACE : (ALIKE[key] ?? WIDER) ** 2));
  return [Math.min(r.value, lo * 100), Math.max(r.value, hi * 100)];
}

// ------------------------------------------------------------------ Has it changed?

export type Change = 'rise' | 'fall' | 'none';
type Value = { value: number; lo: number | null; hi: number | null };

/** The chance that a standard normal value lies further out than z, on either side (Abramowitz and Stegun 7.1.26, right to 7 decimals). */
function tails(z: number): number {
  const x = z / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  return ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
}
/**
 * If nothing had changed, how often would two surveys still differ by this much? Worked out from the two 95% ranges,
 * counting only the halves that face each other (Newcombe, 1998). Null when one of the two has no range.
 *
 * This is the question `chanceOfChange` in stats.ts answers with 2,000 draws, answered exactly. It has to be exact
 * here: with 47 counties the rule below needs chances of 1 in 1,000, which 2,000 draws cannot tell from 1 in 500. The
 * tests hold the two against each other.
 */
export function byChance(a: Value, b: Value): number | null {
  if (a.lo == null || a.hi == null || b.lo == null || b.hi == null) return null;
  if (a.value === b.value) return 1;
  const up = b.value > a.value;
  const room = Math.hypot(up ? a.hi - a.value : a.value - a.lo, up ? b.value - b.lo : b.hi - b.value);
  return room > 0 ? tails((Z[95] * Math.abs(b.value - a.value)) / room) : 0;
}
/** Of all the changes marked as clear, about 1 in 20 at most should be there by chance. */
export const FALSE_ALARMS = 0.05;
/**
 * Which changes are clear? When 47 counties are compared at once, two or three look different by chance alone, and a
 * map would point at them. So the more regions are compared, the clearer a change has to be (the false discovery rate
 * of Benjamini and Hochberg).
 */
export function clearOnes(chances: (number | null)[]): boolean[] {
  const known = chances.filter((p): p is number => p != null).sort((a, b) => a - b);
  let limit = -1;
  known.forEach((p, i) => { if (p <= (FALSE_ALARMS * (i + 1)) / known.length) limit = p; });
  return chances.map((p) => p != null && p <= limit);
}

/** Child deaths by region are averages over the ten years before a survey. */
export const TEN_YEARS = new Set(['under5']);
/** The survey programme changed its HIV testing "around 2015" and says that this may affect trends. So a survey from 2015 stands alone. */
export const NEW_TEST: Record<string, number> = { hiv: 2015 };
const sameTest = (key: string, a: number, b: number): boolean => NEW_TEST[key] == null || Math.sign(a - NEW_TEST[key]) * Math.sign(b - NEW_TEST[key]) > 0;
/**
 * Surveys count different latrines as improved. In Malawi the share went from 17% in 2014 to 84% in 2015 and back to 18%
 * in 2017, while the share of people with no toilet at all fell slowly. So this figure is shown and never compared.
 */
export const NEVER = new Set(['sanitation']);

/** A survey as the file has it, with the first and the last month of its visits: "2023-10". */
export interface Fieldwork { year: number; from?: string; to?: string }
/** What people have in the weeks before a visit, or do in the rains, depends on the month of the visit. */
export const SEASONAL = new Set(['malaria_children', 'itn_children', 'fever', 'diarrhoea', 'ari', 'wasting']);
/** The months of the year in which people were visited, 1 to 12. */
function monthsOf(s: Fieldwork | undefined): Set<number> {
  if (!s?.from || !s.to) return new Set();
  const [a, b] = [s.from, s.to].map((x) => { const [y, m] = x.split('-').map(Number); return y * 12 + m - 1; });
  return new Set(Array.from({ length: Math.max(0, Math.min(12, b - a + 1)) }, (_, i) => ((a + i) % 12) + 1));
}
/** At least half of the shorter survey was done in months that the other one covers too. Unknown months are not the same season. */
export function sameSeason(a: Fieldwork | undefined, b: Fieldwork | undefined): boolean {
  const [x, y] = [monthsOf(a), monthsOf(b)];
  return x.size > 0 && y.size > 0 && [...x].filter((m) => y.has(m)).length * 2 >= Math.min(x.size, y.size);
}

/**
 * Regions that kept their name while part of the land and people moved to a neighbour, or while the survey began to
 * draw a city wider. A survey from before the year is not compared with one from that year or later.
 *
 * Found by laying the survey programme's own outlines of the two surveys over each other, and by comparing which share
 * of the country's people the region holds (23 December 2026). Moves of less than about 1 in 20 people are left out.
 */
export const MOVED: Record<string, [year: number, regions: string[]][]> = {
  // The city of Abidjan, and from 2021 the whole district around it.
  CIV: [[2021, ['abidjan']]],
  // The city of Lomé, and from 2013 all of the built-up area.
  TGO: [[2013, ['~lome', '~maritime-excluding-lome']]],
  // New regions were cut out of these in 2012.
  TZA: [[2012, ['shinyanga', 'rukwa', 'iringa', 'mwanza', 'kagera']]],
  // The AIDS survey of 2004 drew this region twice as large.
  UGA: [[2011, ['~east-central-ais-mis']]],
  // Provincial borders moved in 2006 and once more in 2009. Gauteng had 8.84 million people in 2001 in its old borders and 9.39 million in today's.
  ZAF: [[2006, ['north-west', 'northern-cape', 'limpopo', 'mpumalanga', 'gauteng']]],
  // The district of Chama went from Muchinga to Eastern Province after the survey of 2018.
  ZMB: [[2022, ['muchinga', 'eastern']]],
};
const moved = (iso: string | undefined, r: Region, then: number, now: number): boolean => (MOVED[iso ?? ''] ?? []).some(([year, regions]) => then < year && now >= year && regions.includes(regionId(r)));
/** HIV prevalence is never called better or worse: it also rises when treatment keeps people alive. */
export const goodEnd = (m: { key: string; dir: string }): 'high' | 'low' | null => (m.key === 'hiv' || m.dir === 'neutral' ? null : m.dir === 'better' ? 'high' : 'low');
export const tone = (m: { key: string; dir: string }, c: Told | null): 'good' | 'bad' | '' => {
  const good = goodEnd(m);
  return !good || (c !== 'rise' && c !== 'fall') ? '' : (c === 'rise') === (good === 'high') ? 'good' : 'bad';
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
  /** Not compared because the earlier survey reached only a part of the region: what it left out. */
  partThen: string | null;
}
/** What a reader is told about one region: a clear change or none, that nobody can tell, or that it cannot be compared. */
export type Told = Change | 'unknown' | 'apart';
/** Without a range and without a number of people asked, a real change cannot be told from chance. */
export const told = (r: Pick<Found, 'lo' | 'was' | 'change'>): Told => (!r.was || !r.change ? 'apart' : r.lo == null || r.was.lo == null ? 'unknown' : r.change);
/**
 * Why no earlier survey is shown: there is none, it divided the country in another way (fewer than a third of today's
 * regions had the same borders), it had the same regions but a figure that can be compared for too few of them, the
 * ten-year periods overlap, the test changed, it was done in another season, surveys count different things, or that
 * survey is out of line with the ones around it.
 */
export type Why = 'first' | 'regions' | 'gaps' | 'periods' | 'test' | 'season' | 'kinds' | 'alone';
/** The whole country in one survey, and in the one before it. */
export interface Nation extends Value { was: Value | null; change: Change | null }
export interface Result {
  survey: string;
  /** Highest figure first. */
  regions: Found[];
  /** Null where the source gives none that fits its own regions. */
  whole: Nation | null;
  before: string | null;
  why: Why | null;
}

/**
 * What is known about a country's surveys besides their figures. `alone` names the measures in which one stands far from its
 * neighbours. `partly` names, for each survey, the regions of which it reached only a part, mostly because of fighting, with
 * what was left out. Such a figure stands for the part that was visited, often the safer one or the towns. So the page says
 * so beside it, and it is compared with nothing. They are listed with their sources in src/data/surveys-partly.json.
 */
export interface About { iso?: string; inside?: Record<string, Record<string, string>>; alone?: Record<string, string[]>; partly?: Record<string, Record<string, string>> }
/** Everything the atlas says about one measure in one country. `runs` start with the newest survey; `surveys` says when each was done. */
export function resultOf(m: { key: string; unit: string }, runs: SurveyRun[], surveys: Record<string, Fieldwork>, o: About = {}): Result {
  const read = (run: SurveyRun) => regionsOf(run, { iso: o.iso, inside: o.inside?.[run.survey], partly: o.partly?.[run.survey] }).map((r) => {
    const [lo, hi] = rangeOf(r, m.key, m.unit) ?? [null, null];
    return { ...r, lo, hi };
  });
  const now = read(runs[0]);
  const { year } = surveys[runs[0].survey];
  const enough = Math.max(Math.min(3, now.length), now.length / 3);
  /** What stands between today's survey and an earlier one, whatever its regions are. */
  const barrier = (survey: string): Why | null => {
    const { year: then } = surveys[survey];
    if (NEVER.has(m.key)) return 'kinds';
    if (TEN_YEARS.has(m.key) && year - then < 10) return 'periods';
    if (!sameTest(m.key, then, year)) return 'test';
    if (SEASONAL.has(m.key) && !sameSeason(surveys[survey], surveys[runs[0].survey])) return 'season';
    return o.alone?.[survey]?.includes(m.key) ? 'alone' : null;
  };
  let why: Why = 'first';
  let close = false;
  /** The reason is told by the survey that came closest: the newest one with today's regions, and without one the newest of all. */
  const because = (reason: Why, fits: boolean) => { if (why === 'first' || (fits && !close)) [why, close] = [reason, fits]; };
  let best: { survey: string; old: Region[]; pairs: Map<Region, Region> } | null = null;
  for (const run of runs.slice(1)) {
    const then = surveys[run.survey].year;
    if (!(then < year)) continue;
    const old = read(run);
    const pairs = new Map<Region, Region>();
    let alike = 0;
    for (const r of now) {
      const p = moved(o.iso, r, then, year) ? null : old.find((x) => same(r, x));
      if (!p) continue;
      alike++;
      if (!r.part && !p.part) pairs.set(r, p);
    }
    const fits = alike >= enough;
    const no = barrier(run.survey);
    if (no) { because(no, fits); continue; }
    // Where every region of the earlier survey is one of today's, the borders are not the reason.
    if (pairs.size < enough) { because(fits || alike === old.length ? 'gaps' : 'regions', fits); continue; }
    // The newest survey with at least half of today's regions. Failing that, the one with most of them.
    if (!best || pairs.size > best.pairs.size) best = { survey: run.survey, old, pairs };
    if (pairs.size * 2 >= now.length) break;
  }
  const clear = clearOnes(now.map((r) => { const p = best?.pairs.get(r); return p ? byChance(p, r) : null; }));
  const regions = now.map((r, i): Found => {
    const p = best?.pairs.get(r);
    return {
      ...r, was: p ? { value: p.value, lo: p.lo, hi: p.hi } : null, change: !p ? null : !clear[i] ? 'none' : r.value > p.value ? 'rise' : 'fall',
      partThen: p ? null : best?.old.find((x) => same(r, x))?.part ?? null,
    };
  });
  return { survey: runs[0].survey, regions: regions.sort((a, b) => b.value - a.value || a.name.localeCompare(b.name)), whole: wholeOf(), before: best?.survey ?? null, why: best ? null : why };

  /**
   * The whole country, now and then. Two surveys are compared there only when both list the same regions and reached
   * all of them: where one left a part of the country out, its figure is not about the same people. A border that moved
   * between two provinces does not matter here. This is one comparison and not one of many, so the plain rule holds:
   * chance alone would do it less than 1 time in 20.
   */
  function wholeOf(): Nation | null {
    const of = (run?: SurveyRun): Value | null => {
      if (!run?.whole) return null;
      const [value, lo = null, hi = null, n = null] = run.whole;
      const range = rangeOf({ value, lo, hi, n }, m.key, m.unit);
      return { value, lo: range?.[0] ?? null, hi: range?.[1] ?? null };
    };
    const here = of(runs[0]);
    if (!here) return null;
    const old = best?.old ?? [];
    const all = now.length === old.length && now.every((r) => !r.part && old.some((x) => !x.part && same(r, x)));
    const was = all ? of(runs.find((r) => r.survey === best!.survey)) : null;
    const clear = was != null && (byChance(was, here) ?? 1) <= FALSE_ALARMS;
    return { ...here, was, change: !was ? null : !clear ? 'none' : here.value > was.value ? 'rise' : 'fall' };
  }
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

/**
 * The places a region could hold once the margins of error are allowed for: the middle 90% of 1,000 simulated
 * rankings, as on the country profiles. Counted from the same end as `placeOf` names it. Null without ranges.
 */
export function placeSpan(regions: Region[], r: Region, key: string): [number, number] | null {
  const p = placeOf(regions, r);
  if (!p || r.lo == null || p.n < 2) return null;
  // The region stands first in the list, so that it shares a place instead of falling behind a region with the same value.
  const items = [r, ...ranked(regions).filter((x) => x.name !== r.name)].map((x) => ({ id: x.name, value: x.value, lo: x.lo ?? undefined, hi: x.hi ?? undefined }));
  const draw = placesOf(items, r.name, p.high <= p.low ? 'high' : 'low', 95, seedOf(`${key}|${r.name}`));
  const places = Array.from({ length: 1000 }, () => draw.next().value);
  const at = Math.min(p.high, p.low);
  return [Math.min(at, Math.round(quantile(places, 0.05))), Math.max(at, Math.round(quantile(places, 0.95)))];
}
/** The regions whose figure cannot be told apart from this one. Null when the survey gives no way to know. */
export function closeTo(regions: Region[], r: Region): Region[] | null {
  if (r.lo == null) return null;
  return ranked(regions).filter((x) => x.name !== r.name && (byChance(x, r) ?? 1) > 0.05);
}

// ------------------------------------------------------------------ Colours on the map

/**
 * The colour of each region (step 1 to 5) and the words of the key. Where there are five different figures or fewer,
 * as in Rwanda or the Comoros, each has a colour of its own and the key gives the figure itself. All others get the
 * classes of every other map.
 */
export function shades(values: number[], say: (v: number, decimals: number) => string, decimals: number): { step: (v: number) => number; key: [number, string][] } {
  const each = [...new Set(values)].sort((a, b) => a - b);
  if (each.length <= 5) {
    const steps = SPREAD[each.length] ?? [];
    return { step: (v) => steps[each.indexOf(v)], key: each.map((v, i) => [steps[i], say(v, decimals)]) };
  }
  const c = classes(values);
  const steps = keySteps(c);
  return { step: c.step, key: keyLabels(c, say).map((label, i) => [steps[i], label]) };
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

export interface SurveyResults {
  /** The measure the map opens on. */
  first: string;
  surveys: Record<string, Fieldwork & { label: string }>;
  catalogue: { key: string; label: string; unit: string; group: string; dir: string; decimals: number }[];
  /** For each measure: the survey, the one before it, or the reason why there is none, the regions, and what others doubt about the figure. */
  results: Record<string, { s: string; b: string | null; y: Why | null; r: Packed[]; w?: Packed; d?: string }>;
}

const MARK: Record<Change, number> = { rise: 1, fall: -1, none: 0 };
const unmark = (n: number | null | undefined): Change | null => (n == null ? null : n > 0 ? 'rise' : n < 0 ? 'fall' : 'none');
/** A region as a short list, so that a country's file stays small on a slow connection. */
export type Packed = (string | number | null)[];
export function pack(r: Found, decimals: number): Packed {
  const x = (v: number | null | undefined) => (v == null ? null : asPrinted(v, decimals));
  const out: Packed = [r.name, r.value, r.area, x(r.lo), x(r.hi), r.n, x(r.was?.value), x(r.was?.lo), x(r.was?.hi), r.change ? MARK[r.change] : null, r.inside, r.part, r.partThen];
  while (out.at(-1) == null) out.pop();
  return out;
}
export function unpack(p: Packed): Found {
  const [name, value, area, lo, hi, n, was, wasLo, wasHi, mark] = p as [string, number, string | null, ...(number | null)[]];
  const [inside, part, partThen] = [10, 11, 12].map((i) => (p[i] as string | undefined) ?? null);
  return {
    name, value, area: area ?? null, lo: lo ?? null, hi: hi ?? null, n: n ?? null, inside, part, partThen,
    was: was == null ? null : { value: was, lo: wasLo ?? null, hi: wasHi ?? null },
    change: unmark(mark),
  };
}
/** The whole country, in the same way. */
export function packNation(w: Nation, decimals: number): Packed {
  const x = (v: number | null | undefined) => (v == null ? null : asPrinted(v, decimals));
  const out: Packed = [w.value, x(w.lo), x(w.hi), x(w.was?.value), x(w.was?.lo), x(w.was?.hi), w.change ? MARK[w.change] : null];
  while (out.at(-1) == null) out.pop();
  return out;
}
export function unpackNation(p: Packed): Nation {
  const [value, lo, hi, was, wasLo, wasHi, mark] = p as (number | null)[];
  return { value: value!, lo: lo ?? null, hi: hi ?? null, was: was == null ? null : { value: was, lo: wasLo ?? null, hi: wasHi ?? null }, change: unmark(mark) };
}
