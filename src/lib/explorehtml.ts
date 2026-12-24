/**
 * The parts of the data explorer that are written again whenever a reader changes something: the sentences, the key of
 * the map, the list of countries, the chosen countries and the table.
 *
 * The page prints them when the site is built, and the browser prints them with the same code, so the two cannot say
 * different things. What they say comes from explore.ts.
 */
import {
  AGE_NOTE, aboutCountry, brief, colourNote, keyOf, middleName, noColour, placeOf, placesText, rangeOf, rangeWanting, regionName, sexName, shown, tipOf, titleOf, unitAfter, unitLine, withUnit,
  type Answer, type Cell, type End, type Place, type Places, type Row, type View,
} from './explore.ts';
import { estimated } from './conditions.ts';
import { capital, soften, theName } from './format.ts';
import { rangeName } from './levels.ts';
import { esc } from './linechart.ts';
import { amount, listed } from './say.ts';

export type Sort = 'high' | 'low' | 'az';
/** The list opens at this many countries. */
export const SHORT = 15;
/** Places are counted from the end that the list begins with. */
export const fromOf = (sort: Sort): End => (sort === 'low' ? 'low' : 'high');

/** ** marks become bold. */
const text = (s: string): string => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const prose = (parts: string[]): string => parts.map(text).join(' ');

export const saysHtml = (a: Answer): string => `<p class="ex-lead">${text(a.lead)}</p>${a.more.length ? `<p>${prose(a.more)}</p>` : ''}`;
export const notesHtml = (a: Answer): string => prose(a.notes);

/** What a stronger colour means. On a dark page the scale runs the other way: there the lightest colour is the highest. */
export const toneHtml = (v: View): string => esc(colourNote(v)).replace('Darker', '<span class="on-light">Darker</span><span class="on-dark">Lighter</span>');
export const legendHtml = (v: View): string =>
  [...keyOf(v).map((k) => `<span class="key"><i class="q${k.step}"></i>${esc(k.label)}</span>`), `<span class="key"><i class="q0"></i>${noColour(v)}</span>`].join('');

// ------------------------------------------------------------------ The list

/** Countries in the order of the list. Those without a place come last, whichever end it begins with. */
export function inOrder(v: View, sort: Sort): Row[] {
  if (sort === 'az') return [...v.rows].sort((a, b) => a.name.localeCompare(b.name, 'en'));
  if (sort === 'high') return v.rows;
  return [...v.rows].sort((a, b) => Number(!a.low) - Number(!b.low) || a.low - b.low || a.name.localeCompare(b.name, 'en'));
}
export const listTitle = (v: View, sort: Sort): string => `${sort === 'az' ? 'Countries from A to Z' : sort === 'low' ? 'Lowest first' : 'Highest first'}${v.region ? `, ${v.region} Africa` : ''}`;
/** What the figures count, and what the grey numbers are, or why there are none. */
export const listNote = (v: View, sure: Places | null): string =>
  `${unitLine(v)}.${sure?.size ? ' In grey: the places each country could have, allowing for doubt in the estimates.' : rangeWanting(v) ? ` We do not have WHO’s ranges for ${sexName(v)} here, so we cannot say how sure these places are.` : ''}`;
/** The line above the chart: its unit, what is drawn, and where WHO changed its method. A chart with one line has no key, so it is named here. */
export const trendNote = (v: View, chosen: number): string => [
  `${unitLine(v)}.`,
  v.region ? `Each thin line is a country of ${regionName(v.region)}.` : chosen ? '' : `The line is ${v.rate ? '' : 'the '}${middleName(v)}.`,
  chosen ? '' : 'Choose countries to add their lines.',
  v.m.newMethod && v.years[0] < v.m.newMethod.from ? v.m.newMethod.note : '',
  earlier(v),
].filter(Boolean).join(' ');
/** The years begin where enough countries have a figure. What WHO has from before is in the file, and the page says so. */
function earlier(v: View): string {
  const n = v.scope.reduce((sum, p) => sum + [...(v.at.get(p.iso)?.keys() ?? [])].filter((y) => y < v.years[0]).length, 0);
  return n ? `WHO also has ${n === 1 ? 'one figure' : `${n} figures`} from before ${v.years[0]}, too few for a map. ${n === 1 ? 'It is' : 'They are'} in the download below.` : '';
}
/** The class that gives a chosen country its colour. */
const slot = (chosen: (string | null)[], iso: string): string => { const k = chosen.indexOf(iso); return k < 0 ? '' : ` on s${k + 1}`; };

