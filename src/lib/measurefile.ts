/**
 * One measure as the data explorer reads it: the figures as WHO publishes them, and what a reader has to know before
 * comparing them. Served as /data/<key>.json, and used for the first view when the page is built.
 */
import { indicators, newMethod, notRated } from './data';
import { only } from './measures.ts';
import type { Measure } from './explore.ts';

export function measureFile(key: string): Measure {
  const { source, sourceUrl, api, ...ind } = indicators[key];
  // A year from which the figures cannot be compared with earlier ones, and why.
  const method = newMethod(key);
  return { ...ind, ...(method && { newMethod: method }), ...(notRated.has(key) && { rated: false }), ...only[key] };
}
