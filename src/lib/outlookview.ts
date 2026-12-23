/**
 * What the Road to 2030 page says and draws for one country and one goal.
 * The page uses it when the site is built, and the browser uses the same code when
 * a reader picks another country, so the two can never tell different stories.
 */
import type { ChartSpec } from './linechart.ts';
import { outlook, chance, reached, yearlyCut, gapOf, whatIf, recentCuts, precedent, type Outlook, type Aim, type Slim } from './forecast.ts';
import { aimFor, peopleOf, verdict, type OutlookMeasure } from './aims.ts';
import { quantile, median } from './stats.ts';
import { theName, capital, possessive } from './format.ts';

export interface Place { iso: string; name: string; births: number; population: number }
export type Goal = OutlookMeasure & { label: string; unit: string };
export interface Data { model: Slim; series: Record<string, [number, number][]>; /** The latest figure of a country for which WHO gives only a limit. */ limits?: Record<string, [number, number]>; range: Record<string, [number, number, number][]>; jumps: Record<string, [number, number]>; track: { n: number; typicalMiss: number; caught: number; ratio: number } }

export interface View {
  goal: Goal; place: Place; who: string;
  o: Outlook; aim: Aim; p: number; met: boolean; years: number;
  /** Total and yearly shrink of the gap needed to reach the goal by 2030. */
  need: number; needPace: number;
  own: number; africa: number; fast: number;
  /** Highest and lowest pace the slider offers, in percent a year. */
  paceMin: number; paceMax: number;
  best: { iso: string; from: number; to: number; cut: number }[]; did: number; of: number;
  jump?: [number, number];
}

const BACK = 5;
export const isPct = (g: Goal) => g.unit.startsWith('%') || g.scale === 'logit';
export const fmtV = (g: Goal, v: number): string => `${v.toLocaleString('en-GB', { minimumFractionDigits: g.decimals, maximumFractionDigits: g.decimals })}${isPct(g) ? '%' : ''}`;
export const pc = (v: number): string => { const x = Math.abs(v * 100); return `${x.toFixed(x < 10 ? 1 : 0).replace(/\.0$/, '')}%`; };
const round2 = (v: number): number => Number(v.toPrecision(2));

export function viewOf(goal: Goal, place: Place, d: Data): View | null {
  const o = outlook(d.model, place.iso);
  const aim = aimFor(goal, d.series[place.iso]);
  if (!o || !aim) return null;
  const years = o.years.length;
  const now = o.base.value;
  const cuts = recentCuts(d.series, goal.scale, BACK);
  const need = 1 - gapOf(goal.scale, aim.value) / gapOf(goal.scale, now);
  const needPace = yearlyCut(goal.scale, now, aim.value, years);
  const own = cuts.find((c) => c.iso === place.iso)?.cut ?? NaN;
  const africa = median(cuts.map((c) => c.cut));
  const fast = quantile(cuts.map((c) => c.cut), 0.9);
  const all = precedent(d.series, goal.scale, -Infinity, years);
  const tops = [needPace, own, africa, fast].filter(Number.isFinite);
  return {
    goal, place, who: theName(place.name), o, aim, p: chance(o, aim), met: reached(aim, now), years, need, needPace, own, africa, fast,
    paceMin: Math.max(-40, Math.min(0, Math.floor(Math.min(own || 0, africa) * 100))), paceMax: Math.ceil(Math.max(10, ...tops.map((v) => v * 100 * 1.2))),
    best: all.countries, did: all.countries.filter((c) => c.cut >= need).length, of: all.of, jump: d.jumps[place.iso],
  };
}

export interface Look { /** What-if pace to draw, or null. */ pace?: number | null; /** Start at the first year on record instead of close up. */ full?: boolean; /** Simulated futures are on the chart. */ playing?: boolean }
/** The chart. Close up, it shows as many past years as there are years to go, so the future has room. */
export function chartOf(v: View, d: Data, { pace = null, full = false, playing = false }: Look = {}): ChartSpec {
  const { goal, o, place } = v;
  const past = d.series[place.iso];
  const range = new Map((d.range[place.iso] ?? []).map(([y, lo, hi]) => [y, [lo, hi] as const]));
  const last = o.base.year;
  const x: number[] = [];
  const first = Math.min(...past.map(([y]) => y));
  for (let y = full ? first : Math.max(first, last - v.years - 1); y <= last + v.years; y++) x.push(y);
  const at = new Map(past);
  const ahead = (list: number[]) => x.map((y) => (y < last ? null : y === last ? o.base.value : list[y - last - 1]));
  const who = capital(v.who);
  const spec: ChartSpec = {
    x, xFmt: 'year', decimals: goal.decimals, height: [290, 440], yMax: goal.scale === 'logit' ? 100 : undefined, yLabel: goal.label, xLabel: undefined,
    ahead: { x: last, label: playing ? 'Simulated futures' : 'Projected' },
    target: { y: v.aim.value, label: `Goal: ${fmtV(goal, v.aim.value)}${v.aim.type === 'min' ? ' or more' : ' or less'}` },
    bands: [
      ...(range.size > 1 ? [{ name: 'WHO’s range', slot: 'muted' as const, tone: 'narrow' as const, lo: x.map((y) => range.get(y)?.[0] ?? null), hi: x.map((y) => range.get(y)?.[1] ?? null) }] : []),
      { name: '8 in 10 futures', slot: 1, tone: 'wide', lo: ahead(o.low80), hi: ahead(o.high80) },
      { name: '5 in 10 futures', slot: 1, tone: 'narrow', lo: ahead(o.low50), hi: ahead(o.high50) },
    ],
    series: [
      { name: who, slot: 1, values: x.map((y) => at.get(y) ?? null) },
      { name: 'Middle path', slot: 1, dashed: true, values: ahead(o.middle), endLabel: fmtV(goal, o.middle.at(-1)!) },
    ],
  };
  if (pace != null) {
    const line = whatIf(goal.scale, o.base.value, pace, v.years);
    spec.series.push({ name: `If the gap closes ${pc(pace)} a year`, slot: 2, values: ahead(line), endLabel: fmtV(goal, line.at(-1)!) });
    if (goal.scale === 'log') spec.series.at(-1)!.name = pace >= 0 ? `Falling ${pc(pace)} a year` : `Rising ${pc(pace)} a year`;
  }
  return spec;
}

