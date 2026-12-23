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
    id: 'cholera-model', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
    title: 'The cholera model called every infection a case, and made a late vaccine campaign look better than it is',
    wrong: 'The page showed “total cases”, but the model counts everyone who is infected. Many people infected with cholera have no symptoms, so clinics would see fewer people than the page said. The vaccine also did too much when it came late. The model protected the same share of all people on every day of the campaign, even when many of them had already been infected. With 60% of people given the vaccine from day 100, it seemed to prevent about twice as many infections as it should.',
    found: 'In our audit of December 2026, by working out again who could still be protected on each day of the campaign.',
    fix: 'The page now says “people infected”, and that many of them have no symptoms. Doses go to everyone alike, and protect only people who can still catch cholera. New tests check all four models before each update of the site. If you used this page to judge a late campaign, please run it again.',
    where: [{ label: 'Cholera model', href: '/models/cholera-water-and-flood/' }],
    examples: { caption: 'People infected in a year when 60% of people are given the vaccine and spread through water is cut by half', head: ['The campaign starts on', 'We showed', 'Correct'], rows: [['Day 60', '27,700', '29,500'], ['Day 80', '69,600', '78,400'], ['Day 100', '125,000', '139,000'], ['Day 120', '163,000', '167,000']] },
  },
  {
    id: 'model-counts', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
    title: 'Small faults in three models: a week too many, values without a name, and “0%” for 1,789 people',
    wrong: 'In the detection sandbox an outbreak of eight weeks counted as nine. The page also said that its false alarms came from 95 ordinary weeks, but no alert was possible in the first nine. It did not say that the rule never takes ordinary weeks to vary by less than 0.5 cases. The malaria net model used three fixed values without naming them, and called mosquitoes infectious when it meant infected. The outbreak model wrote “0% of the population” for 1,789 of 500,000 people.',
    found: 'In our audit of December 2026, by comparing each model with the equations on its own page.',
    fix: 'An outbreak of eight weeks now counts as eight, and false alarms are counted only over weeks in which an alert is possible. Each page names its fixed values. A share that is small but not zero reads “fewer than 1 in 100”. New tests check all of this before each update of the site.',
    where: [{ label: 'Outbreak detection sandbox', href: '/models/outbreak-detection-sandbox/' }, { label: 'Malaria net model', href: '/models/malaria-effective-coverage/' }, { label: 'Outbreak model', href: '/models/seir-response-timing/' }],
    examples: { caption: 'What the pages showed, and what is right', head: ['What', 'We showed', 'Correct'], rows: [['Weeks in an outbreak of eight weeks', '9', '8'], ['Ordinary weeks in which an alert was possible', '95', '87'], ['1,789 people infected among 500,000', '0%', 'Fewer than 1 in 100']] },
  },
  {
    id: 'survey-changes', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-09', wrongTo: '2026-12-23',
    title: 'Small changes between two surveys were called better or worse when they could be chance',
    wrong: 'The Countries page shows survey results for provinces, counties and states. It coloured each change since the survey before as better or worse, however small it was. A survey asks only some homes, so a small change can be chance. We had coloured about 7,000 changes in 28 countries. Once the number of people asked is taken into account, about one in five of them is clear. Child deaths by province were also shown with a single year. They are averages over ten years.',
    found: 'In our audit of December 2026, by comparing each coloured change with the range that the survey itself gives.',
    fix: 'A change now has a colour only when chance is an unlikely reason for it. The more areas are compared, the clearer a change has to be. Every other change is grey and says “No clear change”. Child deaths say that they are averages over ten years. Tests compare the rule with simulated surveys.',
    where: [{ label: 'Countries', href: '/watch/countries/' }],
    examples: { caption: 'Two changes that we had coloured, and that can be chance', head: ['Area and measure', 'We showed', 'What the surveys say'], rows: [['Taita Taveta, Kenya: deaths before age five for every 1,000 births', 'Worse, from 29 to 46', '15 to 44, then 20 to 72'], ['North-Western, Zambia: adults with HIV', 'Worse, from 6.1% to 6.2%', '4.3% to 7.9%, then 4.5% to 7.8%']] },
  },
  {
    id: 'maps-of-numbers', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
    title: 'Maps of cases and deaths mostly showed which countries have more people',
    wrong: 'Our maps of cases and deaths shaded each country by its number, so large countries looked worst. South Africa has the most deaths from HIV, but eight countries have more for every 100,000 people. Some maps also used only the palest shades. On the diphtheria map Nigeria, with 15,273 cases in 2025, had the same shade as South Africa, with 314. Sudan, with 186, had the same shade as 23 countries that reported none.',
    found: 'In our audit of December 2026, by working out the rate for each country and reading the key of each map.',
    fix: 'These maps and lists now open with the cases or deaths for every 100,000 people. A button shows the number. Where many countries report none, those countries have a shade of their own, and the highest figures have a dark one. Tests check the shades of every measure.',
    where: [{ label: 'Diphtheria and tetanus', href: '/watch/diseases/diphtheria-and-tetanus/' }, { label: 'HIV', href: '/watch/diseases/hiv/' }, { label: 'Malaria', href: '/watch/diseases/malaria/' }, { label: 'Measles', href: '/watch/diseases/measles/' }, { label: 'Yellow fever', href: '/watch/diseases/yellow-fever/' }, { label: 'Neglected tropical diseases', href: '/watch/diseases/neglected-tropical-diseases/' }],
  },
  {
    id: 'no-data-colour', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
    title: 'On our maps, “No data” looked almost the same as the lowest figures',
    wrong: 'Countries without a figure had nearly the same colour as the countries with the lowest figures. On the malaria map Libya, Tunisia and Lesotho have no figure. They looked like Algeria and Egypt, where WHO’s estimate is zero. A reader could take missing data for good health.',
    found: 'In our audit of December 2026, by measuring the contrast between the colours of each map.',
    fix: 'Countries without a figure now have stripes: on the map, in its key, in dark mode and on paper.',
    where: [{ label: 'Diseases', href: '/watch/diseases/' }, { label: 'Data explorer', href: '/watch/explorer/' }, { label: 'Emergency readiness', href: '/watch/readiness/' }, { label: 'Countries', href: '/watch/countries/' }],
  },
  {
    id: 'fixed-sentences', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
    title: 'Some sentences on the disease pages did not match the figures beside them',
    wrong: 'These sentences were written once and did not follow the data. The table shows three of them. Another one stood on every disease page from 9 December. It said that the list shows the ten highest countries. On four pages the first list showed the ten lowest.',
    found: 'In our audit of December 2026, by reading the fixed text of each page beside its figures.',
    fix: 'The three sentences are corrected. What the list shows, and from which year, is now written from the figures themselves.',
    where: [{ label: 'Diseases', href: '/watch/diseases/' }, { label: 'Water and sanitation', href: '/watch/diseases/water-sanitation-and-diarrhoeal-disease/' }, { label: 'Tobacco and air pollution', href: '/watch/diseases/tobacco-and-air-pollution/' }, { label: 'Malaria', href: '/watch/diseases/malaria/' }],
    examples: { caption: 'What we wrote, and what the page showed', head: ['Page', 'In short, we wrote', 'The page showed'], rows: [['Water and sanitation', 'Deaths are available for 2019 only', 'Every year from 2000 to 2023'], ['Tobacco and air pollution', 'Tobacco use is published for every fifth year', '2000, 2005, 2007, 2010, 2015, 2020 and 2022'], ['Malaria', 'Countries without malaria are shown as no data', 'Algeria, Egypt and Morocco with 0']] },
  },
  {
    id: 'ties', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
    title: 'We named one weakest area, and one hardest target, where several were equal',
    wrong: 'The page on emergency readiness said that the weakest area across Africa was “policy, legal and normative instruments”. Four other areas have the same middle score, 40: health workers, food safety, chemical events and radiation. The health targets page named one target as the least achieved. In fact no country we can rate had met any of three targets. It also said that governments had signed up to 13 dated targets. Three of them have no such date.',
    found: 'In our audit of December 2026, by counting how often two areas or two targets share a place.',
    fix: 'Both pages now name every area and every target that shares a place. They also say how many targets have a date. These sentences are written from the figures each time the site is rebuilt.',
    where: [{ label: 'Emergency readiness', href: '/watch/readiness/' }, { label: 'Health targets', href: '/watch/scorecard/' }],
  },
  {
    id: 'survey-promise', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-09', wrongTo: '2026-12-23',
    title: 'Seven country profiles promised survey results by province that we do not have',
    wrong: 'The profiles of the Central African Republic, Eritrea, Eswatini, Morocco, São Tomé and Príncipe, Sudan and Tunisia offered survey results by province or area. The map then opened without figures. Our newest survey for these countries is from before 2010, and we do not show surveys that old. The Countries page said that 43 countries have such results. The right number is 36.',
    found: 'In our audit of December 2026, by opening the map of every country that promised results.',
    fix: 'The profile, the map and the count now use one rule: a survey from 2010 or later.',
    where: [{ label: 'Countries', href: '/watch/countries/' }],
  },
  {
    id: 'measles-target', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
    title: 'The measles target counted one dose of the vaccine. Stopping measles takes two',
    wrong: 'We said that a country met the measles target when 95% of its children had the first dose, “the level that stops measles spreading”. WHO says that this takes 95% of children with two doses. Counted with one dose, seven African countries met the target. Counted with two, four do.',
    found: 'In our audit of December 2026, by reading each target again beside the page it comes from.',
    fix: 'The target now uses the second dose on every page that rates countries. Road to 2030 projects the first dose, and says that both are needed. If you printed a country brief for one of the three countries below, please print it again.',
    where: [{ label: 'Health targets', href: '/watch/scorecard/' }, { label: 'Weekly bulletin', href: '/watch/bulletin/' }, { label: 'Country profiles and briefs', href: '/watch/countries/' }],
    examples: { caption: 'Countries that no longer meet the target, children vaccinated in 2025', head: ['Country', 'One dose, as we counted', 'Two doses'], rows: [['Algeria', '96%', '92%'], ['Cabo Verde', '95%', '86%'], ['Mauritius', '97%', '93%']] },
  },
  {
    id: 'notices-read', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
    title: 'Three faults in how we read WHO’s outbreak notices',
    wrong: 'First, two notices about Ebola were dated one day late, so the outbreak seemed to begin with a notice of 17 May 2026. WHO’s page says 16 May. Second, on 23 December we listed the Democratic Republic of the Congo among the countries with yellow fever. WHO’s notice reports cases in ten countries and mentions this one only as the neighbour of a county in South Sudan. Third, we said that no notice “named” a country when we had read only the titles. The profile of Uganda, for example, said that the notices since July do not name it. Several do, in their text.',
    found: 'By an independent review in December 2026 that compared our pages with the notices themselves.',
    fix: 'We now use the date that WHO prints on each notice, and take the countries of a regional notice from WHO’s own summary. A country that is mentioned only as a neighbour is left out. Pages say “in the title” where they mean the title. Tests check all of this on every notice we hold.',
    where: [{ label: 'Outbreak notices', href: '/watch/signals/' }, { label: 'Weekly bulletin', href: '/watch/bulletin/' }, { label: 'Today at a glance', href: '/watch/' }, { label: 'Country profiles', href: '/watch/countries/' }, { label: 'Home page', href: '/' }],
  },
  {
    id: 'who-licence', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
    title: 'We named the wrong licence for WHO’s figures',
    wrong: 'Two pages said that WHO’s data come under the licence CC BY-NC-SA 3.0 IGO. That is the licence of WHO’s publications. Its data have terms of their own. They allow free use for public health, ask that WHO and the countries be named, and forbid use to promote a company. The library also called everything on it “free to download and reuse with credit”.',
    found: 'In our audit of December 2026, by reading WHO’s own terms for its data.',
    fix: 'The download page now names the terms of the publisher beside every file, with a link. A test makes sure that WHO’s figures are never given a Creative Commons licence.',
    where: [{ label: 'Our rules', href: '/standards/' }, { label: 'Templates and files', href: '/library/' }, { label: 'Download data', href: '/data/' }],
  },
  {
    id: 'whose-change', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-23', wrongTo: '2026-12-23',
    title: 'Our record of changes did not say which changes were our own',
    wrong: 'The data check page lists every change in the figures under the words “WHO and others revise past years”. Some of those changes were ours. Deaths from unsafe water changed four times between 9 and 16 December. We had read one age group in place of everyone, and then put it right. The second dose of the measles vaccine looked new on 23 December. WHO had published it in July: we began to show it that day.',
    found: 'By an independent review in December 2026 that compared the list with WHO’s own dates.',
    fix: 'A change that we caused now says so, with a link to the correction. A measure that we begin to show is called new on this site.',
    where: [{ label: 'Data check', href: '/sources/#changes' }],
  },
  {
    id: 'bulletin-count', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
    title: 'The weekly bulletin could never count more than eight revised measures',
    wrong: 'The bulletin said how many of our measures WHO had revised in the last 90 days. It counted only the eight in its own table. The issue of 23 December said 8. The right number was 15.',
    found: 'By an independent review in December 2026 that counted WHO’s own dates.',
    fix: 'The bulletin now counts every measure. Its table shows the newest and says how many there are in all.',
    where: [{ label: 'Weekly bulletin', href: '/watch/bulletin/' }],
  },
  {
    id: 'climate-claims', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-10', wrongTo: '2026-12-23',
    title: 'Four sentences about climate and health said more than their sources',
    wrong: 'The Climate and health page went further than the studies and agencies it cites. The table shows what each sentence said, in short, beside what the source says.',
    found: 'By an independent review in December 2026 that compared the page with its sources.',
    fix: 'The sentences now say what the sources say, and every source in the list is used by a sentence. The same sentence about diabetes was changed on the page for partners.',
    where: [{ label: 'Climate and health', href: '/climate/' }, { label: 'Partner with us', href: '/partners/' }],
    examples: { caption: 'What we wrote, and what the source says', head: ['About', 'In short, we wrote', 'The source says'], rows: [['Heat and antibiotic resistance', 'Not yet measured in Africa', 'Few studies, one of them from Malawi'], ['86 million people who may have to move', 'Africans', 'People in Africa south of the Sahara'], ['Chronic hepatitis B', 'Causes liver cancer', 'Can cause liver cancer'], ['Diabetes and tuberculosis', 'Diabetes triples the risk', 'Linked to about three times the risk']] },
  },
  {
    id: 'torn-net', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
    title: 'We wrote about torn nets without saying that a torn net is still better than none',
    wrong: 'The briefing “Coverage is not protection” explains that surveys count a bed net even when it is torn. It did not say that a torn net still gives some protection. Someone could have read it as a reason to throw a torn net away. The malaria net model beside it counts a torn net as no protection, to keep the sums simple, and gave no advice either.',
    found: 'In our audit of December 2026. An independent review then found that we had changed the page without saying so.',
    fix: 'Both pages now say it: a torn net is still better than no net, so keep sleeping under it until you get a new one. That is also WHO’s advice. A test stops the site from being published if the sentence is missing.',
    where: [{ label: 'Briefing: Coverage is not protection', href: '/briefings/coverage-is-not-protection/' }, { label: 'Malaria net model', href: '/models/malaria-effective-coverage/' }],
  },
  {
    id: 'forms', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
    title: 'Our forms gave no other way to reach us, and one began with “active outbreak”',
    wrong: 'Our forms open your email app with your answers filled in. On a device without an email app nothing happened, and the page gave no address to write to. The form “Ask for help” also began with “This week (active outbreak)” already chosen. Someone who did not change it told us about an outbreak they may not have had.',
    found: 'In a check of every tool in December 2026, by filling in each form in a browser without an email app.',
    fix: 'Our address now stands under every form, and a second button copies your message. Lists that need an answer begin with “Choose one”, which cannot be sent. Before each update of the site, a browser now opens and fills in every form.',
    where: [{ label: 'Ask for help', href: '/advisory/' }, { label: 'Contact', href: '/contact/' }],
  },
  {
    id: 'regional-notices', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
    title: 'We said no WHO notice had named 28 countries. Notices had named all of them',
    wrong: 'The profiles and printed briefs of 28 countries said “No WHO Disease Outbreak News notice has named” the country since 27 December 2024. That was false. Notices about the African Region name 14 of them: Algeria, Burkina Faso, Cameroon, the Central African Republic, Chad, Côte d’Ivoire, Ghana, Guinea, Liberia, Mali, Niger, South Africa, South Sudan and Togo. The other 14 are named in notices about several parts of the world. We had looked only at notices about one or a few named countries. For the same reason the bulletin said that the latest notices named 4 African countries. They named 11.',
    found: 'In an audit of every page on 23 December 2026, by searching every notice for every country and comparing the result with each page.',
    fix: 'A country now counts as named when any notice names it, and every page says which kind of notice it was. The maps, the bulletin and the download show it too. A test checks all 54 countries against every notice before each update of the site. If you printed one of these briefs, please print it again.',
    where: [{ label: 'Country profiles and briefs', href: '/watch/countries/' }, { label: 'Weekly bulletin', href: '/watch/bulletin/' }, { label: 'Outbreak notices', href: '/watch/signals/' }, { label: 'Today at a glance', href: '/watch/' }, { label: 'Home page', href: '/' }],
    examples: { caption: 'The latest notice that names the country', head: ['Country', 'We showed', 'Correct'], rows: [['Ghana', 'None', 'Yellow fever, 18 Dec 2026'], ['South Africa', 'None', 'Hantavirus, 2 Jul 2026'], ['Zambia', 'None', 'Mpox, 5 Dec 2025']] },
  },
  {
    id: 'home-sentences', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
    title: 'Two sentences on the home page said more than the figures do',
    wrong: 'The first said that a response started on day 60 instead of day 14 ends with about 17 times as many people infected. In our model that is true only when a vaccine is ready as well, and the sentence did not say so. Without a vaccine the same delay makes almost no difference, because that response is too weak. The second was the headline “Infections are falling. Chronic disease is rising.” Three of the five measures under it were falling: high blood pressure, early death from chronic disease, and road deaths.',
    found: 'In our audit of December 2026, by running the model with and without the vaccine, and by reading the headline against its own list.',
    fix: 'The sentence now names the vaccine and the strength of the response, and its link opens the model with those settings. The headline names only what the figures show. The small trend lines beside it start at zero, so that a small change no longer looks like a large one.',
    where: [{ label: 'Home page', href: '/' }, { label: 'Outbreak model', href: '/models/seir-response-timing/' }],
  },
  {
    id: 'model-scenarios', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
    title: 'The outbreak model kept old settings when you changed disease',
    wrong: 'Pressing “Measles-like” and then “Respiratory virus” left 70% of people immune, so the second outbreak seemed to fade out by itself. The Ebola example used 10 deaths per 100 people infected. WHO gives an average of around 50 deaths per 100 cases. The measles example spread about half as fast as measles usually does.',
    found: 'In our audit of December 2026, by pressing the buttons one after another and comparing the settings with WHO’s own fact sheets.',
    fix: 'Each disease now sets everything it depends on, and the sliders reach the values that real measles and Ebola need. The lesson beside the model is corrected too: starting early helps most when the response is strong enough.',
    where: [{ label: 'Outbreak model', href: '/models/seir-response-timing/' }],
  },
  {
    id: 'explorer-topic', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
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
    id: 'malaria-free', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
    title: 'Countries without malaria were marked “No data”',
    wrong: 'WHO’s estimate of malaria is zero for Algeria, Egypt and Morocco, in 2015 and in 2025. The scorecard called this “No data. No 2015 baseline”. Very small figures were also rounded to zero, so Cabo Verde was said to have “1 in 2025, 1500% higher than 0 in 2015”.',
    found: 'In our audit of December 2026, by reading every cell of the scorecard that said “No data”.',
    fix: 'A country with none at the start and none now meets the target. Small figures keep their decimals, and a large rise from a tiny figure is given as “times”, not as a percentage.',
    where: [{ label: 'Health targets', href: '/watch/scorecard/' }, { label: 'Algeria', href: '/watch/countries/dza/' }, { label: 'Egypt', href: '/watch/countries/egy/' }, { label: 'Morocco', href: '/watch/countries/mar/' }],
  },
  {
    id: 'team-size', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
    title: 'Some pages described a bigger team than we have',
    wrong: 'Several pages wrote as if the seats in our working groups were already filled. They also wrote as if a colleague had checked every piece of work. The task force is new. It has one member so far, and its open seats are listed on the task force page. The software page also described tools that are still ideas as if they existed.',
    found: 'In our audit of December 2026, by comparing what each page says about us with the member list and the state of each tool.',
    fix: 'These pages now say how many members and open seats there are, counted from the same list that the task force page shows. Every briefing, model and method on trial says who has reviewed it. So far that is nobody besides its author.',
    where: [{ label: 'Who we are', href: '/task-force/' }, { label: 'Partner with us', href: '/partners/' }, { label: 'Ask for help', href: '/advisory/' }, { label: 'Join us', href: '/join/' }, { label: 'Software', href: '/software/' }],
  },
  {
    id: 'outbreak-countries', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
    title: 'Kenya, Nigeria and Uganda were shown as if a new Ebola notice were about them',
    wrong: 'WHO has published 19 notices about the Ebola outbreak that began in May 2026. We grouped them into one outbreak and listed every country from any of their titles. Beside the whole list we put the date of the newest notice. So all three countries looked as if WHO had written about an outbreak there on 18 December 2026. The title of that notice has only the Democratic Republic of the Congo. Its text says that Nigeria declared its outbreak over on 7 December. It also says that Kenya would be declared free of Ebola on 23 December if no new case was recorded. Uganda declared its outbreak over on 28 July.',
    found: 'In our audit of December 2026, by reading the notices against what each page said.',
    fix: 'Each country now carries the date of the last notice with its name in the title. Pages say when a country has declared its outbreak over. A test checks this on every notice before each update of the site. If you printed a brief or a bulletin with one of these countries, please print it again. We also corrected this entry on 23 December: it first said that the notice did not name the three countries. Its text does.',
    where: [{ label: 'Outbreak notices', href: '/watch/signals/' }, { label: 'Weekly bulletin', href: '/watch/bulletin/' }, { label: 'Kenya', href: '/watch/countries/ken/' }, { label: 'Nigeria', href: '/watch/countries/nga/' }, { label: 'Uganda', href: '/watch/countries/uga/' }, { label: 'Countries', href: '/watch/' }, { label: 'Home page', href: '/' }],
    examples: { caption: 'Last in the title of a WHO notice about this outbreak', head: ['Country', 'We showed', 'Correct'], rows: [['Kenya', '18 Dec 2026', '20 Nov 2026'], ['Nigeria', '18 Dec 2026', '20 Nov 2026'], ['Uganda', '18 Dec 2026', '17 Jul 2026']] },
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
    id: 'air-pollution-method', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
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
    wrong: 'Country profiles give the chance of dying between 30 and 70 from heart disease, cancer, diabetes or lung disease. We had turned it into “1 in 2”, “1 in 3” and so on. Rounding to a whole number moved the risk by three points or more in four countries.',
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
    fix: 'Some names contain a country’s name: Sudan virus, Guinea worm, Congo Basin, Papua New Guinea and others. They are now set aside before we look for countries. A test with real WHO notices runs before every update of the site.',
    where: [{ label: 'Outbreak notices', href: '/watch/signals/' }, { label: 'Sudan', href: '/watch/countries/sdn/' }],
  },
  {
    id: 'targets-by-country', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
    title: 'Three scorecard targets were not the right ones for a single country in 2026',
    wrong: 'The goal of fewer than 70 maternal deaths per 100,000 live births is for the world as a whole. For any one country the limit is twice the global average, so 140. We had held each country to 70. For tuberculosis and malaria we used milestones for 2025, which have passed; the scorecard now uses the goals for 2030.',
    found: 'In our audit of December 2026, by reading each target in the publisher’s own words.',
    fix: 'The scorecard now uses 140 maternal deaths per 100,000 live births, 80% less tuberculosis than in 2015 and 90% less malaria than in 2015. On the new readings, 14 countries meet the maternal target instead of 8. No country yet meets the tuberculosis goal. Only the three with no malaria to reduce meet the malaria goal: Algeria, Egypt and Morocco.',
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
    fix: 'The measure is now fixed to all ages. More important, a measure that arrives with two different figures for one country and year is now refused. The last good copy stays, with its date. The same rule now guards all 48 measures.',
    where: [{ label: 'Data explorer and downloads', href: '/watch/explorer/?i=wash_mortality' }, { label: 'Unsafe water', href: '/watch/diseases/water-sanitation-and-diarrhoeal-disease/' }, { label: 'Country profiles, briefs and maps', href: '/watch/countries/' }],
    examples: { caption: 'Deaths per 100,000 people from unsafe water, sanitation and hygiene, latest year', head: ['Country', 'We showed', 'Correct'], rows: [['Zambia', '87.2', '22.7'], ['Tanzania', '55.3', '25.8'], ['Angola', '128.7', '35.6'], ['Guinea-Bissau', '139.9', '46.5']] },
  },
];
