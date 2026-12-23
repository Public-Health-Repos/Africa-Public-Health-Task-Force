/**
 * Every error we have found on this site, in public.
 *
 * Add new entries at the top. Say what was wrong, who could have seen it, how it
 * was found and what now stops it happening again. Never delete an entry.
 * Shown on /corrections/ and in the open data feed at /data/corrections.json.
 */
export interface Correction {
  id: string;
  /** Day the fix was published (YYYY-MM-DD). */
  fixed: string;
  title: string;
  /** Whose mistake it was: ours, or the publisher's. */
  origin: 'ours' | 'source' | 'both';
  /** When the wrong version was on the site. */
  wrongFrom: string;
  wrongTo: string;
  wrong: string;
  found: string;
  fix: string;
  where: { label: string; href: string }[];
  /** Before and after, for a few examples. */
  examples?: { caption: string; head: [string, string, string]; rows: [string, string, string][] };
}

export const corrections: Correction[] = [
  {
    id: 'regional-notices', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-03', wrongTo: '2026-12-23',
    title: 'We said no WHO notice had named 28 countries. Notices had named all of them',
    wrong: 'The profiles and printed briefs of 28 countries said “No WHO Disease Outbreak News notice has named” the country since 27 December 2024. That was false. Fourteen of them are named in notices about the African Region: Algeria, Burkina Faso, Cameroon, the Central African Republic, Chad, Côte d’Ivoire, Ghana, Guinea, Liberia, Mali, Niger, South Africa, South Sudan and Togo. The other 14 are named in notices about several parts of the world. We had looked only at notices about one or a few named countries. For the same reason the bulletin said that the latest notices named 4 African countries. They named 11.',
    found: 'In an audit of every page on 23 December 2026, by searching every notice for every country and comparing the result with each page.',
    fix: 'A country now counts as named when any notice names it, and every page says which kind of notice it was. The maps, the bulletin and the download show it too. A test checks all 54 countries against every notice before each update of the site. If you printed one of these briefs, please print it again.',
    where: [{ label: 'Country profiles and briefs', href: '/watch/countries/' }, { label: 'Weekly bulletin', href: '/watch/bulletin/' }, { label: 'Outbreak notices', href: '/watch/signals/' }, { label: 'Today at a glance', href: '/watch/' }, { label: 'Home page', href: '/' }],
    examples: { caption: 'The latest notice that names the country', head: ['Country', 'We showed', 'Correct'], rows: [['Ghana', 'None', 'Yellow fever, 18 Dec 2026'], ['South Africa', 'None', 'Hantavirus, 2 Jul 2026'], ['Zambia', 'None', 'Mpox, 5 Dec 2025']] },
  },
  {
    id: 'home-sentences', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-03', wrongTo: '2026-12-23',
    title: 'Two sentences on the home page said more than the figures do',
    wrong: 'The first said that a response started on day 60 instead of day 14 ends with about 17 times as many people infected. In our model that is true only when a vaccine is ready as well, and the sentence did not say so. Without a vaccine the same delay makes almost no difference, because that response is too weak. The second was the headline “Infections are falling. Chronic disease is rising.” Three of the five measures under it were falling: high blood pressure, early death from chronic disease, and road deaths.',
    found: 'In our audit of December 2026, by running the model with and without the vaccine, and by reading the headline against its own list.',
    fix: 'The sentence now names the vaccine and the strength of the response, and its link opens the model with those settings. The headline names only what the figures show. The small trend lines beside it start at zero, so that a small change no longer looks like a large one.',
    where: [{ label: 'Home page', href: '/' }, { label: 'Outbreak model', href: '/models/seir-response-timing/' }],
  },
  {
    id: 'model-scenarios', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-03', wrongTo: '2026-12-23',
    title: 'The outbreak model kept old settings when you changed disease',
    wrong: 'Pressing “Measles-like” and then “Respiratory virus” left 70% of people immune, so the second outbreak seemed to fade out by itself. The Ebola example used 10 deaths per 100 people infected. WHO gives an average of around 50 deaths per 100 cases. The measles example spread about half as fast as measles usually does.',
    found: 'In our audit of December 2026, by pressing the buttons one after another and comparing the settings with WHO’s own fact sheets.',
    fix: 'Each disease now sets everything it depends on, and the sliders reach the values that real measles and Ebola need. The lesson beside the model is corrected too: starting early helps most when the response is strong enough.',
    where: [{ label: 'Outbreak model', href: '/models/seir-response-timing/' }],
  },
  {
    id: 'explorer-topic', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-03', wrongTo: '2026-12-23',
    title: 'The data explorer could show one measure under the name of another',
    wrong: 'Pressing a topic button changed the name in the list of measures, but the map, the ranking and the download stayed on the measure before. Someone who pressed “Infectious diseases” read figures for early death from chronic disease under the name of malaria. For early years the explorer also worked out change backwards: it said that sleeping sickness was up 271% “since 2010” in the year 2000.',
    found: 'In our audit of December 2026, by pressing every button and comparing the names on the page with the figures.',
    fix: 'The figures now change together with the name, and change is given only from an earlier year to a later one. If you downloaded or quoted a figure from the explorer after using a topic button, please check it again.',
    where: [{ label: 'Data explorer', href: '/watch/explorer/' }],
  },
  {
    id: 'atlas-ranks', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-09', wrongTo: '2026-12-23',
    title: 'Counties and states were ranked together with the larger regions that contain them',
    wrong: 'Some surveys give figures for small areas and also for the larger regions around them. The Countries page ranked both in one list. Laikipia was called 9th lowest of “54 areas surveyed in Kenya” for children sleeping under a bed net. Kenya has 47 counties, and Laikipia is 8th lowest among them.',
    found: 'In our audit of December 2026, by comparing each sentence in the atlas with the survey figures behind it.',
    fix: 'Areas are now ranked only against the other areas on the same map. Larger survey regions are listed apart, without a rank.',
    where: [{ label: 'Countries', href: '/watch/countries/' }],
  },
  {
    id: 'malaria-free', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-03', wrongTo: '2026-12-23',
    title: 'Countries without malaria were marked “No data”',
    wrong: 'WHO’s estimate of malaria is zero for Algeria, Egypt and Morocco, in 2015 and in 2025. The scorecard called this “No data. No 2015 baseline”. Very small figures were also rounded to zero, so Cabo Verde was said to have “1 in 2025, 1500% higher than 0 in 2015”.',
    found: 'In our audit of December 2026, by reading every cell of the scorecard that said “No data”.',
    fix: 'A country with none at the start and none now meets the target. Small figures keep their decimals, and a large rise from a tiny figure is given as “times”, not as a percentage.',
    where: [{ label: 'Health targets', href: '/watch/scorecard/' }, { label: 'Algeria', href: '/watch/countries/dza/' }, { label: 'Egypt', href: '/watch/countries/egy/' }, { label: 'Morocco', href: '/watch/countries/mar/' }],
  },
  {
    id: 'team-size', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-03', wrongTo: '2026-12-23',
    title: 'Some pages described a bigger team than we have',
    wrong: 'Several pages wrote as if the seats in our working groups were already filled, and as if every piece of work had been checked by a colleague. The task force is new. It has one member so far, and its open seats are listed on the task force page. The software page also described tools that are still ideas as if they existed.',
    found: 'In our audit of December 2026, by comparing what each page says about us with the member list and the state of each tool.',
    fix: 'These pages now say how many members and open seats there are, counted from the same list that the task force page shows. Every briefing, model and method on trial says who has reviewed it. So far that is nobody besides its author.',
    where: [{ label: 'Who we are', href: '/task-force/' }, { label: 'Partner with us', href: '/partners/' }, { label: 'Ask for help', href: '/advisory/' }, { label: 'Join us', href: '/join/' }, { label: 'Software', href: '/software/' }],
  },
  {
    id: 'outbreak-countries', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-03', wrongTo: '2026-12-23',
    title: 'Kenya, Nigeria and Uganda were shown under an Ebola notice that does not name them',
    wrong: 'WHO has published 19 notices about the Ebola outbreak that began in May 2026. We grouped them into one outbreak, listed every country that any of them had named, and put the date of the newest notice beside the whole list. So all three countries looked as if they had been named on 18 December 2026. That notice names only the Democratic Republic of the Congo. When Kenya and Nigeria were last named, on 20 November, WHO reported no new cases in either.',
    found: 'In the same audit, by reading the notices against what each page said.',
    fix: 'Each country now carries the date of the last notice that names it. Countries named only in earlier notices are listed apart. A test checks this on every notice before each update of the site. If you printed a brief or a bulletin that names one of these countries, please print it again.',
    where: [{ label: 'Outbreak notices', href: '/watch/signals/' }, { label: 'Weekly bulletin', href: '/watch/bulletin/' }, { label: 'Kenya', href: '/watch/countries/ken/' }, { label: 'Nigeria', href: '/watch/countries/nga/' }, { label: 'Uganda', href: '/watch/countries/uga/' }, { label: 'Countries', href: '/watch/' }, { label: 'Home page', href: '/' }],
    examples: { caption: 'Last named in a WHO notice about this outbreak', head: ['Country', 'We showed', 'Correct'], rows: [['Kenya', '18 Dec 2026', '20 Nov 2026'], ['Nigeria', '18 Dec 2026', '20 Nov 2026'], ['Uganda', '18 Dec 2026', '17 Jul 2026']] },
  },
  {
    id: 'brief-direction', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
    title: 'Country briefs said “Improving” for figures that had got worse over ten years',
    wrong: 'The two-page briefs compared the latest figure with the first one on record, often from 2000. A figure that got better for years and then worse again was still marked “Improving”. That was so for 74 of the 686 “Improving” labels, in the briefs of 42 countries. Ten of the 193 “Worsening” labels were wrong the other way. The figures themselves were right.',
    found: 'In our audit of December 2026, by comparing each label with the last ten years of its own figures.',
    fix: 'The column now covers the last ten years, and says so. It sets the latest figure against the one about ten years earlier, and calls a change under 5% little change. It is blank where no figure is that old. Please replace any brief you have printed.',
    where: [{ label: 'Country briefs', href: '/watch/countries/' }],
    examples: { caption: 'The last ten years, 2015 to 2025', head: ['Country and measure', 'We showed', 'Correct'], rows: [['Zambia, malaria cases per 1,000 people at risk: 243, then 268', 'Improving', 'Got worse'], ['Tanzania, measles vaccine coverage: 95%, then 84%', 'Improving', 'Got worse'], ['Democratic Republic of the Congo, measles vaccine coverage: 65%, then 55%', 'Improving', 'Got worse']] },
  },
  {
    id: 'air-pollution-method', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-03', wrongTo: '2026-12-23',
    title: 'Deaths from air pollution seemed to have risen by 72%',
    wrong: 'We said that deaths from air pollution in the typical African country were up 72% since 2010. Nearly all of that rise is one step. WHO’s figures for 2023 are about twice its figures for 2021, and higher in all 53 countries that have both. A step like that points to a new method, not to a change in people’s health, so the two years should not have been compared. We also gave percentages for cases that countries report themselves, such as yellow fever, “up 447%”, although those totals jump from year to year.',
    found: 'In our audit of December 2026, by looking for steps that most countries take in the same year. This is the only one in our estimates since 2011.',
    fix: 'A percentage is now given only between WHO estimates made with one method, and charts break the line where the method seems to change. The nightly check of our sources looks for new steps like this. The same work showed that the data explorer drew no line for measures published only every few years, such as tobacco use. It does now.',
    where: [{ label: 'Tobacco and air pollution', href: '/watch/diseases/tobacco-and-air-pollution/' }, { label: 'Yellow fever', href: '/watch/diseases/yellow-fever/' }, { label: 'Data explorer', href: '/watch/explorer/?i=air_pollution_deaths' }],
  },
  {
    id: 'hiv-prevalence', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
    title: 'Countries were marked down because people with HIV live longer',
    wrong: 'Eleven country profiles and 17 briefs gave HIV prevalence as one of the things the country does worst on. Prevalence is the share of people living with HIV. Treatment keeps people alive, so the share stays high where care works well. It does not show how well a country is doing.',
    found: 'In our audit of December 2026, by asking of each measure whether a higher figure is always worse.',
    fix: 'Profiles and briefs now use new HIV infections. Prevalence is still shown, without “better” or “worse”.',
    where: [{ label: 'Country profiles and briefs', href: '/watch/countries/' }, { label: 'Countries', href: '/watch/' }],
  },
  {
    id: 'one-in-n', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-09', wrongTo: '2026-12-23',
    title: 'The risk of dying early was rounded too far in four countries',
    wrong: 'Country profiles turned the chance of dying between 30 and 70 from heart disease, cancer, diabetes or lung disease into “1 in 2”, “1 in 3” and so on. Rounding to a whole number moved the risk by three points or more in four countries.',
    found: 'In our audit of December 2026, by turning each sentence back into a figure.',
    fix: 'Profiles now say how many of every 100 adults.',
    where: [{ label: 'Country profiles', href: '/watch/countries/' }, { label: 'Countries', href: '/watch/' }],
    examples: { caption: 'Chance of dying between 30 and 70 from these diseases, 2023', head: ['Country', 'We showed', 'Correct'], rows: [['Central African Republic', '1 in 2 (50%)', '40%'], ['Eswatini', '1 in 3 (33%)', '29%'], ['Lesotho', '1 in 3 (33%)', '37%'], ['Guinea-Bissau', '1 in 4 (25%)', '28%']] },
  },
  {
    id: 'radiation-readiness', fixed: '2026-12-23', origin: 'source', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
    title: 'Readiness scores for radiation emergencies were wrong in 42 countries',
    wrong: 'WHO publishes each readiness capacity twice: as a ready-made score, and as the single questions it is made of. For one capacity of the fifteen, radiation emergencies, the ready-made scores do not match WHO’s own questions in 42 of 54 African countries for 2025. We showed the ready-made ones. The overall readiness score of each country was right, and so were the other fourteen capacities.',
    found: 'In a full audit on 23 December 2026, when we rebuilt all 270 yearly country totals from their parts. They add up only when the radiation score comes from the questions.',
    fix: 'We now work out every capacity score from its own questions, and check each time that the fifteen add up to WHO’s published total. If they do not, the site says which countries are affected.',
    where: [{ label: 'Emergency readiness', href: '/watch/readiness/' }, { label: 'Country profiles and briefs', href: '/watch/countries/' }],
    examples: { caption: 'Radiation emergencies, 2025, out of 100', head: ['Country', 'We showed', 'Correct'], rows: [['Kenya', '20', '80'], ['Nigeria', '20', '80'], ['South Sudan', '100', '20']] },
  },
  {
    id: 'sudan-virus', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
    title: 'Sudan was listed in four outbreak notices about Uganda',
    wrong: 'In early 2025 WHO published four notices about Sudan virus disease, a form of Ebola disease, in Uganda. Our software read the name of the virus as the name of a country. So Sudan appeared on the map, and in its own profile, for an outbreak it did not have.',
    found: 'In our audit of December 2026, by reading every notice of the last two years against the countries we had drawn from it.',
    fix: 'Diseases, places and organisations that contain a country’s name (Sudan virus, Guinea worm, Congo Basin, Papua New Guinea and others) are now set aside before we look for countries. A test with real WHO notices runs before every update of the site.',
    where: [{ label: 'Outbreak notices', href: '/watch/signals/' }, { label: 'Sudan', href: '/watch/countries/sdn/' }],
  },
  {
    id: 'targets-by-country', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
    title: 'Three scorecard targets were not the right ones for a single country in 2026',
    wrong: 'The goal of fewer than 70 maternal deaths per 100,000 live births is for the world as a whole. For any one country the limit is twice the global average, so 140. We had held each country to 70. For tuberculosis and malaria we used milestones for 2025, which have passed; the scorecard now uses the goals for 2030.',
    found: 'In our audit of December 2026, by reading each target in the publisher’s own words.',
    fix: 'The scorecard now uses 140 maternal deaths per 100,000 live births, 80% less tuberculosis than in 2015 and 90% less malaria than in 2015. On the new readings, 14 countries meet the maternal target instead of 8, and none yet meets the tuberculosis or malaria goal.',
    where: [{ label: 'Health targets', href: '/watch/scorecard/' }, { label: 'Country profiles and briefs', href: '/watch/countries/' }, { label: 'Weekly bulletin', href: '/watch/bulletin/' }, { label: 'Home page', href: '/' }],
  },
  {
    id: 'wider-notices', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
    title: 'Some WHO notices that name African countries were left out',
    wrong: 'WHO sometimes writes one notice about several parts of the world. If the title named no African country, we did not show it. That left out notices on cholera (August 2025), mpox (December 2025), chikungunya (October 2025), yellow fever (June 2026) and others.',
    found: 'In our audit of December 2026, by searching the full text of all 300 recent notices.',
    fix: 'These notices now have their own list, with WHO’s sentence about each country. They are not added to the map or to country totals, because a passing mention is not the same as an outbreak.',
    where: [{ label: 'Wider notices', href: '/watch/signals/#wider' }],
  },
  {
    id: 'unsafe-water', fixed: '2026-12-23', origin: 'both', wrongFrom: '2026-12-07', wrongTo: '2026-12-16',
    title: 'Deaths from unsafe water were wrong in every country for a week',
    wrong: 'On 7 December 2026 WHO split this measure by age group without a change of name. Our software, which expected one figure for each country, kept the last one it read: a single age group instead of everyone. The latest figure was wrong in all 54 countries, often two to four times too high. It came right on 16 December only because WHO changed the file again, and we did not notice at the time. The first copy we hold with the error is from 9 December. No copy was kept on 7 and 8 December, so we give the earlier date.',
    found: 'On 23 December 2026, when we compared each day’s saved copy of our data with the next.',
    fix: 'The measure is now fixed to all ages. More important, any measure that arrives with two different figures for the same country and year is refused, and the last good copy stays, with its date. The same rule now guards all 48 measures.',
    where: [{ label: 'Data explorer and downloads', href: '/watch/explorer/?i=wash_mortality' }, { label: 'Unsafe water', href: '/watch/diseases/water-sanitation-and-diarrhoeal-disease/' }, { label: 'Country profiles, briefs and maps', href: '/watch/countries/' }],
    examples: { caption: 'Deaths per 100,000 people from unsafe water, sanitation and hygiene, latest year', head: ['Country', 'We showed', 'Correct'], rows: [['Zambia', '87.2', '22.7'], ['Tanzania', '55.3', '25.8'], ['Angola', '128.7', '35.6'], ['Guinea-Bissau', '139.9', '46.5']] },
  },
];
