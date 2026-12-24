/**
 * "Your country first": one or two sentences about the country a reader has chosen, on pages about all 54.
 * No data in here. Tested in tests/yours.test.mjs.
 */
import { forecastDays } from './ages.ts';
import { capital, fmtDate, fmtNum, inSentence, listed } from './format.ts';
import type { CountryEvent, LaterWord } from './events.ts';

export interface Notice { disease: string; date: string; scope: 'country' | 'region' | 'world'; /** The day of the notice that says it is over in this country. */ over?: string }
const SCOPE = { country: '', region: 'a notice about the region, ', world: 'a notice about several parts of the world, ' };

/** What WHO has said about one country lately. "No notice" never stands alone: many outbreaks never get one. */
export function noticeLine(notices: Notice[], now: string | number, days = 120): string {
  const since = (typeof now === 'number' ? now : Date.parse(now)) - days * 86_400_000;
  const recent = notices.filter((n) => Date.parse(n.date) >= since);
  return recent.length
    ? `Named in WHO outbreak notices in the last ${days} days: ${listed(recent.map((n) => `${inSentence(n.disease)} (${SCOPE[n.scope]}${fmtDate(n.date)}${n.over ? `, declared over${n.over > n.date ? ' since' : ''}` : ''})`))}.`
    : `No WHO outbreak notice has been about it in the last ${days} days. That is not the same as no outbreak.`;
}

/**
 * How often a country stands in the titles of one outbreak's notices, for the lists on its own pages. Only titles are
 * counted. The text of the other notices may well name the country, so nothing is said about what they leave out.
 */
type InTitles = Pick<CountryEvent, 'total' | 'first' | 'over'> & { notices: unknown[]; latest: { date: string } };
/** The notice that says it is over can be a later one than the last with the country in its title. */
const overLine = (e: InTitles): string => (e.over ? `declared over${e.over.said > e.latest.date ? ' since' : ''}` : '');
/** "In the title of 7 of 19 notices, last on 17 Jul 2026. Declared over since." */
export function titleLine(e: InTitles): string {
  const says = e.notices.length < e.total ? `In the title of ${e.notices.length} of ${e.total} notices, last on ${fmtDate(e.latest.date)}` : e.total === 1 ? '1 notice' : `${e.total} notices since ${fmtDate(e.first)}`;
  return e.over ? `${says}. ${capital(overLine(e))}` : says;
}
/** The same for a printed page, where no date stands beside it: "Last in a title 17 Jul 2026 · 7 of 19 notices · declared over (notice of 1 Aug 2026)". */
export const titleShort = (e: InTitles): string =>
  [`${e.notices.length < e.total ? 'Last in a title' : e.total === 1 ? 'Notice of' : 'Last notice'} ${fmtDate(e.latest.date)}`, e.notices.length < e.total ? `${e.notices.length} of ${e.total} notices` : e.total > 1 && `${e.total} notices`, e.over && e.over.said > e.latest.date ? `declared over (notice of ${fmtDate(e.over.said)})` : overLine(e)].filter(Boolean).join(' · ');
/** "Ebola disease caused by Bundibugyo virus (last on 17 Jul 2026, declared over since)", for a sentence that begins with "WHO has published outbreak notices about Uganda". */
export const titleNamed = (e: InTitles & { disease: string }): string => `${inSentence(e.disease)} (last on ${fmtDate(e.latest.date)}${e.over ? `, ${overLine(e)}` : ''})`;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/**
 * WHO can name a day that was still ahead when it wrote: "will be declared free of Ebola on 23 December 2026". Once that
 * day has passed the sentence reads like news, so this says that it is old, and what we have found since. Our words, not WHO's.
 */
export function afterWord(w: Pick<LaterWord, 'text' | 'date' | 'newest'>, now: string | number): string {
  const today = new Date(now).toISOString().slice(0, 10), [year, month] = w.date.split('-').map(Number);
  const named = [...w.text.matchAll(new RegExp(`\\b(\\d{1,2}) (${MONTHS.join('|')})(?: (\\d{4}))?\\b`, 'g'))].map(([, d, m, y]) => {
    const k = MONTHS.indexOf(m);
    // A day without a year is the one nearest to the notice: "5 January" in a notice of December is next year's.
    return new Date(Date.UTC(Number(y ?? (k < month - 7 ? year + 1 : year)), k, Number(d))).toISOString().slice(0, 10);
  });
  const ahead = named.filter((d) => d > w.date);
  if (!ahead.length || ahead.some((d) => d >= today)) return '';
  return `${ahead.length > 1 ? 'Those days have' : 'That day has'} passed.${w.newest ? ` By ${fmtDate(today)} we had found no newer WHO notice about this outbreak.` : ''}`;
}

