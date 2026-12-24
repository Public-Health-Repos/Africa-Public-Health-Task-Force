/**
 * How the files and the page at /data/ write a small figure, and one that is only a limit, such as WHO's "<100".
 *
 * A file holds WHO's own number and, beside it, a word for the sign that WHO prints in front of it. The signs come row by
 * row with the figures (scripts/lib/parse.mjs). On the pages a sign travels inside the number (atmost.ts).
 * No data in here. Tested in tests/opendata.test.mjs and tests/datacard.test.mjs.
 */
import { limitOf } from './atmost.ts';
import { rounded } from './figures.ts';

/** The sign WHO prints in front of a number: "<100", ">98", or none. An Excel cell shows it and holds the plain number. */
export type Sign = '' | '<' | '>';
/** What stands in the columns value_is, low_is and high_is. The number alone would say something else than WHO does. */
export const inWords = (sign?: string | null): 'less than' | 'more than' | null => (sign === '<' ? 'less than' : sign === '>' ? 'more than' : null);
/** The sign of a figure as the pages hold it. */
export const signOf = (v?: number | null): Sign => (v == null ? '' : { under: '<', over: '>', no: '' }[limitOf(v) ?? 'no'] as Sign);

/**
 * How many decimals a figure is shown with. A small one keeps enough of them to be told apart from nought: 0.12, not 0.
 * It never gets a nought at its end for that, or 0.6 would look more exact than its publisher says it is. What WHO prints as "0.0" stays that.
 */
export function places(v: number, decimals: number): number {
  const size = Math.abs(rounded(v, 2)), has = String(size).split('.')[1]?.length ?? 0;
  return Math.max(decimals, Math.min(has, size < 1 ? 2 : size < 10 ? 1 : 0));
}
/** A figure we worked out ourselves, rounded for a file. A small one keeps its first two digits, or 0.034 would be written as 0. */
export function trim(v: number, decimals: number): number {
  const size = Math.abs(v);
  return +v.toFixed(size > 0 && size < 1 ? Math.max(decimals, 1 - Math.floor(Math.log10(size))) : decimals);
}
/**
 * Whether a reading against a target has to stay open, because WHO gives only a limit ("<0.1") for one of its figures.
 * The figures are the ones the pages use, with their signs in them.
 * The true newest figure may lie further towards the goal than its limit. So "met" is certain, and anything else is not.
 * The true first figure may be lower than its limit, and the fall smaller. So "not met" is certain, and "met" is not.
 * When both are limits nothing can be said. A reading that is not rated at all stays as it is.
 */
export function leavesOpen(r: { status: string; value?: number | null; base?: number | null }): boolean {
  if (r.status === 'none') return false;
  const newest = signOf(r.value) !== '', first = signOf(r.base) !== '';
  return (newest && first) || (r.status === 'met' ? first : newest);
}
/** A chance out of 100, as the pages give it: a whole number, never below 5 or above 95, because the method is not that sure of anything. */
export function chanceOf(p: number): { value: number; is: 'less than' | 'more than' | null } {
  const n = Math.round(p * 100);
  return n < 5 ? { value: 5, is: 'less than' } : n > 95 ? { value: 95, is: 'more than' } : { value: n, is: null };
}
