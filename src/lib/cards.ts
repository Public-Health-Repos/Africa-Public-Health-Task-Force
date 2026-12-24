/**
 * The picture that appears when a page of this site is shared in a chat or on social media.
 * Countries and diseases show one figure with its year and source, so that an old copy of the picture is still true
 * about its own date. Articles and menu pages show their title. What each picture says is decided here;
 * src/lib/drawcard.ts draws it, and src/pages/share/ writes the files.
 */
import { atYear, countries, demographics, fullYear, indicators, isCount, latest, latestMap, median, readAt, type Country } from './data';
import { capital, fmtDate, fmtNum, soften, theName } from './format';
import { topics, type Topic } from './topics';
import { ageUnit } from './adjusted';
import { rampOf, type Ramp } from './conditions';
import { exact } from './chartwords';
import { pageAt, sections, site, trustPages } from '../site';

export interface Card {
  /** Address of the picture, without the site's base path. */
  file: string;
  alt: string;
  look: 'paper' | 'deep';
  kicker: string;
  title: string;
  line?: string;
  /** `unit` stands small beside the number; `beside` says what to compare it with, or who it is about. */
  figure?: { value: string; unit?: string; what: string; beside: string };
  map?: { one?: string; values?: Record<string, number>; ramp?: Ramp; key?: [string, string] };
  foot?: string;
}

const read = (key: string) => `WHO figures, read ${fmtDate(readAt(key))}`;
const LIFE = 'life_expectancy';

export function countryCard(c: Country): Card {
  const v = latest(LIFE, c.iso3), file = `/share/countries/${c.slug}.png`, kicker = `Country profile · ${c.region} Africa`, onMap = `${capital(theName(c.name))} on a map of Africa.`;
  // WHO can take back the figures of one country. The picture then shows the country alone, and the site still goes out.
  if (!v) return { file, look: 'paper', kicker, title: c.name, line: 'Health figures, each with its year and source', map: { one: c.iso3 }, foot: read(LIFE), alt: onMap };
  const mid = median(Object.values(latestMap(LIFE).values).map((x) => x.value));
  const [value, middle] = [v.value, mid].map((x) => fmtNum(x, indicators[LIFE].decimals));
  return {
    file, look: 'paper', kicker, title: c.name,
    figure: { value, unit: 'years', what: `Life expectancy at birth, ${v.year}`, beside: `The middle African country: ${middle} years` },
    map: { one: c.iso3 }, foot: read(LIFE),
    alt: `${onMap} Life expectancy at birth in ${v.year}: ${value} years. The middle African country: ${middle}.`,
  };
}

export function topicCard(t: Topic): Card {
  const key = t.indicators[0], ind = indicators[key], year = fullYear(key), count = isCount(key);
  const at = Object.entries(atYear(key, year));
  const vals = at.map(([, v]) => v.value);
  // Big countries have big counts. The map shades a count for every 100,000 people, so that it shows the disease and not the population.
  const people = (iso: string) => demographics.measures.population.series[iso]?.findLast(([y]) => y <= year)?.[1];
  const shade = Object.fromEntries(at.flatMap(([iso, v]) => (!count ? [[iso, v.value]] : people(iso) ? [[iso, (v.value / people(iso)!) * 1e5]] : [])));
  const pct = ind.unit.startsWith('%'), unit = ageUnit(key, ind.unit).replace(/^% /, '');
  const total = vals.reduce((a, b) => a + b, 0);
  const value = count ? (total >= 1e6 ? `${fmtNum(total / 1e6)} million` : fmtNum(total)) : `${exact(median(vals), ind.decimals)}${pct ? '%' : ''}`;
  const beside = count ? `${unit} in ${vals.length} African countries` : `${unit}${unit.includes(',') ? ',' : ''} in the middle African country`;
  return {
    file: `/share/diseases/${t.slug}.png`, look: 'paper', kicker: 'Disease data · Africa', title: t.name,
    figure: { value, what: `${ind.label}, ${year}`, beside },
    map: { values: shade, ramp: rampOf(ind), key: ['Lowest', count ? 'Highest per 100,000 people' : 'Highest'] }, foot: read(key),
    alt: `Map of Africa shaded by ${soften(ind.label)}${count ? ' for every 100,000 people' : ''}, ${year}: ${value} ${beside}.`,
  };
}

const slug = (href: string) => href.replace(/^\/|\/$/g, '').replace(/\//g, '-');
/** Ends a sentence that has no end yet: "Limits" → "Limits.", but "Can I trust these numbers?" stays as it is. */
const ended = (s: string) => (/[.?!]$/.test(s) ? s : `${s}.`);
const pageCard = (href: string, title: string, line: string, group: string): Card => ({ file: `/share/pages/${slug(href)}.png`, look: 'deep', kicker: group, title, line, map: {}, alt: `${ended(title)} ${ended(line)}` });
const menuPages = [
  ...sections.flatMap((s) => s.pages.map((p) => pageCard(p.href, p.label, p.hint, s.label))),
  ...trustPages.filter((t) => !sections.some((s) => s.pages.some((p) => p.href === t.href))).map((p) => pageCard(p.href, p.label, p.hint, 'Can I trust these numbers?')),
];
export const homeCard: Card = { file: '/og.png', look: 'deep', kicker: '', title: site.tagline, line: 'Open health data for 54 African countries, disease models anyone can run, and free software', map: {}, alt: `${site.name}. ${site.tagline}` };

/** Folders of articles, and what one of them is called. */
export const ARTICLES = { briefings: 'Briefing', models: 'Model you can run', breakthroughs: 'Method on trial', notes: 'Field note' } as const;
export const articleCard = (folder: keyof typeof ARTICLES, id: string, title: string): Card => ({ file: `/share/${folder}/${id}.png`, look: 'deep', kicker: ARTICLES[folder], title, map: {}, alt: `${ARTICLES[folder]}: ${title}` });

export const fixedCards = (): Card[] => [...countries.map(countryCard), ...topics.map(topicCard), ...menuPages];

/** The picture for a page, from its address (without the site's base path) and its title. */
export function cardAt(path: string, title = ''): Card {
  const [, a, b, c] = path.split('/');
  if (a === 'watch' && b === 'countries' && c) { const at = countries.find((x) => x.slug === c); if (at) return countryCard(at); }
  if (a === 'watch' && b === 'diseases' && c) { const at = topics.find((t) => t.slug === c); if (at) return topicCard(at); }
  const own = menuPages.find((p) => p.file === `/share/pages/${slug(path)}.png`);
  if (own) return own;
  if (b && a in ARTICLES) return articleCard(a as keyof typeof ARTICLES, b, title);
  const near = pageAt(path);
  return (near && menuPages.find((p) => p.file === `/share/pages/${slug(near.page.href)}.png`)) || homeCard;
}
