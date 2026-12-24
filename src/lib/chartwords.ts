/**
 * What a line chart says in words: the label a screen reader hears, the sentence under the
 * chart, and the table behind "Show the numbers".
 *
 * Everything is worked out from the chart's own numbers, so the words can never disagree with
 * the picture. No data and no page code in here: the same functions run in the build, in the
 * browser and in the tests (tests/chartwords.test.mjs).
 */
import type { Band, ChartSpec, Series } from './linechart.ts';
import { bare, limitOf, type Limit } from './atmost.ts';
import { MARGIN } from './judge.ts';
import { decimalsIn, inWords, theName } from './format.ts';
import { enough } from './say.ts';

/** A measure that is shown in whole numbers keeps two decimals under 1: 0.69 cases are not 1, and the country lists say 0.69 too. */
const usual = (v: number, decimals: number): number => (!decimals && v > 0 && v < 1 ? 2 : enough(v, decimals));
/** One case among 40 million people is 0.0025 for every 100,000. "Under 0.01" would read like one of WHO's limits, so such a figure gets the decimals it needs. */
const digits = (v: number, decimals: number): number => {
  const d = usual(v, decimals);
  return v >= 0.0005 && v < 0.5 / 10 ** d ? -Math.floor(Math.log10(v)) : d;
};
/**
 * A number written out in full. A value above zero that would round to 0 says so, because
 * "0" would claim that there is nothing. `fixed` keeps a zero at the end where it was rounded to: 43.96 is 44.0, and 44 stays 44.
 */
export function exact(v: number, decimals = 0, fixed = false): string {
  const d = digits(v, decimals);
  if (v > 0 && v < 0.5 / 10 ** d) return `under ${(1 / 10 ** d).toFixed(d)}`;
  return (Object.is(v, -0) ? 0 : v).toLocaleString('en-GB', { minimumFractionDigits: fixed ? Math.min(decimals, d, decimalsIn(v)) : 0, maximumFractionDigits: d });
}
/**
 * A limit that we worked out ourselves is rounded outwards. "Under 500 deaths" in Djibouti is under 42.227 for every
 * 100,000 people. That is "under 42.3": "under 42.2" would promise too much. WHO's own limits stay as they are.
 */
export function outwards(v: number, decimals: number, is: Limit | null | undefined): number {
  if (!is) return v;
  const k = 10 ** digits(v, decimals);
  return (is === 'over' ? Math.floor : Math.ceil)(Number((v * k).toPrecision(9))) / k;
}

/**
 * The number that a reader sees, for sums with it: 47.55 with one decimal is 47.6, as above. `toFixed` would make it
 * 47.5, because a computer stores most decimals a little too small or too large.
 */
export const asPrinted = (v: number, decimals = 0): number => Number(v.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: digits(v, decimals) }));

/** The same number inside a sentence: from a million up in words, "529 million", because nobody reads nine digits. */
export function inText(v: number, decimals = 0): string {
  const size = Math.abs(v);
  if (size >= 1e9) return `${exact(v / 1e9, 2)} billion`;
  return size >= 1e6 ? `${exact(v / 1e6, size >= 1e8 ? 0 : 1)} million` : exact(v, decimals);
}

/** A percent sign belongs to the number, also where words stand before or behind it: "over 98%", "80% or more". */
export const percent = (text: string): string => text.replace(/\d(?=\D*$)/, '$&%');

// ------------------------------------------------------------------ Figures that are only a limit (see atmost.ts)

/** Is this figure only a limit? A worked-out value has it written beside it. WHO's own carry their sign inside. */
export function limitAt(s: Pick<Series, 'values' | 'limits'>, k: number): Limit | undefined {
  const v = s.values[k];
  if (v == null) return undefined;
  return s.limits ? s.limits[k] ?? undefined : limitOf(v);
}
/** "under 100", "over 98%". `text` is the figure as it is printed. */
export const bounded = (is: Limit | null | undefined, text: string): string => (is ? `${is} ${text}` : text);
/** A range at one point: "120 to 260", "under 100 to 230". Between two upper limits only the larger one says anything: "under 200". */
export function rangeText(b: Pick<Band, 'lo' | 'hi' | 'limits'>, k: number, say: (v: number, is?: Limit | null) => string): string {
  const is = (end: 'lo' | 'hi') => (b.limits ? b.limits[end][k] : limitOf(b[end][k]!));
  const text = (end: 'lo' | 'hi') => bounded(is(end), say(b[end][k]!, is(end)));
  // Two ends that print the same are one figure, not "99 to 99".
  return (is('lo') === 'under' && is('hi') === 'under') || text('lo') === text('hi') ? text('hi') : `${text('lo')} to ${text('hi')}`;
}
/** A value of a chart in words, with its percent sign. */
const sayer = (spec: ChartSpec) => {
  const unit = isShare(spec) ? '%' : '';
  return (v: number, is?: Limit | null) => `${inText(outwards(spec.rounded && Math.abs(v) >= 100 ? Number(v.toPrecision(3)) : v, spec.decimals ?? 0, is), spec.decimals)}${unit}`;
};

