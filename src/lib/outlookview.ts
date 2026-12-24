/**
 * What the Road to 2030 page says and draws for one country and one goal.
 * The page uses it when the site is built, and the browser uses the same code when
 * a reader picks another country, so the two can never tell different stories.
 */
import type { ChartSpec } from './linechart.ts';
import { outlook, chance, reached, yearlyCut, gapOf, whatIf, recentCuts, precedent, weights, type Outlook, type Aim, type Slim } from './forecast.ts';
import { aimFor, inHundred, peopleOf, verdict, type OutlookMeasure } from './aims.ts';
import { limitOf, sayLimit } from './atmost.ts';
import { tooClose } from './judge.ts';
import { quantile, median } from './stats.ts';
import { theName, capital, fmtNum, possessive, soften } from './format.ts';
import { COUNTS } from './conditions.ts';

export interface Place { iso: string; name: string; births: number; population: number }
export type Goal = OutlookMeasure & { label: string; unit: string; /** WHO's own page about the measure. */ whoPage?: string };
export interface Data { model: Slim; series: Record<string, [number, number][]>; /** For a country where a limit stands in the way: the last figure that is only a limit, and the newest one where that is a plain figure. */ limits?: Record<string, [number, number][]>; range: Record<string, [number, number, number][]>; /** How sure WHO's range is meant to be: 80, 90 or 95. */ level: number; jumps: Record<string, [number, number]>; track: { n: number; typicalMiss: number; caught: number; ratio: number } }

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
  /** The country's pace from WHO's figure of that year alone. The pace itself begins at the middle of three years, and the two can point in different directions. Null where both begin at the same figure, and not a number where nobody was missed that year: no pace can start from zero. */
  alone: number | null;
  /** Highest and lowest pace the slider offers, in percent a year. */
  paceMin: number; paceMax: number;
  best: { iso: string; from: number; to: number; cut: number }[]; did: number; of: number;
  jump?: [number, number];
}

