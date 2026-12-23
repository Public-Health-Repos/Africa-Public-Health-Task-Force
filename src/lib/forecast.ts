/**
 * Where a health measure is heading by 2030, with ranges learned from how wrong
 * the same method has been before.
 *
 * The method, in one line: carry on from the latest figure at every blend of the
 * country's own recent pace and the middle African pace that did well on past years,
 * and add the errors those blends made for other countries that stood at a similar level.
 *
 * Plain functions: the same code runs when the site is built, in the reader's
 * browser and in the tests. Written in words on /methods/#projection.
 */
import { median, quantileSorted, sorted } from './stats.ts';

export type Series = Record<string, [number, number][]>;
/** 'log' for rates, which fall by a share each year; 'logit' for percentages, which slow near 100. */
export type Scale = 'log' | 'logit';

/** A blend: how much of the country's own pace, how much of the middle African pace, measured over how many years. */
export interface Setting { own: number; africa: number; years: 3 | 5 }
export interface Matrix { isos: string[]; years: number[]; raw: number[][]; z: number[][] }

export const forward = (scale: Scale) => (v: number): number => {
  if (scale === 'log') return Math.log(Math.max(v, 1e-3));
  const p = Math.min(0.995, Math.max(0.005, v / 100));
  return Math.log(p / (1 - p));
};
export const back = (scale: Scale) => (z: number): number => (scale === 'log' ? Math.exp(z) : 100 / (1 + Math.exp(-z)));

/** Every blend we try. */
export const SETTINGS: Setting[] = ([3, 5] as const).flatMap((years) =>
  [0, 0.25, 0.5, 0.75, 1].flatMap((own) =>
    [0, 0.25, 0.5, 0.75, 1]
      .filter((africa) => own + africa <= 1 && !(own === 0 && africa === 0 && years !== 3))
      .map((africa) => ({ own, africa, years })),
  ),
);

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

/**
 * The year a pace is measured from. Many figures dipped in 2020 and 2021, during the COVID-19 pandemic,
 * and then came back. Measured from the dip, the return would look like a trend, so we start in 2019.
 */
export const paceFrom = (last: number, years: number): number => (last - years === 2020 || last - years === 2021 ? 2019 : last - years);
/** Where a pace starts: the middle of three years around its first year, so that one odd year is not taken for a trend. */
const startLevel = (row: (number | undefined)[], i: number): number => {
  const three = [row[i - 1], row[i], row[i + 1]].filter((v): v is number => v != null && Number.isFinite(v));
  return three.length === 3 ? median(three) : row[i] ?? NaN;
};

const finite = (a: number[]) => a.filter((v) => Number.isFinite(v));
const slot = (years: 3 | 5): 0 | 1 => (years === 3 ? 0 : 1);

/** Standing at year index `o`: each country's own yearly pace over 3 and over 5 years, and the African middle of both. */
interface Paces { own: [number[], number[]]; africa: [number, number] }
function pacesAt(m: Matrix, o: number): Paces {
  const own = ([3, 5] as const).map((k) => {
    const i = m.years.indexOf(paceFrom(m.years[o], k));
    return m.z.map((row) => (i < 0 ? NaN : (row[o] - startLevel(row, i)) / (m.years[o] - m.years[i])));
  }) as Paces['own'];
  return { own, africa: own.map((x) => median(finite(x))) as Paces['africa'] };
}
/** The pace a blend uses for one country. */
const paceOf = (s: Setting, own: readonly number[], africa: readonly number[]): number => s.own * own[slot(s.years)] + s.africa * africa[slot(s.years)];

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
  /** The years overlap and a country's misses resemble each other: about how many separate checks these are worth. */
  worth: number;
  /** Average miss of the middle path compared with assuming no change: below 1 is better. */
  ratio: number;
  /** How far the whole range of futures was from what happened (CRPS), as a share of the miss when assuming no change. */
  crps: number;
  /** Middle size of a miss, in the measure's own unit. */
  typicalMiss: number;
  /** Share of outcomes inside the 80% range, before and after widening. */
  caughtRaw: number;
  caught: number;
  /** Earliest and latest year we stood in. */
  from: number;
  to: number;
  /** Stated chances and what happened, at six test lines: no change, and 10 to 50% of the gap closed. */
  stated: number[];
  happened: number[];
  /** The same at the real goal, wherever the goal was already known in the year we stood in. */
  goalStated: number[];
  goalHappened: number[];
}

