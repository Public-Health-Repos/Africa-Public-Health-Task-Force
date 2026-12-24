/**
 * Every table people can take away from this site, in one list.
 *
 * The CSV, Excel and JSON files, the page at /data/, dictionary.csv, datapackage.json and the description
 * for search engines are all made from `tables`, so a new measure turns up in all of them by itself.
 * What the tables and columns mean, in words, is in dictionary.ts. The figures are the same ones the
 * pages show: they are read here from src/lib/data.ts and never changed on the way.
 */
import { surveyNote } from './projected.ts';
import { listGaps } from './secondview.ts';
import names from '../data/country-names.json';
import namesLicence from '../data/unicode-licence.txt?raw';
import reviewRaw from '../data/generated/review.json';
import { site } from '../site';
import {
  countries, byIso, indicatorList, indicatorsFetchedAt, readAt, families, demographics, ihr, signals, rainfall, newMethod, isCount, seriesOf, demo, type Country, gaps,
} from './data';
import { rangeLevels } from './levels.ts';
import { targets, read, statusLabel } from './targets';
import { fitted, chances, gapOfCell } from './outlooks';
import { gapShort } from './aims.ts';
import { saved, seriesNow } from './onrecord';
import { mark } from './record.ts';
import { toCsv, type Cell } from './csv.ts';
import { xlsx, type Format, type Sheet, type XCell } from './xlsx.ts';
import { zip } from './zip.ts';
import { fmtDate, fmtNum } from './format';
import { countryText, norm } from './match.ts';
import { otherNames } from './findindex.ts';
import { topicFor } from './topics';
import { measureWords, topicWords } from '../data/otherwords.ts';
import { noticeList, noticeRows } from './feed.ts';
import { chanceOf, endIs, endSign, leavesOpen, places, trim, valueIs, valueSign, type Sign } from './signs.ts';
import { datapackage, type TableFacts, type PackageFacts } from './describe.ts';
import { GET as whoJson } from '../pages/data/[key].json';
import { GET as populationJson } from '../pages/data/population.json';
import { GET as reviewJson } from '../pages/data/review.json';
import { u } from './paths';
import type { Card, Newest } from './datacard.ts';
import {
  JSON_MARKS, MEANINGS, MEASURE_COLUMNS, READINESS, SHELVES, SOURCES, TABLES, TABLE_WORDS, bankPage, latestColumns, whoPage, type Column, type SourceId, type TableText,
} from './dictionary.ts';

type Series = Record<string, [number, number][]>;
/** What is known about one measure, whoever publishes it. */
export interface Measure {
  unit: string;
  decimals: number;
  /** The publisher's code. */
  code: string;
  official: string;
  kind: 'estimate' | 'country report';
  /** Which way is better. Not set where a high figure is neither good nor bad. */
  dir?: 'worse' | 'better';
  /** A number of people or cases, not a rate. */
  count: boolean;
  series: Series;
  women?: Series;
  men?: Series;
  range?: Record<string, [number, number, number][]>;
  /** The ranges for women and for men. */
  womenRange?: Record<string, [number, number, number][]>;
  menRange?: Record<string, [number, number, number][]>;
  level: number | null;
  levelNote?: string;
  methodFrom?: number;
  methodNote?: string;
  /** The day the publisher last changed a figure. */
  updated?: string;
}
export interface Table extends TableText {
  measure?: Measure;
  /** The address the figures were read from, and a page a person can read. */
  api: string;
  about?: string;
  retrieved: string;
  rows: () => Cell[][];
}

const day = (iso?: string | null) => (iso ?? '').slice(0, 10);
/** A full address, for files that are opened far from this site. */
export const full = (path: string): string => new URL(u(path), import.meta.env.SITE).href;
const region = (iso: string) => `${byIso.get(iso)!.region} Africa`;
const nameOf = (iso: string) => byIso.get(iso)!.name;
const tidy = (v: number | undefined | null, d = 2) => (v == null ? null : +v.toFixed(d));
/** Rows are asked for by several files each, and made once. */
const once = <T,>(make: () => T) => {
  let kept: T | undefined;
  return () => (kept ??= make());
};

// ---------------------------------------------------------------- Measures
/** The rows of one measure in the common columns: both sexes first, then women, then men. */
function measureRows(id: string, title: string, source: SourceId, api: string, retrieved: string, m: Measure): Cell[][] {
  const out: Cell[][] = [];
  const code = source === 'who' ? m.code : '';
  for (const [sex, series, range] of [['both', m.series, m.range], ['female', m.women, m.womenRange], ['male', m.men, m.menRange]] as const) {
    if (!series) continue;
    // By name, as a person looks for a country, whatever order the source uses.
    for (const { iso3: iso } of countries) {
      const points = series[iso];
      if (!points) continue;
      const bounds = new Map((range?.[iso] ?? []).map(([y, low, high]) => [y, [low, high]]));
      for (const [year, value] of points) {
        const b = bounds.get(year);
        out.push([iso, nameOf(iso), year, sex, value, title, m.unit, code, region(iso), m.kind, b?.[0], b?.[1], b ? m.level : null, m.methodFrom, api, retrieved, id, SOURCES[source].short, valueIs(id, value), endIs(id, b?.[0]), endIs(id, b?.[1])]);
      }
    }
  }
  return out;
}

const who: Table[] = indicatorList.map((ind) => {
  const level = rangeLevels[ind.key];
  const change = newMethod(ind.key);
  const measure: Measure = {
    unit: ind.unit, decimals: ind.decimals, code: ind.code, official: MEANINGS[ind.key].official, kind: ind.kind === 'reported' ? 'country report' : 'estimate', dir: ind.dir,
    count: isCount(ind.key), series: ind.series, women: ind.bySex?.F, men: ind.bySex?.M, range: ind.range, womenRange: ind.rangeBySex?.F, menRange: ind.rangeBySex?.M,
    // A level we only assume is not passed on as a fact.
    level: ind.range && level && level.stated !== 'no' ? level.level : null, levelNote: ind.range ? level?.note : undefined,
    methodFrom: change?.from, methodNote: change?.note, updated: ind.sourceUpdated,
  };
  const retrieved = day(readAt(ind.key));
  return {
    id: ind.key, title: ind.label, text: MEANINGS[ind.key].text, note: [MEANINGS[ind.key].note, MEANINGS[ind.key].limits, surveyNote(ind), listGaps(gaps, ind, nameOf)].filter(Boolean).join(' ') || undefined, topic: ind.group, source: 'who', method: ind.range ? 'ranges' : undefined,
    page: { href: `/watch/explorer/?i=${ind.key}`, label: 'See it on the map' }, columns: MEASURE_COLUMNS, key: ['iso3', 'year', 'sex'],
    measure, api: ind.api, about: whoPage(ind.key), retrieved, rows: once(() => measureRows(ind.key, ind.label, 'who', ind.api, retrieved, measure)),
  };
});

