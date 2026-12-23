/**
 * What one figure of each measure says, in a sentence anyone can read.
 *
 * A label and a unit ("Malaria incidence, cases per 1,000 population at risk") are not yet an answer. Here every
 * measure has its own sentence, written once by a person, and the numbers are filled in from the data.
 * No data in here, so pages, browser scripts and tests can all use it. tests/measures.test.mjs checks that every
 * measure on the site has its sentence.
 *
 * In a sentence {v} is the figure, {y} the year, {who} the people it is about, {case|cases} picks one or many, and {a} is
 * "a" or "an".
 */
export interface Words {
  /** The measure's name inside a sentence, where the label would read badly. */
  name?: string;
  /** Follows "In Zambia, …" or "In the middle African country, …". */
  says?: string;
  /** Who a figure is about: both sexes, women, men. */
  who?: [string, string, string];
  /** Written straight after a number in a short place: "192 per 1,000", "45%". */
  unit: string;
  /** How a change is given: as a share of the first figure, or as the difference in the measure's own unit. */
  change?: { by: 'share' } | { by: 'difference'; one: string; many: string };
  /** For a percentage that can be more than 100: what that means. */
  over?: string;
  /** Counts of cases, deaths or people are said in other ways: for a group of countries, for one country, for one that has none, and for several that have none. */
  count?: { all: string; one: string; none: string; zero: string; /** What is counted, after a number. */ unit: [string, string] };
}

const PEOPLE: Words['who'] = ['people', 'women and girls', 'men and boys'];
const ADULTS: Words['who'] = ['adults', 'women', 'men'];
const POINTS = { by: 'difference', one: 'point', many: 'points' } as const;
const YEARS = { by: 'difference', one: 'year', many: 'years' } as const;
const SHARE = { by: 'share' } as const;
/** A disease that countries count and report. {cases} is written out, for example "measles {case|cases}". */
const reported = (cases: string): Words => ({
  unit: ' per 100,000',
  count: {
    all: `{group} reported {v} ${cases} for {y}`,
    one: `{place} reported {v} ${cases} for {y}`,
    none: `{place} reported no ${cases.replace(/\{[^|]*\|([^}]*)\}/g, '$1')} for {y}`,
    zero: '{places} reported none',
    unit: ['case', 'cases'],
  },
});

