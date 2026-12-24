/**
 * What every downloadable file and every column means, in plain words.
 *
 * The page at /data/, the Excel files, dictionary.csv, datapackage.json and the description for search
 * engines are all made from this one list, so they cannot disagree. The figures themselves are put
 * beside it in opendata.ts. No data in here, so it can be tested on its own (tests/opendata.test.mjs).
 *
 * The sentences were written from WHO's own definition of each measure, on the page linked from it,
 * and from the World Bank's definitions, on 23 December 2026.
 */

// ---------------------------------------------------------------- Where the figures come from
export type SourceId = 'who' | 'espar' | 'news' | 'bank' | 'rain' | 'own' | 'mixed';
export interface Source {
  /** As it is written in a citation. */
  name: string;
  /** As it is written in a column or a sentence. */
  short: string;
  home: string;
  /** What a reader may do with the figures, and where that is written. */
  terms: string;
  termsUrl: string;
}
const WHO_TERMS = 'https://www.who.int/about/policies/publishing/data-policy/terms-and-conditions';
const CC_BY = 'https://creativecommons.org/licenses/by/4.0/';
export const SOURCES: Record<SourceId, Source> = {
  who: { name: 'World Health Organization, Global Health Observatory', short: 'WHO', home: 'https://www.who.int/data/gho', terms: 'WHO’s terms for its data', termsUrl: WHO_TERMS },
  espar: { name: 'World Health Organization, State Party Self-Assessment Annual Report', short: 'WHO', home: 'https://extranet.who.int/e-spar', terms: 'WHO’s terms for its data', termsUrl: WHO_TERMS },
  news: { name: 'World Health Organization, Disease Outbreak News', short: 'WHO', home: 'https://www.who.int/emergencies/disease-outbreak-news', terms: 'WHO’s copyright notice', termsUrl: 'https://www.who.int/about/policies/copyright-notice' },
  bank: { name: 'World Bank, World Development Indicators', short: 'World Bank', home: 'https://data.worldbank.org/', terms: 'CC BY 4.0', termsUrl: 'https://datacatalog.worldbank.org/public-licenses#cc-by' },
  rain: { name: 'Open-Meteo', short: 'Open-Meteo', home: 'https://open-meteo.com/', terms: 'CC BY 4.0', termsUrl: 'https://open-meteo.com/en/licence' },
  own: { name: 'Africa Public Health Task Force', short: 'APHTF', home: '', terms: 'CC BY 4.0', termsUrl: CC_BY },
  mixed: { name: 'World Health Organization and World Bank', short: 'WHO and World Bank', home: 'https://www.who.int/data/gho', terms: 'WHO’s terms for its data, and CC BY 4.0 for the World Bank', termsUrl: WHO_TERMS },
};

/** "World Health Organization, Global Health Observatory: Life expectancy at birth (years)". Only the publisher where its name already says the rest. */
export const sourceLine = (id: SourceId, official?: string): string => (official && !SOURCES[id].name.includes(official) ? `${SOURCES[id].name}: ${official}` : SOURCES[id].name);

// ---------------------------------------------------------------- Topics
/** The health topics are the six families of the catalogue. These are the shelves beside them. */
export const SHELVES = [
  { id: 'People and economy', short: 'People and economy', blurb: 'How many people live in each country, how old they are and how large the economy is.' },
  { id: 'Emergencies', short: 'Emergencies', blurb: 'Outbreak notices, readiness scores and rain.' },
  { id: 'Targets and lists', short: 'Targets and lists', blurb: 'Progress on health targets, projections, and lists of countries and measures.' },
] as const;

