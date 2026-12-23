/**
 * How each measure is said: its name in the middle of a sentence, and the words that follow
 * its number ("44% of one-year-olds"). Written by hand, because names cut out of a label and
 * set in small letters gave "dTP3 vaccine" and "tB incidence". No data in here, so the tests
 * can check that every measure has an entry (tests/places.test.mjs).
 */
interface Said {
  /** Stands after "for" or "on": "for new HIV infections". */
  name: string;
  /** What follows the number, with its leading space unless it starts with %. */
  after: string;
}
const adults = '% of adults';
const say: Record<string, Said> = {
  malaria_incidence: { name: 'malaria cases', after: ' per 1,000 people at risk' },
  malaria_deaths: { name: 'malaria deaths', after: ' deaths' },
  tb_incidence: { name: 'new TB cases', after: ' per 100,000 people' },
  tb_deaths: { name: 'TB deaths', after: ' per 100,000 people' },
  tb_treatment: { name: 'TB treatment', after: '% of people who fell ill' },
  hiv_incidence: { name: 'new HIV infections', after: ' per 1,000 people without HIV' },
  hiv_prevalence: { name: 'adults living with HIV', after: '% of adults aged 15 to 49' },
  hiv_deaths: { name: 'HIV-related deaths', after: ' deaths' },
  art_coverage: { name: 'HIV treatment', after: '% of people living with HIV' },
  hepb_under5: { name: 'hepatitis B in young children', after: '% of children under 5' },
  ntd_interventions: { name: 'people needing treatment for neglected tropical diseases', after: ' people' },
  leprosy_cases: { name: 'new leprosy cases', after: ' reported cases' },
  sleeping_sickness: { name: 'new sleeping sickness cases', after: ' reported cases' },
  wash_mortality: { name: 'deaths from unsafe water and poor sanitation', after: ' per 100,000 people' },
  measles_cases: { name: 'reported measles cases', after: ' reported cases' },
  mcv1: { name: 'the first measles vaccine dose', after: '% of one-year-olds' },
  mcv2: { name: 'the second measles vaccine dose', after: '% of children' },
  dtp3: { name: 'the DTP3 vaccine', after: '% of one-year-olds' },
  hepb3: { name: 'the hepatitis B vaccine', after: '% of one-year-olds' },
  diphtheria_cases: { name: 'reported diphtheria cases', after: ' reported cases' },
  yellow_fever_cases: { name: 'reported yellow fever cases', after: ' reported cases' },
  rubella_cases: { name: 'reported rubella cases', after: ' reported cases' },
  neonatal_tetanus_cases: { name: 'reported tetanus in newborn babies', after: ' reported cases' },
  ncd_premature: { name: 'early death from chronic disease', after: '% chance between ages 30 and 70' },
  diabetes: { name: 'diabetes', after: adults },
  hypertension: { name: 'high blood pressure', after: '% of adults aged 30 to 79' },
  hypertension_diagnosed: { name: 'finding high blood pressure', after: `${adults} who have it` },
  hypertension_controlled: { name: 'control of high blood pressure', after: `${adults} who have it` },
  suicide: { name: 'suicide', after: ' per 100,000 people' },
  obesity: { name: 'obesity', after: adults },
  tobacco: { name: 'tobacco use', after: '% of people aged 15 and over' },
  alcohol: { name: 'alcohol', after: ' litres of pure alcohol per adult a year' },
  air_pollution_deaths: { name: 'deaths from air pollution', after: ' per 100,000 people' },
  road_deaths: { name: 'road deaths', after: ' per 100,000 people' },
  water_basic: { name: 'basic drinking water', after: '% of people' },
  sanitation_basic: { name: 'basic sanitation', after: '% of people' },
  maternal_mortality: { name: 'deaths in pregnancy and childbirth', after: ' per 100,000 live births' },
  under5_mortality: { name: 'deaths of children under 5', after: ' per 1,000 live births' },
  neonatal_mortality: { name: 'deaths of newborn babies', after: ' per 1,000 live births' },
  stunting: { name: 'stunting in young children', after: '% of children under 5' },
  anaemia_women: { name: 'anaemia in women', after: '% of women aged 15 to 49' },
  life_expectancy: { name: 'life expectancy', after: ' years' },
  healthy_life_expectancy: { name: 'healthy life expectancy', after: ' years' },
  uhc_index: { name: 'health service coverage', after: ' out of 100' },
  doctors: { name: 'the number of doctors', after: ' per 10,000 people' },
  nurses: { name: 'the number of nurses and midwives', after: ' per 10,000 people' },
  health_spending: { name: 'health spending', after: '% of GDP' },
  out_of_pocket: { name: 'health costs paid out of pocket', after: '% of all health spending' },
  /** Doctors, nurses and midwives together: used by one health target. */
  workforce: { name: 'doctors, nurses and midwives', after: ' per 10,000 people' },
};
export const spokenKeys = Object.keys(say);

export const spoken = (key: string): string => say[key].name;
/** What follows the number: "% of one-year-olds", " per 1,000 live births". */
export const unitAfter = (key: string): string => say[key].after;
/** "44" → "44% of one-year-olds". */
export const withUnit = (key: string, figure: string): string => `${figure}${say[key].after}`;
/** The second number of a sentence, after the unit has been said once: "82%", "12". */
export const withSign = (key: string, figure: string): string => `${figure}${say[key].after.startsWith('%') ? '%' : ''}`;
/** The unit without its percent sign: " of one-year-olds", " per 1,000 live births". */
export const afterSign = (key: string): string => say[key].after.replace(/^%/, '');

/** "a", "a and b", "a, b and c". */
export const listed = (xs: string[]): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);

/** Words that keep their capital inside a sentence. */
const PROPER = /^(Africa|African|DTP3|TB|HIV|IHR|WHO|Ebola|Universal Health)\b/;
/** The first letter made small, unless the word is a name or a set of initials: "Food safety" → "food safety", "TB treatment" stays. */
export const lowerFirst = (s: string): string => (!s || PROPER.test(s) || /^[A-Z]{2}/.test(s) ? s : s[0].toLowerCase() + s.slice(1));