const bank: Table[] = Object.entries(demographics.measures).map(([key, d]) => {
  const measure: Measure = { unit: d.unit, decimals: d.decimals, code: d.code, official: MEANINGS[key].official, kind: 'estimate', count: d.unit === 'people', series: d.series, level: null, updated: demographics.sourceUpdated };
  const api = `https://api.worldbank.org/v2/country/all/indicator/${d.code}?format=json`;
  const retrieved = day(demographics.fetchedAt);
  return {
    id: key, title: MEANINGS[key].title ?? d.label, text: MEANINGS[key].text, note: MEANINGS[key].note, topic: 'People and economy', source: 'bank', columns: MEASURE_COLUMNS, key: ['iso3', 'year', 'sex'],
    measure, api, about: bankPage(d.code), retrieved, rows: once(() => measureRows(key, MEANINGS[key].title ?? d.label, 'bank', api, retrieved, measure)),
  };
});

const readiness: Table = (() => {
  const series = Object.fromEntries(Object.entries(ihr.countries).map(([iso, c]) => [iso, c.total]));
  const measure: Measure = { unit: 'average of 15 areas, 0 to 100', decimals: 0, code: '', official: 'State Party Self-Assessment Annual Report', kind: 'country report', dir: 'better', count: false, series, level: null };
  const retrieved = day(ihr.fetchedAt);
  return {
    ...READINESS, measure, api: ihr.sourceUrl, about: ihr.sourceUrl, retrieved,
    rows: once(() => measureRows('ihr_spar', READINESS.title, 'espar', ihr.sourceUrl, retrieved, measure).map((r) => [r[0], r[1], r[2], r[4], ...r.slice(3)])),
  };
})();

/** Every table that holds one measure in the common columns. */
export const measures: Table[] = [...who, ...bank];

// ---------------------------------------------------------------- The other tables
const byName = (a: string, b: string) => nameOf(a).localeCompare(nameOf(b));

