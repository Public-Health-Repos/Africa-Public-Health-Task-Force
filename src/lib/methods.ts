/**
 * Every statistic, model and simulation on this site: the question it answers, how
 * it works, what has to be true for it to be right, and how we checked it.
 *
 * One source, two readers. The small "Assumptions" control beside a result
 * (components/Assumptions.astro) and the public page /methods/ both read from here,
 * so they can never disagree. Models in the Model Lab keep their own list in
 * src/content/models and are added to the page automatically.
 *
 * Rules for this file: plain words; the assumption most likely to change how someone
 * reads the number comes first; nothing here that the code does not do.
 */
import { REGIONS_ARE } from './conditions.ts';

export interface Ref { cite: string; title: string; where: string; url: string }

export type MethodGroup = 'reading' | 'comparing' | 'ahead' | 'simulating' | 'guarding';
export const methodGroups: { id: MethodGroup; name: string; blurb: string }[] = [
  { id: 'reading', name: 'Reading the figures', blurb: 'What a median, a total, a range or a score on this site means.' },
  { id: 'comparing', name: 'Comparing', blurb: 'Better or worse, first or ninth, met or missed, and whether two things move together.' },
  { id: 'ahead', name: 'Looking ahead', blurb: 'Where a measure is heading by 2030, and what it would take to get there.' },
  { id: 'simulating', name: 'Simulations', blurb: 'What could happen, played out many times on made-up people, with estimated vaccine coverage.' },
  { id: 'guarding', name: 'Keeping the data right', blurb: 'What every download has to pass before it reaches a page.' },
];

export interface Method {
  /** Anchor on /methods/. */
  id: string;
  group: MethodGroup;
  name: string;
  /** The question it answers, as a reader would ask it. */
  asks: string;
  steps: string[];
  /** The one line printed beside a result. */
  line: string;
  /** What has to be true for the result to be right, most important first. */
  assumes: string[];
  /** What it cannot tell you. */
  limits?: string[];
  formula?: string;
  checked: string[];
  refs?: Ref[];
  used: { label: string; href: string }[];
}

const REF = {
  ranks: { cite: 'Marshall and Spiegelhalter, 1998', title: 'Reliability of league tables of in vitro fertilisation clinics: retrospective analysis of live birth rates', where: 'BMJ 316:1701', url: 'https://doi.org/10.1136/bmj.316.7146.1701' },
  maternal: { cite: 'Alkema and others, 2016', title: 'Global, regional, and national levels and trends in maternal mortality between 1990 and 2015, with scenario-based projections to 2030', where: 'The Lancet 387:462', url: 'https://doi.org/10.1016/S0140-6736(15)00838-7' },
  child: { cite: 'Sharrow and others, 2022', title: 'Global, regional, and national trends in under-5 mortality between 1990 and 2019 with scenario-based projections until 2030', where: 'The Lancet Global Health 10:e195', url: 'https://doi.org/10.1016/S2214-109X(21)00515-5' },
  vaccine: { cite: 'Uzicanin and Zimmerman, 2011', title: 'Field effectiveness of live attenuated measles-containing vaccines: a review of published literature', where: 'The Journal of Infectious Diseases 204:S133', url: 'https://doi.org/10.1093/infdis/jir102' },
  spread: { cite: 'Guerra and others, 2017', title: 'The basic reproduction number (R0) of measles: a systematic review', where: 'The Lancet Infectious Diseases 17:e420', url: 'https://doi.org/10.1016/S1473-3099(17)30307-9' },
  serial: { cite: 'Vink, Bootsma and Wallinga, 2014', title: 'Serial intervals of respiratory infectious diseases: a systematic review and analysis', where: 'American Journal of Epidemiology 180:865', url: 'https://doi.org/10.1093/aje/kwu209' },
  chain: { cite: 'Abbey, 1952', title: 'An examination of the Reed-Frost theory of epidemics', where: 'Human Biology 24:201', url: 'https://pubmed.ncbi.nlm.nih.gov/12990130/' },
  between: { cite: 'Robinson, 1950, reprinted 2009', title: 'Ecological correlations and the behavior of individuals', where: 'International Journal of Epidemiology 38:337', url: 'https://doi.org/10.1093/ije/dyn357' },
  bestSet: { cite: 'Hansen, Lunde and Nason, 2011', title: 'The model confidence set', where: 'Econometrica 79:453', url: 'https://doi.org/10.3982/ECTA5771' },
  scoring: { cite: 'Gneiting and Raftery, 2007', title: 'Strictly proper scoring rules, prediction, and estimation', where: 'Journal of the American Statistical Association 102:359', url: 'https://doi.org/10.1198/016214506000001437' },
  testing: { cite: 'Tashman, 2000', title: 'Out-of-sample tests of forecasting accuracy: an analysis and review', where: 'International Journal of Forecasting 16:437', url: 'https://doi.org/10.1016/S0169-2070(00)00065-0' },
  neighbours: { cite: 'Verma and Lê, 1996', title: 'An analysis of sampling errors for the Demographic Health Surveys', where: 'International Statistical Review 64:265', url: 'https://pubmed.ncbi.nlm.nih.gov/12179593/' },
  homes: { cite: 'Skiles and others, 2013', title: 'Geographically linking population and facility surveys: methodological considerations', where: 'Population Health Metrics 11:14', url: 'https://doi.org/10.1186/1478-7954-11-14' },
  gap: { cite: 'Newcombe, 1998', title: 'Interval estimation for the difference between independent proportions: comparison of eleven methods', where: 'Statistics in Medicine 17:873', url: 'https://pubmed.ncbi.nlm.nih.gov/9595617/' },
  many: { cite: 'Benjamini and others, 2001', title: 'Controlling the false discovery rate in behavior genetics research', where: 'Behavioural Brain Research 125:279', url: 'https://doi.org/10.1016/S0166-4328(01)00297-2' },
  season: { cite: 'Kang and others, 2018', title: 'Spatio-temporal mapping of Madagascar’s Malaria Indicator Survey results to assess Plasmodium falciparum endemicity trends between 2011 and 2016', where: 'BMC Medicine 16:71', url: 'https://doi.org/10.1186/s12916-018-1060-4' },
  nets: { cite: 'Koenker and others, 2019', title: 'Quantifying seasonal variation in insecticide-treated net use among those with access', where: 'The American Journal of Tropical Medicine and Hygiene 101:371', url: 'https://doi.org/10.4269/ajtmh.19-0249' },
  latrines: { cite: 'Pullan and others, 2014', title: 'Geographical inequalities in use of improved drinking water supply and sanitation across sub-Saharan Africa: mapping and spatial analysis of cross-sectional survey data', where: 'PLOS Medicine 11:e1001626', url: 'https://doi.org/10.1371/journal.pmed.1001626' },
  wells: { cite: 'Pearson and others, 2016', title: 'Seasonal shifts in primary water source type: a comparison of largely pastoral communities in Uganda and Tanzania', where: 'International Journal of Environmental Research and Public Health 13:169', url: 'https://doi.org/10.3390/ijerph13020169' },
} satisfies Record<string, Ref>;

