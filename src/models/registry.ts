/**
 * Model Lab engines.
 *
 * Every model is a pure function from settings to a chart, a sentence and a few read-outs,
 * so the same code runs when the site is built (the first scenario is visible without
 * JavaScript), in the browser (sliders) and in the tests (tests/models.test.mjs).
 *
 * To add a model: write a ModelDef here, register it in `models`, and add a page under
 * src/content/models/. Its assumptions live in that page's front matter.
 *
 * These are teaching tools. They are deliberately simple and are NOT fitted to any real outbreak.
 *
 * Two promises to people who hold an old link, because a link stores only what differs from
 * the defaults: never rename a setting's `id`, and never change its default `value`.
 */
import type { ChartSpec } from '../lib/linechart';
import { stepper, stepsPerDay, type Rates } from '../lib/ode.ts';
import { rng } from '../lib/stats.ts';

export type P = Record<string, number>;

export interface Param {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  unit?: string;
  help?: string;
  /** Heading the slider sits under. The first group holds what a reader can decide, and is always open. */
  group: string;
  /** Words shown in place of the number at 0, for example "no flood". */
  zero?: string;
  /** This setting in a few words, for the label of a kept run and for what a scenario sets. */
  tag: (v: number) => string;
  /** Another setting that has to be above zero before this one matters. Until then it is left out of the words. */
  needs?: string;
}
export interface Readout {
  label: string;
  value: string;
  note?: string;
}
export interface ModelResult {
  spec: ChartSpec;
  readouts: Readout[];
  /** The result in one or two plain sentences, every number computed. */
  say: string;
  /** The same in a few words, read out after a change. */
  short: string;
  /** The figure on its own, for the label of a kept run: "20,900 infected". */
  main: string;
}

export interface Source { text: string; url: string }
export interface Scenario {
  label: string;
  values: P;
  /** Published ranges for a real disease. "Show the doubt" uses them while the sliders still hold this scenario's disease. */
  published?: { ranges: Record<string, [number, number]>; sources: Source[]; /** What a reader should know about these ranges. */ note?: string };
}
/**
 * Ready-made settings for one group of sliders. They set only sliders of that group, and each sets the same ones.
 * So the disease and the response are separate choices, and a button is lit exactly when its settings are on.
 */
export interface ScenarioGroup { group: string; items: Scenario[] }

/** An input nobody knows exactly, and the range it is drawn from. */
export interface Uncertain {
  id: string;
  label: string;
  lo: number;
  hi: number;
  unit?: string;
  /** 'published' comes from a paper. 'example' is our own: one fifth either side of the slider. */
  basis: 'published' | 'example';
}
export interface Draw { curve: ArrayLike<number>; main: number; hit?: boolean }
export interface Doubt {
  /** Colour of the band: that of the line it belongs to. */
  slot: 1 | 2 | 3 | 4;
  /** The uncertain inputs and their ranges, given where the sliders stand. Empty when the doubt is luck alone. */
  inputs(p: P): Uncertain[];
  /** One run with the drawn inputs. `i` numbers the runs, for a model whose doubt is luck. */
  one(p: P, drawn: P, i: number): Draw;
  /** What the runs say. `low` and `high` hold 9 runs in 10. */
  says(r: { low: number; high: number; hits: number; runs: number }, p: P): string;
  /** Where the ranges come from, in one or two sentences. */
  why(p: P): string;
  sources(p: P): Source[];
}

export interface GridAxis {
  id: string;
  label: string;
  values: number[];
  /** The setting inside a sentence: "spread cut by 60%". */
  says: (v: number) => string;
}
/** The whole choice in one picture: two settings against each other, coloured by the share of people affected. */
export interface Grid {
  title: string;
  sub: string;
  x: GridAxis;
  /** What the other setting can be. With more than one, the reader picks. */
  ys: GridAxis[];
  /** Fills the picture one cell at a time, so that a slow phone can take a breath in between. `row` 0 is the lowest value. */
  fill(p: P, axis: number): Generator<{ col: number; row: number; share: number }>;
  /** What the picture shows, in words, from its own numbers. `at[row][col]` is a share of people. */
  reads(at: number[][], p: P, axis: number): string[];
  /** What is counted, for the key and the table: "people infected". */
  counts: string;
  /** One square in words: "about 20,900 people infected, 4 in 100". */
  amount(share: number, p: P): string;
}

export interface ModelDef {
  id: string;
  chartTitle: string;
  params: Param[];
  scenarios: ScenarioGroup[];
  equations: string;
  run(p: P): ModelResult;
  /** Which line "Keep this run" keeps, by its place in the chart. */
  keep: number;
  doubt: Doubt;
  grid?: Grid;
}

// ------------------------------------------------------------------ Words and numbers

/** Three significant figures. A teaching model does not know more than that. Something above 0 never reads as 0. */
export const near = (v: number): string => (v > 0 && v < 0.5 ? 'under 1' : (Math.abs(v) < 1000 ? Math.round(v) || 0 : Number(v.toPrecision(3))).toLocaleString('en-GB'));
/** "41 in 100", and never "0 in 100" when somebody is counted. */
export const outOf100 = (share: number): string => (share <= 0 ? '0 in 100' : share < 0.01 ? 'fewer than 1 in 100' : share > 0.99 && share < 1 ? 'more than 99 in 100' : `${Math.round(share * 100)} in 100`);
const trim = (v: number, d = 2): string => String(+v.toFixed(d));
const people = (n: number): string => `${near(n)} ${Math.round(n) === 1 ? 'person' : 'people'}`;
/** "20,900 people are infected", "1 person is infected". */
const infected = (n: number): string => `${people(n)} ${Math.round(n) === 1 ? 'is' : 'are'} infected`;
/** What a week's delay adds: "14,700 more". */
const more = (d: number, fewer = ''): string => (Math.abs(d) < 0.5 ? 'about the same' : d < 0 ? `${near(-d)} fewer${fewer}` : `${near(d)} more`);
/** How many people one case infects. At 1 an outbreak turns from growing to shrinking, so a number just above or below 1 never reads as 1. */
export function infects(r: number, decimals = 1): string {
  if (r > 0 && r < 0.005) return 'under 0.01';
  for (let d = r < 1 ? 2 : decimals; d < 5; d++) if (Math.sign(+r.toFixed(d) - 1) === Math.sign(r - 1)) return trim(r, d);
  return '1';
}
const plural = (n: number, one: string, many = `${one}s`): string => `${trim(n)} ${n === 1 ? one : many}`;
const listed = (xs: string[]): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
const ORDER = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
const nth = (n: number): string => ORDER[n - 1] ?? `${n}th`;
const steps = (from: number, to: number, by: number): number[] => Array.from({ length: Math.round((to - from) / by) + 1 }, (_, i) => +(from + i * by).toFixed(4));

const DAYS = 365;
/** A grid row where this measure is switched off and the others stay as they are. */
const ALONE = 'the other measures alone';

/** Our example range: one fifth either side of the slider. */
function fifth(params: Param[], p: P, id: string): Uncertain {
  const d = params.find((x) => x.id === id)!;
  return { id, label: d.label, lo: p[id] * 0.8, hi: d.unit === '%' ? Math.min(100, p[id] * 1.2) : p[id] * 1.2, unit: d.unit, basis: 'example' };
}
const EXAMPLE = 'Where no paper is named, each input is drawn from one fifth below its slider to one fifth above it. That is our own example. Ebola estimates from the three most affected countries in 2014 spread about as much. With the doubt in each, they run from 1.44 to 2.26 people infected by one case.';
const WHO_EBOLA: Source = { text: 'WHO Ebola Response Team, 2014', url: 'https://doi.org/10.1056/NEJMoa1411100' };

