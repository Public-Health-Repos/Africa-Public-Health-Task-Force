import { RUNS, SOURCES, WHO_LEVEL, atWho, dayOf, doses, largeFrom, reached, unprotected, works, type Child, type Outcomes, type Picture, type Setup } from './measles.ts';
import { capital, possessive, theName } from './format.ts';
import { niceTicks, type ChartSpec } from './linechart.ts';

/**
 * How the measles school looks and speaks: where each child sits, the shapes, and every sentence.
 *
 * No data and no page code, so the build, the browser and the tests all draw the same picture and say the same words.
 * What happens to the children is decided in src/lib/measles.ts.
 */

export const SIZES = [40, 100, 400] as const;
export type Size = (typeof SIZES)[number];

/** One country, as the page needs it. Percentages are whole numbers. */
export interface Place {
  iso: string;
  name: string;
  /** Average of the years in which the school's children were one: first dose, and both. */
  d1: number;
  d2: number;
  /** Some children had both doses, but fewer than 1 in 200. */
  few?: boolean;
  /** The latest year on its own. The second figure can be above the first, because it counts children born in another year. */
  l1: number;
  l2: number;
  /** A middle run for each of SIZES. */
  runs: number[];
}
export interface Years { in: number; from: number; to: number; latest: number }
/** The doses of a school as the reader has set them: from routine services in percent, and how many in 100 a campaign reached. */
export interface Level { d1: number; d2: number; camp?: number }
/** What the reader has fixed for every run. Null leaves each run its own value from the published range. */
export interface Fixed { r0: number | null; v1: number | null; v2: number | null }

// ------------------------------------------------------------------ The floor plan

/** Lengths are in the units of the drawing: a child has a square of 20 by 20. */
const U = 20;
const EDGE = 11;
const STEP = 24;
export interface Plan {
  w: number;
  h: number;
  cols: number;
  /** Middle of every seat, row by row. */
  seats: [number, number][];
  /** The floor of every class. */
  rooms: { x: number; y: number; w: number; h: number }[];
  wall: string;
  /** Where the child with measles waits, and where it stands once inside. */
  door: [number, number];
  hall: [number, number];
  /** The shape of each state on each seat, worked out when it is first needed: a slow phone draws them again every round. */
  shapes: Record<State, string[]>;
}
const FLOORS: Record<string, { across: number[]; down: number[]; aisle: number }> = {
  40: { across: [4, 4], down: [5], aisle: 22 },
  100: { across: [5, 5], down: [5, 5], aisle: 20 },
  400: { across: [5, 5, 5, 5], down: [5, 5, 5, 5], aisle: 13 },
  // For a phone, where two schools of 400 stand one above the other.
  '400w': { across: [5, 5, 5, 5, 5], down: [4, 4, 4, 4], aisle: 13 },
};
const plans = new Map<string, Plan>();
export function planOf(size: number, wide = false): Plan {
  const key = wide && size === 400 ? '400w' : String(size);
  const known = plans.get(key);
  if (known) return known;
  const { across, down, aisle } = FLOORS[key];
  /** Where each class starts, and where each child of a row sits. */
  const line = (parts: number[]) => {
    const starts: number[] = [];
    const mids: number[] = [];
    let at = EDGE;
    parts.forEach((n) => { starts.push(at); for (let i = 0; i < n; i++) mids.push(at + i * U + U / 2); at += n * U + aisle; });
    return { starts, mids, end: at - aisle + EDGE };
  };
  const x = line(across);
  const y = line(down);
  const half = Math.floor(across.length / 2);
  const middle = Math.floor(down.length / 2);
  const dx = x.starts[half] - aisle / 2;
  const hy = down.length > 1 ? y.starts[middle] - aisle / 2 : (y.end) / 2;
  const [x1, y1, r, g] = [x.end - 1, y.end - 1, 12, 15];
  const plan: Plan = {
    w: x.end,
    h: y.end + STEP,
    cols: x.mids.length,
    seats: y.mids.flatMap((sy) => x.mids.map((sx): [number, number] => [sx, sy])),
    rooms: down.flatMap((n, i) => across.map((m, j) => ({ x: x.starts[j], y: y.starts[i], w: m * U, h: n * U }))),
    wall: `M${dx + g} ${y1}H${x1 - r}a${r} ${r} 0 0 0 ${r} ${-r}V${1 + r}a${r} ${r} 0 0 0 ${-r} ${-r}H${1 + r}a${r} ${r} 0 0 0 ${-r} ${r}V${y1 - r}a${r} ${r} 0 0 0 ${r} ${r}H${dx - g}`,
    door: [dx, y.end + STEP / 2 - 1],
    hall: [dx, hy],
    shapes: { two: [], one: [], open: [], ill: [], been: [] },
  };
  plans.set(key, plan);
  return plan;
}

