/**
 * A small dependency-free chart renderer. It returns an SVG string, so the same
 * code draws charts at build time (no JavaScript needed to see them) and in the
 * browser (for hover read-outs and the interactive Model Lab).
 * Colours come from CSS variables, so light and dark themes share one renderer.
 */
import { chartLabel, limitAt } from './chartwords.ts';
import type { Limit } from './atmost.ts';
export { fmtX } from './chartwords.ts';

export interface Series {
  name: string;
  values: (number | null)[];
  /** The start of this line's sentence under the chart, for example "The African median". '' leaves the line out of it. */
  says?: string;
  /** Colour slot 1 to 4 (fixed order, never cycled), or 'alert' / 'muted'. */
  slot?: 1 | 2 | 3 | 4 | 'alert' | 'muted';
  kind?: 'line' | 'bar';
  dashed?: boolean;
  /** Indices to ring as flagged points (for example weeks above threshold). */
  flags?: number[];
  /** Words printed beside the last point, for example "38 in 2030". Keep it short. */
  endLabel?: string;
  /**
   * For values that were worked out from WHO's figures, such as a rate: which of them are only a limit ("under 19"),
   * in the place of the value. WHO's own figures need no list, because a sign travels inside its number (atmost.ts).
   */
  limits?: (Limit | null)[];
  /** Years with too few countries are left out of this line, although some figures exist. Its sentence then names the years it speaks of. */
  part?: boolean;
}

/** A shaded range between two edges: a published range, or the spread of possible futures. */
export interface Band {
  name: string;
  lo: (number | null)[];
  hi: (number | null)[];
  slot?: 1 | 2 | 3 | 4 | 'muted';
  /** 'wide' is drawn lighter, for the outer of two ranges. */
  tone?: 'wide' | 'narrow';
  /** Which ends are only a limit, for a range that was worked out from WHO's (see Series.limits). */
  limits?: { lo: (Limit | null)[]; hi: (Limit | null)[] };
  /** The range in words for years in which nothing is drawn, because the figure itself is only a limit: "under 500 to 780". */
  said?: (string | null)[];
}
/** Many thin lines drawn behind the rest: simulated runs. `hit` marks the runs that reach the target. */
export interface Ghost { x: number[]; values: number[]; hit?: boolean }

export interface ChartSpec {
  x: number[];
  series: Series[];
  xLabel?: string;
  /** What the values are, with their unit. It is heard and not drawn, so write it in full: "Under-five mortality, deaths per 1,000 live births". A "%" in it makes every value a percentage. */
  yLabel?: string;
  /** How to print x values: a calendar year, a plain number, or "Day 5", "Week 5", "Month 5". */
  xFmt?: 'year' | 'num' | 'day' | 'week' | 'month';
  /** What an empty point says in the read-out and the table. Default "no figure"; a simulation can say "none yet". */
  none?: string;
  decimals?: number;
  /** One height, or [on phones, on wider screens]. */
  height?: number | [number, number];
  yMax?: number;
  /** Vertical reference lines, for example the day an intervention starts. */
  marks?: { x: number; label: string }[];
  area?: boolean;
  bands?: Band[];
  ghosts?: Ghost[];
  /** Horizontal target line. */
  target?: { y: number; label: string };
  /** From this x on the figure is a projection or a simulation: shaded, and labelled on the figure itself. */
  ahead?: { x: number; label: string };
  /** After this x the source itself calls its figures projections: shaded, and named in the key. They are read out like any other figure. */
  projected?: { after: number; name: string };
  /** First year of a new method: no line is drawn from the years before it. */
  breakAt?: number;
  /** The lines keep the styles they are given: a figure that is only a limit says so in words, and not with a dotted line. */
  plainLines?: boolean;
  /** Estimated numbers of people: a sentence gives three figures of them. The table keeps them all. */
  rounded?: boolean;
  /** Reported numbers that jump from year to year: the sentence gives the lowest, the highest and the latest, and calls nothing a rise or a fall. */
  jumps?: boolean;
}

/**
 * The same chart with room for more years. The line for Africa leaves out years in which few countries have a figure.
 * A chosen country may well have one then, and "lowest" and "highest" have to count every figure it has.
 */
