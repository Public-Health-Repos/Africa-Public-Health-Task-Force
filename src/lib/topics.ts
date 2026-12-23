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
  model?: { slug: string; label: string };
}

const EST = 'These are modelled estimates, not counts. WHO and its partners revise the whole series as methods and data improve, so past values can change.';
const NAT = 'National figures hide large differences between districts, and between rich and poor households.';
const REP = 'Reported cases are what countries notified to WHO. They reflect the strength of surveillance as much as the amount of disease, and the most recent year is often incomplete.';

export const topics: Topic[] = [
  // ---- Infectious diseases
  {
    slug: 'malaria',
    name: 'Malaria',
    family: 'Infectious diseases',
    lede: 'Estimated incidence and deaths for every African country with malaria transmission.',
    indicators: ['malaria_incidence', 'malaria_deaths'],
    reading: [
      'Incidence is expressed per 1,000 people at risk, so countries can be compared whatever their size.',
      'Deaths are absolute numbers, so large populations dominate the ranking.',
      'A flat line after years of decline is the pattern to worry about: it usually means interventions are no longer gaining ground.',
    ],
    caveats: [EST, 'Countries certified malaria-free or without transmission are shown as no data.', NAT],
    model: { slug: 'malaria-effective-coverage', label: 'Coverage is not protection' },
  },
  {
    slug: 'tuberculosis',
    name: 'Tuberculosis',
    family: 'Infectious diseases',
    lede: 'Incidence, deaths and treatment coverage. A slow epidemic that outlasts every emergency around it.',
    indicators: ['tb_incidence', 'tb_deaths', 'tb_treatment'],
    reading: [
      'Incidence counts new and relapse cases arising each year, whether or not they were diagnosed.',
      'Treatment coverage is the share of those estimated cases that were found and started on treatment. The gap is the people the system missed.',
      'Tuberculosis changes slowly, so a sustained fall of a few percent a year is real progress. High incidence in southern Africa is closely tied to HIV.',
    ],
    caveats: [EST, 'The death rate shown excludes people living with HIV, whose tuberculosis deaths are counted as HIV deaths.', NAT],
  },
  {
    slug: 'hiv',
    name: 'HIV',
    family: 'Infectious diseases',
    lede: 'New infections, prevalence, deaths and treatment coverage: an epidemic that became a chronic condition wherever treatment arrived.',
    indicators: ['hiv_prevalence', 'hiv_incidence', 'hiv_deaths', 'art_coverage'],
    reading: [
      'Prevalence stays high when treatment works, because people with HIV live longer. Read it together with new infections and deaths.',
      'New infections per 1,000 uninfected people is the measure of whether the epidemic is still growing.',
      'Antiretroviral coverage is the share of people living with HIV who receive treatment. New infections can be compared for women and men.',
    ],
    caveats: [EST, 'Estimates come from UNAIDS and WHO models fitted to surveys and programme data. A few countries have no published estimate.', NAT],
  },
  {
    slug: 'hepatitis-b',
    name: 'Hepatitis B',
    family: 'Infectious diseases',
    lede: 'Infection in young children and the vaccine that prevents it. Most liver cancer in Africa starts here.',
    indicators: ['hepb_under5', 'hepb3'],
    reading: [
      'Infection in children under five shows whether transmission from mother to child and in early childhood has been interrupted.',
      'Three doses of vaccine in infancy protect for life. A dose within 24 hours of birth protects babies of infected mothers.',
      'The global target is prevalence below 0.1% in children under five.',
    ],
    caveats: [EST, 'Prevalence in children is modelled from a small number of surveys in many countries.', NAT],
  },
  {
    slug: 'neglected-tropical-diseases',
    name: 'Neglected tropical diseases',
    family: 'Infectious diseases',
    lede: 'People needing treatment for diseases such as lymphatic filariasis, river blindness, bilharzia and trachoma, with leprosy and sleeping sickness.',
    indicators: ['ntd_interventions', 'leprosy_cases', 'sleeping_sickness'],
    reading: [
      'The headline number counts people who need mass or individual treatment for at least one neglected tropical disease.',
      'It is an absolute number, so it follows population size. Falling numbers usually mean a disease has been eliminated from districts.',
      'Sleeping sickness has fallen to a few hundred reported cases a year, one of the quiet successes of African public health.',
    ],
    caveats: ['People needing treatment is compiled by WHO from country programme reports.', REP, 'Sleeping sickness is reported only by countries where the gambiense form occurs.'],
  },
  {
    slug: 'water-sanitation-and-diarrhoeal-disease',
    name: 'Water, sanitation and diarrhoeal disease',
    family: 'Infectious diseases',
    lede: 'Deaths from unsafe water, sanitation and hygiene, and the services that prevent cholera, typhoid and diarrhoea.',
    indicators: ['wash_mortality', 'water_basic', 'sanitation_basic'],
    reading: [
      'The mortality rate counts deaths from diarrhoea, intestinal worms and related causes that safe water and sanitation would have prevented.',
      'Basic drinking water means an improved source within a 30-minute round trip. Basic sanitation means an improved toilet not shared with other households.',
      'Where both are low, cholera returns with every flood season.',
    ],
    caveats: ['The mortality estimate is available for 2019 only.', EST, 'Current cholera case counts are not published as open, machine-readable data, so they are not shown here.'],
    model: { slug: 'cholera-water-and-flood', label: 'Cholera, water and flood' },
  },
  // ---- Vaccine-preventable diseases
  {
    slug: 'measles',
    name: 'Measles and rubella',
    family: 'Vaccine-preventable diseases',
    lede: 'First-dose measles vaccine coverage with reported measles and rubella cases. Measles is the early warning for every other gap in immunisation.',
    indicators: ['mcv1', 'measles_cases', 'rubella_cases'],
    reading: [
      'Measles is so contagious that about 95% of people need to be immune to prevent outbreaks. The map shows how far each country is from that.',
      'Reported cases reflect both real outbreaks and the strength of surveillance. A country that finds many cases may simply be looking harder.',
      'Watch for coverage dips: an outbreak typically follows one by two to four years, once enough unvaccinated children have accumulated.',
    ],
    caveats: ['Coverage figures are WHO and UNICEF estimates, revised every year.', REP],
    model: { slug: 'seir-response-timing', label: 'When the response starts (try the measles-like scenario)' },
  },
  {
    slug: 'diphtheria-and-tetanus',
    name: 'Diphtheria and tetanus',
    family: 'Vaccine-preventable diseases',
    lede: 'Coverage with three doses of the diphtheria, tetanus and pertussis vaccine, with reported diphtheria and neonatal tetanus.',
    indicators: ['dtp3', 'diphtheria_cases', 'neonatal_tetanus_cases'],
    reading: [
      'Three doses of this vaccine by a child\'s first birthday is the standard measure of whether routine immunisation is reaching children.',
      'Diphtheria returns where coverage has been low for years. Large outbreaks in West Africa since 2023 followed exactly that pattern.',
      'Neonatal tetanus reflects whether mothers were vaccinated and births were clean.',
    ],
    caveats: ['Coverage figures are WHO and UNICEF estimates, revised every year.', REP],
  },
  {
    slug: 'yellow-fever',
    name: 'Yellow fever',
    family: 'Vaccine-preventable diseases',
    lede: 'Reported yellow fever cases. One dose of vaccine protects for life, yet outbreaks still reach cities.',
    indicators: ['yellow_fever_cases'],
    reading: [
      'Yellow fever is spread by mosquitoes and occurs in a belt across West, Central and East Africa.',
      'Most years show few reported cases, with sharp spikes during outbreaks.',
      'A zero can mean no cases, or no laboratory able to confirm them.',
    ],
    caveats: [REP, 'Many infections are mild and never tested, so reported cases are a floor, not a count.'],
  },
  // ---- Chronic diseases
  {
    slug: 'heart-disease-cancer-diabetes-lung-disease',
    name: 'Heart disease, cancer and lung disease',
    family: 'Chronic diseases',
    lede: 'The chance of dying between the ages of 30 and 70 from the four main chronic diseases. The single best summary of the chronic disease burden.',
    indicators: ['ncd_premature'],
    reading: [
      'The measure is the probability that a 30-year-old dies before 70 from cardiovascular disease, cancer, diabetes or chronic respiratory disease.',
      'It can be compared between countries because it does not depend on how old the population is.',
      'The global goal is to cut it by a third between 2015 and 2030. Compare women and men with the sex filter.',
    ],
    caveats: [EST, 'Many African countries have no complete death registration, so these figures lean heavily on models.', NAT],
  },
  {
    slug: 'hypertension',
    name: 'Hypertension',
    family: 'Chronic diseases',
    lede: 'How common high blood pressure is among adults, how many know they have it, and how many have it under control.',
    indicators: ['hypertension', 'hypertension_diagnosed', 'hypertension_controlled'],
    reading: [
      'Read the three measures as a cascade: of adults with hypertension, some are diagnosed, fewer are treated, fewer still are controlled.',
      'Hypertension is the leading cause of stroke and heart failure, and it is cheap to treat.',
      'A country can have average prevalence and still have almost nobody under control.',
    ],
    caveats: ['Estimates cover adults aged 30 to 79 and currently end in 2019.', EST, NAT],
  },
  {
    slug: 'diabetes-and-obesity',
    name: 'Diabetes and obesity',
    family: 'Chronic diseases',
    lede: 'Adult diabetes prevalence and obesity, rising in almost every African country.',
    indicators: ['diabetes', 'obesity'],
    reading: [
      'Both measures are age-standardised, so countries with young and old populations can be compared.',
      'Obesity is a body mass index of 30 or more. It is rising fastest in cities and among women.',
      'North and southern Africa are furthest along, but the direction is the same everywhere.',
    ],
    caveats: [EST, 'Estimates are pooled from surveys that are sparse or old in some countries.', NAT],
  },
  {
    slug: 'mental-health-and-alcohol',
    name: 'Mental health and alcohol',
    family: 'Chronic diseases',
    lede: 'Suicide rates and alcohol consumption. The measurable edge of a burden that is mostly uncounted.',
    indicators: ['suicide', 'alcohol'],
    reading: [
      'Suicide is the only mental health outcome with estimates for every country. It is a narrow window onto a much larger burden.',
      'Rates are far higher among men than women in most countries. Use the sex filter to see it.',
      'Alcohol consumption is recorded and unrecorded alcohol per adult. A low average can hide heavy drinking among those who drink.',
    ],
    caveats: [EST, 'Suicide is under-recorded wherever it carries legal or social stigma, and few African countries register causes of death completely.', NAT],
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
      'Tobacco use is still low in much of Africa compared with other regions, which is why the industry sees it as a growth market.',
      'Tobacco use differs sharply between men and women. Use the sex filter.',
    ],
    caveats: [EST, 'Tobacco estimates are published for every fifth year and are not available for every country.', NAT],
  },
  {
    slug: 'road-injuries',
    name: 'Road traffic injuries',
    family: 'Risk factors and environment',
    lede: 'Estimated road traffic deaths per 100,000 people. Africa has the fewest vehicles and the highest death rates.',
    indicators: ['road_deaths'],
    reading: [
      'Rates are per 100,000 population, not per vehicle, so they understate the risk of each journey.',
      'Pedestrians, motorcyclists and passengers in informal transport make up most deaths.',
      'Road deaths are a leading killer of people aged 5 to 29.',
    ],
    caveats: [EST, 'Police records capture a fraction of road deaths in many countries, so WHO models the total.', NAT],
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
      'Most maternal deaths follow bleeding, infection, high blood pressure or obstructed labour, and most are preventable with skilled care.',
      'Anaemia raises the risk of dying from bleeding in childbirth.',
    ],
    caveats: [EST, 'Maternal deaths are among the hardest events to count. Uncertainty around these figures is wide.', NAT],
  },
  {
    slug: 'child-survival-and-nutrition',
    name: 'Child survival and nutrition',
    family: 'Mothers, children and nutrition',
    lede: 'Under-five and neonatal mortality, and stunting among children under five.',
    indicators: ['under5_mortality', 'neonatal_mortality', 'stunting'],
    reading: [
      'Under-five mortality has fallen faster than almost any other measure on this site. Neonatal mortality, deaths in the first 28 days, has fallen more slowly.',
      'As infections are controlled, a growing share of child deaths happen in the first month of life.',
      'Stunting is low height for age: a marker of long-term undernutrition and repeated infection.',
    ],
    caveats: [EST, 'Mortality estimates come from the UN Inter-agency Group for Child Mortality Estimation, drawing on surveys and censuses.', NAT],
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
  },
  {
    slug: 'health-systems',
    name: 'Health systems',
    family: 'Life expectancy and health systems',
    lede: 'Service coverage, health workers and how care is paid for.',
    indicators: ['uhc_index', 'doctors', 'nurses', 'health_spending', 'out_of_pocket'],
    reading: [
      'The universal health coverage index summarises access to essential services on a scale of 0 to 100.',
      'WHO estimates that about 44.5 doctors, nurses and midwives per 10,000 people are needed to deliver essential services.',
      'A high out-of-pocket share means illness is paid for by households at the moment they can least afford it.',
    ],
    caveats: ['Health worker numbers are reported by countries, at different intervals and with different definitions.', 'Spending figures come from national health accounts compiled by WHO.', NAT],
  },
];

export const topicFor = (key: string) => topics.find((t) => t.indicators.includes(key));
