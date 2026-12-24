/**
 * Projections on the record.
 *
 * A test on past years is kinder than real life: it knows how WHO revised its figures later. The honest test is
 * to write a projection down before the answer is known. So every projection is saved on the day it is first
 * shown, in a file that is never changed afterwards (scripts/save-forecasts.mjs), and marked here when WHO
 * publishes a figure for a later year.
 *
 * No data in here. Tested in tests/record.test.mjs. Shown on /methods/#on-record and in /data/forecasts.csv.
 */
import { fit, slim, outlook, chance, METHOD, type Series, type Slim } from './forecast.ts';
import { bare } from './atmost.ts';
import { outlookMeasures, exactOnly, aimFor, lineAt, isLow, type OutlookMeasure } from './aims.ts';

export interface SavedRow {
  /** WHO's latest figure on the day: year and value, to the last digit. Copies saved before 24 December 2026 hold five digits of it. */
  from: [number, number];
  /** The middle path and the range that should hold 80 in 100, one figure for each year after that. */
  mid: number[]; lo: number[]; hi: number[];
  /** What the country is aiming for in 2030, and the chance of getting there. */
  aim: number; p: number;
}
export interface Saved { goal: string; /** YYYY-MM-DD */ saved: string; /** The day the version of the method was chosen. */ method: string; /** WHO's date for the figures it starts from. */ updated: string | null; rows: Record<string, SavedRow> }

const short = (v: number) => Number(v.toPrecision(5));

/** The projections of one goal, as they are saved. Working out the model takes a moment: pass it when it is there already. */
export function toSave(m: OutlookMeasure, series: Series, saved: string, updated: string | null = null, model?: Slim): Saved {
  const exact = exactOnly(m, series);
  model ??= slim(fit(exact, m.scale, { line: lineAt(m), low: isLow(m) }));
  const rows: Saved['rows'] = {};
  for (const iso of Object.keys(exact).sort()) {
    const o = outlook(model, iso), aim = aimFor(m, exact[iso]);
    if (o && aim) rows[iso] = { from: [o.base.year, bare(o.base.value)], mid: o.middle.map(short), lo: o.low80.map(short), hi: o.high80.map(short), aim: short(aim.value), p: Number(chance(o, aim).toFixed(3)) };
  }
  return { goal: m.key, saved, method: METHOD, updated, rows };
}
/** Do two saved copies say the same? Then there is nothing new to save. */
export const sameAs = (a: Saved | undefined, b: Saved): boolean => !!a && a.goal === b.goal && JSON.stringify(a.rows) === JSON.stringify(b.rows);

export interface Mark { iso: string; year: number; /** What WHO says now. */ value: number; mid: number; lo: number; hi: number; held: boolean }
/** Every figure that WHO has published since for a later year, beside what was saved. A figure that is only a limit is left out. */
export function mark(s: Saved, series: Series): Mark[] {
  const m = outlookMeasures.find((x) => x.key === s.goal);
  const now = m ? exactOnly(m, series) : series;
  return Object.entries(s.rows).flatMap(([iso, r]) => (now[iso] ?? []).flatMap(([year, value]) => {
    const i = year - r.from[0] - 1;
    if (i < 0 || i >= r.mid.length) return [];
    return [{ iso, year, value, mid: r.mid[i], lo: r.lo[i], hi: r.hi[i], held: value >= r.lo[i] && value <= r.hi[i] }];
  }));
}

export interface Standing { goal: string; saved: string; projections: number; marked: number; held: number }
/** One line for each saved copy, newest first. */
export const standing = (all: Saved[], seriesOf: (goal: string) => Series): Standing[] =>
  all.map((s) => { const k = mark(s, seriesOf(s.goal)); return { goal: s.goal, saved: s.saved, projections: Object.keys(s.rows).length, marked: k.length, held: k.filter((x) => x.held).length }; })
    .sort((a, b) => b.saved.localeCompare(a.saved) || a.goal.localeCompare(b.goal));