// ------------------------------------------------------------------ The shapes

export type State = 'two' | 'one' | 'open' | 'ill' | 'been';
export const STATES: { id: State; label: string }[] = [
  { id: 'two', label: 'Protected, two doses' },
  { id: 'one', label: 'Protected, one dose' },
  { id: 'open', label: 'Not protected' },
  { id: 'ill', label: 'Ill now' },
  { id: 'been', label: 'Has been ill' },
];
const n1 = (v: number) => String(Math.round(v * 10) / 10);
const circle = (x: number, y: number, r: number) => `M${n1(x - r)} ${n1(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
const diamond = (x: number, y: number, r: number) => `M${n1(x)} ${n1(y - r)}l${r} ${r}l${-r} ${r}l${-r} ${-r}z`;
/** How far the diamond of an ill child reaches from its middle. The browser's own drawing of a new case ends at this size. */
export const ILL_REACH = 11;
/** Every state has a shape of its own, so the picture can be read without its colours. Fill them with the even-odd rule. */
export const SHAPE: Record<State, (x: number, y: number) => string> = {
  two: (x, y) => circle(x, y, 9) + circle(x, y, 7.2) + circle(x, y, 5.2),
  one: (x, y) => circle(x, y, 6.6),
  open: (x, y) => circle(x, y, 7) + circle(x, y, 5),
  ill: (x, y) => diamond(x, y, ILL_REACH) + circle(x, y, 2.6),
  been: (x, y) => diamond(x, y, 8.6),
};
/** What the reader sees of a child in a round. Before anybody arrives, the round is -1. */
export function stateOf(c: Child, round: number): State {
  if (c.caught > 0 && round >= c.caught) return round === c.caught ? 'ill' : 'been';
  return c.open ? 'open' : c.doses === 2 ? 'two' : 'one';
}
/** One path for each state, holding all of its children: a school of 400 stays light enough for a cheap phone. */
export function pathsOf(p: Picture, round: number, plan: Plan): Record<State, string> {
  const d: Record<State, string> = { two: '', one: '', open: '', ill: '', been: '' };
  p.children.forEach((c, seat) => { const s = stateOf(c, round); d[s] += plan.shapes[s][seat] ??= SHAPE[s](...plan.seats[seat]); });
  return d;
}
/** The child who walks in. */
export const guestOf = (round: number, plan: Plan): { d: string; state: State } => {
  const state: State = round > 0 ? 'been' : 'ill';
  return { d: SHAPE[state](...(round < 0 ? plan.door : plan.hall)), state };
};
export function fieldSVG(p: Picture, round: number, plan: Plan, label: string): string {
  const d = pathsOf(p, round, plan);
  const g = guestOf(round, plan);
  return `<svg viewBox="0 0 ${plan.w} ${plan.h}" role="img" aria-label="${label}">`
    + plan.rooms.map((r) => `<rect class="ms-room" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="7"/>`).join('')
    + `<path class="ms-wall" d="${plan.wall}"/>`
    + STATES.map((s) => `<path class="k-${s.id}" data-s="${s.id}" fill-rule="evenodd" d="${d[s.id]}"/>`).join('')
    + `<path class="k-${g.state}" data-s="guest" fill-rule="evenodd" d="${g.d}"/></svg>`;
}
export const swatch = (s: State): string => `<svg class="ms-sw k-${s}" viewBox="-12 -12 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${SHAPE[s](0, 0)}"/></svg>`;

// ------------------------------------------------------------------ Counting rounds

/** Children caught up to and including a round. */
export const soFar = (p: Picture, round: number): number => p.generations.slice(1, Math.max(1, round + 1)).reduce((a, b) => a + b, 0);
/** The round in which nobody new falls ill. The last picture of a run. */
export const overAt = (p: Picture): number => p.generations.length;
export const openIn = (p: Picture): number => p.children.filter((c) => c.open).length;

// ------------------------------------------------------------------ Words

const num = (v: number) => v.toLocaleString('en-GB');
export const children = (n: number): string => (n === 1 ? '1 child' : `${num(n)} children`);
/** The nearest 5 in 100: a simulation knows a chance no better than that. Fewer than 5 is 0 here, and more than 95 is 100. */
const near5 = (share: number) => Math.round(share * 20) * 5;
/** A share of simulated schools as "about 35 in 100", without calling a small chance none or a large one certain. */
export function about(share: number): string {
  const p = near5(share);
  if (share <= 0) return 'none of them';
  if (share >= 1) return 'all of them';
  return p < 5 ? 'fewer than 5 in 100' : p > 95 ? 'more than 95 in 100' : `about ${p} in 100`;
}
/** The same share with its noun, for a sentence that names it for the first time. */
const inSchools = (share: number): string => (share <= 0 ? 'none of the simulated schools' : share >= 1 ? 'every simulated school' : `${about(share)} simulated schools`);
/** The same beside a point of the chart. */
export const aboutPct = (share: number): string => (share <= 0 ? '0%' : share >= 1 ? '100%' : near5(share) < 5 ? 'under 5%' : near5(share) > 95 ? 'over 95%' : `about ${near5(share)}%`);
/** "In Zambia", "in the Gambia's school". */
export const placeName = (p: Place): string => theName(p.name);
export const placeOwn = (p: Place): string => possessive(theName(p.name));

/** Over a drawing on a phone there is no room for "Democratic Republic of the Congo". The sentence above it has the full name. */
const shortName = (p: Place): string => (p.iso === 'COD' ? 'DR Congo' : p.name);

/** What a level of coverage is: the country's own, one of the ready-made ones, or the reader's. */
export type Source = 'real' | 'latest' | 'who' | 'one' | 'none' | 'own';
/** The ready-made levels. The latest figures are left out when they are the ones already in use. */
export function presets(p: Place | null, y: Years): { id: Source; label: string; d1: number; d2: number }[] {
  const out: { id: Source; label: string; d1: number; d2: number }[] = [];
  if (p) {
    out.push({ id: 'real', label: shortName(p), d1: p.d1, d2: p.d2 });
    const l2 = Math.min(p.l1, p.l2);
    if (p.l1 !== p.d1 || l2 !== p.d2) out.push({ id: 'latest', label: `${shortName(p)} in ${y.latest}`, d1: p.l1, d2: l2 });
  }
  // One dose for as many children as at WHO's level: beside that school, only the second dose makes a difference.
  out.push({ id: 'who', label: 'WHO’s 95%', d1: 95, d2: 95 }, { id: 'one', label: 'One dose only', d1: 95, d2: 0 }, { id: 'none', label: 'No vaccine', d1: 0, d2: 0 });
  return out;
}
export const sourceOf = (p: Place | null, d1: number, d2: number, y: Years): Source => presets(p, y).find((x) => x.d1 === d1 && x.d2 === d2)?.id ?? 'own';

/**
 * The coverage in one sentence, and where it comes from in a second. The estimates count the doses of routine services only.
 * So the page says that campaigns are missing and which way that bends the picture, or, when the reader has added one, that this
 * school had it. The school beside it counts every dose, and that is said too.
 */
export function coverageText(p: Place | null, d1: number, d2: number, y: Years, camp = 0): { main: string; note: string } {
  const src = sourceOf(p, d1, d2, y);
  // Each pair is equally long, give or take a letter, and wraps in the same places on every phone, so adding a campaign does not
  // move what stands under this note.
  const extra = camp ? `Added: a campaign for ${camp}%.` : 'Campaigns are not counted.';
  const bends = `${camp ? `${extra} The real ones are still not counted.` : 'Campaigns are not counted, so the real risk can be much lower.'} WHO’s 95% counts every dose.`;
  const say = (...parts: string[]) => parts.filter(Boolean).join(' ');
  const ours = 'Our average of WHO and UNICEF estimates';
  /** The country's own average in half a sentence. A share under 1 in 200 is small, and it is not none. */
  const average = p ? `${p.d1} with a first dose and ${p.few ? 'fewer than 1' : p.d2 || 'none'} with both` : '';
  const real = p ? `${ours} for ${p.iso === 'COD' ? shortName(p) : placeName(p)}, ${y.from} to ${y.to}: ${average}.` : '';
  if (src === 'real') return {
    main: `In ${placeName(p!)}, about ${d1} in 100 children had ${d2 === 0 && !p!.few ? 'one measles dose from routine services and none had two' : `a first measles dose from routine services and ${p!.few ? 'fewer than 1' : d2} had both`}.`,
    note: say(`${ours} for ${y.from} to ${y.to}.`, bends),
  };
  if (src === 'latest') return {
    main: `Vaccinated like ${placeOwn(p!)} youngest children in ${y.latest}: ${d1} in 100 with a first dose${d2 > 0 ? ` and ${d2} with both` : ' and none with a second'}.`,
    note: p!.l2 > p!.l1
      ? say(`The WHO and UNICEF estimates for ${y.latest} are ${p!.l1} and ${p!.l2}. They count children born in different years, so the second can be higher. In one school it cannot, so both are ${d1} here.`, bends)
      : say(`WHO and UNICEF estimates for ${y.latest}.`, bends, `Our average for ${y.from} to ${y.to} is ${average}.`),
  };
  if (src === 'who') return { main: 'WHO’s 95%: in 100 children, 95 had both doses.', note: say(real, extra) };
  if (src === 'one') return { main: 'One dose only: in 100 children, 95 had the first dose and none the second.', note: say(real, extra) };
  if (src === 'none') return { main: camp ? 'Nobody in this school had a dose from routine services.' : 'Nobody in this school has been vaccinated.', note: say(real, extra) };
  return { main: `Your own coverage: ${d1} in 100 children had a first measles dose and ${d2 > 0 ? `${d2} had both` : 'none had a second'}.`, note: p || camp ? say(real, extra) : 'Move the two sliders to change it.' };
}
/** The line of assumptions once the reader has added a campaign. Without one, the page shows the method's own line. */
export const CAMPAIGN_LINE = 'Assumes that a campaign reached children by chance, and that no child had measles before. Children mix evenly and are equally infectious, and nobody steps in.';
/** The name over the first school, short enough for a phone. */
export function titleOf(p: Place | null, src: Source, camp = 0): string {
  const name = p && (src === 'real' || src === 'latest') ? shortName(p) : src === 'none' ? 'No vaccine' : src === 'one' ? 'One dose only' : src === 'who' && (!p || camp) ? 'WHO’s 95%' : 'Your coverage';
  return !camp ? name : src === 'none' ? 'Campaign only' : `${name} + campaign`;
}
/** The doses over a school. `few`: what to write for both doses where some children had them, but fewer than 1 in 200. */
export const dosesText = (d1: number, d2: number, camp = 0, few: string | null = null): string => `${d1 === d2 ? `Both doses ${d2}%` : `First dose ${d1}%, both ${few && d2 === 0 ? few : d2}%`}${camp ? `, campaign ${camp}%` : ''}`;

/**
 * The two lines over the first school where the schools are narrow, as on a phone. A campaign takes the place of the doses, which
 * the sentence above and the sliders give. So these lines never take more room when a campaign is added, and nothing moves under a finger.
 */
export function narrowNames(p: Place | null, src: Source, d: Level): { title: string; doses: string } {
  // With 100% the word “dose” goes, so that the line stays a line.
  if (!d.camp) return { title: titleOf(p, src), doses: dosesText(d.d1, d.d2, 0, src === 'real' && p?.few ? '<1' : null).replace('First dose 100%', 'First 100%') };
  return src === 'none' ? { title: 'Campaign only', doses: `for ${d.camp}% of children` } : { title: titleOf(p, src), doses: `with a campaign for ${d.camp}%` };
}

/** Routine services are at WHO's level already. Without a campaign both schools are then the same school. */
const atTarget = (d: Level): boolean => d.d2 === Math.round(WHO_LEVEL * 100) && d.d1 >= d.d2;

/** The line under a finished run: what happened, what usually happens, and what a campaign and more vaccine changed. `bare` is the same run without the campaign. */
export function answerText(here: number, there: number, o: Outcomes | null, size: number, d: Level, p: Place | null, src: Source, bare: number | null = null): { run: string; half: string; other: string } {
  const run = here === 0 ? 'In this run, nobody else caught measles.' : `In this run, ${num(here)} of ${num(size)} children caught measles.`;
  // Until the 2,000 schools have been counted, there is nothing to say about them.
  const half = !o ? '' : o.middle === 0 ? 'In at least half of all runs, nobody else did.' : `In half of all runs, ${num(o.middle)} or fewer did.`;
  const who = Math.round(WHO_LEVEL * 100);
  const would = (n: number) => (n && n !== here ? `${num(n)} would have` : `${n === here ? 'just as many' : 'nobody else'} would have`);
  const other = d.camp && bare != null ? `The same run without the campaign: ${num(bare)}.${atTarget(d) ? '' : ` At WHO’s ${who}%: ${num(there)}.`}`
    : !atTarget(d) ? `With both doses for ${who} in 100 ${d.d2 > who ? `instead of ${d.d2} ` : ''}and the same luck, ${would(there)}.`
    : `${src === 'real' && p ? `${capital(placeName(p))} is` : 'This school is'} at WHO’s 95%, so the two schools are the same.`;
  return { run, half, other };
}
/** One sentence for each round, short enough to be read aloud while the next one starts. The page prints the day before it. */
export function roundText(round: number, here: Picture, there: Picture, title: string): string {
  if (round < 0) return 'One child with measles is at the door of both schools.';
  if (round === 0) return 'The child with measles walks into both schools.';
  const say = (p: Picture) => {
    const fresh = p.generations[round] ?? 0;
    const all = soFar(p, round);
    if (fresh) return `${num(fresh)} ${round > 1 ? 'more ' : ''}ill${round > 1 ? `, ${num(all)} so far` : ''}.`;
    if (round > overAt(p)) return `over, ${all === 0 ? 'nobody else' : `${num(all)} in all`}.`;
    return all === 0 ? 'nobody else falls ill.' : `nobody new, ${num(all)} in all.`;
  };
  return `${title}: ${say(here)} With 95%: ${say(there)}`;
}
/** Under each school: caught so far, out of the children who could have been. */
export const underText = (p: Picture): string => `of ${num(openIn(p))} not protected`;
/** For a screen reader, in place of the picture. */
export function pictureText(p: Picture, round: number, title: string, has: Setup): string {
  const n: Record<State, number> = { two: 0, one: 0, open: 0, ill: 0, been: 0 };
  const had = [0, 0, 0];
  p.children.forEach((c) => { n[stateOf(c, round)]++; had[c.doses]++; });
  const more = reached(has);
  return `${title}: a school of ${num(p.children.length)} children, one dot each. ${more ? `A campaign reached ${num(more)} of them, and then ` : ''}${had[2]} had both doses, ${had[1]} had one and ${had[0]} had none. ${n.two + n.one} ${n.two + n.one === 1 ? 'is' : 'are'} protected and ${n.open} ${n.open === 1 ? 'is' : 'are'} not.${round > 0 ? ` ${n.ill} ${n.ill === 1 ? 'is' : 'are'} ill now and ${n.been} ${n.been === 1 ? 'has' : 'have'} been ill.` : ''}`;
}

/** One child's story, up to the round on screen. */
export function childText(p: Picture, seat: number, round: number, aloud = false): string {
  const c = p.children[seat];
  const had = `${['No dose', 'One dose', 'Two doses'][c.doses]}${!c.camp ? '' : c.doses === 2 ? ', one from the campaign' : ', from the campaign'}`;
  if (!c.open) return `${had}: protected.`;
  const start = c.doses === 0 ? `${had}.` : `${had}, but not protected.`;
  if (c.caught < 0 || round < c.caught) return `${start} ${round >= overAt(p) ? 'Could have caught measles, and did not.' : 'Can catch measles.'}`;
  // The drawing shows who passed it on with a line. A screen reader is told the number of that child instead.
  const from = !aloud ? '' : c.by === -1 ? ', infected by the child who walked in' : `, infected by child ${c.by + 1}`;
  const on = p.children.filter((x) => x.by === seat).length;
  const passed = round <= c.caught ? '' : on === 0 ? ' Passed it to nobody.' : ` Passed it to ${on === 1 ? 'one other' : `${num(on)} others`}.`;
  return `${start} Fell ill on day ${dayOf(c.caught)}${from}.${passed}`;
}

// ------------------------------------------------------------------ All the runs

/** Groups of children for the bars: nobody, then twenty groups of the same width. */
export function groups(size: number): [number, number][] {
  const step = size / 20;
  return [[0, 0], ...Array.from({ length: 20 }, (_, i): [number, number] => [i * step + 1, (i + 1) * step])];
}
export const groupName = ([a, b]: [number, number]): string => (b === 0 ? 'Nobody else' : a === b ? children(a) : `${a} to ${b} children`);
export const groupCounts = (o: Outcomes, size: number): number[] => groups(size).map(([a, b]) => o.counts.slice(a, b + 1).reduce((x, y) => x + y, 0));
export const shareText = (n: number, runs: number): string => (n === 0 ? `none of ${num(runs)} runs` : `${num(n)} of ${num(runs)} runs`);

/** The tallest bar a figure has to hold, as a share of the runs. */
export const tallest = (o: Outcomes, size: number): number => Math.max(...groupCounts(o, size)) / o.runs;

const BARS = { l: 36, r: 6, t: 34, h: 104, b: 22 };
/** Where the bars stand, and where a number of children sits among them. */
function along(size: number, width: number) {
  const slot = (width - BARS.l - BARS.r) / 21.7;
  const bar = slot - Math.min(3, slot * 0.16);
  const left = (k: number) => BARS.l + (k === 0 ? 0 : 0.7 + k) * slot;
  return { slot, bar, left, at: (v: number) => (v === 0 ? left(0) + bar / 2 : left(1) + ((v - 0.5) / size) * 20 * slot) };
}
/** A line on a number, with its name beside it. */
function flag(x: number, width: number, row: number, words: string, cls: string): string {
  const end = x > width * 0.72;
  return `<line class="${cls}" x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${row - 3}" y2="${BARS.t + BARS.h}"/><text class="ms-flag" x="${(x + (end ? -7 : 7)).toFixed(1)}" y="${row + 4}" text-anchor="${end ? 'end' : 'start'}">${words}</text>`;
}
/** The bar a number of children belongs to. */
export const groupOf = (total: number, size: number): number => Math.ceil(total / (size / 20));
/** The run on screen, marked on its number. It is drawn on its own, so that another run does not redraw every bar. */
export function markSVG(total: number | null, size: number, width: number): string {
  if (total == null) return '';
  const x = along(size, width).at(total);
  return `${flag(x, width, 7, `this run ${total}`, 'ms-this')}<path class="k-been" d="${diamond(x, 5, 5)}"/>`;
}
/**
 * The bars for one school: how many of the runs ended with nobody, 1 to 5, 6 to 10 and so on.
 * Behind them the range that holds 9 in 10 runs, on top the middle run and the run on screen.
 */