export interface Model {
  scale: Scale;
  years: number[];
  isos: string[];
  last: number;
  horizon: number;
  /** The blends in use: every one that did about as well on past years as the best. */
  blends: Setting[];
  /** How much the futures are stretched around their middle, so that 80% ranges catch about 80%. */
  widen: number;
  matrix: Matrix;
  /** Paces now. */
  now: Paces;
  /** Whole past error paths. */
  paths: Path[];
  track: Track;
}
/** What happened once to one country: where it stood, its paces then, and the change 1 to `horizon` years on. */
export interface Path { iso: string; from: number; level: number; own: [number, number]; africa: [number, number]; change: number[] }

/** The version in use, chosen on 23 December 2026 by the test published on /methods/#track-record (scripts/compare-projections.mjs). */
export const DEFAULTS = { near: 2, part: 0.5 };
/** The day that version was chosen. Change it together with the method: the projections are then saved anew (src/lib/record.ts). */
export const METHOD = '2026-12-23';
/** How the method is set up. */
export interface Setup {
  goal?: number;
  /** Keep every blend whose average miss is at most this many standard errors above the best one's. */
  near?: number;
  /** Learn from this share of past cases: those that started nearest to the country's level. */
  part?: number;
  /** The goal's line for a country, standing in a past year, or NaN when it could not be known yet. */
  line?: (row: number[], years: number[], o: number) => number;
  /** True when lower is better. */
  low?: boolean;
}
const WIDEN = Array.from({ length: 21 }, (_, i) => 1 + i / 10);
const LEAST = 40;
const mean = (a: number[]) => a.reduce((t, v) => t + v, 0) / a.length;

/** The cases that started nearest to `level`: `part` of them, never fewer than 40, and all that tie with the last one. */
export function nearest<T>(cases: T[], levelOf: (c: T) => number, level: number, part: number): T[] {
  const keep = Math.max(LEAST, Math.ceil(cases.length * part));
  if (keep >= cases.length) return cases;
  const gaps = cases.map((c) => Math.abs(levelOf(c) - level));
  const edge = sorted(gaps)[keep - 1] + 1e-9;
  return cases.filter((_, i) => gaps[i] <= edge);
}

/**
 * The strict test, then the live model.
 *
 * Strict test: stand in each past year, choose the blends using only outcomes
 * already known by then, look as far ahead as 2030 is now, and compare. A
 * country's own errors are never used for its own range.
 */
