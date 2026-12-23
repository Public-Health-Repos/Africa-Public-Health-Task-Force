/**
 * What a line chart says in words: the label a screen reader hears, the sentence under the
 * chart, and the table behind "Show the numbers".
 *
 * Everything is worked out from the chart's own numbers, so the words can never disagree with
 * the picture. No data and no page code in here: the same functions run in the build, in the
 * browser and in the tests (tests/chartwords.test.mjs).
 */
import type { ChartSpec, Series } from './linechart.ts';
import { theName } from './format.ts';

/**
 * A number written out in full. A value above zero that would round to 0 says so, because
 * "0" would claim that there is nothing. `fixed` keeps the zeros at the end, for columns.
 */
export function exact(v: number, decimals = 0, fixed = false): string {
  if (v > 0 && v < 0.5 / 10 ** decimals) return `under ${(1 / 10 ** decimals).toFixed(decimals)}`;
  return (Object.is(v, -0) ? 0 : v).toLocaleString('en-GB', { minimumFractionDigits: fixed ? decimals : 0, maximumFractionDigits: decimals });
}

/** The same number inside a sentence: from a million up in words, "529 million", because nobody reads nine digits. */
export function inText(v: number, decimals = 0): string {
  const size = Math.abs(v);
  if (size >= 1e9) return `${exact(v / 1e9, 2)} billion`;
  return size >= 1e6 ? `${exact(v / 1e6, size >= 1e8 ? 0 : 1)} million` : exact(v, decimals);
}

export function fmtX(v: number, f: ChartSpec['xFmt']): string {
  if (f === 'day') return `Day ${v}`;
  if (f === 'week') return `Week ${v}`;
  return String(v);
}
/** The same, inside a sentence: "in 2004", "on day 85", "at 3". */
const when = (v: number, f: ChartSpec['xFmt']) => (f === 'day' ? `on day ${v}` : f === 'week' ? `in week ${v}` : f === 'year' ? `in ${v}` : `at ${+v.toFixed(2)}`);

const isShare = (spec: ChartSpec) => /%/.test(spec.yLabel ?? '');
const known = (s: Series) => s.values.flatMap((v, k) => (v == null || !Number.isFinite(v) ? [] : [k]));
const lower = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The label of the picture: what it shows, and where each line starts and ends. */
export function chartLabel(spec: ChartSpec): string {
  const unit = isShare(spec) ? '%' : '';
  const say = (v: number) => `${inText(v, spec.decimals)}${unit}`;
  const name = upper(spec.yLabel ?? 'Value');
  // The guessing game puts a question over its chart. A question needs no "by year".
  const parts = [name.endsWith('?') ? name : `${name} by ${spec.xLabel ? lower(spec.xLabel) : spec.xFmt === 'year' ? 'year' : 'time'}`];
  for (const s of spec.series.slice(0, 6)) {
    const k = known(s);
    if (!k.length) {
      parts.push(`${s.name}: no figures`);
      continue;
    }
    const at = (i: number) => `${say(s.values[i]!)} ${when(spec.x[i], spec.xFmt)}`;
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
    if (k != null) parts.push(`${b.name}: ${say(b.lo[k]!)} to ${say(b.hi[k]!)} ${when(spec.x[k], spec.xFmt)}`);
  }
  if (spec.target) parts.push(`Line across the chart: ${spec.target.label}`);
  if (spec.ahead && spec.ahead.x < (spec.x.at(-1) ?? 0)) parts.push(`From ${fmtX(spec.ahead.x, spec.xFmt)} on: ${lower(spec.ahead.label)}`);
  if (spec.breakAt != null && spec.x[0] < spec.breakAt && (spec.x.at(-1) ?? 0) >= spec.breakAt) parts.push(`The method changed in ${spec.breakAt}`);
  return parts.map((p) => (/[.?]$/.test(p) ? p : `${p}.`)).join(' ');
}

