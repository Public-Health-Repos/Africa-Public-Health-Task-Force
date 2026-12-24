/**
 * Emergency readiness: the 15 areas every country scores itself on, and how scores are compared.
 * No data in here, so the tests can run it (tests/readiness.test.mjs). What the scores can and
 * cannot say is in methods.ts, under `readiness`.
 */

import { listed } from './format.ts';
import { median } from './stats.ts';

/** Each area by a name that fits inside a sentence. WHO's own names are in the data. */
export const areaName: Record<string, string> = {
  C01: 'policy and law',
  C02: 'coordination',
  C03: 'financing',
  C04: 'laboratories',
  C05: 'surveillance',
  C06: 'human resources',
  C07: 'emergency management',
  C08: 'health services',
  C09: 'infection prevention and control',
  C10: 'risk communication',
  C11: 'border health',
  C12: 'diseases from animals',
  C13: 'food safety',
  C14: 'chemical events',
  C15: 'radiation emergencies',
};

export interface AreaScore { id: string; value: number }
/** The areas that share the lowest score, or the highest. Small gaps between areas are kept as they are: the scores are given, not estimated. */
export function areasAt(scores: AreaScore[], end: 'low' | 'high'): { value: number; ids: string[] } {
  const vs = scores.map((s) => s.value);
  const value = end === 'low' ? Math.min(...vs) : Math.max(...vs);
  return { value, ids: scores.filter((s) => s.value === value).map((s) => s.id) };
}

/** The difference between two scores in points: "+13", "−2", "0". A score is a mark out of 100, so a percentage of it would mean nothing. */
export const points = (from: number, to: number): string => {
  const d = Math.round(to) - Math.round(from);
  return d === 0 ? '0' : `${d > 0 ? '+' : '−'}${Math.abs(d)}`;
};
/** The same in words: "13 points more", "2 points less", "the same". */
export const pointsInWords = (from: number, to: number): string => {
  const d = Math.round(to) - Math.round(from);
  return d === 0 ? 'the same' : `${Math.abs(d)} ${Math.abs(d) === 1 ? 'point' : 'points'} ${d > 0 ? 'more' : 'less'}`;
};

/** Areas in a sentence: "financing, surveillance and food safety". Where a name has an "and" of its own, a comma keeps the names apart: "policy and law, and human resources". */
export const areasListed = (ids: string[], after = (_id: string) => ''): string => {
  const names = ids.map((id) => areaName[id] + after(id));
  return names.length > 1 && names.some((n) => n.includes(' and ')) ? `${names.slice(0, -1).join(', ')}, and ${names.at(-1)}` : listed(names);
};

/** What the sentences on two scores need of WHO’s data. */
export interface Twice { corrected: Record<string, number>; official?: Record<string, Record<string, number | null>>; countries: Record<string, { caps: Record<string, number> }> }
/**
 * WHO’s data give each area twice: as a ready-made score, and through the questions it is made of. We show what the questions give,
 * because that fits WHO’s own total for the country (methods.ts, `readiness`). For radiation emergencies the two differ in most
 * countries, so a reader who looks the area up at WHO finds another number. The pages of those countries say it, and no others.
 * `official` holds WHO’s ready-made scores where they differ, null where there is none. Older copies of the data do not have it and
 * cannot say which countries are meant. Then the sentence is about most countries, and every page has it.
 */
export function sayTwoScores(ihr: Twice, iso: string): string {
  const differ = Object.keys(ihr.corrected);
  if (!ihr.official) return differ.length ? `In most countries WHO’s data give two different scores for ${areasListed(differ)}. We show the one that fits WHO’s own total for the country.` : '';
  return Object.entries(ihr.official[iso] ?? {}).flatMap(([id, theirs]) => {
    const ours = ihr.countries[iso]?.caps[id];
    if (ours == null) return [];
    return theirs == null
      ? `WHO’s data give no score for ${areaName[id]}. We show ${ours}, worked out from the country’s answers. It fits WHO’s own total for the country.`
      : `WHO’s data give two scores for ${areaName[id]}, ${theirs} and ${ours}. We show ${ours}, which fits WHO’s own total for the country.`;
  }).join(' ');
}
/** The same behind the name of an area on the printed brief, which has no room for a sentence. Nothing where the data do not name the countries. */
export const otherScore = (ihr: Twice, iso: string, id: string): string => {
  const theirs = ihr.official?.[iso]?.[id];
  return theirs === undefined ? '' : theirs === null ? ' (left empty in WHO’s data)' : ` (WHO’s data also give ${theirs})`;
};
/** The same about one area, for a page with all countries. Nothing where WHO’s two scores agree everywhere. */
export const sayTwice = (ihr: Twice, id: string): string => (ihr.corrected[id] ? `For ${ihr.corrected[id]} of ${Object.keys(ihr.countries).length} countries WHO’s data also give another score for this area, or none. We show the one that fits WHO’s own total for the country.` : '');
/** Where the site explains it, with examples. */
export const TWICE = { href: '/corrections/#radiation-readiness', text: 'How we checked this' };

/** How an area is written in an address: "human-resources". */
export const areaSlug = (id: string): string => areaName[id].replace(/ /g, '-');

/** Five steps for the map. Answers are given in steps of 20, so each step ends on one: 40 belongs to "21 to 40". */
export const bands = ['0 to 20', '21 to 40', '41 to 60', '61 to 80', '81 to 100'];
export const bandOf = (score: number): number => Math.min(5, Math.max(1, Math.ceil(score / 20)));

export interface Scored { name: string; value: number }
/** Where the lowest or the highest score is found: up to two countries by name, or how many. */
const whereAt = (rows: Scored[], value: number): string => { const at = rows.filter((r) => r.value === value).map((r) => r.name); return at.length > 2 ? `${at.length} countries` : at.join(' and '); };

/**
 * The sentence above the table. `area` is the area's name, or nothing for the average of all areas.
 * `where` is "Central Africa" when only a region is shown.
 */
export function sayScores(rows: Scored[], area = '', where = ''): string {
  const vs = rows.map((r) => r.value), lo = Math.min(...vs), hi = Math.max(...vs), of = `out of 100${area && ` for ${area}`}`;
  if (rows.length === 1) return `${rows[0].name} gives itself ${rows[0].value} ${of}.`;
  const who = where ? `${where}: the middle of ${rows.length} countries` : 'The middle African country';
  return `${who} gives itself ${Math.round(median(vs))} ${of}. ${lo === hi ? 'All have the same score.' : `Scores run from ${lo} in ${whereAt(rows, lo)} to ${hi} in ${whereAt(rows, hi)}.`}`;
}
