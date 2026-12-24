/**
 * The measures on the Road to 2030, what each country is aiming for, and what a
 * change in the measure means in people.
 *
 * Only measures with a figure for every year, a published 2030 aim, and a rule
 * that we could test on past years are here. Plain data and functions, shared by
 * the page, the browser and the tests.
 */
import type { Aim, Scale } from './forecast.ts';
import { limitOf, limitText } from './atmost.ts';
import { soften } from './format.ts';

export interface OutlookMeasure {
  key: string;
  /** Short name for buttons and the chance table. */
  short: string;
  /** The gap in words: "under-five deaths", "children missing the vaccine". */
  gap: string;
  scale: Scale;
  /** A fixed aim, or a cut from a baseline year. */
  aim: { type: 'max' | 'min'; value: number } | { type: 'cut'; from: number; by: number };
  goal: string;
  source: string;
  sourceUrl: string;
  /** Turns a rate into people a year: births, or everyone. */
  people?: { per: number; of: 'births' | 'population'; gap?: boolean; noun: string };
  decimals: number;
  /** Countries WHO lists as free of the disease and gives no figure for, with the year. */
  freeOf?: Record<string, number>;
}
/** The name of a goal inside a sentence, where a comma would look like the next item of a list: "measles vaccine (first dose)". */
export const goalInText = (m: { short: string }): string => soften(m.short.replace(/, (.+)$/, ' ($1)'));

/** WHO's list of malaria-free countries, for the African ones without a malaria figure. Read on 23 December 2026. */
export const MALARIA_FREE = 'https://www.who.int/teams/global-malaria-programme/elimination/countries-and-territories-certified-malaria-free-by-who';

/** Where WHO states each goal. Checked against WHO's own pages on 23 December 2026. */
const WHO_FILES = 'https://www.who.int/docs/default-source/';
const HIV_SHEET = `${WHO_FILES}hq-hiv-hepatitis-and-stis-library/hiv-epi-fact-sheet-march-2025.pdf`;

