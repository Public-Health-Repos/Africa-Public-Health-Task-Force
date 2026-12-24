/**
 * Every table people can take away from this site, in one list.
 *
 * The CSV, Excel and JSON files, the page at /data/, dictionary.csv, datapackage.json and the description
 * for search engines are all made from `tables`, so a new measure turns up in all of them by itself.
 * What the tables and columns mean, in words, is in dictionary.ts. The figures are the publisher's own,
 * to the last digit (`published` in src/lib/data.ts). The pages round the same figures once, to print them.
 */
import { sayCautions, surveyNote } from './projected.ts';
import { listGaps } from './secondview.ts';
import names from '../data/country-names.json';
import namesLicence from '../data/unicode-licence.txt?raw';
import reviewRaw from '../data/generated/review.json';
import { site } from '../site';
import {
  countries, byIso, indicatorList, published, indicatorsFetchedAt, readAt, families, demographics, ihr, signals, rainfall, newMethod, isCount, seriesOf, demo, type Country, gaps,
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
import { fmtDate, fmtNum, listed } from './format';
import { countryText, norm } from './match.ts';
import { otherNames } from './findindex.ts';
import { topicFor } from './topics';
import { countryWords, measureWords, topicWords } from '../data/otherwords.ts';
import { noticeList, noticeRows } from './feed.ts';
import { bare, signed } from './atmost.ts';
import type { Remarks, Signs } from './figures.ts';
import { fileKind, NOT_RATED, ORIGIN, type FileKind } from './conditions.ts';
import { chanceOf, inWords, leavesOpen, places, trim, type Sign } from './signs.ts';
import { changed, changedAll } from './changed.ts';
import { citeMeasure } from './credit.ts';
import { datapackage, type TableFacts, type PackageFacts } from './describe.ts';
import { GET as whoJson } from '../pages/data/[key].json';
import { GET as populationJson } from '../pages/data/population.json';
import { GET as reviewJson } from '../pages/data/review.json';
import { u } from './paths';
import type { Card, Newest } from './datacard.ts';
import {
  FILE_CHANGES, JSON_MARKS, MADE_BY, MADE_SCORES, MEANINGS, MEASURE_COLUMNS, PARTNERS, READINESS, SHELVES, SOURCES, TABLES, TABLE_WORDS, WOMEN_ONLY, bankPage, latestColumns, sourceLine, termsOf, whoPage, type Column, type SourceId, type TableText,
} from './dictionary.ts';

type Series = Record<string, [number, number][]>;
/** What is known about one measure, whoever publishes it. */
export interface Measure {
  unit: string;
  decimals: number;
  /** The publisher's code. */
  code: string;
  official: string;
  /** Who works out the figures together with WHO: "UNAIDS". */
  partner?: string;
  kind: FileKind;
  /** Which way is better. Not set where a high figure is neither good nor bad. */
  dir?: 'worse' | 'better';
  /** A number of people or cases, not a rate. */
  count: boolean;
  /** The figures for everyone the measure is about, and what stands in the column `sex` beside them: "female" where the source has rows for women alone. */
  series: Series;
  sex: 'both' | 'female';
  women?: Series;
  men?: Series;
  range?: Record<string, [number, number, number][]>;
  /** The ranges for women and for men. */
  womenRange?: Record<string, [number, number, number][]>;
  menRange?: Record<string, [number, number, number][]>;
  /** The signs that WHO prints in front of its numbers, and its remarks, row by row. */
  signs?: Signs;
  womenSigns?: Signs;
  menSigns?: Signs;
  remarks?: Remarks;
  womenRemarks?: Remarks;
  menRemarks?: Remarks;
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
/** What we changed between the publisher's data and a table. Undefined for our own work. */
export const whatWeChanged = (t: { id: string; source: SourceId }): string | undefined => changed(t.id, t.source, ihr.corrected) || undefined;
/** The same for all files together, sentence by sentence. */
export const allChanges = (): string[] => changedAll(ihr.corrected);
/** A full address, for files that are opened far from this site. */
export const full = (path: string): string => new URL(u(path), import.meta.env.SITE).href;
const region = (iso: string) => `${byIso.get(iso)!.region} Africa`;
const nameOf = (iso: string) => byIso.get(iso)!.name;
/** The signs of one row: in front of the figure, of the low end and of the high end of its range. */
const signsAt = (signs: Signs | undefined, iso: string, year?: number): [Sign, Sign, Sign] => { const [, a = '', b = '', c = ''] = signs?.[iso]?.find(([y]) => y === year) ?? [0]; return [a, b, c] as [Sign, Sign, Sign]; };
/** WHO's remark on one row, in its words. */
const remarkOf = (remarks?: Remarks) => {
  const of = new Map((remarks ?? []).flatMap(([text, by]) => Object.entries(by).flatMap(([iso, years]) => years.map((y): [string, string] => [`${iso} ${y}`, text]))));
  return (iso: string, year: number): string | null => of.get(`${iso} ${year}`) ?? null;
};
/** WHO says of some figures itself that they are a projection: "The most recent national survey was conducted in 2018. This is a projection." */
const kindOf = (m: Measure, remark: string | null): string => (/\bprojection\b/i.test(remark ?? '') ? 'projection' : m.kind);
/** Rows are asked for by several files each, and made once. */
const once = <T,>(make: () => T) => {
  let kept: T | undefined;
  return () => (kept ??= make());
};

// ---------------------------------------------------------------- Measures
/** The rows of one measure in the common columns: both sexes first, then women, then men. */
function measureRows(id: string, title: string, source: SourceId, api: string, retrieved: string, m: Measure): Cell[][] {
  const out: Cell[][] = [];
  const code = source === 'bank' ? '' : m.code;
  for (const [sex, series, range, signs, remarks] of [[m.sex, m.series, m.range, m.signs, m.remarks], ['female', m.women, m.womenRange, m.womenSigns, m.womenRemarks], ['male', m.men, m.menRange, m.menSigns, m.menRemarks]] as const) {
    if (!series) continue;
    const said = remarkOf(remarks);
    // By name, as a person looks for a country, whatever order the source uses.
    for (const { iso3: iso } of countries) {
      const points = series[iso];
      if (!points) continue;
      const bounds = new Map((range?.[iso] ?? []).map(([y, low, high]) => [y, [low, high]]));
      for (const [year, value] of points) {
        const b = bounds.get(year), remark = said(iso, year);
        out.push([iso, nameOf(iso), year, sex, value, title, m.unit, code, region(iso), kindOf(m, remark), b?.[0], b?.[1], b ? m.level : null, m.methodFrom, api, retrieved, id, SOURCES[source].short, ...signsAt(signs, iso, year).map(inWords), remark]);
      }
    }
  }
  return out;
}

const who: Table[] = indicatorList.map(({ key }) => {
  const ind = published[key];
  const level = rangeLevels[ind.key];
  const change = newMethod(ind.key);
  const partner = PARTNERS[ind.key];
  const measure: Measure = {
    unit: ind.unit, decimals: ind.decimals, code: ind.code, official: MEANINGS[ind.key].official, partner, kind: fileKind(ind), dir: NOT_RATED[ind.key] ? undefined : ind.dir,
    count: isCount(ind.key), series: ind.series, sex: WOMEN_ONLY.has(ind.key) ? 'female' : 'both', women: ind.bySex?.F, men: ind.bySex?.M, range: ind.range, womenRange: ind.rangeBySex?.F, menRange: ind.rangeBySex?.M,
    signs: ind.signs, womenSigns: ind.signsBySex?.F, menSigns: ind.signsBySex?.M, remarks: ind.remarks, womenRemarks: ind.remarksBySex?.F ?? ind.remarks, menRemarks: ind.remarksBySex?.M ?? ind.remarks,
    // A level we only assume is not passed on as a fact.
    level: ind.range && level && level.stated !== 'no' ? level.level : null, levelNote: ind.range ? level?.note : undefined,
    methodFrom: change?.from, methodNote: change?.note, updated: ind.sourceUpdated,
  };
  const retrieved = day(readAt(ind.key));
  return {
    id: ind.key, title: ind.label, text: MEANINGS[ind.key].text, note: [MEANINGS[ind.key].note, partner && `WHO works these figures out together with ${partner}.`, MEANINGS[ind.key].limits, surveyNote(ind, nameOf), sayCautions(ind, nameOf), listGaps(gaps, ind, nameOf)].filter(Boolean).join(' ') || undefined, topic: ind.group, source: 'who', method: ind.range ? 'ranges' : undefined,
    page: { href: `/watch/explorer/?i=${ind.key}`, label: 'See it on the map' }, columns: MEASURE_COLUMNS, key: ['iso3', 'year', 'sex'],
    measure, api: ind.api, about: whoPage(ind.key), retrieved, rows: once(() => measureRows(ind.key, ind.label, 'who', ind.api, retrieved, measure)),
  };
});

const bank: Table[] = Object.entries(demographics.measures).map(([key, d]) => {
  const measure: Measure = { unit: d.unit, decimals: d.decimals, code: d.code, official: MEANINGS[key].official, kind: 'estimate', count: d.unit === 'people', series: d.series, sex: 'both', level: null, updated: demographics.sourceUpdated };
  const api = `https://api.worldbank.org/v2/country/all/indicator/${d.code}?format=json`;
  const retrieved = day(demographics.fetchedAt);
  return {
    id: key, title: MEANINGS[key].title ?? d.label, text: MEANINGS[key].text, note: MEANINGS[key].note, topic: 'People and economy', source: 'bank', columns: MEASURE_COLUMNS, key: ['iso3', 'year', 'sex'],
    measure, api, about: bankPage(d.code), retrieved, rows: once(() => measureRows(key, MEANINGS[key].title ?? d.label, 'bank', api, retrieved, measure)),
  };
});

const readiness: Table = (() => {
  const series = Object.fromEntries(Object.entries(ihr.countries).map(([iso, c]) => [iso, c.total]));
  const measure: Measure = { unit: 'average of 15 areas, 0 to 100', decimals: 0, code: ihr.code, official: 'State Party Self-Assessment Annual Report', kind: 'country report', dir: 'better', count: false, series, sex: 'both', level: null };
  const retrieved = day(ihr.fetchedAt);
  return {
    ...READINESS, measure, api: ihr.api, about: ihr.sourceUrl, retrieved,
    rows: once(() => measureRows('ihr_spar', READINESS.title, 'espar', ihr.api, retrieved, measure).map((r) => [r[0], r[1], r[2], r[4], ...r.slice(3)])),
  };
})();

/** Every table that holds one measure in the common columns. */
export const measures: Table[] = [...who, ...bank];

// ---------------------------------------------------------------- The other tables
const byName = (a: string, b: string) => nameOf(a).localeCompare(nameOf(b));

const rows: Record<string, () => Cell[][]> = {
  readiness_capacities: () => Object.entries(ihr.countries).sort(([a], [b]) => byName(a, b)).flatMap(([iso, c]) => Object.entries(ihr.capacities).filter(([code]) => c.caps[code] != null)
    .map(([code, name]) => [iso, nameOf(iso), c.capYear, code, name, c.caps[code], region(iso), ihr.api, day(ihr.fetchedAt), c.who?.[code], MADE_SCORES])),
  outbreak_signals: () => noticeRows(noticeList(signals.items, signals.wider), day(signals.fetchedAt)),
  rain_capitals: () => rainfall.cities.slice().sort((a, b) => byName(a.iso3, b.iso3)).flatMap((c) => c.days.map(([d, mm]) => [c.iso3, nameOf(c.iso3), c.city, d, mm, d < rainfall.today ? 'past' : 'forecast', region(c.iso3), rainfall.sourceUrl, day(rainfall.fetchedAt)])),
  health_targets: () => countries.flatMap((c) => targets.map((t) => {
    const r = read(t, c.iso3);
    // The status as the pages word it: a reading may say more than its class does, such as "Only a limit is known".
    const label = 'label' in r && typeof r.label === 'string' ? r.label : '';
    // Readings with a label know about limits themselves.
    const series = published[t.key]?.series[c.iso3] ?? [];
    // A reading may leave its figures out where it cannot rate them. The file gives them all the same. (The workforce is a sum of two measures.)
    const [year, value] = t.key === 'workforce' ? (r.value != null ? [r.year, r.value] : []) : series.find(([y]) => y === r.year) ?? series.at(-1) ?? [];
    const base = t.baseYear ? series.find(([y]) => y === t.baseYear)?.[1] : undefined;
    // On the pages a sign travels inside the figure, and a reading looks at it there. The file has WHO's own number, and the sign beside it.
    const seen = new Map(t.key === 'workforce' ? [] : seriesOf(t.key, c.iso3)), is = (y?: number | null) => inWords(signsAt(published[t.key]?.signs, c.iso3, y ?? undefined)[0]);
    const unknown = !label && leavesOpen({ status: r.status, value: seen.get(year!), base: base == null ? null : seen.get(t.baseYear!) });
    return [c.iso3, c.name, t.key, t.label, t.goal, t.source, unknown ? 'Only a limit is known' : label || statusLabel[r.status] || r.status, unknown ? 'WHO gives only a limit. That is too rough to say how far there is to go.' : r.note, year, value, is(year), base == null ? null : t.baseYear, base, base == null ? null : is(t.baseYear), unknown || r.need == null ? null : trim(r.need, 3), region(c.iso3), day((t.key === 'workforce' ? ['doctors', 'nurses'] : [t.key]).map(readAt).sort()[0]), MADE_BY];
  })),
  // One row for each country and goal. Where nothing is projected the row says why, so that a gap is never taken for a zero.
  outlook_2030: () => countries.flatMap((c) => fitted.map((f) => {
    const x = chances[c.iso3][f.m.key];
    // As on the pages, the chance is never 0 or 100: the method is not that sure of anything. The last column says so.
    const { series, signs } = published[f.m.key];
    const tail = (year?: number, p = 0.5) => [region(c.iso3), day(readAt(f.m.key)), inWords(signsAt(signs, c.iso3, year)[0]), chanceOf(p).is, MADE_BY];
    if (!x) {
      const last = series[c.iso3]?.at(-1);
      const why = gapOfCell(f.m.key, c.iso3);
      return [c.iso3, c.name, f.m.key, f.label, f.unit, last?.[0], last?.[1], null, null, why === 'free' ? 'yes' : null, null, null, null, null, null, null, gapShort[why], ...tail(last?.[0])];
    }
    const v = (n: number) => trim(n, f.m.decimals + 1);
    const { o, aim } = x;
    // `close`: WHO's range for the latest figure allows both answers.
    const now = 'close' in x && x.close ? 'too close to call' : x.met ? 'yes' : 'no';
    // WHO's figure as it is published. The projection starts from it.
    const from = series[c.iso3].find(([y]) => y === o.base.year)?.[1] ?? bare(o.base.value);
    return [c.iso3, c.name, f.m.key, f.label, f.unit, o.base.year, from, v(aim.value), aim.type === 'max' ? 'at most' : 'at least', now, v(o.middle.at(-1)!), v(o.low80.at(-1)!), v(o.high80.at(-1)!), v(o.low50.at(-1)!), v(o.high50.at(-1)!), chanceOf(x.p).value, 'projected', ...tail(o.base.year, x.p)];
  })),
  // Every saved projection, with WHO's figure for that year as soon as there is one.
  forecasts: () => saved.flatMap((s) => {
    const since = new Map(mark(s, seriesNow(s.goal)).map((k) => [`${k.iso}|${k.year}`, k]));
    const goal = fitted.find((f) => f.m.key === s.goal)?.m.short ?? s.goal;
    return Object.entries(s.rows).flatMap(([iso, r]) => r.mid.map((middle, i): Cell[] => {
      const year = r.from[0] + 1 + i, k = since.get(`${iso}|${year}`), chance = chanceOf(r.p);
      const came = k && published[s.goal].series[iso].find(([y]) => y === year)![1];
      return [s.saved, s.method, s.goal, goal, iso, nameOf(iso), r.from[0], r.from[1], year, middle, r.lo[i], r.hi[i], r.aim, chance.value, came, k ? (k.held ? 'yes' : 'no') : null, chance.is, MADE_BY];
    }));
  }),
  projection_settings: () => fitted.flatMap(({ m, model: x }) => x.blends.map((b): Cell[] => [m.key, m.short, x.scale === 'log' ? 'ln(rate)' : 'ln(p/(1-p))', x.years[0], x.last, x.horizon, x.paths.length, b.own, b.africa, b.years, x.widen, MADE_BY])),
  latest: () => {
    const all = [...measures, readiness], last = (t: Table, iso: string) => t.measure!.series[iso]?.at(-1);
    const said = all.filter((t) => MEANINGS[t.id]?.remarked).map((t) => ({ t, of: remarkOf(t.measure!.remarks) }));
    return countries.map((c) => [
      c.iso3, c.name, region(c.iso3), ...all.flatMap((t) => { const p = last(t, c.iso3); return [p?.[1], p?.[0], ...(MEANINGS[t.id]?.limits ? [inWords(signsAt(t.measure!.signs, c.iso3, p?.[0])[0])] : [])]; }),
      ...said.map(({ t, of }) => { const p = last(t, c.iso3); return p ? of(c.iso3, p[0]) : null; }),
    ]);
  },
  countries: () => countries.map((c) => {
    const n = (names.countries as Record<string, { iso2: string; fr: string; pt: string; capital: string; capitalNote?: string }>)[c.iso3];
    const people = demo('population', c.iso3);
    return [c.iso3, c.name, n.fr, n.pt, region(c.iso3), n.capital, people?.value, people?.year, n.iso2, c.num, c.aliases.filter((a) => a.replace(/’/g, "'") !== c.name).join('; '), n.capitalNote, c.city, full(`/watch/countries/${c.slug}/`)];
  }),
  measures: () => [...measures, readiness].map((t) => {
    const m = t.measure!;
    const s = summary(t);
    const base = (kind: Kind) => (fileOf(t, kind) ? full(fileOf(t, kind)!) : '');
    return [t.id, t.title, t.text, t.topic, m.unit, m.kind, SOURCES[t.source].short, m.official, m.code, t.about, t.api, s.years[0], s.years[1], s.countries, s.figures, m.women ? 'yes' : 'no', m.level, m.levelNote, m.methodFrom, [m.methodNote, t.note].filter(Boolean).join(' '), m.updated, t.retrieved, base('csv'), base('xlsx'), base('json'), whatWeChanged(t)];
  }),
  review: () => {
    const LEVEL: Record<string, string> = { flag: 'Flag', note: 'Note', ok: 'Passed' };
    const r = reviewRaw as unknown as { checkedAt: string; checks: { level: string; group: string; title: string; detail: string; items: string[] }[] };
    return r.checks.flatMap((c) => (c.items.length ? c.items : ['']).map((item) => [day(r.checkedAt), LEVEL[c.level] ?? c.level, c.group, c.title, c.detail, item]));
  },
  dictionary: () => [...tables.flatMap((t) => t.columns.map((c, i) => {
    // The columns of latest.csv are the measures themselves, so each takes its facts from its own measure.
    const m = t.measure ?? (t.id === 'latest' ? [...measures, readiness].find((x) => x.id === c.name)?.measure : undefined);
    const src = t.id === 'latest' ? [...measures, readiness].find((x) => [x.id, `${x.id}_year`, `${x.id}_is`, `${x.id}_remark`].includes(c.name))?.source ?? 'own' : t.source;
    const figure = /^(value|low|high|ihr_spar_average_score)$/.test(c.name) || (t.id === 'latest' && Boolean(m));
    // Some columns are not the publisher's, whatever the table is: a region is the African Union's, and a label is ours.
    return [`${t.id}.csv`, i + 1, c.name, c.type, c.text, figure ? m?.unit : '', c.whose ?? SOURCES[src].short, m && src !== 'bank' && !c.whose ? m.code : '', figure ? [m?.methodNote, t.note].filter(Boolean).join(' ') : '', /^(low|high)$/.test(c.name) ? m?.level : null];
  })), ...MEASURE_COLUMNS.map((c, i) => ['all.csv', i + 1, c.name, c.type, c.text, '', c.whose ?? 'WHO and World Bank', '', '', null]),
  ...JSON_MARKS.map((c) => ['the JSON file of a measure', null, c.name, c.type, c.text, '', c.whose ?? SOURCES.own.short, '', '', null])],
};
const others: Table[] = Object.values(TABLES).map((t) => ({
  ...t,
  columns: t.id === 'latest' ? latestColumns([...measures, readiness].map((x) => ({ id: x.id, title: x.title, unit: x.measure!.unit }))) : t.columns,
  api: { readiness_capacities: ihr.api, outbreak_signals: signals.sourceUrl, rain_capitals: rainfall.sourceUrl }[t.id] ?? full('/data/'),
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
  // The note of these measures tells the rest.
  if (ORIGIN[t.id]) return `${ORIGIN[t.id].kind}.`;
  return m.kind === 'estimate' ? 'Estimates, worked out from surveys, records and models. They are not counts.' : 'Numbers that countries reported themselves.';
};
/**
 * The credit line to print beside the figures, without the last part: the day the reader took them.
 * WHO asks for its name, the title, the year, the day of access and thanks to the countries.
 */
export function credit(t: Table): string {
  const page = full(`/data/?m=${t.id}`), read = `accessed ${fmtDate(t.retrieved)}`, ours = `Table: ${site.name}, ${page}`;
  const { source } = t;
  if (source === 'who' || source === 'bank') return citeMeasure({ source, official: t.measure!.official, partner: t.measure!.partner, updated: t.measure!.updated, retrieved: t.retrieved, by: site.name, page });
  switch (source) {
    case 'espar': return t.made
      ? `${site.name}, averages worked out from WHO, State Party Self-Assessment Annual Report, ${ihr.latestYear}, ${read}. Answers provided by the countries shown. ${page}`
      : `WHO, State Party Self-Assessment Annual Report, ${ihr.latestYear}, ${read}. Scores provided by the countries shown. ${ours}`;
    case 'news': return `WHO, Disease Outbreak News, ${signals.sourceUrl}, ${read}. ${ours}`;
    case 'rain': return `Weather data by Open-Meteo.com, CC BY 4.0, ${read}. ${ours}`;
    case 'mixed': return creditAll(page);
    default: return `${site.name}, ${t.title}, ${t.retrieved.slice(0, 4)}, CC BY 4.0${t.basis ? `, ${t.basis}` : ''}. ${page}`;
  }
}

/** The credit for a file that holds many measures. */
export function creditAll(page = full('/data/')): string {
  return `WHO, Global Health Observatory, and World Bank, World Development Indicators (CC BY 4.0), accessed ${fmtDate(newest())}. Underlying data provided by the countries shown. Table: ${site.name}, ${page}`;
}
/** Such a line cannot name every dataset, nor the partners of WHO that a single measure has. */
export const CREDIT_ONE = 'For a single measure, take the credit line of its own file. It names the dataset, and those who work the figures out together with WHO.';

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
const figure = (v: number | null | undefined, decimals: number, sign: Sign = ''): XCell => {
  if (v == null) return null;
  // A limit has no more digits than WHO prints: "<0.1", not "<0.10".
  const d = sign ? String(v).split('.')[1]?.length ?? 0 : places(v, decimals);
  return sign || d !== decimals ? { value: v, format: `${sign}${numberFormat(d)}` } : v;
};
/** The sign of a cell whose word stands in another column of the same row. */
const signFrom = (word: Cell): Sign => (word === 'less than' ? '<' : word === 'more than' ? '>' : '');
const author = site.name;

/** The page of text at the end of every workbook. */
function aboutSheet(title: string, lines: [string, XCell][]): Sheet {
  return { name: 'About', plain: true, columns: [{ title: '', width: 22, format: 'label' }, { title: '', width: 92, format: 'wrap' }], rows: [[{ value: title, format: 'title' }], [], ...lines.map(([a, b]) => [a, b] as XCell[])], print: { title, foot: author } };
}
const EMPTY = 'An empty cell means there is no figure. It never means zero.';
/** What a sign in a cell means, for the signs that a file really has. No line for a file without one. */
function signLine(rows: Cell[][], columns: Column[]): [string, XCell][] {
  const at = columns.flatMap((c, i) => (c.name.endsWith('_is') ? [i] : []));
  const has = new Set(rows.flatMap((r) => at.map((i) => signFrom(r[i])))), under = has.has('<'), over = has.has('>');
  if (!under && !over) return [];
  const [shows, way] = under && over ? ['<100, <0.1 or >98', 'below or above'] : under ? ['<100 or <0.1', 'below'] : ['>98', 'above'];
  return [['Signs', `A cell that shows ${shows} is only a limit, as WHO prints it. WHO does not say how far ${way} it the true figure is. The cell holds the plain number, so leave it out of sums and averages.`]];
}
const REMARK = 'What WHO itself writes beside the figure, in its own words. An empty cell means that it writes nothing.';
/** In a workbook a cell can show fewer digits than it holds. */
const cellsToo = (text: string) => `${text} A cell can show fewer digits than it holds.`;
function aboutLines(t: Table): [string, XCell][] {
  const m = t.measure;
  const s = m && summary(t);
  const src = SOURCES[t.source];
  const out: [string, XCell][] = [['What it is', t.text]];
  if (m && s) {
    out.push(['Unit', m.unit], ['Kind of figure', kindText(t)], ['Covers', `${s.years[0]} to ${s.years[1]}, ${s.countries} of ${countries.length} countries`]);
    if (m.range) out.push(['Range', `The columns low and high hold the range WHO publishes around each figure.${m.level ? ` It is ${m.level === 80 ? 'an' : 'a'} ${m.level}% range: the true figure should be inside it ${m.level} times in 100.` : m.levelNote ? '' : ' We could not find in WHO’s documents how sure it is meant to be.'}${m.levelNote ? ` ${m.levelNote}` : ''}`]);
    else if (t.source === 'who') out.push(['Range', 'We have no range for this measure. That does not make the figures exact.']);
  }
  out.push(['Empty cells', EMPTY]);
  if (m || t.id === 'latest') out.push(...signLine(t.rows(), t.columns));
  if (m?.remarks) out.push(['WHO’s remark', REMARK]);
  if (m?.methodFrom) out.push(['Compare with care', `Do not compare the figures from ${m.methodFrom} on with earlier years. ${m.methodNote ?? ''}`.trim()]);
  // The columns of a workbook have other names than those of the CSV file.
  if (t.note) out.push(['Good to know', t.note.replaceAll('The column value_is', 'The column “Figure is”')]);
  if (!m) for (const c of t.columns.slice(0, 30)) out.push([c.name, c.text]);
  if (t.source === 'own') { if (t.from) out.push(['Rests on', t.from.map((x) => x.title).join(' and ')]); } else out.push(['Source', { text: m ? `${sourceLine(t.source, m.official)}${m.code ? ` (${m.code})` : ''}` : src.name, href: t.about ?? src.home }]);
  if (t.made) out.push(['Who made it', t.made]);
  if (m?.updated) out.push(['Changed by the source', fmtDate(m.updated)]);
  if (whatWeChanged(t)) out.push(['What we changed', cellsToo(whatWeChanged(t)!)]);
  const terms = termsOf(t);
  out.push(['Read on', fmtDate(t.retrieved)], ['Terms of use', { text: terms.label, href: terms.href }], ['Credit to give', credit(t)], ...(t.source === 'mixed' ? [['Credit for one measure', CREDIT_ONE] as [string, XCell]] : []), ['Newest version', { text: full(`/data/?m=${t.id}`), href: full(`/data/?m=${t.id}`) }], ['Corrections', { text: full('/corrections/'), href: full('/corrections/') }]);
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
      return [c.name, c.iso3, region(c.iso3), ...years.map((y) => figure(got.get(y), m.decimals, signsAt(m.signs, c.iso3, y)[0]))];
    });
    const at = (name: string) => t.columns.findIndex((c) => c.name === name);
    const signs = Boolean(MEANINGS[t.id]?.limits), remarks = Boolean(m.remarks);
    const pick = t.id === 'ihr_spar' ? [1, 0, at('region'), 2, 3] : [1, 0, at('region'), 2, 3, 4, at('low'), at('high'), ...(signs ? [at('value_is')] : []), ...(remarks ? [at('remark')] : [])];
    const signOf = new Map(['value', 'low', 'high'].map((name) => [at(name), at(`${name}_is`)]));
    const long = t.rows().map((r) => pick.map((i): XCell => (signOf.has(i) ? figure(r[i] as number | null, m.decimals, signFrom(r[signOf.get(i)!])) : r[i])));
    const cols: Sheet['columns'] = t.id === 'ihr_spar'
      ? [{ title: 'Country', width: 30 }, { title: 'Code', width: 7 }, { title: 'Region', width: 16 }, { title: 'Year', width: 7, format: 'year' }, { title: 'Score', width: 10, format: fmt }]
      : [{ title: 'Country', width: 30 }, { title: 'Code', width: 7 }, { title: 'Region', width: 16 }, { title: 'Year', width: 7, format: 'year' }, { title: 'Sex', width: 8 }, { title: 'Figure', width: 14, format: fmt }, { title: 'Low', width: 14, format: fmt }, { title: 'High', width: 14, format: fmt }, ...(signs ? [{ title: 'Figure is', width: 14 }] : []), ...(remarks ? [{ title: 'WHO’s remark', width: 80 }] : [])];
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
      { name: 'Figures', freeze: 1, tall: true, columns: [...head, ...all.map((x) => ({ title: `${x.title} (${x.measure!.unit})`, width: 19, format: numberFormat(x.measure!.decimals) }))], rows: countries.map((c) => [c.name, c.iso3, region(c.iso3), ...all.map((x) => { const p = point(c.iso3, x); return figure(p?.[1], x.measure!.decimals, signsAt(x.measure!.signs, c.iso3, p?.[0])[0]); })]), print: { title: t.title, foot } },
      { name: 'Years', freeze: 1, tall: true, columns: [...head, ...all.map((x) => ({ title: x.title, width: 19 }))], rows: countries.map((c) => [c.name, c.iso3, region(c.iso3), ...all.map((x) => point(c.iso3, x)?.[0])]), print: { title: `${t.title}: the year of each figure`, foot } },
      // A figure that is a projection, or that WHO warns of, looks like any other number in the first sheet.
      { name: 'WHO’s remarks', freeze: 1, columns: [head[0], head[1], { title: 'Measure', width: 24 }, { title: 'Year', width: 7, format: 'year' }, { title: 'WHO’s remark', width: 100 }], rows: all.filter((x) => MEANINGS[x.id]?.remarked).flatMap((x) => countries.flatMap((c): XCell[][] => { const p = point(c.iso3, x), said = p && remarkOf(x.measure!.remarks)(c.iso3, p[0]); return said ? [[c.name, c.iso3, x.title, p[0], said]] : []; })), print: { title: `${t.title}: what WHO writes beside them`, foot } },
      aboutSheet(t.title, [['What it is', t.text], ['Sheet “Figures”', 'The newest figure of each measure.'], ['Sheet “Years”', 'The year each of those figures is for.'], ['Sheet “WHO’s remarks”', 'What WHO itself writes beside the figures on stunting and tobacco use. It says which figures are projections, which count only smoking, and where WHO asks for caution.'], ['Good to know', 'Two figures in one row can be from different years. The sheet “Years” says which.'], ['Empty cells', EMPTY], ...signLine(t.rows(), t.columns), ...aboutLines(t).slice(-7)]),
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
    name: t.id, title: t.title, about: t.text, note: t.note, source: SOURCES[t.source].name, source_url: t.api, made_by: t.made, terms: SOURCES[t.source].termsUrl, terms_of_world_bank_figures: t.source === 'mixed' ? SOURCES.bank.termsUrl : undefined, credit: credit(t),
    // Our own tables hold figures of WHO or the World Bank. Those stay under the terms of their publisher.
    figures_inside: t.inside && { source: SOURCES[t.inside].name, terms: SOURCES[t.inside].termsUrl },
    retrieved: t.retrieved, what_we_changed: whatWeChanged(t),
    columns: t.id === 'latest' ? undefined : Object.fromEntries(t.columns.map((c) => [c.name, c.text])),
    rows: t.rows().map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] === '' ? null : r[i] ?? null]))),
  });
});
/** A World Bank measure as JSON, in the same shape as WHO's measures at /data/<measure>.json. */
export const bankJson = (t: Table): string => keep(`${t.id}.json`, () => {
  const m = t.measure!;
  return JSON.stringify({ key: t.id, code: m.code, label: t.title, unit: m.unit, group: t.topic, kind: m.kind, note: t.note, decimals: m.decimals, sex: false, fetchedAt: demographics.fetchedAt, sourceUpdated: m.updated, source: SOURCES.bank.name, terms: SOURCES.bank.termsUrl, credit: credit(t), whatWeChanged: whatWeChanged(t), series: m.series });
});