export function barsSVG(o: Outcomes, size: number, width: number, top: number, total: number | null, label: string): string {
  const { l, r, t, h, b } = BARS;
  const { slot, bar, left, at } = along(size, width);
  const y = (share: number) => t + h - (share / top) * h;
  const f = (v: number) => v.toFixed(1);
  const out = [`<svg viewBox="0 0 ${width} ${t + h + b}" width="${width}" height="${t + h + b}" role="group" aria-label="${label}">`];
  const unit = (10 / size) * slot;
  const [x0, x1] = [o.low === 0 ? left(0) - 2 : at(o.low) - unit, o.high === 0 ? left(0) + bar + 2 : at(o.high) + unit];
  out.push(`<rect class="ms-range" x="${f(x0)}" y="${t - 4}" width="${f(x1 - x0)}" height="${h + 4}"/><path class="ms-span" d="M${f(x0)} ${t - 4}H${f(x1)}"/>`);
  for (const v of niceTicks(0, top, 2)) out.push(`<line class="lc-grid" x1="${l}" x2="${width - r}" y1="${f(y(v))}" y2="${f(y(v))}"/><text class="lc-tick" x="${l - 7}" y="${f(y(v) + 4)}" text-anchor="end">${Math.round(v * 100)}%</text>`);
  const sizes = groups(size);
  const mine = total == null ? -1 : groupOf(total, size);
  groupCounts(o, size).forEach((n, k) => {
    const x = left(k);
    if (n) {
      const high = Math.max(1.5, (n / o.runs / top) * h);
      const q = Math.min(3, bar / 2, high);
      out.push(`<path class="ms-bar${k === mine ? ' on' : ''}" data-b="${k}" d="M${f(x)} ${t + h}v${f(q - high)}q0 ${f(-q)} ${f(q)} ${f(-q)}h${f(bar - 2 * q)}q${f(q)} 0 ${f(q)} ${f(q)}v${f(high - q)}z"/>`);
    }
    const tip = `${shareText(n, o.runs)}${n ? ` (${n / o.runs < 0.005 ? 'under 1' : Math.round((n / o.runs) * 100)}%)` : ''}`;
    out.push(`<rect class="ms-hit" x="${f(k ? x - (slot - bar) / 2 : x - 2)}" y="${t - 4}" width="${f(k ? slot : bar + 4)}" height="${h + 4}" data-k="${k}" data-tip="${groupName(sizes[k])}|${tip}" role="button" tabindex="${k === Math.max(0, mine) ? 0 : -1}" aria-label="${groupName(sizes[k])}: ${tip}.${n ? ' Show a school like this.' : ''}"${n ? '' : ' aria-disabled="true"'}/>`);
  });
  out.push(`<line class="lc-base" x1="${l}" x2="${width - r}" y1="${t + h}" y2="${t + h}"/>`);
  out.push(`<text class="lc-tick" x="${f(left(0) + bar / 2)}" y="${t + h + 16}" text-anchor="middle">0</text>`);
  for (let k = 4; k <= 20; k += 4) out.push(`<text class="lc-tick" x="${f(Math.min(width - r - 8, left(k) + bar))}" y="${t + h + 16}" text-anchor="middle">${(k * size) / 20}</text>`);
  out.push(flag(at(o.middle), width, 21, `middle ${o.middle}`, 'ms-mid'));
  return `${out.join('')}<g data-s="marks">${markSVG(total, size, width)}</g></svg>`;
}
/** The chance of a large outbreak at every level of coverage. With a campaign there are two lines, and the one without it stays as it was. */
export const curveSpec = (curve: number[], size: number, height: [number, number] = [210, 252], plain?: number[]): ChartSpec => ({
  x: curve.map((_, k) => k),
  series: (plain ? [{ name: 'Without a campaign (%)', line: plain }, { name: 'With the campaign (%)', line: curve }] : [{ name: `Chance that ${largeFrom(size)} or more fall ill (%)`, line: curve }])
    .map(({ name, line }, k) => ({ name, values: line.map((v) => Math.round(v * 1000) / 10), slot: 1, ...(k ? { dashed: true } : {}) })),
  marks: [{ x: 95, label: 'WHO’s 95%' }],
  xLabel: 'Children with both doses (%)',
  yLabel: 'Chance of a large outbreak',
  xFmt: 'num',
  yMax: 100,
  height,
});

