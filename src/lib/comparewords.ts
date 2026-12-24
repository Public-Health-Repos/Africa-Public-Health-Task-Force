/**
 * The words of "Compare two measures" (/watch/compare/).
 *
 * What each measure is called inside a sentence, which end of it is better, which pairs are tied together by
 * the way WHO works them out, and the questions a reader can start from. No figures in here, so the browser
 * loads it without the data. src/lib/compare.ts turns these words into sentences.
 */

export interface Words {
  key: string;
  /** In the pickers, beside the axis and in the table. */
  name: string;
  /** The same inside a sentence, where the name would not read well there. */
  inside?: string;
  /** Reads on from a number: "48 per 1,000 live births", "84% of people". */
  unit: string;
  /** "Countries with {more} tend to have {less}." */
  more: string;
  less: string;
  /**
   * Which end is better. Left out for HIV prevalence and health spending, where neither is (conditions.ts says why), and
   * for reported cases, where a high number can mean that a country looks harder.
   */
  good?: 'high' | 'low';
  /** Set for a number of people, cases or deaths. The number follows population, so the page shows it per 100,000 people first. */
  count?: string;
}

const PER = 'per 100,000 people';

export const WORDS: Words[] = [
  // Infectious diseases
  { key: 'malaria_incidence', name: 'Malaria cases', unit: 'per 1,000 people at risk', more: 'more malaria', less: 'less malaria', good: 'low' },
  { key: 'malaria_deaths', name: 'Malaria deaths', unit: PER, count: 'estimated deaths', more: 'more malaria deaths', less: 'fewer malaria deaths', good: 'low' },
  { key: 'tb_incidence', name: 'New TB cases', unit: PER, more: 'more TB', less: 'less TB', good: 'low' },
  { key: 'tb_deaths', name: 'TB deaths, people without HIV', inside: 'TB deaths among people without HIV', unit: PER, more: 'more TB deaths', less: 'fewer TB deaths', good: 'low' },
  { key: 'tb_treatment', name: 'TB cases treated', inside: 'the share of TB cases treated', unit: '% of estimated cases', more: 'a higher share of TB cases treated', less: 'a lower share of TB cases treated', good: 'high' },
  { key: 'hiv_incidence', name: 'New HIV infections', unit: 'per 1,000 people without HIV', more: 'more new HIV infections', less: 'fewer new HIV infections', good: 'low' },
  { key: 'hiv_prevalence', name: 'Adults living with HIV', unit: '% of people aged 15 to 49', more: 'more adults living with HIV', less: 'fewer adults living with HIV' },
  { key: 'hiv_deaths', name: 'HIV-related deaths', unit: PER, count: 'estimated deaths', more: 'more HIV-related deaths', less: 'fewer HIV-related deaths', good: 'low' },
  { key: 'art_coverage', name: 'HIV treatment', unit: '% of people with HIV', more: 'a higher share of people with HIV on treatment', less: 'a lower share of people with HIV on treatment', good: 'high' },
  { key: 'hepb_under5', name: 'Hepatitis B in young children', unit: '% of children under 5', more: 'more hepatitis B in young children', less: 'less hepatitis B in young children', good: 'low' },
  { key: 'ntd_interventions', name: 'Need for treatment of neglected tropical diseases', inside: 'the need for treatment of neglected tropical diseases', unit: PER, count: 'people', more: 'more people who need treatment for neglected tropical diseases', less: 'fewer people who need treatment for neglected tropical diseases', good: 'low' },
  { key: 'leprosy_cases', name: 'Leprosy, reported cases', inside: 'reported leprosy', unit: PER, count: 'reported cases', more: 'more reported leprosy', less: 'less reported leprosy' },
  { key: 'wash_mortality', name: 'Deaths from unsafe water and hygiene', unit: PER, more: 'more deaths from unsafe water and hygiene', less: 'fewer deaths from unsafe water and hygiene', good: 'low' },
  // Vaccine-preventable diseases
  { key: 'measles_cases', name: 'Measles, reported cases', inside: 'reported measles', unit: PER, count: 'reported cases', more: 'more reported measles', less: 'less reported measles' },
  { key: 'mcv1', name: 'Measles vaccine, first dose', inside: 'measles vaccine coverage (first dose)', unit: '% of one-year-olds', more: 'higher measles vaccine coverage (first dose)', less: 'lower measles vaccine coverage (first dose)', good: 'high' },
  { key: 'mcv2', name: 'Measles vaccine, second dose', inside: 'measles vaccine coverage (second dose)', unit: '% of children', more: 'higher measles vaccine coverage (second dose)', less: 'lower measles vaccine coverage (second dose)', good: 'high' },
  { key: 'dtp3', name: 'DTP3 vaccine', inside: 'DTP3 vaccine coverage', unit: '% of one-year-olds', more: 'higher DTP3 vaccine coverage', less: 'lower DTP3 vaccine coverage', good: 'high' },
  { key: 'hepb3', name: 'Hepatitis B vaccine, third dose', inside: 'hepatitis B vaccine coverage', unit: '% of one-year-olds', more: 'higher hepatitis B vaccine coverage', less: 'lower hepatitis B vaccine coverage', good: 'high' },
  { key: 'diphtheria_cases', name: 'Diphtheria, reported cases', inside: 'reported diphtheria', unit: PER, count: 'reported cases', more: 'more reported diphtheria', less: 'less reported diphtheria' },
  { key: 'yellow_fever_cases', name: 'Yellow fever, reported cases', inside: 'reported yellow fever', unit: PER, count: 'reported cases', more: 'more reported yellow fever', less: 'less reported yellow fever' },
  { key: 'rubella_cases', name: 'Rubella, reported cases', inside: 'reported rubella', unit: PER, count: 'reported cases', more: 'more reported rubella', less: 'less reported rubella' },
  { key: 'neonatal_tetanus_cases', name: 'Tetanus in newborns, reported cases', inside: 'reported tetanus in newborns', unit: PER, count: 'reported cases', more: 'more reported tetanus in newborns', less: 'less reported tetanus in newborns' },
  // Chronic diseases
  { key: 'ncd_premature', name: 'Early death from chronic disease', unit: '% chance between ages 30 and 70', more: 'a higher risk of early death from chronic disease', less: 'a lower risk of early death from chronic disease', good: 'low' },
  { key: 'diabetes', name: 'Diabetes', unit: '% of adults, adjusted for age', more: 'more diabetes', less: 'less diabetes', good: 'low' },
  { key: 'hypertension', name: 'Hypertension', unit: '% of adults aged 30 to 79, adjusted for age', more: 'more hypertension', less: 'less hypertension', good: 'low' },
  { key: 'hypertension_diagnosed', name: 'Hypertension diagnosed', inside: 'the share of hypertension diagnosed', unit: '% of adults with hypertension, adjusted for age', more: 'a higher share of hypertension diagnosed', less: 'a lower share of hypertension diagnosed', good: 'high' },
  { key: 'hypertension_controlled', name: 'Hypertension under control', inside: 'the share of hypertension under control', unit: '% of adults with hypertension, adjusted for age', more: 'a higher share of hypertension under control', less: 'a lower share of hypertension under control', good: 'high' },
  { key: 'suicide', name: 'Suicide', unit: PER, more: 'a higher suicide rate', less: 'a lower suicide rate', good: 'low' },
  // Risk factors and environment
  { key: 'obesity', name: 'Obesity', unit: '% of adults, adjusted for age', more: 'more obesity', less: 'less obesity', good: 'low' },
  { key: 'tobacco', name: 'Tobacco use', unit: '% of people aged 15 and over, adjusted for age', more: 'more tobacco use', less: 'less tobacco use', good: 'low' },
  { key: 'alcohol', name: 'Alcohol', unit: 'litres of pure alcohol per adult a year, three-year average', more: 'more alcohol drunk per adult', less: 'less alcohol drunk per adult', good: 'low' },
  { key: 'air_pollution_deaths', name: 'Deaths from air pollution', unit: 'per 100,000 people, adjusted for age', more: 'more deaths from air pollution', less: 'fewer deaths from air pollution', good: 'low' },
  { key: 'road_deaths', name: 'Road deaths', unit: PER, more: 'more road deaths', less: 'fewer road deaths', good: 'low' },
  { key: 'water_basic', name: 'Basic drinking water', unit: '% of people', more: 'better access to basic drinking water', less: 'poorer access to basic drinking water', good: 'high' },
  { key: 'sanitation_basic', name: 'Basic sanitation', unit: '% of people', more: 'better access to basic sanitation', less: 'poorer access to basic sanitation', good: 'high' },
  // Mothers, children and nutrition
  { key: 'maternal_mortality', name: 'Deaths of mothers', unit: 'per 100,000 live births', more: 'more deaths of mothers', less: 'fewer deaths of mothers', good: 'low' },
  { key: 'under5_mortality', name: 'Deaths under five', unit: 'per 1,000 live births', more: 'more deaths under five', less: 'fewer deaths under five', good: 'low' },
  { key: 'neonatal_mortality', name: 'Newborn deaths', unit: 'per 1,000 live births', more: 'more newborn deaths', less: 'fewer newborn deaths', good: 'low' },
  { key: 'stunting', name: 'Stunting in young children', unit: '% of children under 5', more: 'more stunting in young children', less: 'less stunting in young children', good: 'low' },
  { key: 'anaemia_women', name: 'Anaemia in women', unit: '% of women aged 15 to 49', more: 'more anaemia in women', less: 'less anaemia in women', good: 'low' },
  // Life expectancy and health systems
  { key: 'life_expectancy', name: 'Life expectancy', unit: 'years', more: 'higher life expectancy', less: 'lower life expectancy', good: 'high' },
  { key: 'healthy_life_expectancy', name: 'Healthy life expectancy', unit: 'years', more: 'higher healthy life expectancy', less: 'lower healthy life expectancy', good: 'high' },
  { key: 'uhc_index', name: 'Universal health coverage index', inside: 'the universal health coverage index', unit: 'out of 100', more: 'a higher universal health coverage index', less: 'a lower universal health coverage index', good: 'high' },
  { key: 'doctors', name: 'Doctors', inside: 'the number of doctors', unit: 'per 10,000 people', more: 'more doctors', less: 'fewer doctors', good: 'high' },
  { key: 'nurses', name: 'Nurses and midwives', inside: 'the number of nurses and midwives', unit: 'per 10,000 people', more: 'more nurses and midwives', less: 'fewer nurses and midwives', good: 'high' },
  { key: 'health_spending', name: 'Health spending', unit: '% of the economy (GDP)', more: 'more of the economy spent on health', less: 'less of the economy spent on health' },
  { key: 'out_of_pocket', name: 'Health costs paid by patients', unit: '% of health spending', more: 'a higher share of health costs paid by patients', less: 'a lower share of health costs paid by patients', good: 'low' },
];

