/**
 * Where a health measure is heading by 2030, with ranges learned from how wrong
 * the same method has been before.
 *
 * The method, in one line: carry on from the latest figure at a blend of the
 * country's own recent pace and the typical African pace, then widen it by the
 * errors this rule made on past years for other countries.
 *
 * Plain functions: the same code runs when the site is built, in the reader's
 * browser and in the tests. Written in words on /methods/#projection.
 */
import { median, quantileSorted, sorted } from './stats.ts';

export type Series = Record<string, [number, number][]>;
/** 'log' for rates, which fall by a share each year; 'logit' for percentages, which slow near 100. */
export type Scale = 'log' | 'logit';

export interface Setting { own: number; africa: number; years: number }
export interface Matrix { isos: string[]; years: number[]; raw: number[][]; z: number[][] }

export const forward = (scale: Scale) => (v: number): number => {
  if (scale === 'log') return Math.log(Math.max(v, 1e-3));
  const p = Math.min(0.995, Math.max(0.005, v / 100));
  return Math.log(p / (1 - p));
};
export const back = (scale: Scale) => (z: number): number => (scale === 'log' ? Math.exp(z) : 100 / (1 + Math.exp(-z)));

/** Every blend we try: how much of the country's own pace, how much of Africa's, over how many years. */
export const SETTINGS: Setting[] = [3, 5].flatMap((years) =>
  [0, 0.25, 0.5, 0.75, 1].flatMap((own) =>
    [0, 0.25, 0.5, 0.75, 1]
      .filter((africa) => own + africa <= 1 && !(own === 0 && africa === 0 && years !== 3))
      .map((africa) => ({ own, africa, years })),
  ),
);
const NO_CHANGE: Setting = { own: 0, africa: 0, years: 3 };

/** Countries by years. A zero has no logarithm, so on the log scale it counts as no figure. */
export function toMatrix(series: Series, scale: Scale): Matrix {
  const isos = Object.keys(series);
  const all = new Set<number>();
  for (const s of Object.values(series)) for (const [y] of s) all.add(y);
  const years = [...all].sort((a, b) => a - b);
  const at = new Map(years.map((y, i) => [y, i]));
  const f = forward(scale);
  const raw = isos.map((iso) => {
    const row = new Array<number>(years.length).fill(NaN);
    for (const [y, v] of series[iso]) row[at.get(y)!] = scale === 'log' && v === 0 ? NaN : v;
    return row;
  });
  return { isos, years, raw, z: raw.map((row) => row.map((v) => (Number.isNaN(v) ? NaN : f(v)))) };
}

/** Yearly pace of each country over the last `k` years, on the working scale. */
function paces(z: number[][], o: number, k: number): number[] {
  return z.map((row) => (row[o] - row[o - k]) / k);
}
const finite = (a: number[]) => a.filter((v) => Number.isFinite(v));

/** The pace used for each country, and the African median pace, standing at year index `o`. */
export function blend(z: number[][], o: number, s: Setting): { pace: number[]; africa: number } {
  if (s.own === 0 && s.africa === 0) return { pace: z.map(() => 0), africa: 0 };
  const own = paces(z, o, s.years);
  const africa = median(finite(own));
  return { pace: own.map((b) => s.own * b + s.africa * africa), africa };
}

/** Predictions for every country, `h` years after year index `o`. */
export function predict(z: number[][], o: number, h: number, s: Setting): number[] {
  const { pace } = blend(z, o, s);
  return z.map((row, i) => row[o] + h * pace[i]);
}

/** The first year with enough years behind it to measure a pace. */
const START = 5;
/** Years we can stand in and look `h` ahead to a figure we already have. */
export const origins = (years: number, h: number): number[] => {
  const out: number[] = [];
  for (let o = START; o + h <= years - 1; o++) out.push(o);
  return out;
};