export const outlookMeasures: OutlookMeasure[] = [
  {
    key: 'under5_mortality', short: 'Under-five deaths', gap: 'the under-five death rate', scale: 'log', aim: { type: 'max', value: 25 }, decimals: 0,
    goal: '25 or fewer deaths per 1,000 live births, in every country', source: 'Sustainable Development Goal 3.2', sourceUrl: 'https://doi.org/10.1016/S2214-109X(21)00515-5',
    people: { per: 1000, of: 'births', noun: 'children’s deaths' },
  },
  {
    key: 'neonatal_mortality', short: 'Newborn deaths', gap: 'the newborn death rate', scale: 'log', aim: { type: 'max', value: 12 }, decimals: 0,
    goal: '12 or fewer deaths per 1,000 live births, in every country', source: 'Sustainable Development Goal 3.2', sourceUrl: 'https://doi.org/10.1016/S2214-109X(21)00515-5',
    people: { per: 1000, of: 'births', noun: 'newborns’ deaths' },
  },
  {
    key: 'maternal_mortality', short: 'Maternal deaths', gap: 'the maternal death rate', scale: 'log', aim: { type: 'max', value: 140 }, decimals: 0,
    goal: 'No country above 140 per 100,000 live births: twice the global aim of 70', source: 'Sustainable Development Goal 3.1, as WHO applies it to single countries', sourceUrl: 'https://www.who.int/news-room/fact-sheets/detail/maternal-mortality',
    people: { per: 100000, of: 'births', noun: 'mothers’ deaths' },
  },
  {
    key: 'mcv1', short: 'Measles vaccine, first dose', gap: 'the share of children missing the vaccine', scale: 'logit', aim: { type: 'min', value: 95 }, decimals: 0,
    goal: 'At least 95% of children with the first dose. Stopping measles takes 95% with both doses, so the first has to reach at least as many', source: 'World Health Organization, November 2025', sourceUrl: 'https://www.who.int/news/item/28-11-2025-measles-deaths-down-88--since-2000--but-cases-surge',
    people: { per: 100, of: 'births', gap: true, noun: 'children missing the vaccine' },
  },
  {
    key: 'dtp3', short: 'DTP3 vaccine', gap: 'the share of children missing the vaccine', scale: 'logit', aim: { type: 'min', value: 90 }, decimals: 0,
    goal: 'At least 90% of children: the goal for the world, applied to one country', source: 'Immunization Agenda 2030', sourceUrl: 'https://www.who.int/data/gho/indicator-metadata-registry/imr-details/7791',
    people: { per: 100, of: 'births', gap: true, noun: 'children missing the vaccine' },
  },
  {
    key: 'art_coverage', short: 'HIV treatment', gap: 'the share of people with HIV not on treatment', scale: 'logit', aim: { type: 'min', value: 90 }, decimals: 0,
    goal: 'At least 90% of all people with HIV on treatment: 95% know they have it, and 95% of those are treated', source: 'The 95–95–95 targets, in WHO’s HIV fact sheet', sourceUrl: HIV_SHEET,
  },
  {
    key: 'hiv_incidence', short: 'New HIV infections', gap: 'the rate of new HIV infections', scale: 'log', aim: { type: 'cut', from: 2010, by: 0.9 }, decimals: 2,
    goal: '90% lower than in 2010', source: 'United Nations target, in WHO’s HIV fact sheet', sourceUrl: HIV_SHEET,
  },
  {
    key: 'tb_treatment', short: 'TB treatment', gap: 'the share of people with TB not reached', scale: 'logit', aim: { type: 'min', value: 90 }, decimals: 0,
    goal: 'At least 90% of people with tuberculosis on treatment. The date agreed for the world is 2027', source: 'UN high-level meeting on tuberculosis, 2023', sourceUrl: 'https://www.who.int/teams/global-programme-on-tuberculosis-and-lung-health/tb-reports/global-tuberculosis-report-2026/tb-diagnosis-and-treatment/2-3-tb-treatment-coverage-outcomes',
  },
  {
    key: 'tb_incidence', short: 'New TB cases', gap: 'the rate of new TB cases', scale: 'log', aim: { type: 'cut', from: 2015, by: 0.8 }, decimals: 0,
    goal: '80% lower than in 2015', source: 'WHO End TB Strategy', sourceUrl: `${WHO_FILES}hq-tuberculosis/technical-appendix-global-tuberculosis-report-2026.pdf`,
    people: { per: 100000, of: 'population', noun: 'people falling ill with TB' },
  },
  {
    key: 'malaria_incidence', short: 'Malaria', gap: 'the malaria rate', scale: 'log', aim: { type: 'cut', from: 2015, by: 0.9 }, decimals: 0,
    goal: '90% lower than in 2015', source: 'WHO Global technical strategy for malaria', sourceUrl: 'https://www.who.int/publications/i/item/9789240031357',
    freeOf: { LSO: 2012, LBY: 2012, MUS: 1973, SYC: 2012, TUN: 2012 },
  },
  {
    key: 'ncd_premature', short: 'Early chronic-disease death', gap: 'the chance of early death from chronic disease', scale: 'log', aim: { type: 'cut', from: 2015, by: 1 / 3 }, decimals: 1,
    goal: 'One third lower than in 2015', source: 'Sustainable Development Goal 3.4', sourceUrl: `${WHO_FILES}ncds/ncd-surveillance/who-ncd-accountability-framework-for-ncd-implementation-roadmap.pdf`,
  },
];

/**
 * Where WHO gives only a limit for a small rate, such as "<0.1", the true figure could be half of that or a
 * tenth. A projection counts percentage changes, so it cannot use one. For coverage "over 98%" is close enough to 98%.
 */
export const onlyLimit = (m: OutlookMeasure, v: number | undefined): boolean => m.scale === 'log' && v != null && limitOf(v) != null;
/** Every country's figures without those limits. A country with nothing left is left out. */
export const exactOnly = (m: OutlookMeasure, series: Record<string, [number, number][]>): Record<string, [number, number][]> =>
  Object.fromEntries(Object.entries(series).map(([iso, s]) => [iso, s.filter(([, v]) => !onlyLimit(m, v))] as const).filter(([, s]) => s.length));

