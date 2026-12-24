/**
 * What each map, chart and tool on this site cannot tell you.
 *
 * Every data page shows its own list beside the visual (see components/Reading.astro)
 * and the full set is published on /limitations/. Keep these honest and specific:
 * a limit a reader could not act on does not belong here.
 */
import { areas, subnational, countries, byIso, gaps, indicators, latest, sourceStatus } from './data';
import { standing, tellGap, whyApart } from './secondview.ts';
import { theName } from './format';
import review from '../data/generated/review.json';
import looked from '../data/surveys-checked.json';
import reach from '../data/surveys-partly.json';
import { fmtDate, listed } from './format.ts';
import { regionId } from './survey.ts';
import { areaName, mainKind, many, regionName } from './surveywords.ts';

export interface FeatureLimits { id: string; name: string; href: string; limits: string[] }

export const LIMITS: Record<string, FeatureLimits> = {
  atlas: {
    id: 'atlas', name: 'Countries', href: '/watch/countries/',
    limits: [
      'Province and county figures come from household surveys. They are estimates with a margin of error, and the newest survey for a country can be several years old. Surveys from before 2010 are left out.',
      'Survey regions do not always match the areas drawn. Where they do not, the figure is in the list, and the map has stripes there.',
      'A change between two surveys has a colour only when it is clearly more than chance. Grey does not mean that nothing changed.',
      'Two surveys are not always alike. We compare only the same borders and, for what follows the seasons, the same months. That leaves some measures without a comparison.',
      'Some surveys could not visit a whole region, mostly because of fighting. The figure is then for the rest of it. We say so beside the figure, and we do not compare it.',
      'Boundaries can be behind recent reforms. Each country panel names the source of its boundaries and any known gap.',
      'National figures are mostly modelled estimates from WHO and the World Bank, usually one to three years behind today.',
      'No outbreak notice does not mean no outbreak. WHO publishes notices for a small share of events.',
      'The map does not imply any position on borders or on the status of any territory.',
    ],
  },
  profile: {
    id: 'profile', name: 'Country profiles and two-page briefs', href: '/watch/countries/',
    limits: [
      'Each figure is the latest published for that country, so two figures on the same page can be from different years. The year is shown beside each one.',
      '“Better” and “worse” compare a country with the middle African country. They do not say whether a level is good enough.',
      'A place compares each country’s latest figure. The range beside it shows how uncertain it is. Measures without a WHO range, such as vaccine coverage, show the place alone.',
      'The count of better and worse treats every measure as equally important. It is a summary, not a score.',
      'Emergency readiness scores are each government’s own. Nobody checks them independently.',
      'Outbreak notices are only those WHO chose to publish.',
    ],
  },
  data: {
    id: 'data', name: 'Download data', href: '/data/',
    limits: [
      'The files hold what WHO, the World Bank and Open-Meteo had published when we last read them. A figure they correct today reaches our files at the next refresh.',
      'They cover 54 countries from the year 2000, for each country as a whole. Provinces, age groups and earlier years are at the source.',
      'Most figures are estimates. Two countries with the same figure can have very different records behind it.',
      'Where the columns low and high are empty, we have no published range. That does not make the figure exact.',
      'For very small HIV figures WHO gives only a limit, such as “fewer than 100”. The files mark every such figure, because the number alone would say something else.',
      'We do not keep old versions of a file online. Save the copy you used if others have to be able to repeat your work.',
    ],
  },
  explorer: {
    id: 'explorer', name: 'Data explorer', href: '/watch/explorer/',
    limits: [
      'Most measures are modelled estimates, not counts. Two countries with the same value can have very different data behind them.',
      'Reported cases show how well a country finds and reports disease as much as how much disease there is.',
      'Not every country has a figure for every year. African totals and medians use only the countries with data, and say how many.',
      'Places in a list are uncertain. Once WHO’s ranges are allowed for, a country can stand many places higher or lower.',
      'The figure for the middle country counts every country once, whatever its size. It is not the figure for the average person in Africa.',
      'In a small country, a few cases more or less can move the rate for every 100,000 people a long way.',
      'WHO revises whole series when its methods change, so past values can move between refreshes.',
      'The newest year differs by measure and is usually one to three years behind today.',
    ],
  },
  scorecard: {
    id: 'scorecard', name: 'Health targets', href: '/watch/scorecard/',
    limits: [
      'Each target is read with one stated rule on the latest published figure. A country improving fast can still be far from a target.',
      'Several goals were set for the world as a whole. A country may have agreed another target of its own.',
      'The figures lag by one to three years, so recent gains or setbacks do not show yet.',
      'Vaccine coverage and numbers of health workers have no published range, so their marks look more certain than they are.',
      '“Not rated” means that there is no usable figure, or nothing to compare it with. It does not mean zero.',
      'Thirteen targets cover only part of what a health system does.',
    ],
  },
  outlook: {
    id: 'outlook', name: 'Road to 2030', href: '/watch/outlook/',
    limits: [
      'It carries the past forward. It does not know about new vaccines, budgets, laws, wars or epidemics that have not happened yet.',
      'It is our own projection. It is not an official forecast by WHO, the United Nations or any government.',
      'The starting figures are WHO estimates. Where a country has little data of its own, WHO’s model fills the gap, and the projection inherits that.',
      'The ranges were tested on past years. They should catch 8 in 10 outcomes. For early death from chronic disease and for tuberculosis treatment they caught only about 6 to 7 in 10.',
      'Those tests are kinder than real life: they use past years as WHO counts them today. Real forecasts start from rougher figures and miss by more.',
      'The chance is for the figure WHO will publish for 2030. In most countries WHO’s own range for today is wide, so the true rate is less certain than that.',
      'For new HIV infections, WHO gives only a limit, such as “under 0.1”, for countries where they are very rare. We cannot say how far those countries still have to go.',
      'A small chance is not a reason to stop. The slider shows what would change it, and other countries show that fast change is possible.',
      'It covers whole countries. A country can reach a goal while some of its provinces stay far behind.',
    ],
  },
  compare: {
    id: 'compare', name: 'Compare two measures', href: '/watch/compare/',
    limits: [
      'It compares whole countries. A link between countries need not hold between the people inside them.',
      'It cannot say which measure comes first, or whether something else causes both. We check GDP per person. Age, war, climate and much else stay unchecked.',
      'Most figures are WHO estimates. Where a country has little data of its own, WHO’s model uses other countries instead. That can make countries look more alike than they are.',
      'There are more than 1,000 pairs to try, and some will look linked by chance. Check a link you find here against other evidence before you use it.',
      'The range tells you how much the answer depends on which countries are on the chart. It leaves out WHO’s own uncertainty about each figure, which you can see by choosing a country.',
      'For very small HIV figures WHO gives only a limit, such as “under 100 deaths”. Those countries are drawn at the limit, so a small country can look worse than it is. An arrow marks them.',
    ],
  },
  diseases: {
    id: 'diseases', name: 'Diseases', href: '/watch/diseases/',
    limits: [
      'Most estimates come from models that fill gaps where countries report little. The less a country reports, the more the model is doing.',
      'Reported cases depend on testing and reporting. A rise can mean better detection, not more disease.',
      'The African median counts every country once and can hide what is happening in the largest ones.',
      'For some countries WHO gives only an upper limit, such as “fewer than 100 deaths”. They are shown with that limit and are not ranked.',
      'Each topic page lists the caveats specific to that disease. Read them before quoting a number.',
    ],
  },
  signals: {
    id: 'signals', name: 'Outbreak notices', href: '/watch/signals/',
    limits: [
      'This board holds only what WHO publishes in Disease Outbreak News, a small and selective share of outbreaks. Most outbreaks never receive a notice.',
      'A notice describes a moment. It is not a live case count, and an event can continue long after its last notice.',
      'Notices are read by software. Diseases and countries are picked out of the text by rules and can occasionally be grouped wrongly.',
      'Dates are publication dates, which can be weeks after the first case.',
      'WHO’s totals of confirmed cases leave out everyone who was never tested. Software reads them from one sentence in each summary. Each number links to its notice.',
      'A country stays marked for 120 days after a notice, even when its outbreak has been declared over since. Where WHO’s summary says so, we say it beside the country.',
      'A country named only in a regional notice is paler on the map and is not added to that country’s total. Notices about several parts of the world, or about a place elsewhere, are listed but not drawn on the map.',
      '“Next door” means that two countries share a border. In a large country the outbreak can still be very far away.',
    ],
  },
  readiness: {
    id: 'readiness', name: 'Emergency readiness', href: '/watch/readiness/',
    limits: [
      'Scores are each government’s own assessment, reported to WHO once a year. Nobody checks them independently.',
      'Governments score themselves more or less strictly, so comparing two countries is rough at best.',
      'A score describes capacity on paper. It does not show how a country performed in a real emergency.',
      'A jump from one year to the next can come from a change in how a government marked itself.',
      'These scores start in 2021, when this questionnaire began. WHO brought out a new one in 2026, with 24 areas in place of 15, so later scores will not line up with them.',
    ],
  },
  climate: {
    id: 'climate', name: 'Rain watch', href: '/watch/climate/',
    limits: [
      'Rainfall is for one point in one city of each country, nearly always the capital. It says little about the rest of the country.',
      'For Burundi, Côte d’Ivoire and Equatorial Guinea we use the largest city or the former capital: Bujumbura, Abidjan and Malabo.',
      'All values, past days included, come from a weather model, not from rain gauges.',
      'There is no comparison with the normal for the season yet, so a large total is not necessarily unusual.',
      'This is context for an analyst. It is not a flood forecast or an outbreak forecast.',
    ],
  },
  desk: {
    id: 'desk', name: 'Today at a glance and the weekly bulletin', href: '/watch/',
    limits: [
      'Software puts this page and the bulletin together from the sources named on each panel. They carry the limits of those sources.',
      'The panels change at different speeds: outbreak notices and rain twice a day, health figures when WHO revises them, surveys every few years.',
      'Nothing here is a real-time count of cases.',
    ],
  },
  models: {
    id: 'models', name: 'Model Lab', href: '/models/',
    limits: [
      'Every model here is on trial and simple on purpose. Each page lists what its model leaves out.',
      'The settings are examples. They are not fitted to a real outbreak or place.',
      'A run shows what follows from its settings. It is not a forecast. No decision should rest on it without local data and expert review.',
    ],
  },
  school: {
    id: 'school', name: 'Measles in one school', href: '/models/measles-school/',
    limits: [
      'It is a simulation with made-up children. It is not a forecast for a real school, and it is not an official estimate.',
      'Nobody steps in. In real life, catch-up vaccination and staying at home can stop an outbreak early.',
      'The school gets the coverage of its country. A real school can be far above it or far below it, because children without the vaccine often live near each other.',
      'The coverage counts routine services only. Campaign doses count only if you add them, and protection from having had measles is left out. So the real risk can be lower.',
      'A school at 95% can be less safe than it looks here. The vaccine may protect fewer children, as it did in one French school, and measles may spread faster.',
      'It counts the children who catch measles. It does not say how ill they become, and leaves out families, teachers and neighbours.',
    ],
  },
  breakthroughs: {
    id: 'breakthroughs', name: 'Breakthroughs', href: '/breakthroughs/',
    limits: [
      'Every method here is on trial. All results so far come from our own tests on simulated reports. They cannot show how a method will do on real reports.',
      'A result holds for the conditions stated with it. Other reporting habits, diseases or outbreaks may give other results.',
      'A method is confirmed only when a body outside the task force has tested it and says so. We cannot confirm our own work.',
    ],
  },
  review: {
    id: 'review', name: 'Today’s data check', href: '/sources/',
    limits: [
      'The review compares publishers with each other and with the day before. It cannot check a figure against what is true on the ground.',
      'Two publishers often draw on the same surveys and registers, so agreement between them is weaker evidence than it looks.',
      'A small mistake can pass. A figure that is a tenth too high often looks like an ordinary change.',
      'What needs a person to look depends on limits that we chose, such as a move of more than half in one year.',
      'The boundary check sees only files published by geoBoundaries. A reform that has not reached that source will not be noticed.',
    ],
  },
  briefings: {
    id: 'briefings', name: 'Briefings and member notes', href: '/briefings/',
    limits: [
      'Briefings are the work of their named authors. Each one shows its review status, worked out from the working groups of its authors and reviewers.',
      'Member notes are personal views and are not reviewed.',
      'Nothing on this site is clinical advice or replaces national guidelines.',
    ],
  },
};

