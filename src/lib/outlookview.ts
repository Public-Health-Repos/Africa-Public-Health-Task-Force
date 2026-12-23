/**
 * What the Road to 2030 page says and draws for one country and one goal.
 * The page uses it when the site is built, and the browser uses the same code when
 * a reader picks another country, so the two can never tell different stories.
 */
import type { ChartSpec } from './linechart.ts';
import { outlook, chance, reached, yearlyCut, gapOf, whatIf, recentCuts, precedent, weights, type Outlook, type Aim, type Slim } from './forecast.ts';
import { aimFor, peopleOf, verdict, type OutlookMeasure } from './aims.ts';
import { tooClose } from './judge.ts';
import { quantile, median } from './stats.ts';
import { theName, capital, possessive, soften } from './format.ts';

export interface Place { iso: string; name: string; births: number; population: number }
export type Goal = OutlookMeasure & { label: string; unit: string };
export interface Data { model: Slim; series: Record<string, [number, number][]>; /** The latest figure of a country for which WHO gives only a limit. */ limits?: Record<string, [number, number]>; range: Record<string, [number, number, number][]>; /** How sure WHO's range is meant to be: 80, 90 or 95. */ level: number; jumps: Record<string, [number, number]>; track: { n: number; typicalMiss: number; caught: number; ratio: number } }

export interface View {
  goal: Goal; place: Place; who: string;
  o: Outlook; aim: Aim; p: number; met: boolean; years: number;
  /** WHO's range for today, when it is too wide to say on which side of the goal the country stands. */
  close: [number, number] | null;
  /** WHO's range for today, where it gives one. */
  range: [number, number] | null;
  /** Total and yearly shrink of the gap needed to reach the goal by 2030. */
  need: number; needPace: number;
  own: number; africa: number; fast: number;
  /** The year those paces are measured from, and how much the country's own pace counts in the projection. */
  since: number; ownWeight: number;
  /** Highest and lowest pace the slider offers, in percent a year. */
  paceMin: number; paceMax: number;
  best: { iso: string; from: number; to: number; cut: number }[]; did: number; of: number;
  jump?: [number, number];
}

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
  const cuts = recentCuts(d.series, goal.scale);
  const range = d.range[place.iso]?.find(([y]) => y === o.base.year);
  const need = 1 - gapOf(goal.scale, aim.value) / gapOf(goal.scale, now);
  const needPace = yearlyCut(goal.scale, now, aim.value, years);
  const own = cuts.find((c) => c.iso === place.iso)?.cut ?? NaN;
  const africa = median(cuts.map((c) => c.cut));
  const fast = quantile(cuts.map((c) => c.cut), 0.9);
  const all = precedent(d.series, goal.scale, -Infinity, years);
  const tops = [needPace, own, africa, fast].filter(Number.isFinite);
  return {
    goal, place, who: theName(place.name), o, aim, p: chance(o, aim), met: reached(aim, now), years,
    close: range && tooClose({ value: now, lo: range[1], hi: range[2] }, aim.value, d.level) ? [range[1], range[2]] : null, range: range ? [range[1], range[2]] : null, since: cuts[0]?.from ?? NaN, ownWeight: weights(d.model).own,
    need, needPace, own, africa, fast,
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
    target: { y: v.aim.value, label: `Goal: ${goalLine(goal, v.aim)}` },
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

const moves = (cut: number) => (pc(cut) === '0%' ? 'hardly changed' : cut > 0 ? `fell ${pc(cut)} a year` : `rose ${pc(cut)} a year`);
/** The goal as a figure: "25 or less", "90% or more", or "less than 1" where a third of almost nothing is left. */
export const goalLine = (g: Goal, a: Aim): string => {
  const step = 10 ** -g.decimals;
  return a.type === 'max' && a.value < step / 2 ? `less than ${fmtV(g, step)}` : `${fmtV(g, a.value)} or ${a.type === 'min' ? 'more' : 'less'}`;
};

/** What the goal is, and what it means for this country. */
export const goalText = (v: View): string => `${soften(v.goal.goal)}.${v.goal.aim.type === 'cut' ? ` For ${v.who} that means ${goalLine(v.goal, v.aim)}.` : ''}`;
/** What it would take. */
export function needText(v: View): string {
  const recent = (what: string) => (Number.isFinite(v.own) ? ` Since ${v.since} ${what} ${moves(v.own)}.` : '');
  if (v.met) return `${v.close ? `WHO’s figure for ${v.who} meets the goal.` : `${capital(v.who)} is already there.`} The task now is to stay there.${recent(v.goal.gap)}`;
  return `To reach the goal, ${v.goal.gap} has to fall ${pc(v.needPace)} every year until 2030.${recent('it')}`;
}
/** Why a country can be moving fast and still have a small chance: how much its own pace counts in our line. */
export const paceNote = (v: View): string =>
  v.ownWeight < 0.05
    ? 'Our projection does not use this country’s own pace. On past years, the pace of the middle African country was the better guide.'
    : `In our projection a country’s own pace counts for about ${Math.round(v.ownWeight * 20) * 5} in 100: the mix that did best on past years.`;
/** What happens at a pace: the 2030 figure against the goal, and what the difference means in people. */
export function paceFacts(v: View, pace: number): { label: string; value: string; note: string; good?: boolean }[] {
  const { goal, o, aim } = v;
  const end = whatIf(goal.scale, o.base.value, pace, v.years).at(-1)!;
  const off = Math.abs(end - aim.value);
  const ok = reached(aim, end) || off < 0.5 * 10 ** -goal.decimals;
  const out: ReturnType<typeof paceFacts> = [{ label: 'In 2030', value: fmtV(goal, end), note: ok ? 'Goal reached' : `${fmtV(goal, off).replace('%', fmtV(goal, off) === '1%' ? ' point' : ' points')} ${aim.type === 'max' ? 'above' : 'short of'} the goal`, good: ok }];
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
export const chanceLine = (v: View) => verdict(v.who, v.met, v.p, v.close && [fmtV(v.goal, v.close[0]), fmtV(v.goal, v.close[1])]);
/** What to keep in mind while reading the chance. The first part only where past tests were poor. */
export const careText = (v: View, t: Data['track']): string =>
  [
    t.caught < 0.7 && `Read with care: in past tests this range held ${Math.round(t.caught * 100)} times in 100, not 80.`,
    t.ratio > 0.98 && 'In past tests the middle path was no closer than assuming nothing changes.',
    `This is the chance for the figure WHO will publish. The true rate is less certain${v.range && !(v.met && v.close) ? `: WHO’s range for ${v.o.base.year} runs from ${fmtV(v.goal, v.range[0])} to ${fmtV(v.goal, v.range[1])}` : ''}.`,
  ].filter(Boolean).join(' ');
/** What the fan is, before anyone has pressed play. */
export const fanText = (v: View): string =>
  `The shaded fan starts from ${possessive(v.who)} latest figure and adds the surprises of African countries that once stood at a similar level. It holds 8 in 10 of the possible futures. Press play to see them one by one.`;
/** "46 of 100 simulated futures reach the goal", with open ends: the method is not that sure of anything. */
export const playedText = (yes: number): string => (yes < 5 ? 'Fewer than 5 of 100' : yes > 95 ? 'More than 95 of 100' : `${yes} of 100`);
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