// ---------------------------------------------------------------- What each measure is
export interface Meaning {
  /** A clearer name than the one on the country pages, where the unit stands beside it. */
  title?: string;
  /** One sentence a reader without training understands. */
  text: string;
  /** The publisher's own name for the measure, for a citation and for finding it there. */
  official: string;
  /** The last part of WHO's page about the measure. */
  page?: string;
  /** Something a reader should know before using the figures. */
  note?: string;
  /** For the measures where WHO writes "<100" in place of some figures: how our files say it. */
  limits?: string;
  /** For the measures where WHO writes beside some figures what a reader has to know, such as “This is a projection.” The newest figures carry those words too. */
  remarked?: true;
  /** What people type when they look for it, in English, French and Portuguese. Only for the search box. */
  words?: string;
}
const REPORTED = 'A count shows how well a country finds and reports the disease as much as how common it is.';
/** Who works out the figures together with WHO, as WHO names them on its page about the measure. They belong in the credit line. */
const [CHILD, MOTHER] = ['UNICEF, the World Bank and the UN Population Division', 'UNICEF, UNFPA, the World Bank and the UN Population Division'];
export const PARTNERS: Record<string, string> = {
  hiv_incidence: 'UNAIDS', hiv_prevalence: 'UNAIDS', hiv_deaths: 'UNAIDS', art_coverage: 'UNAIDS',
  mcv1: 'UNICEF', mcv2: 'UNICEF', dtp3: 'UNICEF', hepb3: 'UNICEF', water_basic: 'UNICEF', sanitation_basic: 'UNICEF',
  maternal_mortality: MOTHER, under5_mortality: CHILD, neonatal_mortality: CHILD, stunting: 'UNICEF and the World Bank',
};
/** Measures for which WHO has rows for women alone. The column sex says "female", as WHO does. */
export const WOMEN_ONLY = new Set(['anaemia_women']);
export const MEANINGS: Record<string, Meaning> = {
  malaria_incidence: { text: 'New malaria cases in a year for every 1,000 people who live where malaria spreads.', official: 'Estimated malaria incidence (per 1000 population at risk)', page: 'malaria-incidence-(per-1-000-population-at-risk)', words: 'paludisme malária mosquito fever' },
  malaria_deaths: { text: 'The number of people who died of malaria in a year.', official: 'Estimated number of malaria deaths', page: 'estimated-number-of-malaria-deaths', words: 'paludisme malária mortality décès mortes óbitos' },
  tb_incidence: { text: 'New cases of tuberculosis in a year, including people who fall ill with it again, for every 100,000 people.', official: 'Incidence of tuberculosis (per 100 000 population per year)', page: 'incidence-of-tuberculosis-(per-100-000-population-per-year)', words: 'tb tuberculose' },
  tb_deaths: { text: 'Deaths from tuberculosis in a year for every 100,000 people, leaving out people who also had HIV.', official: 'Deaths due to tuberculosis among HIV-negative people (per 100 000 population)', page: 'deaths-due-to-tuberculosis-among-hiv-negative-people-(per-100-000-population)', words: 'tb tuberculose mortality décès mortes óbitos' },
  tb_treatment: { text: 'Of all the people thought to have fallen ill with tuberculosis in a year, the share who were reported and treated.', official: 'Tuberculosis treatment coverage (%)', page: 'tuberculosis-treatment-coverage', words: 'tb tuberculose traitement tratamento' },
  hiv_incidence: { text: 'New HIV infections in a year for every 1,000 people who did not have the virus.', official: 'New HIV infections (per 1000 uninfected population)', page: 'new-hiv-infections-(per-1000-uninfected-population)', limits: 'For very low rates WHO gives only a limit, such as “<0.1”. The column value_is then says “less than”.', words: 'aids vih sida nouvelles infections novas infecções' },
  hiv_prevalence: { text: 'The share of adults aged 15 to 49 who live with HIV.', official: 'Prevalence of HIV among adults aged 15 to 49 (%)', page: 'prevalence-of-hiv-among-adults-aged-15-to-49-(-)', note: 'It stays high where treatment keeps people alive, so a high figure is not simply bad news. New infections show the trend better.', limits: 'For very low figures WHO gives only a limit, “<0.1”. The column value_is then says “less than”.', words: 'aids vih sida' },
  hiv_deaths: { text: 'The number of people of all ages who died of causes related to HIV in a year.', official: 'Number of people dying from HIV-related causes', page: 'number-of-deaths-due-to-hiv-aids', limits: 'For small numbers WHO gives only a limit, such as “<100”. The column value_is then says “less than”.', words: 'aids vih sida mortality décès mortes óbitos' },
  art_coverage: { text: 'The share of all people living with HIV who are taking antiretroviral treatment.', official: 'Estimated antiretroviral therapy coverage among people living with HIV (%)', page: 'estimated-antiretroviral-therapy-coverage-among-people-living-with-hiv-(-)', limits: 'For the highest figures WHO gives only a limit, “>98”. The column value_is then says “more than”.', words: 'arv antiretrovirals hiv aids vih sida traitement tratamento' },
  hepb_under5: { text: 'The share of children under five with a lasting hepatitis B infection, shown by a blood marker called the surface antigen.', official: 'Hepatitis B surface antigen (HBsAg) prevalence (%)', page: 'hepatitis-b-surface-antigen-(hbsag)-prevalence-among-children-under-5-years', note: 'WHO mixes figures that countries sent in with estimates from a model, and its data do not say which is which. Compare countries with care.', words: 'hépatite hepatite children enfants crianças' },
  ntd_interventions: { text: 'The number of people reported to need treatment and care for any one of the neglected tropical diseases.', official: 'Reported number of people requiring interventions against NTDs', page: 'reported-number-of-people-requiring-interventions-against-ntds', note: 'WHO works this number out from what countries report. Some of it is estimated, and missing reports may be filled in. This number includes people who need preventive treatment because a disease is common in their district, not only people who are ill.', words: 'ntds mtn dtn maladies tropicales négligées doenças tropicais negligenciadas' },
  leprosy_cases: { text: 'The number of new cases of leprosy that the country reported to WHO in a year.', official: 'Number of new leprosy cases', page: 'number-of-new-leprosy-cases', note: REPORTED, words: 'lèpre lepra hanseníase hansen' },
  sleeping_sickness: { text: 'The number of new cases of the gambiense form of sleeping sickness (human African trypanosomiasis) that the country reported to WHO in a year.', official: 'Number of new reported cases of human African trypanosomiasis (T.b. gambiense)', page: 'number-of-new-reported-cases-of-human-african-trypanosomiasis-(t-b-gambiense)', note: REPORTED, words: 'trypanosomiasis hat tsetse maladie du sommeil doença do sono' },
  wash_mortality: { text: 'Deaths in a year from unsafe water, poor sanitation and poor hygiene, for every 100,000 people.', official: 'Mortality rate attributed to exposure to unsafe WASH services (per 100 000 population) (SDG 3.9.2)', page: 'mortality-rate-attributed-to-exposure-to-unsafe-wash-services-(per-100-000-population)-(sdg-3-9-2)', note: 'WHO counts the deaths from diarrhoea, chest infections, intestinal worms and child malnutrition that safe water, sanitation and hygiene would have prevented.', words: 'wash diarrhoea diarrhea hygiène higiene eau água assainissement saneamento décès mortes' },
  measles_cases: { text: 'The number of confirmed measles cases that the country reported to WHO in a year.', official: 'Measles - number of reported cases', page: 'measles---number-of-reported-cases', note: REPORTED, words: 'rougeole sarampo' },
  mcv1: { text: 'The share of one-year-olds who have had at least one dose of measles vaccine.', official: 'Measles-containing-vaccine first-dose (MCV1) immunization coverage among 1-year-olds (%) (WUENIC)', page: 'measles-containing-vaccine-first-dose-(mcv1)-immunization-coverage-among-1-year-olds-(-)', note: 'WHO and UNICEF work these figures out from each country’s own reports and surveys. They fit no curve to them, and borrow nothing from other countries.', words: 'mcv rougeole sarampo vaccin vaccination vacina immunisation immunization' },
  mcv2: { text: 'The share of children who have had two doses of measles vaccine by the age their country recommends.', official: 'Measles-containing-vaccine second-dose (MCV2) immunization coverage by the locally recommended age (%) (WUENIC)', page: 'measles-containing-vaccine-second-dose-(mcv2)-immunization-coverage-by-the-nationally-recommended-age-(-)', note: 'WHO and UNICEF work these figures out from each country’s own reports and surveys. They fit no curve to them, and borrow nothing from other countries.', words: 'mcv rougeole sarampo vaccin vaccination vacina immunisation immunization' },
  dtp3: { text: 'The share of one-year-olds who have had three doses of the vaccine against diphtheria, tetanus and whooping cough.', official: 'Diphtheria tetanus toxoid and pertussis third-dose (DTP3) immunization coverage among 1-year-olds (%) (WUENIC)', page: 'diphtheria-tetanus-toxoid-and-pertussis-(dtp3)-immunization-coverage-among-1-year-olds-(-)', note: 'WHO and UNICEF work these figures out from each country’s own reports and surveys. They fit no curve to them, and borrow nothing from other countries.', words: 'dpt penta whooping cough vaccin vaccination vacina immunisation immunization coqueluche diphtérie difteria tétanos' },
  hepb3: { text: 'The share of one-year-olds who have had three doses of hepatitis B vaccine.', official: 'Hepatitis B (HepB3) immunization coverage among 1-year-olds (%) (WUENIC)', page: 'hepatitis-b-(hepb3)-immunization-coverage-among-1-year-olds-(-)', note: 'WHO and UNICEF work these figures out from each country’s own reports and surveys. They fit no curve to them, and borrow nothing from other countries.', words: 'hépatite hepatite vaccin vaccination vacina immunisation immunization' },
  diphtheria_cases: { text: 'The number of confirmed diphtheria cases that the country reported to WHO in a year.', official: 'Diphtheria - number of reported cases', page: 'diphtheria---number-of-reported-cases', note: REPORTED, words: 'diphtérie difteria' },
  yellow_fever_cases: { text: 'The number of confirmed yellow fever cases that the country reported to WHO in a year.', official: 'Yellow fever - number of reported cases', page: 'yellow-fever-number-of-reported-cases', note: REPORTED, words: 'fièvre jaune febre amarela' },
  rubella_cases: { text: 'The number of confirmed rubella cases that the country reported to WHO in a year.', official: 'Rubella - number of reported cases', page: 'rubella---number-of-reported-cases', note: REPORTED, words: 'german measles rubéole rubéola' },
  neonatal_tetanus_cases: { text: 'The number of confirmed cases of tetanus in newborn babies that the country reported to WHO in a year.', official: 'Neonatal tetanus - number of reported cases', page: 'neonatal-tetanus---number-of-reported-cases', note: REPORTED, words: 'tétanos newborn babies nouveau-nés recém-nascidos' },
  ncd_premature: { text: 'The chance that a 30-year-old would die before 70 of heart or blood vessel disease, cancer, diabetes or chronic lung disease.', official: 'Probability (%) of dying between age 30 and exact age 70 from any of cardiovascular disease, cancer, diabetes, or chronic respiratory disease', page: 'probability-of-dying-between-exact-ages-30-and-70-from-any-of-cardiovascular-disease-cancer-diabetes-or-chronic-respiratory-(-)', note: 'This chance is worked out from the death rates of one year, as if nothing else killed people first.', words: 'ncd ncds noncommunicable deaths dying heart stroke cancer lung diabetes maladies non transmissibles avc décès doenças não transmissíveis mortes' },
  diabetes: { text: 'The share of adults aged 18 and over whose blood sugar is in the diabetes range or who take medicine for diabetes, adjusted for age.', official: 'Prevalence of diabetes, age-standardized', page: 'prevalence-of-diabetes-age-standardized', words: 'diabète sugar' },
  hypertension: { text: 'The share of adults aged 30 to 79 with blood pressure of 140/90 or more, or who take medicine for it, adjusted for age.', official: 'Hypertension among adults aged 30-79 years, prevalence, age-standardized', page: 'prevalence-of-hypertension-among-adults-aged-30-79-years', words: 'high blood pressure tension artérielle hipertensão pressão arterial' },
  hypertension_diagnosed: { text: 'Of adults aged 30 to 79 with high blood pressure, the share who had already been diagnosed, adjusted for age.', official: 'Hypertension: diagnosis coverage among adults aged 30-79 with hypertension, age-standardized (%)', page: 'prevalence-of-previous-diagnosis-of-hypertension-among-adults-aged-30-79-with-hypertension', words: 'high blood pressure tension artérielle hipertensão pressão arterial' },
  hypertension_controlled: { text: 'Of adults aged 30 to 79 with high blood pressure, the share whose blood pressure is under control, adjusted for age.', official: 'Hypertension effective treatment coverage (controlled hypertension) among adults aged 30-79, age-standardized (%)', page: 'prevalence-of-controlled-hypertension-among-adults-aged-30-79-years-with-hypertension', words: 'high blood pressure treatment tension artérielle hipertensão pressão arterial' },
  suicide: { text: 'Deaths by suicide in a year for every 100,000 people.', official: 'Crude suicide rates (per 100 000 population)', page: 'crude-suicide-rates-(per-100-000-population)', note: 'These figures are not adjusted for age. Suicide is rarer among the young, so a country with many young people has a lower figure for that reason alone.', words: 'deaths suicídio mental health santé mentale saúde mental décès mortes' },
  obesity: { text: 'The share of adults aged 18 and over with a body mass index of 30 or more, adjusted for age.', official: 'Obesity among adults, BMI ≥ 30 kg/m2 (age-standardized estimate) (%)', page: 'prevalence-of-obesity-among-adults-bmi--30-(age-standardized-estimate)-(-)', words: 'overweight weight bmi obésité obesidade' },
  tobacco: { text: 'The share of people aged 15 and over who use any tobacco, smoked or not, adjusted for age.', official: 'Estimate of current tobacco use prevalence (%) (age-standardized)', remarked: true, page: 'gho-tobacco-control-monitor-current-tobaccouse-tobaccosmoking-cigarrettesmoking-agestd-tobagestdcurr', words: 'smoking smokers cigarettes tabac tabaco' },
  alcohol: { text: 'Litres of pure alcohol drunk in a year for each person aged 15 and over, including alcohol that official records miss, as a three-year average.', official: 'Alcohol, total per capita (15+) consumption (in litres of pure alcohol) (SDG Indicator 3.5.2), three-year average', page: 'alcohol-total-per-capita-(15-years)-consumption-(in-litres-of-pure-alcohol)', words: 'drinking alcool álcool' },
  air_pollution_deaths: { text: 'Deaths in a year linked to air pollution, indoors and outdoors, for every 100,000 people, adjusted for age.', official: 'Ambient and household air pollution attributable death rate (per 100 000 population, age-standardized)', page: 'ambient-and-household-air-pollution-attributable-death-rate-(per-100-000-population-age-standardized)', words: 'smoke cooking fuel pollution de l’air poluição do ar décès mortes' },
  road_deaths: { text: 'Deaths in road traffic in a year for every 100,000 people.', official: 'Estimated road traffic death rate (per 100 000 population)', page: 'estimated-road-traffic-death-rate-(per-100-000-population)', words: 'traffic accidents crashes routes accidents estradas acidentes décès mortes' },
  water_basic: { text: 'The share of people who drink water from an improved source with a round trip of 30 minutes or less.', official: 'Population using at least basic drinking-water services (%)', page: 'population-using-at-least-basic-drinking-water-services-(-)', words: 'wash eau potable água potável' },
  sanitation_basic: { text: 'The share of people with an improved toilet that they do not share with other households.', official: 'Population using at least basic sanitation services (%)', page: 'population-using-at-least-basic-sanitation-services-(-)', words: 'wash toilets latrines assainissement saneamento' },
  maternal_mortality: { text: 'Women who die from causes linked to pregnancy or birth, during it or within 42 days after, for every 100,000 babies born alive.', official: 'Maternal mortality ratio (per 100 000 live births)', page: 'maternal-mortality-ratio-(per-100-000-live-births)', words: 'deaths dying women childbirth mothers pregnancy birth mmr mortalité maternelle décès mortalidade materna mortes' },
  under5_mortality: { text: 'Of every 1,000 babies born alive, the number who would die before their fifth birthday at the death rates of that year.', official: 'Under-five mortality rate (probability of dying by age 5 per 1000 live births)', page: 'under-five-mortality-rate-(probability-of-dying-by-age-5-per-1000-live-births)', words: 'child deaths children infants babies dying u5mr mortalité infantile enfants décès mortalidade infantil crianças mortes' },
  neonatal_mortality: { text: 'Of every 1,000 babies born alive, the number who die in their first 28 days.', official: 'Neonatal mortality rate (per 1000 live births)', page: 'neonatal-mortality-rate-(per-1000-live-births)', words: 'newborn babies infants deaths dying nouveau-nés recém-nascidos néonatale décès mortes' },
  stunting: { text: 'The share of children under five who are too short for their age by WHO’s growth standard.', official: 'Stunting prevalence among children under 5 years of age (% height-for-age <-2 SD), model-based estimates', remarked: true, page: 'gho-jme-stunting-prevalence', words: 'malnutrition nutrition hunger height short children retard de croissance desnutrição' },
  anaemia_women: { text: 'The share of women aged 15 to 49 with too little haemoglobin in their blood, pregnant or not.', official: 'Prevalence of anaemia in women of reproductive age (aged 15-49) (%)', page: 'prevalence-of-anaemia-in-women-of-reproductive-age-(-)', words: 'anemia iron anémie femmes mulheres' },
  life_expectancy: { text: 'The number of years a newborn baby would live on average if the death rates of that year stayed the same.', official: 'Life expectancy at birth (years)', page: 'life-expectancy', words: 'espérance de vie esperança de vida expectativa' },
  healthy_life_expectancy: { text: 'The number of years a newborn baby would live in full health on average, if that year’s death and illness rates stayed the same.', official: 'Healthy life expectancy (HALE) at birth (years)', page: 'gho-ghe-hale-healthy-life-expectancy', words: 'hale espérance de vie en bonne santé esperança de vida saudável' },
  uhc_index: { text: 'A score from 0 to 100 for how well essential health services reach people. It is worked out from 14 measures of care for mothers and children, infectious diseases, chronic diseases and health services.', official: 'UHC Service Coverage Index (SDG 3.8.1)', page: 'uhc-index-of-service-coverage', note: 'WHO uses the newest figure it has for each of the 14 measures in this score. Not all of them measure care directly.', words: 'uhc access to care couverture sanitaire universelle csu cobertura universal de saúde' },
  doctors: { text: 'Medical doctors, general and specialist, for every 10,000 people.', official: 'Medical doctors (per 10,000)', page: 'medical-doctors-(per-10-000-population)', note: 'Countries report the number of health workers, and WHO may also use other official sources. WHO divides that number by the United Nations’ figure for the population. Some sources count everyone who is registered, others only those who are working.', words: 'physicians health workers workforce staff médecins médicos' },
  nurses: { text: 'Nurses and midwives for every 10,000 people.', official: 'Nursing and midwifery personnel (per 10,000)', page: 'nursing-and-midwifery-personnel-(per-10-000-population)', note: 'Countries report the number of health workers, and WHO may also use other official sources. WHO divides that number by the United Nations’ figure for the population. Some sources count everyone who is registered, others only those who are working.', words: 'midwives health workers workforce staff infirmières sages-femmes enfermeiros parteiras' },
  health_spending: { text: 'Current spending on health, from every payer, as a share of the size of the economy (GDP).', official: 'Current health expenditure (CHE) as percentage of gross domestic product (GDP) (%)', page: 'current-health-expenditure-(che)-as-percentage-of-gross-domestic-product-(gdp)-(-)', note: 'WHO prepares these estimates with a standard method for health accounts, which adds up all spending on health, whoever pays. A higher share is not simply better: it can also come from a small economy or from a lot of foreign aid.', words: 'money budget expenditure finance financing dépenses de santé gastos despesas com saúde pib' },
  out_of_pocket: { text: 'Of all current spending on health, the share that households pay directly from their own pockets.', official: 'Out-of-pocket expenditure as percentage of current health expenditure (CHE) (%)', page: 'out-of-pocket-expenditure-as-percentage-of-current-health-expenditure-(che)-(-)', note: 'WHO prepares these estimates with a standard method for health accounts, which adds up all spending on health, whoever pays.', words: 'costs fees payments paiements directs pagamentos diretos' },
  // From the World Bank.
  population: { text: 'Everyone living in the country in the middle of the year, whatever their citizenship.', official: 'Population, total', note: 'Projected from the last census, not a fresh count.', words: 'people inhabitants habitants habitantes população' },
  pop_growth: { text: 'How fast the population grew in a year.', official: 'Population growth (annual %)', words: 'croissance de la population crescimento da população' },
  urban: { text: 'The share of people who live in places their country counts as urban.', official: 'Urban population (% of total population)', note: 'Each country decides for itself what counts as urban.', words: 'cities towns villes cidades urbaine urbana' },
  under15: { text: 'The share of people aged 0 to 14.', official: 'Population ages 0-14 (% of total population)', words: 'children young people jeunes jovens enfants crianças age' },
  working_age: { text: 'The share of people aged 15 to 64.', official: 'Population ages 15-64 (% of total population)', words: 'adults adultes adultos age' },
  over65: { text: 'The share of people aged 65 and over.', official: 'Population ages 65 and above (% of total population)', words: 'old elderly older people personnes âgées idosos age' },
  fertility: { text: 'The number of children a woman would have in her life at the birth rates of that year.', official: 'Fertility rate, total (births per woman)', words: 'children per woman births fécondité fecundidade naissances nascimentos' },
  birth_rate: { title: 'Birth rate', text: 'Babies born alive in a year for every 1,000 people.', official: 'Birth rate, crude (per 1,000 people)', words: 'births naissances natalité natalidade nascimentos' },
  death_rate: { title: 'Death rate', text: 'Deaths in a year for every 1,000 people.', official: 'Death rate, crude (per 1,000 people)', note: 'A young population has few deaths and an old one has many, so this rate does not show which country is healthier.', words: 'deaths mortality mortalité mortalidade décès' },
  density: { text: 'People for every square kilometre of land, in the middle of the year.', official: 'Population density (people per sq. km of land area)', words: 'densité densidade square kilometre' },
  gdp_per_head: { text: 'The size of the whole economy (GDP) divided by the number of people, in US dollars of that year. GDP is the value of all goods and services that a country produces in a year.', official: 'GDP per capita (current US$)', note: 'An average of the whole economy, not what each person earns. Not adjusted for prices, so a dollar buys more in some countries than in others.', words: 'gdp income money economy poverty wealth pib revenu rendimento per capita' },
};
/** The same for the tables that are not in the list above. */
export const TABLE_WORDS: Record<string, string> = {
  ihr_spar: 'preparedness readiness spar ihr rsi e-spar emergencies préparation urgences preparação emergências',
  readiness_capacities: 'preparedness readiness spar ihr rsi e-spar laboratory surveillance préparation preparação',
  outbreak_signals: 'outbreaks epidemics notices dons épidémies flambées surtos epidemias',
  rain_capitals: 'rainfall weather climate forecast pluie météo chuva clima',
  health_targets: 'sdg sdgs goals scorecard objectifs odd metas ods',
  outlook_2030: 'forecast projection chance prévisions previsões odd ods sdg',
  forecasts: 'forecast projection saved record track prévisions previsões',
  projection_settings: 'forecast projection method weights blends parameters',
  latest: 'all measures newest ranking profile everything',
  countries: 'iso codes names capitals regions pays capitales países capitais',
  measures: 'indicators metadata list catalogue indicateurs indicadores',
  review: 'quality checks problems flags',
  dictionary: 'columns codebook variables metadata meaning',
};
export const whoPage = (key: string): string | undefined => {
  const slug = MEANINGS[key]?.page;
  return slug && `https://www.who.int/data/gho/data/indicators/indicator-details/GHO/${slug}`;
};
export const bankPage = (code: string): string => `https://data.worldbank.org/indicator/${code}`;