/** In the row of a chosen country, on a screen with one column (explorer.css): what the choice adds is out of sight there. */
const WHERE = 'Chosen. Its figures are above this list and its line is below.';
export function listHtml(v: View, sort: Sort, chosen: (string | null)[], places: Map<string, Place>, sure: Places | null, tips = true): string {
  const from = fromOf(sort);
  const top = Math.max(0, ...v.rows.filter((r) => r.high).map((r) => r.v)) || 1;
  /** Words that are only heard. The name of a button is what it shows, so that a reader can also press it by voice. */
  const heard = (words: string) => (words ? `<span class="sr">${esc(words)}</span>` : '');
  const line = (r: Row) => {
    const range = placeOf(v, r, from) ? sure?.get(r.iso) : undefined;
    // Nobody knows how long the bar of a limit would be, and zero has none.
    const bar = r.high && !r.edge && r.v > 0 ? `<i style="width:${Math.max(0.6, (r.v / top) * 100).toFixed(1)}%"></i>` : '';
    return `<li class="ex-li${slot(chosen, r.iso)}"><button type="button" class="ex-row" data-iso="${r.iso}" aria-pressed="${chosen.includes(r.iso)}"${tips ? ` data-tip="${esc(tipOf(v, places.get(r.iso)!, from, range))}"` : ''}>`
      + `<span class="p">${placeOf(v, r, from) || ''}</span> <span class="n">${esc(r.name)}${r.over ? ` <span aria-hidden="true">†</span>${heard(' (more than its whole population)')}` : ''}</span> <span class="bar">${bar}</span> `
      + `<span class="v">${esc(brief(v, r))}${heard(unitAfter(v, r))}</span> <span class="r">${!range ? '' : range[0] === range[1] ? heard('almost surely ') + range[0] : `${heard('could be ')}${range[0]} to ${range[1]}`}</span>${chosen.includes(r.iso) ? ` <span class="w">${WHERE}</span>` : ''}</button></li>`;
  };
  return inOrder(v, sort).map(line).join('');
}
export const missingText = (v: View): string => (v.missing.length && v.rows.length ? `No figure for ${v.year}: ${listed(v.missing.map((p) => theName(p.name)))}.` : '');

// ------------------------------------------------------------------ Chosen countries

/** One country gets all its sentences. Two or more get their figures side by side. */
export function pickedHtml(v: View, chosen: (string | null)[], places: Map<string, Place>, from: End, sure: Places | null, base: string): string {
  const on = chosen.flatMap((iso, k) => (iso ? [{ p: places.get(iso)!, k: k + 1 }] : []));
  return on.map(({ p, k }) => {
    const has = v.at.get(p.iso);
    // A country without a figure for this year is offered its newest one. So is a country with a newer figure than the year the page opens on.
    const own = Math.max(0, ...v.years.filter((y) => has?.has(y))), newest = !has?.has(v.year) || (v.year === v.full && own > v.year) ? own : 0;
    const r = v.of.get(p.iso), placed = on.length === 1 && !v.counts && v.m.rated !== false && !v.region && v.ranked > 1 && !!r && placeOf(v, r, from) > 0;
    const about = aboutCountry(v, p, from, sure?.get(p.iso));
    const x = has?.get(v.year);
    // "Adjusted for age" stands above the figures already.
    const [figure, ...rest] = tipOf(v, p, from, sure?.get(p.iso)).split('|').slice(1).filter((s) => s !== AGE_NOTE);
    const says = on.length === 1 || !x ? prose(about) : [`<b>${esc(withUnit(v, x))}</b>${esc(figure.slice(withUnit(v, x).length))}`, ...rest.map(esc)].join(' · ');
    return `<li class="ex-one s${k}" data-iso="${p.iso}"><div class="ex-name"><h4><i class="lc-sw lc-b${k}"></i>${esc(p.name)}</h4>`
      + `<button type="button" class="ex-off" data-off="${p.iso}" aria-label="Remove ${esc(p.name)}"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="m2.5 2.5 7 7m0-7-7 7" /></svg></button></div>`
      + `<p>${says}${newest ? ` <button type="button" class="linkish" data-year="${newest}">Show ${newest}${has?.has(v.year) ? ', its newest figure' : ''}</button>` : ''}</p>`
      + `<p class="ex-go"><a href="${base}${p.slug}/">${on.length === 1 ? `Every figure for ${esc(theName(p.name))}` : `Profile<span class="sr"> of ${esc(theName(p.name))}</span>`}</a>${placed ? '. <span>There, 1st is the healthiest.</span>' : ''}</p></li>`;
  }).join('');
}

