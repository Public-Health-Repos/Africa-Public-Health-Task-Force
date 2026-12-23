/**
 * The drawing of "Compare two measures" (/watch/compare/): scales, bubbles, names, the middle line and one
 * country’s path. Pure functions that return places in pixels and small pieces of SVG, so the picture made when
 * the site is built and the one in the browser come from the same code.
 */
import type { Figure, Point, Side, View, Yearly } from './compare.ts';
import { MIN_COUNTRIES, isOpen, limitAt, say, unitOf } from './compare.ts';
import { limitOf, type Limit } from './atmost.ts';
import { quantileSorted, sorted } from './stats.ts';
import { esc } from './linechart.ts';

export interface Size { w: number; h: number }
/** The four edges of the plot, in pixels. */
export interface Plot { l: number; r: number; t: number; b: number }

// ------------------------------------------------------------------ Scales

export interface Axis {
  log: boolean;
  /** A log scale has no place for zero. When zeros occur they get a strip of their own beside it. */
  zero: boolean;
  lo: number;
  hi: number;
  ticks: number[];
  /** How a log scale should be read, for the line beside the axis. */
  note: string;
}
/** Room between the edge of the plot and the lowest and highest value, so that no bubble is cut off. */
const PAD = 13;
/** Width of the strip that holds the zeros. */
const STRIP = 24;

const logs = new WeakMap<Side, boolean>();
/**
 * A log scale is used only when the figures, over all years, span more than two powers of ten and most of them
 * would otherwise crowd into one corner: the middle figure lies below a seventh of the 99th percentile.
 */
export function isLog(s: Side): boolean {
  const known = logs.get(s);
  if (known != null) return known;
  const all = sorted([...s.at.values()].flatMap((m) => [...m.values()].map((f) => f.value)));
  const pos = all.filter((v) => v > 0);
  const log = pos.length > 1 && pos.at(-1)! / pos[0] > 100 && quantileSorted(all, 0.5) < quantileSorted(all, 0.99) / 7;
  logs.set(s, log);
  return log;
}