const rows: Record<string, () => Cell[][]> = {
  readiness_capacities: () => Object.entries(ihr.countries).sort(([a], [b]) => byName(a, b)).flatMap(([iso, c]) => Object.entries(ihr.capacities).filter(([code]) => c.caps[code] != null)
    .map(([code, name]) => [iso, nameOf(iso), c.capYear, code, name, c.caps[code], region(iso), ihr.sourceUrl, day(ihr.fetchedAt)])),
  outbreak_signals: () => noticeRows(noticeList(signals.items, signals.wider), day(signals.fetchedAt)),
  rain_capitals: () => rainfall.cities.slice().sort((a, b) => byName(a.iso3, b.iso3)).flatMap((c) => c.days.map(([d, mm]) => [c.iso3, nameOf(c.iso3), c.city, d, mm, d < rainfall.today ? 'past' : 'forecast', region(c.iso3), rainfall.sourceUrl, day(rainfall.fetchedAt)])),
  health_targets: () => countries.flatMap((c) => targets.map((t) => {
    const r = read(t, c.iso3);
    // The status as the pages word it: a reading may say more than its class does, such as "Too low to measure".
    const label = 'label' in r && typeof r.label === 'string' ? r.label : '';
    // Readings with a label know about limits themselves.
    const series = seriesOf(t.key, c.iso3);
    // A reading may leave its figures out where it cannot rate them. The file gives them all the same. (The workforce is a sum of two measures.)
    const [year, value] = r.value != null ? [r.year, r.value] : t.key === 'workforce' ? [] : series.at(-1) ?? [];
    const base = r.base ?? (t.baseYear ? series.find(([y]) => y === t.baseYear)?.[1] : undefined);
    const unknown = !label && leavesOpen(t.key, { status: r.status, value, base });
    return [c.iso3, c.name, t.key, t.label, t.goal, t.source, unknown ? 'Too low to measure' : label || statusLabel[r.status] || r.status, unknown ? 'The rate is so low that we cannot say how far there is to go.' : r.note, year, value, valueIs(t.key, value), base == null ? null : t.baseYear, base, valueIs(t.key, base), unknown || r.need == null ? null : trim(r.need, 3), region(c.iso3), day((t.key === 'workforce' ? ['doctors', 'nurses'] : [t.key]).map(readAt).sort()[0])];
  })),
  // One row for each country and goal. Where nothing is projected the row says why, so that a gap is never taken for a zero.
  outlook_2030: () => countries.flatMap((c) => fitted.map((f) => {
    const x = chances[c.iso3][f.m.key];
    // As on the pages, the chance is never 0 or 100: the method is not that sure of anything. The last column says so.
    const tail = (latest?: number, p = 0.5) => [region(c.iso3), day(readAt(f.m.key)), valueIs(f.m.key, latest), chanceOf(p).is];
    if (!x) {
      const last = seriesOf(f.m.key, c.iso3).at(-1);
      const why = gapOfCell(f.m.key, c.iso3);
      return [c.iso3, c.name, f.m.key, f.label, f.unit, last?.[0], last?.[1], null, null, why === 'free' ? 'yes' : null, null, null, null, null, null, null, gapShort[why], ...tail(last?.[1])];
    }
    const v = (n: number) => trim(n, f.m.decimals + 1);
    const { o, aim } = x;
    // `close`: WHO's range for the latest figure allows both answers.
    const now = 'close' in x && x.close ? 'too close to call' : x.met ? 'yes' : 'no';
    return [c.iso3, c.name, f.m.key, f.label, f.unit, o.base.year, o.base.value, v(aim.value), aim.type === 'max' ? 'at most' : 'at least', now, v(o.middle.at(-1)!), v(o.low80.at(-1)!), v(o.high80.at(-1)!), v(o.low50.at(-1)!), v(o.high50.at(-1)!), chanceOf(x.p).value, 'projected', ...tail(o.base.value, x.p)];
  })),
  // Every saved projection, with WHO's figure for that year as soon as there is one.
  forecasts: () => saved.flatMap((s) => {
    const since = new Map(mark(s, seriesNow(s.goal)).map((k) => [`${k.iso}|${k.year}`, k]));
    const goal = fitted.find((f) => f.m.key === s.goal)?.m.short ?? s.goal;
    return Object.entries(s.rows).flatMap(([iso, r]) => r.mid.map((middle, i): Cell[] => {
      const year = r.from[0] + 1 + i, k = since.get(`${iso}|${year}`), chance = chanceOf(r.p);
      return [s.saved, s.method, s.goal, goal, iso, nameOf(iso), r.from[0], r.from[1], year, middle, r.lo[i], r.hi[i], r.aim, chance.value, k?.value, k ? (k.held ? 'yes' : 'no') : null, chance.is];
    }));
  }),
  projection_settings: () => fitted.flatMap(({ m, model: x }) => x.blends.map((b): Cell[] => [m.key, m.short, x.scale === 'log' ? 'ln(rate)' : 'ln(p/(1-p))', x.years[0], x.last, x.horizon, x.paths.length, b.own, b.africa, b.years, x.widen])),
  latest: () => countries.map((c) => [c.iso3, c.name, region(c.iso3), ...[...measures, readiness].flatMap((t) => { const p = t.measure!.series[c.iso3]?.at(-1); return [p?.[1], p?.[0], ...(MEANINGS[t.id]?.limits ? [valueIs(t.id, p?.[1])] : [])]; })]),
  countries: () => countries.map((c) => {
    const n = (names.countries as Record<string, { iso2: string; fr: string; pt: string; capital: string; capitalNote?: string }>)[c.iso3];
    const people = demo('population', c.iso3);
    return [c.iso3, c.name, n.fr, n.pt, region(c.iso3), n.capital, people?.value, people?.year, n.iso2, c.num, c.aliases.filter((a) => a.replace(/’/g, "'") !== c.name).join('; '), n.capitalNote, c.city, full(`/watch/countries/${c.slug}/`)];
  }),
  measures: () => [...measures, readiness].map((t) => {
    const m = t.measure!;
    const s = summary(t);
    const base = (kind: Kind) => (fileOf(t, kind) ? full(fileOf(t, kind)!) : '');
    return [t.id, t.title, t.text, t.topic, m.unit, m.kind, SOURCES[t.source].short, m.official, m.code, t.about, t.api, s.years[0], s.years[1], s.countries, s.figures, m.women ? 'yes' : 'no', m.level, m.levelNote, m.methodFrom, [m.methodNote, t.note].filter(Boolean).join(' '), m.updated, t.retrieved, base('csv'), base('xlsx'), base('json')];
  }),
  review: () => {
    const LEVEL: Record<string, string> = { flag: 'Flag', note: 'Note', ok: 'Passed' };
    const r = reviewRaw as unknown as { checkedAt: string; checks: { level: string; group: string; title: string; detail: string; items: string[] }[] };
    return r.checks.flatMap((c) => (c.items.length ? c.items : ['']).map((item) => [day(r.checkedAt), LEVEL[c.level] ?? c.level, c.group, c.title, c.detail, item]));
  },
  dictionary: () => [...tables.flatMap((t) => t.columns.map((c, i) => {
    // The columns of latest.csv are the measures themselves, so each takes its facts from its own measure.
    const m = t.measure ?? (t.id === 'latest' ? [...measures, readiness].find((x) => x.id === c.name)?.measure : undefined);
    const src = t.id === 'latest' ? [...measures, readiness].find((x) => [x.id, `${x.id}_year`, `${x.id}_is`].includes(c.name))?.source ?? 'own' : t.source;
    const figure = /^(value|low|high|ihr_spar_average_score)$/.test(c.name) || (t.id === 'latest' && Boolean(m));
    return [`${t.id}.csv`, i + 1, c.name, c.type, c.text, figure ? m?.unit : '', SOURCES[src].short, m && src === 'who' ? m.code : '', figure ? [m?.methodNote, t.note].filter(Boolean).join(' ') : '', /^(low|high)$/.test(c.name) ? m?.level : null];
  })), ...MEASURE_COLUMNS.map((c, i) => ['all.csv', i + 1, c.name, c.type, c.text, '', 'WHO and World Bank', '', '', null]),
  ...JSON_MARKS.map((c) => ['the JSON file of a measure', null, c.name, c.type, c.text, '', 'This site', '', '', null])],
};
const others: Table[] = Object.values(TABLES).map((t) => ({
  ...t,
  columns: t.id === 'latest' ? latestColumns([...measures, readiness].map((x) => ({ id: x.id, title: x.title, unit: x.measure!.unit }))) : t.columns,
  api: { readiness_capacities: ihr.sourceUrl, outbreak_signals: signals.sourceUrl, rain_capitals: rainfall.sourceUrl }[t.id] ?? full('/data/'),
  about: { readiness_capacities: ihr.sourceUrl, outbreak_signals: signals.sourceUrl, rain_capitals: rainfall.sourceUrl }[t.id],
  retrieved: day({ readiness_capacities: ihr.fetchedAt, outbreak_signals: signals.fetchedAt, rain_capitals: rainfall.fetchedAt, countries: demographics.fetchedAt, review: reviewRaw.checkedAt }[t.id] ?? indicatorsFetchedAt),
  rows: once(rows[t.id]),
}));

/** Everything, in the order it is listed on the page. */
export const tables: Table[] = [...who, ...bank, readiness, ...others];
export const tableOf = new Map(tables.map((t) => [t.id, t]));
/** Topics in order, with the colour of the six health families where there is one. */
export const topics = [...families.map((f) => ({ id: f.id as string, short: f.short as string, slot: f.slot as number, blurb: f.blurb as string })), ...SHELVES.map((s) => ({ ...s, slot: 0 }))];

/** Years, countries and number of figures of one measure, for both sexes together. */
export interface Summary { years: [number, number]; countries: number; figures: number; perYear: [number, number][] }
const summaries = new Map<string, Summary>();
export function summary(t: Table): Summary {
  let s = summaries.get(t.id);
  if (!s) {
    const per = new Map<number, number>();
    const lists = Object.values(t.measure!.series).filter((x) => x.length);
    for (const list of lists) for (const [y] of list) per.set(y, (per.get(y) ?? 0) + 1);
    const perYear = [...per].sort((a, b) => a[0] - b[0]);
    s = { years: [perYear[0][0], perYear.at(-1)![0]], countries: lists.length, figures: lists.reduce((n, x) => n + x.length, 0), perYear };
    summaries.set(t.id, s);
  }
  return s;
}

