/**
 * How the Model Lab turns numbers into the page: the key, the read-outs, the tables and the
 * picture of every choice. The build and the browser use the same functions, so what a reader
 * sees before the script runs is exactly what the script would draw.
 */
import { esc, scales, fmtX, type ChartSpec } from './linechart.ts';
import { classOf, rangeText, EDGE_LABELS, type DoubtResult } from './labruns.ts';
import { changed, defaults, fmtParam, groupsOf, groupSays, runLabel, type Grid, type ModelDef, type ModelResult, type P, type Param, type Readout, type Uncertain } from '../models/registry.ts';

// ------------------------------------------------------------------ The address

/** Everything a reader can choose. The address holds it, so a link shows someone else the same screen. */
export interface View { p: P; kept: P[]; doubt: boolean; axis: number }
/** A number from an address, moved to the nearest place the slider can stand. Anything else gives the first setting. */
export function snap(d: Param, raw: string | null): number {
  const v = raw == null || raw.trim() === '' ? NaN : Number(raw);
  if (!Number.isFinite(v)) return d.value;
  const inside = Math.min(d.max, Math.max(d.min, v));
  return Math.min(d.max, +(d.min + Math.round((inside - d.min) / d.step) * d.step).toFixed(4));
}
/** "?contact=30&keep=start-14_contact-30&doubt=1". Only what differs from the first settings is written. */
export function toQuery(def: ModelDef, v: View): string {
  const parts = changed(def, v.p).map(([id, x]) => `${id}=${x}`);
  for (const k of v.kept) parts.push(`keep=${changed(def, k).map(([id, x]) => `${id}-${x}`).join('_') || '0'}`);
  if (v.doubt) parts.push('doubt=1');
  if (v.axis > 0) parts.push(`grid=${def.grid!.ys[v.axis].id}`);
  return parts.length ? `?${parts.join('&')}` : '';
}
export function fromQuery(def: ModelDef, search: string): View {
  const q = new URLSearchParams(search);
  const settings = (get: (id: string) => string | null): P => Object.fromEntries(def.params.map((d) => [d.id, snap(d, get(d.id))]));
  const kept = q.getAll('keep').slice(0, LETTERS.length).map((k) => {
    const own = new Map(k.split('_').map((x) => x.split('-') as [string, string]));
    return settings((id) => own.get(id) ?? null);
  });
  return { p: { ...defaults(def), ...settings((id) => q.get(id)) }, kept, doubt: q.get('doubt') === '1', axis: Math.max(0, (def.grid?.ys ?? []).findIndex((y) => y.id === q.get('grid'))) };
}
export const sameRun = (def: ModelDef, a: P, b: P): boolean => def.params.every((d) => a[d.id] === b[d.id]);

/** Up to three runs can be kept, and each is known by its letter on the chart and in the lists. */
export const LETTERS = ['A', 'B', 'C'];
export interface Kept { p: P; label: string; main: string; values: (number | null)[]; readouts: Readout[] }
export function keptRun(def: ModelDef, p: P): Kept {
  const r = def.run(p);
  return { p: { ...p }, label: runLabel(def, p), main: r.main, values: r.spec.series[def.keep].values, readouts: r.readouts };
}

/** Makes the figures in a sentence stand out: 20,900 and 19 in 100. */
export const strong = (say: string): string =>
  esc(say)
    .replace(/\b\d{1,3}(?:,\d{3})+\b|(?:fewer than |more than )?\b\d+ in 100\b/g, '<b>$&</b>')
    .replace(/\bbetween ((?:fewer than )?\d+) and (\d+\b)?/, (_, low, high) => `between <b>${low}</b> and ${high ? `<b>${high}</b>` : ''}`);

/** A number for a table. One that is small but not nothing never reads as 0. People come whole: "under 1". A share has decimals: "0.04". */
export function inTable(v: number, decimals = 0): string {
  if (!decimals) return v > 0 && v < 0.5 ? 'under 1' : Math.round(v).toLocaleString('en-GB');
  if (v > 0 && v < 0.005) return 'under 0.01';
  return v.toFixed(v > 0 && v < 0.995 ? Math.max(2, decimals) : decimals);
}
/** What a line says where it has no value yet. */
const gap = { none: 'none yet' };