/**
 * What a grid of start day against strength shows, from its own numbers. It says both halves of the truth:
 * a good response that starts early beats a stronger one that starts late, and a weak one fails however early it starts.
 * `calm` is the share infected with nothing done, and `spreads` the people one case infects at the start.
 */
function readsTiming(at: number[][], x: GridAxis, y: GridAxis, calm: number, spreads: number): string[] {
  if (spreads <= 1) return ['This outbreak dies out by itself, so the response changes very little.'];
  if (calm < 0.01) return ['This outbreak is so slow that fewer than 1 in 100 people are infected in a year, whatever the response.'];
  const out: string[] = [];
  const top = at.length - 1;
  const early = 1;
  for (let late = early + 1; late < x.values.length && !out.length; late++) {
    // A start that is too late even for the strongest response, and a clearly weaker response that starts early and does at least twice as well.
    if (at[top][late] < 0.1) continue;
    const row = at.findIndex((r, i) => r[early] <= at[top][late] / 2 && y.values[i] <= y.values[top] * 0.8);
    if (row >= 0) out.push(`Starting on day ${x.values[early]} with ${y.says(y.values[row])} leaves ${outOf100(at[row][early])} people infected after a year. Starting on day ${x.values[late]} with ${y.says(y.values[top])} leaves ${outOf100(at[top][late])}.`);
  }
  // The strongest response that fails even from day 0: at least half as many people infected as with nothing done.
  let weak = -1;
  for (const [i, r] of at.entries()) if (y.values[i] > 0 && r[0] >= calm / 2) weak = i;
  if (weak >= 0) out.push(`Starting early is not enough by itself: ${y.says(y.values[weak])} from day 0 still leaves ${outOf100(at[weak][0])} infected.`);
  // Without a flood an earlier start never does harm. With one it can, and then the reader has to be told why.
  if (at.some((r) => r.some((v, i) => v > Math.min(...r.slice(i)) + 0.01))) {
    out.push('With this flood an earlier start is not always better. A response that starts early slows the outbreak, so more people can still be infected when the flood comes.');
  }
  if (!out.length) {
    const all = at.flat();
    const [best, worst] = [outOf100(Math.min(...all)), outOf100(Math.max(...all))];
    out.push(best === worst ? `Every square here leaves ${best} people infected.` : `The best square leaves ${best} people infected, and the worst ${worst}.`);
  }
  return out;
}

// ------------------------------------------------------------------ 1. SEIR with a timed response

export interface Outbreak {
  /** One value a day: people infectious, or people newly infected. */
  curve: number[];
  /** Everyone infected in the time shown, counting those already infected on day 0. */
  total: number;
  /** The state at the end, in the order of the equations, with the running count of infections last. */
  end: Float64Array;
}
interface RunOptions {
  respond?: boolean;
  days?: number;
  /** Multiplies the steps in a day. The tests use it to check that finer steps change nothing. */
  fine?: number;
}

/** A SEIR outbreak that moves one day at a time, so it can be stopped, copied and carried on with another response. State: S, E, I, R, infections so far. */
function seirSim(p: P, fine = 1) {
  const N = p.population;
  const sigma = 1 / p.latent;
  const gamma = 1 / p.infectious;
  const beta = (p.r0 * gamma) / N;
  const n = stepsPerDay(Math.max(p.r0 * gamma, sigma + gamma)) * fine;
  const go = stepper(5);
  let spread = beta;
  let pace = 0;
  const rates: Rates = (y, out) => {
    const infections = spread * y[0] * y[2];
    const doses = pace * y[0];
    out[0] = -infections - doses;
    out[1] = infections - sigma * y[1];
    out[2] = sigma * y[1] - gamma * y[2];
    out[3] = gamma * y[2] + doses;
    out[4] = infections;
  };
  const immune = N * (p.immune / 100);
  const first = Math.min(p.seed, N - immune);
  return {
    first,
    start: Float64Array.of(N - immune - first, 0, first, immune, 0),
    day(y: Float64Array, on: boolean) {
      spread = on ? beta * (1 - p.contact / 100) : beta;
      pace = on ? p.vaccination / 100 : 0;
      for (let k = 0; k < n; k++) go(rates, y, 1 / n);
    },
  };
}
export function seirPath(p: P, { respond = true, days = DAYS, fine = 1 }: RunOptions = {}): Outbreak {
  const sim = seirSim(p, fine);
  const y = sim.start.slice();
  const curve = [y[2]];
  for (let d = 0; d < days; d++) {
    sim.day(y, respond && d >= p.start);
    curve.push(y[2]);
  }
  return { curve, total: y[4] + sim.first, end: y };
}

const SEIR: Param[] = [
  { id: 'start', label: 'Response starts on day', min: 0, max: 200, step: 1, value: 40, group: 'The response', tag: (v) => `from day ${v}` },
  { id: 'contact', label: 'Cut in spread', min: 0, max: 90, step: 1, value: 60, unit: '%', group: 'The response', help: 'Isolation, contact tracing, distance and hygiene, all together.', tag: (v) => (v ? `spread cut ${v}%` : 'no cut in spread') },
  { id: 'vaccination', label: 'Vaccinated each day', min: 0, max: 3, step: 0.05, value: 0, unit: '%', group: 'The response', help: 'Share of the people who can still catch it. The vaccine works at once.', zero: 'nobody', tag: (v) => (v ? `${trim(v)}% vaccinated a day` : 'no vaccine') },
  { id: 'r0', label: 'People one case infects (R0)', min: 0.5, max: 18, step: 0.1, value: 2.5, group: 'The disease', help: 'When nobody is immune and nothing is done.', tag: (v) => `R0 ${trim(v)}` },
  { id: 'latent', label: 'Infected, not yet infectious', min: 1, max: 14, step: 0.5, value: 5, unit: ' days', group: 'The disease', tag: (v) => `${plural(v, 'day')} before infectious` },
  { id: 'infectious', label: 'Infectious for', min: 1, max: 14, step: 0.5, value: 6, unit: ' days', group: 'The disease', tag: (v) => `infectious ${plural(v, 'day')}` },
  { id: 'ifr', label: 'Deaths per 100 people infected', min: 0, max: 90, step: 0.5, value: 1, group: 'The disease', tag: (v) => `${plural(v, 'death')} per 100 infected` },
  { id: 'immune', label: 'Already immune', min: 0, max: 90, step: 1, value: 0, unit: '%', group: 'The disease', help: 'From past infection or vaccination, before the outbreak.', tag: (v) => (v ? `${v}% immune already` : 'nobody immune') },
  { id: 'population', label: 'Population', min: 10_000, max: 2_000_000, step: 10_000, value: 500_000, group: 'The place', tag: (v) => `${v.toLocaleString('en-GB')} people` },
  { id: 'seed', label: 'Infectious people on day 0', min: 1, max: 200, step: 1, value: 10, group: 'The place', tag: (v) => `${v} infectious on day 0` },
];
const SEIR_SCENARIOS: ScenarioGroup[] = [
  {
    group: 'The response',
    items: [
      { label: 'Early: day 14', values: { start: 14, contact: 60, vaccination: 0 } },
      { label: 'Day 40', values: { start: 40, contact: 60, vaccination: 0 } },
      { label: 'Late: day 120', values: { start: 120, contact: 60, vaccination: 0 } },
      { label: 'Early but weak', values: { start: 14, contact: 30, vaccination: 0 } },
      { label: 'Vaccine alone', values: { start: 40, contact: 0, vaccination: 1 } },
    ],
  },
  {
    group: 'The disease',
    items: [
      { label: 'Respiratory virus', values: { r0: 2.5, latent: 5, infectious: 6, ifr: 1, immune: 0 } },
      {
        label: 'Measles-like',
        // Latent plus infectious days make the time from one case to the next, which is published. So the two add up to it.
        values: { r0: 15, latent: 8, infectious: 4, ifr: 1, immune: 70 },
        published: {
          ranges: { r0: [12, 18], cycle: [11, 12] },
          sources: [
            { text: 'Guerra and others, 2017', url: 'https://doi.org/10.1016/S1473-3099(17)30307-9' },
            { text: 'Klinkenberg and Nishiura, 2011', url: 'https://doi.org/10.1016/j.jtbi.2011.06.015' },
          ],
          note: 'For measles, 12 to 18 is the range most often quoted. The 2017 review also found estimates outside it.',
        },
      },
      {
        label: 'Ebola-like',
        values: { r0: 1.8, latent: 8.5, infectious: 7, ifr: 50, immune: 0 },
        published: {
          ranges: { r0: [1.44, 2.26], latent: [7.7, 9.2], cycle: [13.2, 17.5] },
          sources: [WHO_EBOLA, { text: 'Nash and others, 2024', url: 'https://doi.org/10.1016/S1473-3099(24)00374-8' }],
          note: 'Ebola spreads mainly from people who are already ill. So “Infected, not yet infectious” uses the days to the first symptoms.',
        },
      },
    ],
  },
];
const DISEASES = SEIR_SCENARIOS[1].items;
/** The scenario whose disease the sliders still hold, if papers give its ranges. */
const seirPublished = (p: P) => DISEASES.find((s) => s.published && ['r0', 'latent', 'infectious'].every((id) => s.values[id] === p[id]))?.published;