// ---------------------------------------------------------------- Words that go with a table
/** The day of the newest figure in any file, for the date inside the files. */
export const stampOf = (t: { retrieved: string }) => new Date(`${t.retrieved}T00:00:00Z`);
export const kindText = (t: Table): string => {
  const m = t.measure;
  if (!m) return '';
  if (t.id === 'ihr_spar') return 'Scores that governments gave themselves.';
  return m.kind === 'estimate' ? 'Estimates, worked out from surveys, records and models. They are not counts.' : 'Numbers that countries reported themselves.';
};
/**
 * The credit line to print beside the figures, without the last part: the day the reader took them.
 * WHO asks for its name, the title, the year, the day of access and thanks to the countries.
 */
export function credit(t: Table): string {
  const read = `accessed ${fmtDate(t.retrieved)}`;
  const page = full(`/data/?m=${t.id}`);
  const ours = `Table: ${site.name}, ${page}`;
  const year = (t.measure?.updated ?? t.retrieved).slice(0, 4);
  switch (t.source) {
    case 'who': return `WHO, ${t.measure!.official}, ${year}, ${read}. Underlying data provided by the countries shown. ${ours}`;
    case 'espar': return `WHO, State Party Self-Assessment Annual Report, ${ihr.latestYear}, ${read}. Scores provided by the countries shown. ${ours}`;
    case 'news': return `WHO, Disease Outbreak News, ${signals.sourceUrl}, ${read}. ${ours}`;
    case 'bank': return `World Bank, World Development Indicators, ${t.measure!.official}, CC BY 4.0, ${read}. ${ours}`;
    case 'rain': return `Weather data by Open-Meteo.com, CC BY 4.0, ${read}. ${ours}`;
    case 'mixed': return creditAll(page);
    default: return `${site.name}, ${t.title}, ${year}, CC BY 4.0${t.basis ? `, ${t.basis}` : ''}. ${page}`;
  }
}

/** The credit for a file that holds many measures. */
export function creditAll(page = full('/data/')): string {
  return `WHO, Global Health Observatory, and World Bank, World Development Indicators, accessed ${fmtDate(newest())}. Underlying data provided by the countries shown. Table: ${site.name}, ${page}`;
}

// ---------------------------------------------------------------- Files
export type Kind = 'csv' | 'xlsx' | 'json';
/** Where a table's file is, or nothing when there is none of that kind. */
export function fileOf(t: Table, kind: Kind): string | undefined {
  if (kind === 'json' && t.id === 'outbreak_signals') return '/data/outbreaks.json';
  return `/data/${t.id}.${kind}`;
}
const kept = new Map<string, string | Buffer>();
const keep = <T extends string | Buffer>(id: string, make: () => T): T => {
  if (!kept.has(id)) kept.set(id, make());
  return kept.get(id) as T;
};
export const csvOf = (t: Table): string => keep(`${t.id}.csv`, () => toCsv(t.columns.map((c) => c.name), t.rows()));

const FORMATS = ['whole', 'one', 'two'] as const;
const numberFormat = (decimals: number) => FORMATS[Math.min(2, decimals)];
/**
 * A cell with a figure. The cell holds the whole number, so sorting and charts still work. What it shows is a matter of format:
 * a small figure keeps its decimals (0.12, not 0), and one that is only a limit has its sign, as in "<100".
 */
const shown = (v: number | null | undefined, decimals: number, sign: Sign): XCell => {
  if (v == null) return null;
  const d = sign ? decimals : places(v, decimals);
  return sign || d !== decimals ? { value: v, format: `${sign}${numberFormat(d)}` } : v;
};
const figure = (key: string, v: number | null | undefined, decimals: number): XCell => shown(v, decimals, valueSign(key, v));
const end = (key: string, v: number | null | undefined, decimals: number): XCell => shown(v, decimals, endSign(key, v));
const author = site.name;

/** The page of text at the end of every workbook. */
function aboutSheet(title: string, lines: [string, XCell][]): Sheet {
  return { name: 'About', plain: true, columns: [{ title: '', width: 22, format: 'label' }, { title: '', width: 92, format: 'wrap' }], rows: [[{ value: title, format: 'title' }], [], ...lines.map(([a, b]) => [a, b] as XCell[])], print: { title, foot: author } };
}
const EMPTY = 'An empty cell means there is no figure. It never means zero.';
const LIMIT = 'A cell that shows <100 or ≤0.1 is only a limit. WHO does not say how far below it the true figure is. The cell holds the plain number, so leave it out of sums and averages.';
function aboutLines(t: Table): [string, XCell][] {
  const m = t.measure;
  const s = m && summary(t);
  const src = SOURCES[t.source];
  const out: [string, XCell][] = [['What it is', t.text]];
  if (m && s) {
    out.push(['Unit', m.unit], ['Kind of figure', kindText(t)], ['Covers', `${s.years[0]} to ${s.years[1]}, ${s.countries} of ${countries.length} countries`]);
    if (m.range) out.push(['Range', `The columns low and high hold the range WHO publishes around each figure.${m.level ? ` It is a ${m.level}% range: the true figure should be inside it ${m.level} times in 100.` : ' We could not find in WHO’s documents how sure it is meant to be.'}${m.levelNote ? ` ${m.levelNote}` : ''}`]);
    else if (t.source === 'who') out.push(['Range', 'We have no range for this measure. That does not make the figures exact.']);
  }
  out.push(['Empty cells', EMPTY]);
  if (MEANINGS[t.id]?.limits) out.push(['Signs', t.id === 'art_coverage' ? LIMIT.replace('<100 or ≤0.1', '>98').replace('below', 'above') : LIMIT]);
  if (m?.methodFrom) out.push(['Compare with care', `The figures from ${m.methodFrom} on were worked out with a new method. Do not compare them with earlier years. ${m.methodNote ?? ''}`.trim()]);
  if (t.note) out.push(['Good to know', t.note]);
  if (!m) for (const c of t.columns.slice(0, 30)) out.push([c.name, c.text]);
  if (t.source === 'own') { if (t.from) out.push(['Rests on', t.from.map((x) => x.title).join(' and ')]); } else out.push(['Source', { text: m ? `${src.name}: ${m.official}${m.code ? ` (${m.code})` : ''}` : src.name, href: t.about ?? src.home }]);
  if (m?.updated) out.push(['Changed by the source', fmtDate(m.updated)]);
  out.push(['Read on', fmtDate(t.retrieved)], ['Terms of use', { text: src.terms, href: src.termsUrl }], ['Credit to give', credit(t)], ['Newest version', { text: full(`/data/?m=${t.id}`), href: full(`/data/?m=${t.id}`) }], ['Corrections', { text: full('/corrections/'), href: full('/corrections/') }]);
  return out;
}