function plainTicks(lo: number, hi: number, wanted: number): number[] {
  const raw = (hi - lo) / Math.max(1, wanted);
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  const step = (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  const out: number[] = [];
  for (let t = Math.ceil(lo / step - 1e-9) * step; t <= hi + step * 1e-9; t += step) out.push(Number(t.toPrecision(12)) + 0);
  return out;
}
function logTicks(lo: number, hi: number): { ticks: number[]; note: string } {
  const make = (steps: number[]) => {
    const out: number[] = [];
    for (let e = Math.floor(Math.log10(lo)) - 1; e <= Math.ceil(Math.log10(hi)); e++) for (const s of steps) { const t = Number((s * 10 ** e).toPrecision(3)); if (t >= lo * 0.999 && t <= hi * 1.001) out.push(t); }
    return out;
  };
  for (const [steps, note] of [[[1], 'each line is 10 times the one before'], [[1, 3], 'each line is about 3 times the one before']] as [number[], string][]) {
    const ticks = make(steps);
    if (ticks.length >= 3) return { ticks, note };
  }
  return { ticks: make([1, 2, 5]), note: 'each line is about twice the one before' };
}

export function axisFor(s: Side, values: number[], wanted: number): Axis {
  const v = sorted(values);
  let lo = v[0] ?? 0;
  let hi = v.at(-1) ?? 1;
  if (isLog(s)) {
    const pos = v.filter((n) => n > 0);
    if (pos.length) {
      lo = pos[0];
      hi = Math.max(hi, lo * 10);
      return { log: true, zero: v[0] <= 0, lo, hi, ...logTicks(lo, hi) };
    }
  }
  if (hi === lo) hi = lo + (lo ? Math.abs(lo) * 0.5 : 1);
  if (lo >= 0 && lo < 0.25 * hi) lo = 0;
  if (unitOf(s).startsWith('%') && hi <= 100 && hi > 92) hi = 100;
  return { log: false, zero: false, lo, hi, ticks: plainTicks(lo, hi, wanted), note: '' };
}

export interface Spot { p: number; off: -1 | 0 | 1 }
/**
 * Where a value goes between the two edges. Values past either end are held at the edge and marked with `off`.
 * `before` and `after` add room at the low and the high end for a large bubble that would stick out.
 */
export function scale(a: Axis, from: number, to: number, before = 0, after = 0): (v: number) => Spot {
  const d = Math.sign(to - from);
  const start = from + d * (PAD + (a.zero ? STRIP : before));
  const end = to - d * (PAD + after);
  const [lo, hi] = a.log ? [Math.log(a.lo), Math.log(a.hi)] : [a.lo, a.hi];
  return (v) => {
    if (a.log && v <= 0) return { p: from + d * (PAD + 2), off: a.zero ? 0 : -1 };
    const f = ((a.log ? Math.log(v) : v) - lo) / (hi - lo);
    if (f < -1e-9) return { p: from + d * (a.zero ? PAD + STRIP - 8 : 5), off: -1 };
    if (f > 1 + 1e-9) return { p: to - d * 5, off: 1 };
    return { p: start + f * (end - start), off: 0 };
  };
}
const tickText = (s: Side, t: number): string => {
  const n = t >= 1e6 ? `${t / 1e6}M` : t >= 1e4 ? `${(t / 1e3).toLocaleString('en-GB')}K` : t.toLocaleString('en-GB', { maximumSignificantDigits: 4 });
  return unitOf(s).startsWith('%') ? `${n}%` : n;
};

// ------------------------------------------------------------------ Layout

type Way = Spot['off'];
/**
 * `offX` and `offY` mark a bubble held at the edge because its figure lies past it. `limX` and `limY` mark a figure of which
 * only a limit is known: which way the true one lies. `open` is set when such a limit was divided by a population, so
 * that not even its place in the order is known.
 */
export interface Bubble { iso: string; x: number; y: number; r: number; offX: Way; offY: Way; limX?: Way; limY?: Way; open?: boolean }
const wayOf = (is: Limit | undefined): Way => (!is ? 0 : is === 'over' ? 1 : -1);
export interface Layout {
  size: Size;
  plot: Plot;
  ax: Axis;
  ay: Axis;
  sx: (v: number) => Spot;
  sy: (v: number) => Spot;
  bubbles: Bubble[];
  rmax: number;
}

const widest = new WeakMap<Yearly, number>();
/** The largest population in any year. Bubbles keep one scale, so that growth can be seen. */
export function mostPeople(pop: Yearly): number {
  let m = widest.get(pop);
  if (m == null) widest.set(pop, (m = Math.max(...Object.values(pop.v).flat().map((v) => v ?? 0))));
  return m;
}
export const SMALLEST = 4;
export const radius = (people: number, most: number, rmax: number): number => Math.max(SMALLEST, rmax * Math.sqrt(people / most));

/** All the figures an axis has to hold: this year’s, or every year’s, without the rarest one in a hundred at each end. */
function reach(v: View, years: Point[][] | null, of: (p: Point) => Figure): number[] {
  const now = v.points.map((p) => of(p).value);
  if (!years) return now;
  const newest = (years.at(-1) ?? []).map((p) => of(p).value);
  const all = sorted(years.flat().map((p) => of(p).value));
  const lo = quantileSorted(all, 0.01);
  const hi = quantileSorted(all, 0.99);
  return [...newest, ...all.filter((n) => n >= lo && n <= hi)];
}

/** `years` holds the points of every year when the axes have to stay still over time, or null to fit the year shown. */
export function layout(v: View, size: Size, most: number, years: Point[][] | null = null): Layout {
  const { w, h } = size;
  const ay = axisFor(v.y, reach(v, years, (p) => p.y), Math.min(7, Math.max(3, h / 72)));
  const labels = [...ay.ticks.map((t) => tickText(v.y, t)), ay.zero ? '0' : ''];
  const plot: Plot = { l: Math.max(...labels.map((t) => t.length)) * 6.7 + 9, r: w - 2, t: 6, b: h - 24 };
  const ax = axisFor(v.x, reach(v, years, (p) => p.x), Math.min(8, Math.max(3, (plot.r - plot.l) / 92)));
  const rmax = Math.max(20, Math.min(36, Math.min(w, h * 1.6) * 0.055));
  // First without extra room, to see how far the bubbles at each edge would stick out.
  const all = (years ?? [v.points]).flatMap((ps) => bubblesOf(v, ps, { sx: scale(ax, plot.l, plot.r), sy: scale(ay, plot.b, plot.t), rmax }, most));
  const out = (over: (b: Bubble) => number) => Math.min(rmax, all.reduce((m, b) => Math.max(m, over(b)), 0));
  const sx = scale(ax, plot.l, plot.r, out((b) => plot.l + b.r + 1 - b.x), out((b) => b.x + b.r + 1 - plot.r));
  const sy = scale(ay, plot.b, plot.t, out((b) => b.y + b.r + 1 - plot.b), out((b) => plot.t + b.r + 1 - b.y));
  return { size, plot, ax, ay, sx, sy, rmax, bubbles: bubblesOf(v, v.points, { sx, sy, rmax }, most) };
}
/** Largest first, so that small countries lie on top and can be reached. */
export function bubblesOf(v: Pick<View, 'x' | 'y'>, points: Point[], l: Pick<Layout, 'sx' | 'sy' | 'rmax'>, most: number): Bubble[] {
  return points.map((p) => {
    const x = l.sx(p.x.value);
    const y = l.sy(p.y.value);
    return { iso: p.iso, x: x.p, y: y.p, r: radius(p.pop, most, l.rmax), offX: x.off, offY: y.off, limX: wayOf(limitAt(v.x, p.x)), limY: wayOf(limitAt(v.y, p.y)), open: isOpen(v.x, p.x) || isOpen(v.y, p.y) };
  }).sort((a, b) => b.r - a.r || (a.iso < b.iso ? -1 : 1));
}

// ------------------------------------------------------------------ The middle country, and who is far from it

export interface Middle { line: [number, number][]; low: [number, number][]; high: [number, number][]; k: number }
/**
 * Going from left to right, the middle country and the middle half among the nearest quarter of the countries.
 * Medians and quartiles, so no shape is forced on the pattern and one odd country cannot bend it.
 */
export function middle(bubbles: Bubble[]): Middle | null {
  const s = bubbles.slice().sort((a, b) => a.x - b.x || a.y - b.y);
  if (s.length < MIN_COUNTRIES) return null;
  const k = 2 * Math.round(s.length / 8) + 1;
  const raw = Array.from({ length: s.length - k + 1 }, (_, i) => {
    const near = s.slice(i, i + k);
    const y = sorted(near.map((b) => b.y));
    return [quantileSorted(near.map((b) => b.x), 0.5), quantileSorted(y, 0.5), quantileSorted(y, 0.25), quantileSorted(y, 0.75)];
  });
  // Each step is averaged with its neighbours, which takes out the jumps but keeps the shape.
  const span = 3;
  const smooth = raw.map((_, i) => {
    const near = raw.slice(Math.max(0, i - span), i + span + 1);
    return [0, 1, 2, 3].map((c) => near.reduce((t, r) => t + r[c], 0) / near.length);
  });
  // At either end the nearest quarter is the same quarter all the way to the last country, so the line runs on level.
  const [first, last] = [smooth[0], smooth.at(-1)!];
  const col = (c: number): [number, number][] => [[s[0].x, first[c]], ...smooth.map((r) => [r[0], r[c]] as [number, number]), [s.at(-1)!.x, last[c]]];
  return { line: col(1), low: col(3), high: col(2), k };
}
function heightAt(line: [number, number][], x: number): number {
  if (x <= line[0][0]) return line[0][1];
  for (let i = 1; i < line.length; i++) if (x <= line[i][0]) { const [a, b] = [line[i - 1], line[i]]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1); }
  return line.at(-1)![1];
}
/** Countries by how far they lie from the middle line, or from the centre of the chart when there is no pattern. Those whose place is not known are left out. */
export function unusual(bubbles: Bubble[], m: Middle | null): string[] {
  const at = (k: 'x' | 'y') => quantileSorted(sorted(bubbles.map((b) => b[k])), 0.5);
  const [cx, cy] = [at('x'), at('y')];
  const far = (b: Bubble) => (m ? Math.abs(b.y - heightAt(m.line, b.x)) : Math.hypot(b.x - cx, b.y - cy));
  return bubbles.filter((b) => !b.open).sort((a, b) => far(b) - far(a)).map((b) => b.iso);
}

