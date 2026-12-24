/**
 * Figures that are only a limit, such as WHO's "<0.1".
 *
 * For a few very small and very large numbers WHO and UNAIDS print "<100", "<0.1" or ">98" in place of a figure. The
 * number that comes with that text has lost the sign, and the same number also stands for figures that have none: HIV
 * prevalence in 2025 is "<0.1" in Algeria and a plain 0.1 in Libya. So the sign of every single row is kept
 * (scripts/lib/parse.mjs). Until 24 December 2026 a list of numbers decided it here, and we wrote "0.1 or less" for both.
 *
 * On its way through the pages a figure is only a number. So the sign travels inside it, as a hair: 0.1 with "<" is
 * 0.0999999999999. It prints with the same digits, stands just below a plain 0.1 in a list, and the middle of two such
 * figures is a limit too. The files for download never hold such a number. They have WHO's own, and its sign beside it.
 *
 * No data in here. Tested in tests/atmost.test.mjs.
 */
export type Limit = 'under' | 'over';
const HAIR = 2 ** -40;
/** WHO's limits are round numbers. No figure with more digits lies this close to one by chance. */
const round = (v: number): number => Number(v.toPrecision(4));

/** A figure with the sign that WHO prints in front of it: '<', '>' or ''. One that has its sign already stays as it is. */
export const signed = (v: number, sign = ''): number => (!sign || limitOf(v) ? v : v * (sign === '<' ? 1 - HAIR : 1 + HAIR));
/** "under" when WHO gives only an upper limit here, "over" for a lower one. Nothing for a plain figure. */
export function limitOf(v: number): Limit | undefined {
  const off = v / round(v) - 1;
  return Math.abs(off) > HAIR / 4 && Math.abs(off) < HAIR * 2 ? (off < 0 ? 'under' : 'over') : undefined;
}
/** The number without its sign, for a sum or for a place that prints every digit. */
export const bare = (v: number): number => (limitOf(v) ? round(v) : v);
/** "under 0.1", "over 98%". `text` is the figure as the page prints it. */
export const sayLimit = (v: number, text: string): string => (limitOf(v) ? `${limitOf(v)} ${text}` : text);
/** A limit with as many digits as WHO gives it, and no more: "under 0.1", "over 98%", "under 1,000". `mark` stands right behind the number. */
export const limitText = (v: number, mark = ''): string => sayLimit(v, `${bare(v).toLocaleString('en-GB', { maximumFractionDigits: 4 })}${mark}`);
