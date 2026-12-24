/**
 * Places in a ranking, changes between two years, and the words for both.
 *
 * Used by the country profiles, the printed briefs, the health targets and the plain
 * sentences. No data in here, so the tests can run it (tests/places.test.mjs). What each
 * rule assumes is in src/lib/methods.ts, under `verdict`, `ranks` and `targets`.
 */
import { Z, drawFromRange, normal, quantileSorted, rng, type Ranged } from './stats.ts';
import { DOUBT, MARGIN, type Figure, type Good, type Verdict } from './judge.ts';
import { limitOf, limitText, sayLimit } from './atmost.ts';
import { withSign, afterSign, spoken } from './spoken.ts';
import { projectedAside, yearText } from './projected.ts';
import { enough } from './say.ts';
import { fmtNum } from './format.ts';

// ------------------------------------------------------------------ Places

export interface Place {
  /** 1 is the best placed. Countries with the same figure share a place. */
  rank: number;
  of: number;
  /** How many countries hold this place, this one included. */
  sharing: number;
  /** The places it could hold, once WHO's ranges are allowed for. Left out when no figure of the measure has a range. */
  lo?: number;
  hi?: number;
}

/**
 * Every country's place, and the range of places it could hold.
 *
 * The same method as rankRanges() in stats.ts, draw for draw, with one difference: countries
 * with the same figure share a place, in the published figures and in every simulated ranking.
 * Pass no level when the measure has no published ranges, and the places come alone.
 */
export function sharedPlaces(items: Ranged[], best: 'low' | 'high', level?: number, seed = 1, runs = 1000): Map<string, Place> {
  const dir = best === 'low' ? 1 : -1;
  const n = items.length;
  const out = new Map<string, Place>();
  for (const it of items) {
    let ahead = 0, same = 0;
    for (const x of items) {
      if (x.value === it.value) same++;
      else if (dir * (x.value - it.value) < 0) ahead++;
    }
    out.set(it.id, { rank: ahead + 1, of: n, sharing: same });
  }
  if (level == null || !items.some((it) => it.lo != null && it.hi != null)) return out;
  const r = rng(seed);
  const taken = items.map(() => new Uint16Array(runs));
  const draw = new Float64Array(n);
  const order = Array.from({ length: n }, (_, i) => i);
  for (let k = 0; k < runs; k++) {
    for (let i = 0; i < n; i++) {
      const it = items[i];
      draw[i] = it.lo != null && it.hi != null ? drawFromRange(r, it.value, it.lo, it.hi, level) : it.value;
    }
    order.sort((a, b) => dir * (draw[a] - draw[b]) || a - b);
    for (let p = 0; p < n; p++) taken[order[p]][k] = p && draw[order[p]] === draw[order[p - 1]] ? taken[order[p - 1]][k] : p + 1;
  }
  items.forEach((it, i) => {
    const s = Array.from(taken[i]).sort((a, b) => a - b);
    const place = out.get(it.id)!;
    // The published place always belongs to its own range.
    place.lo = Math.min(place.rank, Math.round(quantileSorted(s, 0.05)));
    place.hi = Math.max(place.rank, Math.round(quantileSorted(s, 0.95)));
  });
  return out;
}

export const ordinal = (n: number): string => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;

/** "could be 8th to 17th", or nothing when the place is certain or the measure has no ranges. */
export const spanText = (p: Place): string => (p.lo == null || p.hi == null || p.lo === p.hi ? '' : `could be ${ordinal(p.lo)} to ${ordinal(p.hi)}`);
const aside = (p: Place): string => [p.sharing > 1 ? `shared by ${p.sharing}` : '', spanText(p)].filter(Boolean).join(', ');
/** "12th of 54 (could be 8th to 17th)", "1st of 49 (shared by 3)", "3rd of 54". */
export const placeText = (p: Place): string => `${ordinal(p.rank)} of ${p.of}${aside(p) ? ` (${aside(p)})` : ''}`;
/**
 * From 0, the best place, to 1, the last. Lets a measure with 44 countries stand beside one with 54.
 * Countries that share a place count as standing in the middle of it, so a first place shared by 14
 * does not go before a second place held alone.
 */