// ------------------------------------------------------------------ The table

export type By = 'name' | 'region' | 'v' | 'n' | 'place';
export interface Order { by: By; down: boolean }
/** Every country with its figure, WHO's range and its place. The headings that can sort have a real button. */
export function numbersHtml(v: View, order: Order, from: End, sure: Places | null, base: string): string {
  const value = (r: Row): number | string => (order.by === 'name' ? r.name : order.by === 'region' ? r.region : order.by === 'n' ? r.n ?? r.v : order.by === 'place' ? placeOf(v, r, from) || Infinity : r.v);
  const rows = [...v.rows].sort((a, b) => {
    const [x, y] = [value(a), value(b)];
    return (typeof x === 'string' ? x.localeCompare(y as string, 'en') : x === y ? 0 : x - (y as number)) * (order.down ? -1 : 1) || a.name.localeCompare(b.name, 'en');
  });
  const head = (by: By, name: string, num = true) => `<th scope="col"${num ? ' class="num"' : ''}${order.by === by ? ` aria-sort="${order.down ? 'descending' : 'ascending'}"` : ''}><button type="button" class="th-sort" data-by="${by}">${esc(name)}</button></th>`;
  const plain = (name: string) => `<th scope="col" class="num">${esc(name)}</th>`;
  const people = (n?: number) => (n == null ? '' : amount(n, estimated(v.m) || v.m.unit === 'people'));
  // A limit is a limit of the number, so the number is what says "under".
  const number = (r: Cell) => shown({ ...v, rate: false, decimals: 0 }, { v: r.n!, edge: r.edge });
  const title = v.counts ? titleOf(v) : `${v.m.label}, ${soften(unitLine(v))}`;
  return `<table class="ex-table"><caption>${esc(title)}, ${v.year}</caption><thead><tr>${head('name', 'Country', false)}${head('region', 'Region', false)}${head('v', v.rate ? 'Per 100,000 people' : v.counts ? capital(v.m.unit) : 'Figure')}`
    + `${v.ranged ? plain(capital(rangeName(v.m.key))) : ''}${v.rate ? head('n', 'Number') + plain('Population') : ''}${v.ranked > 1 ? head('place', `Place, from the ${from === 'high' ? 'highest' : 'lowest'}`) : ''}${sure?.size ? plain('Could be') : ''}</tr></thead><tbody>`
    + rows.map((r) => `<tr><th scope="row"><a href="${base}${v.scope.find((p) => p.iso === r.iso)!.slug}/">${esc(r.name)}</a>${r.over ? ' †' : ''}</th><td>${r.region}</td><td class="num">${esc(brief(v, r))}</td>`
      + `${v.ranged ? `<td class="num">${esc(rangeOf(v, r))}</td>` : ''}${v.rate ? `<td class="num">${esc(number(r))}</td><td class="num">${people(r.pop)}</td>` : ''}${v.ranked > 1 ? `<td class="num">${placeOf(v, r, from) || ''}</td>` : ''}${sure?.size ? `<td class="num">${sure.has(r.iso) && placeOf(v, r, from) ? placesText(sure.get(r.iso)!) : ''}</td>` : ''}</tr>`).join('')
    + '</tbody></table>';
}
export const numbersTitle = (v: View): string => `Show the numbers for ${v.rows.length === 1 ? 'one country' : `${v.missing.length ? '' : 'all '}${v.rows.length} countries`}, ${v.year}`;