const EXPLORER = { label: 'Data explorer', href: '/watch/explorer/' };
const PROFILES = { label: 'Country profiles', href: '/watch/countries/' };
const OUTLOOK = { label: 'Road to 2030', href: '/watch/outlook/' };
const COMPARE = { label: 'Compare two measures', href: '/watch/compare/' };
const CLASSROOM = { label: 'Measles in one school', href: '/models/measles-school/' };
const SCORECARD = { label: 'Health targets', href: '/watch/scorecard/' };
const DISEASES = { label: 'Diseases', href: '/watch/diseases/' };
const COUNTRIES = { label: 'Countries', href: '/watch/countries/' };
const BULLETIN = { label: 'Weekly bulletin', href: '/watch/bulletin/' };
const NOTICES = { label: 'Outbreak notices', href: '/watch/signals/' };
const READINESS = { label: 'Emergency readiness', href: '/watch/readiness/' };
const CHECK = { label: 'Today’s data check', href: '/sources/' };

export const methods: Method[] = [
  // ---------------------------------------------------------------- Reading the figures
  {
    id: 'typical', group: 'reading', name: 'The typical African country',
    asks: 'What does this look like in the middle country?',
    line: 'The middle country. Every country counts once, whatever its size.',
    steps: [
      'Take each country’s latest figure, leaving out any that is more than three years older than the newest.',
      'The data explorer takes one year for all countries instead. It opens on the newest year that at least 80% of the usual countries have, and you can choose another.',
      'Line the countries up from lowest to highest.',
      'The one in the middle is the typical country. With an even number of countries, it is halfway between the middle two.',
    ],
    assumes: [
      'Every country counts once, so the Comoros weighs as much as Nigeria. This is the typical country, not what the typical person in Africa lives with.',
      'Countries with no recent figure are left out. They may be worse off than the ones that report.',
      'Outside the data explorer, figures up to three years apart can stand side by side.',
    ],
    limits: ['It hides how far apart countries are. The map and the ranking show that.'],
    formula: 'M = the middle value of x₁ … xₙ, one x for each country',
    checked: ['The calculation has to match known answers from R and NumPy before each publication.'],
    used: [EXPLORER, PROFILES, DISEASES, BULLETIN],
  },
  {
    id: 'totals', group: 'reading', name: 'African totals',
    asks: 'How many in all?',
    line: 'A sum of the countries that have a figure, so missing countries make it too low.',
    steps: [
      'Used only for counts: reported cases, estimated deaths and people. Rates and percentages are never added up.',
      'Add every country’s figure for the year.',
      'For a rate, divide the total by everyone who lives in the countries that have a figure. The population is the World Bank’s, for the same year.',
      'A year counts only when at least 80% of the countries that usually report have done so. Years with fewer are left out of the line, or marked.',
    ],
    assumes: [
      'A country with no figure adds nothing to the total. That is not the same as having no cases.',
      'Countries count in the same way. In practice, one that tests more finds more.',
      'Where WHO gives only a limit, such as “under 500 deaths”, we add the limit itself. A total with many limits can be a little too high.',
    ],
    checked: ['Totals are worked out from the same table you can download, so anyone can add them up again.'],
    used: [EXPLORER, DISEASES],
  },
  {
    id: 'regions', group: 'reading', name: 'The five regions of Africa',
    asks: 'Which countries are in North, West, Central, East and Southern Africa?',
    line: REGIONS_ARE,
    steps: [
      'We use the five regions of the African Union wherever a page, a list or a file shows regions.',
      'North Africa has 6 countries, West Africa 15, Central Africa 9, East Africa 14 and Southern Africa 10.',
      'Some countries lie between two regions. Here Mauritania is in North Africa, and Burundi and Chad are in Central Africa. Madagascar, Rwanda, South Sudan and Sudan are in East Africa.',
      'WHO puts 47 of the 54 countries in its African Region. The other seven are in its Eastern Mediterranean Region: Djibouti, Egypt, Libya, Morocco, Somalia, Sudan and Tunisia.',
    ],
    assumes: [
      'Countries of one region are neighbours, not alike. The figure in the middle of a region can hide large differences.',
      'Every country is in one region only, also where it has close ties with another.',
    ],
    limits: ['WHO’s own figures for its African Region cover 47 countries. Our African median takes in all of the 54 that have a figure, so the two can differ.'],
    checked: [
      'An automatic test counts the countries of each region and holds them against this list.',
      'Which of its regions WHO puts a country in was read from WHO’s own rows, where each row names it.',
    ],
    used: [EXPLORER, COUNTRIES, DISEASES, COMPARE, SCORECARD, READINESS, NOTICES, { label: 'Rain watch', href: '/watch/climate/' }],
  },
  {
    id: 'ranges', group: 'reading', name: 'WHO’s published ranges',
    asks: 'How sure is this figure?',
    line: 'The shading is WHO’s own range around its figure.',
    steps: [
      'For most of its modelled figures, WHO publishes a low and a high value as well as a best estimate.',
      'We show them as published. A range that does not contain its own figure is left out.',
      'Ranges are not all the same width by design. Most are meant to hold the true figure 95 times in 100, child deaths 90 times and maternal deaths 80 times. We looked up each one, and the list is below.',
    ],
    assumes: [
      'The range covers the doubt WHO’s model knows about. A mistake in the surveys or records behind the model is not in it.',
      'We pass the range on as it is. We did not work it out ourselves.',
    ],
    limits: ['Some measures, such as vaccine coverage and reported cases, come with no range. That does not make them exact.'],
    checked: ['A rule in the automatic tests: ranges are kept only when low, figure and high are in the right order.'],
    refs: [REF.maternal, REF.child],
    used: [EXPLORER, PROFILES, OUTLOOK],
  },
  {
    id: 'readiness', group: 'reading', name: 'Emergency readiness scores',
    asks: 'How ready does each government say it is for a health emergency?',
    line: 'Governments score themselves. Nobody checks the scores.',
    steps: [
      'Each year governments answer a WHO questionnaire on 15 areas, from laboratories to food safety. WHO calls the result the IHR self-assessment score, after the International Health Regulations.',
      'An area’s score is the average of its own questions, from 0 to 100.',
      'The total is the average of the 15 areas.',
      'We work out each area from its own questions. For 2025, WHO’s ready-made score for radiation emergencies differed from those questions, or was missing, in 42 of 54 countries.',
      'A change is given in points. From 50 to 60 is 10 points more.',
      'Areas that share the lowest score are all named.',
    ],
    assumes: [
      'Governments judged themselves honestly, and all by the same standard.',
      'They read the questions the same way every year. A jump can come from stricter or kinder marking.',
      'All 15 areas matter equally.',
    ],
    limits: ['A score is about capacity on paper. It does not show how a country performs in a real emergency.'],
    checked: ['The 15 areas, averaged, have to give WHO’s own total for each country. They do for all of them, and the nightly review checks it again.'],
    used: [READINESS, PROFILES],
  },
  {
    id: 'events', group: 'reading', name: 'Counting outbreak events',
    asks: 'How many outbreaks are there, when WHO writes several notices about each?',
    line: 'Notices about one disease count as one event until 120 days pass without a new one.',
    steps: [
      'Software reads every WHO outbreak notice from the last two years and picks out the disease and the African countries in its headline.',
      'Notices about the same disease with no gap longer than 120 days become one event.',
      'A country is shown beside the latest notice only if it is in the title of that notice. Countries in earlier titles are listed with the last date, or with “declared over” when WHO’s summary says so.',
      'A notice about the whole African Region, about several parts of the world or about a place elsewhere often names countries in its text. Those are shown in a lighter colour and listed apart, and never added to a country’s own count. For a regional notice we take the countries from WHO’s summary, which lists where the cases are.',
      'We say that no notice has been about a country only when none of the three kinds is. The text of a notice about another country can still mention it.',
      '“Next door” takes the notices of the last 120 days for each country that shares a border. Outbreaks declared over are left out. Each country keeps the date of its own latest notice.',
    ],
    assumes: [
      'WHO publishes notices for a small and selective share of outbreaks. No notice does not mean no outbreak.',
      'Outbreaks of the same disease in two countries at about the same time are counted as one event that names both.',
      'The date is when WHO published, which can be weeks after the first case.',
    ],
    checked: [
      'Every African country has to be found under each of its names. Tricky names have their own tests: Sudan virus disease in Uganda, Papua New Guinea, Guinea-Bissau.',
      'What each of the 54 country pages says about notices is compared with every notice before the site is published.',
      'Our list of the 105 borders between African countries matches the outlines on our map, and a public list of the world’s borders.',
    ],
    used: [NOTICES, BULLETIN, PROFILES],
  },
  {
    id: 'counts', group: 'reading', name: 'How an outbreak grows, by WHO’s totals',
    asks: 'How many cases has WHO counted, and how fast does the number grow?',
    line: 'Only people with a positive test are in it, and it grows when results arrive, not when people fall ill.',
    steps: [
      'Read WHO’s summary of every notice about the outbreak. Look for one exact form: “As of” a day, a number of confirmed cases, and the deaths among them.',
      'If anything leaves a doubt, take no number. Examples are another number in between, two countries in one sentence, more deaths than cases, or a day that does not fit the notice.',
      'Keep the totals about one country. A total can never fall. If one does not fit, keep the longest row that never goes down.',
      'For the pace, divide the cases added between two totals by the days between them, and multiply by seven. We show it to the nearest ten.',
      'Draw the chart as soon as there are four totals.',
    ],
    assumes: [
      'A case enters the total when its result is reported. A laboratory that catches up looks like a faster outbreak.',
      'Between two totals we show one even pace. Single days can differ a lot.',
      'WHO can revise its totals later. Each number links to its notice, so you can check it.',
    ],
    limits: [
      'People who fell ill and were never tested are not in the total.',
      'Deaths divided by cases is not the chance of dying for someone who falls ill today. Some people in the total are still ill, and mild cases are often never tested.',
    ],
    formula: 'cases a week = (total now − total before) ÷ days between them × 7',
    checked: [
      'WHO also writes how many cases were added since its last notice. For the Ebola outbreak of 2026 we compared 15 notices. In 14 the number is the same as ours. In one, of 8 October, WHO counts from two days later.',
      'Each number has to stand in the sentence that is kept with it. A test checks this before the site is published.',
      'We tried nine kinds of doubtful sentence, and totals made too high or too low on purpose. All were refused or left out.',
    ],
    used: [NOTICES],
  },
  {
    id: 'rain', group: 'reading', name: 'Rain in one city of each country',
    asks: 'How wet has it been, and what is coming?',
    line: 'From a weather model at one point in one city, not from a rain gauge.',
    steps: [
      'Take one city in each country, nearly always the capital. Read the daily rain that Open-Meteo’s weather models estimate for the last 30 days and forecast for the next seven.',
      'Add up the days. A day with no figure stays empty and is counted as missing, not as dry.',
    ],
    assumes: [
      'One point stands for the city. It says little about the rest of the country.',
      'The model’s estimate for past days is close to what fell.',
    ],
    limits: ['There is no comparison with a normal year yet, so a large total is not necessarily unusual.'],
    checked: ['A refresh is refused when a city is missing, when more than a quarter of days are empty, or when an amount is impossible.'],
    used: [{ label: 'Rain watch', href: '/watch/climate/' }],
  },
  {
    id: 'surveys', group: 'reading', name: 'Survey results by province',
    asks: 'What differs inside a country, and what has clearly changed?',
    line: 'From a sample of homes in the year shown, so a small gap or change can be chance.',
    steps: [
      'Household surveys ask people in a sample of homes in every province or region. We show the newest survey from 2010 or later.',
      'Some surveys list a large area and also the smaller areas inside it. We keep the smaller ones only, so that no home is counted twice.',
      'We match each survey region to the area on the map with the same name and borders. When they do not match, the figure is in the list, and the map has stripes there.',
      'The place of a region is counted among all regions of the survey, also those that the map cannot show.',
      'The figure for the whole country is the survey’s own, not our sum. We show it only when it lies between the lowest and the highest region, as an average must. It is compared with an earlier survey only when both list the same regions and reached all of them.',
      'Where the survey programme publishes a range for a region, we use it. For other percentages we work the range out from the number of people who were asked. A survey asks many neighbours, and neighbours are often alike, so we make the range 1.5 times as wide as for people picked one by one. On average, 48 earlier surveys of this kind needed that. For reading we make it 2.5 times as wide, because neighbours are more alike in that.',
      'Water, toilets and electricity are the same for everyone in a home, and often for a whole village. There we count 150 people, about 30 homes, as one answer.',
      'A region is compared with an earlier survey only when it had the same borders then. Fever, malaria, diarrhoea, chest infections, bed nets and thinness follow the seasons, so there the visits must also have been in the same months of the year.',
      'Some surveys could not visit a whole region, mostly because of fighting. When a tenth or more of its chosen places were left out, we say so beside the figure and compare it with nothing.',
      'We pass over a survey whose figure for the whole country is far out of line with the surveys before and after it.',
      'Of the earlier surveys that are left, we take the newest in which at least half of today’s regions can be compared. If there is none, we take the one with most of them. When fewer than three regions or fewer than a third can be compared, we show no changes.',
      'Then we work out how often chance alone would make a difference this large. We call a change clear only when that is rare. The more regions a country has, the stricter the rule: among 47 counties, some large differences appear by chance.',
      'The map, the list and the sentences all use this one result. Grey with the words “No clear change” means that the difference can be chance. Stripes with “Cannot say” mean that the survey gives nothing to judge it by.',
    ],
    assumes: [
      'A small gap between two provinces may be chance: both figures have a margin of error.',
      'The survey can be several years old, and life may have changed since.',
      'The homes that were visited are like the ones that were not. Where a tenth or more of the places in a region were left out, we do not rely on this.',
      'Neighbours are as alike as in earlier surveys of this kind. Where they are more alike, some changes that we call clear are chance.',
      'The two surveys asked the same question in the same way.',
      'Of the changes that we call clear, about 1 in 20 at most should be chance. That limit is our choice.',
    ],
    limits: [
      'A clear change does not say what caused it.',
      'WHO’s figure for the same country and year can differ from the survey’s. WHO’s is an estimate that also uses records and other surveys.',
      'Child deaths in a region are the average of the ten years before the survey, because one year has too few to count. We compare two surveys only when those ten years do not overlap.',
      'The HIV surveys changed their test around 2015. We compare only surveys from the same side of that year, and a survey of 2015 itself with none.',
      'Surveys differ in which latrines they count as improved, so we never compare that figure. The share with no toilet at home is compared.',
      'Some homes change their source of water with the season. We do not take that into account.',
      'A region can lose or gain a few villages without a new name. We leave out only moves of more than about 1 in 20 people.',
    ],
    formula: 'range of a share p among n people: Wilson’s 95% interval with n ÷ 2.25, which is 1.5 times as wide, with n ÷ 6.25 for reading, or with n ÷ 150 for water, toilets and electricity\nsame season: at least half of the shorter survey was done in months that the other survey covers too\nout of line: 10 points or more to the same side of the survey before and the survey after, for the whole country\nchange: the chance of a difference at least this large when nothing has changed, from the halves of the two ranges that face each other (Newcombe)\nclear: false discovery rate of 5% over all regions with one measure in one country (Benjamini and Hochberg)',
    checked: [
      'The rule for a clear change has to agree with a simulation of 2,000 draws, the one that other pages of this site use.',
      'What the sentences say about the highest and the lowest, and among how many, has its own tests.',
      'Names are matched by software, and mismatches are listed on each country’s page instead of being guessed.',
      'The people asked in all regions are added up. If there are more than in the whole country, the new list waits until a person has looked.',
      'For each survey that we use we searched for places that could not be visited, in reports, catalogues and studies. We could not read every report in full. The list, with its sources, is on the page of limits.',
      'We laid the survey programme’s maps of the two surveys over each other, and compared how many of the country’s people a region holds in each. In six countries, some regions had kept their name but not their area. Those are not compared.',
      'Each survey that shares enough regions with another one is held against it, to see whether its regions look like themselves. One did not, Sierra Leone’s of 2013: its regions had each other’s names in the source. We leave it out. The test sees names that are thoroughly mixed up. Two names exchanged it mostly misses.',
      'Between surveys at most three years apart, little can change in who can read. With the wider range, the regions differ about as much as chance allows.',
    ],
    refs: [REF.neighbours, REF.homes, REF.gap, REF.many, REF.season, REF.nets, REF.latrines, REF.wells],
    used: [COUNTRIES],
  },

  // ---------------------------------------------------------------- Comparing
  {
    id: 'verdict', group: 'comparing', name: 'Better, worse or too close to call',
    asks: 'Is this country doing better than the middle African country?',
    line: '“Too close to call” means WHO’s range for this country includes the African median.',
    steps: [
      'The African median is the figure of the middle country, when all are put in order. We use each country’s latest figure, unless it is more than three years older than the newest.',
      'Where WHO publishes a range, we say better or worse only when the whole range lies on one side of the median.',
      'Where it does not, we say so only when the figure is more than 5% away from the median. Closer figures are “About the same”.',
      'Counts of cases and deaths are not compared, because large countries have more of everything. Nor is the share of adults living with HIV, because it rises when treatment keeps people alive. Nor is health spending, because a higher share can also come from a small economy or from a lot of foreign aid.',
      'Two more are shown without a verdict and without a place. The suicide rate is not adjusted for age. For hepatitis B in children WHO mixes country reports with estimates, and asks for caution when countries are compared.',
      'For a change over ten years, less than 5% is “Little change”. More is “Improved” or “Got worse” only when at least 9 in 10 of the pairs of values WHO’s ranges allow moved the same way.',
    ],
    assumes: [
      'The African median is treated as exact. It is steadier than any one country’s figure, but not certain.',
      'WHO’s ranges are not all equally sure. For most measures they should hold the true figure 95 times in 100. For deaths of children it is 90, and for deaths in pregnancy and childbirth 80.',
      'The 5% margin is our choice: a rule of thumb, not a test.',
      'WHO’s errors in two years of one country move together, as described under the health targets.',
    ],
    limits: ['“Better” means better than the middle African country. It does not say that the level is good enough.'],
    checked: [
      'The same rule is run by software on every measure and country, and is tested on made-up figures whose answer is known.',
      'It replaced a simpler rule on 23 December 2026: more than 5% from the median, whatever WHO’s range said. For 574 of the 1,622 marks of better or worse on the country profiles, that range also held the median.',
    ],
    used: [PROFILES],
  },
  {
    id: 'change', group: 'comparing', name: 'Change over time',
    asks: 'Has it got better or worse?',
    line: 'Compares two of the publisher’s own figures for the same country. WHO also revises past years.',
    steps: [
      'For a change since a year, take the figure for that year and the latest one. The change is the difference as a share of the first.',
      'For the direction, look at the last ten years. A country that improved for 20 years and then slipped back is shown as getting worse now.',
      'When a publisher changes how it works out a measure, figures from before and after the change are never compared. The line is broken at that year.',
    ],
    assumes: [
      'Both figures were made in the same way. We break the line where we know they were not, but a change nobody announced would be missed.',
      'The first and the last year are typical. A bad year at either end makes the change look larger or smaller than it is.',
      'We compare the two figures alone, so a small change may be no change at all. Only the country briefs also ask whether WHO’s ranges agree.',
      'A rise in reported cases can mean more disease, or more testing.',
    ],
    limits: ['It says nothing about why the figure moved.'],
    formula: 'change = (latest − first) / first',
    checked: ['The nightly review looks for sudden jumps shared by many countries at once, which is what a change of method looks like. A person then reads the publisher’s notes.'],
    used: [EXPLORER, PROFILES, DISEASES, BULLETIN],
  },
  {
    id: 'ranks', group: 'comparing', name: 'Range of places',
    asks: 'Is 5th really better than 9th?',
    line: 'Places are uncertain. The range holds 9 in 10 of the places a country could take.',
    steps: [
      'Put the countries in the order of their figures. Countries with the same figure share a place.',
      'Draw one believable value for every country from the range WHO published for it.',
      'Rank the countries on those values and note each one’s place.',
      'Do it 1,000 times.',
      'The range is the middle 90% of the places a country took. It always holds the place that the published figures give.',
    ],
    assumes: [
      'The true value is as likely to be above WHO’s figure as below it, and WHO’s range says how far away it could be.',
      'An error for one country says nothing about the error for another. WHO uses shared models, so errors partly move together, and our ranges are probably a little too wide.',
      'A country without a published range is treated as exact, so its own range looks too narrow.',
    ],
    limits: [
      'Measures without a WHO range, such as vaccine coverage, show the place alone.',
      'In the data explorer, a country has no range when WHO gives none for it, or gives only a limit.',
      'Numbers of cases and deaths get no range of places, also when they are shown for every 100,000 people.',
    ],
    formula: 'each run: xᵢ = vᵢ − |z|·(vᵢ − lowᵢ)/q, or vᵢ + |z|·(highᵢ − vᵢ)/q, each half of the time\nz is drawn from the normal curve; q = 1.96 for a 95% range, 1.64 for 90%, 1.28 for 80%',
    checked: [
      'Forty thousand draws from a made-up range have to leave the right share outside each end, for 80%, 90% and 95% ranges.',
      'Countries whose ranges do not overlap have to keep their exact place, and near-identical countries have to swap freely.',
    ],
    refs: [REF.ranks],
    used: [EXPLORER, PROFILES],
  },
  {
    id: 'targets', group: 'comparing', name: 'Met, close or far from a target',
    asks: 'Has a country reached a health target?',
    line: 'Each target has one stated rule, read on WHO’s latest figure.',
    steps: [
      'A limit, such as no more than 25 deaths, is met at or below the line. Up to one and a half times the line is close.',
      'A minimum, such as at least 90% vaccinated, is met at or above the line. Nine tenths of it or more is close.',
      'A cut, such as 80% lower than in 2015, is met when the whole cut has been made.',
      'For tuberculosis and malaria, WHO’s own plans also set a smaller cut for 2025: 50% and 75%. A country that has made it is “Past the 2025 step” and counts as close. For the other cuts, nine tenths of the whole cut is close.',
      'Where WHO publishes a range, we ask how many of the values it allows would change the mark. If it is more than 1 in 10, the mark says “Too close to call”.',
      'A country gets no mark where there was no malaria to cut, or where the first figure is so small that a percentage would mislead. The same goes for a figure that is more than three years older than the newest one for that measure.',
      'WHO prints a very low rate of new HIV infections as a limit, such as “<0.1”. Nobody can say how far such a country still has to go, so it gets no mark, unless that figure already meets the goal.',
      'Health workers are doctors, nurses and midwives together. WHO gives two figures, and we add them up for the newest year that has both.',
    ],
    assumes: [
      'Several goals were set for the world as a whole. We read each country against them, although a country may have agreed another target of its own.',
      'Most of the latest figures are one to three years old, and some for health workers are older. Recent gains and setbacks do not show yet.',
      'What counts as close is our choice where no agreement sets a step, and the same for every country.',
      'WHO’s errors in the first and the last year of a cut move together, because both years come from the same model. We use 0.7, on a scale from 0 (not at all) to 1 (completely). When WHO revised its malaria figures in December 2026, its corrections to two years of one country went together at 0.6 to 0.9.',
      'New HIV infections are read per 1,000 people, although the goal counts people. Where the population grows, the rate falls faster than the number.',
    ],
    limits: [
      'A country improving fast from a bad start can still be far from a target, and a country getting worse can still meet one.',
      'Vaccine coverage and numbers of health workers have no published range, so their marks look more certain than they are.',
    ],
    formula: 'for a cut, 2,000 runs: e₁ = √0.7·z₀ + √0.3·z₁ and e₂ = √0.7·z₀ + √0.3·z₂, each z drawn from the normal curve\na year’s value = v + e·(high − v)/q when e is above 0, and v + e·(v − low)/q when it is below; q is 1.96 for a 95% range\nfor a limit or a minimum the share is worked out exactly from the same curve',
    checked: [
      'Each target was checked against the text of the agreement it comes from. In December 2026 four were found to be wrong and corrected. The same check found that our “close” was easier than WHO’s own 2025 step for tuberculosis and malaria. That is corrected too.',
      'WHO’s tuberculosis report of 2026 says that Namibia and South Africa reached the 2025 step and that Kenya, Tanzania and Zambia came close. Our rule puts South Africa past it, and calls Namibia, Kenya and Tanzania too close to call. It puts Zambia behind, because the figures WHO publishes for it show a fall of 30%.',
      'The rules are tested on made-up countries at every edge.',
    ],
    refs: [{ cite: 'World Health Organization, 2026', title: 'Global tuberculosis report 2026, section 1.1: TB incidence', where: 'WHO', url: 'https://www.who.int/teams/global-programme-on-tuberculosis-and-lung-health/tb-reports/global-tuberculosis-report-2026/tb-disease-burden/1-1-tb-incidence' }],
    used: [SCORECARD, PROFILES],
  },
  {
    id: 'together', group: 'comparing', name: 'Do two measures move together?',
    asks: 'Do countries that are high on one measure tend to be high on the other?',
    line: 'Moving together does not show that one causes the other.',
    steps: [
      'Take a year for which at least 25 countries have both figures. A country without a figure for that year may use one from up to three years before, and its bubble is then hollow. Numbers of cases, deaths or people are divided by population first.',
      'Put the countries in order on each measure, and see how closely the two orders agree. The answer runs from +1 (same order) through 0 (no pattern) to −1 (opposite order). When nearly all countries share one figure, and fewer than 12 differ from it, no link is worked out.',
      'Redraw the list of countries at random 1,000 times, allowing repeats, and work it out again each time. The middle 95% of the answers is the range.',
      'Put it in words by one rule, whatever the sign. Below 0.3, or with a range that includes 0, there is no clear link. Up to 0.5 the link is weak, up to 0.7 it is clear, and above that it is strong.',
      'Leave out one region at a time, then the six island states, and work it out again. We say so when the link is no longer clear, when it reverses, or when it moves by 0.1 or more into another word.',
      'For small numbers WHO gives only a limit, such as “under 100 deaths”. The country is then drawn at that limit with an arrow. We work the link out once with the limit and once with zero, and say so when the answer changes.',
      'Ask what is left among countries with a similar GDP per person, by taking out what each measure shares with it. GDP is the size of the whole economy. Then look inside each country with at least eight years of figures. Count where the two rose and fell together, and where one rose as the other fell (0.3 or more, either way).',
    ],
    assumes: [
      'Each country counts once, whatever its size.',
      'The link runs steadily up or steadily down. A U-shaped link would look like no link.',
      'Countries are separate pieces of evidence. Neighbours are alike, so the real range is wider than the one shown.',
      'The two measures were worked out separately. WHO sometimes uses one measure to estimate another, which makes a link by itself. The page says so for the pairs we know of.',
      'The pair was chosen before looking. There are more than 1,000 pairs to try, and some will look linked by chance.',
      'Each figure is taken as exact. WHO’s own uncertainty is shown for a chosen country and is not part of the range.',
    ],
    limits: [
      'A pattern between countries need not hold between people inside them.',
      'Two things that both change steadily over the years nearly always seem to move together, so what happened inside countries is weak proof.',
      'WHO’s own model of deaths of mothers already uses GDP per person. Its model of anaemia uses an index with income in it. For at least these two, the check on GDP says less.',
    ],
    formula: 'ρ = correlation between the two sets of places (Spearman)\nrange = 2.5th to 97.5th percentile over 1,000 redrawn lists of countries (percentile bootstrap)\nwith a similar GDP per person: (ρxy − ρxz·ρyz) / √((1 − ρxz²)(1 − ρyz²)), where z is GDP per person (partial rank correlation)',
    checked: [
      'The correlation has to match worked examples from R, including tied places.',
      'Four pairs were worked out a second time in Python, straight from WHO’s own rows. The website has to give the same answers.',
      'No sentence may claim a cause. A test reads every sentence for every pair of measures.',
    ],
    refs: [REF.between],
    used: [COMPARE],
  },

  // ---------------------------------------------------------------- Looking ahead
  {
    id: 'projection', group: 'ahead', name: 'Projection to 2030',
    asks: 'If things go on as they have, where will this be in 2030?',
    line: 'Assumes the years to 2030 hold no bigger surprises than past years did.',
    steps: [
      'Start from the country’s latest WHO figure.',
      'Carry it forward at a yearly pace that blends two: the country’s own recent pace and the pace of the middle African country. There are 29 such blends. We test all of them on past years, and use every one that was not clearly worse than the best. On most goals the African pace counts for more than the country’s own.',
      'Stand in each earlier year, look as far ahead as 2030 is today, and write down how wrong each blend was, for every country.',
      'Those past errors become the possible futures. Each one is a real country’s surprise, replayed on this one. The middle path runs through the middle of them, so where past forecasts usually missed on one side, it is moved to that side. We take them from other countries only, and from the half of past cases that started at the most similar level.',
      'If past ranges caught fewer than 8 in 10 of what happened, we stretch them.',
      'The chance of reaching a goal is the share of those futures that reach it. We say likely from 65 in 100, and unlikely below 35.',
    ],
    assumes: [
      'Countries move towards the usual pace. The middle path mixes a country’s own recent pace with that of the middle African country. On some goals only the middle country’s counts, because it was the better guide in past years. So a country that has stood still can be drawn moving, up or down, and a very fast one slowing down. Past misses then move the path, on some goals past both paces.',
      'What drove both paces carries on. A war, an epidemic, a funding cut or a breakthrough larger than those already in the record would break the forecast.',
      'The outlook starts from the latest WHO figure, even when that year was unusual. When it jumped, we say so.',
      'In 2020 and 2021 many figures dipped during the COVID-19 pandemic and then came back. We measure the pace from 2019 instead, so that the return does not look like a trend. No past year can test this choice.',
      'One odd year at the start is not a trend. The pace starts from the middle of three years around its first year.',
      'Other countries’ past surprises are a fair guide to this country’s future ones.',
      'We forecast the figure WHO will publish for 2030, starting from a single figure. In most countries WHO’s own range for today is wider than our range for 2030. So the true rate is less certain than the chance we give.',
    ],
    limits: [
      'It does not know about new vaccines, budgets, laws or plans.',
      'For very low rates WHO gives only a limit, such as “<0.1” new HIV infections per 1,000 people. We leave such a figure out and say that we cannot tell.',
      'Our test is easier than real forecasting. It uses past years as WHO counts them today, revised and smoothed with later data. Real forecasts start from rougher figures and miss by more.',
      'At the real vaccine goals, high chances came true less often than we said.',
      'It is a reading of the past, not a promise and not an official projection by WHO or any government.',
    ],
    formula: 'z = ln(rate), or ln(p / (1 − p)) for a percentage p\nẑ(T + h) = z(T) + h · (a · own pace + b · African median pace), for each blend (a, b, 3 or 5 years) in use\nin use: every blend whose average miss is at most 2 standard errors above the best one’s, countries compared in pairs\nfutures: ẑ(T + h) + e, with e that blend’s past error for each other country and year among the half nearest in z\nstretched: middle + k · (future − middle), with the smallest k from 1 to 3 that would have held 80 in 100\nblends and k are chosen on past years alone',
    checked: [
      'Every past forecast uses only earlier years, as WHO counts them today, and never the country’s own errors.',
      'We tried nine versions of the method on past years and publish how each one did.',
      'A second version, written separately in Python, has to give the same results.',
      'We publish how often it was right for each measure, including the ones where it does no better than assuming nothing changes.',
      'Every projection is saved when it first appears here, never changed, and marked when WHO publishes the answer.',
    ],
    refs: [REF.testing, REF.bestSet, REF.scoring],
    used: [OUTLOOK],
  },
  {
    id: 'pace', group: 'ahead', name: 'What if the pace changed?',
    asks: 'How fast would it have to go?',
    line: 'A what-if, not a forecast: the same cut every year until 2030.',
    steps: [
      'For a death or disease rate, the pace is how much it falls each year. For coverage, it is how much the share of people still missed falls each year.',
      'Apply the pace you choose, year after year, from the latest figure.',
      'The marks on the slider show the real recent pace of this country, of the middle African country, and of the fastest tenth. As in the projection, that pace never starts in 2020 or 2021, and one odd year at the start does not count.',
    ],
    assumes: [
      'The same percentage is cut every year. In real life the last stretch is usually harder.',
      'It says how fast, not how. Nothing here shows that a particular programme would reach that pace.',
    ],
    formula: 'gap(T + h) = gap(T) · (1 − pace)ʰ',
    checked: ['Working out the pace between two figures and applying it has to give the second figure back.'],
    used: [OUTLOOK],
  },
  {
    id: 'precedent', group: 'ahead', name: 'Has anyone done it?',
    asks: 'Has any African country moved this fast before?',
    line: 'Counts progress below a country’s previous best, so recovering from a crisis does not count.',
    steps: [
      'Work out how large a cut this country needs by 2030.',
      'Look at every African country since 2000, over a stretch of the same length.',
      'Measure the fall from the lowest level the country had already reached. The lower level has to last into the following year.',
    ],
    assumes: [
      'A crisis that began before 2000 cannot be seen in our record, so some recoveries may still count as progress.',
      'What another country did, in its own time and with its own money, says something about what is possible here. It does not say it is easy.',
    ],
    checked: ['Made-up countries that recover from a crisis, or have one odd year, have to be told apart from real progress.'],
    used: [OUTLOOK],
  },
  {
    id: 'lives', group: 'ahead', name: 'From rates to people',
    asks: 'How many people is that?',
    line: 'Births and population are held at their latest level.',
    steps: [
      'Multiply the rate by the number of births, or of people, in the country.',
      'Births are the World Bank’s birth rate times its population figure.',
    ],
    assumes: [
      'Births and population stay as they are now. In countries that are growing, the real number would be larger.',
      'It carries the uncertainty of the rate, which we show, and of the birth and population figures, which we do not.',
    ],
    limits: ['We do not do this for malaria or HIV, whose rates count people at risk and not everyone.'],
    formula: 'births = population · birth rate / 1,000\ndeaths = births · death rate / 1,000 (or / 100,000 for mothers)',
    checked: ['The figures behind it are on the country’s profile, so anyone can repeat the sum.'],
    used: [OUTLOOK],
  },

  // ---------------------------------------------------------------- Simulations
  {
    id: 'classroom', group: 'simulating', name: 'Measles in one school',
    asks: 'If one child with measles walks in, what happens?',
    line: 'Assumes no child had a campaign dose or measles before, that children mix evenly and are equally infectious, and that nobody steps in.',
    steps: [
      'Children now aged 6 to 11 were one year old in six different years. Take the estimates by WHO and UNICEF for those years, for each dose. Our average of the six is the coverage of the school.',
      'Fill a school with made-up children and give that many of them one dose or two.',
      'If the reader adds a campaign, draw at random which children it reaches. A campaign for 50% reaches exactly half of them. Each gets one more dose. For a child who already had two, a third changes nothing.',
      'Draw how well the vaccine works and how fast measles spreads from the published ranges. One dose protects 72 to 95 in 100 children and two protect 88.3 to 98.3. One draw sets both, so where one dose works well, two do too. One case infects 12 to 18 others when nobody is protected.',
      'Decide by chance which children the vaccine protects: it protects most, but not all.',
      'One more child arrives with measles, who is not counted among the school’s own. In each round, about 12 days, every child without protection can catch it from every child who fell ill in the round before.',
      'Go on until nobody new falls ill. Then do it again, 2,000 times in all, because chance matters.',
      'Play the same children, with the same luck, in a school at WHO’s 95% for both doses and without a campaign. A first dose that already reaches more than 95% stays as it is. The vaccine is then the only difference between the two schools.',
    ],
    assumes: [
      'No child had a dose in a campaign, and none had measles before. The estimates by WHO and UNICEF count only the doses that routine services give. Campaigns reached about 341 million people in WHO’s African Region from 2017 to 2021, with follow-up campaigns every 2 to 4 years. So the real risk can be lower than shown.',
      'The campaign slider is the reader’s own “what if”. The page does not know how many children campaigns reached in a country, so the slider starts at 0. The school at WHO’s 95% counts every dose, wherever it was given.',
      'A campaign on the slider reaches children by chance, whether or not they had a dose, and its dose protects like a routine one. Real campaigns reach children without a dose less often. In 12 surveys after campaigns, 12 to 92 in 100 of those children had been reached. Each time that was a smaller share than of all children. So a real campaign can protect fewer children than one of the same size here.',
      'Children mix evenly. In real schools they sit in classes and play with friends.',
      'Every ill child passes measles on equally easily. In real outbreaks a few infect many others, and many infect nobody. So more outbreaks end at once than here, and fewer become large. We tried it with a fifth of the ill children causing half of all infections. A school of 100 children at 95% then had a large outbreak in about 25 in 100 runs instead of about 35.',
      'Nobody steps in: no catch-up vaccination, no staying at home, no closed school.',
      'The school is like the country. Real children without the vaccine often live near each other, so some schools are at far more risk than this and others at far less.',
      'One dose at 9 to 11 months protects 72 to 95 in 100 children, and two doses protect 88 to 98 in 100. Each range holds the middle half of the results in one review. For one dose we use its better-checked results: the dose was on record and a laboratory had confirmed the measles. In all results for one dose together it was 62 to 91. With that range, more children would fall ill wherever many have had only one dose. For two doses, the review’s summary does not say how old the children were at the first. Each run draws its own values, and none is more likely than another.',
      'The vaccine may protect fewer children than that. The review found generally lower values in WHO’s African Region than elsewhere, and most countries there give the first dose at 9 months. In one French school two doses protected about 83 in 100 children who had the first at 9 to 11 months. With that value, a school of 100 children at 95% has a large outbreak in about 95 in 100 runs instead of about 35. Two other studies found about 95 in 100, even after a first dose before 9 months. The review that joined them rates this evidence as very low in quality.',
      'One case infects 12 to 18 others when nobody is protected. This often cited range describes whole communities, and the review we cite found that estimates vary more than that. A study of one German school found about 31, and a vaccine that protected more than 99 in 100. So in a school measles may spread faster than it does here, and the vaccine may also hold better.',
      'The model knows who was ill in the same round, not who met whom. The child who passed it on is drawn at random among those who were ill.',
    ],
    limits: [
      'It is a way to see why coverage matters. It is not a forecast for a real school or an official estimate.',
      'The page calls an outbreak large when at least one child in ten catches measles. That line is ours.',
    ],
    formula: 'chance that an unprotected child is infected in a round with I ill children = 1 − (1 − R₀/N)ᴵ\nN is the number of children in the school, R₀ the 12 to 18 above (Reed and Frost’s chain of infection)',
    checked: [
      'For schools of 12, 40 and 100 children, the simulated average, spread and chances have to match the exact ones. Those are worked out through every possible chain of infection. For the school of 12 this is done with a campaign too.',
      'A second simulation, written separately from the textbook rule, has to agree with the first.',
      'The same children are followed at several levels of coverage, and with campaigns of every size on the slider. More vaccine must never make a single run worse, and a campaign that reaches nobody must change nothing.',
      'The school you watch and the count of 2,000 schools have to agree in every run.',
      'A real outbreak has to fall inside the range that holds 9 in 10 runs: a French school where 49 of 643 students caught measles. For 21 of the 643 there was no record of a dose. We count them as fully vaccinated, because none fell ill. Then 49 or more fall ill in about 20 in 100 runs. If the 21 had had no dose, it would be about 45 in 100. With measles spreading as fast as in the German school, it would be about half.',
    ],
    refs: [
      REF.vaccine, REF.spread,
      { cite: 'van Boven and others, 2010', title: 'Estimation of measles vaccine efficacy and critical vaccination coverage in a highly vaccinated population', where: 'Journal of the Royal Society Interface 7:1537', url: 'https://doi.org/10.1098/rsif.2010.0086' },
      REF.serial, REF.chain,
      { cite: 'Lloyd-Smith and others, 2005', title: 'Superspreading and the effect of individual variation on disease emergence', where: 'Nature 438:355', url: 'https://doi.org/10.1038/nature04153' },
      { cite: 'Burton and others, 2009', title: 'WHO and UNICEF estimates of national infant immunization coverage: methods and processes', where: 'Bulletin of the World Health Organization 87:535', url: 'https://doi.org/10.2471/BLT.08.053819' },
      { cite: 'Masresha and others, 2023', title: 'Progress toward measles elimination: African Region, 2017–2021', where: 'Morbidity and Mortality Weekly Report 72:985', url: 'https://doi.org/10.15585/mmwr.mm7236a3' },
      { cite: 'Danovaro-Holliday and others, 2024', title: 'Lessons from recent measles post-campaign coverage surveys worldwide', where: 'Vaccines 12:1257', url: 'https://doi.org/10.3390/vaccines12111257' },
      { cite: 'Nic Lochlainn and others, 2019', title: 'Effect of measles vaccination in infants younger than 9 months on the immune response to subsequent measles vaccine doses', where: 'The Lancet Infectious Diseases 19:1246', url: 'https://doi.org/10.1016/S1473-3099(19)30396-2' },
      { cite: 'Bénet and others, 2025', title: 'Investigation of a measles outbreak in a highly vaccinated middle school, France, 2023', where: 'Eurosurveillance 30(46)', url: 'https://doi.org/10.2807/1560-7917.ES.2025.30.46.2500130' },
    ],
    used: [CLASSROOM],
  },

  // ---------------------------------------------------------------- Keeping the data right
  {
    id: 'gate', group: 'guarding', name: 'The gate every download passes',
    asks: 'What stops a mistake at the source from reaching this site?',
    line: 'Every new version is compared with the one we hold before it replaces it.',
    steps: [
      'Impossible figures are never used: a negative rate, vaccine coverage above 100%, a year in the future, a file with no countries in it.',
      'Everything else is compared with the copy we have, country by country and year by year. How far a figure may move depends on how that measure, and that country, moved before.',
      'If a few countries moved too far or are missing, the new version waits. It is used once the source has sent the same figures on three different days. A slip is usually gone by then.',
      'If most countries changed at once, or the figures contradict each other, the new version waits until a person has looked. It also waits for a person when a warning of WHO, or many of its signs such as “<”, are gone.',
      'Each measure is judged by itself, so one that waits does not hold up the others. Its last good copy stays on the site, with the day it was read and the reason.',
      'New outbreak notices never wait. One or two that are no longer on WHO’s list stay here for three days, marked, and then leave. When more are gone at once, they stay until WHO’s list has said the same on three days. When many are gone, a person decides.',
      'Every refresh, and what it changed, is written to a public record.',
    ],
    assumes: [
      'A mistake looks different from the day before. A figure that has been wrong all along will pass, which is why there is a second look.',
      'The past shows how far a measure can move. A real change that is larger than any before has to wait, for three days or for a person.',
    ],
    limits: [
      'A small mistake can pass. A figure that is a tenth too high often looks like an ordinary change.',
      'A slip in one country is harder to see than a slip in all of them. If a country’s newest figure were half of what it should be, it would often pass. The page with today’s data check says how often.',
      'In an outbreak, cases can rise tenfold within a year. A wrong count for one country can then look like news.',
    ],
    checked: [
      'Before every publication, a program damages a stored copy of our figures on purpose, in many ways. If one damaged copy gets through, nothing is published.',
      'After every refresh, it does the same to the new figures. If one gets through there, the page with today’s data check shows it and a person is told.',
      'Real yearly updates from the World Bank since 2017 go through the same gate. None is refused. About two in three are used the same day, and nearly all the others after three days.',
    ],
    used: [CHECK],
  },
  {
    id: 'second-look', group: 'guarding', name: 'The nightly second look',
    asks: 'Are the figures on this site the ones the source published?',
    line: 'A separate program reads the figures again and compares them.',
    steps: [
      'Every night, separate code reads a sixth of our measures again from WHO and compares every figure. So each measure is checked at least once a week.',
      'Four measures are compared with a second publisher, the World Bank: life expectancy, deaths before the age of five, maternal deaths and tuberculosis.',
      'Readiness scores are added up again. Counts of people are compared with the population of the country.',
      'WHO writes some very small figures only as a limit, such as “fewer than 100”. We check that we still show each of them that way.',
      'New surveys and newer maps are looked for. Only a person changes a map.',
      'When something needs a person, an alarm goes to the task force the same night.',
    ],
    assumes: [
      'It can show that we copied a figure correctly. It cannot show that the figure is true.',
      'Two publishers often draw on the same surveys, so their agreement is weaker evidence than it looks.',
    ],
    checked: ['Results are published every day, including the figures on which two publishers disagree.'],
    used: [CHECK],
  },
];

export const methodById = new Map(methods.map((m) => [m.id, m]));
export function methodOf(id: string): Method {
  const m = methodById.get(id);
  if (!m) throw new Error(`No method called "${id}" in src/lib/methods.ts`);
  return m;
}