/** The three facts beside each row of bars. */
export function facts(o: Outcomes): { label: string; value: string }[] {
  return [
    { label: 'Ended at once', value: o.none <= 0 ? 'no run' : o.none >= 1 ? 'every run' : `${about(o.none)} runs` },
    { label: 'Middle run', value: o.middle === 0 ? 'nobody else' : children(o.middle) },
    { label: '9 in 10 runs', value: o.low === o.high ? (o.low === 0 ? 'nobody else' : children(o.low)) : `${num(o.low)} to ${num(o.high)}` },
  ];
}
/** The coverage of the first school inside a sentence, after "with". */
const coverageName = (p: Place | null, src: Source, camp = 0): string => (camp && src === 'none' ? 'only the campaign' : `${src === 'own' ? 'your coverage' : src === 'none' ? 'no vaccine' : src === 'one' ? 'one dose only' : src === 'who' ? 'WHO’s 95%' : `${placeOwn(p!)} coverage`}${camp ? ' and the campaign' : ''}`);
/** Under the bars: which run the diamonds mark. */
export const markedText = (run: number, here: number, there: number, d: Level, p: Place | null, src: Source): string =>
  `The diamonds mark run ${num(run)}: ${atTarget(d) && !d.camp ? `${children(here)} in both schools` : `${children(here)} with ${coverageName(p, src, d.camp)}, ${num(there)} with 95%`}.`;