export const xlsxOf = (t: Table): Buffer => keep(`${t.id}.xlsx`, () => {
  const about = { title: t.title, author, when: stampOf(t) };
  const foot = `${SOURCES[t.source].name}. Read on ${fmtDate(t.retrieved)}. ${full('/data/')}`;
  const m = t.measure;
  if (m) {
    const fmt = numberFormat(m.decimals);
    const years = summary(t).perYear.map(([y]) => y);
    const wide = countries.map((c) => {
      const got = new Map(m.series[c.iso3] ?? []);
      return [c.name, c.iso3, region(c.iso3), ...years.map((y) => figure(t.id, got.get(y), m.decimals))];
    });
    const at = (name: string) => t.columns.findIndex((c) => c.name === name);
    const signs = Boolean(MEANINGS[t.id]?.limits);
    const pick = t.id === 'ihr_spar' ? [1, 0, at('region'), 2, 3] : [1, 0, at('region'), 2, 3, 4, at('low'), at('high'), ...(signs ? [at('value_is')] : [])];
    const value = at('value');
    const ends = [at('low'), at('high')];
    const long = t.rows().map((r) => pick.map((i): XCell => (i === value ? figure(t.id, r[i] as number, m.decimals) : ends.includes(i) && i >= 0 ? end(t.id, r[i] as number | null, m.decimals) : r[i])));
    const cols: Sheet['columns'] = t.id === 'ihr_spar'
      ? [{ title: 'Country', width: 30 }, { title: 'Code', width: 7 }, { title: 'Region', width: 16 }, { title: 'Year', width: 7, format: 'year' }, { title: 'Score', width: 10, format: fmt }]
      : [{ title: 'Country', width: 30 }, { title: 'Code', width: 7 }, { title: 'Region', width: 16 }, { title: 'Year', width: 7, format: 'year' }, { title: 'Sex', width: 8 }, { title: 'Figure', width: 14, format: fmt }, { title: 'Low', width: 14, format: fmt }, { title: 'High', width: 14, format: fmt }, ...(signs ? [{ title: 'Figure is', width: 14 }] : [])];
    return xlsx([
      { name: 'By year', freeze: 1, columns: [{ title: 'Country', width: 30 }, { title: 'Code', width: 7 }, { title: 'Region', width: 16 }, ...years.map((y) => ({ title: String(y), width: Math.max(8, m.count ? 12 : 8), format: fmt }))], rows: wide, print: { title: `${t.title}: ${m.unit}`, foot } },
      { name: 'All rows', freeze: 1, filter: true, columns: cols, rows: long, print: { title: `${t.title}: ${m.unit}`, foot } },
      aboutSheet(t.title, aboutLines(t)),
    ], about);
  }
  if (t.id === 'latest') {
    const all = [...measures, readiness];
    const head = [{ title: 'Country', width: 30 }, { title: 'Code', width: 7 }, { title: 'Region', width: 16 }];
    const point = (iso: string, x: Table) => x.measure!.series[iso]?.at(-1);
    return xlsx([
      { name: 'Figures', freeze: 1, tall: true, columns: [...head, ...all.map((x) => ({ title: `${x.title} (${x.measure!.unit})`, width: 19, format: numberFormat(x.measure!.decimals) }))], rows: countries.map((c) => [c.name, c.iso3, region(c.iso3), ...all.map((x) => figure(x.id, point(c.iso3, x)?.[1], x.measure!.decimals))]), print: { title: t.title, foot } },
      { name: 'Years', freeze: 1, tall: true, columns: [...head, ...all.map((x) => ({ title: x.title, width: 19 }))], rows: countries.map((c) => [c.name, c.iso3, region(c.iso3), ...all.map((x) => point(c.iso3, x)?.[0])]), print: { title: `${t.title}: the year of each figure`, foot } },
      aboutSheet(t.title, [['What it is', t.text], ['Sheet “Figures”', 'The newest figure of each measure.'], ['Sheet “Years”', 'The year each of those figures is for.'], ['Good to know', 'Two figures in one row can be from different years. The sheet “Years” says which.'], ['Empty cells', EMPTY], ['Signs', LIMIT], ...aboutLines(t).slice(-5)]),
    ], about);
  }
  // Any other table: one sheet as in the CSV file, with columns as wide as their contents need.
  const data = t.rows();
  const width = (i: number) => Math.min(60, Math.max(t.columns[i].name.length + 2, ...data.slice(0, 400).map((r) => String(r[i] ?? '').length + 1)));
  return xlsx([
    { name: 'Table', freeze: 1, filter: true, columns: t.columns.map((c, i) => ({ title: c.name, width: width(i), format: c.type === 'date' ? 'date' : 'text' })), rows: data.map((r) => r.map((v, i) => (typeof v === 'string' && /_?(url|page|csv|excel|json)$/.test(t.columns[i].name) && /^https:/.test(v) ? { text: v, href: v } : v))), print: { title: t.title, foot } },
    aboutSheet(t.title, aboutLines(t)),
  ], about);
});

/** A table as JSON: what it is, what its columns mean, and one object per row. */
export const recordsOf = (t: Table): string => keep(`${t.id}.json`, () => {
  const head = t.columns.map((c) => c.name);
  return JSON.stringify({
    name: t.id, title: t.title, about: t.text, note: t.note, source: SOURCES[t.source].name, source_url: t.api, terms: SOURCES[t.source].termsUrl, retrieved: t.retrieved,
    columns: t.id === 'latest' ? undefined : Object.fromEntries(t.columns.map((c) => [c.name, c.text])),
    rows: t.rows().map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] === '' ? null : r[i] ?? null]))),
  });
});
/** A World Bank measure as JSON, in the same shape as WHO's measures at /data/<measure>.json. */
export const bankJson = (t: Table): string => keep(`${t.id}.json`, () => {
  const m = t.measure!;
  return JSON.stringify({ key: t.id, code: m.code, label: t.title, unit: m.unit, group: t.topic, kind: m.kind, decimals: m.decimals, sex: false, fetchedAt: demographics.fetchedAt, sourceUpdated: m.updated, source: SOURCES.bank.name, series: m.series });
});