// ------------------------------------------------------------------ Names

/** Widths of IBM Plex Sans letters, in hundredths of the text size. */
const LETTER: Record<string, number> = { ' ': 24, i: 27, 'í': 27, j: 27, l: 29, '’': 29, '.': 30, f: 35, t: 37, r: 39, '-': 40, I: 42, s: 50, z: 50, v: 52, y: 52, c: 52, 'ç': 52, L: 52, m: 89, w: 82, M: 82, W: 95 };
export const textWidth = (t: string, size: number): number => ([...t].reduce((n, c) => n + (LETTER[c] ?? (/[A-Z]/.test(c) ? 69 : 59)), 0) * size) / 100;
/** Long names take two lines. */
export function twoLines(name: string): string[] {
  if (name.length <= 16) return [name];
  const words = name.split(' ');
  let best = 1;
  for (let i = 1; i < words.length; i++) if (Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length) < Math.abs(words.slice(0, best).join(' ').length - words.slice(best).join(' ').length)) best = i;
  return words.length > 1 ? [words.slice(0, best).join(' '), words.slice(best).join(' ')] : [name];
}

/** `figures` counts the lines at the end that hold a figure, not a name. */
export interface Label { iso: string; lines: string[]; figures: number; x: number; y: number; anchor: 'start' | 'middle' | 'end'; box: Plot; side: number }
export const LABEL = 12;
const LEAD = 13;
const meets = (a: Plot, b: Plot, gap = 0): boolean => a.l < b.r + gap && b.l < a.r + gap && a.t < b.b + gap && b.t < a.b + gap;