/** Where a country's boundaries on the atlas differ from what is on the ground today. */
export const BOUNDARY_NOTES: Record<string, string> = {
  AGO: 'Shows the 18 provinces used by the latest survey. A law of 2024 divided the country into 21, which are not on the map yet.',
  KEN: 'Shows the 47 counties in place since 2013. Surveys before 2014 reported by the eight former provinces and are listed without shading.',
  GHA: 'Shows the 16 regions in place since 2019. Older surveys used 10 regions; where a region was split, the old figure is listed without shading.',
  COD: 'Shows the 26 provinces in place since 2015. Surveys before then used 11 provinces; those that were split are listed without shading.',
  UGA: 'Uganda\'s districts are grouped into the 15 sub-regions that national surveys report by. They are statistical areas, not units of government.',
  BFA: 'Shows the 13 regions used by the latest survey. A 2025 reorganisation into 17 regions is not on the map yet.',
  CIV: 'Shows the 14 districts in place since 2011, including the autonomous districts of Abidjan and Yamoussoukro.',
  GMB: 'Shows the eight local government areas that surveys report by.',
  GIN: 'Shows the eight administrative regions. Prefectures are not drawn.',
  SLE: 'Shows the 14 districts as they were before 2017. Falaba and Karene, created that year, are not drawn, and the districts they were carved from are listed without shading in newer surveys.',
  BDI: 'Shows the 18 provinces used by the latest survey. A later reorganisation into five provinces is not on the map yet.',
  MDG: 'Shows 22 regions. Vatovavy and Fitovinany, separated in 2021, are still drawn as one, as the latest survey reports them.',
  MAR: 'Shows the 16 regions used before 2015. Morocco now has 12.',
  ETH: 'Does not yet show the regions created since 2020: Sidama, South West Ethiopia, Central Ethiopia and South Ethiopia. Their survey figures are listed without shading.',
  TZA: 'Shows Mbeya as it was before 2016, when Songwe was separated from it.',
  TCD: 'Shows Ennedi as one region. It was divided into Ennedi-Est and Ennedi-Ouest in 2012.',
  NAM: 'Shows Kavango as one region. It was divided into Kavango East and Kavango West in 2013.',
  MWI: 'Shows the 28 districts. The three regions that some surveys report by are not drawn.',
  NGA: 'Shows the 36 states and the Federal Capital Territory. The six geopolitical zones that surveys also report by are not drawn.',
  EGY: 'Shows governorates. The latest survey reports only by broad groups of governorates, which are not drawn.',
  LBR: 'Shows the 15 counties. Some surveys report by five regions instead, which are not drawn.',
  SOM: 'Boundaries follow Natural Earth and do not imply any position on the status of any territory.',
  SDN: 'Boundaries follow Natural Earth and may be behind changes to states since 2012.',
  SSD: 'Shows the 10 states. The three administrative areas created in 2020 are not drawn separately.',
  MUS: 'The view opens on the island of Mauritius. Rodrigues and Agaléga are in the list but far outside the frame.',
  SYC: 'The view opens on the inner islands. The outer coral islands are in the list but far outside the frame.',
  GNQ: 'The view opens on Bioko and the mainland. Annobón is in the list but far outside the frame.',
};