export function fit(series: Series, scale: Scale, { goal = 2030, near = DEFAULTS.near, part = DEFAULTS.part, line, low = scale === 'log' }: Setup = {}): Model {
  const matrix = toMatrix(series, scale);
  const { z, raw, years, isos } = matrix;
  const T = years.length - 1;
  const H = goal - years[T];
  const g = back(scale);
  const f = forward(scale);
  const O = origins(years.length, H);
  const P = new Map([...O, T].map((o) => [o, pacesAt(matrix, o)]));
  const ownOf = (o: number, i: number): [number, number] => [P.get(o)!.own[0][i], P.get(o)!.own[1][i]];
  /** A country can be used in a year when it has a figure for it and for the years its pace is measured over. */
  const usable = (o: number, i: number) => Number.isFinite(z[i][o]) && ownOf(o, i).every(Number.isFinite);
  const ahead = (s: Setting, o: number, i: number, h: number) => z[i][o] + h * paceOf(s, ownOf(o, i), P.get(o)!.africa);

  // Every case we can learn from or be tested on, and every blend's miss on it.
  const cases = O.flatMap((o) => isos.flatMap((_, i) => (usable(o, i) && Number.isFinite(z[i][o + H]) ? [{ o, i }] : [])));
  const missOf = new Map(SETTINGS.map((s) => [s, cases.map(({ o, i }) => Math.abs(g(ahead(s, o, i, H)) - raw[i][o + H]))]));
  /** Every blend not clearly worse than the best: countries, not single years, are what we compare. */
  const choose = (upTo: number): Setting[] => {
    const use = cases.flatMap((c, k) => (c.o + H <= upTo ? [k] : []));
    const by = new Map<number, number[]>();
    for (const k of use) by.set(cases[k].i, [...(by.get(cases[k].i) ?? []), k]);
    const avg = SETTINGS.map((s) => mean(use.map((k) => missOf.get(s)![k])));
    const b = avg.indexOf(Math.min(...avg));
    const top = missOf.get(SETTINGS[b])!;
    return SETTINGS.filter((s, x) => {
      if (x === b) return true;
      if (!near) return false;
      const m = missOf.get(s)!;
      const d = [...by.values()].map((ks) => mean(ks.map((k) => m[k] - top[k])));
      const D = mean(d);
      const se = Math.sqrt(d.reduce((t, v) => t + (v - D) ** 2, 0) / (d.length - 1) / d.length);
      return D <= near * se;
    });
  };

  const CUTS = [0, 0.1, 0.2, 0.3, 0.4, 0.5];
  // The size of the problem: the rate itself, or the share still missed.
  const gap = scale === 'log' ? (v: number) => Math.exp(v) : (v: number) => 100 - g(v);
  interface Row { o: number; i: number; mid: number; lo: number; hi: number; y: number; wide: number; miss: number; none: number; crps: number }
  const rows: Row[] = [];
  const t: Pick<Track, 'stated' | 'happened' | 'goalStated' | 'goalHappened'> = { stated: [], happened: [], goalStated: [], goalHappened: [] };
  const held = (r: Row, k: number) => r.mid + (r.lo - r.mid) * k <= r.y && r.y <= r.mid + (r.hi - r.mid) * k;
  const stretch = (past: Row[]) => WIDEN.find((k) => past.filter((r) => held(r, k)).length / past.length >= 0.8) ?? WIDEN.at(-1)!;
  for (const o of O) {
    const known = cases.filter((c) => c.o + H <= o);
    if (!known.length) continue;
    const S = choose(o);
    const errs = S.map((s) => new Map(known.map((c) => [c, z[c.i][c.o + H] - ahead(s, c.o, c.i, H)])));
    const before = rows.filter((r) => r.o + H <= o);
    const wide = before.length ? stretch(before) : 1;
    for (const { i } of cases.filter((c) => c.o === o)) {
      const pool = nearest(known.filter((c) => c.i !== i), (c) => z[c.i][c.o], z[i][o], part);
      const v = sorted(S.flatMap((s, k) => { const p = ahead(s, o, i, H); return pool.map((c) => p + errs[k].get(c)!); }));
      const mid = quantileSorted(v, 0.5);
      const y = z[i][o + H];
      const act = raw[i][o + H];
      const at = (q: number) => g(mid + (quantileSorted(v, q) - mid) * wide);
      let crps = 0;
      for (let q = 1; q < 20; q++) { const x = at(q / 20); crps += (2 / 19) * (act < x ? (1 - q / 20) * (x - act) : (q / 20) * (act - x)); }
      rows.push({ o, i, mid, lo: quantileSorted(v, 0.1), hi: quantileSorted(v, 0.9), y, wide, miss: Math.abs(g(mid) - act), none: Math.abs(raw[i][o] - act), crps });
      const share = (ok: (x: number) => boolean) => v.reduce((n, x) => n + (ok(mid + (x - mid) * wide) ? 1 : 0), 0) / v.length;
      const now = gap(z[i][o]);
      for (const c of CUTS) {
        t.stated.push(share((x) => gap(x) <= now * (1 - c)));
        t.happened.push(gap(y) <= now * (1 - c) ? 1 : 0);
      }
      const L = line?.(raw[i], years, o) ?? NaN;
      if (Number.isFinite(L)) {
        t.goalStated.push(share((x) => (low ? x <= f(L) : x >= f(L))));
        t.goalHappened.push((low ? act <= L : act >= L) ? 1 : 0);
      }
    }
  }

  // How much the checks are worth: the spread of the share caught between countries, against chance alone.
  const caught = mean(rows.map((r) => (held(r, r.wide) ? 1 : 0)));
  const per = new Map<number, number>();
  for (const r of rows) per.set(r.i, (per.get(r.i) ?? 0) + (held(r, r.wide) ? 1 : 0) - caught);
  const spread = ([...per.values()].reduce((s, v) => s + v * v, 0) / rows.length ** 2) * (per.size / (per.size - 1));

  // The live model uses every completed test.
  const none = rows.reduce((s, r) => s + r.none, 0);
  const paths: Path[] = O.flatMap((o) => isos.flatMap((iso, i) => {
    const change = Array.from({ length: H }, (_, h) => z[i][o + h + 1] - z[i][o]);
    return usable(o, i) && change.every(Number.isFinite) ? [{ iso, from: years[o], level: z[i][o], own: ownOf(o, i), africa: P.get(o)!.africa, change }] : [];
  }));
  return {
    scale, years, isos, last: years[T], horizon: H, blends: choose(Infinity), widen: stretch(rows), matrix, now: P.get(T)!, paths,
    track: {
      horizon: H,
      n: rows.length,
      worth: Math.min(rows.length, Math.round((caught * (1 - caught)) / spread)),
      ratio: rows.reduce((s, r) => s + r.miss, 0) / none,
      crps: rows.reduce((s, r) => s + r.crps, 0) / none,
      typicalMiss: median(rows.map((r) => r.miss)),
      caughtRaw: mean(rows.map((r) => (held(r, 1) ? 1 : 0))),
      caught,
      from: years[rows[0].o],
      to: years[rows.at(-1)!.o],
      ...t,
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
  /** Middle path: half of the futures lie on each side. */
  middle: number[];
  /** Ranges that should hold 80% and 50% of futures. */
  low80: number[];
  high80: number[];
  low50: number[];
  high50: number[];
  /** Every possible future: one past surprise of another country, added to one of the blends. */
  futures: Future[];
}

/** What is left of a model once it is fitted: small enough to send to a phone. Numbers are rounded here, once, so every page and file agrees. */
export interface Slim {
  scale: Scale;
  last: number;
  horizon: number;
  widen: number;
  part: number;
  blends: [own: number, africa: number, years: 3 | 5][];
  /** The middle African pace now, over 3 and over 5 years, on the working scale. */
  africa: [number, number];
  /** The same in each past year. */
  then: Record<string, [number, number]>;
  /** Latest figure and own yearly pace over 3 and over 5 years, for each country that has them. */
  start: Record<string, [value: number, pace3: number, pace5: number]>;
  /** [country, year, level, own pace over 3 and 5 years, change 1 to `horizon` years on]. */
  paths: [string, number, number, number, number, number[]][];
}
export function slim(m: Model, exact = false, part = DEFAULTS.part): Slim {
  const T = m.years.length - 1;
  const r = (v: number, d = 4) => (exact ? v : Math.round(v * 10 ** d) / 10 ** d);
  const two = (a: readonly number[]) => a.map((v) => r(v, 6)) as [number, number];
  const start: Slim['start'] = {};
  m.isos.forEach((iso, i) => {
    const own = [m.now.own[0][i], m.now.own[1][i]];
    if (Number.isFinite(m.matrix.z[i][T]) && own.every(Number.isFinite)) start[iso] = [m.matrix.raw[i][T], ...two(own)];
  });
  return {
    scale: m.scale, last: m.last, horizon: m.horizon, widen: m.widen, part, blends: m.blends.map((s) => [s.own, s.africa, s.years]), africa: two(m.now.africa),
    then: Object.fromEntries(m.paths.map((p) => [p.from, two(p.africa)])), start,
    paths: m.paths.map((p) => [p.iso, p.from, r(p.level), ...two(p.own), p.change.map((v) => r(v))]),
  };
}

/** The outlook for one country, or null when it has no usable latest figure. */
export function outlook(model: Model | Slim, iso: string): Outlook | null {
  const m = 'start' in model ? model : slim(model, true);
  if (!m.start[iso]) return null;
  const [value, ...own] = m.start[iso];
  const z0 = forward(m.scale)(value);
  const g = back(m.scale);
  const hs = Array.from({ length: m.horizon }, (_, h) => h + 1);
  const like = nearest(m.paths.filter((p) => p[0] !== iso), (p) => p[2], z0, m.part);
  const raw = m.blends.flatMap(([a, b, years]) => {
    const s: Setting = { own: a, africa: b, years };
    const pace = paceOf(s, own, m.africa);
    return like.map(([from, year, , p3, p5, change]) => {
      const then = paceOf(s, [p3, p5], m.then[year]);
      return { iso: from, from: year, values: hs.map((h) => z0 + h * pace + change[h - 1] - h * then) };
    });
  });
  const cols = hs.map((h) => sorted(raw.map((f) => f.values[h - 1])));
  const mid = cols.map((c) => quantileSorted(c, 0.5));
  const at = (q: number) => cols.map((c, h) => g(mid[h] + (quantileSorted(c, q) - mid[h]) * m.widen));
  return {
    iso,
    base: { year: m.last, value },
    years: hs.map((h) => m.last + h),
    middle: mid.map(g),
    low80: at(0.1),
    high80: at(0.9),
    low50: at(0.25),
    high50: at(0.75),
    futures: raw.map((f) => ({ ...f, values: f.values.map((v, h) => g(mid[h] + (v - mid[h]) * m.widen)) })),
  };
}
/** How much a country's own pace and the middle African pace count, on average over the blends in use. */
export const weights = (m: Model | Slim): { own: number; africa: number } => {
  const b = m.blends.map((s) => (Array.isArray(s) ? [s[0], s[1]] : [s.own, s.africa]));
  return { own: mean(b.map((x) => x[0])), africa: mean(b.map((x) => x[1])) };
};

/**
 * A smaller set of futures that tells the same story: `n` of them, spread evenly over where they end, in a mixed
 * order. As many of them reach the aim as the chance says, to the nearest whole one. Used to draw 100 futures instead of 700.
 */
export function sampleFutures(o: Outlook, aim: Aim, n = 100): Future[] {
  const end = (f: Future) => f.values.at(-1)!;
  const all = o.futures.slice().sort((a, b) => end(a) - end(b));
  const [hit, miss] = [true, false].map((yes) => all.filter((f) => reached(aim, end(f)) === yes));
  const yes = Math.round((hit.length / all.length) * n);
  const evenly = (list: Future[], k: number) => Array.from({ length: k }, (_, i) => list[Math.floor(((i + 0.5) / k) * list.length)]);
  const picked = [...evenly(hit, yes), ...evenly(miss, n - yes)];
  // A fixed shuffle: 37 shares no factor with 100, so every future is used once.
  return picked.map((_, i) => picked[(i * 37 + 11) % n]);
}

export type Aim = { type: 'max' | 'min'; value: number };
/** Two ways to work out one figure can differ in the last digit a computer keeps, such as 0.125 and 0.12499999999999997. That is no difference. */
const HAIR = 1e-9;
export const reached = (aim: Aim, v: number): boolean => (aim.type === 'max' ? v <= aim.value * (1 + HAIR) : v >= aim.value * (1 - HAIR));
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

/**
 * Every country's yearly pace over the last `k` years, for the marks on the slider. The first year follows the
 * same two rules as in the projection: never 2020 or 2021, and the middle of three years around it.
 */
export function recentCuts(series: Series, scale: Scale, k: 3 | 5 = 5): { iso: string; cut: number; from: number }[] {
  const newest = Math.max(...Object.values(series).flatMap((s) => (s.length ? [s.at(-1)![0]] : [])));
  const from = paceFrom(newest, k);
  return Object.entries(series)
    .map(([iso, s]) => {
      const at = new Map(s);
      const now = at.get(newest);
      const first = startLevel([from - 1, from, from + 1].map((y) => at.get(y)), 1);
      return { iso, from, cut: now != null && Number.isFinite(first) ? yearlyCut(scale, first, now, newest - from) : NaN };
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