export function withYears(spec: ChartSpec, years: number[]): ChartSpec {
  const all = [...spec.x, ...years];
  if (!years.length || (Math.min(...all) === spec.x[0] && Math.max(...all) === spec.x.at(-1))) return spec;
  const from = Math.min(...all);
  const x = Array.from({ length: Math.max(...all) - from + 1 }, (_, i) => from + i);
  const onto = <T>(list: (T | null)[]) => x.map((y) => { const k = spec.x.indexOf(y); return k < 0 ? null : list[k]; });
  return { ...spec, x, series: spec.series.map((s) => ({ ...s, values: onto(s.values), ...(s.limits && { limits: onto(s.limits) }) })) };
}

export function niceTicks(min: number, max: number, count = 5): number[] {
  if (max <= min) max = min + 1;
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm > 7 ? 10 : norm > 3 ? 5 : norm > 1.5 ? 2 : 1) * mag;
  const start = Math.ceil(min / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= max + step * 1e-6; v += step) ticks.push(Math.round(v / step) * step);
  return ticks;
}

/** A short number for the axis and the read-out. Rounded as in the table and the sentences, so that no figure is 47.5 here and 47.6 there. */
export function compact(v: number, decimals = 0): string {
  const a = Math.abs(v);
  const say = (x: number, d: number) => x.toLocaleString('en-GB', { maximumFractionDigits: d });
  if (a >= 1e6) return `${say(v / 1e6, 1)}M`;
  if (a >= 1e4) return `${say(v / 1e3, a >= 1e5 ? 0 : 1)}K`;
  return say(v, a >= 100 ? 0 : decimals);
}

/** Decimals the axis needs so that every tick reads differently. */
const tickDecimals = (ticks: number[], decimals = 0) => {
  const step = ticks.length > 1 ? ticks[1] - ticks[0] : 1;
  return Math.max(decimals, step < 1 ? Math.ceil(-Math.log10(step) - 1e-9) : 0);
};

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

export interface Layout {
  w: number;
  h: number;
  l: number;
  r: number;
  t: number;
  b: number;
  x0: number;
  x1: number;
  yTop: number;
}

export function layout(spec: ChartSpec, width: number): Layout {
  const h = Array.isArray(spec.height) ? spec.height[width < 560 ? 0 : 1] : spec.height ?? (width < 480 ? 240 : 300);
  const all = [...spec.series.flatMap((s) => s.values), ...(spec.bands ?? []).flatMap((b) => b.hi), spec.target?.y].filter((v): v is number => v != null && Number.isFinite(v));
  const dataMax = all.length ? Math.max(...all) : 1;
  const ticks = niceTicks(0, spec.yMax ?? dataMax, 4);
  // Leave headroom: the axis ends on the first tick at or above the largest value.
  const step = ticks.length > 1 ? ticks[1] - ticks[0] : 1;
  const yTop = Math.ceil(((spec.yMax ?? dataMax) || 1) / step - 1e-9) * step || 1;
  const widest = Math.max(...[...ticks, yTop].map((t) => compact(t, tickDecimals(ticks, spec.decimals)).length));
  const end = Math.max(0, ...spec.series.map((s) => s.endLabel?.length ?? 0));
  return { w: width, h, l: 14 + widest * 7, r: end ? 16 + end * 7 : 14, t: spec.marks?.length || spec.ahead ? 26 : 12, b: spec.xLabel ? 46 : 28, x0: spec.x[0], x1: spec.x.at(-1) ?? spec.x[0] + 1, yTop };
}

/** Turns values into positions on the picture. Used by scripts that draw on top of a chart. */
export function scales(spec: ChartSpec, width: number) {
  const L = layout(spec, width);
  const pw = L.w - L.l - L.r;
  const ph = L.h - L.t - L.b;
  return {
    L,
    sx: (v: number) => L.l + (L.x1 === L.x0 ? pw / 2 : ((v - L.x0) / (L.x1 - L.x0)) * pw),
    sy: (v: number) => L.t + ph - (Math.min(v, L.yTop) / L.yTop) * ph,
    /** Back from a position to a value. */
    ix: (px: number) => L.x0 + ((px - L.l) / pw) * (L.x1 - L.x0),
    iy: (py: number) => Math.max(0, Math.min(L.yTop, ((L.t + ph - py) / ph) * L.yTop)),
  };
}
const line = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
export const ghostPath = (g: Ghost, sx: (v: number) => number, sy: (v: number) => number) => line(g.x.map((x, i) => [sx(x), sy(g.values[i])]));

