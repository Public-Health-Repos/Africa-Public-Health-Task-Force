/**
 * WHO's outbreak notices that name an African country, as one list, and that list as an RSS feed.
 *
 * WHO's notices are its own text, free to quote for research and private study with credit and a link. So the
 * list carries WHO's title, date and link and the countries we found in it, and never WHO's text.
 * No data in here, so the rules are tested on notices made up for the purpose (tests/opendata.test.mjs).
 */
import type { Signal, WiderNotice } from './events.ts';
import type { Cell } from './csv.ts';

/** WHO's running total of confirmed cases up to one day, and how many of those people had died. `of`: the country, when WHO's text leaves no doubt. */
export interface Total { at: string; cases: number; deaths: number; of?: string }
export interface Notice {
  /** WHO's own number, "2026-DON636". It never changes, so a feed reader shows a notice once. */
  id: string;
  title: string;
  disease: string;
  /** The day WHO published it. */
  date: string;
  url: string;
  /** country: named in WHO's title. region: about the African Region. wider: about other places, or the whole world. */
  scope: 'country' | 'region' | 'wider';
  /** The African countries it names: in the title, or in the text for region and wider. */
  countries: string[];
  /** Countries where, by WHO's summary, the outbreak has been declared over. */
  over: string[];
  /** Where WHO's summary gives one in the form we read. */
  total?: Total;
}

/** Every notice once, newest first. A notice about the African Region is kept even when it names no single country. */
export function noticeList(items: Signal[], wider: WiderNotice[]): Notice[] {
  const more = (s: Signal | WiderNotice) => { const { over = [], count: total } = s as { over?: string[]; count?: Total }; return { over, ...(total && { total }) }; };
  const all: Notice[] = [
    ...items.map((s): Notice => ({ id: s.id, title: s.title, disease: s.disease, date: s.date, url: s.url, scope: s.countries.length ? 'country' : 'region', countries: s.countries.length ? s.countries : s.named ?? [], ...more(s) })),
    ...wider.filter((w) => w.named.length).map((w): Notice => ({ id: w.id, title: w.title, disease: w.disease, date: w.date, url: w.url, scope: 'wider', countries: w.named, ...more(w) })),
  ];
  const seen = new Set<string>();
  return all.sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id, 'en', { numeric: true })).filter((n) => !seen.has(n.id) && Boolean(seen.add(n.id)));
}

/** The same list as rows of the table outbreak_signals, so that the CSV file, the JSON file and the feed never differ. */
export const noticeRows = (notices: Notice[], read: string): Cell[][] =>
  notices.map((n) => [n.date, n.disease, n.scope === 'country' ? n.countries.join(' ') : '', n.title, n.url, n.scope === 'region' ? 'yes' : 'no', n.scope === 'country' ? '' : n.countries.join(' '), n.scope, n.id, n.over.join(' '), n.total?.at, n.total?.cases, n.total?.deaths, n.total?.of, read]);

/** "Kenya", "Kenya and Uganda", "Kenya, Mali and Uganda". */
export const listed = (names: string[]): string => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
/** The one to three sentences under a notice. */
export function aboutNotice(n: Notice, name: (iso: string) => string): string {
  const names = listed(n.countries.map(name));
  const ended = n.over.length ? ` WHO’s summary says that the outbreak in ${listed(n.over.map(name))} has been declared over.` : '';
  if (n.scope === 'country') return `About ${names}.${ended}`;
  const where = n.scope === 'region' ? 'About the African Region as a whole.' : 'The title names no African country.';
  return `${where} WHO’s text names ${names || 'no single country'}.${ended}`;
}

const xml = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Feeds want dates as e-mail writes them: "Fri, 18 Dec 2026 00:00:00 GMT". */
const mailDate = (d: string) => new Date(d.length === 10 ? `${d}T00:00:00Z` : d).toUTCString();

export interface FeedFacts {
  title: string;
  about: string;
  /** This feed's own address, and the page that shows the same notices. */
  self: string;
  page: string;
  pageLabel: string;
  /** Makes the feed readable when someone opens it in a browser. */
  stylesheet: string;
  /** When the notices were last read from WHO. */
  read: string;
  name: (iso: string) => string;
  date: (day: string) => string;
}
export function noticeFeed(notices: Notice[], f: FeedFacts): string {
  const item = (n: Notice) => `<item>
<title>${xml(n.title)}</title>
<link>${xml(n.url)}</link>
<guid isPermaLink="false">who-${xml(n.id)}</guid>
<pubDate>${mailDate(n.date)}</pubDate>
<description>${xml(aboutNotice(n, f.name))}</description>
<category>${xml(n.disease)}</category>${n.countries.map((c) => `\n<category domain="ISO 3166-1 alpha-3">${xml(c)}</category>`).join('')}
<show:date>${xml(f.date(n.date))}</show:date><h:a href="${xml(n.url)}">Read the notice at WHO</h:a>
</item>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<?xml-stylesheet href="${xml(f.stylesheet)}" type="text/css"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:h="http://www.w3.org/1999/xhtml" xmlns:show="https://public-health-repos.github.io/Africa-Public-Health-Task-Force/rss/">
<channel>
<title>${xml(f.title)}</title>
<link>${xml(f.page)}</link>
<description>${xml(f.about)}</description>
<language>en-gb</language>
<lastBuildDate>${mailDate(f.read)}</lastBuildDate>
<ttl>360</ttl>
<atom:link href="${xml(f.self)}" rel="self" type="application/rss+xml"/>
<h:a href="${xml(f.page)}">${xml(f.pageLabel)}</h:a>
${notices.map(item).join('\n')}
</channel>
</rss>
`;
}
