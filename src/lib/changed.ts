/**
 * What we changed in the publishers' data on the way into our files, in one set of words for all of them: the Excel
 * and JSON files, the list of measures, datapackage.json, the read-me in all.zip and the page at /data/.
 * WHO's terms and CC BY 4.0 both ask for it.
 *
 * Rounding is not on the list, because a file holds every figure to the last digit (figures.ts). A rule here must be
 * true of every file it goes into: tests/opendata.test.mjs reads the words, and scripts/check-site.mjs the files.
 */
import { MEANINGS, type SourceId } from './dictionary.ts';
import { listed } from './format.ts';
import { areaName } from './readiness.ts';

/** Readiness areas where WHO's own score differs from its questions, or is missing, and in how many countries: { C15: 42 }. */
export type Odd = Record<string, number>;

const COUNTRIES = 'We kept the 54 African countries and the years from 2000 on. We left out totals for regions and the world, and rows without a figure.';
const LABELS = 'We added labels of our own, such as the region.';
const NAMES = 'The names of countries, measures and units are in our own words.';
const GROUPS = 'Where WHO also has figures for other groups, such as age groups or towns, we left them out.';
const SIGNS = 'Where WHO prints only a limit, such as “<0.1”, we keep the number and its sign apart.';
const TOBACCO = 'its projections of tobacco use for the years after 2024';
/** Both, for a file that holds every measure. */
const OTHERS = `${GROUPS} We also left out ${TOBACCO}.`;
const areas = (odd: Odd): string => {
  const where = Object.entries(odd).map(([code, n]) => `${areaName[code] ?? code} in ${n} of 54 countries`);
  return `WHO’s own score for an area is the same${where.length ? `, except for ${listed(where)}. There it differs from WHO’s questions, or is missing` : ''}.`;
};

/** The tables that are our own work, with a publisher's figures inside. */
const INSIDE: Record<string, string> = {
  health_targets: 'WHO’s figures in the columns latest_value and start_value are exactly as WHO publishes them, to the last digit. For health workers latest_value is our own sum of two of them. All the rest is our own work.',
  outlook_2030: 'WHO’s figures in the column latest_value are exactly as WHO publishes them, to the last digit. All the rest is our own work.',
  forecasts: 'WHO’s figures in the columns from_value and who_figure_since are as WHO published them. In projections saved on 23 December 2026, and in some saved on 24 December, from_value is rounded to two decimals. All the rest is our own work.',
  review: 'This is our own work. Where it names a figure of WHO or the World Bank, that figure may be rounded. The file of the measure has it in full.',
  countries: 'The capitals and the population are as the World Bank publishes them. The French and Portuguese names are from Unicode CLDR 48. We put the table together.',
};
/** For one table, by where its figures come from. Empty for a table of our own without a publisher's figures. `latest` and `country` (the file of one country) hold many measures. */
export function changed(id: string, source: SourceId, odd: Odd = {}): string {
  if (INSIDE[id]) return INSIDE[id];
  if (id === 'readiness_capacities') return `The scores are averages that we worked out from WHO’s questions, in whole numbers. ${areas(odd)} Both are in the file. We kept the 54 African countries and the newest year.`;
  if (source === 'who') return ['Every figure is exactly as WHO publishes it, to the last digit.', COUNTRIES, GROUPS, ...(id === 'tobacco' ? [`We also left out ${TOBACCO.replace('its', 'WHO’s')}.`] : []), ...(MEANINGS[id]?.limits ? [SIGNS] : []), LABELS, NAMES].join(' ');
  if (source === 'bank') return ['Every figure is exactly as the World Bank publishes it, to the last digit.', COUNTRIES, LABELS, NAMES].join(' ');
  const kept: Record<string, string> = {
    latest: 'We kept the 54 African countries and the newest year of each measure. We left out totals for regions and the world.',
    country: 'We kept the figures of this country from 2000 on, and left out years without one.',
  };
  if (source === 'mixed') return ['Every figure is exactly as WHO or the World Bank publishes it, to the last digit.', kept[id] ?? COUNTRIES, OTHERS, SIGNS, LABELS, NAMES].join(' ');
  if (source === 'espar') return 'Every score is exactly as WHO publishes it. We kept the 54 African countries, and added labels of our own, such as the region.';
  if (source === 'rain') return 'Every figure is exactly as Open-Meteo gives it. We chose one city in each country, and added labels of our own, such as the region.';
  if (source === 'news') return 'The dates and titles are WHO’s own. A program picked out the notices that name an African country. It read the disease, the countries and the numbers from WHO’s text.';
  return '';
}

/** For all files together, sentence by sentence. */
export const changedAll = (odd: Odd): string[] => [
  'Every figure of WHO and the World Bank is exactly as published, to the last digit. Only the website rounds it, once, to show it.',
  COUNTRIES,
  OTHERS,
  SIGNS,
  'We added labels of our own, such as the region and the kind of figure.',
  `${NAMES} The publishers’ own names for the measures are in measures.csv.`,
  `The readiness scores for the 15 areas are averages that we worked out from WHO’s questions, for the newest year. ${areas(odd)}`,
];