export interface Track {
  /** Years ahead that were tested: the same distance as from the latest figure to 2030. */
  horizon: number;
  /** Predictions checked against what happened. */
  n: number;
  /** Average miss compared with assuming no change: below 1 is better. */
  ratio: number;
  /** Middle size of a miss, in the measure's own unit. */
  typicalMiss: number;
  /** Share of outcomes inside the 80% range, before and after widening. */
  caughtRaw: number;
  caught: number;
  /** Earliest and latest year we stood in. */
  from: number;
  to: number;
  /** Stated chances and what happened, for the reliability check. */
  stated: number[];
  happened: number[];
}

export interface Model {
  scale: Scale;
  years: number[];
  isos: string[];
  last: number;
  horizon: number;
  setting: Setting;
  /** How much the past errors are stretched, so that 80% ranges catch about 80%. */
  widen: number;
  africaPace: number;
  matrix: Matrix;
  pace: number[];
  /** Whole past error paths: which country and year they come from, and the error 1 to `horizon` years on. */
  paths: { iso: string; from: number; err: number[] }[];
  track: Track;
}

const WIDEN = Array.from({ length: 21 }, (_, i) => 1 + i / 10);

/**
 * The strict test, then the live model.
 *
 * Strict test: stand in each past year, pick the setting using only outcomes
 * already known by then, predict as far ahead as 2030 is now, and compare. A
 * country's own errors are never used for its own range.
 */