/** Beside the curve: how often the outbreak grew large, here and at 95%. `bare` is the chance at this coverage without the campaign. */
export function curveText(o: Outcomes, who: Outcomes, size: number, d: Level, p: Place | null, src: Source, bare: number | null = null): string {
  const start = `With ${coverageName(p, src, d.camp)}, ${largeFrom(size)} children or more caught measles in ${inSchools(o.large)}.`;
  if (d.camp && bare != null) return `${start} Without the campaign it was ${about(bare)}${atTarget(d) ? '' : `, and with both doses for 95 in 100 it was ${about(who.large)}`}.`;
  const already = src === 'who' ? '' : ` ${p && src !== 'own' ? capital(placeName(p)) : 'Your coverage'} is already at WHO’s 95%.`;
  return atTarget(d) ? start + already : `${start} With both doses for 95 in 100, that happened in ${about(who.large)}.`;
}
/** Where words stand on the curve: `x` is their left end and `y` the line they stand on, in pixels. */
export interface Spot { x: number; y: number; w: number }
/**
 * Finds a place for the words of each point: the nearest one that covers no line, no point, not the upright line at 95% and no other words.
 * Where nothing is free, the place that covers least. `lines` are the curves, one height for each whole percentage from 0 to 100.
 */
export function placeWords(points: { x: number; share: number; words: string }[], lines: number[][], sx: (v: number) => number, sy: (v: number) => number, letter = 6.3): Spot[] {
  const done: Spot[] = [];
  const over = (l: number, r: number, t: number, b: number, s: Spot) => s.x < r && s.x + s.w > l && s.y - 11 < b && s.y + 4 > t;
  for (const p of points) {
    const [px, py] = [sx(p.x), sy(p.share * 100)];
    const w = p.words.length * letter;
    let best: Spot | null = null;
    let least = Infinity;
    [19, -11, 4, 12, -4, 27, -19, 34, -26, 42, -34, 49, -41, 64, -56, 79, -71].forEach((dy, k) => [px - 9 - w, px + 9].forEach((from, side) => {
      const s = { x: Math.max(sx(0) + 3, Math.min(from, sx(100) - w)), y: py + dy, w };
      if (s.y - 11 < sy(100) || s.y + 5 > sy(0)) return;
      let cost = k / 2 + side / 4 + Math.abs(s.x - from) / 20;
      for (const line of lines) for (let i = 0; i < 100; i++) {
        const [a, b] = [sy(line[i] * 100), sy(line[i + 1] * 100)];
        if (over(sx(i), sx(i + 1), Math.min(a, b) - 1, Math.max(a, b) + 1, s)) cost += 10;
      }
      if (over(sx(95) - 1, sx(95) + 1, sy(100), sy(0), s)) cost += 20;
      for (const o of points) if (over(sx(o.x) - 6, sx(o.x) + 6, sy(o.share * 100) - 6, sy(o.share * 100) + 6, s)) cost += 40;
      for (const d of done) if (over(d.x - 4, d.x + d.w + 4, d.y - 11, d.y + 4, s)) cost += 200;
      if (cost < least) { least = cost; best = s; }
    }));
    done.push(best ?? { x: px + 9, y: py + 19, w });
  }
  return done;
}
/** What the curve does with the first dose. */
export const curveNote = (d1: number, camp = 0): string => (d1 >= 100 ? `Along ${camp ? 'both lines' : 'the line'} every child has the first dose.` : `Along ${camp ? 'both lines' : 'the line'} the first dose stays at ${d1}% until the second reaches it. From there both rise together, so children who had no dose at all now get two.`);
/**
 * Why some outbreaks still grow at 95%. It follows the vaccine the reader has set, and the first dose of the school: where that
 * is above 95% it stays there, so fewer children have had none.
 */