// ---------------------------------------------------------------- What each column is
/** Types as the Frictionless standard names them. */
export type ColumnType = 'string' | 'integer' | 'number' | 'year' | 'date';
export interface Column {
  name: string;
  type: ColumnType;
  text: string;
  /** Who stands behind the column, where that is not the publisher of the table: a region is the African Union's, a label is ours. */
  whose?: string;
}
const [OURS, OF_WHO, OF_BANK, OF_BOTH, UNICODE] = [SOURCES.own.short, SOURCES.who.short, SOURCES.bank.short, SOURCES.mixed.short, 'Unicode CLDR'];

const ISO3: Column = { name: 'iso3', type: 'string', text: 'The country’s three-letter code (ISO 3166). Use it to join one table to another, because names are spelt in many ways.' };
const COUNTRY: Column = { name: 'country', type: 'string', text: 'The country’s name in English, as this website writes it.', whose: OURS };
const REGION: Column = { name: 'region', type: 'string', text: 'The country’s region in the African Union: North, West, Central, East or Southern Africa. WHO’s own regions are others.', whose: 'African Union' };
const URL_READ: Column = { name: 'source_url', type: 'string', text: 'The address the figure was read from. It opens the publisher’s raw data, which are meant for programs.' };
const RETRIEVED: Column = { name: 'retrieved', type: 'date', text: 'The day we last read these figures from their source.', whose: OURS };
/** The last column of every table that is our own work, so that a single row taken out of it still says whose it is. */
const MADE: Column = { name: 'made_by', type: 'string', text: 'Whose work the row is. It is ours and not WHO’s, although WHO’s figures are in it.', whose: OURS };
export const MADE_BY = 'Africa Public Health Task Force, not WHO';
export const MADE_SCORES = 'score: Africa Public Health Task Force. who_score: WHO';

