/**
 * What the page at /data/ shows about one table: facts, files, first rows, newest figures, examples and credit.
 *
 * The same functions make the first card when the site is built and every later card in the reader's browser,
 * so both always look and read alike. No data in here: everything comes in through `Card`, one small file for
 * each table (/data/preview/<table>.json). Tested in tests/datacard.test.mjs.
 */
import { closest, fits, norm } from './match.ts';
import { fmtNum, fmtDate, theName } from './format.ts';
import { bare, limitOf, sayLimit } from './atmost.ts';
import { outwards } from './chartwords.ts';
import { rateDecimals, sayRate } from './percapita.ts';
import { inWords, places, signOf } from './signs.ts';
import { keyLabels, type Classes } from './breaks.ts';
import { apartShort, projectedFrom, projectedShort, sayProjected, type Surveyed } from './projected.ts';

export interface FileLink { href: string; full: string; size: string }
/** [country, year, figure, low, high]; low and high only where there is a range. A sign of WHO's travels inside its number (atmost.ts). */
export type Newest = [string, number, number, (number | null)?, (number | null)?];
export interface Card {
  id: string;
  title: string;
  text: string;
  note?: string;
  topic: string;
  /** 1 to 6: the colour of the six health families. 0 for the other shelves. */
  slot: number;
  /** "WHO" or "World Bank", and the name to print as the source. */
  short: string;
  source: string;
  official?: string;
  code?: string;
  /** Where a person can read about it at the publisher. */
  about?: string;
  /** One measure: unit, years, countries and so on. Missing for the other tables. */
  m?: {
    unit: string; decimals: number; kind: string; years: [number, number]; countries: number; perYear: [number, number][];
    /** What the column `sex` says in the rows for everyone: "both", or "female" for a measure that counts only women. */
    sex: 'both' | 'female'; bySex: boolean; range: boolean; level: number | null; methodFrom?: number; methodNote?: string;
    newest: Newest[];
    /** For stunting and tobacco: which figures WHO calls projections, where it counts only smoking, and its warnings (projected.ts). */
    by?: Surveyed;
    map: { ramp: 'burden' | 'cover' | 'plain'; /** The figures on the map: the count for every 100,000 people, or the figure itself. */ per?: number; values: [string, number][]; from: number };
  };
  rows: number;
  updated?: string;
  retrieved: string;
  files: { csv: FileLink; xlsx: FileLink; json: FileLink };
  page?: { href: string; label: string };
  head: string[];
  /** How many columns are left out of `head` and `first`. */
  more?: number;
  first: (string | number | null)[][];
  /** For a table that is not a measure: what each column holds. */
  columns?: { name: string; text: string }[];
  /** Without the day the reader took it, which is added on the reader's own device. */
  credit: string;
  terms: { label: string; href: string };
  /** Which block of assumptions belongs to it. */
  assume: string;
}
export const COUNTRIES = 54;

export const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const attr = (href: string) => esc(href);

// ---------------------------------------------------------------- Words
/** The number alone. A figure that is only a limit is written as WHO writes it, without added noughts. */
const plain = (v: number, decimals: number) => (limitOf(v) ? bare(v).toLocaleString('en-GB', { maximumFractionDigits: 4 }) : fmtNum(v, places(v, decimals)));
/**
 * A figure with its unit, as it is read aloud: "8.0% of adults", "268 cases per 1,000 population at risk". Some figures
 * are only a limit: "under 100 estimated deaths", "under 0.1% of adults".
 */
