/**
 * Colour classes for maps. One rule for every map on the site, in the build and in the browser.
 * No data in here, so scripts can load it cheaply. Tested in tests/breaks.test.mjs.
 *
 * A figure that is only a limit, such as WHO's "<0.1", is a hair smaller than a plain 0.1 (atmost.ts). So it falls below
 * an edge at 0.1, as it should.
 */
import { bare, limitOf, limitText } from './atmost.ts';

/** Which of the five steps of a ramp to use when there are fewer classes: always as far apart as possible. */
export const SPREAD: Record<number, number[]> = { 1: [3], 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5] };

export interface Classes {
  /** Lower edge of every class but the first. */
  breaks: number[];
  /** Many countries share the lowest value (usually zero cases), so it has a class of its own. */
  floor: boolean;
  /** Whole numbers only, so that a class can be written "20 to 199" with no doubt about where 200 belongs. */
  whole: boolean;
  min: number;
  max: number;
  /** Ramp step (1 to 5) for a value. */
  step: (v: number) => number;
}
const near = (v: number) => Number(v.toPrecision(2));
/** The closest of 1, 2, 5, 10, 20, 50, 100 … on a scale of powers of ten. */
const round125 = (v: number) => {
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 5, 10].map((m) => m * p).reduce((best, x) => (Math.abs(Math.log(x / v)) < Math.abs(Math.log(best / v)) ? x : best));
};

/**
 * Five classes that hold about the same number of countries.
 *
 * Zero is a finding of its own, so it gets its own class when more than 3 in 10 countries share the lowest value, or,
 * for counts, as soon as two countries report none.
 * `counts` marks numbers of people or cases. When they are spread over more than three powers of ten, the classes are
 * even steps on that scale, at round numbers: with equal groups the country with 15,000 cases would have the colour of
 * the one with 300.
 */
export function classes(values: number[], counts = false): Classes {
  const s = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  const min = s[0] ?? 0;
  const max = s.at(-1) ?? 0;
  const lowest = s.filter((v) => v === min).length;
  const floor = max > min && (lowest > s.length * 0.3 || (counts && min === 0 && lowest >= 2));
  const pool = floor ? s.filter((v) => v > min) : s;
  let raw: number[] = [];
  if (pool.length) {
    const q = (f: number) => pool[Math.min(pool.length - 1, Math.floor(f * pool.length))];
    const parts = floor ? 4 : 5;
    const low = pool.find((v) => v > 0) ?? 0;
    if (counts && low > 0 && max / low > 1000) {
      const from = Math.log10(Math.max(1, q(0.05)));
      raw = Array.from({ length: parts - 1 }, (_, k) => round125(10 ** (from + ((Math.log10(max) - from) * (k + 1)) / parts)));
    } else raw = Array.from({ length: parts - 1 }, (_, k) => near(q((k + 1) / parts)));
    if (floor) raw.unshift(counts && min === 0 ? 1 : bare(pool[0]));
  }
  // No class without a country in it.
  const breaks = [...new Set(raw)].filter((b) => b > min && b <= max).sort((a, b) => a - b).reduce<number[]>((kept, b) => (s.some((v) => v < b && v >= (kept.at(-1) ?? -Infinity)) ? [...kept, b] : [...kept.slice(0, -1), b]), []);
  const spread = SPREAD[breaks.length + 1];
  return { breaks, floor, whole: counts && breaks.every((b) => b % 1 === 0), min, max, step: (v) => spread[breaks.filter((b) => v >= b).length] };
}
/** The words of the key, one per class. */
export function keyLabels(c: Classes, fmt: (v: number, decimals: number) => string): string[] {
  // The one value that a whole class shares.
  const one = (d: number) => (limitOf(c.min) ? limitText(c.min) : fmt(c.min, d));
  if (!c.breaks.length) return [one(c.min % 1 ? 1 : 0)];
  const d = c.breaks.some((x) => Math.abs(x * 10 - Math.round(x * 10)) > 1e-9) ? 2 : c.breaks.some((x) => x % 1) ? 1 : 0;
  const span = (x: number, next: number) => (c.whole ? (next - 1 <= x ? fmt(x, 0) : `${fmt(x, 0)} to ${fmt(next - 1, 0)}`) : `${fmt(x, d)} to ${fmt(next, d)}`);
  return [c.floor ? one(d) : `under ${fmt(c.breaks[0], d)}`, ...c.breaks.slice(0, -1).map((x, i) => span(x, c.breaks[i + 1])), `${fmt(c.breaks.at(-1)!, d)} or more`]
    // A figure too small for two decimals is not written as if it were nothing.
    .map((l) => l.replace(/^0\.0+$/, '0').replace(/^0\.0+ to /, 'up to '));
}
/** The ramp step of each class, in the order of `keyLabels`. */
export const keySteps = (c: Classes): number[] => SPREAD[c.breaks.length + 1];