export function fmtX(v: number, f: ChartSpec['xFmt']): string {
  if (f === 'day') return `Day ${v}`;
  if (f === 'week') return `Week ${v}`;
  if (f === 'month') return `Month ${v}`;
  return String(v);
}
/** The same, for a read-out that stands alone. A plain number gets its name: "Children with both doses: 95%". */
export function nameX(v: number, spec: Pick<ChartSpec, 'xFmt' | 'xLabel'>): string {
  if (!spec.xLabel || (spec.xFmt && spec.xFmt !== 'num')) return fmtX(v, spec.xFmt);
  const name = spec.xLabel.replace(/ ?\(%\)$/, '');
  return `${name}: ${fmtX(v, spec.xFmt)}${name === spec.xLabel ? '' : '%'}`;
}
/** The same, inside a sentence: "in 2004", "on day 85", "at 3". */
const when = (v: number, f: ChartSpec['xFmt']) => (f === 'day' ? `on day ${v}` : f === 'week' ? `in week ${v}` : f === 'month' ? `in month ${v}` : f === 'year' ? `in ${v}` : `at ${+v.toFixed(2)}`);

const isShare = (spec: ChartSpec) => /%/.test(spec.yLabel ?? '');
const known = (s: Series) => s.values.flatMap((v, k) => (v == null || !Number.isFinite(v) ? [] : [k]));
const lower = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The label of the picture: what it shows, and where each line starts and ends. */
export function chartLabel(spec: ChartSpec): string {
  const say = sayer(spec);
  const name = upper(spec.yLabel ?? 'Value');
  // The guessing game puts a question over its chart. A question needs no "by year".
  const parts = [name.endsWith('?') ? name : `${name} by ${spec.xLabel ? lower(spec.xLabel) : spec.xFmt === 'year' ? 'year' : 'time'}`];
  for (const s of spec.series.slice(0, 6)) {
    const k = known(s);
    if (!k.length) {
      parts.push(`${s.name}: no figures`);
      continue;
    }
    const at = (i: number) => `${bounded(limitAt(s, i), say(s.values[i]!, limitAt(s, i)))} ${when(spec.x[i], spec.xFmt)}`;
    const first = k[0];
    const last = k.at(-1)!;
    const steps = [at(first)];
    // An epidemic starts and ends near zero, so its highest point belongs in the label too.
    if (spec.xFmt !== 'year') {
      const top = k.reduce((m, i) => (s.values[i]! > s.values[m]! ? i : m), first);
      if (top !== first && top !== last) steps.push(`highest ${at(top)}`);
    }
    if (last !== first) steps.push(at(last));
    parts.push(`${s.name}: ${steps.join(', ')}`);
  }
  if (spec.series.length > 6) parts.push(`${spec.series.length - 6} more lines`);
  for (const b of spec.bands ?? []) {
    const k = spec.x.flatMap((_, i) => (b.lo[i] == null || b.hi[i] == null ? [] : [i])).at(-1);
    if (k != null) parts.push(`${b.name}: ${rangeText(b, k, say)} ${when(spec.x[k], spec.xFmt)}`);
  }
  if (spec.target) parts.push(`Line across the chart: ${spec.target.label}`);
  if (spec.projected && spec.projected.after < (spec.x.at(-1) ?? 0)) parts.push(`Shaded: ${spec.projected.name}`);
  if (spec.ahead && spec.ahead.x < (spec.x.at(-1) ?? 0)) parts.push(`From ${fmtX(spec.ahead.x, spec.xFmt)} on: ${lower(spec.ahead.label)}`);
  if (spec.breakAt != null && spec.x[0] < spec.breakAt && (spec.x.at(-1) ?? 0) >= spec.breakAt) parts.push(`The method changed in ${spec.breakAt}`);
  return parts.map((p) => (/[.?]$/.test(p) ? p : `${p}.`)).join(' ');
}

