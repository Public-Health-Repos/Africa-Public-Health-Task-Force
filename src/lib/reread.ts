/**
 * What the nightly check says about the figures it read a second time from WHO, taken from its own record
 * (src/data/generated/review.json, written by scripts/review-sources.mjs). One night covers a sixth of the
 * measures, so a page that quotes the number of figures also has to say how many measures that was.
 */
import { daysBetween, fmtDate } from './format.ts';

interface Check { level: string; title: string; detail: string; fullAt?: string }
export interface Reread { /** "8,755" */ figures: string; measures: number; of: number; /** "six" */ days: string; /** "last night", or "on 21 Dec 2026" once that is no longer true. */ when: string; /** Were they compared to the last digit? Until 24 December 2026 the check allowed for our own rounding. */ exact: boolean }

/** Null when no figures were read again, when some did not match, or when the record does not say how many measures. */
export function rereadOf(review: { checks: Check[]; checkedAt: string; fullCheckedAt?: string }, now: string | Date): Reread | null {
  const c = review.checks.find((x) => x.level === 'ok' && /^[\d,]+ figures read again\b/.test(x.title));
  const share = c?.detail.match(/(\d+) of (\d+) \w+/), days = c?.detail.match(/every (\w+) (?:days|nights)/);
  if (!c || !share || !days) return null;
  const at = c.fullAt ?? review.fullCheckedAt ?? review.checkedAt;
  return { figures: c.title.match(/^[\d,]+/)![0], measures: +share[1], of: +share[2], days: days[1], when: +new Date(now) - +new Date(at) < 2 * 86_400_000 && daysBetween(at, now) >= 0 ? 'last night' : `on ${fmtDate(at)}`, exact: /last digit/.test(c.title) };
}
