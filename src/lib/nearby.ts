/**
 * WHO's outbreak notices as one country sees them: its own, those next door, and the outbreaks for which the notices give
 * enough totals to show how they grew. Shared by the country profiles, the bar "What about your country?" and the page of
 * notices, so that they say the same. The rules and the words are in yours.ts and counts.ts.
 */
import { byIso, noticesOf, outbreakEvents, signals } from './data';
import { neighbours } from './borders';
import { running, type Running } from './counts';
import { theName } from './format';
import { nextDoorLine, type Notice } from './yours.ts';

/** Every notice about a country, or with its name in the text, newest first. */
export function noticesAbout(iso: string): Notice[] {
  const { own, regional, wider } = noticesOf(iso);
  return [
    ...own.map((e) => ({ disease: e.disease, date: e.latest.date, scope: 'country' as const, over: e.over?.said })),
    ...regional.map((e) => ({ disease: e.disease, date: e.latest.date, scope: 'region' as const })),
    ...wider.map((w) => ({ disease: w.disease, date: w.date, scope: 'world' as const })),
  ].sort((a, b) => b.date.localeCompare(a.date));
}
/** What WHO has written about in the countries that touch this one. Empty when there is nothing recent. */
export const nextDoor = (iso: string): string =>
  nextDoorLine(neighbours(iso).flatMap((n) => noticesAbout(n).map((x) => ({ ...x, name: theName(byIso.get(n)!.name) }))), signals.fetchedAt);

type Event = ReturnType<typeof outbreakEvents>[number];
/** The outbreaks that the page of notices draws, with the place of each one there. */
export const grown: { e: Event; r: Running; id: string }[] = outbreakEvents()
  .flatMap((e) => { const r = running(e); return r ? [{ e, r }] : []; })
  .map((x, i) => ({ ...x, id: i ? `counts-${i + 1}` : 'counts' }));
export const grownIn = (iso: string) => grown.filter((x) => x.r.of === iso);