/** A start that the pages print as 0. A percentage of it would mislead: the health targets give no mark there either (goals.ts). */
const tinyStart = (m: OutlookMeasure, base: number | undefined): boolean => m.aim.type === 'cut' && base != null && base > 0 && Number(base.toFixed(m.decimals)) === 0;
/** The figure one country is aiming for, or null when its baseline year is missing or its figure for that year is next to nothing. */
export function aimFor(m: OutlookMeasure, series: [number, number][] | undefined): Aim | null {
  if (m.aim.type !== 'cut') return m.aim;
  const from = m.aim.from;
  const base = series?.find(([y]) => y === from)?.[1];
  // Twelve digits, so that a tenth of 1.25 is 0.125 and prints like it, not 0.12499999999999997.
  return base && !tinyStart(m, base) && !onlyLimit(m, base) ? { type: 'max', value: Number((base * (1 - m.aim.by)).toPrecision(12)) } : null;
}
/** The same for the tests on past years (fit in forecast.ts): the goal's line, or NaN when its first year had not come yet. */
export const lineAt = (m: OutlookMeasure) => (row: number[], years: number[], o: number): number => {
  if (m.aim.type !== 'cut') return m.aim.value;
  const b = years.indexOf(m.aim.from);
  return b < 0 || b > o ? NaN : row[b] * (1 - m.aim.by);
};
/** True when lower is better. */
export const isLow = (m: OutlookMeasure): boolean => m.aim.type !== 'min';

/**
 * Why a country has no projection. 'free': the figure was zero in the baseline year and is zero now, or WHO lists the
 * country as free of the disease, so there is nothing to reduce. 'few': it has been zero in some years, or next to nothing in the baseline year, so a percentage change means nothing.
 * 'limit': WHO gives only a limit, such as "<0.1", for the newest year, the baseline year or a year between, so there is no pace to go by. 'none': no figure is published.
 */
export type Gap = 'free' | 'few' | 'limit' | 'none';
export function whyNone(m: OutlookMeasure, series: [number, number][] | undefined, iso = ''): Gap {
  if (!series?.length) return m.freeOf?.[iso] ? 'free' : 'none';
  const base = m.aim.type === 'cut' ? series.find(([y]) => y === (m.aim as { from: number }).from)?.[1] : undefined;
  if (onlyLimit(m, base) || series.slice(-10).some(([, v]) => onlyLimit(m, v))) return 'limit';
  if (tinyStart(m, base)) return 'few';
  if (m.scale !== 'log' || !series.some(([, v]) => v === 0)) return 'none';
  return base === 0 && series.at(-1)![1] === 0 ? 'free' : 'few';
}
/** The first year of the unbroken run of zeros that is still going on. */
export function zeroSince(series: [number, number][]): number {
  let since = series.at(-1)![0];
  for (let i = series.length - 1; i >= 0 && series[i][1] === 0; i--) since = series[i][0];
  return since;
}
/** Under a goal's name: the chance, and whether the country is there now. `at`: 1 there, 2 so near that WHO's range allows both answers. */
export const cellText = (p: number, at: number): string => `${chanceShort(p)} in 100${at === 1 ? ', there now' : at === 2 ? ', at the line' : ''}`;
export const gapShort: Record<Gap, string> = { free: 'none to reduce', few: 'too few cases', limit: 'too few exact figures', none: 'no recent figure' };
/** The same in a sentence. `who` is the country as it reads in a sentence. */
export function gapText(m: OutlookMeasure, who: string, unit: string, series: [number, number][] | undefined, iso = ''): string {
  const Who = who.charAt(0).toUpperCase() + who.slice(1);
  const why = whyNone(m, series, iso);
  if (why === 'free' && !series?.length) return `WHO has listed ${who} as free of malaria since ${m.freeOf![iso]}. There is nothing to reduce, and so nothing to project.`;
  if (why === 'free') return `${Who} has met this goal: WHO’s figure has been 0 since ${zeroSince(series!) === series![0][0] ? `at least ${zeroSince(series!)}` : zeroSince(series!)}. There is nothing to reduce, and so nothing to project.`;
  if (why === 'few' && !series!.some(([, v]) => v === 0)) {
    const [from, base] = series!.find(([y]) => y === (m.aim as { from: number }).from)!, [year, now] = series!.at(-1)!;
    const said = (v: number) => v.toLocaleString('en-GB', { maximumFractionDigits: 2 });
    return `This goal counts from ${from}, and WHO’s figure for ${who} was only ${said(base)} ${unit.replace(/ population at risk$/, ' people at risk')} in that year. A percentage of so small a number would mislead. In ${year} the figure was ${said(now)}.`;
  }
  if (why === 'few') return `${Who} has too few cases to project. WHO’s figure has been 0 in some years and was ${series!.at(-1)![1].toLocaleString('en-GB', { maximumFractionDigits: 2 })} ${unit.replace(/ population at risk$/, ' people at risk')} in ${series!.at(-1)![0]}, so a yearly percentage means little.`;
  if (why === 'limit') {
    const [year, v] = series!.findLast(([, x]) => onlyLimit(m, x))!, [last, now] = series!.at(-1)!, per = unit.replace(/ population$/, ' people');
    // Eritrea: "<0.1" in 2023 and 2024, and 0.1 in 2025. One exact figure after many limits says nothing about the pace.
    if (last > year && series!.slice(-10).some(([, x]) => onlyLimit(m, x))) return `WHO’s figure for ${who} was ${limitText(now)} ${per} in ${last}. For ${year} and other recent years WHO gives only a limit, “${limitText(v)}”. So nobody can say how fast it is changing, and there is no projection.`;
    return `WHO’s figure for ${who} was ${limitText(v)} ${per} in ${year}. That is among the lowest rates in Africa, but too rough to say how far there is still to go.`;
  }
  return `WHO publishes no recent figure for ${who} on this goal, so there is nothing to project.`;
}

