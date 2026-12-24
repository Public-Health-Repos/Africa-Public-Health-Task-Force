/**
 * One target, every country: the scale they all share, where each figure stands on it, the order of
 * the rows and the counts in words. No data in here, so the tests can run it (tests/onescale.test.mjs)
 * and the script of the health targets page can use it (src/scripts/scorecard.ts).
 */
import type { Kind, Reading, Target } from './goals.ts';
import { listed } from './spoken.ts';

/** One country read against one target, as the page hands it to its script. */
export interface Cell {
  k: Kind;
  /** The status in words, "Behind the 2025 step". */
  label: string;
  /** The figure with its year, "139 in 2023", or the change, "31% lower than in 2015". */
  brief: string;
  /** Where it stands: the figure itself, or for a cut the change since the first year (-0.31 is 31% lower). Null when it has no mark. */
  x: number | null;
  lo?: number;
  hi?: number;
}
export function cellOf(t: Target, r: Reading, k: Kind): Cell {
  const x = r.status === 'none' ? null : t.kind === 'cut' ? (r.fall == null ? null : -r.fall) : r.value ?? null;
  return { k, label: r.label, brief: r.brief, x, ...(x != null && t.kind !== 'cut' && r.lo != null && r.hi != null ? { lo: r.lo, hi: r.hi } : {}) };
}

export interface Scale {
  min: number;
  max: number;
  ticks: { at: number; text: string }[];
  /** The target. */
  goal: number;
  /** The step set for an earlier year. */
  step?: number;
  /** No change, for a cut. */
  zero?: number;
  /** The side of the target on which it is met. */
  good: 'left' | 'right';
}
/** A round step that cuts a length into at most `n` parts. */
function roundStep(length: number, n: number): number {
  const rough = length / n, ten = 10 ** Math.floor(Math.log10(rough));
  return [1, 2, 2.5, 5, 10].map((m) => m * ten).find((s) => s >= rough - 1e-12)!;
}
const tidy = (v: number) => Number(v.toPrecision(12));
const share = (v: number, min: number, max: number) => (v - min) / (max - min);
/** A cut is drawn up to half as high again. The few countries beyond that get an arrow at the edge, and their figure in words. */
export const EDGE = 0.5;

/**
 * The scale that every country shares. A figure runs from 0 to a little past the largest one; WHO's
 * ranges fit on it too, unless one reaches past twice the largest figure. A share of people reached
 * runs to 100. A cut runs from the deepest cut to the largest rise.
 */
export function scaleOf(t: Pick<Target, 'kind' | 'threshold' | 'cut' | 'step'>, cells: Cell[], sign = ''): Scale {
  const xs = cells.flatMap((c) => (c.x == null ? [] : [c.x])), highs = cells.flatMap((c) => (c.x == null || c.hi == null ? [] : [c.hi]));
  const ticksOf = (min: number, max: number, step: number, text: (v: number) => string) => {
    const out: Scale['ticks'] = [];
    for (let k = Math.ceil(min / step - 1e-9); k * step <= max + 1e-9; k++) out.push({ at: share(k * step, min, max), text: text(tidy(k * step)) });
    return out;
  };
  if (t.kind === 'cut') {
    const low = Math.min(-t.cut!, ...xs), high = Math.min(EDGE, Math.max(0.1, ...xs) * 1.03);
    const step = roundStep(high - low, 5), min = tidy(Math.max(-1, Math.floor(low / step + 1e-9) * step));
    const ticks = ticksOf(min, high, step, (v) => { const p = Math.round(v * 100); return p === 0 ? '0' : `${p > 0 ? '+' : '−'}${Math.abs(p)}%`; });
    return { min, max: high, ticks, goal: share(-t.cut!, min, high), ...(t.step ? { step: share(-t.step.cut, min, high) } : {}), zero: share(0, min, high), good: 'left' };
  }
  const largest = Math.max(t.threshold!, ...xs);
  const max = t.kind === 'min' && sign === '%' ? 100 : Math.max(largest, Math.min(2 * largest, Math.max(0, ...highs))) * 1.02;
  return { min: 0, max, ticks: ticksOf(0, max, roundStep(max, 5), (v) => `${v.toLocaleString('en-GB', { maximumFractionDigits: 2 })}${sign}`), goal: share(t.threshold!, 0, max), good: t.kind === 'min' ? 'right' : 'left' };
}
/** A figure as a share of the scale's length, and whether it lies beyond the end. */
export function placeOn(s: Scale, x: number): { at: number; beyond: boolean } {
  const at = share(x, s.min, s.max);
  return { at: Math.min(1, Math.max(0, at)), beyond: at > 1 + 1e-9 };
}

