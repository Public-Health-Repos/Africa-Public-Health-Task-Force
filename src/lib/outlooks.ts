/**
 * Every projection on the site, worked out once when the site is built.
 * The Road to 2030 page, its data files, the methods page and the country profiles
 * all read from here, so they always show the same chance for the same country.
 */
import { indicators, countries, demo } from './data';
import { fit, slim, outlook, chance, reached, jump, reliability, type Model, type Outlook, type Aim, type Slim } from './forecast';
import { outlookMeasures, aimFor, exactOnly, onlyLimit, whyNone, type Gap, type OutlookMeasure } from './aims';

/** Every country's figures, without those that are only a limit, such as "0.1 or less". */
const exact = new Map(outlookMeasures.map((m) => [m.key, exactOnly(m, indicators[m.key].series)]));

export interface Fitted { m: OutlookMeasure; label: string; unit: string; model: Model; light: Slim }
export const fitted: Fitted[] = outlookMeasures.map((m) => {
  const ind = indicators[m.key];
  const model = fit(exact.get(m.key)!, m.scale);
  return { m, label: ind.label, unit: ind.unit, model, light: slim(model) };
});
export const fittedBy = new Map(fitted.map((f) => [f.m.key, f]));

export interface Cell { o: Outlook; aim: Aim; p: number; met: boolean }
/** One country and one measure: the outlook, what it is aiming for and the chance, or null where a figure is missing. */
export function cell(key: string, iso: string): Cell | null {
  const f = fittedBy.get(key)!;
  const o = outlook(f.light, iso);
  const aim = aimFor(f.m, exact.get(key)![iso]);
  return o && aim ? { o, aim, p: chance(o, aim), met: reached(aim, o.base.value) } : null;
}
/** Chances for every country and measure. */
export const chances: Record<string, Record<string, Cell | null>> = Object.fromEntries(
  countries.map((c) => [c.iso3, Object.fromEntries(fitted.map((f) => [f.m.key, cell(f.m.key, c.iso3)]))]),
);
/** Why a country and a measure have no projection. Only asked where `chances` holds null. */
export const gapOfCell = (key: string, iso: string): Gap => whyNone(fittedBy.get(key)!.m, indicators[key].series[iso]);
/** A chance in words needs an edge: likely from 65 in 100, unlikely below 35. Used wherever countries are counted. */
export const tone = (p: number): 'likely' | 'mid' | 'low' => (p >= 0.65 ? 'likely' : p >= 0.35 ? 'mid' : 'low');
export interface Tally {
  /** Countries that are likely to meet the goal in 2030, could go either way, are unlikely to, or cannot be said. */
  likely: number; mid: number; low: number; none: number;
  /** Of the likely ones, those whose figure meets it today. The others would be new. */
  there: number;
  /** Countries that meet it today but are not likely to in 2030. */
  unsafe: number;
}
export function tally(key: string): Tally {
  const n: Tally = { likely: 0, mid: 0, low: 0, none: 0, there: 0, unsafe: 0 };
  for (const c of countries) {
    const x = chances[c.iso3][key];
    n[x ? tone(x.p) : 'none']++;
    if (x?.met) n[tone(x.p) === 'likely' ? 'there' : 'unsafe']++;
  }
  return n;
}
/** Never "9 likely" alone: most of them are there already. "9 likely, all there today", "16 likely: 9 there today, 7 new". */
export function sayLikely({ likely, there }: Pick<Tally, 'likely' | 'there'>): string {
  if (!likely) return 'none likely';
  if (there === likely) return `${likely} likely, ${likely === 1 ? 'there' : 'all there'} today`;
  return there ? `${likely} likely: ${there} there today, ${likely - there} new` : `${likely} likely, ${likely === 1 ? 'new' : 'all new'}`;
}
/** Births a year: the birth rate per 1,000 people times the population. */
export const birthsOf = (iso: string): number => ((demo('birth_rate', iso)?.value ?? NaN) / 1000) * (demo('population', iso)?.value ?? NaN);

/** Stated chances against what happened, over every measure. */
export const allTests = reliability(fitted.flatMap((f) => f.model.track.stated), fitted.flatMap((f) => f.model.track.happened));

/** What the Road to 2030 page loads for one measure. */
export function payload(f: Fitted) {
  const ind = indicators[f.m.key];
  const jumps = Object.fromEntries(countries.flatMap((c) => { const j = jump(f.model, c.iso3); return j ? [[c.iso3, [j.before, j.now]]] : []; }));
  const limits = Object.fromEntries(Object.entries(ind.series).flatMap(([iso, s]) => { const x = s.findLast(([, v]) => onlyLimit(f.m, v)); return x && !chances[iso]?.[f.m.key] ? [[iso, x]] : []; }));
  return { key: f.m.key, model: f.light, series: exact.get(f.m.key)!, limits, range: ind.range ?? {}, jumps, track: { n: f.model.track.n, typicalMiss: f.model.track.typicalMiss, caught: f.model.track.caught, ratio: f.model.track.ratio } };
}
export type Payload = ReturnType<typeof payload>;