/** "spread cut by 60%", and the vaccine if there is one. The slider says who gets it: people who can still catch the disease. */
function seirMeasures(p: P): string {
  const parts: string[] = [];
  if (p.contact > 0) parts.push(`spread cut by ${p.contact}%`);
  if (p.vaccination > 0) parts.push(`${trim(p.vaccination)}% vaccinated a day`);
  return listed(parts);
}

const seir: ModelDef = {
  id: 'seir',
  chartTitle: 'People infectious, day by day',
  params: SEIR,
  scenarios: SEIR_SCENARIOS,
  equations: `dS/dt = -β(t)·S·I/N - v(t)·S
dE/dt =  β(t)·S·I/N - σ·E
dI/dt =  σ·E - γ·I
dR/dt =  γ·I + v(t)·S

β = R0·γ before the response, R0·γ·(1 - cut in spread) after
σ = 1 / days infected but not yet infectious      γ = 1 / days infectious
v = share of susceptible people vaccinated each day, once the response starts`,
  run(p) {
    const base = seirPath(p, { respond: false });
    const resp = seirPath(p);
    const N = p.population;
    const peak = Math.max(...resp.curve);
    const saved = Math.max(0, base.total - resp.total);
    const before = p.r0 * (1 - p.immune / 100);
    const after = before * (1 - p.contact / 100);
    const what = seirMeasures(p);
    const open = resp.end[1] + resp.end[2] >= 10;
    const same = Math.abs(base.total - resp.total) < base.total * 0.01;
    const later = seirPath({ ...p, start: p.start + 7 }).total;
    const say = before < 1
      ? `Here one case infects fewer than one other person, so the outbreak dies out by itself. In a year about ${infected(resp.total)}.`
      : !what
        ? `With nothing done, about ${infected(base.total)} in a year. That is ${outOf100(base.total / N)}.`
        : same
          ? `With ${what} from day ${p.start}, almost nothing changes: about ${infected(resp.total)} in a year, with or without this response.`
          : `With ${what} from day ${p.start}, about ${infected(resp.total)} in a year, instead of ${near(base.total)} if nothing is done.${open ? ' The outbreak is not over by then.' : ''}`;
    return {
      spec: {
        x: base.curve.map((_, i) => i),
        xFmt: 'day',
        xLabel: 'Days since the first cases',
        yLabel: 'People infectious',
        marks: what ? [{ x: p.start, label: 'Response starts' }] : [],
        series: [
          { name: 'No response', values: base.curve, slot: 'muted', dashed: true },
          { name: 'With response', values: resp.curve, slot: 2 },
        ],
      },
      say,
      short: `About ${people(resp.total)} infected`,
      main: `${near(resp.total)} infected`,
      readouts: [
        { label: 'Most infectious at once', value: near(peak), note: `on day ${resp.curve.indexOf(peak)}` },
        { label: 'People infected', value: near(resp.total), note: `${outOf100(resp.total / N)} in a year${open ? ', and not over yet' : ''}` },
        { label: 'Infections avoided', value: near(saved), note: 'compared with no response' },
        { label: 'Deaths avoided', value: near((saved * p.ifr) / 100), note: `with ${plural(p.ifr, 'death')} per 100 people infected` },
        ...(what ? [{ label: 'If it starts a week later', value: near(later), note: `people infected, ${more(later - resp.total)}` }] : []),
        { label: 'One case infects', value: p.contact > 0 ? `${infects(before)}, then ${infects(after)}` : infects(before), note: `${p.contact > 0 ? 'before and after the response starts; ' : ''}below 1 an outbreak shrinks` },
      ],
    };
  },
  keep: 1,
  doubt: {
    slot: 2,
    inputs(p) {
      const known = seirPublished(p)?.ranges ?? {};
      const paper = (id: string, label: string, unit?: string): Uncertain => ({ id, label, lo: known[id][0], hi: known[id][1], unit, basis: 'published' });
      return [
        known.r0 ? paper('r0', SEIR[3].label) : fifth(SEIR, p, 'r0'),
        known.latent ? paper('latent', SEIR[4].label, ' days') : fifth(SEIR, p, 'latent'),
        known.cycle ? paper('cycle', 'Time from one case to the next', ' days') : fifth(SEIR, p, 'infectious'),
        ...(p.contact > 0 ? [fifth(SEIR, p, 'contact')] : []),
      ];
    },
    one(p, drawn) {
      const q = { ...p, ...drawn };
      if (drawn.cycle) q.infectious = Math.min(14, Math.max(1, drawn.cycle - q.latent));
      const o = seirPath(q);
      return { curve: o.curve, main: o.total };
    },
    says: ({ low, high }) => `9 in 10 runs give between ${near(low)} and ${near(high)} people infected.`,
    why: (p) => { const known = seirPublished(p); return known ? ['The ranges marked “published” come from the papers named here.', known.note, EXAMPLE].filter(Boolean).join(' ') : EXAMPLE; },
    // The example is explained with the paper on Ebola, so that paper is always named.
    sources: (p) => [...new Set([...(seirPublished(p)?.sources ?? []), WHO_EBOLA])],
  },
  grid: {
    title: 'When, and how strong?',
    sub: 'Each square is one simulated outbreak. Its number says how many people in 100 are infected in a year. Some outbreaks are not over by then. There, an earlier start may only delay infections. The other sliders stay where you set them.',
    counts: 'people infected',
    amount: (share, p) => `about ${people(share * p.population)} infected, ${outOf100(share)}`,
    x: { id: 'start', label: 'Day the response starts', values: steps(0, 200, 20), says: (v) => `from day ${v}` },
    ys: [
      { id: 'contact', label: 'Cut in spread', values: steps(0, 90, 10), says: (v) => (v ? `spread cut by ${v}%` : ALONE) },
      { id: 'vaccination', label: 'Vaccinated each day', values: steps(0, 3, 0.3), says: (v) => (v ? `${trim(v)}% vaccinated each day` : ALONE) },
    ],
    *fill(p, axis) {
      // Until the response starts, every outbreak in a column is the same one. So run it once, and copy it.
      const { id, values } = this.ys[axis];
      const calm = seirSim(p);
      const y = calm.start.slice();
      let day = 0;
      for (const [col, start] of this.x.values.entries()) {
        for (; day < start; day++) calm.day(y, false);
        for (const [row, v] of values.entries()) {
          const sim = seirSim({ ...p, [id]: v });
          const z = y.slice();
          for (let d = start; d < DAYS; d++) sim.day(z, true);
          yield { col, row, share: (z[4] + sim.first) / p.population };
        }
      }
    },
    reads(at, p, axis) {
      const calm = seirPath(p, { respond: false }).total / p.population;
      const spreads = p.r0 * (1 - p.immune / 100);
      const out = readsTiming(at, this.x, this.ys[axis], calm, spreads);
      if (this.ys[axis].id === 'contact' && p.vaccination === 0 && spreads > 1 && calm >= 0.01) out.push(`At the start one case infects ${infects(spreads)} people, so the outbreak shrinks only when spread is cut by more than ${trim((1 - 1 / spreads) * 100, 1)}%.`);
      return out;
    },
  },
};

