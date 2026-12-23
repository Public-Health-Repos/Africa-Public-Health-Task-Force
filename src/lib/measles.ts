/**
 * One child with measles joins a group of children vaccinated at a country's real
 * rates. What happens next is worked out thousands of times.
 *
 * A Reed-Frost chain of infection: time moves in generations of about 12 days, and
 * each unprotected child escapes each infected child independently. The figures
 * that drive it come from published reviews (see SOURCES).
 *
 * Plain functions: the same code runs at build, in the browser and in the tests.
 */
import { binomial, quantileSorted, rng, sorted, type Rng } from './stats.ts';

export const SOURCES = {
  /** One dose at 9 to 11 months, verified and laboratory confirmed: median 84.0%, middle half of studies 72.0% to 95.0%. */
  oneDose: { middle: 0.84, low: 0.72, high: 0.95, doi: '10.1093/infdis/jir102', cite: 'Uzicanin and Zimmerman, 2011' },
  /** Two doses: median 94.1%, middle half of studies 88.3% to 98.3%. */
  twoDoses: { middle: 0.941, low: 0.883, high: 0.983, doi: '10.1093/infdis/jir102', cite: 'Uzicanin and Zimmerman, 2011' },
  /** Often cited as 12 to 18; the review found a wider spread. */
  spread: { middle: 15, low: 12, high: 18, doi: '10.1016/S1473-3099(17)30307-9', cite: 'Guerra and others, 2017' },
  /** Days from one case's symptoms to the next case's. */
  generationDays: { value: 11.7, doi: '10.1093/aje/kwu209', cite: 'Vink, Bootsma and Wallinga, 2014' },
} as const;

export interface Setup {
  /** Children in the group, not counting the one who arrives infected. */
  size: number;
  /** Share with at least one dose, and with two (0 to 1). Two can never exceed one. */
  dose1: number;
  dose2: number;
  /** Fixed values, or null to draw each run from the published range. */
  spread?: number | null;
}

/** Children 0 = no dose, 1 = one dose, 2 = two doses; `open` = not protected. */
export interface Child { doses: 0 | 1 | 2; open: boolean; caught: number }

const between = (r: Rng, lo: number, hi: number) => lo + (hi - lo) * r();
const settle = (s: Setup) => ({ d1: Math.min(1, Math.max(0, s.dose1)), d2: Math.min(Math.max(0, s.dose2), Math.min(1, Math.max(0, s.dose1))) });

/** Share of children left unprotected, using the middle published values. */
export function unprotected(s: Setup): number {
  const { d1, d2 } = settle(s);
  return 1 - (d2 * SOURCES.twoDoses.middle + (d1 - d2) * SOURCES.oneDose.middle);
}
/** How many children each case would infect at the start, on average. */
export const firstSpread = (s: Setup): number => (s.spread ?? SOURCES.spread.middle) * unprotected(s);

/** One run that keeps every child, for the picture. `caught` is the generation a child was infected in, or -1. */
export function classroom(s: Setup, seed: number): { children: Child[]; generations: number[] } {
  const r = rng(seed);
  const { d1, d2 } = settle(s);
  const v1 = between(r, SOURCES.oneDose.low, SOURCES.oneDose.high);
  const v2 = between(r, SOURCES.twoDoses.low, SOURCES.twoDoses.high);
  const R = s.spread ?? between(r, SOURCES.spread.low, SOURCES.spread.high);
  const p = Math.min(1, R / s.size);
  const children: Child[] = Array.from({ length: s.size }, () => {
    const u = r();
    const doses: Child['doses'] = u < d2 ? 2 : u < d1 ? 1 : 0;
    const safe = doses === 2 ? r() < v2 : doses === 1 ? r() < v1 : false;
    return { doses, open: !safe, caught: -1 };
  });
  const generations = [1];
  let ill = 1;
  for (let g = 1; ill > 0; g++) {
    const risk = 1 - (1 - p) ** ill;
    ill = 0;
    for (const c of children) if (c.open && c.caught < 0 && r() < risk) { c.caught = g; ill++; }
    if (ill) generations.push(ill);
  }
  return { children, generations };
}

export interface Outcomes {
  runs: number;
  /** Children infected in each run, smallest to largest, not counting the first child. */
  totals: number[];
  middle: number;
  low: number;
  high: number;
  /** Share of runs with ten or more infected children. */
  large: number;
  /** Share of runs in which nobody else caught it. */
  none: number;
  /** Middle length in days, for runs where it spread. */
  days: number;
}

/** Many runs, counting only totals. Each run draws the vaccine's protection and the spread afresh. */
export function outbreaks(s: Setup, runs = 2000, seed = 1): Outcomes {
  const r = rng(seed);
  const { d1, d2 } = settle(s);
  const totals: number[] = [];
  const lengths: number[] = [];
  let large = 0;
  let none = 0;
  for (let k = 0; k < runs; k++) {
    const v1 = between(r, SOURCES.oneDose.low, SOURCES.oneDose.high);
    const v2 = between(r, SOURCES.twoDoses.low, SOURCES.twoDoses.high);
    const R = s.spread ?? between(r, SOURCES.spread.low, SOURCES.spread.high);
    const p = Math.min(1, R / s.size);
    let open = binomial(r, s.size, 1 - (d2 * v2 + (d1 - d2) * v1));
    let ill = 1;
    let total = 0;
    let gens = 0;
    while (ill > 0 && open > 0) {
      ill = binomial(r, open, 1 - (1 - p) ** ill);
      open -= ill;
      total += ill;
      if (ill) gens++;
    }
    totals.push(total);
    if (total >= 10) large++;
    if (total === 0) none++;
    else lengths.push(gens * SOURCES.generationDays.value);
  }
  const t = sorted(totals);
  return {
    runs, totals: t,
    middle: quantileSorted(t, 0.5), low: quantileSorted(t, 0.1), high: quantileSorted(t, 0.9),
    large: large / runs, none: none / runs,
    days: lengths.length ? quantileSorted(sorted(lengths), 0.5) : 0,
  };
}

/** Exact chances of each final size for a small group, by working through every chain. Used to test the simulation. */
export function exactFinalSize(size: number, p: number): number[] {
  const memo = new Map<string, number[]>();
  const choose = (n: number, k: number) => { let c = 1; for (let i = 0; i < k; i++) c = (c * (n - i)) / (i + 1); return c; };
  const go = (open: number, ill: number): number[] => {
    const id = `${open}|${ill}`;
    const known = memo.get(id);
    if (known) return known;
    const out = new Array<number>(open + 1).fill(0);
    if (ill === 0 || open === 0) { out[0] = 1; return out; }
    const risk = 1 - (1 - p) ** ill;
    for (let k = 0; k <= open; k++) {
      const chance = choose(open, k) * risk ** k * (1 - risk) ** (open - k);
      if (k === 0) { out[0] += chance; continue; }
      go(open - k, k).forEach((q, more) => { out[k + more] += chance * q; });
    }
    memo.set(id, out);
    return out;
  };
  return go(size, 1);
}
