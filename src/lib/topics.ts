/**
 * The disease atlas: one entry per topic under /watch/diseases/.
 * Each topic lists the indicators it draws on (keys from scripts/fetch-data.mjs).
 * The first indicator is the one shown when the page opens.
 */
export interface Topic {
  slug: string;
  name: string;
  /** Family id from `families` in lib/data.ts. */
  family: string;
  lede: string;
  indicators: string[];
  reading: string[];
  caveats: string[];
  /** The WHO fact sheets that the notes above were checked against: the last part of each sheet's address. */
  facts: string[];
  /** A figure that readers look for and our files do not have: read from its source on a day, with a link. */
  beside?: { text: string; source: string; href: string; read: string };
  model?: { slug: string; label: string };
}

const FACT_NAMES: Record<string, string> = {
  'hiv-aids': 'HIV',
  'hepatitis-b': 'Hepatitis B',
  'trypanosomiasis-human-african-(sleeping-sickness)': 'Sleeping sickness',
  'household-air-pollution-and-health': 'Household air pollution',
  'ambient-(outdoor)-air-quality-and-health': 'Outdoor air pollution',
  'universal-health-coverage-(uhc)': 'Universal health coverage',
};
export const factSheet = (id: string) => ({ name: FACT_NAMES[id] ?? id.charAt(0).toUpperCase() + id.slice(1).replace(/-/g, ' '), href: `https://www.who.int/news-room/fact-sheets/detail/${id}` });

const EST = 'These are modelled estimates, not counts. WHO and its partners revise the whole series as methods and data improve, so past values can change.';
const NAT = 'National figures hide large differences between districts, and between rich and poor households.';
const REP = 'Reported cases are what countries notified to WHO. They reflect the strength of surveillance as much as the amount of disease, and the most recent year is often incomplete.';