/**
 * Names beside their bubbles. They are placed one after the other, the most important first. Each takes the side
 * where it hides the least, and is left out when every side would cover another name or the middle of a bubble.
 * Names in `must` are always placed. `was` holds the side each name had before: it stays there when it can, so
 * that names do not hop about while the years play. `figures` holds what is written under a name. `trail` holds points
 * along the path and the ranges of a chosen country, which names keep clear of.
 */
export function labelsFor(bubbles: Bubble[], order: string[], names: Map<string, string>, plot: Plot, must: string[] = [], taken: Plot[] = [], was?: Map<string, number>, figures?: Map<string, string[]>, trail: [number, number][] = []): Label[] {
  const by = new Map(bubbles.map((b) => [b.iso, b]));
  const placed: Label[] = [];
  for (const iso of [...new Set([...must, ...order])]) {
    const b = by.get(iso);
    if (!b) continue;
    const under = figures?.get(iso) ?? [];
    const lines = [...twoLines(names.get(iso) ?? iso), ...under];
    const w = Math.max(...lines.map((t) => textWidth(t, LABEL)));
    const h = lines.length * LEAD;
    const gap = b.r + 4;
    const slant = b.r * 0.72 + 3;
    // Right, left, above, below, then the four corners.
    const spots: [Label['anchor'], number, number, number][] = [
      ['start', b.x + gap, b.y - h / 2, 0], ['end', b.x - gap, b.y - h / 2, 0.2], ['middle', b.x, b.y - gap - h, 0.3], ['middle', b.x, b.y + gap - 1, 0.4],
      ['start', b.x + slant, b.y - slant - h + 4, 0.5], ['start', b.x + slant, b.y + slant - 4, 0.55], ['end', b.x - slant, b.y - slant - h + 4, 0.6], ['end', b.x - slant, b.y + slant - 4, 0.65],
    ];
    let best: { cost: number; l: Label } | null = null;
    for (const [side, [anchor, x, top, base]] of spots.entries()) {
      const l = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
      const box: Plot = { l, r: l + w, t: top, b: top + h };
      if (box.l < plot.l + 1 || box.r > plot.r + 1 || box.t < plot.t - 4 || box.b > plot.b + 2) continue;
      if (placed.some((p) => meets(p.box, box, 2)) || taken.some((t) => meets(t, box, 1))) continue;
      let cost = was?.get(iso) === side ? base - 1.2 : base;
      for (const o of bubbles) {
        if (o === b) continue;
        const dx = Math.max(box.l - o.x, 0, o.x - box.r);
        const dy = Math.max(box.t - o.y, 0, o.y - box.b);
        const d = Math.hypot(dx, dy);
        // The deeper a name lies in another bubble, the worse; on the middle of a small one it would hide it.
        if (d === 0) cost += o.r > 14 ? 1.8 : 4;
        else if (d < o.r - 1) cost += 0.5 + 1.3 * (1 - d / o.r);
      }
      for (const [x, y] of trail) if (x > box.l - 2 && x < box.r + 2 && y > box.t && y < box.b) cost += 0.8;
      if (!best || cost < best.cost) best = { cost, l: { iso, lines, figures: under.length, x, y: top, anchor, box, side } };
    }
    if (best && (best.cost < 2 || must.includes(iso))) placed.push(best.l);
  }
  return placed;
}

