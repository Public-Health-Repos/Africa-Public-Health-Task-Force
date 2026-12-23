/**
 * Finding a country by whatever name someone types: "ivory", "drc", "swaziland", "cote d’ivoire",
 * "lusaka". One matcher for every search box on the site. No data in here, so scripts can load it cheaply.
 */

/** Small letters, no accents, straight apostrophes, single spaces. */
export const norm = (s: string): string =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\u2018\u2019\u02bc`]/g, "'").toLowerCase().replace(/[-\s]+/g, ' ').trim();

export interface Named { name: string; iso?: string; iso3?: string; city?: string; aliases?: string[] }
/** Everything a country can be found by, ready to put in a `data-` attribute. */
export const countryText = (c: Named): string => norm([c.name, c.iso ?? c.iso3 ?? '', c.city ?? '', ...(c.aliases ?? [])].join(' | '));
/** Does what was typed fit this country? Every typed word has to start a word in one of its names. */
export function fits(typed: string, text: string): boolean {
  const q = norm(typed);
  if (!q) return true;
  const names = text.split(' | ');
  return names.some((n) => ` ${n}`.includes(` ${q}`)) || q.split(' ').every((w) => ` ${text}`.replace(/[|(']/g, ' ').includes(` ${w}`));
}