/** "139 in 2023" is a figure and its year. "31% lower than in 2015" needs no year, because the scale says since when. */
export function shortFigure(brief: string): { figure: string; year: string } {
  const since = brief.match(/^(.*?) (?:than|as) in \d{4}$/);
  if (since) return { figure: since[1], year: '' };
  const one = brief.match(/^(.*?) in (\d{4})$/);
  return one && !one[1].includes(' in ') ? { figure: one[1], year: one[2] } : { figure: brief, year: '' };
}

export type Tally = Record<Kind, number>;
export function tallyKinds(ks: Kind[]): Tally {
  const n: Tally = { met: 0, near: 0, open: 0, far: 0, none: 0 };
  for (const k of ks) n[k]++;
  return n;
}
const are = (n: number) => (n === 1 ? 'is' : 'are');
/** "11 of 54 countries meet the target. 5 are close, 6 are too close to call and 32 are far from it." */
export function sayTally(n: Tally, where = '', what = 'target'): string {
  const all = n.met + n.near + n.open + n.far + n.none;
  const start = where ? `${where}: ` : '';
  const first = n.met === 0 ? `none of ${all} ${all === 1 ? 'country' : 'countries'} meets the ${what} yet.` : `${n.met} of ${all} ${all === 1 ? 'country' : 'countries'} ${n.met === 1 ? 'meets' : 'meet'} the ${what}.`;
  const rest = [n.near && `${n.near} ${are(n.near)} close`, n.open && `${n.open} ${are(n.open)} too close to call`, n.far && `${n.far} ${are(n.far)} far from it`, n.none && `${n.none} ${are(n.none)} not rated`].filter((x): x is string => !!x);
  return `${start}${start ? first : first.charAt(0).toUpperCase() + first.slice(1)}${rest.length ? ` ${listed(rest)}.` : ''}`;
}

export type Order = 'best' | 'worst' | 'name';
export interface Row { name: string; cells: Cell[] }
const met = (r: Row) => r.cells.filter((c) => c.k === 'met').length;
const nearly = (r: Row) => r.cells.filter((c) => c.k === 'near' || c.k === 'open').length;
/** Rows by the number of targets met, then by those that are close or too close to call, then by name. */
export function byMet(order: Order): (a: Row, b: Row) => number {
  const way = order === 'worst' ? -1 : 1;
  return (a, b) => (order === 'name' ? 0 : way * (met(b) - met(a) || nearly(b) - nearly(a))) || a.name.localeCompare(b.name);
}
/** Rows by one target's figure. Countries without a mark come last, whichever way the rest is turned. */
export function byTarget(i: number, good: Scale['good'], order: Order): (a: Row, b: Row) => number {
  const way = (order === 'worst' ? -1 : 1) * (good === 'left' ? 1 : -1);
  return (a, b) => {
    if (order === 'name') return a.name.localeCompare(b.name);
    const x = a.cells[i].x, y = b.cells[i].x;
    if (x == null || y == null) return Number(x == null) - Number(y == null) || a.cells[i].label.localeCompare(b.cells[i].label) || a.name.localeCompare(b.name);
    return way * (x - y) || a.name.localeCompare(b.name);
  };
}
