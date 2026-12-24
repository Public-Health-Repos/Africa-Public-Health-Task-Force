/**
 * Builds the small file the search box reads. No data is imported here, so the page that writes the file
 * (src/pages/search.json.ts) and the tests (tests/find.test.mjs) can both use it.
 */
import { slugify } from '../data/glossary.ts';
import { countryWords, measureWords, pageWords, topicWords } from '../data/otherwords.ts';
import type { CountryNotices, OutbreakEvent, WiderNotice } from './events.ts';
import { running } from './counts.ts';
import { neighbours } from './borders.ts';
import { nextDoorLine } from './yours.ts';
import { kept } from './figures.ts';
import { theName } from './format.ts';
import { bankNamed } from './conditions.ts';
import { gapOf, type Gap } from './secondview.ts';
import { cautionFor, projectedFrom, smokingOnly, type Surveyed } from './projected.ts';

/** One thing that can be found: title, what it is, address, other words for it, and its text. */
export type IndexRow = [title: string, kind: string, href: string, also?: string, text?: string];
/** About named countries, about the African Region as a whole, or about several parts of the world. */
export type Scope = '' | 'region' | 'world';
export interface FindIndex {
  rows: IndexRow[];
  /** iso3, slug, name, its names in other languages, city of the rain figures, region. */
  countries: [iso: string, slug: string, name: string, also: string[], city: string, region: string][];
  /** For each country, in the order of `countries`: what most of its areas are called, then each one: name, other names, id and kind only when they differ. */
  areas: [type: string, list: [name: string, alt?: string, id?: string, type?: string][]][];
  topics: [slug: string, name: string, words: string, measures: string[]][];
  measures: FindMeasure[];
  /** Outbreaks in WHO notices: disease, latest notice, countries it names, number of notices, about whom, id on the page. */
  /** The last part is WHO's running total, for an outbreak whose growth is drawn: cases, deaths, up to which day, in which country. */
  events: [disease: string, latest: string, isos: string[], n: number, scope: Scope, id: string, total?: [number, number, string, string]][];
  /** The same from a country's side: only notices that name it, with the last day one did. */
  notices: [country: number, disease: string, last: string, scope: Scope, id: string, over?: 1][];
  /** For each country that has one: the sentence about recent outbreaks in the countries that touch it. */
  near: Record<number, string>;
  /** The first day the notices on this site go back to. */
  since: string;
}
export interface FindMeasure {
  key: string; label: string; unit: string; decimals: number; est: boolean; words: string;
  /** The newest year in the file. A value from an earlier year carries its own. */
  year: number;
  /** For each country, in the order of `countries`: value, or [value, its year]. Null when there is none. */
  v: (number | [number, number] | null)[];
  /** WHO's range, [low, high], in the same order. */
  r?: ([number, number] | null)[];
  /** The middle African country, and how many countries it is taken from. */
  mid: number; of: number;
  /** Where the figure is shown, when that is not the data explorer. */
  page?: 'atlas';
  /** For tobacco: the year of the last survey where the figure is WHO's projection, and the countries where only smoking is counted (projected.ts). */
  from?: Record<number, number>; smoking?: number[];
  /** The countries whose figures WHO itself asks to read with caution (projected.ts). */
  caution?: number[];
  /** The World Bank's figure for the same year, where it is far from WHO's (secondview.ts). */
  bank?: Record<number, number>;
}