export const shareOf = (p: Place): number => (p.of > 1 ? (p.rank - 1 + (p.sharing - 1) / 2) / (p.of - 1) : 0);
/** The order in which chosen places are told, by the number a reader sees: "1st of 50 (shared by 14)" comes before "4th of 54". */
export const byRank = (a: Place, b: Place): number => a.rank / a.of - b.rank / b.of || shareOf(a) - shareOf(b);

// ------------------------------------------------------------------ Words for a comparison

export type Tone = 'good' | 'bad' | 'same';
/** The words beside a figure. "Too close to call" always comes from WHO's range, "About the same" from the 5% margin. */
export const verdictWord = (v: Verdict | null): string =>
  !v || v.is === 'unrated' ? '' : v.is === 'better' ? 'Better' : v.is === 'worse' ? 'Worse' : v.by === 'range' ? 'Too close to call' : 'About the same';
export const verdictTone = (v: Verdict | null): Tone | null => (!v || v.is === 'unrated' ? null : v.is === 'better' ? 'good' : v.is === 'worse' ? 'bad' : 'same');

// ------------------------------------------------------------------ Two years of one country

/**
 * How far the errors of two years of one country's series are taken to move together: 0 not at
 * all, 1 completely. WHO builds both years from the same surveys and the same model, so a figure
 * that is too high in 2015 is probably too high in 2025 as well. We could measure it once: when WHO
 * revised its malaria series in December 2026, its corrections to a country's 2015 and 2024 figures
 * went together, with a correlation of 0.9, or 0.6 on their places (31 countries; the same for
 * malaria deaths, 35 countries). We take a value between the two for every measure. With 0 the site
 * would call a cut of one third "too close to call" in 40 countries, most of which have not made a
 * tenth of it.
 */
export const SHARED = 0.7;

const ranged = (f: Figure): f is { value: number; lo: number; hi: number } => f.lo != null && f.hi != null;
const at = (f: { value: number; lo: number; hi: number }, z: number, level: number) =>
  Math.max(0, z < 0 ? f.value + (z * (f.value - f.lo)) / Z[level] : f.value + (z * (f.hi - f.value)) / Z[level]);

/** The share of believable pairs, one value for each year, that pass a test. NaN when either year has no range. */
export function shareOfPairs(first: Figure, now: Figure, level: number, test: (first: number, now: number) => boolean, seed = 1, shared = SHARED, runs = 2000): number {
  if (!ranged(first) || !ranged(now)) return NaN;
  const r = rng(seed);
  const both = Math.sqrt(shared), own = Math.sqrt(1 - shared);
  let n = 0;
  for (let k = 0; k < runs; k++) {
    const common = normal(r);
    if (test(at(first, both * common + own * normal(r), level), at(now, both * common + own * normal(r), level))) n++;
  }
  return n / runs;
}

/** The share by which a figure has fallen since a first year: 0.31 is 31% lower, -0.12 is 12% higher. */
export const fallOf = (first: number, now: number): number => (first - now) / first;
/** At least this much, when the last binary digits of two shares may differ: a fall from 10 to 1 is a fall of 90%. */
export const reaches = (share: number, wanted: number): boolean => share >= wanted - 1e-9;
/** Has a figure been cut by this share since the first year, or do WHO's ranges leave more than 1 chance in 10 of the other answer? */
export function cutInDoubt(first: Figure, now: Figure, cut: number, level: number, seed = 1): boolean {
  if (!(first.value > 0)) return false;
  const made = reaches(fallOf(first.value, now.value), cut);
  const other = shareOfPairs(first, now, level, (a, b) => (b <= a * (1 - cut)) !== made, seed);
  return other > DOUBT;
}

export type Change = 'better' | 'worse' | 'same' | 'close' | 'limit';
/**
 * Has a measure moved between two years? Less than 5% is little change. More is called better or
 * worse when at least 9 in 10 believable pairs moved the same way; without ranges, on the figures alone.
 * WHO gives some figures only as a limit: between "<0.1" and "<0.1" anything may have happened. From 0.4 to "<0.1" is
 * a fall, whatever the true figure is.
 */
