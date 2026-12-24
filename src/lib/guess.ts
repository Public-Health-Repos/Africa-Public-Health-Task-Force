/**
 * Draw your guess: the reader draws what they think happened, then sees what did.
 * The questions, the drawing and the marking. No page or browser code here, so tests can run it.
 */
import { sayLimit } from './atmost.ts';
import { capital, inWords } from './format.ts';
import { MARGIN } from './judge.ts';

export interface Question {
  key: string;
  ask: string;
  /** What the number counts, after a comma: "deaths of every 1,000 children born alive". */
  of: string;
  /** Printed after a value: "48%", "65 years". */
  suffix: string;
  /** What a distance is counted in, where the suffix does not say it: "12 deaths per 1,000 births away". */
  away?: string;
  /** Top of the axis, where a fixed one is clearer than one based on the figures shown. */
  top?: number;
  /** Is a rise good news? */
  up: boolean;
}
/** Shown up to this year; the rest is for the reader to draw. */
export const SHOWN_TO = 2005;

export const questions: Question[] = [
  { key: 'under5_mortality', ask: 'How many children die before their fifth birthday?', of: 'of every 1,000 born alive', suffix: '', away: 'deaths per 1,000 births', up: false },
  { key: 'art_coverage', ask: 'How many people with HIV get treatment?', of: 'of every 100 people with HIV', suffix: '%', top: 100, up: true },
  { key: 'obesity', ask: 'How many adults live with obesity?', of: 'of every 100 adults, adjusted for age', suffix: '%', top: 50, up: false },
  { key: 'malaria_incidence', ask: 'How many malaria cases are there in a year?', of: 'for every 1,000 people at risk', suffix: '', away: 'cases per 1,000 people', up: false },
  { key: 'mcv1', ask: 'How many babies get a measles vaccine?', of: 'of every 100 one-year-olds, first dose', suffix: '%', top: 100, up: true },
  { key: 'hypertension_controlled', ask: 'High blood pressure: how many have it under control?', of: 'of every 100 adults aged 30 to 79 who have it, adjusted for age', suffix: '%', top: 60, up: true },
  { key: 'sanitation_basic', ask: 'How many people have a basic toilet at home?', of: 'of every 100 people: an improved toilet, not shared with other households', suffix: '%', top: 100, up: true },
  { key: 'life_expectancy', ask: 'How long can a newborn expect to live?', of: 'years, if death rates stay as they are that year', suffix: ' years', top: 100, up: true },
];

/** One question with its figures. `known` is how many of the first years are shown. */
export interface Round { key: string; years: number[]; values: (number | null)[]; lo?: (number | null)[]; hi?: (number | null)[]; level?: number; known: number; top: number; d: number }

/**
 * Lays a series out year by year and decides how much to show. Null when it is too short to be worth guessing,
 * and when no year reaches 1: malaria in Egypt or Morocco leaves nothing to draw.
 */
export function toRound(q: Question, series: [number, number][], d: number, range?: [number, number, number][], level?: number): Round | null {
  const s = series.filter(([y]) => y >= 2000);
  if (s.length < 10 || Math.max(...s.map(([, v]) => v)) < 1) return null;
  const years = Array.from({ length: s.at(-1)![0] - s[0][0] + 1 }, (_, i) => s[0][0] + i);
  const values = years.map((y) => s.find(([yy]) => yy === y)?.[1] ?? null);
  // A series that starts later, such as South Sudan's, shows its first four years.
  let known = Math.max(years.indexOf(SHOWN_TO) + 1, 4);
  while (known > 0 && values[known - 1] == null) known--;
  if (known < 2 || years.length - known < 5) return null;
  // The axis is set from the years shown, so that it gives nothing away, and grows only when the figures would not fit.
  const shown = Math.max(...values.slice(0, known).map((v) => v ?? 0));
  const top = q.top ?? nice(Math.max(shown * 1.4, Math.max(...s.map(([, v]) => v)) * 1.02));
  const of = (k: 1 | 2) => years.map((y) => range?.find(([yy]) => yy === y)?.[k] ?? null);
  return { key: q.key, years, values, ...(range?.length ? { lo: of(1), hi: of(2), level } : {}), known, top, d };
}
const nice = (v: number): number => { const m = 10 ** Math.floor(Math.log10(v)); return ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((k) => k * m >= v - 1e-9) ?? 10) * m; };

/** Puts one point of the drawing at year `i`, joined by a straight line to the nearest point already drawn before it. */
export function put(drawn: (number | null)[], i: number, v: number): (number | null)[] {
  const next = drawn.slice();
  let j = i - 1;
  while (j >= 0 && next[j] == null) j--;
  if (j >= 0) for (let k = j + 1; k < i; k++) next[k] = next[j]! + ((v - next[j]!) * (k - j)) / (i - j);
  next[i] = v;
  return next;
}
/** A blank drawing: only the last year shown is fixed. */
export const blank = (r: Round): (number | null)[] => r.years.map((_, i) => (i === r.known - 1 ? r.values[i] : null));
/** A straight line from the last year shown to a value at the end. */
export const straight = (r: Round, end: number): (number | null)[] => put(blank(r), r.years.length - 1, end);
export const finished = (drawn: (number | null)[]): boolean => drawn.at(-1) != null;