export const words: Record<string, Words> = {
  // Infectious diseases
  malaria_incidence: { says: 'there {was|were} {v} malaria {case|cases} for every 1,000 people at risk in {y}', unit: ' per 1,000', change: SHARE },
  malaria_deaths: {
    unit: ' per 100,000', change: SHARE,
    count: { all: 'malaria killed an estimated {v} {person|people} in {y} {where}', one: 'malaria killed an estimated {v} {person|people} in {place} in {y}', none: 'WHO estimates that malaria killed no one in {place} in {y}', zero: 'WHO estimates none in {places}', unit: ['death', 'deaths'] },
  },
  tb_incidence: { says: '{v} of every 100,000 people fell ill with TB in {y}', unit: ' per 100,000', change: SHARE },
  tb_deaths: { says: 'there {was|were} {v} TB {death|deaths} for every 100,000 people in {y}, not counting people who also had HIV', unit: ' per 100,000', change: SHARE },
  tb_treatment: { says: '{v}% of the people who fell ill with TB in {y} were diagnosed and treated', unit: '%', change: POINTS, over: 'A figure above 100% means that a country treated more people than WHO thinks fell ill.' },
  hiv_incidence: { says: 'there {was|were} {v} new HIV {infection|infections} for every 1,000 uninfected {who} in {y}', who: PEOPLE, unit: ' per 1,000', change: SHARE },
  hiv_prevalence: { says: '{v}% of adults aged 15 to 49 were living with HIV in {y}', unit: '%', change: POINTS },
  hiv_deaths: {
    unit: ' per 100,000', change: SHARE,
    count: { all: 'an estimated {v} {person|people} died of HIV-related causes in {y} {where}', one: 'an estimated {v} {person|people} died of HIV-related causes in {place} in {y}', none: 'WHO estimates that no one died of HIV-related causes in {place} in {y}', zero: 'WHO estimates none in {places}', unit: ['death', 'deaths'] },
  },
  art_coverage: { says: '{v}% of people living with HIV were on treatment in {y}', unit: '%', change: POINTS },
  hepb_under5: { says: '{v}% of children under five were infected with hepatitis B in {y}', unit: '%', change: POINTS },
  ntd_interventions: {
    unit: ' per 100,000',
    count: { all: '{v} {person|people} needed treatment for neglected tropical diseases in {y} {where}', one: '{v} {person|people} in {place} needed treatment for neglected tropical diseases in {y}', none: 'no one in {place} needed treatment for neglected tropical diseases in {y}', zero: 'no one needed treatment in {places}', unit: ['person', 'people'] },
  },
  leprosy_cases: { ...reported('new {case|cases} of leprosy'), name: 'new cases of leprosy' },
  sleeping_sickness: { ...reported('new {case|cases} of sleeping sickness (the gambiense form)'), name: 'new cases of sleeping sickness' },
  wash_mortality: { says: 'unsafe water, sanitation and hygiene caused {v} {death|deaths} for every 100,000 {who} in {y}', who: PEOPLE, unit: ' per 100,000', change: SHARE },

  // Vaccine-preventable diseases
  measles_cases: reported('measles {case|cases}'),
  mcv1: { says: '{v}% of one-year-olds had received a first dose of measles vaccine in {y}', unit: '%', change: POINTS },
  mcv2: { says: '{v}% of children had received a second dose of measles vaccine by the recommended age in {y}', unit: '%', change: POINTS },
  dtp3: { says: '{v}% of one-year-olds had received all three doses of the vaccine against diphtheria, tetanus and whooping cough (DTP3) in {y}', unit: '%', change: POINTS },
  hepb3: { says: '{v}% of one-year-olds had received all three doses of hepatitis B vaccine in {y}', unit: '%', change: POINTS },
  diphtheria_cases: reported('diphtheria {case|cases}'),
  yellow_fever_cases: reported('yellow fever {case|cases}'),
  rubella_cases: reported('rubella {case|cases}'),
  neonatal_tetanus_cases: reported('{case|cases} of tetanus in newborn babies'),

  // Chronic diseases
  ncd_premature: { says: 'a {who} aged 30 in {y} had {a} {v}% chance of dying before 70 from heart disease, cancer, diabetes or lung disease', who: ['person', 'woman', 'man'], unit: '%', change: POINTS },
  diabetes: { says: '{v}% of {who} had diabetes in {y}', who: ADULTS, unit: '%', change: POINTS },
  hypertension: { says: '{v}% of {who} aged 30 to 79 had high blood pressure in {y}', who: ADULTS, unit: '%', change: POINTS },
  hypertension_diagnosed: { name: 'diagnosed hypertension', says: '{v}% of {who} with high blood pressure had a diagnosis in {y}', who: ADULTS, unit: '%', change: POINTS },
  hypertension_controlled: { name: 'hypertension under control', says: '{v}% of {who} with high blood pressure had it under control in {y}', who: ADULTS, unit: '%', change: POINTS },
  suicide: { says: 'there {was|were} {v} {death|deaths} by suicide for every 100,000 {who} in {y}', who: PEOPLE, unit: ' per 100,000', change: SHARE },

  // Risk factors and environment
  obesity: { says: '{v}% of {who} were living with obesity in {y}', who: ADULTS, unit: '%', change: POINTS },
  tobacco: { says: '{v}% of {who} aged 15 and over used tobacco in {y}', who: ['people', 'women', 'men'], unit: '%', change: POINTS },
  alcohol: { says: 'people aged 15 and over drank {v} {litre|litres} of pure alcohol each in {y}, on average', unit: ' litres', change: { by: 'difference', one: 'litre', many: 'litres' } },
  air_pollution_deaths: { says: 'air pollution caused {v} {death|deaths} for every 100,000 people in {y}', unit: ' per 100,000', change: SHARE },
  road_deaths: { says: 'there {was|were} {v} road {death|deaths} for every 100,000 {who} in {y}', who: PEOPLE, unit: ' per 100,000', change: SHARE },
  water_basic: { says: '{v}% of people had at least basic drinking water in {y}', unit: '%', change: POINTS },
  sanitation_basic: { says: '{v}% of people had at least basic sanitation in {y}', unit: '%', change: POINTS },

  // Mothers, children and nutrition
  maternal_mortality: { says: '{v} {woman|women} died from causes linked to pregnancy or birth for every 100,000 live births in {y}', unit: ' per 100,000 births', change: SHARE },
  under5_mortality: { says: 'for every 1,000 babies born alive, {v} {child|children} died before the age of five in {y}', unit: ' per 1,000 births', change: SHARE },
  neonatal_mortality: { says: 'for every 1,000 babies born alive in {y}, {v} died in their first 28 days', unit: ' per 1,000 births', change: SHARE },
  stunting: { says: '{v}% of {who} under five were too short for their age in {y}', who: ['children', 'girls', 'boys'], unit: '%', change: POINTS },
  anaemia_women: { says: '{v}% of women aged 15 to 49 had anaemia in {y}', unit: '%', change: POINTS },

  // Life expectancy and health systems
  life_expectancy: { says: 'a {who} born in {y} could expect to live {v} years', who: ['baby', 'baby girl', 'baby boy'], unit: ' years', change: YEARS },
  healthy_life_expectancy: { says: 'a {who} born in {y} could expect {v} years in full health', who: ['baby', 'baby girl', 'baby boy'], unit: ' years', change: YEARS },
  uhc_index: { name: 'the universal health coverage index', says: 'the score for essential health services was {v} out of 100 in {y}', unit: ' out of 100', change: POINTS },
  doctors: { says: 'there {was|were} {v} {doctor|doctors} for every 10,000 people in {y}', unit: ' per 10,000', change: SHARE },
  nurses: { says: 'there were {v} nurses and midwives for every 10,000 people in {y}', unit: ' per 10,000', change: SHARE },
  health_spending: { says: 'spending on health was {v}% of the whole economy (GDP) in {y}', unit: '%', change: POINTS },
  out_of_pocket: { says: 'people paid {v}% of all health spending out of their own pockets in {y}', unit: '%', change: POINTS },
};

