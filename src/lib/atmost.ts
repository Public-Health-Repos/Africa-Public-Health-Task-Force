/**
 * Figures that are only a limit.
 *
 * For very small numbers WHO and UNAIDS write "<100", "<0.1" or ">98" in place of a figure. The data file
 * keeps the number without its sign, so "fewer than 100 deaths" looks like exactly 100, and a rate worked
 * out from it can be many times too high for a small country. These are the values that carry a sign. They
 * were checked against the text WHO publishes for all African countries from 2000 to 2025: 100, 200 and 500
 * deaths and 98% on treatment always have one, and 0.1 has one in most rows.
 *
 * No data in here. Tested in tests/atmost.test.mjs.
 */
export type Limit = 'under' | 'over' | 'or less';
const LIMITS: Record<string, [number, Limit][]> = {
  hiv_deaths: [[100, 'under'], [200, 'under'], [500, 'under']],
  hiv_incidence: [[0.01, 'under'], [0.1, 'or less']],
  hiv_prevalence: [[0.1, 'or less']],
  art_coverage: [[98, 'over']],
};

/** What stands in front of (or behind) this figure in WHO's own text, if anything does. */
export const limitOf = (key: string, v: number): Limit | undefined => LIMITS[key]?.find(([x]) => x === v)?.[1];

/** "under 100", "0.1% or less", "over 98%". `text` is the figure as the page prints it. */
export function sayLimit(key: string, v: number, text: string): string {
  const is = limitOf(key, v);
  return !is ? text : is === 'or less' ? `${text} or less` : `${is} ${text}`;
}
/** The same at one end of WHO's range: "73% to 98% or more". */
export const sayEnd = (key: string, v: number, text: string): string => (limitOf(key, v) ? `${text} or ${limitOf(key, v) === 'over' ? 'more' : 'less'}` : text);
