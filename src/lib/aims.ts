/**
 * The measures on the Road to 2030, what each country is aiming for, and what a
 * change in the measure means in people.
 *
 * Only measures with a figure for every year, a published 2030 aim, and a rule
 * that we could test on past years are here. Plain data and functions, shared by
 * the page, the browser and the tests.
 */
import type { Aim, Scale } from './forecast.ts';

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
}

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
    key: 'mcv1', short: 'Measles vaccine', gap: 'the share of children missing the vaccine', scale: 'logit', aim: { type: 'min', value: 95 }, decimals: 0,
    goal: 'At least 95% of children, the level that stops measles spreading', source: 'WHO measles elimination guidance', sourceUrl: 'https://www.who.int/news-room/fact-sheets/detail/measles',
    people: { per: 100, of: 'births', gap: true, noun: 'children missing the vaccine' },
  },
  {
    key: 'dtp3', short: 'DTP3 vaccine', gap: 'the share of children missing the vaccine', scale: 'logit', aim: { type: 'min', value: 90 }, decimals: 0,
    goal: 'At least 90% of children by 2030', source: 'Immunization Agenda 2030', sourceUrl: 'https://www.who.int/teams/immunization-vaccines-and-biologicals/strategies/ia2030',
    people: { per: 100, of: 'births', gap: true, noun: 'children missing the vaccine' },
  },
  {
    key: 'art_coverage', short: 'HIV treatment', gap: 'the share of people with HIV not on treatment', scale: 'logit', aim: { type: 'min', value: 90 }, decimals: 0,
    goal: 'About 90% of people living with HIV on treatment (95% diagnosed, 95% of them treated)', source: 'UNAIDS 95-95-95 targets', sourceUrl: 'https://www.unaids.org/',
  },
  {
    key: 'hiv_incidence', short: 'New HIV infections', gap: 'the rate of new HIV infections', scale: 'log', aim: { type: 'cut', from: 2010, by: 0.9 }, decimals: 2,
    goal: '90% lower than in 2010', source: 'UNAIDS and Sustainable Development Goal 3.3', sourceUrl: 'https://www.unaids.org/',
  },
  {
    key: 'tb_treatment', short: 'TB treatment', gap: 'the share of people with TB not reached', scale: 'logit', aim: { type: 'min', value: 90 }, decimals: 0,
    goal: 'At least 90% of people with tuberculosis reached with treatment', source: 'UN high-level meeting on tuberculosis, 2023', sourceUrl: 'https://www.who.int/teams/global-tuberculosis-programme/the-end-tb-strategy',
  },
  {
    key: 'tb_incidence', short: 'TB', gap: 'the tuberculosis rate', scale: 'log', aim: { type: 'cut', from: 2015, by: 0.8 }, decimals: 0,
    goal: '80% lower than in 2015', source: 'WHO End TB Strategy', sourceUrl: 'https://www.who.int/data/gho/data/themes/topics/sdg-target-3_3-communicable-diseases',
    people: { per: 100000, of: 'population', noun: 'people falling ill with TB' },
  },
  {
    key: 'malaria_incidence', short: 'Malaria', gap: 'the malaria rate', scale: 'log', aim: { type: 'cut', from: 2015, by: 0.9 }, decimals: 0,
    goal: '90% lower than in 2015', source: 'WHO Global technical strategy for malaria', sourceUrl: 'https://www.who.int/teams/global-malaria-programme/global-technical-strategy-for-malaria-2016-2030',
  },
  {
    key: 'ncd_premature', short: 'Early chronic-disease death', gap: 'the chance of early death from chronic disease', scale: 'log', aim: { type: 'cut', from: 2015, by: 1 / 3 }, decimals: 1,
    goal: 'One third lower than in 2015', source: 'Sustainable Development Goal 3.4', sourceUrl: 'https://sdgs.un.org/goals/goal3',
  },
];

/** The figure one country is aiming for, or null when its baseline year is missing. */
export function aimFor(m: OutlookMeasure, series: [number, number][] | undefined): Aim | null {
  if (m.aim.type !== 'cut') return m.aim;
  const from = m.aim.from;
  const base = series?.find(([y]) => y === from)?.[1];
  return base ? { type: 'max', value: base * (1 - m.aim.by) } : null;
}

/** Below this we no longer trust the exact chance, because in past tests such rare outcomes happened more often than stated. */
export const CHANCE_FLOOR = 0.05;
/** A chance in words, rounded to the nearest 5 in 100. The ends stay open: nothing here is certain. */
export function chanceText(p: number): string {
  if (!Number.isFinite(p)) return 'not known';
  if (p < CHANCE_FLOOR) return 'under 5 in 100';
  if (p > 1 - CHANCE_FLOOR) return 'over 95 in 100';
  return `about ${Math.round(p * 20) * 5} in 100`;
}
/** The same, short enough for a table cell. */
export const chanceShort = (p: number): string => (!Number.isFinite(p) ? '·' : p < CHANCE_FLOOR ? '<5' : p > 1 - CHANCE_FLOOR ? '>95' : String(Math.round(p * 20) * 5));
/** Everyday word for a chance. */
export const chanceWord = (p: number): string => (p < 0.1 ? 'Very unlikely' : p < 0.35 ? 'Unlikely' : p < 0.65 ? 'Could go either way' : p < 0.9 ? 'Likely' : 'Very likely');

/** "about 45 of 100 possible futures", with open ends. */
export const futuresText = (p: number): string => (p < CHANCE_FLOOR ? 'fewer than 5' : p > 1 - CHANCE_FLOOR ? 'more than 95' : `about ${Math.round(p * 20) * 5}`) + ' of 100 possible futures';
/** The answer in a few words, and as a sentence. `who` is the country as it reads in a sentence. */
export function verdict(who: string, met: boolean, p: number): { head: string; text: string } {
  const Who = who.charAt(0).toUpperCase() + who.slice(1);
  if (met) return { head: p >= 0.65 ? 'Already there' : 'Already there, but not safely', text: `${Who} meets this goal today, and still does in ${futuresText(p)}.` };
  return { head: chanceWord(p), text: `${Who} reaches the goal in ${futuresText(p)}.` };
}

/** People a year behind a figure, holding births or population at the latest level. */
export function peopleOf(m: OutlookMeasure, value: number, births: number, population: number): number {
  if (!m.people) return NaN;
  const v = m.people.gap ? 100 - value : value;
  return (v / m.people.per) * (m.people.of === 'births' ? births : population);
}