export function fit(series: Series, scale: Scale, goal = 2030): Model {
  const matrix = toMatrix(series, scale);
  const { z, raw, years, isos } = matrix;
  const T = years.length - 1;
  const H = goal - years[T];
  const g = back(scale);
  const O = origins(years.length, H);
  const key = (s: Setting) => `${s.own}|${s.africa}|${s.years}`;
  // Errors for every setting and every past year, once.
  const err = new Map<string, Map<number, number[]>>();
  const miss = new Map<string, Map<number, number[]>>();
  for (const s of SETTINGS) {
    const e = new Map<number, number[]>();
    const m = new Map<number, number[]>();
    for (const o of O) {
      const p = predict(z, o, H, s);
      e.set(o, p.map((v, i) => z[i][o + H] - v));
      m.set(o, p.map((v, i) => Math.abs(g(v) - raw[i][o + H])));
    }
    err.set(key(s), e);
    miss.set(key(s), m);
  }
  const choose = (known: number[]): Setting => {
    let best = SETTINGS[0];
    let low = Infinity;
    for (const s of SETTINGS) {
      let sum = 0;
      let n = 0;
      for (const o of known) for (const v of miss.get(key(s))!.get(o)!) if (Number.isFinite(v)) { sum += v; n++; }
      if (n && sum / n < low) { low = sum / n; best = s; }
    }
    return best;
  };

  const rows: { o: number; iso: string; lo: number; hi: number; wide: number; act: number; miss: number; none: number }[] = [];
  const done: { o: number; list: [number, number, number][] }[] = [];
  const stated: number[] = [];
  const happened: number[] = [];
  const CUTS = [0, 0.1, 0.2, 0.3, 0.4, 0.5];
  // The size of the problem: the rate itself, or the share still missed.
  const gap = scale === 'log' ? (v: number) => Math.exp(v) : (v: number) => 100 - g(v);
  for (const o of O) {
    const known = O.filter((q) => q + H <= o);
    if (!known.length) continue;
    const s = choose(known);
    let widen = 1;
    const past = done.filter((d) => d.o + H <= o);
    if (past.length) {
      for (const k of WIDEN) {
        widen = k;
        let hit = 0;
        let n = 0;
        for (const d of past) for (const [lo, hi, a] of d.list) { n++; if (lo * k <= a && a <= hi * k) hit++; }
        if (hit / n >= 0.8) break;
      }
    }
    const p = predict(z, o, H, s);
    const e = known.map((q) => err.get(key(s))!.get(q)!);
    const list: [number, number, number][] = [];
    for (let i = 0; i < isos.length; i++) {
      const y = z[i][o + H];
      if (!Number.isFinite(y) || !Number.isFinite(p[i])) continue;
      const pool = sorted(finite(e.flatMap((row) => row.filter((_, j) => j !== i))));
      const lo = quantileSorted(pool, 0.1);
      const hi = quantileSorted(pool, 0.9);
      const act = y - p[i];
      list.push([lo, hi, act]);
      rows.push({ o, iso: isos[i], lo, hi, wide: widen, act, miss: miss.get(key(s))!.get(o)![i], none: miss.get(key(NO_CHANGE))!.get(o)![i] });
      const now = gap(z[i][o]);
      for (const c of CUTS) {
        const line = now * (1 - c);
        let n = 0;
        for (const v of pool) if (gap(p[i] + v * widen) <= line) n++;
        stated.push(n / pool.length);
        happened.push(gap(y) <= line ? 1 : 0);
      }
    }
    done.push({ o, list });
  }

  // The live model uses every completed test.
  const setting = choose(O);
  let widen = 1;
  for (const k of WIDEN) {
    widen = k;
    if (rows.filter((r) => r.lo * k <= r.act && r.act <= r.hi * k).length / rows.length >= 0.8) break;
  }
  const { pace, africa } = blend(z, T, setting);
  const paths: Model['paths'] = [];
  for (const o of O) {
    const per = Array.from({ length: H }, (_, h) => predict(z, o, h + 1, setting));
    for (let i = 0; i < isos.length; i++) {
      const e = per.map((p, h) => z[i][o + h + 1] - p[i]);
      if (e.every(Number.isFinite)) paths.push({ iso: isos[i], from: years[o], err: e });
    }
  }
  const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((t, r) => t + (Number.isFinite(f(r)) ? f(r) : 0), 0);
  const ok = rows.filter((r) => Number.isFinite(r.miss) && Number.isFinite(r.none));
  return {
    scale, years, isos, last: years[T], horizon: H, setting, widen, africaPace: africa, matrix, pace, paths,
    track: {
      horizon: H,
      n: rows.length,
      ratio: ok.reduce((t, r) => t + r.miss, 0) / ok.reduce((t, r) => t + r.none, 0),
      typicalMiss: median(ok.map((r) => r.miss)),
      caughtRaw: sum((r) => (r.lo <= r.act && r.act <= r.hi ? 1 : 0)) / rows.length,
      caught: sum((r) => (r.lo * r.wide <= r.act && r.act <= r.hi * r.wide ? 1 : 0)) / rows.length,
      from: years[rows[0].o],
      to: years[rows.at(-1)!.o],
      stated,
      happened,
    },
  };
}

export interface Future { iso: string; from: number; values: number[] }
export interface Outlook {
  iso: string;
  /** Latest year and value. */
  base: { year: number; value: number };
  /** Years after the latest figure, up to the goal year. */
  years: number[];
  /** Middle path. */
  middle: number[];
  /** Ranges that should hold 80% and 50% of futures. */
  low80: number[];
  high80: number[];
  low50: number[];
  high50: number[];
  /** One possible future for each past error path of another country. */
  futures: Future[];
}

/** What is left of a model once it is fitted: small enough to send to a phone. Numbers are rounded here, once, so every page and file agrees. */
export interface Slim {
  scale: Scale;
  last: number;
  horizon: number;
  widen: number;
  /** Latest figure and yearly pace on the working scale, for each country that has both. */
  start: Record<string, [value: number, pace: number]>;
  /** [country, year, error 1 to `horizon` years on]. */
  paths: [string, number, number[]][];
}
export function slim(m: Model, exact = false): Slim {
  const T = m.years.length - 1;
  const r = (v: number) => (exact ? v : Math.round(v * 1e4) / 1e4);
  const start: Slim['start'] = {};
  m.isos.forEach((iso, i) => {
    if (Number.isFinite(m.matrix.z[i][T]) && Number.isFinite(m.pace[i])) start[iso] = [m.matrix.raw[i][T], exact ? m.pace[i] : Math.round(m.pace[i] * 1e6) / 1e6];
  });
  return { scale: m.scale, last: m.last, horizon: m.horizon, widen: m.widen, start, paths: m.paths.map((p) => [p.iso, p.from, p.err.map(r)]) };
}

