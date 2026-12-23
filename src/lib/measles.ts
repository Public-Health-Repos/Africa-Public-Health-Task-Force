import { rng, type Rng } from './stats.ts';

/**
 * One child with measles walks into a school. How many others catch it?
 *
 * A Reed and Frost chain of infection. The outbreak moves in rounds of about 12 days, and in each round every
 * child without protection can catch measles from each child who fell ill in the round before.
 *
 * Runs are numbered, and the number fixes the luck of a run before anybody falls ill: how well the vaccine works,
 * how far measles spreads and, for every child, whether a dose takes and how much contact it takes to infect it.
 * Drawing all of that first gives the same chances as drawing it round by round (the tests check this against exact
 * answers). It also means that one run can be played at two levels of coverage with the same children and the same
 * luck, so the vaccine is the only difference between them, and more vaccine can never make a run worse.
 *
 * Nothing here reads data or touches a page: the build, the browser and the tests run this same code.
 */

/** Where the numbers come from. Each was read in the paper itself or in its abstract. */
export const SOURCES = {
  /**
   * One dose at 9 to 11 months. The better-checked results, with the dose on record and measles confirmed in a laboratory: median 84.0%,
   * middle half 72.0% to 95.0%. All results together (`all`): median 77.0%, middle half 62% to 91%.
   */
  oneDose: { middle: 0.84, low: 0.72, high: 0.95, all: { middle: 0.77, low: 0.62, high: 0.91 }, doi: '10.1093/infdis/jir102', cite: 'Uzicanin and Zimmerman, 2011' },
  /** Two doses, all results: median 94.1%, middle half 88.3% to 98.3%. The review’s summary does not say how old the children were at the first. */
  twoDoses: { middle: 0.941, low: 0.883, high: 0.983, doi: '10.1093/infdis/jir102', cite: 'Uzicanin and Zimmerman, 2011' },
  /** Often cited as 12 to 18; the review found a wider spread. */
  spread: { middle: 15, low: 12, high: 18, doi: '10.1016/S1473-3099(17)30307-9', cite: 'Guerra and others, 2017' },
  /** The same number inside one German school: 30.8, with a 95% range of 23.6 to 40.4. */
  inSchool: { middle: 30.8, low: 23.6, high: 40.4, doi: '10.1098/rsif.2010.0086', cite: 'van Boven and others, 2010' },
  /**
   * One outbreak in a French school, two doses: 83.3% (95% range 74.3 to 89.2) in children whose first dose came at 9 to 11 months,
   * 96.4% (91.4 to 98.5) in those who had it from 12 months, and 94.2% (92.2 to 95.7) in all pupils.
   */
  french: { early: { middle: 0.83, low: 0.74, high: 0.89 }, later: { middle: 0.96 }, all: { middle: 0.94 }, doi: '10.2807/1560-7917.ES.2025.30.46.2500130', cite: 'Bénet and others, 2025' },
  /**
   * The other side of the French result. Two doses with the first one before 9 months: 95% (95% range 89 to 100), pooled from two studies.
   * The review grades this evidence as very low in quality.
   */
  earlyDose: { middle: 0.95, low: 0.89, high: 1, doi: '10.1016/S1473-3099(19)30396-2', cite: 'Nic Lochlainn and others, 2019' },
  /** Days from one case's symptoms to the next case's. */
  generationDays: { value: 11.7, doi: '10.1093/aje/kwu209', cite: 'Vink, Bootsma and Wallinga, 2014' },
} as const;

/** How many schools the page simulates. A run is known by its number, from 1 to this. */
export const RUNS = 2000;
/** The page calls an outbreak large when at least one child in ten catches measles: 10 in a school of 100. */
export const largeFrom = (size: number): number => Math.ceil(size / 10);
/** The share of children with both doses that WHO asks for. */
export const WHO_LEVEL = 0.95;
/** A round in whole days: the 11.7 above, rounded. */
export const ROUND_DAYS = Math.round(SOURCES.generationDays.value);
export const dayOf = (round: number): number => round * ROUND_DAYS;