export interface Mark {
  /** Average distance between the drawing and the figures, over the years that were hidden. */
  off: number;
  /** The same for a flat line: assuming nothing changed after the last year shown. */
  flat: number;
  /** Clearly closer than the flat line. */
  better: boolean;
  /** About as far away as the flat line: neither a win nor a loss. */
  same: boolean;
  end: number;
  real: number;
  year: number;
  close: boolean;
  /** Compared with the drawing, did things go better or worse? */
  went: 'better' | 'worse';
  inRange: boolean | null;
}
/** How much closer or farther than the flat line a drawing has to be before we say so: a fifth. */
export const CLEAR = 0.2;
export function mark(q: Question, r: Round, drawn: (number | null)[]): Mark {
  const base = r.values[r.known - 1]!;
  const hidden = r.years.flatMap((_, i) => (i >= r.known && r.values[i] != null && drawn[i] != null ? [i] : []));
  const mean = (f: (i: number) => number) => hidden.reduce((s, i) => s + f(i), 0) / hidden.length;
  const off = mean((i) => Math.abs(drawn[i]! - r.values[i]!));
  const flat = mean((i) => Math.abs(base - r.values[i]!));
  const n = r.years.length - 1;
  const [end, real] = [drawn[n]!, r.values[n]!];
  const inRange = r.lo?.[n] != null && r.hi?.[n] != null ? end >= r.lo[n]! && end <= r.hi[n]! : null;
  const better = off < (1 - CLEAR) * flat;
  return { off, flat, better, same: !better && off <= (1 + CLEAR) * flat, end, real, year: r.years[n], close: inRange === true || Math.abs(end - real) <= Math.max(0.1 * real, 0.02 * r.top), went: real > end === q.up ? 'better' : 'worse', inRange };
}

/** A number as it is printed: at least one decimal below 10 and two below 1, so that a small figure never reads as 0. */
export const plain = (v: number, d = 0): string => (v > 0 && v < 0.005 ? 'under 0.01' : v.toLocaleString('en-GB', { maximumFractionDigits: Math.max(d, v < 1 ? 2 : v < 10 ? 1 : 0) }));
/** A figure with its unit. */
export const figure = (q: Question, v: number, d: number): string => `${plain(v, d)}${q.suffix}`;
/** WHO's own figure: "over 98%" where that is all it says (src/lib/atmost.ts). */
export const official = (q: Question, v: number, d: number): string => sayLimit(v, figure(q, v, d));

/** What the figure did since the first year shown, to follow "WHO says 12, ". */
export function since(q: Question, r: Round): string {
  const [v0, v1] = [r.values[0]!, r.values.at(-1)!];
  if (q.suffix === '%' || v0 === 0) return `from ${official(q, v0, r.d)} in ${r.years[0]}`;
  const change = v1 / v0 - 1;
  if (Math.abs(change) < MARGIN) return `about the same as in ${r.years[0]}`;
  const pct = Math.round(Math.abs(change) * 100);
  return `${pct === 100 && change < 0 && v1 > 0 ? 'more than 99' : pct.toLocaleString('en-GB')}% ${change < 0 ? 'lower' : 'higher'} than in ${r.years[0]}`;
}
/**
 * The answer in words, under its heading. `counted`: is a score kept where this is shown? `middle`: is it about the middle
 * African country? WHO publishes no figure for that one. We work out the median, so "WHO says" would not be true.
 */
export function explain(q: Question, r: Round, m: Mark, counted = true, middle = false): string {
  const verdict = m.better ? ', so you saw the change coming' : m.same ? `. That is about the same${counted ? ', so this one does not count' : ''}` : ', so it was closer this time';
  return `You said ${figure(q, m.end, r.d)} for ${m.year}. ${middle ? 'By WHO’s figures the middle African country was at' : 'WHO says'} ${official(q, m.real, r.d)}, ${since(q, r)}. Your line was ${plain(m.off)} away on average. A flat line from ${r.years[r.known - 1]} would have been ${plain(m.flat)} away${verdict}.`;
}
/** "You beat “nothing changes” on 3 of 5." Drawings about as good as a flat line are left out, and the score says so. */
export function score(marks: Mark[]): string {
  const same = marks.filter((m) => m.same).length, n = marks.length - same;
  if (!marks.length) return 'Can you beat “nothing changes”?';
  if (!n) return `${same === 1 ? 'That was' : same === 2 ? 'Both were' : `All ${inWords(same)} were`} about the same as “nothing changes”, so ${same === 1 ? 'it does' : 'they do'} not count.`;
  const beat = `You beat “nothing changes” on ${marks.filter((m) => m.better).length} of ${n}.`;
  return same ? `${beat} ${capital(inWords(same))} more ${same === 1 ? 'was about the same and does' : 'were about the same and do'} not count.` : beat;
}
/**
 * What goes along when a reader asks a friend. It says how far off the line was and never what the answer is:
 * the friend still has it to draw. `all`: every mark so far, once the last question has been answered.
 */
export function challenge(q: Question, m: Mark, who: string, all?: Mark[]): string {
  if (all && all.length > 2) {
    const won = all.filter((x) => x.better).length;
    return `I drew what happened to health in ${who} since 2000, and ${won ? `saw the change coming in ${won} of ${all.length} charts` : `did not see the change coming in any of ${all.length} charts`}. How many will you see coming?`;
  }
  const n = plain(m.off), what = q.suffix === '%' ? 'points' : q.away ?? q.suffix.trim();
  return `${q.ask} I drew my guess for ${who}. On average my line was ${n} ${n === '1' ? what.replace(/^(\w+)s\b/, '$1') : what} away from WHO’s figures. Can you come closer?`;
}