const NOW = new Date().getFullYear();

/** The regions of a country of which a survey reached only a part, and what it left out there: `{ BF2021DHS: { sahel: '28 of …' } }`. */
export const partlyVisited = (iso: string): Record<string, Record<string, string>> => Object.fromEntries(reach.part.filter((s) => s.iso === iso).map((s) => [s.survey, s.left as unknown as Record<string, string>]));
/** The same with the names of the regions, newest survey first. A survey that is no longer in our file is left out. */
export function partlyListed(iso: string): { survey: string; year: number; source: string; regions: { name: string; left: string }[] }[] {
  const src = subnational.countries[iso];
  const drawn = new Map((areas[iso]?.areas ?? []).map((x) => [x.id, areaName(x.name)]));
  return reach.part.filter((s) => s.iso === iso && src?.surveys[s.survey]).sort((x, y) => y.year - x.year).map((s) => {
    const own = new Map(Object.values(src.measures).flat().filter((r) => r.survey === s.survey).flatMap((r) => r.rows.map((x) => [regionId({ name: x[0], area: x[2] ?? null }), regionName(x[0])])));
    return { survey: s.survey, year: s.year, source: s.source, regions: Object.entries(s.left as unknown as Record<string, string>).flatMap(([id, left]) => { const name = drawn.get(id) ?? own.get(id); return name ? [{ name, left }] : []; }) };
  }).filter((s) => s.regions.length);
}

