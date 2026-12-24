/**
 * Every country read against the 13 health targets. The targets and the rules are in
 * goals.ts, which has no data in it; this file puts the figures in.
 */
import { indicators, rangeOf, byIso } from './data';
import { targets, judge, workforceOf, type Target, type Reading, type Facts } from './goals.ts';
import { levelOf } from './levels.ts';
import { seedOf } from './stats.ts';

export { targets, dated, benchmarks, rowOf, lineOf, statusLabel, statusMark, kinds, kindOf, kindLabel, kindMark, stripOf, changeText, MAX_AGE, NEAR } from './goals.ts';
export type { Target, Reading, Status, Kind, Strip } from './goals.ts';

const newestOf = new Map<string, number>();
/** The newest year any country has for a measure. */
function newest(key: string): number {
  if (!newestOf.has(key)) newestOf.set(key, Math.max(...Object.values(indicators[key].series).map((s) => s.at(-1)![0])));
  return newestOf.get(key)!;
}
/** One published figure with WHO's range. Without a year, the latest. */
export function figureOf(key: string, iso: string, year?: number): { value: number; year: number; lo?: number; hi?: number } | undefined {
  const p = year == null ? indicators[key]?.series[iso]?.at(-1) : indicators[key]?.series[iso]?.find(([y]) => y === year);
  if (!p) return undefined;
  const r = rangeOf(key, iso, p[0]);
  return { value: p[1], year: p[0], ...(r ?? {}) };
}
function factsFor(t: Target, iso: string): Facts {
  if (t.key === 'workforce') return workforceOf(iso, indicators.doctors.series, indicators.nurses.series);
  const since = (indicators[t.key].series[iso] ?? []).filter(([y]) => y >= (t.baseYear ?? 0));
  return {
    now: figureOf(t.key, iso), first: t.baseYear ? figureOf(t.key, iso, t.baseYear) : undefined, newest: newest(t.key), level: levelOf(t.key),
    allZero: since.length > 0 && since.every(([, v]) => v === 0),
  };
}

const done = new Map<string, Reading>();
/** One country against one target. Worked out once for each build. */
export function read(t: Target, iso: string): Reading {
  const id = `${t.id}|${iso}`;
  if (!done.has(id)) done.set(id, judge(t, factsFor(t, iso), seedOf(id)));
  return done.get(id)!;
}

/** Every country read against every target. "Not rated" cells are never counted as rated. */
export function scorecard(isos: string[]) {
  return isos.map((iso) => {
    const cells = targets.map((t) => ({ t, r: read(t, iso) }));
    const n = (s: Reading['status']) => cells.filter((c) => c.r.status === s).length;
    return { iso, country: byIso.get(iso)!, cells, met: n('met'), near: n('near'), open: cells.filter((c) => c.r.tooClose).length, rated: cells.length - n('none') };
  });
}
