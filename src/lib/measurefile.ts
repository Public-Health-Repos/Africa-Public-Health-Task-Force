/**
 * One measure as the data explorer reads it: the figures as WHO publishes them, and what a reader has to know before
 * comparing them. Served as /data/<key>.json, and used for the first view when the page is built.
 */
import { ORIGIN } from './conditions.ts';
import { gaps, indicators, newMethod, notRated, sourceStatus } from './data';
import { whyOlder } from './ages.ts';
import { whoPage } from './dictionary.ts';
import type { Measure } from './explore.ts';

/**
 * `from`: the figures as the pages use them, or `published` for the file itself: every digit as WHO gives it, with its
 * signs and remarks beside them. A reader's browser turns the second into the first with forPages (figures.ts).
 */
export function measureFile(key: string, from = indicators): Measure {
  // `api` is the address these figures are read from, and `whoPage` WHO's own page about the measure.
  const { source, sourceUrl, ...ind } = from[key];
  // A year from which the figures cannot be compared with earlier ones, and why.
  const method = newMethod(key);
  // Why these figures are older than the rest, when WHO did not answer or sent something that is still being checked.
  const older = whyOlder(sourceStatus.indicators?.carried?.[key] ?? {});
  // Countries for which the World Bank gives a very different figure for the same year.
  const bank = gaps.filter((g) => g.key === key);
  return { ...ind, kind: ORIGIN[key]?.file ?? ind.kind, whoPage: whoPage(key) ?? sourceUrl, ...(bank.length && { bank }), ...(method && { newMethod: method }), ...(notRated.has(key) && { rated: false, dir: 'neutral' as const }), ...(older && { older }) };
}