export function renderLineChart(spec: ChartSpec, width = 720): string {
  const L = layout(spec, width);
  const pw = L.w - L.l - L.r;
  const ph = L.h - L.t - L.b;
  const sx = (v: number) => L.l + (L.x1 === L.x0 ? pw / 2 : ((v - L.x0) / (L.x1 - L.x0)) * pw);
  const sy = (v: number) => L.t + ph - (v / L.yTop) * ph;
  const f = (n: number) => n.toFixed(1);
  const out: string[] = [];
  out.push(`<svg viewBox="0 0 ${L.w} ${L.h}" width="${L.w}" height="${L.h}" role="img" aria-label="${esc(chartLabel(spec))}">`);

  // Grid and y ticks. Small values need more decimals than the figures themselves, or two ticks would read the same.
  const ticks = niceTicks(0, L.yTop, 4);
  const fine = tickDecimals(ticks, spec.decimals);
  for (const t of ticks) {
    const y = sy(t);
    out.push(`<line class="lc-grid" x1="${L.l}" x2="${L.w - L.r}" y1="${f(y)}" y2="${f(y)}"/>`);
    out.push(`<text class="lc-tick" x="${L.l - 8}" y="${f(y + 4)}" text-anchor="end">${compact(t, fine)}</text>`);
  }
  // X ticks: aim for one label per ~80px.
  const want = Math.max(2, Math.min(8, Math.floor(pw / 80)));
  let xt = niceTicks(L.x0, L.x1, want).filter((v) => Number.isInteger(v) || spec.xFmt === 'num');
  if (spec.xFmt === 'year') xt = xt.filter((v) => Number.isInteger(v));
  for (const t of xt) {
    out.push(`<text class="lc-tick" x="${f(sx(t))}" y="${L.t + ph + 18}" text-anchor="middle">${t}</text>`);
  }
  if (spec.xLabel) out.push(`<text class="lc-axis" x="${f(L.l + pw / 2)}" y="${L.h - 6}" text-anchor="middle">${esc(spec.xLabel)}</text>`);
  out.push(`<line class="lc-base" x1="${L.l}" x2="${L.w - L.r}" y1="${f(sy(0))}" y2="${f(sy(0))}"/>`);

  if (spec.projected && spec.projected.after < L.x1) {
    const x = sx(Math.max(spec.projected.after, L.x0));
    out.push(`<rect class="lc-ahead" x="${f(x)}" y="${L.t}" width="${f(L.w - L.r - x)}" height="${f(ph)}"/>`);
  }
  if (spec.ahead && spec.ahead.x < L.x1) {
    const x = sx(Math.max(spec.ahead.x, L.x0));
    out.push(`<rect class="lc-ahead" x="${f(x)}" y="${L.t}" width="${f(L.w - L.r - x)}" height="${f(ph)}"/>`);
    out.push(`<text class="lc-marklabel" x="${f(L.w - L.r)}" y="${L.t - 9}" text-anchor="end">${esc(spec.ahead.label)}</text>`);
  }
  for (const b of spec.bands ?? []) {
    // A gap in the figures is a gap in the band.
    let run: number[] = [];
    const flush = () => {
      if (run.length > 1) {
        const top = run.map((k) => [sx(spec.x[k]), sy(Math.min(b.hi[k]!, L.yTop))] as [number, number]);
        const low = run.map((k) => [sx(spec.x[k]), sy(Math.min(b.lo[k]!, L.yTop))] as [number, number]).reverse();
        out.push(`<path class="lc-band ${b.tone ?? 'narrow'} lc-f${b.slot ?? 1}" d="${line(top)}${line(low).replace('M', 'L')}z"/>`);
      }
      run = [];
    };
    spec.x.forEach((_, k) => (b.lo[k] == null || b.hi[k] == null ? flush() : run.push(k)));
    flush();
  }
  out.push('<g class="lc-ghosts">');
  for (const hit of [false, true]) {
    const d = (spec.ghosts ?? []).filter((g) => !!g.hit === hit).map((g) => ghostPath(g, sx, sy)).join('');
    if (d) out.push(`<path class="lc-ghost${hit ? ' hit' : ''}" d="${d}"/>`);
  }
  out.push('</g>');
  if (spec.target) {
    const y = sy(spec.target.y);
    out.push(`<line class="lc-target" x1="${L.l}" x2="${L.w - L.r}" y1="${f(y)}" y2="${f(y)}"/>`);
  }

  for (const m of spec.marks ?? []) {
    if (m.x < L.x0 || m.x > L.x1) continue;
    const x = sx(m.x);
    // The words stand to the right of the line, unless they would run out of the picture there. A letter is about 7 wide.
    const wide = m.label.length * 7 + 5;
    const anchor = x - wide >= 0 && (x + wide > L.w || x > L.l + pw * 0.7) ? 'end' : 'start';
    out.push(`<line class="lc-mark" x1="${f(x)}" x2="${f(x)}" y1="${L.t - 4}" y2="${f(sy(0))}"/>`);
    out.push(`<text class="lc-marklabel" x="${f(x + (anchor === 'end' ? -5 : 5))}" y="${L.t - 12}" text-anchor="${anchor}">${esc(m.label)}</text>`);
  }

  const ends: { x: number; y: number; text: string }[] = [];
  const crosses = (from: number, to: number) => spec.breakAt != null && from < spec.breakAt && to >= spec.breakAt;
  const open = (s: Series, k: number) => !spec.plainLines && !!limitAt(s, k);
  spec.series.forEach((s, i) => {
    const slot = s.slot ?? ((i % 4) + 1);
    if (s.kind === 'bar') {
      const bw = Math.max(2, Math.min(24, pw / spec.x.length - 2));
      s.values.forEach((v, k) => {
        if (v == null || v <= 0) return;
        const y = sy(v);
        const hgt = sy(0) - y;
        const r = Math.min(3, bw / 2, hgt);
        const x = sx(spec.x[k]) - bw / 2;
        out.push(`<path class="lc-bar lc-f${slot}" d="M${f(x)},${f(sy(0))}V${f(y + r)}q0,-${f(r)} ${f(r)},-${f(r)}h${f(bw - 2 * r)}q${f(r)},0 ${f(r)},${f(r)}V${f(sy(0))}z"/>`);
      });
    } else {
      let d = '';
      // Where only a limit is known the true line lies somewhere below (or above) it, so that part is dotted.
      let dots = '';
      let dotting = false;
      let pen = false;
      let first: [number, number] | null = null;
      let last: [number, number] | null = null;
      s.values.forEach((v, k) => {
        if (v == null) return void (pen = false);
        if (k && crosses(spec.x[k - 1], spec.x[k])) pen = false;
        const p: [number, number] = [sx(spec.x[k]), sy(Math.min(v, L.yTop))];
        const loose = pen && (open(s, k) || open(s, k - 1));
        // One path for neighbouring years, so that the dots stay evenly spaced.
        if (loose) dots += `${dotting ? '' : `M${f(last![0])},${f(last![1])}`}L${f(p[0])},${f(p[1])}`;
        dotting = loose;
        d += `${pen && !loose ? 'L' : 'M'}${f(p[0])},${f(p[1])}`;
        pen = true;
        first ??= p;
        last = p;
      });
      if (!d) return;
      if (spec.area && first && last) {
        out.push(`<path class="lc-area lc-f${slot}" d="${d}L${f((last as [number, number])[0])},${f(sy(0))}L${f((first as [number, number])[0])},${f(sy(0))}z"/>`);
      }
      out.push(`<path class="lc-line lc-s${slot}${s.dashed ? ' lc-dash' : ''}" d="${d}"/>`);
      if (dots) out.push(`<path class="lc-line lc-limit lc-s${slot}" d="${dots}"/>`);
      if (s.endLabel && last) out.push(`<circle class="lc-dot lc-f${slot}" cx="${f((last as [number, number])[0])}" cy="${f((last as [number, number])[1])}" r="4"/>`);
      if (s.endLabel && last) ends.push({ x: (last as [number, number])[0] + 9, y: (last as [number, number])[1] + 4, text: s.endLabel });
      // Years without a figure: join the figures on either side with a faint line, except across a new method.
      const known = s.values.flatMap((v, k) => (v == null ? [] : [k]));
      const at = (k: number) => `${f(sx(spec.x[k]))},${f(sy(Math.min(s.values[k]!, L.yTop)))}`;
      const joins = known.slice(1).flatMap((k, j) => (k - known[j] > 1 && !crosses(spec.x[known[j]], spec.x[k]) ? [`M${at(known[j])}L${at(k)}`] : []));
      if (joins.length) out.push(`<path class="lc-line lc-gap lc-s${slot}" d="${joins.join('')}"/>`);
      // A point with no neighbour on either side would otherwise be invisible.
      const alone = (k: number, n: number) => s.values[n] == null || crosses(spec.x[Math.min(k, n)], spec.x[Math.max(k, n)]);
      for (const k of known) if (alone(k, k - 1) && alone(k, k + 1) && !(s.endLabel && k === known.at(-1))) out.push(`<circle class="lc-dot lc-f${slot}" cx="${at(k).replace(',', '" cy="')}" r="4"/>`);
    }
    for (const k of s.flags ?? []) {
      const v = s.values[k];
      if (v == null) continue;
      out.push(`<circle class="lc-flag" cx="${f(sx(spec.x[k]))}" cy="${f(sy(v) - 9)}" r="4"/>`);
    }
  });

  // The goal's words stand above its line, or below it where a line of figures would run through them.
  if (spec.target) {
    const y = sy(spec.target.y), from = L.l + 4, to = from + spec.target.label.length * 6.3;
    const crossed = (base: number) => spec.series.reduce((n, s) => n + s.values.reduce((m: number, v, k) => {
      const next = s.values[k + 1];
      if (v == null || next == null || s.kind === 'bar') return m;
      return m + Array.from({ length: 13 }, (_, i) => i / 12).filter((t) => { const x = sx(spec.x[k] + (spec.x[k + 1] - spec.x[k]) * t), at = sy(Math.min(v + (next - v) * t, L.yTop)); return x >= from && x <= to && at > base - 12 && at < base + 4; }).length;
    }, 0), 0);
    const above = y - 6, below = y + 15;
    // A goal of 95% has little room above it. The words may then stand over the drawing, if a line would run through them below it and nothing else is written there.
    const free = !spec.marks?.length && (!spec.ahead || to < L.w - L.r - spec.ahead.label.length * 7.2 - 8);
    const room = { above: above - 11 > L.t || (free && above - 11 > 2 && !crossed(above) && crossed(below) > 0), below: below < sy(0) - 3 };
    const base = !room.above ? below : room.below && crossed(below) < crossed(above) ? below : above;
    out.push(`<text class="lc-targetlabel" x="${from}" y="${f(base)}">${esc(spec.target.label)}</text>`);
  }

  // Labels at the line ends keep a line of text apart, so two close results stay readable.
  ends.sort((a, b) => a.y - b.y).forEach((e, i) => { if (i) e.y = Math.max(e.y, ends[i - 1].y + 15); });
  for (const e of ends) out.push(`<text class="lc-endlabel" x="${f(e.x)}" y="${f(e.y)}">${esc(e.text)}</text>`);

  out.push(`<line class="lc-cross" x1="0" x2="0" y1="${L.t}" y2="${f(sy(0))}" visibility="hidden"/>`);
  out.push('</svg>');
  return out.join('');
}