/** What WHO wrote about the country after the last headline that named it, with the disease, which the sentence itself often leaves out. No older than the notices beside it. */
export function wordLines(events: Pick<CountryEvent, 'disease' | 'word'>[], now: string | number, days = 120): string[] {
  const since = (typeof now === 'number' ? now : Date.parse(now)) - days * 86_400_000;
  return events.flatMap(({ disease, word }) => (word && Date.parse(word.date) >= since ? [[`WHO wrote on ${fmtDate(word.date)} about ${inSentence(disease)}: “${word.text}”`, afterWord(word, now)].filter(Boolean).join(' ')] : []));
}

/** Outbreaks that WHO has written about in the countries that touch this one. Those declared over are left out. */
export interface Near extends Notice { name: string; url?: string }
/** One disease next door: where, and WHO's latest notice about it. */
export interface NearPart { disease: string; where: string; url?: string }
export function nextDoorParts(near: Near[], now: string | number, days = 120): NearPart[] {
  const since = (typeof now === 'number' ? now : Date.parse(now)) - days * 86_400_000;
  const groups = new Map<string, { disease: string; region: boolean; seen: Map<string, string>; url?: string; date: string }>();
  for (const n of near) {
    if (n.scope === 'world' || n.over || Date.parse(n.date) < since) continue;
    const key = `${n.disease}|${n.scope}`, g = groups.get(key) ?? { disease: n.disease, region: n.scope === 'region', seen: new Map(), date: '' };
    if (n.date > g.date) { g.date = n.date; g.url = n.url; }
    if (n.date > (g.seen.get(n.name) ?? '')) g.seen.set(n.name, n.date);
    groups.set(key, g);
  }
  // A notice of the country's own says more than its name in a text about the region.
  const last = (g: { seen: Map<string, string> }) => [...g.seen.values()].sort().at(-1)!;
  const all = [...groups.values()].sort((a, b) => Number(a.region) - Number(b.region) || last(b).localeCompare(last(a)));
  // One date for all of them only when it is the same: no country stands beside the date of a notice that leaves it out.
  const where = (g: { region: boolean; seen: Map<string, string> }) => {
    const day = (d: string) => ` (${g.region ? SCOPE.region : ''}${fmtDate(d)})`;
    const names = [...g.seen].sort((a, b) => b[1].localeCompare(a[1]) || a[0].replace(/^the /, '').localeCompare(b[0].replace(/^the /, '')));
    return new Set(g.seen.values()).size === 1 ? listed(names.map((x) => x[0])) + day(names[0][1]) : listed(names.map(([name, d]) => name + day(d)));
  };
  // One sentence for each disease, so that nobody has to work out which country goes with which.
  return all.map((g, i) => ({ disease: i ? capital(inSentence(g.disease)) : inSentence(g.disease), where: where(g), ...(g.url && { url: g.url }) }));
}
export const NEXT_DOOR = (days = 120): string => `Next door, in the last ${days} days: `;
/** Says nothing when there is none: a quiet border is no news, and no proof that nothing is there. */
export function nextDoorLine(near: Near[], now: string | number, days = 120): string {
  const parts = nextDoorParts(near, now, days);
  return parts.length ? `${NEXT_DOOR(days)}${parts.map((p) => `${p.disease} in ${p.where}`).join('. ')}.` : '';
}

/** The mark Rain watch counts cities by (rain.ts, rainSays): a week with 50 mm or more. */
const WET_WEEK = 50;
/** " That is below our mark for a wet week, 50 mm.": the forecast against the mark, as it is printed. Nothing when a day is missing, because it could hold the rain that is missing to the mark. */
export const weekMark = (r: { next7: number; missingNext: number }): string =>
  r.next7 > 0 && !r.missingNext ? ` That ${Math.round(r.next7) >= WET_WEEK ? 'reaches' : 'is below'} our mark for a wet week, ${WET_WEEK} mm.` : '';
/** Rain in one city, which is never the whole country. Days the weather service sent nothing for are said, never counted as dry. */
export function rainLine(r: { city: string; past30: number; next7: number; missing: number; missingNext: number }, from: string): string {
  const mm = (v: number) => (v > 0 && v < 0.5 ? 'less than 1 mm' : `${fmtNum(v)} mm`);
  const gone = r.missing + r.missingNext;
  // With its days, because a page can be read long after it was made.
  const next = `${r.next7 > 0 ? `${mm(r.next7)} of` : 'no'} rain forecast for ${forecastDays(from)}`;
  return `${r.city} only: ${next}, after ${r.past30 > 0 ? mm(r.past30) : 'none'} in the 30 days before${gone ? ` (${gone} ${gone === 1 ? 'day' : 'days'} missing)` : ''}.${weekMark(r)}`;
}

export const readyLine = (score: number, year: number, middle: number): string =>
  `${capital('emergency readiness')} ${fmtNum(score)} out of 100 by its own scoring in ${year}. The middle African country scores ${fmtNum(middle)}.`;