const moves = (cut: number) => (cut >= 0 ? `fell ${pc(cut)} a year` : `rose ${pc(cut)} a year`);

/** What the goal is, and what it means for this country. */
export const goalText = (v: View): string => `${v.goal.goal.charAt(0).toLowerCase()}${v.goal.goal.slice(1)}.${v.goal.aim.type === 'cut' ? ` For ${v.who} that means ${fmtV(v.goal, v.aim.value)} or less.` : ''}`;
/** What it would take. */
export function needText(v: View): string {
  const recent = Number.isFinite(v.own) ? ` Over the last ${BACK} years it ${moves(v.own)}.` : '';
  if (v.met) return `${capital(v.who)} is already there. The task now is to stay there.${recent}`;
  return `To reach the goal, ${v.goal.gap} has to fall ${pc(v.needPace)} every year until 2030.${recent}`;
}
/** What happens at a pace: the 2030 figure against the goal, and what the difference means in people. */
export function paceFacts(v: View, pace: number): { label: string; value: string; note: string; good?: boolean }[] {
  const { goal, o, aim } = v;
  const end = whatIf(goal.scale, o.base.value, pace, v.years).at(-1)!;
  const off = Math.abs(end - aim.value);
  const ok = reached(aim, end) || off < 0.5 * 10 ** -goal.decimals;
  const out: ReturnType<typeof paceFacts> = [{ label: 'In 2030', value: fmtV(goal, end), note: ok ? 'Goal reached' : `${fmtV(goal, off).replace('%', ' points')} ${aim.type === 'max' ? 'above' : 'short of'} the goal`, good: ok }];
  if (goal.people) {
    const at = (x: number) => peopleOf(goal, x, v.place.births, v.place.population);
    const fewer = at(o.base.value) - at(end);
    if (Number.isFinite(fewer) && Math.abs(fewer) >= 1) out.push({ label: 'In that year alone', value: `About ${round2(Math.abs(fewer)).toLocaleString('en-GB')} ${fewer > 0 ? 'fewer' : 'more'}`, note: `${goal.people.noun} than at today’s level` });
  }
  return out;
}
export const jumpText = (v: View): string | null =>
  v.jump ? `The ${v.o.base.year} figure moved unusually far, from ${fmtV(v.goal, v.jump[0])} to ${fmtV(v.goal, v.jump[1])}, and the projection starts from it.` : null;
/** Has anyone done it? */
export function precedentText(v: View): string {
  const yrs = `${v.years} years`;
  if (v.met) return `${capital(v.who)} already meets the goal. These are the largest falls any African country has made in ${yrs} since 2000.`;
  const need = `${capital(v.goal.gap)} has to fall by ${pc(v.need)} in ${yrs}.`;
  if (v.did === 0) return `${need} No African country has done that since 2000.`;
  return `${need} ${v.did === 1 ? `One of ${v.of} African countries has` : `${v.did} of ${v.of} African countries have`} done that since 2000.`;
}
export const chanceLine = (v: View) => verdict(v.who, v.met, v.p);
/** What past tests say about this measure. */
export const trackText = (g: Goal, t: Data['track'], years: number): string =>
  `We made this forecast ${t.n.toLocaleString('en-GB')} times on past years, ${years} years ahead, and compared it with what happened. The range held ${Math.round(t.caught * 100)} times in 100. The typical miss was ${missText(g, t.typicalMiss)}.`;
export const missText = (g: Goal, v: number): string => {
  const x = v.toLocaleString('en-GB', { maximumSignificantDigits: 2 });
  return isPct(g) ? `${x} percentage ${x === '1' ? 'point' : 'points'}` : `${x} ${g.unit.replace(/ population( at risk)?$/, ' people$1')}`;
};
/** Against the simplest rule of all: nothing changes. */
export const betterText = (t: Data['track']): string =>
  t.ratio > 0.98 ? 'Its middle path has been no closer than simply assuming nothing changes, so lean on the range, not the line.' : `Its middle path missed by ${Math.round((1 - t.ratio) * 100)}% less than simply assuming nothing changes.`;
export { possessive };