/** Measures on the site that this tool leaves out, and why. */
export const LEFT_OUT: Record<string, string> = {
  sleeping_sickness: 'Sleeping sickness is left out: no year has figures for 25 countries or more.',
};

export const wordsOf = new Map(WORDS.map((w) => [w.key, w]));

/** A measure’s name inside a sentence: "basic drinking water", "reported measles", but "HIV treatment" with its capitals. */
export const inText = (w: Words): string => w.inside ?? (/^[A-Z]{2}/.test(w.name) ? w.name : w.name.charAt(0).toLowerCase() + w.name.slice(1));

// ------------------------------------------------------------------ Pairs that are tied together

const IMR = 'https://www.who.int/data/gho/indicator-metadata-registry/imr-details/';
const GHE = 'https://www.who.int/docs/default-source/gho-documents/global-health-estimates/';
const LIFE_TABLES = `${GHE}ghe2023_lifetable_methods.pdf`;
const CAUSES = `${GHE}ghe2023_cod_methods.pdf`;
const TB_APPENDIX = 'https://www.who.int/docs/default-source/hq-tuberculosis/technical-appendix-global-tuberculosis-report-2026.pdf';
const COVERAGE = 'https://www.who.int/docs/default-source/gho-documents/tracking-universal-health-coverage-global-report-2025.pdf';
const WATER = 'https://www.who.int/docs/default-source/wash-documents/burden-of-disease/wash-burden-of-disease_2000-2023_launch-version-261207.pdf';
const ANAEMIA = 'https://www.who.int/docs/default-source/anaemia/anaemia-estimates/anaemia-who-standard-methodology-sdg-2.2.3.pdf';