/** Too close to a first figure to be called a rise or a fall: less than 5% away, the one margin of the site (judge.ts), or printed the same. */
export const alike = (was: number, now: number, decimals: number): boolean => exact(was, decimals) === exact(now, decimals) || Math.abs(now - was) <= MARGIN * Math.abs(was);
/** A lowest or highest value that stands out enough from the first and the last to be worth a word. */
const apart = (v: number, end: number, decimals: number): boolean => exact(v, decimals) !== exact(end, decimals) && Math.abs(v - end) >= 0.02 * Math.max(Math.abs(v), Math.abs(end));
/** "in 2004", "in 2014 and 2015", "from 2007 to 2010", "in eight different years". */
const years = (l: number[]) => (l.length === 1 ? `in ${l[0]}` : l.length === 2 ? `in ${l[0]} and ${l[1]}` : l.at(-1)! - l[0] === l.length - 1 ? `from ${l[0]} to ${l.at(-1)}` : `in ${l.length <= 12 ? inWords(l.length) : l.length} different years`);
/** From one limit to another, or to a figure on the wrong side of it, anything may have happened. */
const unsure = (a: number, la: Limit | undefined, b: number, lb: Limit | undefined) =>
  !!(la && lb) || (lb === 'under' && a <= b) || (la === 'under' && b <= a) || (lb === 'over' && a >= b) || (la === 'over' && b >= a);

/** What one line did, from its first figure to its last. */
function lineWords(spec: ChartSpec, s: Series, subject: string, brief: boolean): string {
  const d = spec.decimals ?? 0;
  const say = sayer(spec);
  const all = known(s);
  // Figures from before a new method are never compared with figures after it.
  const since = spec.breakAt == null ? all : all.filter((i) => spec.x[i] >= spec.breakAt!);
  const cut = since.length > 0 && since.length < all.length;
  const k = cut ? since : all;
  const begin = (verb: string) => (subject ? `${subject} ${verb}` : upper(verb));
  if (!k.length) return '';
  const a = s.values[k[0]]!;
  const b = s.values[k.at(-1)!]!;
  const ya = spec.x[k[0]];
  const yb = spec.x[k.at(-1)!];
  const note = cut ? ` Figures before ${spec.breakAt} were made with another method, so they are not compared.` : '';
  if (k.length === 1) return `${begin('was')} ${say(a)} in ${ya}, the only year${cut ? ' made with this method' : ' with a figure'}.${note}`;
  const is = (i: number) => limitAt(s, i);
  const text = (i: number) => bounded(is(i), say(s.values[i]!, is(i)));
  const [la, lb] = [is(k[0]), is(k.at(-1)!)];
  const vals = k.map((i) => s.values[i]!);
  const where = (v: number) => k.filter((i) => exact(s.values[i]!, d) === exact(v, d)).map((i) => spec.x[i]);
  const low = Math.min(...vals);
  const high = Math.max(...vals);
  // The lowest of a line with upper limits in it is not known, and neither is the highest of one with lower limits.
  const showLow = low < Math.min(a, b) && apart(low, Math.min(a, b), d) && !k.some((i) => is(i) === 'under');
  const showHigh = high > Math.max(a, b) && apart(high, Math.max(a, b), d) && !k.some((i) => is(i) === 'over');
  // A sign travels as a slightly smaller number, so "<0.1" and a plain 0.1 are compared without it.
  if (unsure(bare(a), la, bare(b), lb)) {
    const [ta, tb] = [text(k[0]), text(k.at(-1)!)];
    return `${begin('was')} ${ta === tb ? `${ta} in both ${ya} and ${yb}` : `${ta} in ${ya} and ${tb} in ${yb}, so the change is not known`}.${note}`;
  }
  if (!la && !lb && alike(a, b, d)) {
    const same = exact(a, d) === exact(b, d) ? `${begin('was')} ${say(a)} in both ${ya} and ${yb}` : `${begin('was')} about the same in ${yb} (${say(b)}) as in ${ya} (${say(a)})`;
    if (brief || (!showLow && !showHigh)) return `${same}.${note}`;
    const between = [showLow ? `lowest ${years(where(low))} (${say(low)})` : '', showHigh ? `highest ${years(where(high))} (${say(high)})` : ''].filter(Boolean).join(' and ');
    return `${same}. Between them it was ${between}.${note}`;
  }
  const told = `${begin(b > a ? 'rose' : 'fell')} from ${text(k[0])} in ${ya} to ${text(k.at(-1)!)} in ${yb}`;
  if (brief || (!showLow && !showHigh)) return `${told}.${note}`;
  // Both in one sentence with the change made up to 29 words, so they get a sentence of their own.
  if (showLow && showHigh) return `${told}. Between them it was lowest ${years(where(low))} (${say(low)}) and highest ${years(where(high))} (${say(high)}).${note}`;
  return `${told}, with the ${showLow ? `lowest value, ${say(low)}, ${years(where(low))}` : `highest value, ${say(high)}, ${years(where(high))}`}.${note}`;
}