/** The outlook for one country, or null when it has no usable latest figure. */
export function outlook(model: Model | Slim, iso: string): Outlook | null {
  const m = 'start' in model ? model : slim(model, true);
  if (!m.start[iso]) return null;
  const [value, pace] = m.start[iso];
  const z0 = forward(m.scale)(value);
  const g = back(m.scale);
  const hs = Array.from({ length: m.horizon }, (_, h) => h + 1);
  const futures = m.paths.filter(([from]) => from !== iso).map(([from, year, err]) => ({ iso: from, from: year, values: hs.map((h) => g(z0 + h * pace + err[h - 1] * m.widen)) }));
  const cols = hs.map((h) => sorted(futures.map((f) => f.values[h - 1])));
  return {
    iso,
    base: { year: m.last, value },
    years: hs.map((h) => m.last + h),
    middle: hs.map((h) => g(z0 + h * pace)),
    low80: cols.map((c) => quantileSorted(c, 0.1)),
    high80: cols.map((c) => quantileSorted(c, 0.9)),
    low50: cols.map((c) => quantileSorted(c, 0.25)),
    high50: cols.map((c) => quantileSorted(c, 0.75)),
    futures,
  };
}

/**
 * A smaller set of futures that tells the same story: `n` of them, spread evenly
 * over where they end, in a mixed order. Used to draw 100 futures instead of 700.
 */
export function sampleFutures(o: Outlook, n = 100): Future[] {
  const s = o.futures.slice().sort((a, b) => a.values.at(-1)! - b.values.at(-1)!);
  const picked = Array.from({ length: Math.min(n, s.length) }, (_, i) => s[Math.floor(((i + 0.5) / n) * s.length)]);
  // A fixed shuffle: 37 shares no factor with 100, so every future is used once.
  return picked.map((_, i) => picked[(i * 37 + 11) % picked.length]);
}

export type Aim = { type: 'max' | 'min'; value: number };
export const reached = (aim: Aim, v: number): boolean => (aim.type === 'max' ? v <= aim.value : v >= aim.value);
/** Share of the possible futures that reach the aim by the goal year. */
export const chance = (o: Outlook, aim: Aim): number => o.futures.filter((f) => reached(aim, f.values.at(-1)!)).length / o.futures.length;

// ------------------------------------------------------------------ Pace, precedent and what-if

/**
 * The gap: the rate itself, or for coverage the share still missed. Pace is then
 * always "the gap shrinks by x% a year", whichever way the measure runs.
 */
export const gapOf = (scale: Scale, v: number): number => (scale === 'log' ? v : 100 - v);
export const fromGap = (scale: Scale, gap: number): number => (scale === 'log' ? gap : 100 - gap);

/** Yearly shrink of the gap between two figures `years` apart. 0.05 means 5% a year; negative means it grew. */
export const yearlyCut = (scale: Scale, from: number, to: number, years: number): number => {
  const a = gapOf(scale, from);
  const b = gapOf(scale, to);
  return a > 0 && b > 0 ? 1 - (b / a) ** (1 / years) : NaN;
};
/** The path if the gap shrinks by `cut` every year. */
export const whatIf = (scale: Scale, from: number, cut: number, years: number): number[] =>
  Array.from({ length: years }, (_, h) => fromGap(scale, Math.max(0, gapOf(scale, from) * (1 - cut) ** (h + 1))));

