/**
 * What a figure needs beside it, so that our words do not say more than its source says.
 *
 * WHO's figure can be right and the words around it still wrong. The chance of dying early from a chronic disease is worked
 * out as if nothing else killed people first, and the suicide rate is not adjusted for age. Each of these conditions is
 * written here once. The country pages, the disease pages, the explorer, the map, the comparison and the files to download
 * all take it from here, so that none of them can forget it.
 *
 * Every sentence was checked on 24 December 2026 against WHO's own page about the measure, at
 * https://www.who.int/data/gho/indicator-metadata-registry/imr-details/ and the number that stands beside it.
 * There is no data in here, so pages, browser scripts and tests can share it. The notes in dictionary.ts say the same,
 * word for word, and tests/conditions.test.mjs holds the two together.
 */

/** "assuming that s/he would experience current mortality rates at every age and s/he would not die from any other cause of death" (3354) */
const NOTHING_ELSE = 'as if nothing else killed people first';
/** The same chance as people, for the story of one country. "Would", because nobody lives a whole life at the death rates of one year. */
export const sayEarlyDeath = ({ value, year }: { value: number; year: number }): string =>
  `At ${year} death rates, about ${Math.round(value)} of every 100 people aged 30 would die before 70 from heart disease, cancer, diabetes or lung disease. This is worked out ${NOTHING_ELSE}.`;

/** What is counted, or taken as given, where the name of the measure does not say it. */
export const COUNTS: Record<string, string> = {
  ncd_premature: `This chance is worked out from the death rates of one year, ${NOTHING_ELSE}.`,
  // WHO's own name is "Crude suicide rates" (4664). Its rates by age rise from 10 to 19 years up to 70 and over, and its
  // age-standardised rate (code MH_12) is higher than the crude one in all but two African countries.
  suicide: 'These figures are not adjusted for age. Suicide is rarer among the young, so a country with many young people has a lower figure for that reason alone.',
  // 4675 names these four and no other.
  wash_mortality: 'WHO counts the deaths from diarrhoea, chest infections, intestinal worms and child malnutrition that safe water, sanitation and hygiene would have prevented.',
  // 4671: "Mass treatment is limited to those living in districts above a threshold level of prevalence".
  ntd_interventions: 'This number includes people who need preventive treatment because a disease is common in their district, not only people who are ill.',
};

/** 5067: "the data may include practising (active) only or all registered", and densities "may vary from densities produced by the country". */
const WORKERS = 'Countries report the number of health workers, and WHO may also use other official sources. WHO divides that number by the United Nations’ figure for the population. Some sources count everyone who is registered, others only those who are working.';
/**
 * 2, 4756, 88 and 95: "no attempt is made to fit data points using smoothing techniques or time series methods" and "data
 * and information are not “borrowed” from other countries". So these are estimates, and no model stands behind them.
 */
const VACCINES = 'WHO and UNICEF work these figures out from each country’s own reports and surveys. They fit no curve to them, and borrow nothing from other countries.';
/** 4950, 4965 and the World Bank's page on the same figures: "prepared by the World Health Organization under the framework of the System of Health Accounts 2011". */
const ACCOUNTS = 'WHO prepares these estimates with a standard method for health accounts, which adds up all spending on health, whoever pays.';
/** The word for a figure in the column `kind` of a file. */
export type FileKind = 'estimate' | 'country report' | 'worked out from country reports' | 'country report or estimate';
/**
 * Where the figures come from, for the measures that are neither plain reports nor estimates from a model. `kind` is the
 * short form, for a tag, and `file` the word in our files, where "estimate" or "country report" is not the whole answer.
 */