// ------------------------------------------------------------------ 2. Cholera: SIWR, from person to person and through water

const FLOOD_DAYS = 30;
const CAMPAIGN_DAYS = 14;

/** State, as shares of the population: S, I, R, germs in the water, infections so far. */
function siwrSim(p: P, fine = 1) {
  const gamma = 1 / p.infectious;
  const xi = 1 / p.decay;
  const direct = p.rPerson * gamma;
  const water = p.rWater * gamma;
  // Doses go to everyone alike, whether or not they have been infected. So the campaign protects the same share of the
  // people still at risk each day, and by its last day it has protected coverage × effectiveness of them.
  const protects = Math.min((p.coverage / 100) * (p.effectiveness / 100), 0.99);
  const campaign = -Math.log(1 - protects) / CAMPAIGN_DAYS;
  const boost = p.floodDay > 0 ? p.floodBoost : 1;
  const n = stepsPerDay(Math.max(direct + water * Math.max(1, boost), gamma + xi, campaign)) * fine;
  const go = stepper(5);
  let wet = water;
  let pace = 0;
  const rates: Rates = (y, out) => {
    const infections = y[0] * (direct * y[1] + wet * y[3]);
    const doses = pace * y[0];
    out[0] = -infections - doses;
    out[1] = infections - gamma * y[1];
    out[2] = gamma * y[1] + doses;
    out[3] = xi * (y[1] - y[3]);
    out[4] = infections;
  };
  const first = Math.min(1, p.seed / p.population);
  return {
    first,
    start: Float64Array.of(1 - first, first, 0, 0, 0),
    day(y: Float64Array, d: number, on: boolean, since: number) {
      const flood = p.floodDay > 0 && d >= p.floodDay && d < p.floodDay + FLOOD_DAYS;
      wet = water * (flood ? p.floodBoost : 1) * (on ? 1 - p.wash / 100 : 1);
      pace = on && d < since + CAMPAIGN_DAYS ? campaign : 0;
      for (let k = 0; k < n; k++) go(rates, y, 1 / n);
    },
  };
}
export function siwrPath(p: P, { respond = true, days = DAYS, fine = 1 }: RunOptions = {}): Outbreak {
  const N = p.population;
  const sim = siwrSim(p, fine);
  const y = sim.start.slice();
  const curve: number[] = [];
  for (let d = 0; d < days; d++) {
    const before = y[4];
    sim.day(y, d, respond && d >= p.start, p.start);
    curve.push((y[4] - before) * N);
  }
  return { curve, total: (y[4] + sim.first) * N, end: y };
}

const CHOLERA: Param[] = [
  { id: 'start', label: 'Response starts on day', min: 0, max: 200, step: 1, value: 60, group: 'The response', tag: (v) => `from day ${v}` },
  { id: 'wash', label: 'Cut in spread through water', min: 0, max: 90, step: 1, value: 50, unit: '%', group: 'The response', help: 'Chlorine, safe water points and toilets.', tag: (v) => (v ? `spread through water cut ${v}%` : 'water not made safer') },
  { id: 'coverage', label: 'People given the oral vaccine', min: 0, max: 90, step: 1, value: 0, unit: '%', group: 'The response', help: 'Given over two weeks, from the day the response starts.', zero: 'nobody', tag: (v) => (v ? `${v}% given the vaccine` : 'no vaccine') },
  { id: 'effectiveness', label: 'People it protects, of those given it', min: 0, max: 100, step: 1, value: 60, unit: '%', group: 'The response', help: 'Counts only when some people are given the vaccine.', tag: (v) => `vaccine protects ${v}%`, needs: 'coverage' },
  { id: 'floodDay', label: 'Flood begins on day', min: 0, max: 200, step: 5, value: 0, group: 'The flood', zero: 'no flood', tag: (v) => (v ? `flood on day ${v}` : 'no flood') },
  { id: 'floodBoost', label: 'Spread through water in the flood', min: 1, max: 3, step: 0.1, value: 1.8, unit: '× normal', group: 'The flood', help: 'For 30 days from the start of the flood. Counts only with a flood.', tag: (v) => `spread through water ${trim(v)}× in the flood`, needs: 'floodDay' },
  { id: 'rWater', label: 'People one case infects through water', min: 0, max: 4, step: 0.05, value: 2, group: 'The disease', help: 'When nobody is immune and nothing is done.', tag: (v) => `${trim(v)} infected through water` },
  { id: 'rPerson', label: 'People one case infects directly', min: 0, max: 2, step: 0.05, value: 0.5, group: 'The disease', help: 'By touch, by food and in the home.', tag: (v) => `${trim(v)} infected directly` },
  { id: 'infectious', label: 'Infectious for', min: 2, max: 10, step: 0.5, value: 5, unit: ' days', group: 'The disease', tag: (v) => `infectious ${plural(v, 'day')}` },
  { id: 'decay', label: 'Germs survive in water for', min: 2, max: 60, step: 1, value: 10, unit: ' days', group: 'The disease', help: 'The longer they survive, the slower and longer the outbreak.', tag: (v) => `germs survive ${plural(v, 'day')}` },
  { id: 'population', label: 'People at risk', min: 5_000, max: 1_000_000, step: 5_000, value: 200_000, group: 'The place', tag: (v) => `${v.toLocaleString('en-GB')} people` },
  { id: 'seed', label: 'Infected people on day 0', min: 1, max: 100, step: 1, value: 10, group: 'The place', tag: (v) => `${v} infected on day 0` },
];
const BI: Source = { text: 'Bi and others, 2017', url: 'https://doi.org/10.1016/S1473-3099(17)30359-6' };

function choleraMeasures(p: P): string {
  const parts: string[] = [];
  if (p.wash > 0) parts.push(`spread through water cut by ${p.wash}%`);
  if (p.coverage > 0 && p.effectiveness > 0) parts.push(`${p.coverage}% given the vaccine`);
  return listed(parts);
}

