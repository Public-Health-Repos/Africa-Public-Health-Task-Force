/**
 * The parts of "Compare two measures" (/watch/compare/) that are written as HTML: the notes, one country’s card,
 * the check of the link and the table. The page is built with them and the browser rewrites them with the same
 * functions, so what a reader sees before and after the script starts is the same thing.
 */
import { esc } from './linechart.ts';
import {
  REGIONS, cardOf, changeOf, isLate, isOpen, missingText, people, rangeText, regionName, rhoText, say, sayRange, sortPoints, unitOf,
  type Change, type Given, type Link, type Part, type Place, type Point, type Side, type SortKey, type View, type Warning, type Within,
} from './compare.ts';
import { pathOf, sizeKey, smallestPeople } from './comparechart.ts';
import { inText } from './comparewords.ts';
import { fmtNum } from './format.ts';

// ------------------------------------------------------------------ Notes under the answer

const noteLine = (w: Warning): string => `${esc(w.says)}${w.link ? ` <a href="${esc(w.link)}" rel="noopener">${/^https:\/\/doi\.org/.test(w.link) ? 'The paper' : 'WHO’s method'}</a>` : ''}`;
/** The most serious note in full, the others one tap away. */
export function notesHtml(notes: Warning[]): string {
  if (!notes.length) return '';
  const [first, ...rest] = notes;
  return `<p>${noteLine(first)}${rest.length ? ` <button type="button" class="linkish" data-more aria-expanded="false">${rest.length} more ${rest.length === 1 ? 'note' : 'notes'}</button>` : ''}</p>${rest.length ? `<ul hidden>${rest.map((w) => `<li>${noteLine(w)}</li>`).join('')}</ul>` : ''}`;
}

// ------------------------------------------------------------------ Keys

export const regionsHtml = (chosen = ''): string => REGIONS.map((r) => `<button type="button" data-region="${r.id}" aria-pressed="${r.id === chosen}"><i class="r-${r.id}"></i>${r.id}<span class="sr"> Africa</span></button>`).join('');
/** What a bubble’s size means, drawn at the size it has on the chart. */
export function sizeHtml(most: number, rmax: number): string {
  const key = sizeKey(most, rmax);
  const big = key.at(-1)!.r;
  let x = 1;
  const marks = key.map(({ people: n, r }) => {
    const cx = x + r;
    const text = `<circle cx="${cx.toFixed(1)}" cy="${(big + 1).toFixed(1)}" r="${r.toFixed(1)}"/><text x="${(cx + r + 5).toFixed(1)}" y="${(big + 5).toFixed(1)}">${n / 1e6} million</text>`;
    x = cx + r + 5 + `${n / 1e6} million`.length * 6.7 + 14;
    return text;
  }).join('');
  return `<svg width="${Math.ceil(x)}" height="${Math.ceil(big * 2 + 2)}" role="img" aria-label="Two circles, for 10 million and for 100 million people">${marks}</svg><span>Bubble size is population. Below ${fmtNum(smallestPeople(most, rmax) / 1e6)} million people, all are the same size.</span>`;
}

// ------------------------------------------------------------------ One country

/** The first year a country’s own path can be compared with the year shown: made with the same method, and older. */
function since(v: View, iso: string) {
  const from = Math.max(...[v.x, v.y].map((s) => (s.d.newMethod && v.year >= s.d.newMethod.from ? s.d.newMethod.from : 0)));
  const step = pathOf(v, iso).find((s) => s.year >= from);
  return step && step.year < v.year ? step : null;
}
const profile = (base: string, p: Place & { slug?: string }): string => (p.slug ? `<a href="${base}${p.slug}/">Country page</a>` : '');

