/**
 * Numbers and lists as people say them in a sentence: "2.6 million", "less than 0.1", "12th", "Kenya, Mali and Chad".
 *
 * No data in here, so pages, browser scripts and tests can all use it. Tested in tests/say.test.mjs.
 */
const en = (v: number, d = 0): string => v.toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d });
/** No ".0" at the end of a number in a sentence. */
const trim = (s: string): string => s.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');

/**
 * A number of people, cases or deaths: "2.6 million", "619,000", "1,253".
 * An estimate is rounded to three figures, because its last digits mean nothing. A real count is given in full up to a million.
 */
export function amount(v: number, estimate = false): string {
  const a = Math.abs(v);
  if (a >= 999_500_000) return `${trim(en(v / 1e9, 2))} billion`;
  if (a >= 999_500) return `${trim(en(v / 1e6, a >= 99_950_000 ? 0 : 1))} million`;
  return en(estimate && a >= 1000 ? Number(v.toPrecision(3)) : Math.round(v));
}

/** Rounded exactly as it is printed, so that a difference worked out from two printed figures is right. */
export const rounded = (v: number, decimals = 0): number => Number(v.toLocaleString('en-US', { maximumFractionDigits: decimals, useGrouping: false }));
/** Too small to show at this many decimals, although it is more than nothing. */
export const tiny = (v: number, decimals: number): boolean => v > 0 && v < 1 && rounded(v, decimals) === 0;
/** Enough decimals to tell a small figure from nothing: two below 1, one below 10. The rule of targets.ts. */
export const fine = (v: number, decimals = 0): number => (v === 0 ? decimals : Math.max(decimals, v < 1 ? 2 : v < 10 ? 1 : 0));
/** One figure in a sentence. Nothing at all is "0". A figure too small to show is "less than 0.1", never "0.0". */
export function figure(v: number, decimals = 0): string {
  if (v === 0) return '0';
  return tiny(v, decimals) ? `less than ${en(10 ** -decimals, decimals)}` : trim(en(v, decimals));
}
/** The same for a table, a map label or a list. It keeps at least `least` decimals, so that figures line up. */
export function cell(v: number, decimals = 0, least = decimals): string {
  if (v === 0) return '0';
  return tiny(v, decimals) ? `<${en(10 ** -decimals, decimals)}` : v.toLocaleString('en-GB', { minimumFractionDigits: Math.min(least, decimals), maximumFractionDigits: decimals });
}

export { ordinal, listed } from './format.ts';
/** "a" or "an" before a number: "an 8% chance", "an 11% chance", "a 110% rise". */
export const article = (v: string): string => (/^(8|11(?!\d)|18(?!\d))/.test(v) ? 'an' : 'a');
/**
 * Fills in a sentence: {v} takes the value of `v`, {case|cases} takes its first word when `v` reads "1", and {a} is "a" or
 * "an", whichever `v` needs. "there {was|were} {v} new {infection|infections}" becomes "there were 0.3 new infections".
 */
export const fill = (text: string, parts: Record<string, string>): string =>
  text.replace(/\{([^{}|]*)\|([^{}|]*)\}/g, (_, one, many) => (parts.v === '1' ? one : many)).replace(/\{(\w+)\}/g, (all, k) => parts[k] ?? (k === 'a' ? article(parts.v ?? '') : all));