const cholera: ModelDef = {
  id: 'cholera',
  chartTitle: 'People newly infected, day by day',
  params: CHOLERA,
  scenarios: [
    {
      group: 'The response',
      items: [
        { label: 'Safer water', values: { start: 60, wash: 50, coverage: 0, effectiveness: 60 } },
        { label: 'Water and vaccine', values: { start: 60, wash: 50, coverage: 60, effectiveness: 60 } },
        { label: 'The same, from day 20', values: { start: 20, wash: 50, coverage: 60, effectiveness: 60 } },
      ],
    },
    {
      group: 'The flood',
      items: [
        { label: 'No flood', values: { floodDay: 0, floodBoost: 1.8 } },
        { label: 'Flood on day 40', values: { floodDay: 40, floodBoost: 1.8 } },
      ],
    },
  ],
  equations: `dS/dt = -βp·S·I - βw(t)·S·W - v(t)·S
dI/dt =  βp·S·I + βw(t)·S·W - γ·I
dR/dt =  γ·I + v(t)·S
dW/dt =  ξ·(I - W)            W = germs in the water, scaled

R0 = (βp + βw) / γ      γ = 1 / days infectious      ξ = 1 / days the germs survive
βw is multiplied by the flood factor for 30 days, and cut by safer water once the response starts
v = -ln(1 - coverage × effectiveness) / 14 for the 14 days of the campaign, then 0`,
  run(p) {
    const base = siwrPath(p, { respond: false });
    const resp = siwrPath(p);
    const N = p.population;
    const peak = Math.max(...resp.curve);
    const saved = Math.max(0, base.total - resp.total);
    const later = siwrPath({ ...p, start: p.start + 7 }).total - resp.total;
    const r0 = p.rWater + p.rPerson;
    const what = choleraMeasures(p);
    const open = resp.end[1] * N >= 10;
    const same = Math.abs(base.total - resp.total) < base.total * 0.01;
    const worse = resp.total > base.total + 0.5;
    const flood = p.floodDay > 0;
    const marks = [...(flood ? [{ x: p.floodDay, label: 'Flood' }] : []), ...(what ? [{ x: p.start, label: 'Response' }] : [])].sort((a, b) => a.x - b.x);
    // Two lines close together share one label, or their words would lie on top of each other on a phone.
    if (marks.length === 2 && marks[1].x - marks[0].x < 80) {
      marks[0].label = marks[0].x === marks[1].x ? 'Flood and response' : `${marks[0].label}, then ${marks[1].label.toLowerCase()}`;
      marks[1].label = '';
    }
    const say = !what
      ? `${flood ? `With a flood on day ${p.floodDay} and nothing done` : 'With nothing done'}, about ${infected(base.total)} in a year. That is ${outOf100(base.total / N)}.`
      : `${flood ? `A flood comes on day ${p.floodDay}. ` : ''}With ${what} from day ${p.start}, ${same ? `almost nothing changes: about ${infected(resp.total)} in a year, with or without this response.` : `about ${infected(resp.total)} in a year, instead of ${near(base.total)} if nothing is done.${open ? ' The outbreak is not over by then.' : ''}`}`;
    return {
      spec: {
        x: base.curve.map((_, i) => i),
        xFmt: 'day',
        xLabel: 'Days since the first infections',
        yLabel: 'People newly infected each day',
        marks: marks.sort((a, b) => a.x - b.x),
        series: [
          { name: 'No response', values: base.curve, slot: 'muted', dashed: true },
          { name: 'With response', values: resp.curve, slot: 1 },
        ],
      },
      say,
      short: `About ${people(resp.total)} infected`,
      main: `${near(resp.total)} infected`,
      readouts: [
        { label: 'People infected', value: near(resp.total), note: `${outOf100(resp.total / N)} in a year${open ? ', and not over yet' : ''}; many have no symptoms` },
        { label: 'Most new infections in a day', value: near(peak), note: peak > 0 ? `on day ${resp.curve.indexOf(peak)}` : 'nobody passes it on' },
        worse
          ? { label: 'Infections avoided', value: 'none', note: `${near(resp.total - base.total)} more than with no response: the flood finds more people still at risk` }
          : { label: 'Infections avoided', value: near(saved), note: `${outOf100(saved / base.total)} of those with no response` },
        ...(what ? [{ label: 'If it starts a week later', value: near(resp.total + later), note: `people infected, ${more(later, ': the flood finds fewer people still at risk')}` }] : []),
        { label: 'One case infects', value: infects(r0, 2), note: r0 === 0 ? 'so nobody else is infected' : `${infects(r0, 2) === '1' ? 'person' : 'people'} at the start, ${p.rWater === 0 ? 'all directly' : p.rPerson === 0 ? 'all through water' : `${Math.round((p.rWater / r0) * 100)}% through water`}` },
      ],
    };
  },
  keep: 1,
  doubt: {
    slot: 1,
    inputs(p) {
      const ids = ['rWater', 'rPerson', 'infectious', 'decay', ...(p.wash > 0 ? ['wash'] : [])].filter((id) => p[id] > 0);
      const vaccine: Uncertain[] = p.coverage === 0 || p.effectiveness === 0 ? []
        : p.effectiveness === 60 ? [{ id: 'effectiveness', label: CHOLERA[3].label, lo: 42, hi: 69, unit: '%', basis: 'published' }]
          : [fifth(CHOLERA, p, 'effectiveness')];
      return [...ids.map((id) => fifth(CHOLERA, p, id)), ...vaccine];
    },
    one(p, drawn) {
      const o = siwrPath({ ...p, ...drawn });
      return { curve: o.curve, main: o.total };
    },
    says: ({ low, high }) => `9 in 10 runs give between ${near(low)} and ${near(high)} people infected.`,
    why: (p) => `${p.coverage > 0 && p.effectiveness === 60 ? 'The range for the vaccine comes from trials: two doses cut the risk of cholera by 58%, and the true figure probably lies between 42% and 69%. ' : ''}${EXAMPLE}`,
    sources: (p) => (p.coverage > 0 && p.effectiveness === 60 ? [BI, WHO_EBOLA] : [WHO_EBOLA]),
  },
  grid: {
    title: 'When, and how strong?',
    sub: 'Each square is one simulated outbreak. Its number says how many people in 100 are infected in a year. Some outbreaks are not over by then. There, an earlier start may only delay infections. The other sliders stay where you set them.',
    counts: 'people infected',
    amount: (share, p) => `about ${people(share * p.population)} infected, ${outOf100(share)}`,
    x: { id: 'start', label: 'Day the response starts', values: steps(0, 200, 20), says: (v) => `from day ${v}` },
    ys: [
      { id: 'wash', label: 'Cut in spread through water', values: steps(0, 90, 10), says: (v) => (v ? `spread through water cut by ${v}%` : ALONE) },
      { id: 'coverage', label: 'People given the oral vaccine', values: steps(0, 90, 10), says: (v) => (v ? `the vaccine given to ${v}% of people` : ALONE) },
    ],
    *fill(p, axis) {
      const { id, values } = this.ys[axis];
      const calm = siwrSim(p);
      const y = calm.start.slice();
      let day = 0;
      for (const [col, start] of this.x.values.entries()) {
        for (; day < start; day++) calm.day(y, day, false, 0);
        for (const [row, v] of values.entries()) {
          const sim = siwrSim({ ...p, [id]: v });
          const z = y.slice();
          for (let d = start; d < DAYS; d++) sim.day(z, d, true, start);
          yield { col, row, share: z[4] + sim.first };
        }
      }
    },
    reads(at, p, axis) {
      return readsTiming(at, this.x, this.ys[axis], siwrPath(p, { respond: false }).total / p.population, p.rWater + p.rPerson);
    },
  },
};

// ------------------------------------------------------------------ 3. Malaria: Ross-Macdonald, reported against effective net coverage

/** Fixed values. The page names them among the assumptions, with their source (Mandal, Sarkar and Sinha, 2011). */
export const MALARIA = {
  /** Chance that an infectious bite infects the person. Published models use 0.2 to 0.5. */
  b: 0.3,
  /** Chance that a bite on an infected person infects the mosquito. The review lists 0.5; we use less. */
  c: 0.3,
  /** Days the parasite needs inside the mosquito. Published models use 5 to 15. */
  tau: 10,
};
const MONTHS = 36;
const MONTH = 30;