/** The chart of this run, with the kept runs behind it and the doubt around it. The axis has room for all of them. */
export function fullSpec(def: ModelDef, res: ModelResult, kept: Kept[], doubt?: DoubtResult): ChartSpec {
  const series = [...kept.map((k, i) => ({ name: `Run ${LETTERS[i]}`, values: k.values, slot: 'muted' as const })), ...res.spec.series];
  const bands = doubt ? [{ name: '9 runs in 10', lo: doubt.lo, hi: doubt.hi, slot: def.doubt.slot }] : [];
  let top = 0;
  for (const v of [...series.flatMap((s) => s.values), ...bands.flatMap((b) => b.hi)]) if (v != null && v > top) top = v;
  // People come whole: on an axis shorter than 4 the same number would be printed twice.
  const yMax = res.spec.yMax != null ? Math.max(res.spec.yMax, Math.ceil(top / 10) * 10) : top < 4 ? 4 : undefined;
  return { ...res.spec, ...gap, series, bands, yMax };
}

export function keyHTML(res: ModelResult, kept: Kept[] = [], band?: ChartSpec['bands']): string {
  const lines = res.spec.series.map((s) => `<span class="lc-key"><i class="lc-sw lc-b${s.slot}${s.kind === 'bar' ? ' lc-sw-bar' : ''}${s.dashed ? ' lc-sw-dash' : ''}"></i>${esc(s.name)}</span>`);
  if (res.spec.series.some((s) => s.flags)) lines.push('<span class="lc-key"><i class="lc-sw lc-sw-flag"></i>Alert</span>');
  for (const b of band ?? []) lines.push(`<span class="lc-key"><i class="lc-sw lc-sw-band narrow lc-b${b.slot}"></i>${esc(b.name)}</span>`);
  const runs = kept.map((k, i) => `<span class="lab-kept" title="${esc(k.label)}"><b class="lab-letter">${LETTERS[i]}</b><b>${esc(k.main)}</b> <small>${esc(k.label)}</small></span>`);
  return lines.join('') + runs.join('');
}

/** Every setting in words, for paper: the sliders themselves do not print. */
export const settingsSay = (def: ModelDef, p: P): string => `Settings of this run: ${groupsOf(def).map((g) => groupSays(def, g.group, p)).join('; ')}.`;

export const readoutsHTML = (rs: Readout[]): string => rs.map((r) => `<div class="readout"><dt class="label">${esc(r.label)}</dt><dd class="value">${esc(r.value)}</dd>${r.note ? `<dd class="note">${esc(r.note)}</dd>` : ''}</div>`).join('');

