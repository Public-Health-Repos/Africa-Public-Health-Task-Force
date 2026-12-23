/** Rain in 54 capitals: the sums and shapes behind /watch/climate/. No data in here, so the script and the tests can use it. */

import { fmtNum, listed } from './format.ts';

export interface RainCity {
  /** Country slug, city, country, region. */
  s: string; c: string; n: string; r: string;
  /** One figure a day in millimetres, oldest first. Null where the weather service gave none. */
  v: (number | null)[];
}
export type RainView = 'next' | 'past' | 'day';

/** The rain that fills a circle of full size, in millimetres. Each view has its own, because a month is not a day. */
export const FULL: Record<RainView, number> = { next: 100, past: 400, day: 50 };
export const FULL_R = 26;

/** The area of a circle stands for the rain, so twice the rain is twice the area, not twice the width. */
export const radius = (mm: number, view: RainView): number => Math.sqrt(Math.max(0, mm) / FULL[view]) * FULL_R;

/** Days from `from` up to, not including, `to`. A missing day adds nothing, and is counted by `gaps`. */
export const total = (v: (number | null)[], from: number, to: number): number => Math.round(v.slice(from, to).reduce<number>((t, x) => t + (x ?? 0), 0) * 10) / 10;
export const gaps = (v: (number | null)[], from: number, to: number): number => v.slice(from, to).filter((x) => x == null).length;

/** What a view shows for one city. `today` is the index of the first forecast day. */
export const shown = (city: RainCity, view: RainView, day: number, today: number): number | null =>
  view === 'next' ? total(city.v, today, city.v.length) : view === 'past' ? total(city.v, 0, today) : city.v[day];

/** One bar a day as a single path, `step` wide, on a scale shared by every city. */
export function bars(v: (number | null)[], from: number, to: number, max: number, step: number, h: number): string {
  let d = '';
  for (let i = from; i < to; i++) {
    const x = v[i];
    if (x == null || x <= 0) continue;
    const t = Math.max(0.8, (x / max) * h);
    d += `M${(i * step).toFixed(1)} ${h}v-${t.toFixed(1)}h${(step - 1).toFixed(1)}v${t.toFixed(1)}z`;
  }
  return d;
}

/** A figure as the list prints it: whole millimetres, with one decimal for a single day below 10. */
export const printed = (mm: number, view: RainView): string => fmtNum(mm, view === 'day' && mm >= 0.05 && mm < 9.95 ? 1 : 0);

/** The sentence under the map. Capitals whose printed figures are equal are all named, or counted when there are many. */
export function rainSays(cities: RainCity[], view: RainView, day: number, today: number, dateText: string): string {
  const all = cities.map((c) => ({ c, mm: shown(c, view, day, today) })).filter((x): x is { c: RainCity; mm: number } => x.mm != null);
  if (!all.length) return 'The weather service gave no figures for this day.';
  const most = Math.max(...all.map((x) => x.mm));
  const first = all.filter((x) => printed(x.mm, view) === printed(most, view)).map((x) => x.c.c);
  const at = view === 'next' ? 50 : view === 'past' ? 200 : 10;
  const n = all.filter((x) => x.mm >= at).length;
  const who = `${n} of ${all.length} ${all.length === 1 ? 'capital' : 'capitals'}`;
  const did = view === 'next' || (view === 'day' && day >= today) ? `may get ${at} mm or more` : `had ${at} mm or more`;
  const top = most < 1 ? ' Almost no rain anywhere.' : ` The most: ${first.length > 3 ? `${first.length} capitals` : listed(first)}, ${printed(most, view)} mm${first.length > 1 ? ' each' : ''}.`;
  return `${view === 'day' ? `${dateText}: ` : ''}${who} ${did}.${top}`;
}