const withNames = (list: string[]) => list.map((iso) => ({ iso3: iso, name: nameOf(iso) }));
/** WHO's notices for programs: the same list as the feed at /outbreaks.xml. */
export const outbreaksJson = (): string => keep('outbreaks.json', () => JSON.stringify({
  title: 'WHO outbreak notices that name an African country',
  about: 'A program of ours picked the notices, and the disease, countries and totals in them, out of WHO’s Disease Outbreak News of the last two years. scope says how: country (named in WHO’s title), region (about the African Region as a whole) or wider (about other places, with African countries named in the text). declared_over lists countries where WHO’s summary says that the outbreak is over. total is WHO’s running total of confirmed cases, where its summary gives one. Titles and links are WHO’s.',
  note: TABLES.outbreak_signals.note, source: SOURCES.news.name, source_url: signals.sourceUrl, terms: SOURCES.news.termsUrl, retrieved: day(signals.fetchedAt), what_we_changed: changed('outbreak_signals', 'news'), feed: full('/outbreaks.xml'),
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
  // Every cell says its own format here, because the measures of one column have different numbers of decimals.
  const decimals = new Map(all.map((t) => [t.id, t.measure!.decimals])), unit = Math.max(...all.map((t) => t.measure!.unit.length)) + 2;
  const styled = (v: number | undefined | null, d: number, sign: Sign = ''): XCell => { const cell = figure(v, d, sign); return typeof cell === 'number' ? { value: cell, format: numberFormat(d) } : cell; };
  return xlsx([
    {
      name: 'Newest figures', freeze: 1, columns: [{ title: 'Measure', width: 40 }, { title: 'Figure', width: 14, format: 'one' }, { title: 'Unit', width: unit }, { title: 'Year', width: 7, format: 'year' }, { title: 'Low', width: 12, format: 'one' }, { title: 'High', width: 12, format: 'one' }, { title: 'Kind', width: 28 }, { title: 'Source', width: 12 }, { title: 'Topic', width: 34 }, { title: 'WHO’s remark', width: 80 }],
      rows: all.map((t) => {
        const m = t.measure!;
        const [y, v] = m.series[c.iso3].at(-1)!;
        const b = m.range?.[c.iso3]?.find(([x]) => x === y), is = signsAt(m.signs, c.iso3, y), remark = remarkOf(m.remarks)(c.iso3, y);
        return [t.title, styled(v, m.decimals, is[0]), m.unit, y, styled(b?.[1], m.decimals, is[1]), styled(b?.[2], m.decimals, is[2]), kindOf(m, remark), SOURCES[t.source].short, t.topic, remark];
      }),
      print: { title: `${c.name}: newest figures`, foot },
    },
    { name: 'By year', freeze: 1, columns: [{ title: 'Measure', width: 40 }, { title: 'Unit', width: unit }, ...years.map((y) => ({ title: String(y), width: 11, format: 'one' as Format }))], rows: all.map((t) => { const got = new Map(t.measure!.series[c.iso3]); return [t.title, t.measure!.unit, ...years.map((y) => styled(got.get(y), t.measure!.decimals, signsAt(t.measure!.signs, c.iso3, y)[0]))]; }), print: { title: `${c.name}: every year`, foot } },
    { name: 'All rows', freeze: 1, filter: true, columns: [{ title: 'Measure', width: 40 }, { title: 'Year', width: 7, format: 'year' }, { title: 'Sex', width: 8 }, { title: 'Figure', width: 14, format: 'two' }, { title: 'Low', width: 12, format: 'two' }, { title: 'High', width: 12, format: 'two' }, { title: 'Unit', width: unit }, { title: 'Kind', width: 28 }, { title: 'Source', width: 12 }, { title: 'Figure is', width: 14 }, { title: 'WHO’s remark', width: 80 }], rows: countryRows(c.iso3).map((r) => { const d = decimals.get(r[16] as string)!; return [r[5], r[2], r[3], styled(r[4] as number, d, signFrom(r[18])), styled(r[10] as number | null, d, signFrom(r[19])), styled(r[11] as number | null, d, signFrom(r[20])), r[6], r[9], r[17], r[18], r[21]]; }), print: { title: c.name, foot } },
    aboutSheet(`${c.name}: all measures`, [
      ['What it is', `Every measure on this site that has a figure for ${c.name}: ${all.length} measures, ${years[0]} to ${years.at(-1)}.`],
      ['Empty cells', EMPTY], ...signLine(countryRows(c.iso3), MEASURE_COLUMNS), ['Low and high', 'The range WHO publishes around its estimate, where it gives one.'], ['WHO’s remark', REMARK],
      ['Compare with care', measures.filter((t) => t.measure!.methodFrom).map((t) => `${t.title}: do not compare the figures from ${t.measure!.methodFrom} on with earlier years. ${t.measure!.methodNote ?? ''}`.trim()).join(' ')],
      ['What we changed', cellsToo(changed('country', 'mixed'))],
      ['Sources', { text: SOURCES.who.name, href: SOURCES.who.home }], ['', { text: SOURCES.bank.name, href: SOURCES.bank.home }], ['Read on', fmtDate(retrieved)],
      ['Terms of use', { text: `WHO figures: ${SOURCES.who.terms}`, href: SOURCES.who.termsUrl }], ['', { text: `World Bank figures: ${SOURCES.bank.terms}`, href: SOURCES.bank.termsUrl }],
      ['Credit to give', creditAll()], ['Credit for one measure', CREDIT_ONE], ['What each measure means', { text: full('/data/measures.xlsx'), href: full('/data/measures.xlsx') }], ['Newest version', { text: full('/data/'), href: full('/data/') }],
    ]),
  ], { title: `${c.name}: health figures`, author, when: new Date(`${retrieved}T00:00:00Z`) });
});

// ---------------------------------------------------------------- Everything at once
/** The readiness score in the common columns, so that it can stand beside the other measures. */
const readinessCommon = once(() => measureRows('ihr_spar', READINESS.title, 'espar', ihr.api, readiness.retrieved, readiness.measure!));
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
    id: t.id, title: t.title, text: t.text, note: [t.note, m?.methodNote].filter(Boolean).join(' ') || undefined, changed: whatWeChanged(t), topic: t.topic, source: t.source, official: m?.official, unit: m?.unit, kind: m?.kind,
    years: s?.years, countries: s?.countries, api: t.api, about: t.about, columns: t.columns, key: t.key, rows: t.rows().length, updated: m?.updated, retrieved: t.retrieved,
    from: t.from, inside: t.inside, made: t.made, csv: at('csv', csvOf(t)), xlsx: at('xlsx', xlsxOf(t)), json: at('json', await jsonOf(t)),
  };
}
const everything = (): TableFacts => ({
  id: 'all', title: 'Every measure in one table', text: 'Every measure, country and year in one long table.', changed: allChanges().slice(0, -1).join(' '), topic: 'Targets and lists', source: 'mixed', api: SOURCES.who.home, columns: MEASURE_COLUMNS, key: ['measure', 'iso3', 'year', 'sex'],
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
    short: SOURCES[t.source].short, source: t.from ? `Put together by us from: ${t.from.map((x) => x.title).join(' and ')}` : t.made ? `Our own averages, worked out from: ${SOURCES[t.source].name}` : SOURCES[t.source].name, official: m?.official, code: m?.code || undefined, about: t.about,
    rows: t.rows().length, updated: m?.updated, retrieved: t.retrieved, files: { csv: await link('csv'), xlsx: await link('xlsx'), json: await link('json') },
    page: t.page && { href: u(t.page.href), label: t.page.label }, head: cols.map((c) => c.name), more: t.columns.length - cols.length || undefined, first: t.rows().slice(0, 5).map((r) => cols.map((_, i) => r[i] ?? null)),
    credit: credit(t), terms: termsOf(t),
  };
  if (!m) return { ...base, columns: cols.map(({ name, text }) => ({ name, text })), assume: t.method ?? '' };
  const s = summary(t);
  const per = m.count && t.id !== 'population' ? 100_000 : undefined;
  const from = s.years[1] - MAP_YEARS;
  const people = demographics.measures.population.series;
  const newest: Newest[] = countries.flatMap(({ iso3 }): Newest[] => {
    const p = m.series[iso3]?.at(-1);
    if (!p) return [];
    // The page prints these figures, so the sign that WHO gives them travels inside the number.
    const b = m.range?.[iso3]?.find(([y]) => y === p[0]), is = signsAt(m.signs, iso3, p[0]);
    return [b ? [iso3, p[0], signed(p[1], is[0]), signed(b[1], is[1]), signed(b[2], is[2])] : [iso3, p[0], signed(p[1], is[0])]];
  });
  const values = newest.filter(([, y]) => y >= from).flatMap(([iso, y, v]): [string, number][] => {
    if (!per) return [[iso, v]];
    const n = people[iso]?.find(([x]) => x === y)?.[1];
    // Rounded only once, where it is printed: 0.48496 kept as 0.485 would become 0.49.
    return n ? [[iso, +((bare(v) / n) * per).toPrecision(9)]] : [];
  });
  return {
    ...base,
    m: {
      unit: m.unit, decimals: m.decimals, sex: m.sex, kind: kindText(t), years: s.years, countries: s.countries, perYear: s.perYear, bySex: Boolean(m.women), range: Boolean(m.range), level: m.level, methodFrom: m.methodFrom, methodNote: m.methodNote,
      newest, ...(MEANINGS[t.id]?.remarked && { by: { lastSurvey: published[t.id].lastSurvey, smokingOnly: published[t.id].smokingOnly, caution: published[t.id].caution } }), map: { ramp: m.dir === 'worse' ? 'burden' : m.dir === 'better' ? 'cover' : 'plain', per, values, from: Math.max(from, Math.min(...newest.filter(([, y]) => y >= from).map(([, y]) => y))) },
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
/** Every name of a country: ours, and those in the languages of the continent. */
export const placeText = (c: Country): string => {
  const n = (names.countries as Record<string, { fr: string; pt: string }>)[c.iso3];
  return countryText({ ...c, aliases: otherNames(c.num, [...c.aliases, n.fr, n.pt, ...(countryWords[c.iso3] ?? [])]) });
};
/** Each country's newest figures in the order of `tables`, for answering "malaria zambia" in the search box. */
export const newestMatrix = (): string => {
  const all = [...measures, readiness];
  return JSON.stringify({ measures: all.map((t) => t.id), figures: Object.fromEntries(countries.map((c) => [c.iso3, all.map((t) => { const p = t.measure!.series[c.iso3]?.at(-1); return p ? [p[0], signed(p[1], signsAt(t.measure!.signs, c.iso3, p[0])[0])] : 0; })])) });
};

/** What is in all.zip, in the order it is listed there. */
export const PACKED = ['latest', 'countries', 'measures', 'dictionary', 'readiness_capacities', 'health_targets', 'outlook_2030', 'outbreak_signals', 'rain_capitals'];
export function readMe(): string {
  const line = (a: string, b: string) => `${a.padEnd(26)}${b}`;
  return [
    `Health figures for ${countries.length} African countries`, `From the ${site.name}, ${full('/data/')}`, `Read from the sources on ${fmtDate(newest())}`, '',
    'WHAT IS IN HERE', '', line('all.csv', `Every measure, country and year in one table: ${fmtNum(allRows().length)} rows`), ...PACKED.map((id) => line(`${id}.csv`, tableOf.get(id)!.title)), line('datapackage.json', 'The same list for programs (Frictionless Data Package)'), '',
    'OPENING THE FILES', '', 'Excel set to French or Portuguese expects 2,5 for two and a half. It takes the 2.5 in a CSV file for text, and leaves it out of sums.', `Take the Excel files from ${full('/data/')} instead.`, 'For all.csv, use Data, From Text/CSV, the comma, and Transform Data. Then choose the columns value, low and high and Change Type,', 'Using Locale, Decimal Number, English.', '',
    'READING THE FIGURES', '', 'A year without a figure has no row. It never means zero.', 'Keep only the rows where sex is "both", unless you want to compare women and men. Anaemia in women has only rows with "female".', 'Most figures are estimates. The columns low and high give WHO’s range where there is one.', 'Where value_is says "less than" or "more than", the figure is only a limit. WHO gives no exact one.', 'The column remark holds what WHO itself writes beside a figure. Read it before you quote the figure.', '',
    'WHOSE NUMBERS', '', `${listed(PACKED.map((id) => tableOf.get(id)!).filter((t) => t.source === 'own' && t.columns.some((c) => c.name === 'made_by')).map((t) => `${t.id}.csv`))} are our own work, not WHO’s. Their last column says so. WHO’s figures inside them stay under WHO’s terms.`,
    'In readiness_capacities.csv the column score is our own average, and who_score is WHO’s.', '',
    'WHAT WE CHANGED', '', 'A CSV file holds only the table, so what we changed stands here. For single measures it is in measures.csv too.', '', ...allChanges(), '',
    'WHAT IS NEW IN THE FILES', '', ...FILE_CHANGES.flatMap((x) => [`${fmtDate(x.day)}:`, ...x.what.map((y) => `- ${y}`), '']),
    'CREDIT TO GIVE', '', `${creditAll()}. Add the day you downloaded it.`, CREDIT_ONE, '',
    'TERMS OF USE', '', ...termsText().map((x) => `${x.who}: ${x.text} ${x.url}`), '',
    'NAMES OF COUNTRIES', '', 'The French and Portuguese names come from Unicode CLDR 48. Its licence asks us to give you this notice with them:', '', ...namesLicence.trim().split('\n'), '',
  ].join('\r\n');
}
/** Who owns what, and what that allows. The page and the files use the same sentences. */
export function termsText(): { who: string; text: string; url: string }[] {
  return [
    { who: 'WHO figures', url: SOURCES.who.termsUrl, text: 'They belong to WHO. Its terms let you copy, share and use them in your own work for public health, free of charge. Give credit to WHO and to the countries that provided the data. You may not sell them, use them to promote a business or a product, use WHO’s emblem, or suggest that WHO supports you. Never use them in a way that misrepresents them. WHO must first agree in writing to any change beyond fitting them to your layout. It counts shortening, adding and leaving out as changes.' },
    { who: 'WHO outbreak notices', url: SOURCES.news.termsUrl, text: 'The notices and their titles belong to WHO. Its copyright notice lets you use extracts for teaching, research and other non-commercial purposes, if you name WHO and give the address of the notice. Each row has it.' },
    { who: 'World Bank figures', url: SOURCES.bank.termsUrl, text: 'CC BY 4.0: use them for any purpose, with credit to the World Bank.' },
    { who: 'Rain', url: SOURCES.rain.termsUrl, text: 'Weather data by Open-Meteo.com, CC BY 4.0: use them for any purpose, with credit and a link.' },
    { who: 'Names in French and Portuguese', url: full('/data/names-licence.txt'), text: `Unicode CLDR 48. ${names.names.copyright} Free to use, if this notice goes with them.` },
    { who: 'Our own work', url: SOURCES.own.termsUrl, text: 'Projections, target readings, column descriptions and text are ours, under CC BY 4.0: use them for any purpose, with credit. WHO figures inside them stay under WHO’s terms.' },
  ];
}
const zipParts = async () => [
  { name: 'READ-ME.txt', data: `\uFEFF${readMe()}` },
  { name: 'all.csv', data: allCsv() },
  ...PACKED.map((id) => ({ name: `${id}.csv`, data: csvOf(tableOf.get(id)!) })),
  { name: 'datapackage.json', data: await packedJson() },
];
export async function allZip(): Promise<Buffer> {
  const parts = await zipParts();
  return keep('all.zip', () => zip(parts, new Date(`${newest()}T00:00:00Z`)));
}
/** How many bytes all.zip needs once it is unpacked. */
export const unzipped = async (): Promise<number> => (await zipParts()).reduce((n, x) => n + bytesOf(x.data), 0);

/** "84 KB", "1.6 MB": printed beside every link, because data cost money. */
export const size = (bytes: number): string => (bytes >= 999_500 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`);
export const bytesOf = (x: string | Buffer): number => (typeof x === 'string' ? Buffer.byteLength(x) : x.length);
export { seriesOf };
export { FILE_CHANGES };
export type { Column };
