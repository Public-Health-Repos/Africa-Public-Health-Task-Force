/**
 * How the files and the page at /data/ write a small figure, and one that is only a limit, such as WHO's "<100".
 *
 * Which figures are limits is decided in atmost.ts alone. Here are only the words: for a column of a CSV file,
 * for a cell of an Excel file, for JSON and for the screen. No data in here. Tested in tests/opendata.test.mjs
 * and tests/datacard.test.mjs.
 */
import { limitOf, sayLimit } from './atmost.ts';

type Figure = number | null | undefined;
/**
 * How many decimals a figure is shown with. A small one keeps enough of them to be told apart from nought: 0.12, not 0.
 * It never gets more than it has, or 0.6 would look more exact than its publisher says it is.
 */
export function places(v: number, decimals: number): number {
  const size = Math.abs(v);
  const has = String(Number(size.toFixed(4))).split('.')[1]?.length ?? 0;
  return Math.max(decimals, Math.min(has, size < 1 ? 2 : size < 10 ? 1 : 0));
}
/** A figure we worked out ourselves, rounded for a file. A small one keeps its first two digits, or 0.034 would be written as 0. */
export function trim(v: number, decimals: number): number {
  const size = Math.abs(v);
  return +v.toFixed(size > 0 && size < 1 ? Math.max(decimals, 1 - Math.floor(Math.log10(size))) : decimals);
}
const of = (key: string, v: Figure) => (v == null ? undefined : limitOf(key, v));

/** What stands in the column value_is. The number alone would say something else than WHO does. */
export function valueIs(key: string, v: Figure): 'less than' | 'more than' | 'this or less' | null {
  const is = of(key, v);
  return is === 'under' ? 'less than' : is === 'over' ? 'more than' : is ? 'this or less' : null;
}
/** The same for an end of a range. In a few rows WHO means exactly 500 or exactly 98 there, so these words are true either way. */
export function endIs(key: string, v: Figure): 'this or less' | 'this or more' | null {
  const is = of(key, v);
  return is === 'over' ? 'this or more' : is ? 'this or less' : null;
}
/** The sign in front of the number in an Excel cell. The cell itself keeps the plain number. */
export type Sign = '' | '<' | '>' | '≤' | '≥';
export const valueSign = (key: string, v: Figure): Sign => ({ under: '<', over: '>', 'or less': '≤', no: '' } as const)[of(key, v) ?? 'no'];
export const endSign = (key: string, v: Figure): Sign => ({ under: '≤', over: '≥', 'or less': '≤', no: '' } as const)[of(key, v) ?? 'no'];

/** In a JSON file a figure is a bare number, so the file says which numbers in it are only limits. */
export function limitFields(key: string, values: Iterable<number>): { atMost?: number[]; atLeast?: number[] } {
  const found = [...new Set(values)].filter((v) => limitOf(key, v)).sort((a, b) => a - b);
  const [most, least] = [found.filter((v) => limitOf(key, v) !== 'over'), found.filter((v) => limitOf(key, v) === 'over')];
  return { ...(most.length && { atMost: most }), ...(least.length && { atLeast: least }) };
}
/** The end of a range on screen: "under 500", "98 or more". `text` is the figure as the page prints it. */
export const sayEnd = (key: string, v: number, text: string): string => (of(key, v) === 'over' ? `${text} or more` : sayLimit(key, v, text));
/**
 * Whether a reading against a target has to stay open, because WHO gives only a limit ("0.1 or less") for one of its figures.
 * The true newest figure may lie further towards the goal than its limit. So "met" is certain, and anything else is not.
 * The true first figure may be lower than its limit, and the fall smaller. So "not met" is certain, and "met" is not.
 * When both are limits nothing can be said. A reading that is not rated at all stays as it is.
 */
export function leavesOpen(key: string, r: { status: string; value?: number; base?: number }): boolean {
  if (r.status === 'none') return false;
  const newest = Boolean(valueIs(key, r.value)), first = Boolean(valueIs(key, r.base));
  return (newest && first) || (r.status === 'met' ? first : newest);
}
/** A chance out of 100, as the pages give it: a whole number, never below 5 or above 95, because the method is not that sure of anything. */
export function chanceOf(p: number): { value: number; is: 'less than' | 'more than' | null } {
  const n = Math.round(p * 100);
  return n < 5 ? { value: 5, is: 'less than' } : n > 95 ? { value: 95, is: 'more than' } : { value: n, is: null };
}
