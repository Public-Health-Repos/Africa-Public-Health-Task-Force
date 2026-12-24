/**
 * What happens to a source's figure between its own file and our page: nothing, until the page prints it.
 *
 * The figures stand in src/data/generated/ exactly as WHO and the World Bank give them, to the last digit, and the files
 * for download hand them on like that. A page rounds each figure once, when it prints it. Until 24 December 2026 we
 * rounded them first to two decimals and then again on the page. Obesity in Ghana, 14.546162 at WHO, became 14.55 and
 * then 14.6, although it is 14.5.
 *
 * No data in here. Tested in tests/figures.test.mjs. Used by the pages, by their scripts in the browser and by scripts/.
 */
import { limitOf, signed } from './atmost.ts';

const DIGITS = Array.from({ length: 13 }, (_, d) => new Intl.NumberFormat('en-US', { useGrouping: false, maximumFractionDigits: d }));
/** Rounded by the digits as they are written, half upwards, which is also how the pages print. */
export const rounded = (v: number, d: number): number => Number(DIGITS[d].format(v));

/**
 * A figure made shorter for a file that has to stay small, such as the index of the search box: `d` decimals, or a few
 * more where rounding it a second time would end on another figure. So 14.546162 becomes 14.546 and not 14.55.
 * A figure that is not nought never becomes nought, and one that is only a limit keeps its sign (atmost.ts).
 */
export function kept(v: number, d = 2): number {
  if (limitOf(v)) return v;
  for (let n = d; n < DIGITS.length; n++) {
    const x = rounded(v, n);
    if ((x || !v) && DIGITS.slice(0, n).every((_, k) => rounded(x, k) === rounded(v, k))) return x;
  }
  return v;
}

/**
 * WHO works out 0.0035 cases of malaria per 1,000 people for Algeria in 2013, and prints "0". So do our pages. They
 * also say "none" there, and count no fall from 0.003 to 0.001. The files for download keep the number as it is.
 */
export const NOUGHT = 0.005;
const settled = (v: number): number => (v > 0 && v < NOUGHT ? 0 : v);

type Series = Record<string, [number, number][]>;
type Ranges = Record<string, [number, number, number][]>;
/** Rows that WHO prints with a sign: [year, sign of the figure, of the low end, of the high end]. Each is '', '<' or '>'. */
export type Signs = Record<string, [number, string, string, string][]>;
/** How copies from before 24 December 2026 have it: which numbers had a sign, and not in which rows. */
type OldSigns = [number, string, ...number[]][];
/** Two of a kind: for women and for men. */
type Both<T> = { F: T; M: T };
/** WHO's own remarks: [text, { country: [years] }]. */
export type Remarks = [string, Record<string, number[]>][];
export interface Figures {
  series: Series; bySex?: Both<Series>; range?: Ranges; rangeBySex?: Both<Ranges>;
  signs?: Signs | OldSigns; signsBySex?: Both<Signs>; remarks?: Remarks; remarksBySex?: Both<Remarks>;
}

/**
 * A copy from before 24 December 2026 says only which numbers had a sign. Here every row with such a number gets it, as
 * the pages had it until then. A newer copy stays as it is.
 */
export function byRow<M extends Figures>(m: M): M {
  if (!Array.isArray(m.signs)) return m;
  const sign = new Map(m.signs.map(([v, is]) => [v, is]));
  const rows = (series: Series, range: Ranges = {}): Signs => Object.fromEntries(Object.entries(series).flatMap(([iso, list]) => {
    const ends = new Map((range[iso] ?? []).map(([year, lo, hi]) => [year, [lo, hi]]));
    const own = list.map(([year, v]): Signs[string][number] => { const [lo, hi] = ends.get(year) ?? []; return [year, sign.get(v) ?? '', sign.get(lo!) ?? '', sign.get(hi!) ?? '']; }).filter(([, ...three]) => three.some(Boolean));
    return own.length ? [[iso, own]] : [];
  }));
  return { ...m, signs: rows(m.series, m.range), ...(m.bySex && { signsBySex: { F: rows(m.bySex.F, m.rangeBySex?.F), M: rows(m.bySex.M, m.rangeBySex?.M) } }) };
}

/** The figures and ranges of everyone, of women or of men, with WHO's signs in them. */
function ready(series: Series, range: Ranges = {}, signs: Signs = {}): { series: Series; range: Ranges; flat: Ranges } {
  const out: { series: Series; range: Ranges; flat: Ranges } = { series: {}, range: {}, flat: {} };
  for (const [iso, list] of Object.entries(series)) {
    const of = new Map(signs[iso]?.map(([year, ...three]) => [year, three]));
    const put = (v: number, year: number, k: 0 | 1 | 2) => { const sign = of.get(year)?.[k]; return sign ? signed(v, sign) : settled(v); };
    const figures = new Map(list.map(([year, v]) => [year, put(v, year, 0)]));
    out.series[iso] = [...figures];
    // One that does not hold its own figure would mislead.
    const all = (range[iso] ?? []).map(([year, lo, hi]): [number, number, number] => [year, put(lo, year, 1), put(hi, year, 2)])
      .filter(([year, lo, hi]) => { const v = figures.get(year); return hi >= lo && v != null && lo <= v + 1e-9 && hi >= v - 1e-9; });
    // One whose two ends are the same, such as "<100 to <100", says nothing in a picture. The explorer's file has it.
    const wide = all.filter(([, lo, hi]) => hi > lo), flat = all.filter(([, lo, hi]) => !(hi > lo));
    if (wide.length) out.range[iso] = wide;
    if (flat.length) out.flat[iso] = flat;
  }
  return out;
}
/**
 * A WHO measure as the pages use it. The same function runs when a page is built and when a script loads
 * /data/<measure>.json. A measure that has been through it already stays as it is.
 */
export function forPages<M extends Figures>(m: M): M {
  // The signs are inside the numbers now, and what matters in the remarks stands in fields of its own.
  const { signs, signsBySex, remarks: _, remarksBySex: __, ...rest } = byRow(m);
  const all = ready(m.series, m.range, signs as Signs | undefined);
  const [F, M] = (['F', 'M'] as const).map((s) => m.bySex && ready(m.bySex[s], m.rangeBySex?.[s], signsBySex?.[s]));
  return {
    ...rest, series: all.series,
    ...(F && M && { bySex: { F: F.series, M: M.series } }),
    ...(m.range && { range: all.range }),
    ...(Object.keys(all.flat).length && { flat: all.flat }),
    ...(F && M && m.rangeBySex && { rangeBySex: { F: F.range, M: M.range } }),
  } as unknown as M;
}
/** The same for every measure at once. */
export const allForPages = <M extends Figures>(all: Record<string, M>): Record<string, M> =>
  Object.fromEntries(Object.entries(all).map(([key, m]) => [key, forPages(m)]));