// ------------------------------------------------------------------ Pieces of SVG

const n1 = (v: number): string => (Math.round(v * 10) / 10).toString();
const line = (pts: [number, number][]): string => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${n1(x)},${n1(y)}`).join('');

/** Grid, scale and, on a log scale with zeros, the strip where the zeros sit. */
export function axesSvg(v: View, l: Layout): string {
  const { plot: p, ax, ay, sx, sy } = l;
  const across = (y: number, t: string) => `<line x1="${n1(p.l)}" x2="${n1(p.r)}" y1="${n1(y)}" y2="${n1(y)}"/><text x="${n1(p.l - 6)}" y="${n1(y + 4)}" text-anchor="end">${esc(t)}</text>`;
  const up = (x: number, t: string) => { const half = t.length * 3.4; const at = Math.min(p.r - half, Math.max(p.l + half - 4, x)); return `<line x1="${n1(x)}" x2="${n1(x)}" y1="${n1(p.t)}" y2="${n1(p.b)}"/><text x="${n1(at)}" y="${n1(p.b + 17)}" text-anchor="middle">${esc(t)}</text>`; };
  let out = '';
  if (ax.zero) out += `<rect class="strip" x="${n1(p.l)}" y="${n1(p.t)}" width="${PAD + STRIP - 10}" height="${n1(p.b - p.t)}"/>`;
  if (ay.zero) out += `<rect class="strip" x="${n1(p.l)}" y="${n1(p.b - (PAD + STRIP - 10))}" width="${n1(p.r - p.l)}" height="${PAD + STRIP - 10}"/>`;
  if (ay.zero) out += across(sy(0).p, '0');
  if (ax.zero) out += up(sx(0).p, '0');
  for (const t of ay.ticks) out += across(sy(t).p, tickText(v.y, t));
  let last = ax.zero ? sx(0).p + 8 : -Infinity;
  for (const t of ax.ticks) {
    const text = tickText(v.x, t);
    const x = sx(t).p;
    const room = x - text.length * 3.4 > last + 6;
    out += up(x, room ? text : '');
    if (room) last = x + text.length * 3.4;
  }
  return out;
}

export function middleSvg(m: Middle | null): string {
  if (!m) return '';
  return `<path class="half" d="${line(m.high)}${line(m.low.slice().reverse()).replace('M', 'L')}Z"/><path class="mid" d="${line(m.line)}"/>`;
}

/** The year, large and faint, in the corner that holds the fewest bubbles. */
export function yearSpot(l: Layout, clouds: Bubble[][]): { x: number; y: number; size: number; anchor: 'start' | 'end' } {
  const { plot: p } = l;
  const size = Math.round(Math.min((p.r - p.l) * 0.24, (p.b - p.t) * 0.36, 128));
  const w = size * 2.3;
  const h = size * 0.86;
  const corners = [
    { x: p.r - 12, y: p.t + h, anchor: 'end' as const, box: { l: p.r - w - 12, r: p.r, t: p.t, b: p.t + h } },
    { x: p.l + 12, y: p.b - 14, anchor: 'start' as const, box: { l: p.l, r: p.l + w + 12, t: p.b - h - 8, b: p.b } },
    { x: p.l + 12, y: p.t + h, anchor: 'start' as const, box: { l: p.l, r: p.l + w + 12, t: p.t, b: p.t + h } },
    { x: p.r - 12, y: p.b - 14, anchor: 'end' as const, box: { l: p.r - w - 12, r: p.r, t: p.b - h - 8, b: p.b } },
  ];
  const busy = (b: Plot) => clouds.reduce((t, c) => t + c.filter((q) => q.x > b.l && q.x < b.r && q.y > b.t && q.y < b.b).length, 0);
  const best = corners.map((c) => ({ c, n: busy(c.box) })).sort((a, b) => a.n - b.n)[0].c;
  return { x: best.x, y: best.y, size, anchor: best.anchor };
}
export const yearSvg = (s: ReturnType<typeof yearSpot>, year: number | string): string => `<text class="year" x="${n1(s.x)}" y="${n1(s.y)}" font-size="${s.size}" text-anchor="${s.anchor}">${year}</text>`;

/** A small arrow points to where a figure really is: past the edge of the plot, or on the far side of a limit. */
export function arrowSvg(b: Bubble): string {
  const one = (dx: number, dy: number) => {
    const [x, y] = [dx * (b.r + 3), dy * (b.r + 3)];
    return `<path class="arrow" d="M${n1(x + dx * 5)},${n1(y + dy * 5)}L${n1(x + dy * 4 - dx)},${n1(y + dx * 4 - dy)}L${n1(x - dy * 4 - dx)},${n1(y - dx * 4 - dy)}Z"/>`;
  };
  const [x, y] = [b.offX || b.limX || 0, b.offY || b.limY || 0];
  return `${y ? one(0, -y) : ''}${x ? one(x, 0) : ''}`;
}

export const labelSvg = (l: Label): string => `<text class="name" text-anchor="${l.anchor}">${l.lines.map((t, i) => `<tspan${i >= l.lines.length - l.figures ? ' class="fig"' : ''} x="${n1(l.x)}" y="${n1(l.y + 10 + i * LEAD)}">${esc(t)}</tspan>`).join('')}</text>`;

/** WHO’s ranges for one country, as two thin lines that cross at its bubble. A range that runs past the plot, or ends in a limit, ends in an arrow. */
export function crossSvg(v: Pick<View, 'x' | 'y'>, p: Point, l: Layout): string {
  const x = l.sx(p.x.value).p;
  const y = l.sy(p.y.value).p;
  let out = '';
  const end = (at: Spot, across: boolean) => {
    const { p: q, off } = at;
    if (off) { const d = across ? off : -off; return across ? `<path class="tip" d="M${n1(q - d * 5)},${n1(y - 4)}L${n1(q)},${n1(y)}L${n1(q - d * 5)},${n1(y + 4)}"/>` : `<path class="tip" d="M${n1(x - 4)},${n1(q - d * 5)}L${n1(x)},${n1(q)}L${n1(x + 4)},${n1(q - d * 5)}"/>`; }
    return across ? `<line x1="${n1(q)}" x2="${n1(q)}" y1="${n1(y - 4)}" y2="${n1(y + 4)}"/>` : `<line x1="${n1(x - 4)}" x2="${n1(x + 4)}" y1="${n1(q)}" y2="${n1(q)}"/>`;
  };
  const spot = (s: Side, f: Figure, to: (v: number) => Spot, part: 1 | 2): Spot => { const at = to((part === 1 ? f.lo : f.hi)!); return { p: at.p, off: at.off || wayOf(limitOf(s.d.key, f.who[part]!)) }; };
  if (p.x.lo != null && p.x.hi != null) { const a = spot(v.x, p.x, l.sx, 1); const b = spot(v.x, p.x, l.sx, 2); out += `<line x1="${n1(a.p)}" x2="${n1(b.p)}" y1="${n1(y)}" y2="${n1(y)}"/>${end(a, true)}${end(b, true)}`; }
  if (p.y.lo != null && p.y.hi != null) { const a = spot(v.y, p.y, l.sy, 1); const b = spot(v.y, p.y, l.sy, 2); out += `<line x1="${n1(x)}" x2="${n1(x)}" y1="${n1(a.p)}" y2="${n1(b.p)}"/>${end(a, false)}${end(b, false)}`; }
  return out;
}

export interface Step { year: number; x: Figure; y: Figure }
/** One country’s own figures for the years on the slider. Older figures, and rates worked out from a limit, are never put in its path. */
export function pathOf(v: View, iso: string): Step[] {
  const a = v.x.at.get(iso);
  const b = v.y.at.get(iso);
  return v.stops.flatMap((year) => { const x = a?.get(year); const y = b?.get(year); return x && y && !isOpen(v.x, x) && !isOpen(v.y, y) ? [{ year, x, y }] : []; });
}
/** The room a chosen country takes itself: its bubble with the arrows, and the two lines of WHO’s ranges. */
function ownRoom(v: View, l: Layout, iso: string): Plot[] {
  const b = l.bubbles.find((q) => q.iso === iso);
  const p = v.points.find((q) => q.iso === iso);
  if (!b || !p) return [];
  const [r, half] = [b.r + (b.limX || b.limY || b.offX || b.offY ? 9 : 2), 3];
  const out: Plot[] = [{ l: b.x - r, r: b.x + r, t: b.y - r, b: b.y + r }];
  if (p.x.lo != null && p.x.hi != null) out.push({ l: l.sx(p.x.lo).p, r: l.sx(p.x.hi).p, t: b.y - half, b: b.y + half });
  if (p.y.lo != null && p.y.hi != null) out.push({ l: b.x - half, r: b.x + half, t: l.sy(p.y.hi).p, b: l.sy(p.y.lo).p });
  return out;
}
/** The path over the years: faint for the years still to come, with a dot for each year and a few years written beside it. */
export function pathSvg(v: View, l: Layout, iso: string): { svg: string; boxes: Plot[]; trail: [number, number][] } {
  const steps = pathOf(v, iso).map((s) => ({ ...s, px: l.sx(s.x.value), py: l.sy(s.y.value) }));
  const taken = ownRoom(v, l, iso);
  // The two lines of WHO’s ranges, which cross the bubble.
  const [, ...lines] = taken;
  const trail = lines.flatMap((b) => (b.r - b.l > b.b - b.t ? between([b.l, (b.t + b.b) / 2], [b.r, (b.t + b.b) / 2]) : between([(b.l + b.r) / 2, b.t], [(b.l + b.r) / 2, b.b])));
  if (steps.length < 2) return { svg: '', boxes: [], trail };
  // A new method starts a new line: the two are never joined.
  const from = Math.min(v.x.d.newMethod?.from ?? Infinity, v.y.d.newMethod?.from ?? Infinity);
  const groups = [steps.filter((s) => s.year < from), steps.filter((s) => s.year >= from)];
  const draw = (some: typeof steps, cls: string) => (some.length > 1 ? `<path class="${cls}" d="${line(some.map((s) => [s.px.p, s.py.p]))}"/>` : '');
  let out = groups.map((g) => draw(g, 'later') + draw(g.filter((s) => s.year <= v.year), 'so-far')).join('');
  out += steps.filter((s) => s.year !== v.year).map((s) => `<circle class="${s.year < v.year ? 'so-far' : 'later'}" cx="${n1(s.px.p)}" cy="${n1(s.py.p)}" r="2.2"/>`).join('');
  // Years: the first, the last, then the round ones, wherever there is room.
  const boxes: Plot[] = [];
  const want = [steps[0], steps.at(-1)!, ...steps.filter((s) => s.year % 10 === 0), ...steps.filter((s) => s.year % 5 === 0)];
  const w = 27;
  for (const s of new Set(want)) {
    if (s.year === v.year) continue;
    for (const [dx, dy] of [[7, -5], [-7 - w, -5], [-w / 2, -18], [-w / 2, 7]]) {
      const box: Plot = { l: s.px.p + dx, r: s.px.p + dx + w, t: s.py.p + dy, b: s.py.p + dy + 11 };
      if (box.l < l.plot.l || box.r > l.plot.r || box.t < l.plot.t || box.b > l.plot.b) continue;
      if ([...boxes, ...taken].some((b) => meets(b, box, 3)) || steps.some((q) => q !== s && q.px.p > box.l - 2 && q.px.p < box.r + 2 && q.py.p > box.t - 2 && q.py.p < box.b + 2)) continue;
      boxes.push(box);
      out += `<text class="when" x="${n1(box.l)}" y="${n1(box.b - 1)}">${s.year}</text>`;
      break;
    }
  }
  for (const g of groups) for (let i = 1; i < g.length; i++) trail.push(...between([g[i - 1].px.p, g[i - 1].py.p], [g[i].px.p, g[i].py.p]));
  return { svg: out, boxes, trail };
}
/** A point every few pixels along a line, so that a long step counts as much as many short ones. */
function between([ax, ay]: [number, number], [bx, by]: [number, number]): [number, number][] {
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 6));
  return Array.from({ length: n }, (_, k) => [ax + ((bx - ax) * (k + 1)) / n, ay + ((by - ay) * (k + 1)) / n]);
}

/** Which names to try, in order: the largest countries and the ones furthest from the pattern, in turn. */
export function nameOrder(l: Layout, m: Middle | null, wide: boolean): string[] {
  const big = l.bubbles.slice(0, wide ? 9 : 5).map((b) => b.iso);
  const odd = unusual(l.bubbles, m).slice(0, wide ? 10 : 5);
  const out: string[] = [];
  for (let i = 0; i < Math.max(big.length, odd.length); i++) for (const id of [big[i], odd[i]]) if (id && !out.includes(id)) out.push(id);
  return out;
}

/** Countries held at the edge of the plot always get their name. */
export const edge = (bubbles: Bubble[]): string[] => bubbles.filter((b) => b.offX || b.offY).map((b) => b.iso);
/** What is written under a name: a figure that is only a limit, or one that lies past the edge of the plot. */
export function figuresOf(v: View, bubbles: Bubble[]): Map<string, string[]> {
  const by = new Map(v.points.map((p) => [p.iso, p]));
  return new Map(bubbles.filter((b) => b.offX || b.offY || b.limX || b.limY).map((b) => {
    const p = by.get(b.iso)!;
    return [b.iso, [...(b.offY || b.limY ? [say(v.y, p.y)] : []), ...(b.offX || b.limX ? [say(v.x, p.x)] : [])]];
  }));
}

/** The whole picture as text, for the page as it is built. The browser draws its own from the same parts. */
export function picture(v: View, size: Size, most: number, region: Map<string, string>, names: Map<string, string>, says: string): string {
  const l = layout(v, size, most);
  const m = v.link.word === 'none' ? null : middle(l.bubbles);
  const figures = figuresOf(v, l.bubbles);
  const labels = labelsFor(l.bubbles, nameOrder(l, m, size.w > 500), names, l.plot, edge(l.bubbles), [], undefined, figures);
  const late = new Set(v.points.filter((p) => p.x.year !== v.year || p.y.year !== v.year).map((p) => p.iso));
  return `<svg viewBox="0 0 ${size.w} ${size.h}" role="img" aria-label="${esc(says)}"><g class="axes">${axesSvg(v, l)}</g>${yearSvg(yearSpot(l, [l.bubbles]), v.year)}<g class="middle">${middleSvg(m)}</g><g>${l.bubbles.map((b) => `<g class="b r-${region.get(b.iso)}${late.has(b.iso) ? ' late' : ''}" transform="translate(${n1(b.x)},${n1(b.y)})"><circle r="${n1(b.r)}"/>${arrowSvg(b)}</g>`).join('')}</g><g class="names">${labels.map((t) => labelSvg(t)).join('')}</g></svg>`;
}

// ------------------------------------------------------------------ Beside the chart

export interface AxisText { name: string; unit: string; better: string; log: string }
/** The title of an axis: the measure, its unit, which end is better and, on a log scale, how to read it. */
export function axisText(s: Side, a: Axis): AxisText {
  return {
    name: s.w.name,
    unit: unitOf(s),
    better: !s.w.good || (s.w.count && !s.per) ? '' : s.w.good === 'high' ? 'higher is better' : 'lower is better',
    log: a.log ? `Log scale: ${a.note}` : '',
  };
}
/** True circles for the size key: two round populations. */
export const sizeKey = (most: number, rmax: number): { people: number; r: number }[] => [1e7, 1e8].map((people) => ({ people, r: radius(people, most, rmax) }));
/** Below this many people every country gets the smallest bubble. */
export const smallestPeople = (most: number, rmax: number): number => most * (SMALLEST / rmax) ** 2;
