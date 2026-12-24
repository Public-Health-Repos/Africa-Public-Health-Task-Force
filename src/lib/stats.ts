/**
 * The statistics behind the site's ranges, ranks, comparisons and simulations.
 *
 * Plain functions with no page or browser code in them, so the same code runs when
 * the site is built, in the reader's browser, and in the tests (tests/stats.test.ts).
 * What each one assumes is written in src/lib/methods.ts and shown on /methods/.
 */

export const mean = (a: number[]): number => a.reduce((s, v) => s + v, 0) / a.length;

/** Quantile of a sorted list, with straight lines between points (type 7, the default in R and NumPy). */
export function quantileSorted(s: number[], q: number): number {
  if (!s.length) return NaN;
  const h = (s.length - 1) * q;
  const i = Math.floor(h);
  return i + 1 < s.length ? s[i] + (h - i) * (s[i + 1] - s[i]) : s[i];
}
export const sorted = (a: number[]): number[] => a.slice().sort((x, y) => x - y);
export const quantile = (a: number[], q: number): number => quantileSorted(sorted(a), q);
/** The middle of 37.2 and 37.5 is 37.35. Added up in a computer it is 37.349999999999994, which would be printed as 37.3. */
export const median = (a: number[]): number => Number(quantile(a, 0.5).toPrecision(15));

// ------------------------------------------------------------------ Random numbers

/** A turn of the text into a number, so that the same choice always gives the same draw. */
export function seedOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export type Rng = () => number;
/** Repeatable random numbers between 0 and 1 (mulberry32). */
export function rng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One draw from the standard normal curve (Box and Muller). */
export function normal(r: Rng): number {
  let u = 0;
  while (u === 0) u = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}

/** How many of `n` independent chances of size `p` come up. Exact. */
export function binomial(r: Rng, n: number, p: number): number {
  if (p <= 0 || n <= 0) return 0;
  if (p >= 1) return n;
  let k = 0;
  for (let i = 0; i < n; i++) if (r() < p) k++;
  return k;
}

// ------------------------------------------------------------------ Published ranges

/** Standard normal quantiles for the levels WHO and its partners publish. */
export const Z: Record<number, number> = { 80: 1.2815515655, 90: 1.644853627, 95: 1.9599639845 };

/**
 * One plausible value, given a published figure and its published range.
 *
 * Ranges are often lopsided, so each side has its own width: half the draws fall
 * below the figure and half above, and the share of draws outside each end matches
 * the published level exactly.
 */
export function drawFromRange(r: Rng, value: number, lo: number, hi: number, level: number): number {
  const z = Math.abs(normal(r)) / Z[level];
  const v = r() < 0.5 ? value - z * (value - lo) : value + z * (hi - value);
  return Math.max(0, v);
}

export interface Ranged { id: string; value: number; lo?: number; hi?: number }
export interface RankRange { id: string; rank: number; lo: number; hi: number }

/**
 * The range of places a country could hold, once the uncertainty in every
 * country's figure is allowed for. Each run draws one plausible value for every
 * country and ranks them; the range is the middle 90% of the places it took.
 * `best` says which end is place 1. Follows Marshall and Spiegelhalter (1998).
 */
export function rankRanges(items: Ranged[], best: 'low' | 'high', level: number, runs = 1000, seed = 1): RankRange[] {
  const r = rng(seed);
  const dir = best === 'low' ? 1 : -1;
  const n = items.length;
  const places: Uint16Array[] = items.map(() => new Uint16Array(runs));
  const draw = new Float64Array(n);
  const order = Array.from({ length: n }, (_, i) => i);
  for (let k = 0; k < runs; k++) {
    for (let i = 0; i < n; i++) {
      const it = items[i];
      draw[i] = it.lo != null && it.hi != null ? drawFromRange(r, it.value, it.lo, it.hi, level) : it.value;
    }
    order.sort((a, b) => dir * (draw[a] - draw[b]) || a - b);
    for (let p = 0; p < n; p++) places[order[p]][k] = p + 1;
  }
  const now = items.map((_, i) => i).sort((a, b) => dir * (items[a].value - items[b].value) || a - b);
  const rank = new Array<number>(n);
  now.forEach((i, p) => (rank[i] = p + 1));
  return items.map((it, i) => {
    const s = Array.from(places[i]).sort((a, b) => a - b);
    return { id: it.id, rank: rank[i], lo: Math.round(quantileSorted(s, 0.05)), hi: Math.round(quantileSorted(s, 0.95)) };
  });
}

/**
 * The place one country takes in each run of `rankRanges`, one run at a time, so a reader can watch
 * the range being built. With the same seed the draws are the same, so 1,000 of them give the same range.
 */
export function* placesOf(items: Ranged[], id: string, best: 'low' | 'high', level: number, seed = 1): Generator<number, never> {
  const r = rng(seed);
  const dir = best === 'low' ? 1 : -1;
  const me = items.findIndex((it) => it.id === id);
  while (true) {
    const draw = items.map((it) => (it.lo != null && it.hi != null ? drawFromRange(r, it.value, it.lo, it.hi, level) : it.value));
    yield 1 + draw.filter((v, i) => i !== me && (dir * (v - draw[me]) || i - me) < 0).length;
  }
}

/**
 * Has a figure really changed, given how uncertain both ends are? The answer is the
 * share of paired draws that moved in the same direction as the published figures.
 * The two years are drawn separately, which makes the answer cautious: errors in
 * neighbouring years usually point the same way and partly cancel.
 */
export function chanceOfChange(a: Ranged, b: Ranged, level: number, runs = 2000, seed = 1): number {
  if (a.lo == null || a.hi == null || b.lo == null || b.hi == null) return NaN;
  const r = rng(seed);
  const up = b.value >= a.value;
  let n = 0;
  for (let k = 0; k < runs; k++) {
    const d = drawFromRange(r, b.value, b.lo, b.hi, level) - drawFromRange(r, a.value, a.lo, a.hi, level);
    if (up ? d > 0 : d < 0) n++;
  }
  return n / runs;
}

// ------------------------------------------------------------------ Two measures together

/** Places in order, with ties sharing the average place. */
export function ranks(a: number[]): number[] {
  const order = a.map((v, i) => [v, i] as [number, number]).sort((x, y) => x[0] - y[0]);
  const out = new Array<number>(a.length);
  for (let i = 0; i < order.length; ) {
    let j = i;
    while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j++;
    for (let k = i; k <= j; k++) out[order[k][1]] = (i + j) / 2 + 1;
    i = j + 1;
  }
  return out;
}
export function pearson(x: number[], y: number[]): number {
  const mx = mean(x);
  const my = mean(y);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < x.length; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) ** 2;
    syy += (y[i] - my) ** 2;
  }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : NaN;
}
/** Spearman's rank correlation: do countries high on one measure tend to be high on the other? */
export const spearman = (x: number[], y: number[]): number => pearson(ranks(x), ranks(y));

/** 95% range for Spearman's correlation, by re-drawing the list of countries many times (percentile bootstrap). */
export function spearmanRange(x: number[], y: number[], runs = 1000, seed = 1): [number, number] {
  const r = rng(seed);
  const n = x.length;
  const out: number[] = [];
  for (let k = 0; k < runs; k++) {
    const a: number[] = [];
    const b: number[] = [];
    for (let i = 0; i < n; i++) {
      const j = Math.floor(r() * n);
      a.push(x[j]);
      b.push(y[j]);
    }
    const v = spearman(a, b);
    if (Number.isFinite(v)) out.push(v);
  }
  const s = sorted(out);
  return [quantileSorted(s, 0.025), quantileSorted(s, 0.975)];
}