const withNames = (list: string[]) => list.map((iso) => ({ iso3: iso, name: nameOf(iso) }));
/** WHO's notices for programs: the same list as the feed at /outbreaks.xml. */
export const outbreaksJson = (): string => keep('outbreaks.json', () => JSON.stringify({
  title: 'WHO outbreak notices that name an African country',
  about: 'Picked out by software from WHO’s Disease Outbreak News of the last two years. scope says how: country (named in WHO’s title), region (about the African Region as a whole) or wider (about other places, with African countries named in the text). declared_over lists countries where WHO’s summary says that the outbreak is over. total is WHO’s running total of confirmed cases, where its summary gives one. Titles and links are WHO’s.',
  note: TABLES.outbreak_signals.note, source: SOURCES.news.name, source_url: signals.sourceUrl, terms: SOURCES.news.termsUrl, retrieved: day(signals.fetchedAt), feed: full('/outbreaks.xml'),
  notices: noticeList(signals.items, signals.wider).map(({ over, total, ...n }) => ({
    ...n, countries: withNames(n.countries), declared_over: withNames(over),
    total: total ? { until: total.at, confirmed_cases: total.cases, deaths_among_confirmed: total.deaths, country: total.of ? withNames([total.of])[0] : null } : null,
  })),
}, null, 1) + '\n');
/** The text of a table's JSON file, whichever route makes it. */
export async function jsonOf(t: Table): Promise<string> {
  const from = async (get: unknown) => ((await (get as (c: unknown) => Response | Promise<Response>)({ params: { key: t.id }, site: new URL(import.meta.env.SITE) })) as Response).text();
  if (t.source === 'who') return from(whoJson);
  if (t.id === 'population') return from(populationJson);
  if (t.id === 'review') return from(reviewJson);
  if (t.id === 'outbreak_signals') return outbreaksJson();
  return t.source === 'bank' ? bankJson(t) : recordsOf(t);
}

// ---------------------------------------------------------------- One country
export const countryRows = (iso: string): Cell[][] => measures.flatMap((t) => t.rows().filter((r) => r[0] === iso)).concat(readinessCommon().filter((r) => r[0] === iso));
export const countryCsv = (c: Country): string => keep(`country/${c.iso3}.csv`, () => toCsv(MEASURE_COLUMNS.map((x) => x.name), countryRows(c.iso3)));
export const countryXlsx = (c: Country): Buffer => keep(`country/${c.iso3}.xlsx`, () => {
  const all = [...measures, readiness].filter((t) => t.measure!.series[c.iso3]?.length);
  const years = [...new Set(all.flatMap((t) => t.measure!.series[c.iso3].map(([y]) => y)))].sort((a, b) => a - b);
  const retrieved = all.map((t) => t.retrieved).sort().at(-1)!;
  const foot = `WHO and World Bank. Read on ${fmtDate(retrieved)}. ${full('/data/')}`;
  const styled = (v: number | undefined | null, d: number, sign: Sign = ''): XCell => (v == null ? null : { value: v, format: `${sign}${numberFormat(sign ? d : places(v, d))}` });
  return xlsx([
    {
      name: 'Newest figures', freeze: 1, columns: [{ title: 'Measure', width: 40 }, { title: 'Figure', width: 14, format: 'one' }, { title: 'Unit', width: 44 }, { title: 'Year', width: 7, format: 'year' }, { title: 'Low', width: 12, format: 'one' }, { title: 'High', width: 12, format: 'one' }, { title: 'Kind', width: 15 }, { title: 'Source', width: 12 }, { title: 'Topic', width: 34 }],
      rows: all.map((t) => {
        const m = t.measure!;
        const [y, v] = m.series[c.iso3].at(-1)!;
        const b = m.range?.[c.iso3]?.find(([x]) => x === y);
        return [t.title, styled(v, m.decimals, valueSign(t.id, v)), m.unit, y, styled(b?.[1], m.decimals, endSign(t.id, b?.[1])), styled(b?.[2], m.decimals, endSign(t.id, b?.[2])), m.kind, SOURCES[t.source].short, t.topic];
      }),
      print: { title: `${c.name}: newest figures`, foot },
    },
    { name: 'By year', freeze: 1, columns: [{ title: 'Measure', width: 40 }, { title: 'Unit', width: 34 }, ...years.map((y) => ({ title: String(y), width: 11, format: 'one' as Format }))], rows: all.map((t) => { const got = new Map(t.measure!.series[c.iso3]); return [t.title, t.measure!.unit, ...years.map((y) => styled(got.get(y), t.measure!.decimals, valueSign(t.id, got.get(y))))]; }), print: { title: `${c.name}: every year`, foot } },
    { name: 'All rows', freeze: 1, filter: true, columns: [{ title: 'Measure', width: 40 }, { title: 'Year', width: 7, format: 'year' }, { title: 'Sex', width: 8 }, { title: 'Figure', width: 14, format: 'two' }, { title: 'Low', width: 12, format: 'two' }, { title: 'High', width: 12, format: 'two' }, { title: 'Unit', width: 44 }, { title: 'Kind', width: 15 }, { title: 'Source', width: 12 }, { title: 'Figure is', width: 14 }], rows: countryRows(c.iso3).map((r) => { const key = String(r[16]); return [r[5], r[2], r[3], figure(key, r[4] as number, 2), end(key, r[10] as number | null, 2), end(key, r[11] as number | null, 2), r[6], r[9], r[17], r[18]]; }), print: { title: c.name, foot } },
    aboutSheet(`${c.name}: all measures`, [
      ['What it is', `Every measure on this site that has a figure for ${c.name}: ${all.length} measures, ${years[0]} to ${years.at(-1)}.`],
      ['Empty cells', EMPTY], ['Signs', LIMIT], ['Low and high', 'The range WHO publishes around its estimate, where it gives one.'],
      ['Compare with care', measures.filter((t) => t.measure!.methodFrom).map((t) => `${t.title}: the figures from ${t.measure!.methodFrom} on were worked out with a new method. Do not compare them with earlier years.`).join(' ')],
      ['Sources', { text: SOURCES.who.name, href: SOURCES.who.home }], ['', { text: SOURCES.bank.name, href: SOURCES.bank.home }], ['Read on', fmtDate(retrieved)],
      ['Terms of use', { text: `WHO figures: ${SOURCES.who.terms}`, href: SOURCES.who.termsUrl }], ['', { text: `World Bank figures: ${SOURCES.bank.terms}`, href: SOURCES.bank.termsUrl }],
      ['Credit to give', credit(tableOf.get('latest')!)], ['What each measure means', { text: full('/data/measures.xlsx'), href: full('/data/measures.xlsx') }], ['Newest version', { text: full('/data/'), href: full('/data/') }],
    ]),
  ], { title: `${c.name}: health figures`, author, when: new Date(`${retrieved}T00:00:00Z`) });
});