export function withUnit(v: number, unit: string, decimals: number): string {
  const n = plain(v, decimals);
  if (unit.startsWith('%')) return `${sayLimit(v, `${n}%`)}${unit.slice(1)}`;
  if (unit.startsWith('US$')) return `US$ ${n} a year`;
  if (unit === 'total fertility rate') return `${n} children per woman`;
  if (/0 to 100$/.test(unit)) return `${n} on a scale of 0 to 100`;
  if (v === 1) return `${n} ${unit.replace(/^(reported case|estimated death|case|death|year)s\b/, '$1').replace(/^people\b/, 'person')}`;
  return `${sayLimit(v, n)} ${unit}`;
}
/** The same without a unit, for a table. */
export const figureText = (v: number, decimals: number): string => sayLimit(v, plain(v, decimals));
const rangeText = (c: Card, low: number, high: number) => `WHO’s ${c.m!.level ? `${c.m!.level}% ` : ''}range: ${figureText(low, c.m!.decimals)} to ${figureText(high, c.m!.decimals)}.`;
/** One country's newest figure in one or two sentences, or why there is none. */
export function answer(c: Card, iso: string, name: string): string {
  const m = c.m!;
  const p = m.newest.find((x) => x[0] === iso);
  if (!p) return `There is no figure for ${theName(name)}.`;
  const [, year, value, low, high] = p;
  const limit = limitOf(value);
  return [
    `${name}, ${year}: ${withUnit(value, m.unit, m.decimals)}.`,
    limit ? `WHO gives only a limit for ${limit === 'over' ? 'very high' : 'very low'} figures.` : '',
    // Its range can still go beyond the limit: "<500 [<500 - 780]".
    low != null && high != null && !(limit && bare(low) === bare(value) && bare(high) === bare(value)) ? rangeText(c, low, high) : '',
    m.years[1] - year > 3 ? 'Nothing newer has been published.' : '',
    ...(m.by ? sayProjected(m.by, iso, year) : []),
  ].filter(Boolean).join(' ');
}
/** The countries without any figure, when they are few enough to name. */
export function missing(c: Card, names: Map<string, string>): string {
  const has = new Set(c.m!.newest.map((x) => x[0]));
  const out = [...names].filter(([iso]) => !has.has(iso)).map(([, n]) => theName(n));
  if (!out.length) return '';
  return out.length > 8 ? `none for ${out.length} countries` : `none for ${out.length < 2 ? out[0] : `${out.slice(0, -1).join(', ')} and ${out.at(-1)}`}`;
}
/** What to print under the figures. `day` is when the reader took them. */
export const citation = (c: Card, day: string): string => `${c.credit}, downloaded ${fmtDate(day)}.`;

// ---------------------------------------------------------------- Pieces of the card
export function filesHtml(c: Card): string {
  const one = (kind: 'xlsx' | 'csv' | 'json', name: string, use: string) =>
    `<a class="dl-file" href="${attr(c.files[kind].href)}" download data-kind="${kind}"><b><span class="visually-hidden">${esc(c.title)}, </span>${name}</b> <span class="dl-size">${c.files[kind].size}</span> <small>${use}</small></a>`;
  return one('xlsx', 'Excel file', 'Opens in Excel in any language') + one('csv', 'CSV', 'For R, Python and Google Sheets') + one('json', 'JSON', 'For programmers');
}
export function factsHtml(c: Card, names: Map<string, string>): string {
  const rows: [string, string][] = [];
  const m = c.m;
  if (m) {
    const none = missing(c, names);
    rows.push(['Unit', esc(m.unit)], ['Years', m.years[0] === m.years[1] ? String(m.years[0]) : `${m.years[0]} to ${m.years[1]}${steady(c) ? ', every year' : ''}`], ['Countries', `${m.countries} of ${COUNTRIES}${none ? `, ${esc(none)}` : ''}`], ['What kind', esc(m.kind)]);
    if (m.bySex) rows.push(['Women and men', 'Rows for each, and for both together']);
    if (m.range) rows.push(['Range', `WHO’s ${m.level ? `${m.level}% ` : ''}range is in the columns low and high`]);
    if (m.methodFrom) rows.push(['New method', `From ${m.methodFrom} on. Do not compare with earlier years`]);
  } else rows.push(['Rows', fmtNum(c.rows)]);
  rows.push(['Source', c.about ? `<a href="${attr(c.about)}" rel="noopener">${esc(c.official ? `${c.short}: ${c.official}` : c.source)}</a>` : esc(c.source)]);
  if (c.updated) rows.push([`Changed by ${c.short === 'WHO' ? 'WHO' : 'the source'}`, `<time datetime="${c.updated.slice(0, 10)}">${fmtDate(c.updated)}</time>`]);
  rows.push(['Read by us', `<time datetime="${c.retrieved}">${fmtDate(c.retrieved)}</time>`]);
  return rows.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
}
/** The same countries in every year, or one year only: then a row of equal bars says nothing, and is not drawn. */
export const steady = (c: Card): boolean => {
  const { years, perYear, countries } = c.m!;
  return perYear.length === years[1] - years[0] + 1 && perYear.every(([, n]) => n === countries);
};
/** How many countries have a figure in each year, one bar a year. A year without any keeps its place. */
export function stripHtml(c: Card): string {
  const m = c.m!;
  const per = new Map(m.perYear);
  const years = Array.from({ length: m.years[1] - m.years[0] + 1 }, (_, i) => m.years[0] + i);
  return years.map((y, i) => {
    const n = per.get(y) ?? 0;
    const said = `${n} of ${COUNTRIES} countries`;
    return `<i role="img" tabindex="${i === years.length - 1 ? 0 : -1}" aria-label="${y}: ${said}" data-tip="${y}|${said}"><b style="height:${((n / COUNTRIES) * 100).toFixed(1)}%"></b></i>`;
  }).join('');
}
export const stripText = (c: Card): string => {
  const per = c.m!.perYear;
  const n = per.map((x) => x[1]);
  const [low, high] = [Math.min(...n), Math.max(...n)];
  return per.length === 1 ? `${n[0]} countries have a figure for ${per[0][0]}.` : low === high ? `${low} countries have a figure in every year shown.` : `Between ${low} and ${high} countries have a figure, depending on the year.`;
};
const shown = (v: string | number | null) => (v == null || v === '' ? '' : typeof v === 'number' ? String(v) : v);
/** The first rows as they are in the file. Long addresses are cut short on screen only. */
export const rowsHtml = (c: Card): string =>
  `<thead><tr>${c.head.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${c.first.map((r) => `<tr>${r.map((v) => { const s = shown(v); return `<td${typeof v === 'number' ? ' class="num"' : ''}>${s === '' ? '<span class="dl-none">empty</span>' : s.length > 46 ? `<span title="${esc(s)}">${esc(s.slice(0, 44))}…</span>` : esc(s)}</td>`; }).join('')}</tr>`).join('')}</tbody>`;
