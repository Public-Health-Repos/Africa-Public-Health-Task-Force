/**
 * New pages and tools, by the day they were published. Writing, corrections, files and changes in the
 * data are added to "What is new" by the site itself (src/lib/news.ts); only new pages are listed here.
 */
export interface Launch { date: string; title: string; text: string; href: string }
export const launches: Launch[] = [
  { date: '2026-12-24', title: 'Country profiles, rebuilt', text: 'Each country beside its neighbours and the African median, with WHO’s ranges. The link opens Nigeria. Choose your own country at the top.', href: '/watch/countries/nga/' },
  { date: '2026-12-24', title: 'Health targets, one by one', text: 'Choose one of 13 targets and see all 54 countries on one scale. Open a country to read its marks in words.', href: '/watch/scorecard/' },
  { date: '2026-12-24', title: 'Emergency readiness, area by area', text: 'Choose one of 15 areas and see it on the map. Open a country for its 15 scores and for what outside experts found.', href: '/watch/readiness/' },
  { date: '2026-12-23', title: 'Model Lab, rebuilt', text: 'The result in one sentence. Keep up to three runs side by side, show the doubt, and see every start day and strength in one picture.', href: '/models/' },
  { date: '2026-12-23', title: 'Data explorer, rebuilt', text: 'Every measure in one sentence, then on a map and over time. Add countries to compare, or look at women and men apart.', href: '/watch/explorer/' },
  { date: '2026-12-23', title: 'Disease pages, redrawn', text: 'Each disease opens with what the figures say, a map that counts for every 100,000 people, and a chart that takes the countries you add.', href: '/watch/diseases/' },
  { date: '2026-12-23', title: 'Did it really change?', text: 'Survey results inside a country now say which changes are clear, and which can be chance.', href: '/watch/countries/?c=mwi&m=contraception&v=change' },
  { date: '2026-12-23', title: 'Road to 2030', text: 'Will a country reach its health goals? Play 100 possible futures, or change the pace yourself.', href: '/watch/outlook/' },
  { date: '2026-12-23', title: 'Measles in one school', text: 'A simulation: one child with measles walks in. Watch who catches it, with the vaccine coverage of any African country.', href: '/models/measles-school/' },
  { date: '2026-12-23', title: 'Compare two measures', text: 'Do fewer young children die where more people have basic water? Set any two measures side by side.', href: '/watch/compare/' },
  { date: '2026-12-23', title: 'Download data', text: 'Every table on the site as an Excel, CSV or JSON file, with each column explained and examples to copy.', href: '/data/' },
  { date: '2026-12-23', title: 'Two years of outbreak notices', text: 'Press play and watch WHO’s notices about Africa arrive on the map, one by one.', href: '/watch/signals/#replay' },
  { date: '2026-12-23', title: 'How the Ebola outbreak grew', text: 'The totals from WHO’s own notices since June 2026, and how many cases were added each week.', href: '/watch/signals/#counts' },
  { date: '2026-12-23', title: 'Draw your guess', text: 'Eight questions about health since 2000. Draw the line you expect, then see the real one.', href: '/watch/guess/' },
  { date: '2026-12-23', title: 'Rain watch, on a map', text: 'Rain in 54 cities: the week ahead, the month behind, or day by day.', href: '/watch/climate/' },
  { date: '2026-12-23', title: 'Your country first', text: 'Pick your country once. The outbreak and rain pages then open with what they know about it.', href: '/watch/' },
  { date: '2026-12-23', title: 'Read without a connection', text: 'A page you have opened once opens again when the network is down, and says from which day it is. You can also add the site to your phone’s home screen.', href: '/standards/#access' },
  { date: '2026-12-23', title: 'Listen to a page', text: 'Press “Listen” and your phone reads the main points aloud, in its own voice and without using data.', href: '/watch/#listen' },
  { date: '2026-12-23', title: 'Projections on the record', text: 'Every projection to 2030 is saved when it appears, never changed, and marked when WHO publishes the answer.', href: '/methods/#on-record' },
  { date: '2026-12-23', title: 'How we work it out', text: 'Every score, comparison, forecast and simulation on the site, with what it assumes and how we tested it.', href: '/methods/' },
  { date: '2026-12-10', title: 'Climate and health', text: 'How heat, floods and drought change disease in Africa, with sources.', href: '/climate/' },
  { date: '2026-12-10', title: 'Partner with us', text: 'What exists, what is not proven yet, and six ways to work together.', href: '/partners/' },
  { date: '2026-12-09', title: 'Breakthroughs', text: 'Methods we improved, on trial, with the results that went against us.', href: '/breakthroughs/' },
  { date: '2026-12-09', title: 'Country atlas', text: 'Zoom from Africa into a country and its provinces.', href: '/watch/countries/' },
  { date: '2026-12-06', title: 'Words explained', text: 'Health and statistics words in plain language.', href: '/glossary/' },
  { date: '2026-12-05', title: 'Two-page country briefs', text: 'One for each of 54 countries, ready to print.', href: '/watch/countries/#all' },
  { date: '2026-12-05', title: 'The site opens', text: 'Outbreak notices, a data explorer, country profiles and the first models.', href: '/' },
];