/** A chance as a whole number out of 100. Dots, words, buttons, colours and files all start from this one number, so they cannot disagree. */
export const inHundred = (p: number): number => Math.round(p * 100);
/**
 * The number as the pages print it: to the nearest 5, because the method is not more exact than that. Below 5 and above
 * 95 the ends stay open: in past tests such rare outcomes happened more often than stated.
 */
const printed = (p: number): number => Math.round(inHundred(p) / 5) * 5;
const end = (p: number): -1 | 0 | 1 => (inHundred(p) < 5 ? -1 : inHundred(p) > 95 ? 1 : 0);
/** A chance in words. */
export const chanceText = (p: number): string => (!Number.isFinite(p) ? 'not known' : `${['under 5', `about ${printed(p)}`, 'over 95'][end(p) + 1]} in 100`);
/** The same, short enough for a table cell. */
export const chanceShort = (p: number): string => (!Number.isFinite(p) ? '·' : ['<5', String(printed(p)), '>95'][end(p) + 1]);
/** "about 45 of 100 possible futures", with open ends. */
export const futuresText = (p: number): string => `${['fewer than 5', `about ${printed(p)}`, 'more than 95'][end(p) + 1]} of 100 possible futures`;
/** Likely from 65 in 100, unlikely below 35, by the number as it is printed. Used wherever countries are counted. */
export type Tone = 'likely' | 'mid' | 'low';
export const toneOf = (p: number): Tone => (printed(p) >= 65 ? 'likely' : printed(p) >= 35 ? 'mid' : 'low');
/** Everyday word for a chance. */
export const chanceWord = (p: number): string => ({ likely: printed(p) >= 90 ? 'Very likely' : 'Likely', mid: 'Could go either way', low: printed(p) < 10 ? 'Very unlikely' : 'Unlikely' })[toneOf(p)];
/** The colour of a chance on the page: darker is likelier. */
export const cellColour = (p: number): string => `var(${{ likely: '--cover-5', mid: '--cover-3', low: '--cover-1' }[toneOf(p)]})`;
/**
 * The answer in a few words, and as a sentence. `who` is the country as it reads in a sentence.
 * `range`: WHO's range for today, in words, when it is too wide to say whether the goal is met.
 */
export function verdict(who: string, met: boolean, p: number, range?: [string, string] | null): { head: string; text: string } {
  const Who = who.charAt(0).toUpperCase() + who.slice(1);
  if (met && range) return { head: 'At the line, too close to call', text: `WHO’s figure for ${who} meets this goal today. But WHO’s range runs from ${range[0]} to ${range[1]}, so nobody can be sure. The figure still meets it in ${futuresText(p)}.` };
  if (met) return { head: toneOf(p) === 'likely' ? 'Already there' : 'Already there, but not safely', text: `${Who} meets this goal today, and still does in ${futuresText(p)}.` };
  return { head: chanceWord(p), text: `${Who} reaches the goal in ${futuresText(p)}.` };
}

/** People a year behind a figure, holding births or population at the latest level. */
export function peopleOf(m: OutlookMeasure, value: number, births: number, population: number): number {
  if (!m.people) return NaN;
  const v = m.people.gap ? 100 - value : value;
  return (v / m.people.per) * (m.people.of === 'births' ? births : population);
}
