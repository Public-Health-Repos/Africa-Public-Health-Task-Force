/**
 * Outbreak notices grouped into outbreaks. No data in here, so tests can check the rules
 * on notices they make up themselves (tests/events.test.mjs).
 */
export interface Signal {
  id: string;
  title: string;
  disease: string;
  date: string;
  url: string;
  countries: string[];
  regional: boolean;
  summary: string;
  /** Countries named in the text of a regional notice, for reading only. They are not counted. */
  named?: string[];
  /** Countries where, by WHO's summary, the outbreak has been declared over. */
  over?: string[];
  /** The running total in WHO's summary, when it is written in the one form we read (scripts/lib/parse.mjs). */
  count?: Count;
  /** WHO's own sentences about African countries that the headline leaves out, each about one country. */
  also?: { text: string; countries: string[] }[];
  /** The notice has a part called "WHO advice". */
  advice?: boolean;
}
/** Confirmed cases up to one day, and how many of those people had died. */
export interface Count {
  at: string;
  cases: number;
  deaths: number;
  /** The country it is about, when the sentence or the headline leaves no doubt. */
  of?: string;
  /** WHO's sentence. */
  says: string;
}
/** A notice about several parts of the world that names African countries in its text. Shown with WHO's own sentence, never counted. */
/** "Italy" for "Avian Influenza A(H9N2) - Italy": the one place outside Africa that a wider notice is about. Empty for "Global situation" and "Multi-country". */
export function placeOutside(title: string): string {
  const place = /\s[-–—]\s(\p{Lu}[\p{L}\s,.'’()-]*)$/u.exec(title)?.[1]?.trim() ?? '';
  return /^(global|multi|several|world|region|who\b|african)/i.test(place) ? '' : place;
}
export interface WiderNotice {
  id: string;
  title: string;
  disease: string;
  date: string;
  url: string;
  named: string[];
  quotes: { text: string; countries: string[] }[];
}
export interface OutbreakEvent {
  key: string;
  disease: string;
  /**
   * Countries named in the LATEST notice, and only those. A country must never be shown
   * beside a notice, or the date of a notice, that does not name it.
   */
  countries: string[];
  /** Countries named only in earlier notices of the same outbreak, with the last day each was named. */
  earlier: { iso: string; last: string }[];
  /** The latest notice is about the African Region as a whole. */
  regional: boolean;
  first: string;
  latest: Signal;
  notices: Signal[];
}

/** Disease names are already in one spelling (scripts/lib/parse.mjs). */
export const eventKey = (d: string) => d.toLowerCase().trim();

/**
 * Group notices into events: same disease, with no gap longer than 120 days
 * between consecutive notices. Newest first.
 */
export function groupNotices(items: Signal[]): OutbreakEvent[] {
  const events: OutbreakEvent[] = [];
  const open = new Map<string, OutbreakEvent>();
  for (const s of items) {
    const key = eventKey(s.disease);
    const ev = open.get(key);
    const gap = ev ? (new Date(ev.first).getTime() - new Date(s.date).getTime()) / 86_400_000 : Infinity;
    if (ev && gap <= 120) {
      ev.notices.push(s);
      ev.first = s.date;
      for (const iso of s.countries) if (!ev.countries.includes(iso) && !ev.earlier.some((x) => x.iso === iso)) ev.earlier.push({ iso, last: s.date });
    } else {
      const fresh: OutbreakEvent = { key: `${key}-${s.date}`, disease: s.disease, countries: [...s.countries], earlier: [], regional: s.regional, first: s.date, latest: s, notices: [s] };
      events.push(fresh);
      open.set(key, fresh);
    }
  }
  return events;
}

/** Every country an outbreak's notices have named, now or earlier. */
export const everNamed = (e: OutbreakEvent): string[] => [...e.countries, ...e.earlier.map((x) => x.iso)];
/** Countries in the text of notices that have no country in the title: the regional ones. */
export const inText = (e: OutbreakEvent): string[] => (e.countries.length ? [] : [...new Set(e.notices.flatMap((n) => n.named ?? []))]);
/** Everyone a reader may look for: in the title of any notice, or in the text of a regional one. */
export const findable = (e: OutbreakEvent): string[] => [...new Set([...everNamed(e), ...inText(e)])];

/** A country where WHO says the outbreak is over, and the notice that says so. */
export interface Ended { iso: string; said: string; url: string }
/**
 * Where an outbreak has been declared over, by WHO's own summaries. A country that a later notice has in its title,
 * or names in a regional text, is not on the list: there it may have begun again.
 */
export function endedIn(e: OutbreakEvent): Ended[] {
  const later = new Set<string>();
  const out: Ended[] = [];
  for (const n of e.notices) {
    for (const iso of n.over ?? []) if (!later.has(iso)) out.push({ iso, said: n.date, url: n.url });
    for (const iso of [...n.countries, ...(n.named ?? []), ...(n.over ?? [])]) later.add(iso);
  }
  return out;
}
/** Declared over in every country it has been about. */
export function isOver(e: OutbreakEvent): boolean {
  const all = everNamed(e), done = new Set(endedIn(e).map((x) => x.iso));
  return all.length > 0 && all.every((c) => done.has(c));
}

/** WHO's latest words on a country, in a notice that no longer has it in the headline. */
/** Short names that WHO's sentences use without saying what they mean. */
const SHORT_NAMES: [string, string][] = [
  ['BVD', 'Bundibugyo virus disease, a kind of Ebola'], ['SVD', 'Sudan virus disease, a kind of Ebola'], ['EVD', 'Ebola virus disease'], ['MVD', 'Marburg virus disease'],
  ['MPXV', 'the virus that causes mpox'], ['PHEIC', 'WHO’s highest level of alarm, a public health emergency of international concern'],
];
/** One of WHO's sentences on a page of ours: the first of each short name is opened in square brackets, every other word stays WHO's. Not where WHO has written it out itself: "Bundibugyo virus (BVD)". */
export const opened = (said: string): string => SHORT_NAMES.reduce((t, [k, v]) => (t.includes(`(${k})`) ? t : t.replace(new RegExp(`\\b${k}\\b`), `${k} [${v}]`)), said);

export interface LaterWord { iso: string; text: string; date: string; url: string; /** No notice about this outbreak is newer. */ newest?: boolean }
/** For one outbreak: what WHO wrote about each country after the last headline that named it. */
export function laterWords(e: OutbreakEvent): LaterWord[] {
  return e.earlier.flatMap(({ iso, last }) => {
    const about = (n: Signal) => (n.also ?? []).filter((q) => q.countries.includes(iso)).map((q) => q.text);
    const n = e.notices.find((x) => x.date > last && about(x).length);
    return n ? [{ iso, text: about(n).join(' '), date: n.date, url: n.url, ...(n === e.notices[0] && { newest: true }) }] : [];
  });
}

export interface CountryEvent extends OutbreakEvent {
  /** Notices about the outbreak in all, whoever they name. */
  total: number;
  /** Notices published after the last one that named this country. */
  since: number;
  /** WHO has said that the outbreak is over in this country. */
  over?: Ended;
  /** What WHO wrote about this country after the last headline that named it. Once it is over there: the sentence that says so, which has the day. */
  word?: LaterWord;
}
/** WHO's sentence about a country in the notice that declares the outbreak over there. */
function endWord(e: OutbreakEvent, { iso, said, url }: Ended): LaterWord | undefined {
  const about = (e.notices.find((n) => n.url === url)?.also ?? []).filter((q) => q.countries.includes(iso)).map((q) => q.text);
  return about.length ? { iso, text: about.join(' '), date: said, url } : undefined;
}
/** The outbreaks that named one country, each cut down to the notices that named it: its own dates, count and link. */
export function eventsNaming(iso: string, events: OutbreakEvent[]): CountryEvent[] {
  return events
    .flatMap((e) => {
      const mine = e.notices.filter((n) => n.countries.includes(iso));
      if (!mine.length) return [];
      const over = endedIn(e).find((x) => x.iso === iso), word = over ? endWord(e, over) : laterWords(e).find((x) => x.iso === iso);
      return [{ ...e, notices: mine, latest: mine[0], first: mine.at(-1)!.date, total: e.notices.length, since: e.notices.filter((n) => n.date > mine[0].date).length, ...(over && { over }), ...(word && { word }) }];
    })
    .sort((a, b) => b.latest.date.localeCompare(a.latest.date));
}

export interface CountryNotices {
  /** Outbreaks with a notice about this country itself. */
  own: CountryEvent[];
  /** Outbreaks in notices about the African Region as a whole that name this country in the text. */
  regional: OutbreakEvent[];
  /** Notices about several parts of the world that name it. */
  wider: WiderNotice[];
}
/** Everywhere WHO has named one country. A page may say "no notice" only when all three lists are empty. */
export function noticesNaming(iso: string, events: OutbreakEvent[], items: Signal[], wider: WiderNotice[]): CountryNotices {
  return {
    own: eventsNaming(iso, events),
    regional: groupNotices(items.filter((s) => s.regional && !s.countries.includes(iso) && s.named?.includes(iso))),
    wider: wider.filter((w) => w.named.includes(iso)),
  };
}
/** Is there a notice of any kind that names the country? */
export const isNamed = (n: CountryNotices): boolean => n.own.length + n.regional.length + n.wider.length > 0;
