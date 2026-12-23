/**
 * How old is what the reader sees, in plain words. Pure functions, shared by the pages, the
 * browser and the tests (tests/ages.test.mjs).
 */
const DAY = 86_400_000;
/** "3 December 2026". Dates in the data are UTC, and are printed as such. */
export const longDate = (iso: string): string => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const day = (iso: string) => iso.slice(0, 10);

/**
 * A copy that is older than the rest: what happened, and from when it is.
 *   since  the day our copy was read
 *   tried  the last day we asked for a newer one
 *   kind   'no-answer' | 'held' | 'refused', from src/data/generated/status.json
 *   who    the publisher, as at the start of a sentence: "WHO", "The World Bank"
 * Null when the copy is as new as it can be.
 */
export interface Older { since?: string; tried?: string; kind?: string }
export function whyOlder({ since, tried, kind }: Older, who = 'WHO'): string | null {
  if (!since || !tried || day(since) >= day(tried)) return null;
  const copy = `so this is the copy from ${longDate(since)}`;
  const sent = `What ${who.replace(/^The /, 'the ')} sent on ${longDate(tried)}`;
  if (kind === 'held') return `${sent} differs from before more than we expect and is being checked, ${copy}.`;
  if (kind === 'refused') return `${sent} cannot be right, ${copy}.`;
  return `${who.charAt(0).toUpperCase()}${who.slice(1)} did not answer on ${longDate(tried)}, ${copy}.`;
}

/**
 * A forecast grows old even when nothing is wrong. `from` is its first day and it covers `days` days.
 *   'new'   made today or yesterday
 *   'made'  some of its days are over: say when it was made
 *   'over'  its last day has passed: it says nothing about the days to come
 */
export function forecastAge(from: string, today: string, days = 7): 'new' | 'made' | 'over' {
  const old = Math.round((Date.parse(day(today)) - Date.parse(day(from))) / DAY);
  return old >= days ? 'over' : old >= 2 ? 'made' : 'new';
}
export const forecastLine = (from: string, age: 'made' | 'over'): string =>
  age === 'over' ? `This forecast was made on ${longDate(from)}, and its last day has passed. We have no newer one yet.` : `This forecast was made on ${longDate(from)}. Some of its days are already over.`;
