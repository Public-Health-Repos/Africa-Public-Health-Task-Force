/**
 * WHO's outbreak notices as one country sees them: its own, those next door, and the outbreaks for which the notices give
 * enough totals to show how they grew. Shared by the country profiles, the bar "What about your country?" and the page of
 * notices, so that they say the same. The rules and the words are in yours.ts and counts.ts.
 */
import { byIso, noticesOf, outbreakEvents, signals } from './data';
import { neighbours } from './borders';
import { running, type Running } from './counts';
import { theName } from './format';
import { nextDoorLine, nextDoorParts, type Near, type Notice } from './yours.ts';

/** Every notice about a country, or with its name in the text, newest first. */
export function noticesAbout(iso: string): (Notice & { url: string })[] {
  const { own, regional, wider } = noticesOf(iso);
  return [
    ...own.map((e) => ({ disease: e.disease, date: e.latest.date, url: e.latest.url, scope: 'country' as const, over: e.over?.said })),
    ...regional.map((e) => ({ disease: e.disease, date: e.latest.date, url: e.latest.url, scope: 'region' as const })),
    ...wider.map((w) => ({ disease: w.disease, date: w.date, url: w.url, scope: 'world' as const })),
  ].sort((a, b) => b.date.localeCompare(a.date));
}
/** What WHO has written about in the countries that touch this one. Empty when there is nothing recent. */
const beside = (iso: string): Near[] => neighbours(iso).flatMap((n) => noticesAbout(n).map((x) => ({ ...x, name: theName(byIso.get(n)!.name) })));
export const nextDoor = (iso: string): string => nextDoorLine(beside(iso), signals.fetchedAt);
/** The same, a disease at a time, with WHO's latest notice about it. */
export const nextDoorLinks = (iso: string) => nextDoorParts(beside(iso), signals.fetchedAt);
/** Notices of the last 120 days that a reader in this country may want WHO's advice from: its own first, then those next door. Each disease once. */
export function adviceFor(iso: string): { disease: string; date: string; url: string }[] {
  const since = Date.parse(signals.fetchedAt) - 120 * 86_400_000, seen = new Set<string>();
  const advised = new Set(signals.items.filter((s) => s.advice).map((s) => s.url));
  return [...noticesAbout(iso), ...beside(iso)].flatMap((n) => {
    if (n.scope === 'world' || n.over || !n.url || !advised.has(n.url) || Date.parse(n.date) < since || seen.has(n.disease)) return [];
    seen.add(n.disease);
    return [{ disease: n.disease, date: n.date, url: n.url }];
  });
}

type Event = ReturnType<typeof outbreakEvents>[number];
/** The outbreaks that the page of notices draws, with the place of each one there. */
export const grown: { e: Event; r: Running; id: string }[] = outbreakEvents()
  .flatMap((e) => { const r = running(e); return r ? [{ e, r }] : []; })
  .map((x, i) => ({ ...x, id: i ? `counts-${i + 1}` : 'counts' }));
export const grownIn = (iso: string) => grown.filter((x) => x.r.of === iso);