export interface Setup {
  /** Children in the school, not counting the one who arrives with measles. */
  size: number;
  /** Share with at least one dose, and with both (0 to 1). The second can never be above the first. */
  dose1: number;
  dose2: number;
  /** What if a campaign had reached this share of the children? Each one it reaches gets one more dose. Left out, there was none. */
  camp?: number;
  /** Fixed values. Left out or null, each run draws its own from the published range. */
  spread?: number | null;
  works1?: number | null;
  works2?: number | null;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const settle = (s: Setup) => { const d1 = clamp(s.dose1, 0, 1); return { d1, d2: clamp(s.dose2, 0, d1) }; };

/** Whole children with both doses, with only one, and with none, from routine services. */
export function doses(s: Setup): { both: number; one: number; none: number } {
  const { d1, d2 } = settle(s);
  const any = Math.round(s.size * d1);
  const both = Math.min(any, Math.round(s.size * d2));
  return { both, one: any - both, none: s.size - any };
}
/** Whole children a campaign reaches. */
export const reached = (s: Setup): number => Math.round(s.size * clamp(s.camp ?? 0, 0, 1));
/** The same school with 95% of children given both doses, and no campaign. A first dose that already reaches more children stays as it is. */
export const atWho = (s: Setup): Setup => ({ ...s, camp: 0, dose1: Math.max(WHO_LEVEL, s.dose1), dose2: WHO_LEVEL });

/** The share of children that one dose and two protect, in the middle study or as fixed by the reader. */
export const works = (s: Pick<Setup, 'works1' | 'works2'>) => {
  const one = s.works1 ?? SOURCES.oneDose.middle;
  const two = s.works2 ?? SOURCES.twoDoses.middle;
  // As in a run: if a reader fixes one of the two, the other gives way.
  return two >= one ? { one, two } : s.works1 == null ? { one: two, two } : { one, two: one };
};
/** Expected share of children without protection, with the vaccine working as in the middle study. */
export function unprotected(s: Setup): number {
  const { d1, d2 } = settle(s);
  const c = clamp(s.camp ?? 0, 0, 1);
  const w = works(s);
  return 1 - ((d2 + (d1 - d2) * c) * w.two + ((d1 - d2) * (1 - c) + (1 - d1) * c) * w.one);
}
/** How many others the first child infects, on average, in this school. */
export const firstSpread = (s: Setup): number => (s.spread ?? SOURCES.spread.middle) * unprotected(s);

// ------------------------------------------------------------------ The luck of a run

/**
 * Runs read one long list of random numbers, 8,192 places each, so no two runs share a number.
 * (The generator moves by this constant with every draw, so a run's place on the list is a multiplication.)
 */
const PLACES = 8192;
const luckOf = (run: number, from = 0): Rng => rng(Math.imul(run * PLACES + from, 0x6d2b79f5));
/** Puts the numbers from 0 up in a random order. */
function shuffle<T extends number[] | Uint16Array>(list: T, r: Rng): T {
  for (let i = 0; i < list.length; i++) list[i] = i;
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}

/** What a run has in store, before coverage comes into it. Children are listed in the order in which they would be vaccinated. */
interface Luck {
  /** 0 to 1: where in the published ranges this run's vaccine sits. One number for both doses, so two never protect less than one. */
  vaccine: number;
  spread: number;
  /** A dose protects this child if this is below the share of children it protects. */
  takes: Float64Array;
  /** The child falls ill once its chance of having escaped so far is no more than this. */
  gives: Float64Array;
  /** Each child's place in the order in which a campaign would reach them. A larger campaign goes further down the same list. */
  queue: Uint16Array;
  rest: Rng;
}
function draw(run: number, size: number, campaign: boolean, into?: Luck): Luck {
  const r = luckOf(run);
  const l = into ?? { vaccine: 0, spread: 0, takes: new Float64Array(size), gives: new Float64Array(size), queue: new Uint16Array(size), rest: r };
  l.vaccine = r();
  l.spread = r();
  for (let i = 0; i < size; i++) { l.takes[i] = r(); l.gives[i] = r(); }
  l.rest = r;
  // From the second half of the run's numbers, so a campaign changes nothing else about the run.
  if (campaign) shuffle(l.queue, luckOf(run, PLACES / 2));
  return l;
}
const along = (range: { low: number; high: number }, at: number) => range.low + (range.high - range.low) * at;
/** This run's own values: the share of children that one dose and two doses protect, and the chance that one ill child infects one other. */
function values(s: Setup, l: Luck) {
  const fixed1 = s.works1 ?? null;
  const fixed2 = s.works2 ?? null;
  let one = fixed1 ?? along(SOURCES.oneDose, l.vaccine);
  let two = fixed2 ?? along(SOURCES.twoDoses, l.vaccine);
  // If a reader fixes one of the two, the other gives way.
  if (two < one) { if (fixed1 == null) one = two; else two = one; }
  const spread = s.spread ?? along(SOURCES.spread, l.spread);
  return { one, two, spread, chance: Math.min(1, spread / s.size) };
}

// ------------------------------------------------------------------ One run, child by child

export interface Child {
  /** From routine services and a campaign together. A third dose counts as two. */
  doses: 0 | 1 | 2;
  /** One of these doses came from the campaign. */
  camp: boolean;
  /** Can catch measles: never vaccinated, or the vaccine did not take. */
  open: boolean;
  /** The round in which this child fell ill, or -1. */
  caught: number;
  /** Seat of the child who infected this one. -1 is the child who walked in, and -2 means nobody. */
  by: number;
}
export interface Picture {
  /** In order of seats. Seat 7 holds the same child in every picture of the same run. */
  children: Child[];
  /** Newly ill in each round. Round 0 is the child who walked in. */
  generations: number[];
  /** How many of the school's children caught measles. */
  total: number;
  works1: number;
  works2: number;
  spread: number;
}

/**
 * One run with every child in it, for the picture.
 *
 * The model says how many ill children each child met, and nothing about which one passed it on: all of them were
 * equally likely. So the page draws one of them at random. Seats are drawn too. Both use numbers of their own,
 * after the ones that decide who falls ill, so they never change the result.
 */
export function classroom(s: Setup, run: number): Picture {
  const more = reached(s);
  const l = draw(run, s.size, more > 0);
  const v = values(s, l);
  const has = doses(s);
  const pick = Array.from({ length: s.size }, () => l.rest());
  const seat = shuffle(new Array<number>(s.size).fill(0), l.rest);

  const kids: Child[] = Array.from({ length: s.size }, (_, i) => {
    const routine = i < has.both ? 2 : i < has.both + has.one ? 1 : 0;
    const camp = routine < 2 && l.queue[i] < more;
    const n = (routine + (camp ? 1 : 0)) as Child['doses'];
    return { doses: n, camp, open: !(n === 2 ? l.takes[i] < v.two : n === 1 ? l.takes[i] < v.one : false), caught: -1, by: -2 };
  });
  const generations = [1];
  let source = [-1];
  let total = 0;
  let escape = 1;
  for (let round = 1; source.length; round++) {
    for (let k = 0; k < source.length; k++) escape *= 1 - v.chance;
    const fresh: number[] = [];
    kids.forEach((c, i) => {
      if (!c.open || c.caught >= 0 || l.gives[i] < escape) return;
      c.caught = round;
      c.by = source[Math.floor(pick[i] * source.length)];
      fresh.push(seat[i]);
    });
    total += fresh.length;
    if (fresh.length) generations.push(fresh.length);
    source = fresh;
  }
  const children = new Array<Child>(s.size);
  kids.forEach((c, i) => { children[seat[i]] = c; });
  return { children, generations, total, works1: v.one, works2: v.two, spread: v.spread };
}

// ------------------------------------------------------------------ Many runs, counting only

export interface Outcomes {
  runs: number;
  /** Children who caught measles in each run, in the order of the runs, not counting the one who walked in. */
  totals: number[];
  /** How many runs ended with 0, 1, 2 and so on. */
  counts: number[];
  mean: number;
  /** At least half of the runs ended with this many or fewer. */
  middle: number;
  /** At least 9 in 10 runs ended between these two, both included. */
  low: number;
  high: number;
  /** Share of runs in which at least one child in ten caught it. */
  large: number;
  /** Share of runs in which nobody else caught it. */
  none: number;
}

/** Works on one run at a time without making anything new, because a cheap phone has to do this thousands of times. */
function counter(size: number, campaign: boolean) {
  const list = new Float64Array(size);
  const luck: Luck = draw(0, size, false);
  return {
    turn: (run: number) => { draw(run, size, campaign, luck); },
    total(s: Setup): number {
      const v = values(s, luck);
      const has = doses(s);
      const any = has.both + has.one;
      const more = reached(s);
      let left = 0;
      for (let i = 0; i < size; i++) {
        const n = (i < has.both ? 2 : i < any ? 1 : 0) + (luck.queue[i] < more ? 1 : 0);
        if (n === 0 || luck.takes[i] >= (n > 1 ? v.two : v.one)) list[left++] = luck.gives[i];
      }
      let total = 0;
      let escape = 1 - v.chance;
      for (;;) {
        let fresh = 0;
        for (let k = 0; k < left;) if (list[k] >= escape) { list[k] = list[--left]; fresh++; } else k++;
        if (!fresh) return total;
        total += fresh;
        for (let k = 0; k < fresh; k++) escape *= 1 - v.chance;
      }
    },
  };
}
/** The smallest number that at least this share of runs did not go above. */
export function upTo(counts: number[], share: number): number {
  const want = share * counts.reduce((a, b) => a + b, 0) - 1e-9;
  let sum = 0;
  for (let k = 0; k < counts.length; k++) if ((sum += counts[k]) >= want) return k;
  return counts.length - 1;
}
export function summary(totals: number[], size: number): Outcomes {
  const counts = new Array<number>(size + 1).fill(0);
  let sum = 0;
  let large = 0;
  for (const t of totals) { counts[t]++; sum += t; if (t >= largeFrom(size)) large++; }
  const runs = totals.length;
  return { runs, totals, counts, mean: sum / runs, middle: upTo(counts, 0.5), low: upTo(counts, 0.05), high: upTo(counts, 0.95), large: large / runs, none: counts[0] / runs };
}

/** The numbers behind the page for one setting: this school, the same school at 95%, and the chance of a large outbreak at every coverage, with the school's campaign and without one. */
export interface Study { here: Outcomes; who: Outcomes; curve: number[]; plain: number[] }
/** What to count besides this school. */
export interface Parts { who?: boolean; curve?: boolean; plain?: boolean }

/**
 * Runs the schools a few at a time. The page takes a step, looks at the clock, and lets the phone breathe.
 *
 * `curve[x]` is the share of runs that turn into a large outbreak when x% of children have had both doses. The first
 * dose stays as it is until the second reaches it, then rises with it. In one run more vaccine never means more ill
 * children, so each run has one coverage at which it stops being large, and seven guesses find it among 101.
 */
export function* study(s: Setup, parts: Parts = {}, runs = RUNS, first = 1): Generator<number, Study> {
  const c = counter(s.size, reached(s) > 0);
  const who = atWho(s);
  const large = largeFrom(s.size);
  const here: number[] = [];
  const there: number[] = [];
  const line = (on: boolean | undefined, camp: number | undefined) => (on ? { at: { ...s, camp }, stops: new Array<number>(102).fill(0) } : null);
  const lines = { curve: line(parts.curve, s.camp), plain: line(parts.plain, 0) };
  for (let k = 0; k < runs; k++) {
    c.turn(first + k);
    here.push(c.total(s));
    if (parts.who) there.push(c.total(who));
    for (const l of [lines.curve, lines.plain]) if (l) {
      let lo = 0;
      let hi = 101;
      while (lo < hi) {
        const x = (lo + hi) >> 1;
        if (c.total({ ...l.at, dose1: Math.max(s.dose1, x / 100), dose2: x / 100 }) >= large) lo = x + 1; else hi = x;
      }
      l.stops[lo]++;
    }
    yield k + 1;
  }
  const shares = (l: ReturnType<typeof line>) => { let still = runs; return l ? l.stops.slice(0, 101).map((n) => (still -= n) / runs) : []; };
  return { here: summary(here, s.size), who: summary(there, s.size), curve: shares(lines.curve), plain: shares(lines.plain) };
}
/** The run the page opens with: one that ended in the middle, and in the other school as near the middle as such runs come. */
export function middleRun(here: Outcomes, who: Outcomes): number {
  let best = 1;
  let far = Infinity;
  here.totals.forEach((t, i) => {
    const d = Math.abs(who.totals[i] - who.middle);
    if (t === here.middle && d < far) { far = d; best = i + 1; }
  });
  return best;
}
const finish = <T>(g: Generator<unknown, T>): T => { for (;;) { const step = g.next(); if (step.done) return step.value; } };
export const studyNow = (s: Setup, parts: Parts = {}, runs = RUNS, first = 1): Study => finish(study(s, parts, runs, first));
export const outbreaks = (s: Setup, runs = RUNS, first = 1): Outcomes => studyNow(s, {}, runs, first).here;

// ------------------------------------------------------------------ Exact answers, to test the simulation

/** Chance of k in n, for every k. */
function binomials(n: number, p: number): number[] {
  let row = [1];
  for (let i = 0; i < n; i++) { const next = new Array<number>(row.length + 1).fill(0); row.forEach((q, k) => { next[k] += q * (1 - p); next[k + 1] += q * p; }); row = next; }
  return row;
}
/** Exact chances of each final size among `size` children without protection, by working through every chain. */
export function exactFinalSize(size: number, p: number): number[] {
  // at[open][ill]: the chance that the outbreak passes through this point.
  const at = Array.from({ length: size + 1 }, () => new Array<number>(size + 2).fill(0));
  const out = new Array<number>(size + 1).fill(0);
  at[size][1] = 1;
  for (let open = size; open >= 0; open--) for (let ill = 1; ill <= size + 1; ill++) {
    const here = at[open][ill];
    if (!here) continue;
    binomials(open, 1 - (1 - p) ** ill).forEach((q, k) => { if (k) at[open - k][k] += here * q; else out[size - open] += here * q; });
  }
  return out;
}
/** Exact chances of each final size for a whole school, when all three values are fixed. */
export function exactSchool(s: Setup & { spread: number; works1: number; works2: number }): number[] {
  const has = doses(s);
  const missed1 = binomials(has.one, 1 - s.works1);
  const missed2 = binomials(has.both, 1 - s.works2);
  const open = new Array<number>(s.size + 1).fill(0);
  missed1.forEach((a, i) => missed2.forEach((b, j) => { open[has.none + i + j] += a * b; }));
  const out = new Array<number>(s.size + 1).fill(0);
  open.forEach((q, n) => { if (q > 1e-12) exactFinalSize(n, Math.min(1, s.spread / s.size)).forEach((w, k) => { out[k] += q * w; }); });
  return out;
}

// ------------------------------------------------------------------ Which coverage belongs to a school

/** The school on the page: children aged 6 to 11. */
export const AGES = { from: 6, to: 11 } as const;

/**
 * The estimate by WHO and UNICEF for a year is about the children who were one year old in it, and a school holds several
 * such years. So the page takes its own average of the years in which its children were one, in whole percent like the estimates.
 */
export function schoolYears(latest: number): { in: number; from: number; to: number } {
  const now = latest + 1;
  return { in: now, from: now - AGES.to + 1, to: now - AGES.from + 1 };
}
/** The average over the years asked for, or null if a year is missing. */
export function yearsAverage(series: [number, number][], from: number, to: number): number | null {
  const v = series.filter(([y]) => y >= from && y <= to);
  return v.length === to - from + 1 ? Math.round(v.reduce((a, [, x]) => a + x, 0) / v.length) : null;
}