export const topics: Topic[] = [
  // ---- Infectious diseases
  {
    slug: 'malaria',
    name: 'Malaria',
    family: 'Infectious diseases',
    lede: 'How many people catch malaria, and how many die of it, in every African country that WHO makes estimates for.',
    indicators: ['malaria_incidence', 'malaria_deaths'],
    reading: [
      'Incidence is expressed per 1,000 people at risk, so countries can be compared whatever their size.',
      'Deaths come first for every 100,000 people, so large and small countries can be compared. “Number” shows how many people died, and there large countries lead.',
      'Watch for a flat line after years of decline. It means the fight against malaria has stopped gaining ground.',
    ],
    caveats: [EST, 'WHO lists some countries as free of malaria, such as Algeria, Cabo Verde and Egypt. They are shown as 0 or close to 0, or have no figure.', NAT],
    facts: ['malaria'],
    model: { slug: 'malaria-effective-coverage', label: 'How many bed nets still protect' },
  },
  {
    slug: 'tuberculosis',
    name: 'Tuberculosis',
    family: 'Infectious diseases',
    lede: 'How many people fall ill with tuberculosis, how many die, and how many are found and treated.',
    indicators: ['tb_incidence', 'tb_deaths', 'tb_treatment'],
    reading: [
      'Incidence counts new and relapse cases arising each year, whether or not they were diagnosed.',
      'Treatment coverage is the share of those estimated cases that were found and started on treatment. The gap is the people the system missed.',
      'Tuberculosis changes slowly, so a sustained fall of a few percent a year is real progress. High incidence in southern Africa is closely tied to HIV.',
    ],
    caveats: [EST, 'The death rate shown excludes people living with HIV, whose tuberculosis deaths are counted as HIV deaths.', NAT],
    facts: ['tuberculosis'],
  },
  {
    slug: 'hiv',
    name: 'HIV',
    family: 'Infectious diseases',
    lede: 'New infections, people living with HIV, deaths and treatment. With treatment, HIV has become a condition people can live with for a long time.',
    indicators: ['hiv_prevalence', 'hiv_incidence', 'hiv_deaths', 'art_coverage'],
    reading: [
      'Prevalence stays high when treatment works, because people with HIV live longer. Read it together with new infections and deaths.',
      'New infections per 1,000 uninfected people show how fast HIV is still spreading.',
      'Antiretroviral coverage is the share of people living with HIV who receive treatment. New infections can be compared for women and men in the explorer.',
    ],
    caveats: [EST, 'Estimates come from UNAIDS and WHO models fitted to surveys and programme data. A few countries have no published estimate.', NAT],
    facts: ['hiv-aids'],
  },
  {
    slug: 'hepatitis-b',
    name: 'Hepatitis B',
    family: 'Infectious diseases',
    lede: 'Infection in young children, and the vaccine that prevents it. Long-term infection is a major cause of liver cancer.',
    indicators: ['hepb_under5', 'hepb3'],
    reading: [
      'Infection in children under five shows whether transmission from mother to child and in early childhood has been interrupted.',
      'Three doses of vaccine in infancy protect for at least 20 years, and probably for life. A dose within 24 hours of birth protects babies of infected mothers.',
      'The world’s goal for 2030 is that no more than 0.1% of children under five are infected.',
    ],
    caveats: ['Many countries have few blood surveys of children under five, so the estimates rest partly on a model.', 'Coverage figures are WHO and UNICEF estimates, revised every year.', NAT],
    facts: ['hepatitis-b'],
  },
  {
    slug: 'neglected-tropical-diseases',
    name: 'Neglected tropical diseases',
    family: 'Infectious diseases',
    lede: 'People needing treatment for diseases such as lymphatic filariasis, river blindness, bilharzia and trachoma, with leprosy and sleeping sickness.',
    indicators: ['ntd_interventions', 'leprosy_cases', 'sleeping_sickness'],
    reading: [
      'The map and the list show it for every 100,000 people. “Number” counts the people, and there large countries have large numbers.',
      'It falls when a disease has been stopped in a district and treatment there is no longer needed.',
      'Sleeping sickness has fallen from more than 26,000 reported cases in 2001 to a few hundred a year. It is one of the successes of African public health.',
    ],
    caveats: ['People needing treatment is compiled by WHO from country programme reports.', REP, 'The sleeping sickness figures cover the gambiense form, which is found in 24 countries of West and Central Africa.'],
    facts: ['lymphatic-filariasis', 'schistosomiasis', 'onchocerciasis', 'trachoma', 'leprosy', 'trypanosomiasis-human-african-(sleeping-sickness)'],
  },
  {
    slug: 'water-sanitation-and-diarrhoeal-disease',
    name: 'Water, sanitation and diarrhoeal disease',
    family: 'Infectious diseases',
    lede: 'Deaths from unsafe water, sanitation and hygiene, and the services that prevent cholera, typhoid and diarrhoea.',
    indicators: ['wash_mortality', 'water_basic', 'sanitation_basic'],
    reading: [
      'WHO counts chest infections because they are linked to poor hand washing, and child malnutrition because repeated diarrhoea adds to it.',
      'Basic drinking water means an improved source within a 30-minute round trip. Basic sanitation means an improved toilet not shared with other households.',
      'Cholera spreads through dirty water. Where both are low, a flood can start an outbreak.',
    ],
    caveats: ['The deaths are estimates for people of all ages, not counts from death certificates.', EST, 'Current cholera case counts are not published as open, machine-readable data, so they are not shown here.'],
    facts: ['drinking-water', 'sanitation', 'diarrhoeal-disease', 'cholera'],
    model: { slug: 'cholera-water-and-flood', label: 'Cholera, water and flood' },
  },
  // ---- Vaccine-preventable diseases
  {
    slug: 'measles',
    name: 'Measles and rubella',
    family: 'Vaccine-preventable diseases',
    lede: 'Measles vaccine coverage, with reported measles and rubella cases. A measles outbreak is often the first sign of gaps in routine vaccination.',
    indicators: ['mcv1', 'measles_cases', 'rubella_cases'],
    reading: [
      'Measles spreads so easily that at least 95% of children need two doses of vaccine to stop it. The map shows the first dose only, so the real gap is wider.',
      'Reported cases reflect both real outbreaks and the strength of surveillance. A country that finds many cases may simply be looking harder.',
      'Watch for dips in coverage. An outbreak often comes a few years later, once enough unvaccinated children have built up.',
    ],
    caveats: ['Coverage figures are WHO and UNICEF estimates, revised every year.', REP],
    facts: ['measles', 'rubella', 'immunization-coverage'],
    model: { slug: 'measles-school', label: 'Measles in one school: watch one case spread' },
  },
  {
    slug: 'diphtheria-and-tetanus',
    name: 'Diphtheria and tetanus',
    family: 'Vaccine-preventable diseases',
    lede: 'Coverage with three doses of the diphtheria, tetanus and pertussis vaccine, with reported diphtheria and neonatal tetanus.',
    indicators: ['dtp3', 'diphtheria_cases', 'neonatal_tetanus_cases'],
    reading: [
      'Three doses of this vaccine by a child\'s first birthday is the standard measure of whether routine immunisation is reaching children.',
      'Diphtheria returns where too few children have been vaccinated for years.',
      'Tetanus in newborn babies happens when the mother was not vaccinated and the birth, or the cutting of the cord, was not clean.',
    ],
    caveats: ['Coverage figures are WHO and UNICEF estimates, revised every year.', REP],
    facts: ['diphtheria', 'tetanus', 'immunization-coverage'],
  },
  {
    slug: 'yellow-fever',
    name: 'Yellow fever',
    family: 'Vaccine-preventable diseases',
    lede: 'Reported yellow fever cases. One dose of vaccine protects for life, yet outbreaks still reach cities.',
    indicators: ['yellow_fever_cases'],
    reading: [
      'Yellow fever is spread by mosquitoes. Since 2000 most of Africa’s reported cases were in West and Central Africa. In some years most were elsewhere, as in Angola in 2016.',
      'Most years show few reported cases, with sharp spikes during outbreaks.',
      'A zero can mean no cases, or no laboratory able to confirm them.',
    ],
    caveats: [REP, 'Many infections are mild and never tested, so the true number is higher than the number reported.'],
    facts: ['yellow-fever'],
  },
  // ---- Chronic diseases
  {
    slug: 'heart-disease-cancer-diabetes-lung-disease',
    name: 'Heart disease, cancer and lung disease',
    family: 'Chronic diseases',
    lede: 'The chance that a person of 30 would die before 70 from heart disease, stroke, cancer, diabetes or lung disease.',
    indicators: ['ncd_premature'],
    reading: [
      'The measure is the chance that a 30-year-old would die before 70 from heart or blood vessel disease, cancer, diabetes or chronic lung disease.',
      'It can be compared between countries because it does not depend on how old the population is.',
      'The world’s goal is to cut it by a third between 2015 and 2030. In the explorer you can compare women and men.',
    ],
    caveats: [EST, 'Many African countries have no complete death registration, so these figures lean heavily on models.', NAT],
    facts: ['noncommunicable-diseases'],
  },
  {
    slug: 'hypertension',
    name: 'Hypertension',
    family: 'Chronic diseases',
    lede: 'How common high blood pressure is among adults, how many know they have it, and how many have it under control.',
    indicators: ['hypertension', 'hypertension_diagnosed', 'hypertension_controlled'],
    reading: [
      'Read the three together. Of adults with hypertension, some know they have it, and fewer have it under control. We do not show how many are treated.',
      'All three are adjusted for age. To say how many people live with hypertension, use the figures that WHO calls “crude”, which are not adjusted.',
      'Untreated, hypertension leads to stroke, heart disease and kidney disease. Many people have no symptoms.',
      'A country can be in the middle for how common hypertension is, and still have fewer than one in ten of those adults under control.',
    ],
    caveats: ['Estimates cover adults aged 30 to 79 and currently end in 2019.', EST, NAT],
    facts: ['hypertension'],
  },
  {
    slug: 'diabetes-and-obesity',
    name: 'Diabetes and obesity',
    family: 'Chronic diseases',
    lede: 'How common diabetes and obesity are among adults. Since 2000, obesity has risen in every African country and diabetes in most.',
    indicators: ['diabetes', 'obesity'],
    reading: [
      'Both measures are adjusted for age. To say how many people live with diabetes or obesity, use the figures that WHO calls “crude”, which are not adjusted.',
      'Obesity is a body mass index of 30 or more. In almost every African country it is more common among women than men.',
      'Obesity is most common in North Africa and southern Africa, but it is rising everywhere.',
    ],
    caveats: [EST, 'Estimates are pooled from surveys that are few or old in some countries.', NAT],
    facts: ['diabetes', 'obesity-and-overweight'],
  },
  {
    slug: 'mental-health-and-alcohol',
    name: 'Mental health and alcohol',
    family: 'Chronic diseases',
    lede: 'Suicide rates and how much alcohol people drink. Most mental illness is never counted, so this is only the edge of it.',
    indicators: ['suicide', 'alcohol'],
    reading: [
      'Suicide is the only mental health outcome we show, because WHO estimates it for every country. It is a narrow window onto a much larger burden.',
      'In every African country the rate among men is at least twice the rate among women. The explorer shows both.',
      'Alcohol consumption is recorded and unrecorded alcohol per adult, as an average over three years. A low average can hide heavy drinking among those who drink.',
    ],
    caveats: [EST, 'Suicide is under-recorded wherever it carries legal or social stigma, and few African countries register causes of death completely.', NAT],
    facts: ['suicide', 'alcohol'],
  },
  // ---- Risk factors and environment
  {
    slug: 'tobacco-and-air-pollution',
    name: 'Tobacco and air pollution',
    family: 'Risk factors and environment',
    lede: 'Tobacco use among people aged 15 and over, and deaths attributed to polluted air indoors and outdoors.',
    indicators: ['air_pollution_deaths', 'tobacco'],
    reading: [
      'Deaths from air pollution combine smoke from cooking with solid fuels and outdoor pollution. In much of Africa the kitchen is the larger source.',
      'In every country with a figure, far more men than women use tobacco. The explorer shows both.',
      'Tobacco use has fallen in most African countries since 2000.',
      'Both measures are adjusted for age. Such a rate is made for comparing countries. It does not say how many people died or smoke.',
    ],
    beside: {
      text: 'WHO estimates that air pollution killed about 1.2 million people in the 54 African countries in 2023. That is 81 in every 100,000 people.',
      source: 'WHO, number of deaths from air pollution', href: 'https://www.who.int/data/gho/data/indicators/indicator-details/GHO/ambient-and-household-air-pollution-attributable-deaths', read: '2026-12-23',
    },
    caveats: [EST, 'Tobacco estimates exist for a few years only, and some countries have none.', NAT],
    facts: ['household-air-pollution-and-health', 'ambient-(outdoor)-air-quality-and-health', 'tobacco'],
  },
  {
    slug: 'road-injuries',
    name: 'Road traffic injuries',
    family: 'Risk factors and environment',
    lede: 'Estimated road traffic deaths for every 100,000 people.',
    indicators: ['road_deaths'],
    reading: [
      'Rates are per 100,000 population, not per vehicle, so they understate the risk of each journey.',
      'Worldwide, more than half of those killed were walking, cycling or on a motorcycle.',
      'Worldwide, road crashes are the leading cause of death for people aged 5 to 29.',
    ],
    caveats: [EST, 'Police records capture a fraction of road deaths in many countries, so WHO models the total.', NAT],
    facts: ['road-traffic-injuries'],
  },
  // ---- Mothers, children and nutrition
  {
    slug: 'maternal-health',
    name: 'Maternal health',
    family: 'Mothers, children and nutrition',
    lede: 'Maternal deaths per 100,000 live births, and anaemia among women of reproductive age.',
    indicators: ['maternal_mortality', 'anaemia_women'],
    reading: [
      'The maternal mortality ratio is the risk attached to each birth. The goal for the world is below 70 per 100,000 live births, and for any one country no more than twice that.',
      'Most maternal deaths follow severe bleeding, infection, high blood pressure, a difficult birth or an unsafe abortion. Skilled care can prevent most of them.',
      'Anaemia raises the risk of dying from bleeding in childbirth.',
    ],
    caveats: [EST, 'Maternal deaths are among the hardest events to count. Uncertainty around these figures is wide.', NAT],
    facts: ['maternal-mortality', 'anaemia'],
  },
  {
    slug: 'child-survival-and-nutrition',
    name: 'Child survival and nutrition',
    family: 'Mothers, children and nutrition',
    lede: 'Under-five and neonatal mortality, and stunting among children under five.',
    indicators: ['under5_mortality', 'neonatal_mortality', 'stunting'],
    reading: [
      'In the middle African country, deaths before the age of five have more than halved since 2000. Deaths in the first 28 days have fallen more slowly.',
      'So a growing share of child deaths happen in the first month of life.',
      'Stunting is low height for age: a marker of long-term undernutrition and repeated infection.',
    ],
    caveats: [EST, 'Mortality estimates come from the UN Inter-agency Group for Child Mortality Estimation, drawing on surveys and censuses.', NAT],
    facts: ['newborn-mortality', 'malnutrition'],
  },
  // ---- Life expectancy and health systems
  {
    slug: 'life-expectancy',
    name: 'Life expectancy',
    family: 'Life expectancy and health systems',
    lede: 'Life expectancy and healthy life expectancy at birth: every disease on this site, added up.',
    indicators: ['life_expectancy', 'healthy_life_expectancy'],
    reading: [
      'Life expectancy is the number of years a newborn would live if today\'s death rates stayed the same.',
      'Healthy life expectancy subtracts the years lived with illness or disability.',
      'Look for the dip around 2020 and 2021, and for the long shadow of HIV before treatment in southern Africa.',
    ],
    caveats: [EST, 'Where deaths are not registered, life expectancy is modelled from surveys and censuses.', NAT],
    facts: ['the-top-10-causes-of-death'],
  },
  {
    slug: 'health-systems',
    name: 'Health systems',
    family: 'Life expectancy and health systems',
    lede: 'Service coverage, health workers and how care is paid for.',
    indicators: ['uhc_index', 'doctors', 'nurses', 'health_spending', 'out_of_pocket'],
    reading: [
      'The universal health coverage index summarises access to essential services on a scale of 0 to 100.',
      'A WHO study used 44.5 doctors, nurses and midwives per 10,000 people as a rough guide to the number a country needs. WHO says there is no gold standard.',
      'A high out-of-pocket share means illness is paid for by households at the moment they can least afford it.',
    ],
    caveats: ['Countries report on their health workers at different intervals and with different definitions.', 'Spending figures come from national health accounts compiled by WHO.', NAT],
    facts: ['universal-health-coverage-(uhc)'],
  },
];

export const topicFor = (key: string) => topics.find((t) => t.indicators.includes(key));
