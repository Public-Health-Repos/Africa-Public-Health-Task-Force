/**
 * How old is what the reader sees, in plain words. Pure functions, shared by the pages, the
 * browser and the tests (tests/ages.test.mjs).
 */
const DAY = 86_400_000;
/** The sources are read twice a day. From this many days on, the bar at the top of every page says that something is wrong. */
export const LATE_AFTER_DAYS = 3;
/** Whole days since a moment, for a reader whose clock says `now`. */
export const daysSince = (iso: string, now = Date.now()): number => Math.floor((now - Date.parse(iso)) / DAY);
/** "3 December 2026". Dates in the data are UTC, and are printed as such. */
export const longDate = (iso: string): string => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const day = (iso: string) => iso.slice(0, 10);
/** Days between two dates as a reader counts them: 17 December is six days before 23 December, whatever the hour. */
export const daysBetween = (from: string, to: string): number => Math.round((Date.parse(day(to)) - Date.parse(day(from))) / DAY);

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
  if (!since || !tried) return null;
  // Read and doubted on one day: the copy is not old, and still it is not what the source says now.
  const today = day(since) >= day(tried);
  if (today && kind !== 'held' && kind !== 'refused') return null;
  const copy = today ? 'so this is still the copy from before' : `so this is the copy from ${longDate(since)}`;
  const sent = `What ${who.replace(/^The /, 'the ')} sent on ${longDate(tried)}`;
  if (kind === 'held') return `${sent} differs from before more than we expect. It is being checked, ${copy}.`;
  if (kind === 'refused') return `${sent} cannot be right, ${copy}.`;
  return `${who.charAt(0).toUpperCase()}${who.slice(1)} did not answer on ${longDate(tried)}, ${copy}.`;
}

/**
 * Many measures stand under one date. This names the ones that are from an earlier copy: "One measure is from an earlier copy,
 * read on 20 December 2026: “Measles vaccine coverage (first dose)”." Empty when there is none. On paper nobody can look the names up, so
 * up to six are named.
 */
export function olderAmong(old: { name: string; read: string }[], most = 6): string {
  const days = [...new Set(old.map((m) => day(m.read)))].sort();
  if (!old.length) return '';
  const copy = days.length === 1 ? `an earlier copy, read on ${longDate(days[0])}` : `earlier copies, the oldest read on ${longDate(days[0])}`;
  return `${old.length === 1 ? 'One measure is' : `${old.length} measures are`} from ${copy}${old.length <= most ? `: ${old.map((m) => `“${m.name}”`).join(', ').replace(/, (?=“[^”]*”$)/, ' and ')}.` : '. The page “Today’s data check” names them.'}`;
}

/**
 * A forecast grows old even when nothing is wrong. `from` is its first day and it covers `days` days.
 *   'new'   made today or yesterday
 *   'made'  some of its days are over: say when it was made
 *   'over'  its last day has passed: it says nothing about the days to come
 */
export function forecastAge(from: string, today: string, days = 7): 'new' | 'made' | 'over' {
  const old = daysBetween(from, today);
  return old >= days ? 'over' : old >= 2 ? 'made' : 'new';
}
/** The days a forecast is for: "23 to 29 December 2026", "30 December 2026 to 5 January 2027". On paper "the next 7 days" means nothing. */
export function forecastDays(from: string, days = 7): string {
  const a = new Date(`${day(from)}T12:00:00Z`), b = new Date(a.getTime() + (days - 1) * DAY);
  const [d1, m1, y1] = longDate(a.toISOString()).split(' '), [d2, m2, y2] = longDate(b.toISOString()).split(' ');
  return `${y1 !== y2 ? `${d1} ${m1} ${y1}` : m1 !== m2 ? `${d1} ${m1}` : d1} to ${d2} ${m2} ${y2}`;
}
export const forecastLine = (from: string, age: 'made' | 'over'): string =>
  age === 'over' ? `This forecast was made on ${longDate(from)}, and its last day has passed. We have no newer one yet.` : `This forecast was made on ${longDate(from)}. Some of its days are already over.`;
