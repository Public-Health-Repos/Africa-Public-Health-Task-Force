/**
 * A country and up to three of its neighbours on five key measures, ready to draw.
 * Who counts as a neighbour is in neighbours.ts and src/data/neighbours.json.
 */
import borders from '../data/neighbours.json';
import { countries, demo, byIso, type Indicator } from './data';
import { besideOf, type Beside } from './neighbours.ts';
import { standingOf, type Standing } from './standing';
import { theName, inWords } from './format';
import { listed } from './spoken.ts';

const people = (iso: string) => demo('population', iso)?.value ?? 0;
const land = borders.land as Record<string, string[]>;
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

/** Who stands beside the country, and why these. */
export function besideWords(iso: string): string {
  const c = byIso.get(iso)!;
  const { isos, by, total } = besideIso(iso);
  const names = listed(isos.map((x) => theName(byIso.get(x)!.name)));
  const me = theName(c.name);
  const Me = me.charAt(0).toUpperCase() + me.slice(1);
  const Names = names.charAt(0).toUpperCase() + names.slice(1);
  if (by === 'near') return `${Me} has no land border. ${Names} are the nearest countries in ${c.region === 'North' ? 'North' : c.region} Africa, measured between the main cities.`;
  if (total === 1) return `${Names} is the only African country on its border.`;
  if (total <= 3) return `${Names} are the African countries on its border.`;
  return `${Names} have the most people of the ${inWords(total)} African countries on its border.`;
}
