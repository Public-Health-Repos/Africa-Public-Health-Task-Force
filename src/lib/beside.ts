/**
 * A country and up to three of its neighbours on five key measures, ready to draw.
 * Who counts as a neighbour is in neighbours.ts, and the borders are in borders.ts.
 */
import { countries, demo, byIso, type Indicator } from './data';
import { besideOf, type Beside } from './neighbours.ts';
import { neighbours } from './borders.ts';
import { standingOf, type Standing } from './standing';
import { theName, capital, inWords } from './format';
import { listed } from './spoken.ts';

const people = (iso: string) => demo('population', iso)?.value ?? 0;
const land = Object.fromEntries(countries.map((c) => [c.iso3, [...neighbours(c.iso3)]]));
export const landNeighbours = (iso: string): string[] => (land[iso] ?? []).slice().sort((a, b) => byIso.get(a)!.name.localeCompare(byIso.get(b)!.name));
export const besideIso = (iso: string): Beside => besideOf(iso, land, countries, people);

/** One measure of each big question: children, mothers, vaccines, an infection and chronic disease. */
export const BESIDE = ['under5_mortality', 'maternal_mortality', 'dtp3', 'tb_incidence', 'ncd_premature'];
export interface Panel {
  key: string;
  ind: Indicator;
  rows: { iso: string; s: Standing }[];
  /** The right end of the scale. The left end is always 0. */
  max: number;
  median: number;
  years: string;
}
export function panelsOf(isos: string[]): Panel[] {
  return BESIDE.map((key) => {
    const rows = isos.map((iso) => ({ iso, s: standingOf(key, iso) }));
    const { ind, median } = rows[0].s;
    const max = ind.unit.startsWith('%') && ind.dir === 'better' ? 100 : Math.max(median, ...rows.flatMap(({ s }) => [s.mine?.value ?? 0, s.mine?.hi ?? 0])) * 1.02;
    const ys = rows.flatMap(({ s }) => (s.mine ? [s.mine.year] : []));
    const [a, b] = [Math.min(...ys), Math.max(...ys)];
    return { key, ind, rows, max, median, years: a === b ? String(a) : `${a} to ${b}` };
  });
}

/** Who stands beside the country, and why these: the words before and after their names, so that a page can make the names links. */
export function besideParts(iso: string): { before: string; isos: string[]; after: string } {
  const c = byIso.get(iso)!;
  const { isos, by, total } = besideIso(iso);
  if (by === 'near') return { before: `${capital(theName(c.name))} has no land border. `, isos, after: ` are the nearest countries in ${c.region} Africa, measured between the main cities.` };
  if (total === 1) return { before: '', isos, after: ' is the only African country on its border.' };
  if (total <= 3) return { before: '', isos, after: ' are the African countries on its border.' };
  return { before: '', isos, after: ` have the most people of the ${inWords(total)} African countries on its border.` };
}
/** The same as one sentence. */
export function besideWords(iso: string): string {
  const { before, isos, after } = besideParts(iso);
  return `${before}${capital(listed(isos.map((x) => theName(byIso.get(x)!.name))))}${after}`;
}