/** Columns of the outbreak table that a program of ours reads out of WHO's text. */
const PICKED = 'APHTF, picked out of WHO’s text';

/** The same columns, in the same order, in every measure's file, in all.csv and in the country files. New ones are added at the end. */
export const MEASURE_COLUMNS: Column[] = [
  ISO3,
  COUNTRY,
  { name: 'year', type: 'year', text: 'The year the figure is for. A year without a figure has no row, and that never means zero.' },
  { name: 'sex', type: 'string', text: 'both, female or male. Some measures are also split into women and men. Keep only “both” unless you want to compare them, or every country counts three times. “both” also stands where the source names no sex, as for maternal mortality. Anaemia in women has only “female”.' },
  { name: 'value', type: 'number', text: 'The figure, in the unit named in the same row, to the last digit as its publisher gives it. The website rounds it.' },
  { name: 'indicator', type: 'string', text: 'The name of the measure, in our words. The publisher’s own name is in measures.csv.', whose: OURS },
  { name: 'unit', type: 'string', text: 'What the figure counts, such as cases per 1,000 people at risk, in our words.', whose: OURS },
  { name: 'who_gho_code', type: 'string', text: 'WHO’s own code for the measure in its Global Health Observatory. Empty when the figure is not from there.' },
  REGION,
  { name: 'kind', type: 'string', text: 'estimate: worked out from surveys, records or models. projection: WHO’s own estimate for a year after the country’s last survey, and WHO’s own word for it. country report: a number that the country itself reported. worked out from country reports: WHO made it from what countries reported. country report or estimate: WHO mixes the two and does not say which this one is.', whose: OURS },
  { name: 'low', type: 'number', text: 'The lower end of the range WHO publishes around the figure. Women and men have their own. Empty when there is none.' },
  { name: 'high', type: 'number', text: 'The upper end of that range. Sometimes both ends are the same number.' },
  { name: 'range_level', type: 'integer', text: 'How sure the range is meant to be. With 95, the true figure should be inside it 95 times in 100. Empty when there is no range, or when we could not find the level in WHO’s documents.' },
  { name: 'year_method_changed', type: 'year', text: 'The first year that seems to be worked out with a new method. Do not compare years before it with that year or later ones. This is our own conclusion from the figures. Empty when we know of no such change.', whose: OURS },
  URL_READ,
  RETRIEVED,
  { name: 'measure', type: 'string', text: 'Our short name for the measure. Its own file has the same name.', whose: OURS },
  { name: 'source', type: 'string', text: 'Who publishes the figure: WHO or World Bank. Their terms of use differ.', whose: OURS },
  { name: 'value_is', type: 'string', text: 'Empty when value is the figure itself. For some HIV figures WHO prints only a limit, such as <0.1 or >98. Then value holds that number, and this column says less than or more than. Never use such a value as an exact figure.' },
  { name: 'low_is', type: 'string', text: 'The same for low: less than or more than, where WHO prints only a limit.' },
  { name: 'high_is', type: 'string', text: 'The same for high.' },
  { name: 'remark', type: 'string', text: 'What WHO itself writes beside the figure, in its own words. Empty when it writes nothing.' },
];
/** In a measure's JSON file a figure is a bare number. Its sign and WHO's remark stand in lists of their own, by country and year. */
export const JSON_MARKS: { name: string; type: string; text: string; whose?: string }[] = [
  { name: 'key', type: 'string', text: 'Our short name for the measure. Its files have the same name.' },
  { name: 'code', type: 'string', text: 'The publisher’s own code for the measure.', whose: OF_BOTH },
  { name: 'label', type: 'string', text: 'The name of the measure, in our words.' },
  { name: 'unit', type: 'string', text: 'What the figures count, in our words.' },
  { name: 'group', type: 'string', text: 'The topic it is listed under on this website.' },
  { name: 'kind', type: 'string', text: 'Where the figures come from: estimate, reported (by the country), worked out from country reports, or country report or estimate.' },
  { name: 'note', type: 'string', text: 'Something to know before using the figures. Only there where a measure has one.' },
  { name: 'dir', type: 'string', text: 'worse: a higher figure is worse. better: a higher figure is better. neutral: neither.' },
  { name: 'rated', type: 'boolean', text: 'false where a higher figure is neither good nor bad. Not there for the other measures.' },
  { name: 'decimals', type: 'integer', text: 'How many decimals the website shows. The figures in the file are not rounded.' },
  { name: 'sex', type: 'boolean', text: 'true when the file also has women and men apart.' },
  { name: 'series', type: 'object', text: 'The figures for everyone the measure is about: for each country a list of [year, figure]. The countries go by their three-letter codes, here and in all fields below.', whose: OF_BOTH },
  { name: 'bySex', type: 'object', text: 'The same for women (F) and men (M).', whose: OF_WHO },
  { name: 'range', type: 'object', text: 'The range WHO publishes around each figure: for each country a list of [year, low end, high end].', whose: OF_WHO },
  { name: 'rangeBySex', type: 'object', text: 'The same for women (F) and men (M).', whose: OF_WHO },
  { name: 'signs', type: 'object', text: 'Where WHO prints only a limit, such as <0.1 or >98: for each country a list of [year, sign of the figure, sign of the low end, sign of the high end]. An empty sign means that the number itself is meant. Four HIV measures have signs.', whose: OF_WHO },
  { name: 'signsBySex', type: 'object', text: 'The same for the figures of women (F) and men (M).', whose: OF_WHO },
  { name: 'remarks', type: 'list', text: 'What WHO itself writes beside figures, in its own words: a list of [text, the years it stands beside, by country].', whose: OF_WHO },
  { name: 'caution', type: 'object', text: 'Countries whose figures WHO asks us to read with care, and its own words for it.', whose: OF_WHO },
  { name: 'lastSurvey', type: 'object', text: 'Only for tobacco use: the year of each country’s last survey, read from WHO’s remarks. WHO calls its figures for later years projections.', whose: OF_WHO },
  { name: 'smokingOnly', type: 'list', text: 'Only for tobacco use: countries where WHO counts only smoking, and not tobacco that people chew or sniff.', whose: OF_WHO },
  { name: 'newMethod', type: 'object', text: 'Only there where WHO seems to have changed its method. from is the first year worked out in the new way, and note says why we think so. Do not compare years before it with later ones.' },
  { name: 'bank', type: 'list', text: 'Only there where the World Bank’s figure for the same country and year is far from WHO’s: the country (iso), the year, WHO’s figure (who) and the World Bank’s (bank).' },
  { name: 'source', type: 'string', text: 'Who publishes the figures.' },
  { name: 'sourceUrl', type: 'string', text: 'The publisher’s website.' },
  { name: 'whoPage', type: 'string', text: 'WHO’s own page about the measure, for reading.' },
  { name: 'api', type: 'string', text: 'The address the figures are read from. It opens WHO’s raw data, which are meant for programs.' },
  { name: 'terms', type: 'string', text: 'The address of the publisher’s terms of use.' },
  { name: 'credit', type: 'string', text: 'The credit line to print beside the figures. Add the day you downloaded them.' },
  { name: 'sourceUpdated', type: 'date', text: 'The day the publisher last changed any of the figures.', whose: OF_BOTH },
  { name: 'fetchedAt', type: 'string', text: 'When we last read the figures, in universal time (UTC).' },
  { name: 'older', type: 'string', text: 'Only there when the figures are older than the rest of the site: what happened, in one sentence. Either WHO did not answer, or it sent something that we are still checking.' },
  { name: 'whatWeChanged', type: 'string', text: 'What we changed between the publisher’s data and this file. In the JSON files of the other tables it is called what_we_changed.' },
];
/** What changed in the files themselves, for people whose programs read them. New days go on top. */
export const FILE_CHANGES: { day: string; what: string[] }[] = [
  { day: '2026-12-24', what: [
    'Figures have every digit that the publisher gives. Before, they were rounded to two decimals.',
    'In CSV files, value_is, low_is and high_is say “less than” or “more than”. Before, they said “this or less” or “this or more”.',
    'In the JSON file of a measure, signs is an object by country. Before, it was a list. The fields atMost and atLeast are gone, because signs says the same for every single figure.',
    'In the file on anaemia in women, the column sex says “female”. Before, it said “both”.',
    'The column kind knows three more words: projection, worked out from country reports, and country report or estimate.',
    'Every file of a measure has a new last column, remark. latest.csv has two: stunting_remark and tobacco_remark.',
    'In health_targets and outlook_2030, “too low to measure” is now “only a limit is known” or “only a limit known”. WHO gives a limit there, and does not say that nothing can be measured.',
    'New last columns in other files: who_score and made_by in readiness_capacities.csv, what_we_changed in measures.csv, and made_by in our own tables.',
  ] },
];
// ---------------------------------------------------------------- The files that are not one measure
export interface TableText {
  id: string;
  title: string;
  /** What it is, in one or two sentences. */
  text: string;
  /** A shelf or a family. */
  topic: string;
  source: SourceId;
  /** The page of this site that shows the same thing. */
  page?: { href: string; label: string };
  /** The assumptions to show beside it: an entry of methods.ts, or "latest", which the page has its own words for. */
  method?: string;
  note?: string;
  /** For our own tables: whose figures they rest on, for the credit line and for programs. */
  basis?: string;
  from?: { title: string; path: string }[];
  /** For our own tables: whose figures stand inside them. Those stay under the terms of their publisher. */
  inside?: SourceId;
  /** For a publisher's table whose main figures we worked out from its rows: that, in one or two sentences. */
  made?: string;
  columns: Column[];
  /** The columns that together name one row. */
  key: string[];
}
/** What allows the use of a table, and where that is written. Where a publisher's figures stand inside our own work, both are named. */
export function termsOf(t: { source: SourceId; inside?: SourceId }): { label: string; href: string } {
  const { terms, termsUrl } = SOURCES[t.source];
  if (t.inside === 'who') return { label: 'WHO’s terms for its figures, and CC BY 4.0 for our own work', href: SOURCES.who.termsUrl };
  if (t.inside === 'bank') return { label: 'CC BY 4.0, for our own work and for the World Bank’s figures', href: termsUrl };
  return { label: terms, href: termsUrl };
}