/** `base` is the address of the country pages. */
export function cardHtml(v: View, place: Place & { slug?: string }, base: string): string {
  const clear = `<button type="button" class="linkish" data-clear aria-label="Clear ${esc(place.name)}">Clear</button>`;
  const c = cardOf(v, place);
  if (!c) return `<div class="tw-who"><b>${esc(place.name)}</b><span>${esc(regionName(place.region))}</span><span>${profile(base, place)}${clear}</span></div><p>${esc(missingText(v, place))}</p>`;
  const past = since(v, place.iso);
  const p = v.points.find((q) => q.iso === place.iso)!;
  const row = (s: Side, k: 'x' | 'y', r: (typeof c.rows)[number]) => `<tr><th scope="row">${esc(r.name)}<small>${esc(unitOf(s))}</small></th>${past ? `<td>${say(s, past[k])}</td>` : ''}<td><b>${r.value}</b>${r.late ? `<small>${p[k].year}</small>` : ''}</td><td>${r.range || '<span class="tw-none">none to show</span>'}</td></tr>`;
  const open = pathOf(v, place.iso).length < 2 && [v.y, v.x].some((s) => [...(s.at.get(place.iso)?.values() ?? [])].some((f) => isOpen(s, f)));
  const words = [c.near, open ? 'It has no path over the years, because WHO gives only limits for it.' : ''].filter(Boolean).join(' ');
  return `<div class="tw-who"><b>${esc(c.name)}</b><span>${esc(c.region)}, ${esc(c.people)}</span><span>${profile(base, place)}${clear}</span></div>
<table><caption class="sr">${esc(c.name)}: both measures</caption><thead><tr><td></td>${past ? `<th scope="col">${past.year}</th>` : ''}<th scope="col">${v.year}</th><th scope="col">WHO’s range</th></tr></thead><tbody>${row(v.y, 'y', c.rows[0])}${row(v.x, 'x', c.rows[1])}</tbody></table>
${words ? `<p>${esc(words)}</p>` : ''}`;
}
/** Countries worth a tap when none is chosen. `home` is the one this reader looked at elsewhere on the site. */
export function standoutsHtml(list: Place[], patterned: boolean, home: Place | null = null): string {
  const tap = (p: Place) => `<button type="button" data-iso="${p.iso}">${esc(p.name)}</button>`;
  return `<p class="tw-odd">${home ? `<span>Your country</span> ${tap(home)} ` : ''}<span>${patterned ? 'Far from the pattern' : 'Far from the rest'}</span> ${list.filter((p) => p.iso !== home?.iso).map(tap).join(' ')} <small>Tap one, or any bubble, for its figures, WHO’s ranges and its path over the years.</small></p>`;
}

// ------------------------------------------------------------------ Does the link stay the same?