export interface Tie {
  a: string[];
  b: string[];
  /** One line, in plain words. */
  says: string;
  /** Where WHO, or the authors of the estimates, say so. */
  link: string;
}

const LIFE = ['life_expectancy', 'healthy_life_expectancy'];
const CHILD = ['under5_mortality', 'neonatal_mortality'];
const HIV = ['hiv_incidence', 'hiv_prevalence', 'hiv_deaths', 'art_coverage'];
const PRESSURE = ['hypertension', 'hypertension_diagnosed', 'hypertension_controlled'];
const BY_CAUSE = ['ncd_premature', 'suicide', 'wash_mortality', 'air_pollution_deaths'];
const VACCINES = ['mcv1', 'mcv2', 'dtp3', 'hepb3'];
const BUILT_IN = 'Part of any link is built in.';

/**
 * Pairs where one measure is used to work out the other, or where both come out of the same model. A link between
 * them says little about the world. Each was read in WHO’s own description of its method, or in the paper WHO names,
 * on 23 December 2026. The first match is used, so the closest tie comes first.
 */
export const TIES: Tie[] = [
  { a: ['life_expectancy'], b: ['healthy_life_expectancy'], says: 'WHO works out healthy life expectancy from the same life tables as life expectancy, so the two are certain to move together.', link: `${IMR}7752` },
  { a: LIFE, b: CHILD, says: 'Life expectancy is worked out from death rates at every age, and deaths of young children are among them. The two are certain to be linked.', link: LIFE_TABLES },
  { a: LIFE, b: HIV, says: `WHO fits its life tables to the HIV deaths that UNAIDS estimates, and this HIV figure comes from the same model. ${BUILT_IN}`, link: LIFE_TABLES },
  { a: LIFE, b: ['tb_deaths', 'malaria_deaths', 'maternal_mortality', 'road_deaths', ...BY_CAUSE], says: `Life expectancy is worked out from death rates, and these deaths are among them. ${BUILT_IN}`, link: `${IMR}2977` },
  { a: ['under5_mortality'], b: ['neonatal_mortality'], says: 'The newborn figure is modelled from deaths under five, and newborn deaths are part of them. The two are certain to move together.', link: `${IMR}67` },
  { a: ['under5_mortality'], b: ['malaria_deaths'], says: `Where malaria is common, WHO works out malaria deaths as a share of all deaths of young children. ${BUILT_IN}`, link: `${IMR}4650` },
  { a: CHILD, b: ['wash_mortality', 'air_pollution_deaths'], says: `WHO works out these deaths as a share of deaths by cause. For young children, those come from the same estimates of child deaths. ${BUILT_IN}`, link: CAUSES },
  { a: ['malaria_deaths'], b: ['wash_mortality', 'air_pollution_deaths'], says: `For young children, WHO works out both as shares of the same estimates of child deaths. ${BUILT_IN}`, link: CAUSES },
  { a: ['malaria_incidence'], b: ['malaria_deaths'], says: 'WHO works out malaria deaths from malaria cases, or from how common malaria is. The two are certain to move together.', link: `${IMR}4650` },
  { a: ['tb_incidence'], b: ['tb_deaths'], says: 'Where deaths are not well recorded, WHO works out TB deaths from TB cases. The two are certain to move together.', link: `${IMR}17` },
  { a: ['tb_incidence'], b: ['tb_treatment'], says: 'The share treated is the number treated divided by the estimated number of cases, so one figure is part of the other.', link: `${IMR}1422` },
  { a: ['tb_treatment'], b: ['tb_deaths'], says: `Where deaths are not well recorded, WHO works out TB deaths from how many cases are treated and how many are not. ${BUILT_IN}`, link: TB_APPENDIX },
  { a: ['tb_incidence'], b: ['hiv_incidence', 'hiv_prevalence', 'hiv_deaths'], says: 'In some countries WHO takes HIV into account when it estimates TB cases. A small part of any link could come from that.', link: TB_APPENDIX },
  { a: ['uhc_index'], b: ['tb_incidence', 'tb_deaths'], says: `In some countries WHO uses this index to estimate how many TB cases are missed. ${BUILT_IN}`, link: `${IMR}20` },
  { a: ['uhc_index'], b: ['doctors', 'nurses'], says: `The number of doctors, nurses and midwives is one of the 14 parts of this index. ${BUILT_IN}`, link: COVERAGE },
  { a: ['uhc_index'], b: ['tobacco'], says: `The share of people who do not use tobacco is one of the 14 parts of this index. ${BUILT_IN}`, link: COVERAGE },
  { a: ['uhc_index'], b: ['dtp3', 'tb_treatment', 'art_coverage', 'sanitation_basic'], says: `This measure is one of the 14 parts of the index. ${BUILT_IN}`, link: COVERAGE },
  { a: ['uhc_index'], b: ['mcv1', 'mcv2', 'hepb3'], says: `Coverage of the DTP3 vaccine is one of the 14 parts of this index, and it is estimated from the same reports as this vaccine. ${BUILT_IN}`, link: COVERAGE },
  { a: ['uhc_index'], b: PRESSURE, says: `Treatment of hypertension is one of the 14 parts of this index, and is estimated from the same surveys. ${BUILT_IN}`, link: COVERAGE },
  { a: HIV, b: HIV, says: `Both come out of the same UNAIDS model of each country’s HIV epidemic. ${BUILT_IN}`, link: `${IMR}334` },
  { a: ['wash_mortality'], b: ['water_basic', 'sanitation_basic'], says: 'WHO works out these deaths from how many people have safe water and sanitation. That comes from the same WHO and UNICEF programme as this measure, so the two are certain to be linked.', link: WATER },
  { a: ['water_basic'], b: ['sanitation_basic'], says: 'WHO and UNICEF work out both from the same household surveys and censuses. A survey that is off would be off for both, which could add to a link.', link: `${IMR}4818` },
  { a: ['air_pollution_deaths'], b: ['ncd_premature'], says: `WHO works out air pollution deaths as a share of deaths from diseases such as stroke, heart disease and lung disease. Those deaths are counted on both sides. ${BUILT_IN}`, link: `${IMR}2259` },
  { a: ['maternal_mortality'], b: BY_CAUSE, says: 'Both start from WHO’s totals of how many people die in each country. Deaths of mothers are worked out as a share of deaths among women aged 15 to 49. Part of any link could come from that.', link: CAUSES },
  { a: BY_CAUSE, b: BY_CAUSE, says: 'Both start from WHO’s estimates of deaths by cause, which have to add up to one total for each country. Part of any link could come from that.', link: CAUSES },
  { a: ['hepb_under5'], b: ['hepb3'], says: `WHO’s model of hepatitis B in children uses vaccine coverage. ${BUILT_IN}`, link: `${IMR}4985` },
  { a: VACCINES, b: VACCINES, says: `WHO and UNICEF estimate vaccine coverage from the same reports and surveys, and compare one vaccine with another. ${BUILT_IN}`, link: `${IMR}95` },
  { a: PRESSURE, b: PRESSURE, says: `Both come from the same surveys of blood pressure. ${BUILT_IN}`, link: `${IMR}5657` },
  { a: ['health_spending'], b: ['out_of_pocket'], says: `Both are worked out from the same total for health spending. ${BUILT_IN}`, link: `${IMR}4965` },
  { a: ['hiv_deaths'], b: ['maternal_mortality'], says: 'Some deaths of pregnant women with HIV are counted on both sides. A small part of any link is built in.', link: CAUSES },
  { a: ['anaemia_women'], b: ['obesity'], says: `WHO’s model of anaemia uses how common overweight is. ${BUILT_IN}`, link: ANAEMIA },
  { a: ['obesity', 'diabetes'], b: ['obesity', 'diabetes', ...PRESSURE], says: 'One research group estimated both. Where a country has few surveys, its figures come partly from other countries, above all in the same region. That could add to a link.', link: 'https://doi.org/10.1038/s41586-026-10383-0' },
  { a: ['ncd_premature', 'suicide'], b: ['obesity', 'diabetes', 'tobacco', 'alcohol', ...PRESSURE], says: 'For nearly every African country WHO lacks usable records of what people died of. It fills the gap with models that use other measures, so part of any link could come from that.', link: CAUSES },
];