export function malariaPath(p: P, coverage: number, { fine = 1, months = MONTHS }: { fine?: number; months?: number } = {}) {
  const b = p.b ?? MALARIA.b;
  const c = p.c ?? MALARIA.c;
  const tau = p.tau ?? MALARIA.tau;
  const a0 = p.biting;
  const mu0 = 1 / p.lifespan;
  const r = 1 / p.recovery;
  const reproduction = (a: number, mu: number) => (p.density * a * a * b * c * Math.exp(-mu * tau)) / (r * mu);
  const R0 = reproduction(a0, mu0);
  const a = a0 * (1 - (p.indoor / 100) * coverage);
  const mu = mu0 * (1 + (p.kill / 100) * coverage);
  // Start where malaria settles with no nets. Where it cannot last even then, start with 1 infected person in 1,000.
  const x0 = R0 > 1 ? (R0 - 1) / (R0 + (a0 * c) / mu0) : 0.001;
  const y = Float64Array.of(x0, (a0 * c * x0) / (a0 * c * x0 + mu0));
  const bites = p.density * a * b * Math.exp(-mu * tau);
  const catches = a * c;
  const rates: Rates = (s, out) => {
    out[0] = bites * s[1] * (1 - s[0]) - r * s[0];
    out[1] = catches * s[0] * (1 - s[1]) - mu * s[1];
  };
  const n = stepsPerDay(Math.max(bites + r, catches + mu)) * fine;
  const go = stepper(2);
  const share = [y[0]];
  for (let m = 0; m < months; m++) {
    for (let k = 0; k < MONTH * n; k++) go(rates, y, 1 / n);
    share.push(y[0]);
  }
  return { share, R0, Rc: reproduction(a, mu) };
}

const NETS: Param[] = [
  { id: 'usage', label: 'People sleeping under a net', min: 0, max: 100, step: 1, value: 80, unit: '%', group: 'The nets', help: 'What a survey usually reports.', tag: (v) => (v ? `${v}% under a net` : 'nobody under a net') },
  { id: 'intact', label: 'Nets still intact', min: 0, max: 100, step: 1, value: 50, unit: '%', group: 'The nets', help: 'The model counts a torn net as no net. A real torn net is still better than no net: keep using it until it is replaced.', tag: (v) => (v ? `${v}% of nets intact` : 'every net torn') },
  { id: 'indoor', label: 'Bites a net can stop', min: 30, max: 100, step: 1, value: 80, unit: '%', group: 'The nets', help: 'Those taken indoors, at sleeping time.', tag: (v) => `nets can stop ${v}% of bites` },
  { id: 'kill', label: 'Extra mosquito deaths from the insecticide', min: 0, max: 100, step: 5, value: 30, unit: '%', group: 'The mosquitoes', help: 'If everyone slept under an intact net. Lower where mosquitoes resist it.', tag: (v) => `insecticide adds ${v}% deaths` },
  { id: 'density', label: 'Mosquitoes per person', min: 1, max: 60, step: 1, value: 2, group: 'The mosquitoes', tag: (v) => `${plural(v, 'mosquito', 'mosquitoes')} per person` },
  { id: 'biting', label: 'Bites per mosquito each day', min: 0.05, max: 0.5, step: 0.01, value: 0.3, group: 'The mosquitoes', tag: (v) => `${trim(v)} bites a day` },
  { id: 'lifespan', label: 'Mosquito lifespan', min: 4, max: 20, step: 0.5, value: 8, unit: ' days', group: 'The mosquitoes', tag: (v) => `they live ${plural(v, 'day')}` },
  { id: 'recovery', label: 'Time to clear an infection', min: 30, max: 300, step: 5, value: 100, unit: ' days', group: 'The disease', tag: (v) => `infections last ${plural(v, 'day')}` },
];
const MANDAL: Source = { text: 'Mandal, Sarkar and Sinha, 2011', url: 'https://doi.org/10.1186/1475-2875-10-202' };

const malaria: ModelDef = {
  id: 'malaria-nets',
  chartTitle: 'People in 100 with malaria parasites, month by month',
  params: NETS,
  scenarios: [
    {
      group: 'The nets',
      items: [
        { label: 'Half of them torn', values: { usage: 80, intact: 50 } },
        { label: 'Repaired or replaced', values: { usage: 80, intact: 95 } },
      ],
    },
    {
      group: 'The mosquitoes',
      items: [
        { label: 'Killed by the insecticide', values: { kill: 30, density: 2 } },
        { label: 'They resist it', values: { kill: 5, density: 2 } },
        { label: 'Many more of them', values: { kill: 30, density: 10 } },
      ],
    },
  ],
  equations: `dx/dt = m·a·b·e^(-μτ)·y·(1 - x) - r·x      x = share of people infected
dy/dt = a·c·x·(1 - y) - μ·y                y = share of mosquitoes infected

R0 = m·a²·b·c·e^(-μτ) / (r·μ)
m = mosquitoes per person      a = bites per mosquito per day      μ = 1 / lifespan      r = 1 / time to clear an infection
b = ${MALARIA.b}, chance that an infectious bite infects a person
c = ${MALARIA.c}, chance that a bite on an infected person infects the mosquito
τ = ${MALARIA.tau} days, time the parasite needs inside the mosquito (e^(-μτ) is the share of mosquitoes that live that long)

Nets:  a → a·(1 - bites a net can stop × coverage)     μ → μ·(1 + extra deaths × coverage)
Effective coverage = people under a net × nets intact`,
  run(p) {
    const reported = p.usage / 100;
    const effective = reported * (p.intact / 100);
    const none = malariaPath(p, 0);
    const paper = malariaPath(p, reported);
    const real = malariaPath(p, effective);
    const last = (r: { share: number[] }) => r.share.at(-1)!;
    const rule = (R: number) => (R < 1 ? 'below 1, so malaria dies out in time' : 'above 1, so malaria stays');
    const pct = (s: number[]) => s.map((v) => v * 100);
    const say = none.R0 <= 1
      ? 'With these settings malaria cannot last here, even with no nets.'
      : p.usage === 0
        ? `With no nets, ${outOf100(last(none))} people carry malaria parasites, year after year.`
        : p.intact === 100
          ? `${p.usage}% of people sleep under a net, and every net is intact. After three years ${outOf100(last(real))} people carry malaria parasites.`
          : `${p.usage}% of people sleep under a net, and ${p.intact === 0 ? 'every net is torn' : `${p.intact}% of the nets are intact`}. After three years ${outOf100(last(real))} people carry malaria parasites${outOf100(last(real)) === outOf100(last(paper)) ? ', the same as if every net were intact' : `. If every net were intact: ${outOf100(last(paper))}`}.`;
    return {
      spec: {
        x: none.share.map((_, i) => i),
        xFmt: 'month',
        xLabel: 'Months since the nets were given out',
        yLabel: 'People in 100 who carry malaria parasites',
        decimals: 1,
        yMax: Math.max(10, Math.ceil(none.share[0] * 10) * 10),
        series: [
          { name: 'No nets', values: pct(none.share), slot: 'muted', dashed: true },
          { name: 'If every net were intact', values: pct(paper.share), slot: 3 },
          { name: 'With torn nets counted out', values: pct(real.share), slot: 2 },
        ],
      },
      say,
      short: `${outOf100(last(real))} people carry parasites after three years`,
      main: `${outOf100(last(real))} after three years`,
      readouts: [
        { label: 'On paper', value: `${p.usage}%`, note: 'of people sleep under a net' },
        { label: 'Protected', value: effective > 0 && effective < 0.005 ? 'under 1%' : `${Math.round(effective * 100)}%`, note: 'sleep under a net that is intact' },
        { label: 'One infection leads to', value: infects(none.R0), note: `more with no nets; ${rule(none.R0)}` },
        { label: 'If every net were intact', value: infects(paper.Rc, 2), note: rule(paper.Rc) },
        { label: 'With torn nets counted out', value: infects(real.Rc, 2), note: rule(real.Rc) },
        { label: 'After three years', value: outOf100(last(real)), note: 'people carry malaria parasites' },
      ],
    };
  },
  keep: 2,
  doubt: {
    slot: 2,
    inputs: (p) => [
      { id: 'b', label: 'Chance that an infectious bite infects a person', lo: 20, hi: 50, unit: '%', basis: 'published' },
      { id: 'tau', label: 'Time the parasite needs in the mosquito', lo: 5, hi: 15, unit: ' days', basis: 'published' },
      { id: 'c', label: 'Chance that a bite on an infected person infects the mosquito', lo: 24, hi: 50, unit: '%', basis: 'example' },
      ...['biting', 'lifespan', 'recovery', 'kill'].filter((id) => p[id] > 0).map((id) => fifth(NETS, p, id)),
    ],
    one(p, drawn) {
      const q = { ...p, ...drawn, b: drawn.b / 100, c: drawn.c / 100 };
      const real = malariaPath(q, (p.usage / 100) * (p.intact / 100)).share;
      const paper = malariaPath(q, p.usage / 100).share;
      return { curve: real.map((v) => v * 100), main: real.at(-1)!, hit: real.at(-1)! - paper.at(-1)! >= 0.01 };
    },
    says: ({ low, high, hits, runs }) => `9 in 10 runs give between ${outOf100(low).replace(' in 100', '')} and ${outOf100(high)} people carrying parasites after three years. In ${hits} of ${runs} runs the torn nets cost at least 1 more in 100.`,
    why: () => `The two ranges marked “published” are those a review found in malaria models. For the bite that infects the mosquito, the range ends at the 5 times in 10 that this review gives. ${EXAMPLE}`,
    sources: () => [MANDAL, WHO_EBOLA],
  },
  grid: {
    title: 'More nets, or better nets?',
    sub: 'Each square is one simulated place, three years after the nets were given out. Its number says how many people in 100 carry malaria parasites.',
    counts: 'people who carry parasites',
    amount: (share) => `${outOf100(share)} people carry parasites`,
    x: { id: 'usage', label: 'People sleeping under a net', values: steps(0, 100, 10), says: (v) => `${v} in 100 people under a net` },
    ys: [{ id: 'intact', label: 'Nets still intact', values: steps(0, 100, 10), says: (v) => `${v} in 100 nets intact` }],
    *fill(p) {
      // Only the product of the two matters in this model, so each product is worked out once.
      const done = new Map<number, number>();
      for (const [col, usage] of this.x.values.entries()) {
        for (const [row, intact] of this.ys[0].values.entries()) {
          const both = usage * intact;
          if (!done.has(both)) done.set(both, malariaPath(p, both / 10_000).share.at(-1)!);
          yield { col, row, share: done.get(both)! };
        }
      }
    },
    reads(at) {
      const top = at.length - 1;
      const right = this.x.values.length - 1;
      if (at[0][0] < 0.01) return ['Malaria cannot last in this simulated place, even with no nets.'];
      const under = (i: number) => (this.x.values[i] === 100 ? 'everyone sleeps' : `${this.x.values[i]} in 100 sleep`);
      const enough = at[top].findIndex((v) => v < 0.01);
      if (enough < 0) return [`Nets alone are not enough in this simulated place. When everyone sleeps under an intact net, ${outOf100(at[top][right])} people still carry parasites after three years.`];
      const half = this.ys[0].values.indexOf(50);
      const torn = at[half].findIndex((v) => v < 0.01);
      return [
        `In this simulated place, with every net intact, fewer than 1 in 100 people carry parasites after three years when ${under(enough)} under a net.`,
        torn < 0
          ? `With half the nets torn, ${outOf100(at[half][right])} still carry parasites even when everyone sleeps under a net.`
          : `With half the nets torn, that takes ${this.x.values[torn]} in 100 people under a net.`,
      ];
    },
  },
};