export function leftOver(d1 = 95, f: { v1: number | null; v2: number | null } = { v1: null, v2: null }): string {
  const vaccine = { works1: f.v1 == null ? null : f.v1 / 100, works2: f.v2 == null ? null : f.v2 / 100 };
  const s = atWho({ size: 100, dose1: d1 / 100, dose2: WHO_LEVEL, ...vaccine });
  const { one, none } = doses(s);
  const w = works(vaccine);
  const protects = `Two doses protect about ${Math.round(w.two * 100)} in 100 of the children who get them${one ? `, and one dose about ${Math.round(w.one * 100)}` : ''}.`;
  const had = `In the school at 95%, ${one ? `${one} in 100 had only one dose${none ? ` and ${none} had none` : ''}` : `${none} in 100 had none`}.`;
  return `${protects} ${had} So about ${Math.round(unprotected(s) * 100)} in 100 can still catch measles, and in this model nobody steps in to stop it.`;
}

/** Two doses in the French school, for children who had the first at 9 to 11 months. */
export const FRENCH = Math.round(SOURCES.french.early.middle * 100);
/** Said beside every run once the reader has left the published ranges, so that a shared result is not taken for the usual one. */
export function ownValues(f: Fixed): string {
  const vaccine = f.v2 === FRENCH && f.v1 == null ? 'the vaccine of one French school' : f.v1 != null || f.v2 != null ? 'your own values for the vaccine' : '';
  const all = [vaccine, f.r0 != null ? 'your own value for the spread' : ''].filter(Boolean);
  return all.length ? `With ${all.join(' and ')}.` : '';
}
/** What those values do to a school at 95%, next to the same school with the published ranges. */
export function at95Text(now: Outcomes, usual: Outcomes, size: number): string {
  if (now.middle === usual.middle && about(now.large) === about(usual.large)) return `This hardly changes the school at 95%: the middle run ends with ${now.middle === 0 ? 'nobody else' : children(now.middle)} ill, as with the published ranges.`;
  return `At 95%, the middle run now ends with ${now.middle === 0 ? 'nobody else' : children(now.middle)} ill instead of ${num(usual.middle)}. Outbreaks of ${largeFrom(size)} or more come in ${inSchools(now.large)} instead of ${about(usual.large)}.`;
}
export const runName = (run: number, how: 'middle' | 'drawn' | 'picked' | 'given'): string => `Run ${num(run)} of ${num(RUNS)}${how === 'middle' ? ', a middle one' : how === 'drawn' ? ', drawn at random' : ''}`;