/**
 * One line of numbers that jump: its lowest, its highest and its latest figure. Reported cases follow outbreaks and
 * who sent in a report, so the first and the last year set side by side would look like a trend that is not there.
 */
function jumpWords(spec: ChartSpec, s: Series, subject: string, brief: boolean): string {
  const d = spec.decimals ?? 0;
  const say = sayer(spec);
  const k = known(s);
  if (k.length < 3) return lineWords(spec, s, subject, brief);
  const begin = (verb: string) => (s.part ? `From ${spec.x[k[0]]} to ${spec.x[k.at(-1)!]} ${subject ? lower(subject) : 'it'} ${verb}` : subject ? `${subject} ${verb}` : upper(verb));
  const vals = k.map((i) => s.values[i]!);
  const [low, high] = [Math.min(...vals), Math.max(...vals)];
  const where = (v: number) => k.filter((i) => exact(s.values[i]!, d) === exact(v, d)).map((i) => spec.x[i]);
  if (exact(low, d) === exact(high, d)) return `${begin('was')} ${say(low)} in every year with a figure.`;
  const last = vals.at(-1)!;
  const told = exact(last, d) === exact(low, d) || exact(last, d) === exact(high, d);
  return `${begin('was')} lowest ${years(where(low))} (${say(low)}) and highest ${years(where(high))} (${say(high)}).${told ? '' : ` In ${spec.x[k.at(-1)!]} it was ${say(last)}.`}`;
}

/**
 * One sentence that says what happened, for a chart of past years: "Fell from 212 in 2000 to 118
 * in 2025, with the lowest value, 110, in 2023." With two or three countries chosen there is one
 * short sentence for each. A projection or a simulation gets none: its page has its own words.
 */
export function chartSentence(spec: ChartSpec): string {
  if (spec.xFmt !== 'year' || spec.ahead) return '';
  const lines = spec.series.filter((s) => s.says !== '');
  const coloured = lines.filter((s) => s.slot !== 'muted');
  const lead = coloured.length ? coloured : lines;
  return lead
    .map((s) => {
      // A grey line is a summary ("African median"); a coloured one is a place.
      const subject = s.says ?? (spec.series.length === 1 && coloured.length ? '' : s.slot === 'muted' ? `The ${/^Africa/.test(s.name) ? s.name : lower(s.name)}` : `In ${theName(s.name)} it`);
      return known(s).length ? (spec.jumps ? jumpWords : lineWords)(spec, s, subject, lead.length > 1) : `${upper(theName(s.name))} has no figures.`;
    })
    .filter(Boolean)
    .join(' ');
}

export interface ChartTable {
  caption: string;
  /** The first heading belongs to the first column. */
  head: string[];
  rows: { x: string; cells: string[] }[];
}
/** Every number in the picture, one row for each point along the axis. */
export function chartTable(spec: ChartSpec): ChartTable {
  const d = spec.decimals ?? 0;
  const bands = spec.bands ?? [];
  const first = spec.xFmt === 'year' ? 'Year' : spec.xLabel ?? (spec.xFmt === 'day' ? 'Day' : spec.xFmt === 'week' ? 'Week' : spec.xFmt === 'month' ? 'Month' : 'Point');
  const rows = spec.x.flatMap((x, k) => {
    const cells = [
      ...spec.series.map((s) => {
        const is = limitAt(s, k);
        return s.values[k] == null ? '' : `${bounded(is, exact(outwards(s.values[k]!, d, is), d, !is))}${s.flags?.includes(k) ? ' (flagged)' : ''}`;
      }),
      ...bands.map((b) => (b.lo[k] == null || b.hi[k] == null ? b.said?.[k] ?? '' : rangeText(b, k, (v, is) => exact(outwards(v, d, is), d, true)))),
    ];
    return cells.some(Boolean) ? [{ x: String(+x.toFixed(2)), cells }] : [];
  });
  const extra = [spec.target ? `Line across the chart: ${spec.target.label}` : '', spec.ghosts?.length ? 'The thin lines of the picture are not listed' : ''].filter(Boolean);
  return { caption: [upper(spec.yLabel ?? 'Value'), ...extra].map((t) => (/[.?!]$/.test(t) ? t : `${t}.`)).join(' '), head: [first, ...spec.series.map((s) => s.name), ...bands.map((b) => b.name)], rows };
}
