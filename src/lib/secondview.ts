/**
 * Where the World Bank gives another figure than WHO for the same country and the same year.
 *
 * The nightly review compares four measures (scripts/review-sources.mjs). Where the two figures are far apart, the country's
 * profile and the page about the disease name the other one too, so that nobody quotes the first without knowing of the second.
 * Here is which distance counts as far, and the words.
 */
import { fmtNum, inSentence, theName } from './format.ts';

export interface Rule {
  key: string;
  /** The World Bank's code for the same measure. */
  code: string;
  /** Further apart than this is far: in years, or as a share of the World Bank's figure. */
  far: number;
  by: 'years' | 'share';
  /** What the World Bank itself names as its source, and what follows from it. Read in its catalogue on 24 December 2026. */
  why: string;
}
export const RULES: Rule[] = [
  { key: 'life_expectancy', code: 'SP.DYN.LE00.IN', far: 4, by: 'years', why: 'The World Bank uses the United Nations’ population estimates. WHO works with life tables of its own.' },
  { key: 'under5_mortality', code: 'SH.DYN.MORT', far: 0.2, by: 'share', why: 'Both name the same United Nations estimate as their source, and we do not know why they differ.' },
  { key: 'maternal_mortality', code: 'SH.STA.MMRT', far: 0.3, by: 'share', why: 'Both name the same United Nations estimate as their source, and we do not know why they differ.' },
  { key: 'tb_incidence', code: 'SH.TBS.INCD', far: 0.2, by: 'share', why: 'The World Bank names WHO’s own tuberculosis report as its source. WHO works out every year again for each new report, so one of the two may be from an older one.' },
];
export const whyApart = (key: string): string => ruleOf(key)?.why ?? '';
const ruleOf = (key: string): Rule | undefined => RULES.find((r) => r.key === key);

export interface Gap { key: string; iso: string; year: number; who: number; bank: number }

export const isFar = (rule: Rule, who: number, bank: number): boolean =>
  (rule.by === 'years' ? Math.abs(who - bank) : Math.abs(who - bank) / Math.max(Math.abs(bank), 1e-9)) > rule.far;

/** Our newest figure of each country for which the World Bank has the same year, and which of these are far apart. */
export function compare(rule: Rule, ours: Record<string, [number, number][]>, bank: Record<string, Record<number, number>>): { compared: number; gaps: Gap[] } {
  let compared = 0;
  const gaps: Gap[] = [];
  for (const [iso, series] of Object.entries(ours)) {
    const mine = series.slice().reverse().find(([y]) => bank[iso]?.[y] != null);
    if (!mine) continue;
    compared++;
    // Judged on the figure as it is kept, so that a pair at the very limit is the same pair when it is read again.
    const other = Math.round(bank[iso][mine[0]] * 100) / 100;
    if (isFar(rule, mine[1], other)) gaps.push({ key: rule.key, iso, year: mine[0], who: mine[1], bank: other });
  }
  return { compared, gaps };
}

/** What was found before stays for the measures that could not be compared this time: a night without an answer must not take the second figure off the pages. */
export const keepGaps = (before: Gap[], silent: string[]): Gap[] => before.filter((g) => silent.includes(g.key));

/** The other figure for the one that a page shows. Null when it is for another year, or when ours has moved close to it since the last comparison. */
export function gapOf(gaps: Gap[], key: string, iso: string, mine: { value: number; year: number } | null | undefined): Gap | null {
  const g = mine && gaps.find((x) => x.key === key && x.iso === iso && x.year === mine.year), rule = ruleOf(key);
  return g && rule && isFar(rule, mine!.value, g.bank) ? g : null;
}

/** "World Bank: 149", beside our own figure. */
export const shortGap = (g: Gap, decimals: number): string => `World Bank: ${fmtNum(g.bank, decimals)}`;
/** After a sentence that gives WHO's figure and its year. */
export const sayGap = (g: Gap, decimals: number): string => `The World Bank gives ${fmtNum(g.bank, decimals)} for the same year. ${ruleOf(g.key)?.why ?? ''}`.trim();

type Series = Record<string, [number, number][]>;
/** The gaps that still stand: WHO may have changed its figure for that year since the last comparison. With WHO's figure of today. */
export const standing = (gaps: Gap[], key: string, series: Series): Gap[] => gaps.flatMap((g) => {
  const now = g.key === key ? series[g.iso]?.find(([y]) => y === g.year)?.[1] : undefined, rule = ruleOf(key);
  return now != null && rule && isFar(rule, now, g.bank) ? [{ ...g, who: now }] : [];
});

interface Named { label: string; unit: string; decimals: number }
/** On its own, for a page that shows many figures: "For maternal mortality in Kenya in 2023, WHO gives 379 and the World Bank 149." */
export const tellGap = (g: Gap, m: Named, country: string): string =>
  `For ${inSentence(m.label)} in ${theName(country)} in ${g.year}, WHO gives ${fmtNum(g.who, m.decimals)} and the World Bank ${fmtNum(g.bank, m.decimals)}.`;
/** All the gaps of one measure, for a page about it: the widest first, and the reason once. */
export function listGaps(gaps: Gap[], m: Named & { key: string; series: Series }, nameOf: (iso: string) => string): string {
  const rule = ruleOf(m.key), own = rule ? standing(gaps, m.key, m.series).sort((a, b) => Math.abs(Math.log(b.who / b.bank)) - Math.abs(Math.log(a.who / a.bank))) : [];
  if (!own.length) return '';
  const said = own.map((g) => `${fmtNum(g.bank, m.decimals)} for ${theName(nameOf(g.iso))} in ${g.year}, where WHO gives ${fmtNum(g.who, m.decimals)}`);
  return `The World Bank publishes ${inSentence(m.label)} too, and ${own.length > 1 ? 'some of its figures are' : 'one of its figures is'} far from WHO’s: ${said.length > 1 ? `${said.slice(0, -1).join('; ')}; and ${said.at(-1)}` : said[0]}. ${rule!.why}`;
}
