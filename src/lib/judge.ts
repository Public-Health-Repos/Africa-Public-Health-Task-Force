/**
 * The rules behind every "better", "worse", "met" and "too close to call" on the site.
 *
 * One set of rules for the data explorer, the country profiles, the printed briefs and
 * the health targets, so that two pages can never disagree about one figure. No data and
 * no page code in here: the same functions run in the build, in the browser and in the
 * tests (tests/judge.test.mjs). What each rule assumes is in src/lib/methods.ts.
 */
import { Z, drawFromRange, rng } from './stats.ts';

export interface Figure { value: number; lo?: number | null; hi?: number | null }
/** Which end is good. 'neutral' measures, such as HIV prevalence, are never called better or worse. */
export type Good = 'low' | 'high' | 'neutral';

const ranged = (f: Figure): f is { value: number; lo: number; hi: number } => f.lo != null && f.hi != null;

/** How far from the African median a figure without a range has to be before we call it different. */
export const MARGIN = 0.05;

export interface Verdict {
  /** 'close' means too close to call when it comes from a range, and similar when it comes from the 5% margin. */
  is: 'better' | 'worse' | 'close' | 'unrated';
  /** Above or below the middle, whatever that means for health. */
  side: 'above' | 'below' | 'same';
  by: 'range' | 'margin';
}
/** Is a country doing better than the middle African country? */
export function verdict(f: Figure, middle: number, good: Good): Verdict {
  const by = ranged(f) ? 'range' : 'margin';
  const side = ranged(f)
    ? f.lo > middle ? 'above' : f.hi < middle ? 'below' : 'same'
    : Math.abs(f.value - middle) <= MARGIN * Math.abs(middle) ? 'same' : f.value > middle ? 'above' : 'below';
  if (good === 'neutral') return { is: 'unrated', side, by };
  if (side === 'same') return { is: 'close', side, by };
  return { is: (side === 'above') === (good === 'high') ? 'better' : 'worse', side, by };
}

/** The share of believable values that would change an answer before we call it too close to call. */
export const DOUBT = 0.1;
/**
 * Is a figure on one side of a line, or too close to call? True when more than 1 in 10 of the values
 * WHO's range allows lie on the other side. Exact: with half the values on each side of the figure,
 * 1 in 10 lie beyond 1.28 standard widths, and the width follows from the range and its level.
 */
export function tooClose(f: Figure, line: number, level: number): boolean {
  if (!ranged(f)) return false;
  const gap = Math.abs(line - f.value);
  const width = line >= f.value ? f.hi - f.value : f.value - f.lo;
  if (width <= 0) return false;
  return (gap * Z[level]) / width < Z[80];
}
/**
 * The same question for a cut since a first year, where both ends are uncertain. The two years are drawn
 * separately, which overstates the doubt a little, because their errors usually point the same way.
 */
export function cutTooClose(first: Figure, now: Figure, cut: number, level: number, seed = 1, runs = 2000): boolean {
  if (!ranged(first) || !ranged(now) || first.value <= 0) return false;
  const met = now.value <= first.value * (1 - cut);
  const r = rng(seed);
  let other = 0;
  for (let k = 0; k < runs; k++) {
    const a = drawFromRange(r, first.value, first.lo, first.hi, level);
    const b = drawFromRange(r, now.value, now.lo, now.hi, level);
    if ((b <= a * (1 - cut)) !== met) other++;
  }
  return other / runs > DOUBT;
}

/** Every item that shares the lowest or the highest value, so that a tie is never reported as one winner. */
export function extremes<T>(items: T[], of: (t: T) => number, end: 'low' | 'high'): T[] {
  if (!items.length) return [];
  const best = items.reduce((m, t) => (end === 'low' ? Math.min(m, of(t)) : Math.max(m, of(t))), end === 'low' ? Infinity : -Infinity);
  return items.filter((t) => of(t) === best);
}
