/**
 * How sure WHO's published ranges are meant to be, measure by measure, and where WHO says so.
 *
 * A 95% range should hold the true figure 95 times in 100, an 80% range only 80 times. They are not all
 * the same, so a range is never compared or drawn from without looking its level up here.
 * Checked against WHO's own pages and papers on 23 December 2026.
 */
export interface RangeLevel {
  level: 80 | 90 | 95;
  /** 'yes': stated for this measure. 'related': stated for a figure or a method it belongs to. 'no': WHO's level was not found, and 95 is our reading. */
  stated: 'yes' | 'related' | 'no';
  source: string;
  note?: string;
}

const TB = 'https://www.who.int/teams/global-programme-on-tuberculosis-and-lung-health/tb-reports/global-tuberculosis-report-2026/';
const HIV = 'https://www.who.int/teams/global-hiv-hepatitis-and-stis-programmes/hiv/strategic-information/hiv-data-and-statistics';
const GHE = 'https://www.who.int/docs/default-source/gho-documents/global-health-estimates/ghe2023_cod_methods.pdf';
const LIFE = 'https://www.who.int/docs/default-source/gho-documents/global-health-estimates/ghe2023_lifetable_methods.pdf';
const PRESSURE = 'https://doi.org/10.1016/S0140-6736(21)01330-1';

export const rangeLevels: Record<string, RangeLevel> = {
  malaria_incidence: { level: 95, stated: 'yes', source: 'https://www.who.int/data/gho/indicator-metadata-registry/imr-details/4670' },
  malaria_deaths: { level: 95, stated: 'yes', source: 'https://www.who.int/docs/default-source/malaria/world-malaria-reports/world-malaria-report-2026-mobile-app.pdf' },
  tb_incidence: { level: 95, stated: 'yes', source: `${TB}tb-disease-burden/1-1-tb-incidence` },
  tb_deaths: { level: 95, stated: 'yes', source: `${TB}tb-disease-burden/1-2-tb-mortality` },
  tb_treatment: { level: 95, stated: 'yes', source: `${TB}tb-diagnosis-and-treatment/2-3-tb-treatment-coverage-outcomes` },
  hiv_incidence: { level: 95, stated: 'yes', source: HIV },
  hiv_deaths: { level: 95, stated: 'yes', source: HIV },
  art_coverage: { level: 95, stated: 'yes', source: 'https://www.who.int/docs/default-source/hq-hiv-hepatitis-and-stis-library/hiv_information_sheet_july2026.pdf' },
  hiv_prevalence: { level: 95, stated: 'related', source: HIV, note: 'WHO states 95% for the number of people living with HIV, which this percentage comes from.' },
  hepb_under5: { level: 95, stated: 'related', source: 'https://www.who.int/news-room/fact-sheets/detail/hepatitis-b', note: 'WHO states 95% for its world figure, not for each country.' },
  wash_mortality: { level: 95, stated: 'yes', source: 'https://www.who.int/docs/default-source/wash-documents/burden-of-disease/wash-burden-of-disease_2000-2023_launch-version-261207.pdf' },
  air_pollution_deaths: { level: 95, stated: 'yes', source: 'https://www.who.int/data/gho/data/indicators/indicator-details/GHO/ambient-and-household-air-pollution-attributable-death-rate-(per-100-000-population-age-standardized)' },
  ncd_premature: { level: 95, stated: 'related', source: GHE, note: 'WHO states 95% for all its estimates of causes of death, not for this measure alone.' },
  suicide: { level: 95, stated: 'yes', source: GHE },
  road_deaths: { level: 95, stated: 'yes', source: GHE },
  diabetes: { level: 95, stated: 'yes', source: 'https://doi.org/10.1016/S0140-6736(24)02317-1' },
  obesity: { level: 95, stated: 'yes', source: 'https://doi.org/10.1038/s41586-026-10383-0' },
  hypertension: { level: 95, stated: 'yes', source: PRESSURE },
  hypertension_diagnosed: { level: 95, stated: 'yes', source: PRESSURE },
  hypertension_controlled: { level: 95, stated: 'yes', source: PRESSURE },
  tobacco: { level: 95, stated: 'yes', source: 'https://www.who.int/data/gho/data/indicators/indicator-details/GHO/gho-tobacco-control-monitor-current-tobaccouse-tobaccosmoking-cigarrettesmoking-agestd-tobagestdcurr' },
  alcohol: { level: 95, stated: 'related', source: 'https://doi.org/10.1016/S2468-2667(25)00174-4', note: 'Stated in the paper that describes WHO’s method.' },
  stunting: { level: 95, stated: 'related', source: 'https://doi.org/10.3389/fnut.2026.1972818', note: 'WHO’s page gives no level. A study of the same estimates for Somalia gives 95%.' },
  anaemia_women: { level: 95, stated: 'yes', source: 'https://www.who.int/docs/default-source/anaemia/anaemia-estimates/anaemia-who-standard-methodology-sdg-2.2.3.pdf' },
  life_expectancy: { level: 95, stated: 'yes', source: LIFE },
  healthy_life_expectancy: { level: 95, stated: 'no', source: LIFE, note: 'We did not find the level in WHO’s documents. We read it as 95%, the level WHO uses for life expectancy.' },
  maternal_mortality: { level: 80, stated: 'yes', source: 'https://doi.org/10.1186/s12916-026-05267-z', note: 'An 80% range is narrower than a 95% one would be.' },
  under5_mortality: { level: 90, stated: 'yes', source: 'https://doi.org/10.1136/bmj-2025-088684' },
  neonatal_mortality: { level: 90, stated: 'yes', source: 'https://doi.org/10.1136/bmj-2025-088684' },
};

/** The level of a measure's published range. Falls back to 95, the level nearly all of them use. */
export const levelOf = (key: string): 80 | 90 | 95 => rangeLevels[key]?.level ?? 95;
/** "WHO’s 80% range" */
export const rangeName = (key: string): string => (rangeLevels[key]?.stated === 'no' || !rangeLevels[key] ? 'WHO’s range' : `WHO’s ${rangeLevels[key].level}% range`);
