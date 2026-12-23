/**
 * The capital of each country, and what its areas are called. No data in here, so the tests can
 * run it (tests/gazetteer.test.mjs).
 */

/**
 * countries.json keeps one city for each country: the one its rain figures are for. In three countries
 * that city is not the capital, so it must not be called one.
 *   Burundi          Gitega became the political capital in January 2019
 *   Côte d'Ivoire    Yamoussoukro has been the official capital since 1983
 *   Equatorial Guinea a decree of January 2026 moves the capital from Malabo to Ciudad de la Paz
 */
const ELSEWHERE: Record<string, { capital: string; city: string }> = {
  BDI: { capital: 'Gitega', city: 'the largest city' },
  CIV: { capital: 'Yamoussoukro', city: 'the largest city' },
  GNQ: { capital: 'Ciudad de la Paz', city: 'the capital until January 2026' },
};
/** The capital, and what to call the city in our data when that is another one. */
export const capitalOf = (c: { iso3: string; city: string }): { name: string; city?: string } =>
  (ELSEWHERE[c.iso3] ? { name: ELSEWHERE[c.iso3].capital, city: ELSEWHERE[c.iso3].city } : { name: c.city });

/** "Province" → "province", "Préfecture" → "prefecture", "Municipality|Governarate" → "municipality". */
const clean = (type: string): string => type.split('|')[0].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const plural = (w: string): string => (/y$/.test(w) ? `${w.slice(0, -1)}ies` : `${w}s`);

export interface AreaWords {
  /** What most of the areas are called: "province". */
  one: string;
  /** "10 provinces" when all are of one kind, "13 areas" when a few are called something else. */
  all: string;
}
export function areaWords(types: string[]): AreaWords {
  const n = new Map<string, number>();
  for (const t of types.map(clean)) n.set(t, (n.get(t) ?? 0) + 1);
  const one = [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'area';
  return { one, all: `${types.length} ${types.length === 1 ? (n.size > 1 ? 'area' : one) : plural(n.size > 1 ? 'area' : one)}` };
}

/** Surveys older than this say little about today, and the atlas does not show them. */
export const SURVEY_FROM = 2010;
/** Results below national level are promised only when a survey is recent enough to be shown. */
export const hasSurvey = (surveys: Record<string, { year: number }> | undefined): boolean => Object.values(surveys ?? {}).some((s) => s.year >= SURVEY_FROM);