export const isPct = (g: Goal) => g.unit.startsWith('%') || g.scale === 'logit';
/** Decimals for one figure. A small rate keeps two figures that say something, so it is never rounded to 0 or to its goal: 0.087, 0.12, 3.4. */
export const decimalsFor = (g: Goal, v: number): number => (isPct(g) || v === 0 ? g.decimals : Math.max(g.decimals, Math.min(4, 1 - Math.floor(Math.log10(Math.abs(v))))));
export const fmtV = (g: Goal, v: number, d = decimalsFor(g, v)): string => `${fmtNum(v, d)}${isPct(g) ? '%' : ''}`;
/** A figure of WHO's. Where WHO gives only a limit, it says so: "over 98%". */
const fmtWho = (g: Goal, v: number): string => sayLimit(v, fmtV(g, v));
export const pc = (v: number): string => { const x = Math.abs(v * 100); return `${x.toFixed(x < 10 ? 1 : 0).replace(/\.0$/, '')}%`; };
/** People: whole ones below 100, two figures above. */
const people = (v: number): number => (v < 100 ? Math.round(v) : Number(v.toPrecision(2)));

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
  const from = cuts[0]?.from ?? NaN, three = [from - 1, from, from + 1].map((y) => d.series[place.iso].find((p) => p[0] === y)?.[1]);
  const moved = three.every((v) => v != null) && median(three as number[]) !== three[1];
  const fast = quantile(cuts.map((c) => c.cut), 0.9);
  const all = precedent(d.series, goal.scale, -Infinity, years);
  const tops = [needPace, own, africa, fast].filter(Number.isFinite);
  return {
    goal, place, who: theName(place.name), o, aim, p: chance(o, aim), met: reached(aim, now), years,
    close: range && tooClose({ value: now, lo: range[1], hi: range[2] }, aim.value, d.level) ? [range[1], range[2]] : null, range: range ? [range[1], range[2]] : null, since: from, alone: moved ? yearlyCut(goal.scale, three[1]!, now, o.base.year - from) : null, ownWeight: weights(d.model).own,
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
    x, xFmt: 'year', decimals: Math.max(goal.decimals, ...[v.aim.value, o.base.value].map((n) => decimalsFor(goal, n))), plainLines: true, height: [290, 440], yMax: goal.scale === 'logit' ? 100 : undefined, yLabel: goal.label, xLabel: undefined,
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

/** `least`: the latest figure is only a limit, such as "over 98%", so the true fall may be larger. */
const moves = (cut: number, least = false) => (pc(cut) === '0%' ? 'hardly changed' : `${cut > 0 ? 'fell' : 'rose'} ${least && cut > 0 ? 'at least ' : ''}${pc(cut)} a year`);
/** The goal as a figure: "25 or less", "90% or more". */
export const goalLine = (g: Goal, a: Aim): string => `${fmtV(g, a.value)} or ${a.type === 'min' ? 'more' : 'less'}`;
/** Under the title: what the figure is, and what it takes as given. */
export const subText = (g: Pick<Goal, 'key' | 'unit'>): string => [capital(g.unit), COUNTS[g.key]].filter(Boolean).join('. ');

/** What the goal is, and what it means for this country. */
export const goalText = (v: View): string => `${soften(v.goal.goal)}.${v.goal.aim.type === 'cut' ? ` For ${v.who} that means ${goalLine(v.goal, v.aim)}.` : ''}`;
/** What it would take. */
export function needText(v: View): string {
  const least = limitOf(v.o.base.value) === 'over', way = (cut: number) => (pc(cut) === '0%' ? 0 : Math.sign(cut));
  // Sierra Leone missed 7% of its children in 2019 and 10% in 2025. In 2018 and 2020 it missed more, so our count says "fell". Then both are told.
  const alone = v.alone == null || way(v.own) === way(v.alone) ? '' : Number.isFinite(v.alone) ? ` Counted from ${v.since} alone, it ${moves(v.alone, least)}.` : ` In ${v.since} itself it was zero.`;
  const recent = (what: string) => (!Number.isFinite(v.own) ? '' : ` Since ${v.since} ${what} ${moves(v.own, least)}${v.alone == null ? '' : `, counted from the middle figure of ${v.since - 1} to ${v.since + 1}`}.${alone}`);
  if (v.met) return `${v.close ? `WHO’s figure for ${v.who} meets the goal.` : `${capital(v.who)} is already there.`} The task now is to stay there.${recent(v.goal.gap)}`;
  return `To reach the goal, ${v.goal.gap} has to fall ${pc(v.needPace)} every year until 2030.${recent('it')}`;
}
const yearly = (cut: number): string => (pc(cut) === '0%' ? 'no change' : `${cut > 0 ? '' : 'getting worse by '}${pc(cut)} a year`);
const ownCounts = (v: View): boolean => v.ownWeight >= 0.05 && Number.isFinite(v.own);
/** The speed of the middle path itself: the mix of the two paces, moved by how far the same forecast usually missed in the past. */
export const midPace = (v: View): number => yearlyCut(v.goal.scale, v.o.base.value, v.o.middle.at(-1)!, v.years);
/** What the middle path is made of, with both speeds as numbers. Nothing else decides so much about where it ends, so it stands under the chart. */
export function mixText(v: View): string {
  const made = midPace(v);
  return `${ownCounts(v)
    ? `The middle path mixes ${possessive(v.who)} own recent pace (${yearly(v.own)}) with that of the middle African country (${yearly(v.africa)})`
    : `The middle path follows the pace of the middle African country (${yearly(v.africa)})${Number.isFinite(v.own) ? `, not ${possessive(v.who)} own (${yearly(v.own)})` : ''}`
  }. It then allows for how much past forecasts missed.${Number.isFinite(made) ? ` That makes ${pc(made) !== '0%' && made < 0 ? `it worse by ${pc(made)} a year` : yearly(made)}.` : ''} Each speed is the yearly fall in ${v.goal.gap} since ${v.since}, counted from the middle figure of ${v.since - 1} to ${v.since + 1}.`;
}
/** Why a country can be moving fast and still have a small chance: how much its own pace counts in our line. It stands above the buttons for both paces. */
export const paceNote = (v: View): string =>
  ownCounts(v)
    ? `Our middle path starts from the first two paces below. The country’s own counts for about ${Math.round(v.ownWeight * 20) * 5} in 100: the mix that did best on past years. Then it is moved by how much past forecasts missed.`
    : 'Our middle path does not use this country’s own pace. On past years, the pace of the middle African country was the better guide.';
/** The same chart, small and without its shades, for the slider on a phone: there the big one has scrolled away. */
export function smallChart(v: View, d: Data, pace: number): ChartSpec {
  const spec = chartOf(v, d, { pace });
  return { ...spec, height: 176, bands: [], ahead: undefined, yLabel: undefined, series: [...spec.series.slice(0, 2), { ...spec.series[2], name: 'At this pace' }] };
}
/** What happens at a pace: the 2030 figure against the goal, and what the difference means in people. */
export function paceFacts(v: View, pace: number): { label: string; value: string; note: string; good?: boolean }[] {
  const { goal, o, aim } = v;
  const end = whatIf(goal.scale, o.base.value, pace, v.years).at(-1)!;
  // A figure that prints like the goal has reached it. Both are printed with enough decimals to be told apart.
  const [least, most] = [decimalsFor(goal, end), decimalsFor(goal, aim.value)].sort((a, b) => a - b);
  const ok = reached(aim, end) || fmtV(goal, end, most) === fmtV(goal, aim.value, most);
  // The difference has the decimals of the rougher of the two, as a reader would work it out, but is never printed as 0.
  const gap = Math.abs(end - aim.value);
  let d = least;
  while (d < most && !Number(gap.toFixed(d))) d++;
  const off = fmtV(goal, gap, d);
  const out: ReturnType<typeof paceFacts> = [{ label: 'In 2030', value: fmtV(goal, end), note: ok ? 'Goal reached' : `${off.replace('%', off === '1%' ? ' point' : ' points')} ${aim.type === 'max' ? 'above' : 'short of'} the goal`, good: ok }];
  if (goal.people) {
    const at = (x: number) => peopleOf(goal, x, v.place.births, v.place.population);
    const fewer = at(o.base.value) - at(end);
    if (Number.isFinite(fewer) && people(Math.abs(fewer)) > 0) out.push({ label: 'In that year alone', value: `About ${people(Math.abs(fewer)).toLocaleString('en-GB')} ${fewer > 0 ? 'fewer' : 'more'}`, note: `${goal.people.noun} than at today’s level` });
  }
  return out;
}
/**
 * A single future that jumps from one year to the next looks like a mistake. It copies a year in which another country's figure
 * really jumped, and that is said. A path that is steep every year does not count: the jump has to stand out from its other steps.
 */
export function suddenText(values: number[], from: string): string {
  const steps = values.slice(1).map((x, i) => Math.abs(x - values[i]) / Math.max(Math.abs(values[i]), 1e-9));
  const most = Math.max(0, ...steps);
  return most > 0.2 && most > 4 * median(steps) ? `The jump on the way copies one in WHO’s figures for ${theName(from)}.` : '';
}
export const jumpText = (v: View): string | null =>
  v.jump ? `The ${v.o.base.year} figure moved unusually far, from ${fmtWho(v.goal, v.jump[0])} to ${fmtWho(v.goal, v.jump[1])}, and the projection starts from it.` : null;
/** Has anyone done it? */
export function precedentText(v: View): string {
  const yrs = `${v.years} years`;
  if (v.met) return `${capital(v.who)} already meets the goal. These are the largest falls in ${v.goal.gap} that any African country has made in ${yrs} since 2000.`;
  const need = `${capital(v.goal.gap)} has to fall by ${pc(v.need)} in ${yrs}.`;
  if (v.did === 0) return `${need} No African country has done that since 2000.`;
  return `${need} ${v.did === 1 ? `One of ${v.of} African countries has` : `${v.did} of ${v.of} African countries have`} done that since 2000.`;
}
export const chanceLine = (v: View) => verdict(v.who, v.met, v.p, v.close && [fmtWho(v.goal, v.close[0]), fmtWho(v.goal, v.close[1])]);
/** What to keep in mind while reading the chance. The first part only where past tests were poor. */
export const careText = (v: View, t: Data['track']): string =>
  [
    t.caught < 0.7 && `Read with care: in past tests this range held ${Math.round(t.caught * 100)} times in 100, not 80.`,
    t.ratio > 0.98 && 'In past tests the middle path was no closer than assuming nothing changes.',
    `This is the chance for the figure WHO will publish. The true rate is less certain${v.range && !(v.met && v.close) ? `: WHO’s range for ${v.o.base.year} runs from ${fmtWho(v.goal, v.range[0])} to ${fmtWho(v.goal, v.range[1])}` : ''}.`,
  ].filter(Boolean).join(' ');
/** What the fan is, before anyone has pressed play. */
export const fanText = (v: View): string =>
  `The shaded fan starts from ${possessive(v.who)} latest figure and adds the surprises of African countries that once stood at a similar level. It holds 8 in 10 of the possible futures.`;
/** Stands behind it, and only where a script can answer the button. */
export const PLAY_HINT = 'Press play to see them one by one.';
/** "46 of 100 simulated futures reach the goal", with open ends: the method is not that sure of anything. The number is that of the green dots. */
export function playedText(p: number): string {
  const yes = inHundred(p);
  return yes < 5 ? 'Fewer than 5 of 100' : yes > 95 ? 'More than 95 of 100' : `${yes} of 100`;
}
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