/** Said under the first rows when one of them holds only a limit, because the column that says so is far to the right. */
export function rowsNote(c: Card): string {
  const at = c.head.indexOf('value'), is = c.head.indexOf('value_is');
  const signs = at < 0 || is < 0 ? [] : c.first.filter((r) => r[is]);
  const limits = [...new Set(signs.map((r) => r[at] as number))].sort((a, b) => a - b);
  if (!limits.length) return '';
  const said = limits.map((v) => v.toLocaleString('en-GB'));
  return `In these rows ${said.length < 2 ? said[0] : `${said.slice(0, -1).join(', ')} and ${said.at(-1)}`} ${said.length < 2 ? 'is only a limit' : 'are only limits'}. The column value_is, further to the right, says “${signs[0][is]}”.`;
}
/** "WHO’s projection, last survey 2018", "Smoking only", "WHO asks for caution": the small print beside one figure. */
const beside = (m: NonNullable<Card['m']>, iso: string, year: number): string => {
  const survey = m.by ? projectedFrom(m.by, iso, year) : null;
  return m.by ? [survey == null ? '' : projectedShort(survey), apartShort(m.by, iso)].filter(Boolean).join('. ') : '';
};
export function newestHtml(c: Card, names: Map<string, string>): string {
  const m = c.m!;
  const per = new Map(m.map.per ? m.map.values : []);
  const cols = ['Country', 'Year', m.map.per ? 'Number' : 'Figure', ...(m.map.per ? ['Per 100,000 people'] : []), ...(m.range ? ['Low', 'High'] : [])];
  const cell = (text: string) => `<td class="num">${text}</td>`;
  const end = (v: number | null | undefined) => cell(v == null ? '' : figureText(v, m.decimals));
  const rows = [...names].map(([iso, name]) => {
    const p = m.newest.find((x) => x[0] === iso);
    return `<tr data-iso="${iso}"><th scope="row">${esc(name)}${p && beside(m, iso, p[1]) ? `<small class="muted">${esc(beside(m, iso, p[1]))}</small>` : ''}</th>${p ? cell(String(p[1])) + cell(figureText(p[2], m.decimals)) + (m.map.per ? cell(per.has(iso) ? rateText(p[2], per.get(iso)!) : '') : '') + (m.range ? end(p[3]) + end(p[4]) : '') : `<td colspan="${cols.length - 1}">No figure</td>`}</tr>`;
  });
  // The map leaves out figures that are too old to stand beside the others, so they have no rate either.
  const old = m.map.per != null && m.newest.some((p) => !per.has(p[0]));
  return `${old ? `<caption>There is no rate for a figure from before ${m.map.from}.</caption>` : ''}<thead><tr>${cols.map((h, i) => `<th scope="col"${i ? ' class="num"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody>`;
}
/** The same table as text with tabs, which any spreadsheet accepts when it is pasted. Figures are given in full, and a figure that is only a limit has a word beside it. An end of a range has WHO's sign in front of it. */
export function newestText(c: Card, names: Map<string, string>, day: string): string {
  const m = c.m!;
  const limits = m.newest.some((p) => limitOf(p[2]));
  const full = (v?: number | null) => (v == null ? '' : bare(v)), end = (v?: number | null) => `${signOf(v)}${full(v)}`;
  const lines = [...names].map(([iso, name]) => {
    const p = m.newest.find((x) => x[0] === iso);
    return [name, iso, p?.[1] ?? '', full(p?.[2]), ...(limits ? [inWords(signOf(p?.[2])) ?? ''] : []), ...(m.range ? [end(p?.[3]), end(p?.[4])] : []), ...(m.by ? [p ? sayProjected(m.by, iso, p[1]).join(' ') : ''] : [])].join('\t');
  });
  return [['Country', 'Code', 'Year', `${c.title} (${m.unit})`, ...(limits ? ['Figure is'] : []), ...(m.range ? ['Low', 'High'] : []), ...(m.by ? ['Good to know'] : [])].join('\t'), ...lines, '', citation(c, day)].join('\n');
}
export const columnsHtml = (c: Card): string =>
  (c.columns ?? []).map((x) => `<div><dt>${esc(x.name)}</dt><dd>${esc(x.text)}</dd></div>`).join('') + (c.more ? `<div><dt>and so on</dt><dd>${c.more} more columns: a figure and its year for each of the other measures.</dd></div>` : '');
/** A rate for every 100,000 people. One worked out from "under 100 deaths" is itself only an upper limit. */
const rateText = (count: number, rate: number): string => (limitOf(count) ? `under ${sayRate(outwards(rate, rateDecimals(rate), 'under'))}` : sayRate(rate));
/**
 * The shade and the words for each country on the small map. A figure that is only a limit gets a shade when the whole
 * stretch below it has one colour. "Under 100 deaths" in a small country could be any rate from low to high, so it gets none.
 */
export function mapCells(c: Card, names: Map<string, string>, cls: Classes): Map<string, { step: number; tip: string; limit: boolean }> {
  const m = c.m!;
  const shown = new Map(m.map.values);
  const [lowest, highest] = [cls.step(-Infinity), cls.step(Infinity)];
  return new Map([...names].map(([iso, name]) => {
    const v = shown.get(iso);
    const p = m.newest.find((x) => x[0] === iso);
    if (v == null || !p) return [iso, { step: 0, tip: `${name}|No recent figure`, limit: false }];
    const is = limitOf(p[2]);
    const step = cls.step(v);
    const clear = !is || step === (is === 'over' ? highest : lowest);
    const said = m.map.per ? `${rateText(p[2], v)} for every 100,000 people` : withUnit(p[2], m.unit, m.decimals);
    return [iso, { step: clear ? step : 0, tip: `${name}|${said}|${is && !clear ? `${p[1]}. No shade: WHO gives only a limit` : p[1]}`, limit: Boolean(is) && !clear }];
  }));
}
/** The figures that set the colour classes: not those that are only a limit. */
export const mapScale = (c: Card): number[] => {
  const limits = new Set(c.m!.newest.filter((p) => limitOf(p[2])).map((p) => p[0]));
  return c.m!.map.values.filter(([iso]) => !(c.m!.map.per && limits.has(iso))).map(([, v]) => v);
};
/** The key of the small map. The class just above "0" says "up to 0.01", because its lower edge would be printed as 0.00 again. */
export const mapKey = (cls: Classes): string[] => keyLabels(cls, fmtNum);
/** What the small map shows, said above it. */
export function mapTitle(c: Card): string {
  const { map, years } = c.m!;
  return `${map.per ? 'Newest number for every 100,000 people' : 'Newest figure'}, ${map.from === years[1] ? map.from : `${map.from} to ${years[1]}`}`;
}

// ---------------------------------------------------------------- Examples to copy
export type Example = 'excel' | 'sheets' | 'sheetsOne' | 'r' | 'python' | 'js';
/** Working examples for the chosen table. `iso` and `name` are the country used in them. */
export function examples(c: Card, wanted: string, names: Map<string, string>): Record<Example, string> {
  // A country without a figure would give an empty chart, or an error.
  const iso = [wanted, 'ZMB'].find((x) => x && (!c.m || c.m.newest.some((y) => y[0] === x))) ?? c.m!.newest[0][0];
  const url = c.files.csv.full;
  const has = (col: string) => c.head.indexOf(col) + 1;
  const country = has('iso3') > 0;
  // The rows for everyone: "both", or "female" for a measure that counts only women.
  const sex = has('sex') > 0 ? c.m?.sex ?? 'both' : '';
  const only = `only ${theName(names.get(iso)!)}`;
  const p = c.m?.newest.find((x) => x[0] === iso);
  const r = [`${c.id} <- read.csv("${url}", fileEncoding = "UTF-8-BOM")`];
  const py = ['import pandas as pd', '', `${c.id} = pd.read_csv("${url}")`];
  if (country) {
    r.push(`one <- subset(${c.id}, iso3 == "${iso}"${sex ? ` & sex == "${sex}"` : ''})  # ${only}`);
    py.push(`one = ${c.id}.query("iso3 == '${iso}'${sex ? ` and sex == '${sex}'` : ''}")  # ${only}`);
  } else {
    r.push(`head(${c.id})`);
    py.push(`print(${c.id}.head())`);
  }
  if (c.m) {
    const value = has('value') ? 'value' : c.head[3];
    r.push(`plot(one$year, one$${value}, type = "b", xlab = "", ylab = "${c.m.unit.replace(/"/g, '')}")`);
    py.push(`one.plot(x="year", y="${value}")`);
  } else if (country) {
    r.push('head(one)');
    py.push('print(one.head())');
  }
  // Two formulas for two cells: pasted together, the second would stand in the way of the first.
  const sheetsOne = !country || !c.m ? '' : `=QUERY(IMPORTDATA("${url}"), "select Col${has('year')}, Col${has('value') || 4} where Col1 = '${iso}'${sex ? ` and Col${has('sex')} = '${sex}'` : ''}", 1)`;
  const js = [`const answer = await fetch("${c.files.json.full}");`, 'const data = await answer.json();'];
  if (c.m && c.id !== 'ihr_spar') js.push(`data.series.${iso}.at(-1); // [${p![1]}, ${bare(p![2])}]: the newest year and ${limitOf(p![2]) ? `a limit. WHO says only "${figureText(p![2], c.m.decimals)}"` : 'figure'}`);
  else if (c.id === 'outbreak_signals') js.push('data.notices[0].title; // the newest notice');
  else if (c.id === 'review') js.push('data.checks.length; // how many checks were made');
  else js.push('data.rows[0]; // the first row');
  return { excel: url, sheets: `=IMPORTDATA("${url}")`, sheetsOne, r: r.join('\n'), python: py.join('\n'), js: js.join('\n') };
}

// ---------------------------------------------------------------- Search
export interface Place { iso: string; name: string; /** Everything the country is called, from countryText(). */ text: string }
/** Words between the words. They never count. */
const SMALL = new Set(['in', 'of', 'for', 'the', 'and', 'by', 'a', 'an', 'en', 'au', 'aux', 'du', 'de', 'des', 'la', 'le', 'les', 'et', 'em', 'no', 'na', 'do', 'da', 'dos', 'e']);
/** Words that make a question of it. They count only when a table has them, such as "death rate". */
const IDLE = new Set('what is are was were how many much there have has which who show me give get find want need rate rates number numbers figure figures data statistics stats percentage percent share level latest newest current recent today total per year country countries'.split(' '));
const wordsOf = (typed: string) => norm(typed).replace(/[?!.,;:/&+()"“”|]/g, ' ').split(' ').filter(Boolean);
/**
 * "malaria zambia" is a question about a measure and a country. This takes the country out, so that the rest
 * finds the measure. A single word counts only as a whole name, or "mali" would be found in the middle of typing "malaria".
 * Words together count when they fit one country only: "dr congo" is not the Congo of Brazzaville.
 * With `knows`, which says if a measure is called by a word, the words nobody knows may also be half a name: "malaria zam".
 */
export function readQuery(typed: string, places: Place[], knows?: (word: string) => boolean): { iso: string; rest: string } {
  const words = wordsOf(typed), real = (ws: string[]) => ws.filter((w) => !SMALL.has(w));
  const fitting = (name: string) => places.filter((p) => fits(name, p.text));
  for (let n = words.length; n > 0; n--) {
    for (let i = 0; i + n <= words.length; i++) {
      const name = words.slice(i, i + n).join(' ');
      if (name.length < 3) continue;
      const some = n > 1 ? fitting(name) : [];
      const hit = places.find((p) => p.text.split(' | ').includes(name)) ?? (some.length === 1 ? some[0] : undefined);
      if (hit) return { iso: hit.iso, rest: real([...words.slice(0, i), ...words.slice(i + n)]).join(' ') };
    }
  }
  const left = real(words);
  if (knows) {
    const strange = left.filter((w) => !IDLE.has(w) && !knows(w));
    const some = strange.length ? fitting(strange.join(' ')) : [];
    if (some.length) return { iso: some.length === 1 ? some[0].iso : '', rest: left.filter((w) => !strange.includes(w)).join(' ') };
  }
  return { iso: '', rest: (left.length ? left : words).join(' ') };
}
export interface Found { iso: string; /** Places in the list of tables. */ hits: number[]; how: 'fits' | 'elsewhere' | 'respelt' | 'partly' | 'nothing'; /** The question with its slips put right. */ said?: string }
/**
 * What a question finds among the tables. `texts` is what each can be found by, `here` says which are in the chosen topic.
 * It tries, in this order: the question as typed; the same with slips put right ("tubercolosis"); and the tables that have the
 * rarest of its words. A topic never hides an answer.
 */
export function search(typed: string, places: Place[], texts: string[], here: (i: number) => boolean = () => true): Found {
  const find = (words: string) => texts.flatMap((t, i) => (fits(words, t) ? [i] : []));
  const busy = (words: string) => words.split(' ').filter((w) => !IDLE.has(w)).join(' ');
  const measure = (w: string) => texts.some((t) => fits(w, t));
  const place = (w: string) => places.some((p) => fits(w, p.text));
  const known = (w: string) => SMALL.has(w) || IDLE.has(w) || measure(w) || place(w);
  // "Vaccines" is also found under "vaccine", and an Arabic word with or without its article.
  const bare = (w: string) => {
    const b = w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : w.startsWith('ال') ? w.slice(2) : w;
    return b !== w && !place(w) && measure(b) ? b : w;
  };
  const ask = (words: string[]) => {
    const { iso, rest } = readQuery(words.map(bare).join(' '), places, measure);
    const hits = find(rest);
    return { iso, rest, hits: hits.length ? hits : find(busy(rest)) };
  };
  const give = (iso: string, hits: number[], how: Found['how'], said?: string): Found => {
    const in_ = hits.filter(here);
    return { iso, hits: in_.length ? in_ : hits, how: how === 'fits' && !in_.length ? 'elsewhere' : how, said };
  };
  const words = wordsOf(typed);
  const plain = ask(words);
  if (plain.hits.length) return give(plain.iso, plain.hits, 'fits');
  const all = [...new Set([...texts, ...places.map((p) => p.text)].flatMap((t) => t.split(/[^\p{L}\p{N}]+/u)))].filter((w) => w.length > 3);
  const right = words.map((w) => (known(w) || bare(w) !== w ? w : all[closest(w, all)[0]] ?? w));
  const again = ask(right);
  if (again.hits.length) return give(again.iso, again.hits, 'respelt', right.join(' '));
  const rarest = busy(again.rest).split(' ').filter(Boolean).map(find).filter((h) => h.length).sort((a, b) => a.length - b.length)[0];
  return rarest?.length <= 12 ? give(again.iso, rarest, 'partly') : { iso: again.iso, hits: [], how: 'nothing' };
}
