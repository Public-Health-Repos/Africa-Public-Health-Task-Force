/**
 * How each measure is said: its name in the middle of a sentence, and the words that follow
 * its number ("44% of one-year-olds"). Written by hand, because names cut out of a label and
 * set in small letters gave "dTP3 vaccine" and "tB incidence". No data in here, so the tests
 * can check that every measure has an entry (tests/places.test.mjs).
 */
import { fmtDate, inSentence } from './format.ts';

export { listed } from './format.ts';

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
  diabetes: { name: 'diabetes', after: `${adults}, adjusted for age` },
  hypertension: { name: 'high blood pressure', after: '% of adults aged 30 to 79, adjusted for age' },
  hypertension_diagnosed: { name: 'finding high blood pressure', after: `${adults} who have it, adjusted for age` },
  hypertension_controlled: { name: 'control of high blood pressure', after: `${adults} who have it, adjusted for age` },
  suicide: { name: 'suicide', after: ' per 100,000 people' },
  obesity: { name: 'obesity', after: `${adults}, adjusted for age` },
  tobacco: { name: 'tobacco use', after: '% of people aged 15 and over, adjusted for age' },
  alcohol: { name: 'alcohol', after: ' litres of pure alcohol per adult a year, three-year average' },
  air_pollution_deaths: { name: 'deaths from air pollution', after: ' per 100,000 people, adjusted for age' },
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

interface Dated { year: number; value: number }
/**
 * "About 5.7 million people lived in Liberia in 2025. 39 in every 100 were under 15, and about 3 in 100 were 65 or older."
 * A share from another year than the number of people gives its own year.
 */
export function sayPeople(name: string, people: string, year: number, under15?: Dated | null, over65?: Dated | null): string {
  const first = `About ${people} people lived in ${name} in ${year}.`;
  if (!under15 || !over65) return first;
  const own = (d: Dated) => (d.year === year ? '' : ` in ${d.year}`);
  return `${first} ${Math.round(under15.value)} in every 100 were under 15${own(under15)}, and about ${over65.value < 1.5 ? '1 in 100 was' : `${Math.round(over65.value)} in 100 were`} 65 or older${own(over65)}.`;
}
/** WHO’s figure is the chance of dying before the age of five at the death rates of one year, so the year is a part of it. */
export const sayUnderFive = ({ year, value }: Dated): string => `At ${year} death rates, about 1 child in ${Math.round(1000 / value)} dies before the age of five.`;

/** A disease after "on": "cholera", "a cluster of community deaths". */
export const called = (disease: string): string => (/^Cluster\b/.test(disease) ? `a ${inSentence(disease)}` : inSentence(disease));

/** One outbreak in a country, as its notices tell it. `over`: WHO has said, in a notice of that day, that the outbreak there has ended. */
interface Told { disease: string; notices: unknown[]; latest: { date: string }; over?: { said: string } }
/**
 * The notices with one country in their title, in short sentences: "In the last two years, WHO has published outbreak notices
 * about Kenya. The last one on measles came on 26 Apr 2025. It said that the outbreak in Kenya was over."
 */
export function sayNotices(name: string, told: Told[]): string {
  const ended = (e: Told) => (e.over ? [e.over.said > e.latest.date ? `The outbreak in ${name} has since been declared over.` : `It said that the outbreak in ${name} was over.`] : []);
  const one = told.length === 1 && told[0].notices.length === 1 ? told[0] : undefined;
  if (one) return [`In the last two years, WHO has published one outbreak notice about ${name}, on ${called(one.disease)}.`, `It came on ${fmtDate(one.latest.date)}.`, ...ended(one)].join(' ');
  return [`In the last two years, WHO has published outbreak notices about ${name}.`, ...told.flatMap((e) => [`The ${e.notices.length > 1 ? 'last ' : ''}one on ${called(e.disease)} came on ${fmtDate(e.latest.date)}.`, ...ended(e)])].join(' ');
}

/**
 * Under the number of outbreaks with this country in the title of a notice. "0" would be only half of the truth where a notice
 * about the region or about several parts of the world names it in the text.
 */
export function noticeNote(since: string, regional: number, wider: number): string {
  const more = [regional ? `${regional} more in regional notices` : '', wider ? `${wider === 1 ? 'one wider notice names' : `${wider} wider notices name`} it in the text` : ''].filter(Boolean);
  return more.length ? `Named in the title since ${since}. ${more.map((m) => m[0].toUpperCase() + m.slice(1)).join('. ')}` : `Since ${since}`;
}

/** Words that keep their capital inside a sentence. */
const PROPER = /^(Africa|African|DTP3|TB|HIV|IHR|WHO|Ebola|Universal Health)\b/;
/** The first letter made small, unless the word is a name or a set of initials: "Food safety" → "food safety", "TB treatment" stays. */
export const lowerFirst = (s: string): string => (!s || PROPER.test(s) || /^[A-Z]{2}/.test(s) ? s : s[0].toLowerCase() + s.slice(1));