/** Has a line been joined across years without a figure? Never across a new method (renderLineChart). */
const bridged = (spec: ChartSpec): boolean => spec.series.some((s) => {
  if (s.kind === 'bar') return false;
  const known = s.values.flatMap((v, k) => (v == null ? [] : [k]));
  return known.slice(1).some((k, j) => k - known[j] > 1 && !(spec.breakAt != null && spec.x[known[j]] < spec.breakAt && spec.x[k] >= spec.breakAt));
});

export function legendHTML(spec: ChartSpec): string {
  const loose = !spec.plainLines && spec.series.some((s) => s.values.some((_, k) => limitAt(s, k)));
  const gaps = bridged(spec);
  if (spec.series.length < 2 && !spec.bands?.length && !spec.ghosts?.length && !loose && !gaps && !spec.projected && !spec.series.some((s) => s.flags?.length)) return '';
  const items = spec.series.map((s, i) => {
    const slot = s.slot ?? ((i % 4) + 1);
    return `<span class="lc-key"><i class="lc-sw lc-b${slot}${s.kind === 'bar' ? ' lc-sw-bar' : ''}${s.dashed ? ' lc-sw-dash' : ''}"></i>${esc(s.name)}</span>`;
  });
  for (const b of spec.bands ?? []) items.push(`<span class="lc-key"><i class="lc-sw lc-sw-band ${b.tone ?? 'narrow'} lc-b${b.slot ?? 1}"></i>${esc(b.name)}</span>`);
  if (spec.projected) items.push(`<span class="lc-key"><i class="lc-sw lc-sw-band lc-sw-ahead"></i>${esc(spec.projected.name)}</span>`);
  if (loose) items.push('<span class="lc-key"><i class="lc-sw lc-sw-limit"></i>Only a limit is known</span>');
  if (gaps) items.push('<span class="lc-key"><i class="lc-sw lc-sw-gap"></i>No figure in between</span>');
  if (spec.series.some((s) => s.flags?.length)) items.push('<span class="lc-key"><i class="lc-sw lc-sw-flag"></i>Flagged</span>');
  return items.join('');
}
