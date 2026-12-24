/**
 * Every projection on the site, worked out once when the site is built.
 * The Road to 2030 page, its data files, the methods page and the country profiles
 * all read from here, so they always show the same chance for the same country.
 */
import { indicators, countries, demo } from './data';
import { fit, slim, outlook, chance, reached, jump, reliability, type Model, type Outlook, type Aim, type Slim } from './forecast';
import { outlookMeasures, goalInText, aimFor, exactOnly, onlyLimit, whyNone, lineAt, isLow, toneOf, type Gap, type OutlookMeasure } from './aims';
import { tooClose } from './judge';
import { levelOf } from './levels';
import { inWords } from './format';

/** Every country's figures, without those that are only a limit, such as "<0.1". */
const exact = new Map(outlookMeasures.map((m) => [m.key, exactOnly(m, indicators[m.key].series)]));

export interface Fitted { m: OutlookMeasure; label: string; unit: string; model: Model; light: Slim }
export const fitted: Fitted[] = outlookMeasures.map((m) => {
  const ind = indicators[m.key];
  const model = fit(exact.get(m.key)!, m.scale, { line: lineAt(m), low: isLow(m) });
  return { m, label: ind.label, unit: ind.unit, model, light: slim(model) };
});
export const fittedBy = new Map(fitted.map((f) => [f.m.key, f]));

export interface Cell { o: Outlook; aim: Aim; p: number; met: boolean; /** The figure is so near the goal that WHO's range allows both answers. */ close: boolean }
/** Is WHO's range for the latest figure too wide to say on which side of the goal the country stands? */
export function atLine(key: string, iso: string, year: number, value: number, line: number): boolean {
  const r = indicators[key].range?.[iso]?.find(([y]) => y === year);
  return !!r && tooClose({ value, lo: r[1], hi: r[2] }, line, levelOf(key));
}
/** One country and one measure: the outlook, what it is aiming for and the chance, or null where a figure is missing. */
export function cell(key: string, iso: string): Cell | null {
  const f = fittedBy.get(key)!;
  const o = outlook(f.light, iso);
  const aim = aimFor(f.m, exact.get(key)![iso]);
  return o && aim ? { o, aim, p: chance(o, aim), met: reached(aim, o.base.value), close: atLine(key, iso, o.base.year, o.base.value, aim.value) } : null;
}
/** Chances for every country and measure. */
export const chances: Record<string, Record<string, Cell | null>> = Object.fromEntries(
  countries.map((c) => [c.iso3, Object.fromEntries(fitted.map((f) => [f.m.key, cell(f.m.key, c.iso3)]))]),
);
/** Why a country and a measure have no projection. Only asked where `chances` holds null. */
export const gapOfCell = (key: string, iso: string): Gap => whyNone(fittedBy.get(key)!.m, indicators[key].series[iso], iso);
export const tone = toneOf;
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
/** How many past forecasts that is, and about how many separate checks they are worth. */
export const pastForecasts = fitted.reduce((n, f) => n + f.model.track.n, 0);
export const separateChecks = Math.round(fitted.reduce((n, f) => n + f.model.track.worth, 0) / 100) * 100;
/** At the real goals: how often a goal was reached when the method had called it likely. Only where that happened 30 times or more. */
export const likelyTests = fitted.flatMap((f) => {
  const { goalStated: s, goalHappened: h } = f.model.track;
  const at = s.flatMap((p, i) => (toneOf(p) === 'likely' ? [i] : []));
  const mean = (a: number[]) => at.reduce((t, i) => t + a[i], 0) / at.length;
  return at.length >= 30 ? [{ m: f.m, n: at.length, said: mean(s), happened: mean(h) }] : [];
});
/** The goals where a high chance came true clearly less often than it said. */
export const tooSure = likelyTests.filter((t) => t.said - t.happened > 0.05).sort((a, b) => b.said - b.happened - (a.said - a.happened));
export const tooSureText = (): string => (tooSure.length ? ` At ${tooSure.length === likelyTests.length ? 'the goals' : `${inWords(tooSure.length)} of the ${inWords(likelyTests.length)} goals`} that we could test this way, high chances came true less often than we said. ${tooSure.map((t) => `For ${goalInText(t.m)} it was ${Math.round(t.happened * 100)} times in 100 where we said ${Math.round(t.said * 100)}.`).join(' ')}` : '');

/** What the Road to 2030 page loads for one measure. */
export function payload(f: Fitted) {
  const ind = indicators[f.m.key];
  const jumps = Object.fromEntries(countries.flatMap((c) => { const j = jump(f.model, c.iso3); return j ? [[c.iso3, [j.before, j.now]]] : []; }));
  const limits = Object.fromEntries(Object.entries(ind.series).flatMap(([iso, s]) => { const x = s.findLast(([, v]) => onlyLimit(f.m, v)), last = s.at(-1)!; return x && !chances[iso]?.[f.m.key] ? [[iso, x === last ? [x] : [x, last]]] : []; }));
  return { key: f.m.key, model: f.light, series: exact.get(f.m.key)!, limits, range: ind.range ?? {}, level: levelOf(f.m.key), jumps, track: { n: f.model.track.n, typicalMiss: f.model.track.typicalMiss, caught: f.model.track.caught, ratio: f.model.track.ratio } };
}
export type Payload = ReturnType<typeof payload>;
