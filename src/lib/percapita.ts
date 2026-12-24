/**
 * Cases and deaths for every 100,000 people, so that a country does not look worst because it is large.
 * No data and no page code in here: used by the build, by browser scripts and by tests/percapita.test.mjs.
 */
import { exact } from './chartwords.ts';

/** The words of the switch, the same on every page that has it. */
export const NUMBER = 'Number';
export const PER_PEOPLE = 'Per 100,000 people';

export type Points = [number, number][];

/** null when the population of that year is not known: a rate is never worked out from another year's. */
export const per100k = (n: number, people: number | null | undefined): number | null => (people && people > 0 ? (n * 100_000) / people : null);

/** Decimals that suit the size of a rate: two below 1, one below 100, none above. */
export const rateDecimals = (v: number): number => (v === 0 || v >= 100 ? 0 : v >= 1 ? 1 : v >= 0.01 ? 2 : v >= 0.001 ? 3 : 4);
/** A rate in a column or a read-out: "214", "8.0", "0.04", "under 0.01", "0". */
export const sayRate = (v: number): string => exact(v, rateDecimals(v), true);
/** The same in a sentence, without a zero at the end: "8". */
export const rateText = (v: number): string => exact(v, rateDecimals(v));

/** A country's counts, year by year, as rates. Years without a population are left out. */
export function rateSeries(counts: Points, people: Points | undefined): Points {
  const of = new Map(people ?? []);
  return counts.flatMap(([y, v]) => {
    const r = per100k(v, of.get(y));
    return r == null ? [] : [[y, r] as [number, number]];
  });
}

/**
 * Several countries taken together in one year: every case divided by everyone who lives in the
 * countries that have a figure. A country without a figure is left out of both, so it cannot pull the rate down.
 */
export function together(items: { n: number; people: number | null | undefined }[]): { n: number; people: number; rate: number | null } {
  const known = items.filter((x) => x.people != null && x.people > 0);
  const n = known.reduce((t, x) => t + x.n, 0);
  const people = known.reduce((t, x) => t + x.people!, 0);
  return { n, people, rate: per100k(n, people) };
}