export const eventId = (key: string): string => `e-${key.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;

const LANGUAGES = ['fr', 'pt', 'pt-PT', 'es', 'sw', 'ar'];
/** The names of a country in the languages of the continent, from its United Nations number. */
export function otherNames(num: string | number, already: string[]): string[] {
  const code = new Intl.Locale(`und-${String(num).padStart(3, '0')}`).region!;
  const names = LANGUAGES.map((l) => new Intl.DisplayNames([l], { type: 'region' }).of(code) ?? '');
  return [...new Set([...already, ...names])].filter((n) => n && n !== code);
}

export interface Raw {
  countries: { iso3: string; slug: string; name: string; num: string | number; aliases: string[]; city: string; region: string }[];
  areas: Record<string, { areas: { id: string; name: string; type: string; alt: string[] }[] }>;
  topics: { slug: string; name: string; indicators: string[] }[];
  gaps?: Gap[];
  indicators: Record<string, { key: string; label: string; unit: string; decimals: number; kind: string; series: Record<string, [number, number][]>; range?: Record<string, [number, number, number][]> } & Surveyed>;
  /** Facts about people and money (World Bank), shown on the country atlas. */
  people: Record<string, { label: string; unit: string; decimals: number; series: Record<string, [number, number][]> }>;
  pages: { href: string; label: string; hint: string }[];
  glossary: { term: string; also?: string; text: string }[];
  events: OutbreakEvent[];
  wider: { disease: string; named: string[]; latest: WiderNotice; notices: WiderNotice[] }[];
  noticesOf: (iso: string) => CountryNotices;
  since: string;
  /** When the notices were last read. */
  now: string;
  /** Everything written by people: models, briefings, software, members, seats. */
  more: IndexRow[];
}

const mid = (vs: number[]): number => { const s = vs.slice().sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };


export function buildIndex(raw: Raw): FindIndex {
  const order = raw.countries.map((c) => c.iso3);
  const measure = (key: string, label: string, unit: string, decimals: number, est: boolean, series: Record<string, [number, number][]>, range?: Record<string, [number, number, number][]>): FindMeasure => {
    const last = order.map((iso) => series[iso]?.at(-1) ?? null);
    const year = Math.max(...last.map((p) => p?.[0] ?? 0));
    // The same rule as latestMap() in data.ts: a figure more than three years behind the newest is not compared.
    const fresh = last.map((p) => (p && year - p[0] <= 3 ? p : null));
    // Short, and still printed as the page prints the figure itself.
    const round = (x: number) => kept(x, Math.max(decimals, 1) + 1);
    const all = fresh.flatMap((p) => (p ? [p[1]] : []));
    return {
      key, label, unit, decimals, est, words: measureWords[key] ?? '', year,
      v: fresh.map((p) => (p ? (p[0] === year ? round(p[1]) : [round(p[1]), p[0]]) : null)),
      ...(range && { r: fresh.map((p, i) => { const x = p && range[order[i]]?.find((q) => q[0] === p[0]); return x ? [round(x[1]), round(x[2])] : null; }) }),
      // Not rounded: 37.349999999999994, half-way between 37.3 and 37.4, is printed as 37.3 on every page and would be 37.4 here.
      mid: mid(all), of: all.length,
    };
  };
  /** Which of the figures rest on an older survey, which count only smoking, and beside which WHO writes a warning. */
  const surveyed = (m: Surveyed, own: FindMeasure): FindMeasure => ({
    ...own,
    ...(m.lastSurvey && {
      from: Object.fromEntries(order.flatMap((iso, i) => { const x = own.v[i], y = x && projectedFrom(m, iso, typeof x === 'number' ? own.year : x[1]); return y ? [[i, y]] : []; })),
      smoking: order.flatMap((iso, i) => (smokingOnly(m, iso) ? [i] : [])),
    }),
    ...(m.caution && { caution: order.flatMap((iso, i) => (cautionFor(m, iso) ? [i] : [])) }),
  });
  const second = (own: FindMeasure): FindMeasure => {
    const far = order.flatMap((iso, i) => { const x = own.v[i], g = x == null ? null : gapOf(raw.gaps ?? [], own.key, iso, typeof x === 'number' ? { value: x, year: own.year } : { value: x[0], year: x[1] }); return g ? [[i, g.bank]] : []; });
    return far.length ? { ...own, bank: Object.fromEntries(far) } : own;
  };
  return {
    rows: [
      ...raw.pages.map((p): IndexRow => [p.label, 'Page', p.href, pageWords[p.href] ?? '', p.hint]),
      ...raw.more,
      ...raw.glossary.map((g): IndexRow => [g.term, 'Word explained', `/glossary/#${slugify(g.term)}`, g.also ?? '', g.text]),
    ],
    countries: raw.countries.map((c) => [c.iso3, c.slug, c.name, otherNames(c.num, [...c.aliases, ...(countryWords[c.iso3] ?? [])]).filter((n) => n !== c.name), c.city, c.region]),
    areas: raw.countries.map((c) => {
      const list = raw.areas[c.iso3]?.areas ?? [], kind = (t: string) => t.split('|')[0];
      const n = new Map<string, number>();
      list.forEach((a) => n.set(kind(a.type), (n.get(kind(a.type)) ?? 0) + 1));
      const usual = [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
      return [usual, list.map((a) => {
        // "Copperbelt Province" adds nothing to "Copperbelt".
        const alt = a.alt.filter((x) => x.toLowerCase() !== `${a.name} ${kind(a.type)}`.toLowerCase()).join(' | ');
        const row = [a.name, alt, a.id === slugify(a.name) ? '' : a.id, kind(a.type) === usual ? '' : kind(a.type)];
        while (row.length > 1 && !row.at(-1)) row.pop();
        return row as [string];
      })];
    }),
    topics: raw.topics.map((t) => [t.slug, t.name, topicWords[t.slug] ?? '', t.indicators]),
    measures: [
      ...Object.values(raw.indicators).map((i) => second(surveyed(i, measure(i.key, i.label, i.unit, i.decimals, i.kind === 'estimate', i.series, i.range)))),
      ...['population', 'gdp_per_head', 'fertility', 'under15', 'urban', 'birth_rate'].flatMap((k) => (raw.people[k] ? [bankNamed(k, { ...measure(k, raw.people[k].label, raw.people[k].unit, raw.people[k].decimals, true, raw.people[k].series), page: 'atlas' as const })] : [])),
    ],
    events: [
      ...raw.events.map((e): FindIndex['events'][number] => {
        const r = running(e), total = r?.counts.at(-1);
        return [e.disease, e.latest.date, e.countries.length ? e.countries : e.latest.named ?? [], e.notices.length, e.regional ? 'region' : '', eventId(e.key), ...(total ? [[total.cases, total.deaths, total.at, r!.of]] : [])] as FindIndex['events'][number];
      }),
      ...raw.wider.map((w): FindIndex['events'][number] => [w.disease, w.latest.date, w.named, w.notices.length, 'world', 'wider']),
    ],
    notices: raw.countries.flatMap((c, i) => {
      const n = raw.noticesOf(c.iso3);
      return [
        ...n.own.map((e): FindIndex['notices'][number] => [i, e.disease, e.latest.date, '', eventId(e.key), ...(e.over ? [1 as const] : [])] as FindIndex['notices'][number]),
        ...n.regional.map((e): FindIndex['notices'][number] => [i, e.disease, e.latest.date, 'region', '']),
        ...n.wider.map((w): FindIndex['notices'][number] => [i, w.disease, w.date, 'world', 'wider']),
      ];
    }),
    near: Object.fromEntries(raw.countries.flatMap((c, i) => {
      const says = nextDoorLine(neighbours(c.iso3).flatMap((iso) => {
        const n = raw.noticesOf(iso), name = theName(raw.countries.find((x) => x.iso3 === iso)?.name ?? iso);
        return [...n.own.map((e) => ({ name, disease: e.disease, date: e.latest.date, scope: 'country' as const, ...(e.over && { over: e.over.said }) })), ...n.regional.map((e) => ({ name, disease: e.disease, date: e.latest.date, scope: 'region' as const }))];
      }), raw.now);
      return says ? [[i, says]] : [];
    })),
    since: raw.since,
  };
}
