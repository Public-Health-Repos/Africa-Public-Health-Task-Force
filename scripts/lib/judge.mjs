/**
 * How each source is judged: the comparison and the decision (gate.mjs) put together. The
 * refresh (scripts/fetch-data.mjs) and the fault drill (drill.mjs) both call these, so the
 * drill tests what really runs.
 *
 * `c` is what the judge may know besides the two copies:
 *   today     '2026-12-23'
 *   held      what we wrote down about this source when its last version was held
 *   approved  versions that a person has looked at, from src/data/review-acknowledged.json
 *   people    population by country, to spot a count that is larger than the country
 *   name      turns a country code into a name
 */
import { compareIndicator, compareNotices, compareRain, compareReadiness, compareSeries, compareSurveys, decide, mergeNotices, versionOf, versionOfNotices, versionOfRain } from './gate.mjs';

const settle = (verdict, version, c) => decide(verdict, version, c.held, c.today, c.approved);

/** One measure from WHO, with the figures for women and men and WHO's ranges. */
export const judgeIndicator = (prev, next, c = {}) => settle(compareIndicator(prev, next, c), versionOf(next), c);

/** The emergency readiness scores. */
export const judgeReadiness = (prev, next, c = {}) => settle(compareReadiness(prev, next, c), next.countries, c);

/** One measure from the World Bank. */
export const judgeMeasure = (prev, next, c = {}) => settle(compareSeries(prev?.series, next.series, { ...c, unit: next.unit, key: next.key, people: null }), next.series, c);

/** The rain in one city of each country. `cities` is how many there must be. */
export const judgeRain = (prev, next, c = {}) => settle(compareRain(prev, next, c.cities, c.today, c.held), versionOfRain(prev, next), c);

/** One country's survey results. `rules` is false when we read the surveys in a new way since the old copy. */
export const judgeSurveys = (prev, next, c = {}) => settle(compareSurveys(prev, next, c), next.measures, c);

/**
 * The outbreak notices. Besides the decision this gives the list to publish. Only a refused
 * list is not published at all, and it is refused only when it holds no notice about Africa.
 */
export function judgeNotices(prev, next, c = {}) {
  const now = Date.parse(`${c.today}T12:00:00Z`);
  const verdict = settle(compareNotices(prev, next, now), versionOfNotices(prev, next, c.today), c);
  return { ...verdict, list: verdict.action === 'refuse' ? null : mergeNotices(prev, next, c.today, { keep: verdict.action === 'hold' }) };
}