/** Two values so close that calling it a rise or a fall would say too much. */
export function alike(a: number, b: number, share: boolean, decimals: number): boolean {
  if (exact(a, decimals) === exact(b, decimals)) return true;
  const gap = Math.abs(b - a);
  const part = gap / Math.max(Math.abs(a), Math.abs(b));
  return part < 0.02 || (share && gap < 1 && part < 0.1);
}
/** "in 2004", "in 2014 and 2015", "from 2007 to 2010", "in 8 different years". */
const years = (l: number[]) => (l.length === 1 ? `in ${l[0]}` : l.length === 2 ? `in ${l[0]} and ${l[1]}` : l.at(-1)! - l[0] === l.length - 1 ? `from ${l[0]} to ${l.at(-1)}` : `in ${l.length} different years`);

/** What one line did, from its first figure to its last. */
function lineWords(spec: ChartSpec, s: Series, subject: string, brief: boolean): string {
  const share = isShare(spec);
  const d = spec.decimals ?? 0;
  const say = (v: number) => `${inText(v, d)}${share ? '%' : ''}`;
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
  const vals = k.map((i) => s.values[i]!);
  const where = (v: number) => k.filter((i) => exact(s.values[i]!, d) === exact(v, d)).map((i) => spec.x[i]);
  const low = Math.min(...vals);
  const high = Math.max(...vals);
  const showLow = low < Math.min(a, b) && !alike(low, Math.min(a, b), share, d);
  const showHigh = high > Math.max(a, b) && !alike(high, Math.max(a, b), share, d);
  if (alike(a, b, share, d)) {
    const same = exact(a, d) === exact(b, d) ? `${begin('was')} ${say(a)} in both ${ya} and ${yb}` : `${begin('was')} about the same in ${yb} (${say(b)}) as in ${ya} (${say(a)})`;
    if (brief || (!showLow && !showHigh)) return `${same}.${note}`;
    const between = [showLow ? `lowest ${years(where(low))} (${say(low)})` : '', showHigh ? `highest ${years(where(high))} (${say(high)})` : ''].filter(Boolean).join(' and ');
    return `${same}. Between them it was ${between}.${note}`;
  }
  const extremes = brief ? [] : [showLow ? `the lowest value, ${say(low)}, ${years(where(low))}` : '', showHigh ? `the highest${showLow ? '' : ' value'}, ${say(high)}, ${years(where(high))}` : ''].filter(Boolean);
  return `${begin(b > a ? 'rose' : 'fell')} from ${say(a)} in ${ya} to ${say(b)} in ${yb}${extremes.length ? `, with ${extremes.join(' and ')}` : ''}.${note}`;
}

/**
 * One line of numbers that jump: its lowest, its highest and its latest figure. Reported cases follow outbreaks and
 * who sent in a report, so the first and the last year set side by side would look like a trend that is not there.
 */
function jumpWords(spec: ChartSpec, s: Series, subject: string, brief: boolean): string {
  const d = spec.decimals ?? 0;
  const say = (v: number) => `${inText(v, d)}${isShare(spec) ? '%' : ''}`;
  const begin = (verb: string) => (subject ? `${subject} ${verb}` : upper(verb));
  const k = known(s);
  if (k.length < 3) return lineWords(spec, s, subject, brief);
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
  const first = spec.xFmt === 'year' ? 'Year' : spec.xLabel ?? (spec.xFmt === 'day' ? 'Day' : spec.xFmt === 'week' ? 'Week' : 'Point');
  const rows = spec.x.flatMap((x, k) => {
    const cells = [
      ...spec.series.map((s) => (s.values[k] == null ? '' : `${exact(s.values[k]!, d, true)}${s.flags?.includes(k) ? ' (flagged)' : ''}`)),
      ...bands.map((b) => (b.lo[k] == null || b.hi[k] == null ? '' : `${exact(b.lo[k]!, d, true)} to ${exact(b.hi[k]!, d, true)}`)),
    ];
    return cells.some(Boolean) ? [{ x: String(+x.toFixed(2)), cells }] : [];
  });
  const extra = [spec.target ? `Line across the chart: ${spec.target.label}` : '', spec.ghosts?.length ? 'The thin lines of the picture are not listed' : ''].filter(Boolean);
  return { caption: [upper(spec.yLabel ?? 'Value'), ...extra].map((t) => t.replace(/\.$/, '')).join('. ') + '.', head: [first, ...spec.series.map((s) => s.name), ...bands.map((b) => b.name)], rows };
}