export interface Precedent { need: number; years: number; countries: { iso: string; from: number; to: number; cut: number }[]; of: number }
/**
 * Has anyone done it? African countries whose gap shrank by at least `need`
 * (0.4 = 40%) within any `years` years on record, each with its best stretch.
 *
 * The fall is measured from the lowest level the country had already reached by
 * the start of the stretch, so coming back from a war or an epidemic does not
 * count as progress. A rise that happened before the record starts cannot be seen.
 * The lower level must also have held in the following year, where there is one, so
 * a single odd year does not count either.
 */
export function precedent(series: Series, scale: Scale, need: number, years: number): Precedent {
  const found: Precedent['countries'] = [];
  let of = 0;
  for (const [iso, s] of Object.entries(series)) {
    const at = new Map(s);
    let best: Precedent['countries'][number] | null = null;
    let tried = false;
    let lowest = Infinity;
    for (const [y, v] of s) {
      lowest = Math.min(lowest, gapOf(scale, v));
      const w = at.get(y + years);
      const a = lowest;
      if (w == null || !(a > 0)) continue;
      tried = true;
      const end = Math.max(0, gapOf(scale, w), gapOf(scale, at.get(y + years + 1) ?? w));
      const cut = 1 - end / a;
      if (!best || cut > best.cut) best = { iso, from: y, to: y + years, cut };
    }
    if (tried) of++;
    if (best && best.cut >= need) found.push(best);
  }
  found.sort((a, b) => b.cut - a.cut);
  return { need, years, countries: found, of };
}

/** Every country's yearly pace over the last `k` years, for the marks on the slider. */
export function recentCuts(series: Series, scale: Scale, k = 5): { iso: string; cut: number }[] {
  const newest = Math.max(...Object.values(series).map((s) => s.at(-1)![0]));
  return Object.entries(series)
    .map(([iso, s]) => {
      const at = new Map(s);
      const b = at.get(newest);
      const a = at.get(newest - k);
      return { iso, cut: a != null && b != null ? yearlyCut(scale, a, b, k) : NaN };
    })
    .filter((x) => Number.isFinite(x.cut))
    .sort((a, b) => b.cut - a.cut);
}

/**
 * Did the latest figure jump? True when its change from the year before is larger than
 * 95 in 100 of all one-year changes on record for this measure. The outlook starts from
 * the latest figure, so the reader should know.
 */
export function jump(m: Model, iso: string): { year: number; before: number; now: number } | null {
  const i = m.isos.indexOf(iso);
  const T = m.years.length - 1;
  if (i < 0) return null;
  const d = (row: number[], t: number) => Math.abs(row[t] - row[t - 1]);
  const last = d(m.matrix.z[i], T);
  if (!Number.isFinite(last)) return null;
  const all = sorted(m.matrix.z.flatMap((row) => finite(row.map((_, t) => (t ? d(row, t) : NaN)))));
  return last > quantileSorted(all, 0.95) ? { year: m.last, before: m.matrix.raw[i][T - 1], now: m.matrix.raw[i][T] } : null;
}

/** Groups stated chances into bands and counts how often each came true. */
export function reliability(stated: number[], happened: number[], edges = [0, 0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95, 1.0001]) {
  const out: { stated: number; happened: number; n: number }[] = [];
  for (let k = 0; k + 1 < edges.length; k++) {
    let s = 0, h = 0, n = 0;
    for (let i = 0; i < stated.length; i++) if (stated[i] >= edges[k] && stated[i] < edges[k + 1]) { s += stated[i]; h += happened[i]; n++; }
    if (n) out.push({ stated: s / n, happened: h / n, n });
  }
  const base = happened.reduce((a, b) => a + b, 0) / happened.length;
  const brier = stated.reduce((t, p, i) => t + (p - happened[i]) ** 2, 0) / stated.length;
  const brierBase = happened.reduce((t, y) => t + (base - y) ** 2, 0) / happened.length;
  return { bands: out, brier, brierBase, n: stated.length };
}