/** What a reader has to know before using one survey, or one measure of it: doubts that others have published, or many places that were not visited. */
export const surveyDoubts = (iso: string) => reach.doubts.filter((d) => d.iso === iso && subnational.countries[iso]?.surveys[d.survey]);

/** What we found about places not visited, for every survey that we show or compare with. */
export const surveyReach = { part: reach.part.length, named: reach.named.length, all: reach.all.length, unknown: reach.unknown.length };

/** The limits that apply to one country's page on the atlas, worked out from its data. */
export function countryLimits(iso: string): string[] {
  const c = byIso.get(iso)!;
  const out: string[] = [];
  const src = subnational.countries[iso];
  const a = areas[iso] as { credit?: string; areas: { type: string }[] } | undefined;
  const kinds = many(mainKind(iso, (a?.areas ?? []).map((x) => x.type)).toLowerCase());

  if (!src) {
    out.push(`Our sources hold no household survey results below national level for ${theName(c.name)}, so its ${kinds} are drawn without figures.`);
  } else {
    const years = Object.values(src.surveys).map((s) => s.year);
    const newest = Math.max(...years);
    const label = Object.values(src.surveys).find((s) => s.year === newest)!.label;
    const age = NOW - newest;
    if (newest < 2010) out.push(`The only surveys we hold for ${theName(c.name)} are from before 2010 (newest: ${label}), so its areas are drawn without figures.`);
    else out.push(`The newest survey with figures below national level is the ${label} survey${age > 6 ? `, now ${age} years old. Conditions may have changed a great deal since` : age >= 3 ? `, ${age} years old` : ''}.`);
    // How well the newest survey of each measure lines up with the map.
    let rows = 0, hit = 0;
    const seen = new Set<string>();
    for (const runs of Object.values(src.measures)) {
      const run = runs.find((r) => src.surveys[r.survey]?.year >= 2010);
      if (!run) continue;
      for (const r of run.rows) { const k = `${run.survey}|${r[0]}`; if (seen.has(k)) continue; seen.add(k); rows++; if (r[2]) hit++; }
    }
    if (rows && hit < rows) out.push(`${rows - hit} of ${rows} survey regions do not line up with an area on this map. Their figures are listed but not shaded.`);
    const measures = Object.keys(src.measures).length;
    if (newest >= 2010 && measures < subnational.catalogue.length) out.push(`Only ${measures} of our ${subnational.catalogue.length} survey measures are available below national level for ${theName(c.name)}.`);
    if (newest >= 2010) out.push('Survey figures have a margin of error. A small gap between two areas may not be a real difference.');
    const kept = sourceStatus.subnational?.carried?.[iso];
    if (kept) out.push(`The survey figures are an earlier copy${kept.since ? `, from ${fmtDate(kept.since)}` : ''}. The newest one could not be read, or did not pass our checks.`);
    for (const s of looked.filter((x) => x.iso === iso && !x.keep)) out.push(`We leave out the survey of ${s.year}. ${s.why}`);
    for (const d of surveyDoubts(iso)) out.push(d.says);
    const part = partlyListed(iso).map((s) => ({ year: s.year, names: listed(s.regions.map((r) => r.name)) }));
    if (part.length) out.push(`${part.length > 1 ? `Some surveys reached only a part of a region: ${part.map((s) => `${s.names} in ${s.year}`).join('; ')}` : `The survey of ${part[0].year} reached only a part of ${part[0].names}`}. The figures there are for the part that was visited, and we do not compare them with another survey.`);
  }
  if (BOUNDARY_NOTES[iso]) out.push(`Boundaries: ${BOUNDARY_NOTES[iso]}`);
  out.push(`Boundary source: ${a?.credit ?? 'Natural Earth (public domain)'}. Lines are simplified for the screen and are approximate.`);

  // Figures the source review found to be impossible or doubtful.
  const doubtful = (review as { checks: { group: string; title: string; items: string[] }[] }).checks
    .filter((k) => k.group === 'Health indicators' && /range/.test(k.title))
    .flatMap((k) => k.items)
    .filter((i) => i.includes(`, ${c.name}, `))
    .map((i) => i.replace(`, ${c.name}`, ''));
  if (doubtful.length) out.push(`Our daily data check doubts ${doubtful.length === 1 ? 'one figure' : `${doubtful.length} figures`} in the published series for ${theName(c.name)}. ${doubtful.length === 1 ? 'It is' : 'They are'} ${doubtful.join('; ')}. We show ${doubtful.length === 1 ? 'it' : 'them'} as published. Treat ${doubtful.length === 1 ? 'it' : 'them'} with care.`);

  // Figures for which a second publisher gives something very different.
  for (const g of gaps.filter((x) => x.iso === iso).flatMap((x) => standing([x], x.key, indicators[x.key].series))) out.push(`${tellGap(g, indicators[g.key], c.name)} ${whyApart(g.key)} We show WHO’s.`);

  // How old the national figures are.
  const years = Object.keys(indicators).map((k) => latest(k, iso)?.year).filter((y): y is number => y != null);
  if (years.length) {
    const old = years.filter((y) => NOW - y > 5).length;
    out.push(`National figures run from ${Math.min(...years)} to ${Math.max(...years)}${old ? `; ${old} of ${years.length} are more than five years old` : ''}. Most are modelled estimates, not counts.`);
  }
  out.push('Population and age figures are projections from the last census, not a fresh count.');
  return out;
}

/** Countries whose boundaries came from a newer source than Natural Earth. */
export const newerBoundaries = () => countries.filter((c) => (areas[c.iso3] as { credit?: string } | undefined)?.credit && !/^Natural Earth/.test((areas[c.iso3] as { credit?: string }).credit!));
