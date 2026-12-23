/**
 * The many runs behind two pictures in the Model Lab: "Show the doubt", which repeats a model
 * with uncertain inputs, and the grid of every choice. Both hand out their work one run at a
 * time, so the page can stop between runs and a cheap phone never freezes.
 */
import type { Draw, Grid, ModelDef, P, Uncertain } from '../models/registry';
import { rng, quantileSorted } from './stats.ts';

export const RUNS = 200;
const SEED = 2030;

/**
 * Numbers between 0 and 1, one row per run and one column per input. Each input's range is cut into
 * as many slices as there are runs, and every slice is used once (Latin hypercube sampling). That
 * covers the range evenly, so 200 runs give a steady answer. The seed is fixed: the same settings
 * always give the same runs, and moving one slider moves the band smoothly.
 */
export function evenDraws(runs: number, inputs: number, seed = SEED): number[][] {
  const luck = rng(seed);
  const rows = Array.from({ length: runs }, () => new Array<number>(inputs));
  for (let j = 0; j < inputs; j++) {
    const order = Array.from({ length: runs }, (_, i) => i);
    for (let i = runs - 1; i > 0; i--) {
      const k = Math.floor(luck() * (i + 1));
      [order[i], order[k]] = [order[k], order[i]];
    }
    for (let i = 0; i < runs; i++) rows[i][j] = (order[i] + luck()) / runs;
  }
  return rows;
}

/** Runs the model again and again with drawn inputs, one run at a time. */
export function* doubtRuns(def: ModelDef, p: P, runs = RUNS): Generator<Draw> {
  const inputs = def.doubt.inputs(p);
  const draws = evenDraws(runs, inputs.length);
  for (let i = 0; i < runs; i++) {
    const drawn = Object.fromEntries(inputs.map((u, j) => [u.id, u.lo + draws[i][j] * (u.hi - u.lo)]));
    yield def.doubt.one(p, drawn, i);
  }
}

export interface DoubtResult { lo: number[]; hi: number[]; low: number; high: number; hits: number; runs: number; says: string }
/** The band that holds 9 runs in 10 on each day, and what the runs say in words. */
export function doubtSummary(def: ModelDef, p: P, draws: Draw[]): DoubtResult {
  const runs = draws.length;
  const days = draws[0].curve.length;
  const column = new Float64Array(runs);
  const lo: number[] = [];
  const hi: number[] = [];
  for (let d = 0; d < days; d++) {
    for (let i = 0; i < runs; i++) column[i] = draws[i].curve[d];
    column.sort();
    lo.push(quantileSorted(column as unknown as number[], 0.05));
    hi.push(quantileSorted(column as unknown as number[], 0.95));
  }
  const mains = Float64Array.from(draws, (x) => x.main).sort() as unknown as number[];
  const low = quantileSorted(mains, 0.05);
  const high = quantileSorted(mains, 0.95);
  const hits = draws.filter((x) => x.hit).length;
  return { lo, hi, low, high, hits, runs, says: def.doubt.says({ low, high, hits, runs }, p) };
}

/** "People one case infects (R0): 2 to 3". */
export function rangeText(u: Uncertain): string {
  const wide = u.hi - u.lo;
  const d = wide < 1 ? 2 : wide < 10 ? 1 : 0;
  const f = (v: number) => (+v.toFixed(d)).toLocaleString('en-GB');
  const unit = u.unit ?? '';
  return unit === '%' ? `${f(u.lo)}% to ${f(u.hi)}%` : `${f(u.lo)} to ${f(u.hi)}${unit}`;
}

// ------------------------------------------------------------------ The grid

/** Edges between the five colours, as shares of people. The same for every setting, so two pictures can be compared. */
export const EDGES = [0.01, 0.1, 0.25, 0.5];
export const EDGE_LABELS = ['fewer than 1 in 100', '1 to 9 in 100', '10 to 24 in 100', '25 to 49 in 100', '50 or more in 100'];
/** 1 to 5, light to dark. */
export const classOf = (share: number): number => 1 + EDGES.filter((e) => share >= e).length;

export const emptyGrid = (g: Grid, axis: number): number[][] => g.ys[axis].values.map(() => new Array<number>(g.x.values.length).fill(NaN));
/** The whole grid in one go, for the build and the tests. The browser fills it in slices. */
export function fullGrid(g: Grid, p: P, axis: number): number[][] {
  const at = emptyGrid(g, axis);
  for (const c of g.fill(p, axis)) at[c.row][c.col] = c.share;
  return at;
}