/** The measure's name inside a sentence: "malaria deaths", "HIV prevalence, ages 15 to 49", "DTP3 vaccine coverage". */
export const nameInText = (m: { key: string; label: string }): string => words[m.key]?.name ?? (/^[A-Z][a-z]/.test(m.label) ? m.label[0].toLowerCase() + m.label.slice(1) : m.label);
/** A unit in plain words: "Cases per 1,000 people at risk". */
export const unitInText = (unit: string): string => {
  const t = unit.replace(/\bpopulation\b/g, 'people').replace(/^index, 0 to 100$/, 'score from 0 to 100').replace(/^per /, 'number per ').replace(/^% with surface antigen$/, '% of children under five who are infected');
  return t[0].toUpperCase() + t.slice(1);
};

/**
 * Figures that WHO gives only as a limit. It prints its smallest HIV figures as "<0.1" or "<500" and its highest share of
 * people on treatment as ">98", while its open data give the number alone. So a figure that sits exactly on one of these
 * means "500 or fewer", "98 or more". Checked against WHO's own text for all 48 measures on 23 December 2026: no other
 * measure has such figures, and every number of deaths that sits on one of these is printed with a "<".
 */
export const only: Record<string, { atMost?: number[]; atLeast?: number[] }> = {
  hiv_incidence: { atMost: [0.01, 0.1] },
  hiv_prevalence: { atMost: [0.1] },
  hiv_deaths: { atMost: [100, 200, 500] },
  art_coverage: { atLeast: [98] },
};