// ------------------------------------------------------------------ 4. Detection sandbox: a rule in the style of EARS C2, on weekly counts

const WEEKS = 104;
const GAP = 2;
/** The rule never takes ordinary weeks to vary by less than this, or one quiet spell would make every week an alert. */
const LEAST_SD = 0.5;

/** The count in a week when `mean` cases are expected, for one random number. With the same luck, more expected cases never give fewer. */
function poissonAt(u: number, mean: number): number {
  let p = Math.exp(-mean);
  let sum = p;
  let k = 0;
  while (sum < u && k < 2000) {
    k++;
    p *= mean / k;
    sum += p;
  }
  return k;
}

export interface Detection {
  counts: number[];
  outbreak: boolean[];
  threshold: (number | null)[];
  flags: number[];
  hits: number[];
  falseAlarms: number;
  /** Ordinary weeks in which the rule could have raised an alert. The first weeks have too little history for a threshold. */
  ordinary: number;
}
export function detect(p: P, seed: number): Detection {
  const luck = rng(seed);
  const counts: number[] = [];
  const outbreak: boolean[] = [];
  for (let w = 1; w <= WEEKS; w++) {
    const usual = p.baseline * (1 + (p.season / 100) * Math.sin((2 * Math.PI * (w - 10)) / 52));
    // The middle of each week decides, so an outbreak of eight weeks covers exactly eight.
    const rel = (w - p.onset + 0.5) / p.duration;
    const active = rel > 0 && rel < 1;
    const extra = active ? p.baseline * (p.size - 1) * Math.sin(Math.PI * rel) : 0;
    outbreak.push(active);
    counts.push(poissonAt(luck(), Math.max(0.1, usual + extra)));
  }
  const threshold: (number | null)[] = [];
  const flags: number[] = [];
  for (let i = 0; i < WEEKS; i++) {
    const from = i - GAP - p.window;
    if (from < 0) {
      threshold.push(null);
      continue;
    }
    const past = counts.slice(from, i - GAP);
    const mean = past.reduce((a, b) => a + b, 0) / past.length;
    const sd = Math.sqrt(past.reduce((a, b) => a + (b - mean) ** 2, 0) / (past.length - 1));
    const limit = mean + p.k * Math.max(sd, LEAST_SD);
    threshold.push(limit);
    if (counts[i] > limit) flags.push(i);
  }
  return {
    counts,
    outbreak,
    threshold,
    flags,
    hits: flags.filter((i) => outbreak[i]),
    falseAlarms: flags.filter((i) => !outbreak[i]).length,
    ordinary: threshold.filter((t, i) => t != null && !outbreak[i]).length,
  };
}

const RULE: Param[] = [
  { id: 'k', label: 'Alert line', min: 1, max: 4, step: 0.25, value: 3, unit: ' SD above normal', group: 'The rule', help: 'SD, the standard deviation, measures how much ordinary weeks vary. A lower line finds more outbreaks and raises more false alarms.', tag: (v) => `line at ${trim(v)} SD` },
  { id: 'window', label: 'Weeks used to learn what is normal', min: 4, max: 12, step: 1, value: 7, unit: ' weeks', group: 'The rule', help: 'The two weeks just before are left out, so that a slow outbreak does not pass for normal.', tag: (v) => `learns from ${v} weeks` },
  { id: 'size', label: 'Cases at the peak', min: 1, max: 5, step: 0.1, value: 2.2, unit: '× usual', group: 'The outbreak', tag: (v) => `peak ${trim(v)}× usual` },
  { id: 'duration', label: 'It lasts', min: 2, max: 16, step: 1, value: 8, unit: ' weeks', group: 'The outbreak', tag: (v) => `lasts ${v} weeks` },
  { id: 'onset', label: 'It starts in week', min: 20, max: 95, step: 1, value: 70, group: 'The outbreak', tag: (v) => `starts in week ${v}` },
  { id: 'baseline', label: 'Usual cases per week', min: 2, max: 100, step: 1, value: 20, group: 'The place', tag: (v) => `${v} usual cases` },
  { id: 'season', label: 'Seasonal swing', min: 0, max: 80, step: 5, value: 30, unit: '%', group: 'The place', help: 'How far the high season rises above the average, and the low season falls below it.', zero: 'none', tag: (v) => (v ? `seasons ±${v}%` : 'no seasons') },
  { id: 'seed', label: 'Luck: random draw number', min: 1, max: 50, step: 1, value: 7, group: 'The place', help: 'Move it to see the same place with other luck.', tag: (v) => `draw ${v}` },
];

