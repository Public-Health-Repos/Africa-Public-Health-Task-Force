/**
 * One measure as the data explorer reads it: the figures as WHO publishes them, and what a reader has to know before
 * comparing them. Served as /data/<key>.json, and used for the first view when the page is built.
 */
import { gaps, indicators, newMethod, notRated, sourceStatus } from './data';
import { whyOlder } from './ages.ts';
import { whoPage } from './dictionary.ts';
import { limitFields } from './signs.ts';
import type { Measure } from './explore.ts';

export function measureFile(key: string): Measure {
  // `api` is the address these figures are read from, and `whoPage` WHO's own page about the measure.
  const { source, sourceUrl, ...ind } = indicators[key];
  // A year from which the figures cannot be compared with earlier ones, and why.
  const method = newMethod(key);
  // Figures that are only a limit: atMost [100] means that 100 stands for "fewer than 100".
  const limits = limitFields(key, Object.values(ind.series).flatMap((s) => s.map(([, v]) => v)));
  // Why these figures are older than the rest, when WHO did not answer or sent something that is still being checked.
  const older = whyOlder(sourceStatus.indicators?.carried?.[key] ?? {});
  // Countries for which the World Bank gives a very different figure for the same year.
  const bank = gaps.filter((g) => g.key === key);
  return { ...ind, whoPage: whoPage(key) ?? sourceUrl, ...(bank.length && { bank }), ...(method && { newMethod: method }), ...(notRated.has(key) && { rated: false }), ...(older && { older }), ...limits };
}