// ---------------------------------------------------------------- Everything at once
/** The readiness score in the common columns, so that it can stand beside the other measures. */
const readinessCommon = once(() => measureRows('ihr_spar', READINESS.title, 'espar', ihr.sourceUrl, readiness.retrieved, readiness.measure!));
/** Every measure, every country, every year, in the common columns. */
export const allRows = once((): Cell[][] => [...measures.flatMap((t) => t.rows()), ...readinessCommon()]);
export const allCsv = (): string => keep('all.csv', () => toCsv(MEASURE_COLUMNS.map((c) => c.name), allRows()));
export const newest = (): string => tables.map((t) => t.retrieved).sort().at(-1)!;

/** What a program or a search engine is told about a table. */
export async function factsOf(t: Table): Promise<TableFacts> {
  const m = t.measure;
  const s = m && summary(t);
  const at = (kind: Kind, body: string | Buffer) => ({ url: full(fileOf(t, kind)!), bytes: bytesOf(body) });
  return {
    id: t.id, title: t.title, text: t.text, note: [t.note, m?.methodNote].filter(Boolean).join(' ') || undefined, topic: t.topic, source: t.source, official: m?.official, unit: m?.unit, kind: m?.kind,
    years: s?.years, countries: s?.countries, api: t.api, about: t.about, columns: t.columns, key: t.key, rows: t.rows().length, updated: m?.updated, retrieved: t.retrieved,
    from: t.from, csv: at('csv', csvOf(t)), xlsx: at('xlsx', xlsxOf(t)), json: at('json', await jsonOf(t)),
  };
}
const everything = (): TableFacts => ({
  id: 'all', title: 'Every measure in one table', text: 'Every measure, country and year in one long table.', topic: 'Targets and lists', source: 'mixed', api: SOURCES.who.home, columns: MEASURE_COLUMNS, key: ['measure', 'iso3', 'year', 'sex'],
  rows: allRows().length, retrieved: newest(), csv: { url: full('/data/all.csv'), bytes: bytesOf(allCsv()) },
});
export const packageFacts = (): PackageFacts => ({
  name: 'african-health-figures', title: `Health figures for ${countries.length} African countries`,
  text: `Open data on health in ${countries.length} African countries: ${who.length} measures from WHO, ${bank.length} on people and the economy from the World Bank, readiness scores, health targets, outbreak notices and rain. Refreshed twice a day.`,
  home: full('/data/'), publisher: site.name, date: newest(),
});
export const allFacts = () => Promise.all(tables.map(factsOf));
/** The description for the files beside it on the website. */
export const packageJson = async (): Promise<string> => `${JSON.stringify(datapackage([everything(), ...(await allFacts())], packageFacts()), null, 1)}\n`;
/** The description for the files inside all.zip. */
export const packedJson = async (): Promise<string> => `${JSON.stringify(datapackage([everything(), ...(await Promise.all(PACKED.map((id) => factsOf(tableOf.get(id)!))))], packageFacts()), null, 1)}\n`;

// ---------------------------------------------------------------- What the page shows about one table
/** How many years older than the newest figure of a measure a country's own newest may be to be on the small map. */
export const MAP_YEARS = 3;
export async function cardOf(t: Table): Promise<Card> {
  const m = t.measure;
  // A table with a column for every measure is shown by its first few.
  const cols = t.columns.length > 40 ? t.columns.slice(0, 13) : t.columns;
  const link = async (kind: Kind) => ({ href: u(fileOf(t, kind)!), full: full(fileOf(t, kind)!), size: size(bytesOf(kind === 'csv' ? csvOf(t) : kind === 'xlsx' ? xlsxOf(t) : await jsonOf(t))) });
  const base = {
    id: t.id, title: t.title, text: t.text, note: [t.note, m?.methodNote].filter(Boolean).join(' ') || undefined, topic: t.topic, slot: topics.find((x) => x.id === t.topic)!.slot,
    short: SOURCES[t.source].short, source: t.from ? `Put together by us from: ${t.from.map((x) => x.title).join(' and ')}` : SOURCES[t.source].name, official: m?.official, code: m?.code || undefined, about: t.about,
    rows: t.rows().length, updated: m?.updated, retrieved: t.retrieved, files: { csv: await link('csv'), xlsx: await link('xlsx'), json: await link('json') },
    page: t.page && { href: u(t.page.href), label: t.page.label }, head: cols.map((c) => c.name), more: t.columns.length - cols.length || undefined, first: t.rows().slice(0, 5).map((r) => cols.map((_, i) => r[i] ?? null)),
    credit: credit(t), terms: { label: SOURCES[t.source].terms, href: SOURCES[t.source].termsUrl },
  };
  if (!m) return { ...base, columns: cols.map(({ name, text }) => ({ name, text })), assume: t.method ?? '' };
  const s = summary(t);
  const per = m.count && t.id !== 'population' ? 100_000 : undefined;
  const from = s.years[1] - MAP_YEARS;
  const people = demographics.measures.population.series;
  const newest: Newest[] = countries.flatMap(({ iso3 }): Newest[] => {
    const p = m.series[iso3]?.at(-1);
    if (!p) return [];
    const b = m.range?.[iso3]?.find(([y]) => y === p[0]);
    return [b ? [iso3, p[0], p[1], b[1], b[2]] : [iso3, p[0], p[1]]];
  });
  const values = newest.filter(([, y]) => y >= from).flatMap(([iso, y, v]): [string, number][] => {
    if (!per) return [[iso, v]];
    const n = people[iso]?.find(([x]) => x === y)?.[1];
    return n ? [[iso, +((v / n) * per).toPrecision(4)]] : [];
  });
  return {
    ...base,
    m: {
      unit: m.unit, decimals: m.decimals, kind: kindText(t), years: s.years, countries: s.countries, perYear: s.perYear, bySex: Boolean(m.women), range: Boolean(m.range), level: m.level, methodFrom: m.methodFrom, methodNote: m.methodNote,
      newest, map: { ramp: m.dir === 'worse' ? 'burden' : m.dir === 'better' ? 'cover' : 'plain', per, values, from: Math.max(from, Math.min(...newest.filter(([, y]) => y >= from).map(([, y]) => y))) },
    },
    assume: t.method ?? 'measure',
  };
}
/**
 * Every word a table can be found by, once each: its names, our own list, the words the site's search box knows (French, Portuguese,
 * Kiswahili and Arabic among them) and, for WHO's notices, the diseases they are about.
 */