export interface HoldRow { id: string; name: string; link: Link; change?: Change | null }
export function holdRows(v: View, parts: Part[], given: Given | null, others: { year: number; link: Link }[], zero: Link | null = null): HoldRow[] {
  return [
    { id: 'all', name: `All ${v.link.n} countries, ${v.year}`, link: v.link },
    ...(given && Number.isFinite(given.rho) ? [{ id: 'income', name: 'Allowing for GDP per person', link: given, change: changeOf(v.link, given) }] : []),
    ...parts.filter((p) => p.n < v.link.n && Number.isFinite(p.rho)).map((p) => ({ id: p.id, name: `Without ${p.name}`, link: p, change: changeOf(v.link, p) })),
    ...(zero && Number.isFinite(zero.rho) ? [{ id: 'zero', name: 'With zero where WHO gives a limit', link: zero, change: changeOf(v.link, zero) }] : []),
    ...others.filter((o) => Number.isFinite(o.link.rho)).map((o) => ({ id: `y${o.year}`, name: `In ${o.year}`, link: o.link, change: changeOf(v.link, o.link) })),
  ];
}
const pct = (rho: number): string => `${((rho + 1) * 50).toFixed(1)}%`;
export function holdHtml(rows: HoldRow[]): string {
  return `<ol class="tw-hold">${rows.map((r) => `<li class="${r.id === 'all' ? 'all' : ''}${r.change ? ' moved' : ''}"><span>${esc(r.name)}</span><span class="track" aria-hidden="true"><i class="bar" style="left:${pct(r.link.lo)};right:calc(100% - ${pct(r.link.hi)})"></i><i class="dot" style="left:${pct(r.link.rho)}"></i></span><span class="num"><b>${rhoText(r.link.rho)}</b> <small><span class="sr">range </span>${rangeText(r.link)}</small></span></li>`).join('')}<li class="ends" aria-hidden="true"><span></span><span class="track"><i style="left:0">−1</i><i style="left:50%">0</i><i style="left:100%">+1</i></span></li></ol>`;
}
/** So many times in 100, as 100 dots. */
export const hundredHtml = (n: number): string => `<div class="tw-hundred" role="img" aria-label="${n} of 100 dots filled">${Array.from({ length: 100 }, (_, i) => `<i${i < n ? ' class="on"' : ''}></i>`).join('')}</div>`;
/** In how many countries the years follow the same pattern as the countries do, the reverse, or neither. */
export function withinHtml(w: Within | null, l: Link): string {
  if (!w) return '';
  const rest = w.n - w.up - w.down;
  const falls = l.rho < 0;
  const parts: [number, string, string][] = l.word === 'none'
    ? [[w.up, 'one', 'rise and fall together'], [w.down, 'two', 'one rises as the other falls'], [rest, 'no', 'no pattern']]
    : [[falls ? w.down : w.up, 'one', 'same pattern as between countries'], [falls ? w.up : w.down, 'two', 'the reverse'], [rest, 'no', 'no pattern']];
  const some = parts.filter(([n]) => n);
  return `<div class="tw-within" aria-hidden="true">${some.map(([n, c]) => `<i class="${c}" style="flex:${n}"></i>`).join('')}</div><ul class="tw-inkey">${some.map(([n, c, t]) => `<li><i class="${c}"></i><b>${n}</b> ${t}</li>`).join('')}</ul>`;
}

// ------------------------------------------------------------------ The numbers

const HEAD: { key: SortKey; of: (v: View) => string; num?: boolean }[] = [
  { key: 'name', of: () => 'Country' },
  { key: 'region', of: () => 'Region' },
  { key: 'y', of: (v) => `${esc(v.y.w.name)}<small>${esc(unitOf(v.y))}</small>`, num: true },
  { key: 'x', of: (v) => `${esc(v.x.w.name)}<small>${esc(unitOf(v.x))}</small>`, num: true },
  { key: 'pop', of: () => 'Population', num: true },
];
export function tableHtml(v: View, places: Map<string, Place>, key: SortKey, down: boolean, chosen: string | null = null): string {
  // A range that would only repeat the figure ("under 15", under "under 15") is left out.
  const cell = (s: Side, f: Point['x'], year: number) => { const [value, range] = [say(s, f), sayRange(s, f)]; return `<td class="num">${value}${range && range !== value ? `<small>${range}</small>` : ''}${f.year !== year ? `<small>${f.year}</small>` : ''}</td>`; };
  const rows = sortPoints(v.points, places, key, down);
  const anyLate = v.points.some((p) => isLate(p, v.year));
  return `<table class="tw-table"><caption>${esc(v.y.w.name)} and ${esc(inText(v.x.w))}, ${v.year}. ${[v.x, v.y].some((s) => s.d.range && Object.keys(s.d.range).length) ? 'WHO’s range is under each figure that has one. ' : ''}${anyLate ? 'A year is given where the figure is older.' : ''}</caption><thead><tr>${HEAD.map((h) => `<th scope="col"${h.num ? ' class="num"' : ''}${h.key === key ? ` aria-sort="${down ? 'descending' : 'ascending'}"` : ''}><button type="button" data-sort-by="${h.key}">${h.of(v)}</button></th>`).join('')}</tr></thead><tbody>${rows.map((p) => {
    const c = places.get(p.iso)!;
    return `<tr${p.iso === chosen ? ' class="me"' : ''}><th scope="row">${esc(c.name)}<small>${esc(c.region)}</small></th><td>${esc(c.region)}</td>${cell(v.y, p.y, v.year)}${cell(v.x, p.x, v.year)}<td class="num">${people(p.pop).replace(/ people$/, '')}</td></tr>`;
  }).join('')}</tbody></table>`;
}
