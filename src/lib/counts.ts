/**
 * How an outbreak grew, by the running totals in WHO's notices. No data in here, so tests can check the rules on
 * notices they make up themselves (tests/counts.test.mjs).
 */
import type { Count, OutbreakEvent } from './events.ts';
import { fmtDate, fmtNum, inSentence, theName } from './format.ts';

/** One total, with the notice that gave it. */
export interface Told extends Count { said: string; url: string }
/** What was added between one total and the next. */
export interface Step { from: string; to: string; days: number; cases: number; deaths: number; week: number }
export interface Running {
  /** The country the totals are about. */
  of: string;
  /** Oldest first. They never go down. */
  counts: Told[];
  steps: Step[];
  /** Notices of the same outbreak whose summary gave no total that we can use. */
  without: number;
}
/** With fewer totals than this there is no growth to show. */
export const ENOUGH = 4;
const days = (a: string, b: string): number => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

/**
 * The totals of one outbreak in one country, or nothing when there are fewer than four.
 *
 * A total can only stay or rise. If one is lower than the one before it, then WHO has corrected itself or software has
 * misread a sentence, and nobody can tell from here which number is wrong. So we keep the longest row that never falls.
 */
export function running(e: OutbreakEvent): Running | undefined {
  const all: Told[] = e.notices.flatMap((n) => (n.count ? [{ ...n.count, said: n.date, url: n.url }] : [])).sort((a, b) => a.at.localeCompare(b.at) || a.said.localeCompare(b.said));
  const places = new Map<string, number>();
  for (const c of all) if (c.of) places.set(c.of, (places.get(c.of) ?? 0) + 1);
  const of = [...places].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
  if (!of) return undefined;
  const same = all.filter((c) => !c.of || c.of === of);
  const best: { n: number; prev: number }[] = [];
  same.forEach((c, i) => {
    best[i] = { n: 1, prev: -1 };
    for (let j = 0; j < i; j++) if (same[j].at < c.at && same[j].cases <= c.cases && same[j].deaths <= c.deaths && best[j].n + 1 > best[i].n) best[i] = { n: best[j].n + 1, prev: j };
  });
  const counts: Told[] = [];
  for (let i = best.reduce((top, b, k) => (b.n >= (best[top]?.n ?? 0) ? k : top), 0); i >= 0 && same[i]; i = best[i].prev) counts.unshift(same[i]);
  if (counts.length < ENOUGH) return undefined;
  const steps = counts.slice(1).map((b, i): Step => {
    const a = counts[i], n = days(a.at, b.at);
    return { from: a.at, to: b.at, days: n, cases: b.cases - a.cases, deaths: b.deaths - a.deaths, week: ((b.cases - a.cases) / n) * 7 };
  });
  return { of, counts, steps, without: e.notices.length - counts.length };
}

/** A pace is only as exact as the days WHO chose for its totals: to the nearest ten from a hundred up. */
export const about = (week: number): string => fmtNum(week >= 100 ? Math.round(week / 10) * 10 : Math.round(week));
/** "2 and 15 Dec 2026", "28 Dec 2026 and 9 Jan 2027". */
export function between(a: string, b: string): string {
  const [x, y] = [fmtDate(a), fmtDate(b)];
  const [dx, mx, yx] = x.split(' '), [, my, yy] = y.split(' ');
  return `${yx !== yy ? x : mx !== my ? `${dx} ${mx}` : dx} and ${y}`;
}

/** The total itself, in two sentences. */
export function sayCount(c: Count, country: string, disease = ''): string {
  return `By ${fmtDate(c.at)} WHO had counted ${fmtNum(c.cases)} confirmed ${c.cases === 1 ? 'case' : 'cases'}${disease && ` of ${inSentence(disease)}`} in ${theName(country)}. ${c.deaths === 0 ? 'None of these people had died.' : c.deaths === 1 ? 'One of these people had died.' : `${fmtNum(c.deaths)} of these people had died.`}`;
}
/** How fast it grows now, and when it grew fastest. */
export function sayPace(r: Running): string {
  const now = r.steps.at(-1)!;
  const top = r.steps.reduce((a, b) => (b.week > a.week ? b : a));
  const first = now.cases === 0 ? `Between ${between(now.from, now.to)} no confirmed case was added.` : `Between ${between(now.from, now.to)} the count grew by about ${about(now.week)} confirmed cases a week.`;
  if (about(top.week) === about(now.week)) return now.cases === 0 ? first : `${first} That is about as fast as it has ever grown.`;
  return `${first} It grew fastest between ${between(top.from, top.to)}: about ${about(top.week)} a week.`;
}
/** Of every 100 confirmed cases, how many have died so far. */
export const diedInHundred = (c: Count): number => Math.round((c.deaths / c.cases) * 100);