export function changeOver(first: Figure, now: Figure, good: Exclude<Good, 'neutral'>, level: number, seed = 1): Change {
  const limits = [first, now].filter((x) => limitOf(x.value)).length;
  if (limits === 2) return 'limit';
  const gap = now.value - first.value;
  // From "<0.1" to a plain 0.1: it may have risen a little or a lot, and nobody can say.
  if (limits && Math.abs(gap) <= MARGIN * Math.abs(first.value)) return 'limit';
  if (Math.abs(gap) <= MARGIN * Math.abs(first.value)) return 'same';
  const sure = shareOfPairs(first, now, level, (a, b) => (gap > 0 ? b > a : b < a), seed);
  if (sure < 1 - DOUBT) return 'close';
  return gap > 0 === (good === 'high') ? 'better' : 'worse';
}
export const changeWord: Record<Change, string> = { better: 'Improved', worse: 'Got worse', same: 'Little change', close: 'Too close to call', limit: 'Change not known' };
export const changeTone: Record<Change, Tone> = { better: 'good', worse: 'bad', same: 'same', close: 'same', limit: 'same' };

// ------------------------------------------------------------------ Figures as they are printed

/**
 * How the figures of one measure are put in order when WHO gives some of them only as a limit
 * (see atmost.ts). "<0.1" and "<0.01" cannot be told apart, and nothing below 0.1 can be placed against them, so all
 * of these share a place. A plain 0.1 comes after them. ">98" does the same at the other end.
 * Returns the value to rank by.
 */
export function ordering(values: number[]): (v: number) => number {
  const ends = (over: boolean) => values.filter((v) => { const is = limitOf(v); return is != null && (is === 'over') === over; });
  const low = Math.max(-Infinity, ...ends(false)), high = Math.min(Infinity, ...ends(true));
  return (v) => Math.min(Math.max(v, low), high);
}

const plain = (v: number, d: number) => fmtNum(v, d);
/**
 * A figure at its usual precision, for tables and labels. A limit is said as WHO says it ("under 0.1",
 * "under 500", "over 98%"), and a figure above zero is never nought: 0.03, not 0.0, and "<0.01" below that. `sign`
 * is what stands right behind the number, such as %.
 */
export function figureText(value: number | null | undefined, decimals: number, sign = ''): string {
  if (value == null || Number.isNaN(value)) return 'No figure';
  if (limitOf(value)) return limitText(value, sign);
  // Under 1, whole numbers would hide the difference: 0.69 cases for every 1,000 people is not 1, and 0.12 is not 0.
  if (value > 0 && value < 1 && !decimals) return `${value < 0.005 ? '<0.01' : plain(value, 2).replace(/\.?0+$/, '')}${sign}`;
  const d = enough(value, decimals);
  if (value > 0 && Number(value.toFixed(d)) === 0) return `<${plain(10 ** -d, d)}${sign}`;
  return `${plain(value, d)}${sign}`;
}
/**
 * A figure inside a sentence about a target. Small ones keep enough decimals to be told apart, so
 * 0.12 is never 0, and none carries more than WHO publishes: 16.6 and 0.4, not 16.60 and 0.40.
 */
export function exactText(value: number, decimals = 0): string {
  const d = value === 0 ? 0 : value < 1 ? Math.max(decimals, 2) : value < 10 ? 1 : Math.min(decimals, 1);
  const text = plain(value, d);
  if (value > 0 && Number(value.toFixed(d)) === 0) return `less than ${plain(10 ** -d, d)}`;
  return value < 1 || !decimals ? text.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '') : text;
}
/** The number of a sentence with the sign that belongs to it: "44%", "under 0.1", "over 98%". */
export const signedText = (key: string, value: number, decimals = 0): string => sayLimit(value, withSign(key, exactText(value, decimals)));
/** The same with its unit: "44% of one-year-olds", "under 0.1 per 1,000 people without HIV", "over 98% of people living with HIV". */
export const measuredText = (key: string, value: number, decimals = 0): string => `${signedText(key, value, decimals)}${afterSign(key)}`;
/** A measure in a sentence about a country’s places, with the year of its figure: "high blood pressure in 2019". */
export const datedMeasure = (key: string, year: number, survey: number | null): string => `${spoken(key)} in ${year}${projectedAside(survey)}`;
/**
 * The small line under a figure in the printed brief: "2019. African median 37.3. 47th of 54 (could be 20th to 54th)". The year
 * comes first, so that nobody takes a figure of 2019 for one of today. `more` is a sentence about this country's figure.
 */
export const underText = (year: number, survey: number | null, median: string, place: Place, more = ''): string =>
  [yearText(year, survey), more, `African median ${median}`, placeText(place)].filter(Boolean).join('. ');