const GHO = { title: SOURCES.who.name, path: SOURCES.who.home };
/** Its first four columns are as old as the file. The columns of every other measure's file follow, so that a program can read them all by name. */
export const READINESS: TableText = {
  id: 'ihr_spar', title: 'Emergency readiness, average score', topic: 'Emergencies', source: 'espar', method: 'readiness',
  text: 'How ready each government says it is for a health emergency: the average of its scores in 15 areas, from 0 to 100.',
  note: 'Governments score themselves. Nobody checks the scores independently.',
  page: { href: '/watch/readiness/', label: 'See it on the readiness page' },
  columns: [ISO3, COUNTRY, { name: 'year', type: 'year', text: 'The year of the government’s answers.' }, { name: 'ihr_spar_average_score', type: 'number', text: 'The average of the 15 areas, from 0 to 100, as WHO publishes it. The column value holds the same number.' }, ...MEASURE_COLUMNS.slice(3)],
  key: ['iso3', 'year'],
};

export const TABLES: Record<string, TableText> = {
  readiness_capacities: {
    id: 'readiness_capacities', title: 'Emergency readiness, all 15 areas', topic: 'Emergencies', source: 'espar', method: 'readiness',
    text: 'How ready each government says it is in each of 15 areas, from laboratories to food safety, in the latest year.',
    made: 'The scores are our own averages of the answers that governments gave to WHO. WHO’s own score for each area stands beside ours.',
    note: 'Governments score themselves. Nobody checks the scores independently.',
    page: { href: '/watch/readiness/', label: 'See it on the readiness page' },
    columns: [
      ISO3, COUNTRY,
      { name: 'year', type: 'year', text: 'The year of the government’s answers.' },
      { name: 'capacity_code', type: 'string', text: 'The number of the area in WHO’s questionnaire, C01 to C15.' },
      { name: 'capacity', type: 'string', text: 'The name of the area. IHR stands for the International Health Regulations, the agreement behind the questionnaire.' },
      { name: 'score', type: 'number', text: 'The average of WHO’s questions for the area, from 0 to 100, in whole numbers. We worked it out, and the website uses it. WHO’s own score is in the last column.', whose: OURS },
      REGION, URL_READ, RETRIEVED,
      { name: 'who_score', type: 'number', text: 'WHO’s own score for the area. For one area it often does not fit WHO’s questions, which is why we work the scores out ourselves. Empty when WHO gives none.' },
      { name: 'made_by', type: 'string', text: 'Whose scores the row holds: score is our own average, and who_score is WHO’s.', whose: OURS },
    ],
    key: ['iso3', 'year', 'capacity_code'],
  },
  outbreak_signals: {
    id: 'outbreak_signals', title: 'WHO outbreak notices', topic: 'Emergencies', source: 'news', method: 'events',
    text: 'Every WHO outbreak notice of the last two years that names an African country or is about the African Region: date, disease, countries and link.',
    note: 'WHO publishes notices about a small share of outbreaks. No notice does not mean no outbreak. A country named only in the text may have had no outbreak at all. A program reads the disease, the countries and the numbers from WHO’s text, and it can be wrong. The link leads to WHO’s own notice.',
    page: { href: '/watch/signals/', label: 'See them on the outbreak page' },
    columns: [
      { name: 'date', type: 'date', text: 'The day WHO published the notice, which can be weeks after the first case.' },
      { name: 'disease', type: 'string', text: 'The disease, picked out of WHO’s title.', whose: PICKED },
      { name: 'countries_iso3', type: 'string', text: 'Codes of the African countries named in the title, with a space between them.', whose: PICKED },
      { name: 'title', type: 'string', text: 'WHO’s own title.' },
      { name: 'url', type: 'string', text: 'WHO’s notice.' },
      { name: 'regional', type: 'string', text: 'yes when the notice is about the African Region as a whole.', whose: PICKED },
      { name: 'named_in_text_iso3', type: 'string', text: 'When the title names no African country: codes of those named in the text.', whose: PICKED },
      { name: 'scope', type: 'string', text: 'country: the title names an African country. region: about the African Region as a whole. wider: about other places or the whole world, with African countries named in the text.', whose: PICKED },
      { name: 'id', type: 'string', text: 'WHO’s own number for the notice.' },
      { name: 'declared_over_iso3', type: 'string', text: 'Codes of the countries where WHO’s summary says that the outbreak has been declared over. Empty does not mean that an outbreak goes on.', whose: PICKED },
      { name: 'counted_until', type: 'date', text: 'The last day of WHO’s running total, where its summary gives one in the form that we read.', whose: PICKED },
      { name: 'confirmed_cases', type: 'integer', text: 'Confirmed cases since the outbreak began, up to that day. People who were never tested are not in it.', whose: PICKED },
      { name: 'deaths_among_confirmed', type: 'integer', text: 'How many of those people had died.', whose: PICKED },
      { name: 'counted_in_iso3', type: 'string', text: 'Code of the country the total is for. Empty when WHO’s summary leaves a doubt.', whose: PICKED },
      RETRIEVED,
    ],
    key: ['id'],
  },
  rain_capitals: {
    id: 'rain_capitals', title: 'Rain in one city of each country, day by day', topic: 'Emergencies', source: 'rain', method: 'rain',
    text: 'Daily rain in one city of each country, in nearly every case the capital: the last 30 days and a forecast for the next seven.',
    note: 'From a weather model at one point in the city, not from a rain gauge.',
    page: { href: '/watch/climate/', label: 'See it on the climate page' },
    columns: [
      ISO3, COUNTRY,
      { name: 'city', type: 'string', text: 'The city. For Côte d’Ivoire it is Abidjan.' },
      { name: 'date', type: 'date', text: 'The day, in universal time (UTC).' },
      { name: 'rain_mm', type: 'number', text: 'Rain on that day in millimetres. Empty when the weather service sent no figure, and that does not mean dry.' },
      { name: 'day_type', type: 'string', text: 'past: the model’s estimate of what fell. forecast: what it expects.' },
      REGION, URL_READ, RETRIEVED,
    ],
    key: ['iso3', 'date'],
  },
  health_targets: {
    id: 'health_targets', title: 'Health targets, country by country', topic: 'Targets and lists', source: 'own', method: 'targets', basis: 'worked out from WHO figures, which stay under WHO’s terms', from: [GHO], inside: 'who',
    text: 'Thirteen published global health targets and how each country’s latest figure compares with them.',
    note: 'Our own reading by one stated rule. It is not an official assessment.',
    page: { href: '/watch/scorecard/', label: 'See it on the health targets page' },
    columns: [
      ISO3, COUNTRY,
      { name: 'target', type: 'string', text: 'The measure behind the target, by our short name. workforce is our own sum of WHO’s figures for doctors and for nurses and midwives, for the newest year that has both.' },
      { name: 'target_name', type: 'string', text: 'The name of the target.' },
      { name: 'goal', type: 'string', text: 'What has to be reached, and by when.' },
      { name: 'goal_source', type: 'string', text: 'Who set the target.' },
      { name: 'status', type: 'string', text: 'Where the country stands, in the words of the website.' },
      { name: 'how_reached', type: 'string', text: 'The figures behind the status, in one line.' },
      { name: 'latest_year', type: 'year', text: 'The year of the latest figure.' },
      { name: 'latest_value', type: 'number', text: 'WHO’s latest figure, in the unit of the measure, under WHO’s terms. For workforce it is our sum of two of WHO’s figures.', whose: OF_WHO },
      { name: 'latest_value_is', type: 'string', text: 'Empty when that is the figure itself. For some HIV figures WHO prints only a limit: less than or more than.', whose: OF_WHO },
      { name: 'start_year', type: 'year', text: 'For targets that ask for a fall: the year the fall is counted from.' },
      { name: 'start_value', type: 'number', text: 'WHO’s figure in that year, under WHO’s terms.', whose: OF_WHO },
      { name: 'start_value_is', type: 'string', text: 'The same for the starting figure.', whose: OF_WHO },
      { name: 'needed_value', type: 'number', text: 'The figure that would meet the target.' },
      REGION, RETRIEVED, MADE,
    ],
    key: ['iso3', 'target'],
  },
  outlook_2030: {
    id: 'outlook_2030', title: 'Projections to 2030', topic: 'Targets and lists', source: 'own', method: 'projection', basis: 'worked out from WHO figures, which stay under WHO’s terms', from: [GHO], inside: 'who',
    text: 'Where each country’s figures would be in 2030 if the past pattern of change goes on, and the chance of meeting the target.',
    note: 'Our own projection. It is not a forecast by WHO or any government.',
    page: { href: '/watch/outlook/', label: 'See it on Road to 2030' },
    columns: [
      ISO3, COUNTRY,
      { name: 'measure', type: 'string', text: 'Our short name for the measure.' },
      { name: 'indicator', type: 'string', text: 'The name of the measure.' },
      { name: 'unit', type: 'string', text: 'What the figures count.' },
      { name: 'latest_year', type: 'year', text: 'The year of the latest published figure.' },
      { name: 'latest_value', type: 'number', text: 'WHO’s figure for that year, under WHO’s terms.', whose: OF_WHO },
      { name: 'goal', type: 'number', text: 'The figure that would meet the target.' },
      { name: 'goal_is', type: 'string', text: 'at most: the figure has to be this low. at least: it has to be this high.' },
      { name: 'meets_goal_now', type: 'string', text: 'yes or no: whether the latest figure already meets the target. too close to call: WHO’s range for that figure allows both answers.' },
      { name: 'middle_2030', type: 'number', text: 'The middle of the projection for 2030: half the outcomes are above it and half below.' },
      { name: 'low80_2030', type: 'number', text: 'Eight in ten outcomes for 2030 lie between this figure and high80_2030.' },
      { name: 'high80_2030', type: 'number', text: 'The upper end of that range.' },
      { name: 'low50_2030', type: 'number', text: 'Half of the outcomes for 2030 lie between this figure and high50_2030.' },
      { name: 'high50_2030', type: 'number', text: 'The upper end of that range.' },
      { name: 'chance_of_goal_percent', type: 'integer', text: 'The share of outcomes that meet the target in 2030, in percent. It is never below 5 or above 95, because the method is not that sure of anything.' },
      { name: 'status', type: 'string', text: 'projected, or why there is no projection. none to reduce: the figure is already zero, or WHO lists the country as free of malaria. too few cases: it has been zero in some years. only a limit known: WHO gives only a limit for the newest figure, for the first one or for the years between. no recent figure: nothing recent has been published.' },
      REGION, RETRIEVED,
      { name: 'latest_value_is', type: 'string', text: 'Empty when latest_value is the figure itself. For some HIV figures WHO prints only a limit: less than or more than.', whose: OF_WHO },
      { name: 'chance_is', type: 'string', text: 'less than where the chance is under 5 percent, more than where it is over 95. Empty when the number itself is the chance.' },
      MADE,
    ],
    key: ['iso3', 'measure'],
  },
  forecasts: {
    id: 'forecasts', title: 'Projections on the record', topic: 'Targets and lists', source: 'own', method: 'projection', basis: 'worked out from WHO figures, which stay under WHO’s terms', from: [GHO], inside: 'who',
    text: 'Every projection as we saved it: one row for each day of saving, country, goal and year. WHO’s figure is added when it comes.',
    note: 'Our own projections. They are not forecasts by WHO or any government. A saved projection is never changed.',
    page: { href: '/methods/#on-record', label: 'See how they are doing' },
    columns: [
      { name: 'saved_on', type: 'date', text: 'The day we saved the projection.' },
      { name: 'method_chosen_on', type: 'date', text: 'The day we chose this version of the method.' },
      { name: 'measure', type: 'string', text: 'Our short name for the measure.' },
      { name: 'goal', type: 'string', text: 'The name of the goal on the website.' },
      ISO3, COUNTRY,
      { name: 'from_year', type: 'year', text: 'The year of WHO’s latest figure on the day we saved the projection.' },
      { name: 'from_value', type: 'number', text: 'WHO’s figure, under WHO’s terms. Projections saved on 23 December 2026, and some saved on 24 December, hold it rounded to two decimals.', whose: OF_WHO },
      { name: 'year', type: 'year', text: 'The year the projection is for.' },
      { name: 'middle', type: 'number', text: 'The middle of the projection for that year: half the outcomes are above it and half below.' },
      { name: 'low80', type: 'number', text: 'Eight in ten outcomes for that year lie between this figure and high80.' },
      { name: 'high80', type: 'number', text: 'The upper end of that range.' },
      { name: 'goal_2030', type: 'number', text: 'The figure that would meet the goal in 2030.' },
      { name: 'chance_of_goal_percent', type: 'integer', text: 'The share of outcomes that meet the goal in 2030, in percent. It is never below 5 or above 95, because the method is not that sure of anything.' },
      { name: 'who_figure_since', type: 'number', text: 'The figure WHO has published for that year since, under WHO’s terms. Empty until there is one.', whose: OF_WHO },
      { name: 'inside_range', type: 'string', text: 'yes or no: whether WHO’s figure lies between low80 and high80. Empty until there is one.' },
      { name: 'chance_is', type: 'string', text: 'less than where the chance is under 5 percent, more than where it is over 95. Empty when the number itself is the chance.' },
      MADE,
    ],
    key: ['saved_on', 'measure', 'iso3', 'year'],
  },
  projection_settings: {
    id: 'projection_settings', title: 'Settings of the projections', topic: 'Targets and lists', source: 'own', method: 'projection', basis: 'worked out from WHO figures, which stay under WHO’s terms', from: [GHO],
    text: 'What the method chose for each goal, one row for each blend of paces in use. With these settings anyone can repeat the projections.',
    page: { href: '/methods/#settings', label: 'Read how they are chosen' },
    columns: [
      { name: 'measure', type: 'string', text: 'Our short name for the measure.' },
      { name: 'goal', type: 'string', text: 'The name of the goal on the website.' },
      { name: 'scale', type: 'string', text: 'What the pace is measured on. ln(rate): the logarithm of the rate. ln(p/(1-p)): the logarithm of the odds, for shares in percent.' },
      { name: 'first_year', type: 'year', text: 'The first year of WHO’s figures in use.' },
      { name: 'last_year', type: 'year', text: 'The last year of WHO’s figures in use.' },
      { name: 'years_ahead', type: 'integer', text: 'How many years the projection looks ahead.' },
      { name: 'past_cases', type: 'integer', text: 'The number of past cases behind the ranges.' },
      { name: 'own_pace_weight', type: 'number', text: 'The weight of the country’s own pace in this blend, from 0 to 1.' },
      { name: 'african_pace_weight', type: 'number', text: 'The weight of the middle African pace in this blend, from 0 to 1.' },
      { name: 'pace_over_years', type: 'integer', text: 'Over how many years both paces are measured.' },
      { name: 'stretch', type: 'number', text: 'How many times wider the ranges were made, so that about eight in ten past cases fall inside. 1 means not at all.' },
      MADE,
    ],
    key: ['measure', 'own_pace_weight', 'african_pace_weight', 'pace_over_years'],
  },
  latest: {
    id: 'latest', title: 'Newest figures, one row per country', topic: 'Targets and lists', source: 'mixed', method: 'latest',
    text: 'One row for each country, with the newest figure of every measure and the year it is for.',
    note: 'Two figures in one row can be from different years. The column beside each figure says which. Four HIV measures have a third column, for figures that are only a limit. The last two columns hold what WHO writes beside figures on stunting and tobacco use, for example that a figure is a projection.',
    columns: [ISO3, COUNTRY, REGION],
    key: ['iso3'],
  },
  countries: {
    id: 'countries', title: 'List of countries', topic: 'Targets and lists', source: 'own', basis: 'with capitals and population from the World Bank and French and Portuguese names from Unicode CLDR 48',
    from: [{ title: SOURCES.bank.name, path: SOURCES.bank.home }, { title: 'Unicode CLDR 48', path: 'https://cldr.unicode.org/' }], inside: 'bank',
    text: 'The 54 countries with their codes, names in English, French and Portuguese, region, capital and population.',
    note: 'French and Portuguese names come from Unicode CLDR 48. Capitals are as the World Bank lists them.',
    page: { href: '/watch/countries/', label: 'See the countries' },
    columns: [
      ISO3,
      { name: 'name', type: 'string', text: 'The country’s name in English, as in every other file here.' },
      { name: 'name_fr', type: 'string', text: 'The name in French.', whose: UNICODE },
      { name: 'name_pt', type: 'string', text: 'The name in Portuguese, as written in Portugal.', whose: UNICODE },
      REGION,
      { name: 'capital', type: 'string', text: 'The capital, as the World Bank lists it.', whose: OF_BANK },
      { name: 'population', type: 'integer', text: 'Everyone living in the country in the middle of the year.', whose: OF_BANK },
      { name: 'population_year', type: 'year', text: 'The year of the population figure.', whose: OF_BANK },
      { name: 'iso2', type: 'string', text: 'The two-letter code (ISO 3166). Namibia’s is NA, which R and Python read as “no value” unless they are told not to.' },
      { name: 'iso_number', type: 'string', text: 'The country’s three-digit code (ISO 3166). Some begin with a zero.' },
      { name: 'other_names', type: 'string', text: 'Other names in use, with a semicolon between them.' },
      { name: 'capital_note', type: 'string', text: 'What the World Bank’s list leaves out, where a government has named another capital.' },
      { name: 'rain_city', type: 'string', text: 'The city used in the rain file.' },
      { name: 'page', type: 'string', text: 'The country’s page on this website.' },
    ],
    key: ['iso3'],
  },
  measures: {
    id: 'measures', title: 'List of measures', topic: 'Targets and lists', source: 'own',
    text: 'One row for each measure: what it means, its unit, who publishes it, the years and countries covered, and how sure it is.',
    columns: [
      { name: 'measure', type: 'string', text: 'Our short name for the measure, and the name of its file.' },
      { name: 'name', type: 'string', text: 'The name of the measure.' },
      { name: 'meaning', type: 'string', text: 'What it is, in one sentence.' },
      { name: 'topic', type: 'string', text: 'The topic it is listed under.' },
      { name: 'unit', type: 'string', text: 'What the figure counts.' },
      { name: 'kind', type: 'string', text: 'Where the figures come from, in the same words as in the measure’s own file. Some single figures are projections, and the file says which.' },
      { name: 'source', type: 'string', text: 'Who publishes it.' },
      { name: 'source_name', type: 'string', text: 'The publisher’s own name for it.' },
      { name: 'source_code', type: 'string', text: 'The publisher’s code for it.' },
      { name: 'source_page', type: 'string', text: 'The publisher’s page about it, for reading.' },
      URL_READ,
      { name: 'first_year', type: 'year', text: 'The first year with a figure.' },
      { name: 'last_year', type: 'year', text: 'The last year with a figure.' },
      { name: 'countries', type: 'integer', text: 'How many of the 54 countries have at least one figure.' },
      { name: 'figures', type: 'integer', text: 'How many country-years have a figure. Figures for women and men alone are not counted a second time.' },
      { name: 'by_sex', type: 'string', text: 'yes when the file also has women and men apart.' },
      { name: 'range_level', type: 'integer', text: 'How sure WHO’s range is meant to be: 80, 90 or 95. Empty when there is no range, or when we could not find the level.' },
      { name: 'range_note', type: 'string', text: 'Where the level comes from, when that needs a word.' },
      { name: 'year_method_changed', type: 'year', text: 'The first year that seems to be worked out with a new method. This is our own conclusion from the figures.' },
      { name: 'note', type: 'string', text: 'What to know before using the figures.' },
      { name: 'source_changed', type: 'date', text: 'The day the publisher last changed any of the figures.' },
      RETRIEVED,
      { name: 'csv', type: 'string', text: 'The address of the CSV file.' },
      { name: 'excel', type: 'string', text: 'The address of the Excel file.' },
      { name: 'json', type: 'string', text: 'The address of the JSON file.' },
      { name: 'what_we_changed', type: 'string', text: 'What we changed between the publisher’s data and our file.' },
    ],
    key: ['measure'],
  },
  review: {
    id: 'review', title: 'Source review', topic: 'Targets and lists', source: 'own',
    text: 'What our nightly check of the sources found: old surveys, impossible figures, late updates and differences between two publishers.',
    page: { href: '/sources/', label: 'Read the review' },
    columns: [
      { name: 'reviewed_on', type: 'date', text: 'The day of the check.' },
      { name: 'result', type: 'string', text: 'Flag: a person should look before the figure is quoted. Note: a known gap or oddity. Passed: checked and in order.' },
      { name: 'area', type: 'string', text: 'The part of the data that was checked.' },
      { name: 'finding', type: 'string', text: 'What was found.' },
      { name: 'explanation', type: 'string', text: 'What it means for a reader.' },
      { name: 'figure', type: 'string', text: 'One figure or country behind the finding. A finding with several has a row for each.' },
    ],
    key: [],
  },
  dictionary: {
    id: 'dictionary', title: 'Dictionary of columns', topic: 'Targets and lists', source: 'own',
    text: 'One row for each column of each CSV file: what it means, its unit, its source and notes on the method. The last rows explain names in the JSON files.',
    columns: [
      { name: 'file', type: 'string', text: 'The name of the file.' },
      { name: 'position', type: 'integer', text: 'The place of the column in the file, counted from the left. Empty for the JSON files, where order means nothing.' },
      { name: 'column', type: 'string', text: 'The name of the column.' },
      { name: 'type', type: 'string', text: 'What the column holds: string (text), number, integer (a whole number), year or date. In the JSON files also an object or a list.' },
      { name: 'meaning', type: 'string', text: 'What the column means.' },
      { name: 'unit', type: 'string', text: 'For columns that hold figures: what they count.' },
      { name: 'source', type: 'string', text: 'Whose the column is: the publisher of the figures, or APHTF for our own labels and calculations.' },
      { name: 'who_code', type: 'string', text: 'For WHO’s measures: WHO’s code.' },
      { name: 'method_note', type: 'string', text: 'What to know before using the figures.' },
      { name: 'range_level', type: 'integer', text: 'For low and high: how sure the range is meant to be, in percent.' },
    ],
    key: ['file', 'column'],
  },
};

/** The columns of latest.csv depend on the measures, so they are made from their list. */
export const latestColumns = (measures: { id: string; title: string; unit: string }[]): Column[] => [
  ...TABLES.latest.columns,
  ...measures.flatMap((m): Column[] => [
    { name: m.id, type: 'number', text: `${m.title}, ${m.unit}: the newest figure.` },
    { name: `${m.id}_year`, type: 'year', text: `The year of the figure in ${m.id}.` },
    ...(MEANINGS[m.id]?.limits ? [{ name: `${m.id}_is`, type: 'string', text: `Empty when ${m.id} holds the figure itself. Where WHO prints only a limit: less than or more than.` } as Column] : []),
  ]),
  // Added later, and at the end: a column never moves.
  ...measures.filter((m) => MEANINGS[m.id]?.remarked).map((m): Column => ({ name: `${m.id}_remark`, type: 'string', text: `What WHO itself writes beside the figure in ${m.id}, word for word. Empty when it writes nothing.`, whose: OF_WHO })),
];