export function searchText(t: Table): string {
  const said = [t.title, MEANINGS[t.id]?.words ?? TABLE_WORDS[t.id], measureWords[t.id], topicWords[topicFor(t.id)?.slug ?? '']?.split('|')[0], t.measure?.official, t.measure?.code, t.id.replaceAll('_', ' '), t.topic, ...(t.id === 'outbreak_signals' ? signals.items.map((s) => s.disease) : [])];
  return [...new Set(norm(said.filter(Boolean).join(' ')).split(/[\s|()',;:%]+/).filter((w) => /[\p{L}\p{N}]/u.test(w)))].join(' ');
}
/** Every name of a country: ours, and those in the languages of the continent. The two Congos need a few more to be told apart. */
const CONGOS: Record<string, string[]> = { COD: ['DR Congo', 'RD Congo', 'RDC', 'Zaire'], COG: ['Congo Republic'] };
export const placeText = (c: Country): string => {
  const n = (names.countries as Record<string, { fr: string; pt: string }>)[c.iso3];
  return countryText({ ...c, aliases: otherNames(c.num, [...c.aliases, n.fr, n.pt, ...(CONGOS[c.iso3] ?? [])]) });
};
/** Each country's newest figures in the order of `tables`, for answering "malaria zambia" in the search box. */
export const newestMatrix = (): string => {
  const all = [...measures, readiness];
  return JSON.stringify({ measures: all.map((t) => t.id), figures: Object.fromEntries(countries.map((c) => [c.iso3, all.map((t) => t.measure!.series[c.iso3]?.at(-1) ?? 0)])) });
};

/** What is in all.zip, in the order it is listed there. */
export const PACKED = ['latest', 'countries', 'measures', 'dictionary', 'readiness_capacities', 'health_targets', 'outlook_2030', 'outbreak_signals', 'rain_capitals'];
export function readMe(): string {
  const line = (a: string, b: string) => `${a.padEnd(26)}${b}`;
  return [
    `Health figures for ${countries.length} African countries`, `From the ${site.name}, ${full('/data/')}`, `Read from the sources on ${fmtDate(newest())}`, '',
    'WHAT IS IN HERE', '', line('all.csv', `Every measure, country and year in one table: ${fmtNum(allRows().length)} rows`), ...PACKED.map((id) => line(`${id}.csv`, tableOf.get(id)!.title)), line('datapackage.json', 'The same list for programs (Frictionless Data Package)'), '',
    'OPENING THE FILES', '', 'Excel set to French or Portuguese expects 2,5 for two and a half. It takes the 2.5 in a CSV file for text, and leaves it out of sums.', `Take the Excel files from ${full('/data/')} instead.`, 'For all.csv, use Data, From Text/CSV, the comma, and Transform Data. Then choose the columns value, low and high and Change Type,', 'Using Locale, Decimal Number, English.', '',
    'READING THE FIGURES', '', 'A year without a figure has no row. It never means zero.', 'Keep only the rows where sex is "both", unless you want to compare women and men.', 'Most figures are estimates. The columns low and high give WHO’s range where there is one.', 'Where value_is says "less than", "this or less" or "more than", the figure is only a limit. WHO gives no exact one.', '',
    'CREDIT TO GIVE', '', `${creditAll()}. Add the day you downloaded it.`, '',
    'TERMS OF USE', '', ...termsText().map((x) => `${x.who}: ${x.text}`), '',
    'NAMES OF COUNTRIES', '', 'The French and Portuguese names come from Unicode CLDR 48. Its licence asks us to give you this notice with them:', '', ...namesLicence.trim().split('\n'), '',
  ].join('\r\n');
}
/** Who owns what, and what that allows. The page and the files use the same sentences. */
export function termsText(): { who: string; text: string; url: string }[] {
  return [
    { who: 'WHO figures', url: SOURCES.who.termsUrl, text: 'They belong to WHO. Its terms let you copy, share and use them in your own work for public health, free of charge. Give credit to WHO and to the countries that provided the data. You may not sell them, use them to promote a business or a product, or suggest that WHO supports you. You need WHO’s written permission to change them beyond fitting them to your layout.' },
    { who: 'WHO outbreak notices', url: SOURCES.news.termsUrl, text: 'The notices and their titles belong to WHO. Its copyright notice lets you use extracts for teaching, research and other non-commercial purposes, if you name WHO and give the address of the notice. Each row has it.' },
    { who: 'World Bank figures', url: SOURCES.bank.termsUrl, text: 'CC BY 4.0: use them for any purpose, with credit to the World Bank.' },
    { who: 'Rain', url: SOURCES.rain.termsUrl, text: 'Weather data by Open-Meteo.com, CC BY 4.0: use them for any purpose, with credit and a link.' },
    { who: 'Names in French and Portuguese', url: full('/data/names-licence.txt'), text: `Unicode CLDR 48. ${names.names.copyright} Free to use, if this notice goes with them.` },
    { who: 'Our own work', url: SOURCES.own.termsUrl, text: 'Projections, target readings, column descriptions and text are ours, under CC BY 4.0: use them for any purpose, with credit. WHO figures inside them stay under WHO’s terms.' },
  ];
}
export async function allZip(): Promise<Buffer> {
  const description = await packedJson();
  return keep('all.zip', () => zip([
    { name: 'READ-ME.txt', data: `\uFEFF${readMe()}` },
    { name: 'all.csv', data: allCsv() },
    ...PACKED.map((id) => ({ name: `${id}.csv`, data: csvOf(tableOf.get(id)!) })),
    { name: 'datapackage.json', data: description },
  ], new Date(`${newest()}T00:00:00Z`)));
}

/** "84 KB", "1.6 MB": printed beside every link, because data cost money. */
export const size = (bytes: number): string => (bytes >= 999_500 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`);
export const bytesOf = (x: string | Buffer): number => (typeof x === 'string' ? Buffer.byteLength(x) : x.length);
export { seriesOf };
export type { Column };