/** The run on screen beside the kept ones, read-out by read-out. */
export function compareHTML(def: ModelDef, p: P, res: ModelResult, kept: Kept[]): string {
  const cols = [{ name: 'Now', label: runLabel(def, p), readouts: res.readouts }, ...kept.map((k, i) => ({ name: LETTERS[i], label: k.label, readouts: k.readouts }))];
  const labels = [...new Set(cols.flatMap((c) => c.readouts.map((r) => r.label)))];
  const get = (c: (typeof cols)[number], l: string) => c.readouts.find((r) => r.label === l)?.value ?? 'none';
  return `<table class="lab-table"><caption class="sr">This run beside the runs you kept</caption>
<thead><tr><td></td>${cols.map((c, i) => `<th scope="col">${i ? `<b class="lab-letter">${c.name}</b><button type="button" data-drop="${i - 1}" aria-label="Remove run ${c.name}">Remove</button>` : c.name}</th>`).join('')}</tr></thead>
<tbody><tr class="lab-set"><th scope="row">Settings</th>${cols.map((c) => `<td>${esc(c.label)}</td>`).join('')}</tr>${labels.map((l) => `<tr><th scope="row">${esc(l)}</th>${cols.map((c) => `<td class="num">${esc(get(c, l))}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

/** The chart as a table. A year of days is read every tenth day. */
export function numbersHTML(spec: ChartSpec): string {
  const every = spec.x.length > 150 ? 10 : 1;
  const rows = spec.x.map((x, k) => ({ x, k })).filter(({ k }) => k % every === 0);
  const f = (v: number | null) => (v == null ? gap.none : inTable(v, spec.decimals));
  const b = spec.bands?.[0];
  const flags = spec.series.find((s) => s.flags)?.flags;
  const head = [...spec.series.map((s) => s.name), ...(flags ? ['Alert'] : []), ...(b ? [b.name] : [])];
  const at = (x: number) => (spec.xFmt === 'num' ? `Month ${x}` : fmtX(x, spec.xFmt));
  return `<table class="lab-table"><caption class="sr">${esc(spec.yLabel ?? '')}</caption><thead><tr><td></td>${head.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows
    .map(({ x, k }) => `<tr><th scope="row">${at(x)}</th>${spec.series.map((s) => `<td class="num">${f(s.values[k])}</td>`).join('')}${flags ? `<td>${flags.includes(k) ? 'yes' : ''}</td>` : ''}${b ? `<td class="num">${f(b.lo[k])} to ${f(b.hi[k])}</td>` : ''}</tr>`)
    .join('')}</tbody></table>`;
}

/** Where to print the letter of each kept run: the point where its line stands furthest from every other line. */
export function letterSpots(spec: ChartSpec, count: number, width: number): { x: number; y: number }[] {
  const { sx, sy, L } = scales(spec, width);
  const lines = spec.series.filter((s) => s.kind !== 'bar');
  const every = Math.max(1, Math.round(spec.x.length / 60));
  const spots: { x: number; y: number }[] = [];
  for (let i = 0; i < count; i++) {
    let best = { x: L.l + 40, y: L.t + 20, score: -Infinity };
    for (let k = every; k < spec.x.length - every; k += every) {
      const v = lines[i].values[k];
      if (v == null) continue;
      const x = sx(spec.x[k]);
      const y = sy(v);
      const gap = Math.min(60, ...lines.flatMap((l, j) => (j === i || l.values[k] == null ? [] : [Math.abs(sy(l.values[k]!) - y)])));
      const crowded = spots.some((s) => Math.abs(s.x - x) < 20 && Math.abs(s.y - y) < 20);
      const score = gap - (crowded ? 200 : 0);
      if (score > best.score) best = { x, y, score };
    }
    spots.push({ x: best.x, y: Math.max(L.t + 9, Math.min(L.h - L.b - 9, best.y)) });
  }
  return spots;
}

/** What is uncertain, the range each input is drawn from, and where the range comes from. */
export function rangesHTML(def: ModelDef, p: P): string {
  const inputs: Uncertain[] = def.doubt.inputs(p);
  const from = (u: Uncertain) => (u.basis === 'published' ? 'published' : 'our example');
  const table = inputs.length
    ? `<table class="lab-table"><thead><tr><th scope="col">Input</th><th scope="col">Drawn between</th><th scope="col">Range</th></tr></thead><tbody>${inputs.map((u) => `<tr><th scope="row">${esc(u.label)}</th><td class="num">${esc(rangeText(u))}</td><td>${from(u)}</td></tr>`).join('')}</tbody></table>`
    : '';
  const links = def.doubt.sources(p).map((s) => `<a href="${s.url}" rel="noopener">${esc(s.text)}</a>`);
  return `<p>${inputs.length ? 'Nobody knows these inputs exactly. Each of 200 runs draws all of them at random, each from its own range. What the model leaves out is not part of this range, so real life can fall outside it.' : ''} ${esc(def.doubt.why(p))}</p>${table}${links.length ? `<p class="lab-from">Sources: ${links.join(', ')}.</p>` : ''}`;
}

// ------------------------------------------------------------------ The picture of every choice

/** The figure inside a square: a share of 100 people. It agrees with `outOf100`, which says the same in words. */
export const inSquare = (share: number): string => (!Number.isFinite(share) ? '' : share > 0 && share < 0.01 ? '<1' : share > 0.99 && share < 1 ? '>99' : String(Math.round(share * 100)));
export const paramOf = (def: ModelDef, id: string): Param => def.params.find((d) => d.id === id)!;
/** "Day the response starts: 20. Cut in spread: 60%." */
export function squareSays(def: ModelDef, p: P, x: number, y: number, axis: number, share: number): string {
  const g = def.grid!;
  return `${capital(g.x.says(x))}, ${g.ys[axis].says(y)}: ${g.amount(share, p)}`;
}
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function gridHTML(def: ModelDef, at: number[][], axis: number): string {
  const g = def.grid!;
  const yp = paramOf(def, g.ys[axis].id);
  const rows = at.map((row, r) => `<div role="row"${r % 2 ? ' class="lg-odd"' : ''}><span role="rowheader" class="lg-y">${esc(g.ys[axis].values[r] === 0 ? (yp.unit === '%' ? '0%' : '0') : fmtParam(yp, g.ys[axis].values[r]))}</span>${row.map((v, c) => `<span role="gridcell" class="lg-c b${classOf(v)}" data-r="${r}" data-c="${c}">${inSquare(v)}</span>`).join('')}</div>`).reverse();
  const unit = paramOf(def, g.x.id).unit === '%' ? '%' : '';
  return `${rows.join('')}<div role="row" class="lg-xs"><span role="columnheader" class="lg-y"><span class="sr">${esc(g.ys[axis].label)}</span></span>${g.x.values.map((v) => `<span role="columnheader">${v}${unit}</span>`).join('')}</div>`;
}

/** A square that is still being worked out shows three dots. */
export function gridTableHTML(def: ModelDef, at: number[][], axis: number): string {
  const g = def.grid!;
  const yp = paramOf(def, g.ys[axis].id);
  const xp = paramOf(def, g.x.id);
  return `<table class="lab-table"><caption>${esc(capital(g.counts))} in every 100, by ${esc(lower(g.ys[axis].label))} (down) and ${esc(lower(g.x.label))} (across)</caption><thead><tr><td></td>${g.x.values.map((v) => `<th scope="col">${esc(fmtParam(xp, v))}</th>`).join('')}</tr></thead><tbody>${at
    .map((row, r) => `<tr><th scope="row">${esc(fmtParam(yp, g.ys[axis].values[r]))}</th>${row.map((v) => `<td class="num">${!Number.isFinite(v) ? '…' : v > 0.9995 && v < 1 ? 'over 99.9' : inTable(v * 100, 1)}</td>`).join('')}</tr>`)
    .reverse()
    .join('')}</tbody></table>`;
}
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
export const gridKeyHTML = (counts: string): string => `<span class="lg-what">${esc(capital(counts))}</span>${EDGE_LABELS.map((l, i) => `<span class="lc-key"><i class="lg-sw b${i + 1}"></i>${l}</span>`).join('')}`;

/** The number of squares across and up, for the style sheet: all of them, and every second one for a phone, where a finger needs larger squares. */
export function gridSize(g: Grid, axis: number): string {
  const [x, y] = [g.x.values.length, g.ys[axis].values.length];
  return `--nx:${x};--hx:${Math.ceil(x / 2)};--ny:${y};--hy:${Math.ceil(y / 2)}`;
}
/** Where the present settings stand on the picture, counted in squares from its lower left corner. Empty when a slider is outside it. */
export function dotAt(g: Grid, p: P, axis: number): string {
  const place = (vs: number[], v: number) => (v < vs[0] || v > vs.at(-1)! ? null : +((v - vs[0]) / (vs[1] - vs[0])).toFixed(3));
  const x = place(g.x.values, p[g.x.id]);
  const y = place(g.ys[axis].values, p[g.ys[axis].id]);
  return x == null || y == null ? '' : `--sx:${x};--sy:${y}`;
}
/** Does that mark stand on a square? "phone": also on one of the squares a phone shows. "whole": only in the whole picture. Empty: between squares. */
export function onSquare(at: string): '' | 'whole' | 'phone' {
  const n = (at.match(/[\d.]+/g) ?? []).map(Number);
  if (n.length !== 2 || !n.every(Number.isInteger)) return '';
  return n.every((i) => i % 2 === 0) ? 'phone' : 'whole';
}