export const ORIGIN: Record<string, { kind: string; says: string; file?: FileKind }> = {
  doctors: { kind: 'Worked out from country reports', says: WORKERS, file: 'worked out from country reports' },
  nurses: { kind: 'Worked out from country reports', says: WORKERS, file: 'worked out from country reports' },
  // 4671: "Some estimation is required to aggregate data", and "Missing country reports may need to be imputed for some diseases in some years".
  ntd_interventions: { kind: 'Worked out from country reports', says: 'WHO works this number out from what countries report. Some of it is estimated, and missing reports may be filled in.', file: 'worked out from country reports' },
  // 4985: "a combination of country-reported data and WHO-supported modelled estimates". The rows do not say which is which.
  hepb_under5: { kind: 'Country reports and estimates', says: 'WHO mixes figures that countries sent in with estimates from a model, and its data do not say which is which. Compare countries with care.', file: 'country report or estimate' },
  mcv1: { kind: 'WHO and UNICEF estimate', says: VACCINES },
  mcv2: { kind: 'WHO and UNICEF estimate', says: VACCINES },
  dtp3: { kind: 'WHO and UNICEF estimate', says: VACCINES },
  hepb3: { kind: 'WHO and UNICEF estimate', says: VACCINES },
  health_spending: { kind: 'Estimate from health accounts', says: ACCOUNTS },
  out_of_pocket: { kind: 'Estimate from health accounts', says: ACCOUNTS },
  // 4834: "the most recent value for each tracer indicators is taken", and "not all tracer indicators used to compute the index are direct measures of service coverage".
  uhc_index: { kind: 'Score from 14 measures', says: 'WHO uses the newest figure it has for each of the 14 measures in this score. Not all of them measure care directly.' },
};

/** How the figures came about, in a few words. */
export const kindWords = (m: { key: string; kind: string }): string => ORIGIN[m.key]?.kind ?? (m.kind === 'estimate' ? 'Modelled estimate' : 'Reported by countries');
/** The same inside a sentence: "worked out from country reports", "WHO and UNICEF estimate". */
export const kindInside = (key: string): string | undefined => ORIGIN[key]?.kind.replace(/^[A-Z](?=[a-z])/, (a) => a.toLowerCase());
/** Whether a model stands behind the figures, so that a page may speak of one. */
export const modelled = (m: { key: string; kind: string }): boolean => m.kind === 'estimate' && !ORIGIN[m.key];
/** The word in the files, from ours ("reported") or from a file that has it already. */
export const fileKind = (m: { key: string; kind: string }): FileKind => ORIGIN[m.key]?.file ?? (m.kind === 'reported' ? 'country report' : (m.kind as FileKind));
/** Whether figures of different years may be compared as estimates are. A number of reported cases may not: it also shows who looked. */
export const estimated = (m: { kind: string }): boolean => m.kind === 'estimate' || m.kind === 'country report or estimate';

/** The condition of a measure in one to four short sentences. Empty for a measure whose name and unit say enough. */
export const conditionOf = (key: string): string => [ORIGIN[key]?.says, COUNTS[key]].filter(Boolean).join(' ');

/**
 * Measures that are neither better nor worse when they are higher, and why. They get no verdict, no place and no colour that
 * takes a side. New infections are used in place of HIV prevalence. WHO's page on health spending (4950) gives no direction.
 */
export const NOT_RATED: Record<string, string> = {
  hiv_prevalence: 'A higher figure is not simply worse: it stays high where treatment keeps people alive.',
  health_spending: 'A higher share is not simply better: it can also come from a small economy or from a lot of foreign aid.',
};

/**
 * Measures where higher is worse, and where our own pages still do not set one country against the others: no "better", no
 * "worse" and no place. The words say why, in the small print of a table.
 *
 * Suicide: by WHO's rate for everyone, Mauritius was above the African median in 2023 (11.6 against 7.1) and 48th of 54. By
 * WHO's rate that is adjusted for age (code MH_12) it was below it (10.5 against 16.2) and 11th.
 * Hepatitis B in children (4985): "Direct comparisons between country-reported and modelled values, or between countries
 * represented by different observation types, should therefore be made with caution."
 */
export const NOT_COMPARED: Record<string, string> = {
  suicide: 'Not adjusted for age',
  hepb_under5: 'Reports and estimates mixed',
};

/** The colours of a map or a list: warm where higher is worse, green where higher is better, and one plain colour where it is neither. */
export type Ramp = 'burden' | 'cover' | 'neutral';
export const rampOf = (m: { key: string; dir: string }): Ramp => (NOT_RATED[m.key] ? 'neutral' : m.dir === 'better' ? 'cover' : 'burden');

/**
 * The World Bank's name for this measure is "GDP per capita (current US$)", code NY.GDP.PCAP.CD. It has another measure for
 * national income (NY.GNP.PCAP.CD), so "Income per person", the name in our copy of the figures, points to the wrong one.
 */
export const bankNamed = <T extends { label: string; unit: string }>(key: string, m: T): T => (key === 'gdp_per_head' ? { ...m, label: 'GDP per person', unit: 'US$ a year' } : m);

/** Beside every list or column of regions. WHO puts seven of the 54 countries in its Eastern Mediterranean Region. */
export const REGIONS_ARE = 'The five regions are the African Union’s. WHO groups countries differently.';