const detection: ModelDef = {
  id: 'detection',
  chartTitle: 'Cases and the alert line, week by week',
  params: RULE,
  scenarios: [
    {
      group: 'The rule',
      items: [
        { label: 'Standard: 3 SD', values: { k: 3, window: 7 } },
        { label: 'Sensitive: 2 SD', values: { k: 2, window: 7 } },
      ],
    },
    {
      group: 'The outbreak',
      items: [
        { label: 'Medium', values: { size: 2.2, duration: 8 } },
        { label: 'Small and slow', values: { size: 1.5, duration: 14 } },
        { label: 'Sharp', values: { size: 4, duration: 4 } },
      ],
    },
    {
      group: 'The place',
      items: [
        { label: 'Mild seasons', values: { season: 30 } },
        { label: 'Strong seasons', values: { season: 70 } },
      ],
    },
  ],
  equations: `For each week t:
  normal weeks  = weeks t-${GAP}-w to t-${GAP + 1}      w = weeks used to learn what is normal
  alert line(t) = mean(normal weeks) + k · SD(normal weeks)
  alert in week t if cases(t) > alert line(t)

The SD is never taken below ${LEAST_SD} cases.
Cases are random draws from a Poisson distribution around a seasonal average, with a bell-shaped outbreak added.`,
  run(p) {
    const d = detect(p, Math.round(p.seed) * 7919);
    const weeks = d.outbreak.filter(Boolean).length;
    const found = d.hits.length > 0;
    const delay = found ? d.hits[0] + 1 - p.onset : 0;
    const alarms = `${d.falseAlarms} false ${d.falseAlarms === 1 ? 'alarm' : 'alarms'} in ${d.ordinary} ordinary weeks`;
    const say = `${found ? `The rule finds this outbreak in its ${nth(delay + 1)} week.` : 'The rule misses this outbreak.'} It ${found ? 'also ' : ''}raises ${alarms}.`;
    // At 1 times the usual number no case is added, so there is nothing to find and every alert is a false alarm.
    const none = p.size === 1;
    const lined = d.threshold.filter((t) => t != null).length;
    const allFalse = `${d.flags.length} false ${d.flags.length === 1 ? 'alarm' : 'alarms'}`;
    const short = none ? `No outbreak, ${allFalse}` : `Outbreak ${found ? `found in week ${d.hits[0] + 1}` : 'missed'}, ${d.falseAlarms} false ${d.falseAlarms === 1 ? 'alarm' : 'alarms'}`;
    return {
      spec: {
        x: d.counts.map((_, i) => i + 1),
        xFmt: 'week',
        xLabel: 'Week',
        yLabel: 'Cases',
        marks: none ? [] : [{ x: p.onset, label: 'Outbreak starts' }],
        series: [
          { name: 'Cases', values: d.counts, kind: 'bar', slot: 'muted', flags: d.flags },
          { name: 'Alert line', values: d.threshold.map((t) => (t == null ? null : Math.floor(t))), slot: 'alert' },
        ],
      },
      say: none ? `There is no outbreak in this run. Every alert is a false alarm: ${d.flags.length} in ${lined} weeks.` : say,
      short,
      main: short.replace(/^Outbreak /, ''),
      readouts: none ? [
        { label: 'Outbreak found?', value: 'No outbreak', note: 'cases at the peak are as usual' },
        { label: 'False alarms', value: String(d.flags.length), note: `in ${lined} weeks with an alert line` },
      ] : [
        { label: 'Outbreak found?', value: found ? 'Yes' : 'No', note: found ? `first alert in week ${d.hits[0] + 1}` : 'no outbreak week crossed the alert line' },
        { label: 'Time to the first alert', value: !found ? 'none' : delay === 0 ? 'same week' : plural(delay, 'week'), note: 'after the outbreak starts' },
        { label: 'Outbreak weeks with an alert', value: `${d.hits.length} of ${weeks}` },
        { label: 'False alarms', value: String(d.falseAlarms), note: `in ${d.ordinary} ordinary weeks with an alert line` },
      ],
    };
  },
  keep: 1,
  doubt: {
    slot: 1,
    inputs: () => [],
    one(p, _drawn, i) {
      const d = detect(p, 1_000_003 + i * 7919);
      return { curve: d.counts, main: d.falseAlarms, hit: d.hits.length > 0 };
    },
    says: ({ low, high, hits, runs }, p) => p.size === 1
      ? `There is no outbreak here. Chance alone still raises an alert in weeks ${p.onset} to ${p.onset + p.duration - 1} in ${hits} of ${runs} runs.`
      : `With other luck the rule finds this outbreak in ${hits} of ${runs} runs. 9 in 10 runs raise between ${Math.round(low)} and ${Math.round(high)} false alarms.`,
    why: () => 'Here nothing is drawn from a range. Each run keeps your settings and draws every week’s cases again, so the band shows luck alone.',
    sources: () => [],
  },
};

export const models: Record<string, ModelDef> = { seir, cholera, 'malaria-nets': malaria, detection };

// ------------------------------------------------------------------ Helpers for the page

export const defaults = (def: ModelDef): P => Object.fromEntries(def.params.map((p) => [p.id, p.value]));

export function fmtParam(p: Param, v: number): string {
  if (v === 0 && p.zero) return p.zero;
  const n = Number.isInteger(p.step) ? Math.round(v).toLocaleString('en-GB') : trim(v);
  return `${n}${v === 1 && p.unit === ' days' ? ' day' : p.unit ?? ''}`;
}

/** Is this scenario what the sliders show? A plain comparison, so the right button is lit however the settings were reached. */
export const isOn = (s: Scenario, p: P): boolean => Object.entries(s.values).every(([id, v]) => Math.abs(p[id] - v) < 1e-9);

const matters = (d: Param, p: P): boolean => !d.needs || p[d.needs] > 0;
/** Where one group of sliders stands, in words: "R0 2.5, 5 days before infectious, infectious 6 days". */
export const groupSays = (def: ModelDef, group: string, p: P): string => def.params.filter((d) => d.group === group && matters(d, p)).map((d) => d.tag(p[d.id])).join(', ');
/** The groups of sliders in order, each with its ready-made settings if it has any. */
export const groupsOf = (def: ModelDef) => [...new Set(def.params.map((d) => d.group))].map((group) => ({
  group,
  params: def.params.filter((d) => d.group === group),
  items: def.scenarios.find((g) => g.group === group)?.items ?? [],
}));

/** The label of a kept run: the first sliders, which hold the response or the rule, and anything else that is not at its default. */
export function runLabel(def: ModelDef, p: P): string {
  const main = def.params[0].group;
  return def.params.filter((d) => matters(d, p) && (d.group === main ? p[d.id] !== 0 || d.id === 'start' : p[d.id] !== d.value)).map((d) => d.tag(p[d.id])).join(', ');
}

/** The settings that differ from the defaults, for the address of a link. */
export const changed = (def: ModelDef, p: P): [string, string][] => def.params.filter((d) => p[d.id] !== d.value).map((d) => [d.id, trim(p[d.id], 4)]);