/**
 * Measures whose WHO model already has the wealth of a country in it, so that taking GDP out of a link takes out part of
 * the figure itself, and what that model uses. For deaths of mothers WHO's own page names GDP per person (`${IMR}26`). The
 * model of anaemia uses the socio-demographic index, made of income, schooling and births to young women (ANAEMIA). Other models may use one of them too
 * where WHO does not say so.
 */
export const WITH_INCOME: Record<string, string> = { maternal_mortality: 'GDP per person', anaemia_women: 'an index with income in it' };

export const tieOf = (x: string, y: string): Tie | undefined => TIES.find((t) => (t.a.includes(x) && t.b.includes(y)) || (t.a.includes(y) && t.b.includes(x)));

// ------------------------------------------------------------------ Good questions

export interface Question {
  id: string;
  /** Up the side. */
  y: string;
  /** Along the bottom. */
  x: string;
  ask: string;
  /**
   * What a careless reader would get wrong. 'income' adds the link among countries with a similar GDP per person; 'within' adds
   * in how many countries the years point the other way. Left unsaid when the figures no longer show it.
   */
  trap?: { says: string; proof: 'income' | 'within' };
}

/** Picked from all 1,081 pairs, in this order: a plain link, no link, and links that would mislead. */
export const QUESTIONS: Question[] = [
  { id: 'water', y: 'under5_mortality', x: 'water_basic', ask: 'Do fewer young children die where more people have basic water?' },
  { id: 'spending', y: 'life_expectancy', x: 'health_spending', ask: 'Does spending more of the economy on health go with longer lives?' },
  { id: 'nurses', y: 'maternal_mortality', x: 'nurses', ask: 'Do more nurses go with fewer mothers dying?' },
  { id: 'sugar', y: 'diabetes', x: 'obesity', ask: 'Where obesity is common, is diabetes common too?' },
  { id: 'malaria', y: 'under5_mortality', x: 'malaria_incidence', ask: 'Do more young children die where malaria is common?' },
  { id: 'treatment', y: 'hiv_deaths', x: 'art_coverage', ask: 'Do fewer people die of HIV where more are on treatment?', trap: { says: 'This does not show that treatment fails.', proof: 'within' } },
  { id: 'wealth', y: 'obesity', x: 'water_basic', ask: 'Does better access to water go with more obesity?', trap: { says: 'Water does not make people obese. Both tend to be higher in richer countries.', proof: 'income' } },
  { id: 'hivtb', y: 'tb_incidence', x: 'hiv_prevalence', ask: 'Where HIV is common, is TB common too?' },
];
export const START = QUESTIONS[0];
