import countriesRaw from '../data/countries.json';
import indicatorsRaw from '../data/generated/indicators.json';
import methodChangesRaw from '../data/method-changes.json';
import ihrRaw from '../data/generated/ihr.json';
import signalsRaw from '../data/generated/signals.json';
import rainfallRaw from '../data/generated/rainfall.json';
import statusRaw from '../data/generated/status.json';
import reviewRaw from '../data/generated/review.json';
import type { Gap } from './secondview.ts';
import { olderAmong } from './ages.ts';
import { allForPages, byRow, type Remarks, type Signs } from './figures.ts';
import { everyName } from './match.ts';
import { countryWords } from '../data/otherwords.ts';
import names from '../data/country-names.json';
import { bankNamed, NOT_RATED } from './conditions.ts';
import { listed, theName } from './format.ts';
import { lanesOf, momentAt, type Shown } from './replay.ts';

export interface Country {
  iso3: string;
  num: string;
  name: string;
  slug: string;
  city: string;
  lat: number;
  lon: number;
  region: 'North' | 'West' | 'Central' | 'East' | 'Southern';
  aliases: string[];
}
export const countries = (countriesRaw as Country[]).slice().sort((a, b) => a.name.localeCompare(b.name));
export const byIso = new Map(countries.map((c) => [c.iso3, c]));
/** Everything a country is called: our names, the French and Portuguese ones and what people say for short, for the box that finds a row in a table. */
export const placeText = (c: Country): string => {
  const n = (names.countries as Record<string, { fr: string; pt: string }>)[c.iso3];
  return everyName(c, [n?.fr, n?.pt, ...(countryWords[c.iso3] ?? [])]);
};
export const regions = ['North', 'West', 'Central', 'East', 'Southern'] as const;

export interface Indicator {
  key: string;
  code: string;
  label: string;
  unit: string;
  /** Catalogue group, see `families`. */
  group: string;
  /** 'worse' = higher is worse; 'better' = higher is better. */
  dir: 'worse' | 'better';
  kind: 'estimate' | 'reported';
  decimals: number;
  sex: boolean;
  bySex?: { F: Record<string, [number, number][]>; M: Record<string, [number, number][]> };
  /** Date WHO last changed any value in this indicator (YYYY-MM-DD). */
  sourceUpdated?: string;
  /** When we last read this indicator. Older than the rest when a new version failed or was held back. */
  fetchedAt?: string;
  /** WHO's own lower and upper bounds, [year, low, high], for the measures that have them. */
  range?: Record<string, [number, number, number][]>;
  /** The same for women and for men, where WHO gives it. */
  rangeBySex?: { F: Record<string, [number, number, number][]>; M: Record<string, [number, number, number][]> };
  /** The year of each country's last survey, for tobacco: WHO calls its figures for later years projections (projected.ts). */
  lastSurvey?: Record<string, number>;
  /** The countries where WHO counts only smoking and not other tobacco. */
  smokingOnly?: string[];
  /** WHO's own warning about a country's figures, in its words: { MUS: 'Most recent input data is before 2000, interpret with caution' }. */
  caution?: Record<string, string>;
  /** Only in `published`: the sign WHO prints in front of a figure or of an end of its range, and its remarks, row by row (scripts/lib/parse.mjs). */
  signs?: Signs;
  signsBySex?: { F: Signs; M: Signs };
  remarks?: Remarks;
  remarksBySex?: { F: Remarks; M: Remarks };
  source: string;
  sourceUrl: string;
  api: string;
  series: Record<string, [number, number][]>;
}
/** WHO's figures to the last digit, with its signs and remarks beside them. The files for download hand them on as they are. */
export const published: Record<string, Indicator> = Object.fromEntries(Object.entries(indicatorsRaw.indicators as unknown as Record<string, Indicator>).map(([key, m]) => [key, byRow(m)]));
/** The same figures for the pages: a sign travels inside its number (atmost.ts), and a figure that WHO itself prints as "0" is 0. */
export const indicators: Record<string, Indicator> = allForPages(published);
/** Where the World Bank's figure for the same country and year is far from WHO's (secondview.ts), from the last nightly review. */
export const gaps: Gap[] = (reviewRaw.checks as { gaps?: Gap[] }[]).flatMap((c) => c.gaps ?? []);
export const indicatorsFetchedAt = indicatorsRaw.fetchedAt;
/** When one WHO measure was read: earlier than the others when its newest version could not be used. */
export const readAt = (key: string): string => indicators[key]?.fetchedAt ?? indicatorsFetchedAt;
/** WHO's published range around one figure, or null when WHO gives none. */
export function rangeOf(key: string, iso: string, year?: number): { lo: number; hi: number } | null {
  const r = indicators[key]?.range?.[iso];
  const y = year ?? indicators[key]?.series[iso]?.at(-1)?.[0];
  const hit = r?.find(([x]) => x === y);
  return hit ? { lo: hit[1], hi: hit[2] } : null;
}
export const indicatorList = Object.values(indicators);

/** The six families every indicator and topic belongs to. `slot` picks its colour. */
export const families = [
  { id: 'Infectious diseases', short: 'Infectious', slot: 2, blurb: 'Malaria, tuberculosis, HIV, hepatitis and the neglected tropical diseases.' },
  { id: 'Vaccine-preventable diseases', short: 'Vaccine-preventable', slot: 4, blurb: 'Measles, diphtheria, tetanus, rubella, yellow fever and the coverage that prevents them.' },
  { id: 'Chronic diseases', short: 'Chronic', slot: 1, blurb: 'Heart disease, cancer, diabetes, lung disease, hypertension and mental health.' },
  { id: 'Risk factors and environment', short: 'Risk factors', slot: 5, blurb: 'Obesity, tobacco, alcohol, air pollution, roads, water and sanitation.' },
  { id: 'Mothers, children and nutrition', short: 'Mothers and children', slot: 6, blurb: 'Maternal, newborn and child survival, stunting and anaemia.' },
  { id: 'Life expectancy and health systems', short: 'Health systems', slot: 3, blurb: 'How long people live, and the workforce, coverage and money behind their care.' },
] as const;
export const familyOf = (group: string) => families.find((f) => f.id === group) ?? families[0];

/** Light catalogue entry (no series) for client-side pickers. */
export const catalogue = indicatorList.map(({ key, label, unit, group, dir, kind, decimals, sex, code, sourceUpdated }) => ({ key, label, unit, group, dir, kind, decimals, sex, code, sourceUpdated }));

/** First and last year an indicator covers. */
export function span(key: string): [number, number] {
  const ys = Object.values(indicators[key].series).flatMap((s) => [s[0][0], s.at(-1)![0]]);
  return [Math.min(...ys), Math.max(...ys)];
}

/** Years for which at least 80% as many countries reported as in the best year. A total of fewer would mislead. */
export function fullYears(key: string): number[] {
  const counts = new Map<number, number>();
  for (const s of Object.values(indicators[key].series)) for (const [y] of s) counts.set(y, (counts.get(y) ?? 0) + 1);
  const most = Math.max(...counts.values());
  return [...counts].filter(([, n]) => n >= most * 0.8).map(([y]) => y).sort((a, b) => a - b);
}
/** Newest year that most of an indicator's countries have reported, so a half-reported year is not ranked. */
export const fullYear = (key: string): number => fullYears(key).at(-1)!;
/** Every year in which at least one country has a figure. */
export const anyYears = (key: string): number[] => [...new Set(Object.values(indicators[key].series).flatMap((s) => s.map(([y]) => y)))].sort((a, b) => a - b);

/** Values for one exact year. */
export function atYear(key: string, year: number): Record<string, { year: number; value: number }> {
  const out: Record<string, { year: number; value: number }> = {};
  for (const [iso, s] of Object.entries(indicators[key].series)) {
    const hit = s.find(([y]) => y === year);
    if (hit) out[iso] = { year, value: hit[1] };
  }
  return out;
}

/** True when a count (cases, deaths, people) rather than a rate: counts are summed, rates take the median. */
export const isCount = (key: string) => /^(reported cases|estimated deaths|people)$/.test(indicators[key].unit);

/**
 * Measures whose figures jumped almost everywhere at once in one year (src/data/method-changes.json).
 * That points to a new method, not to a change in people's health, so figures before that year are
 * never compared with figures from it. The source review looks for such jumps every night; a person
 * adds them to the file.
 */
const methodChanges = methodChangesRaw as Record<string, { from: number; note: string }>;
export const newMethod = (key: string) => methodChanges[key] ?? null;
/** Can two years of one measure be compared? */
export const comparable = (key: string, a: number, b: number): boolean => {
  const m = methodChanges[key];
  return !m || (a < m.from) === (b < m.from);
};
/** Measures where a higher figure is neither simply better nor simply worse, so no country is called one or the other on them. conditions.ts says why. */
export const notRated: ReadonlySet<string> = new Set(Object.keys(NOT_RATED));

export { sparkPath } from './spark.ts';

/** Latest available value per country, within `maxAge` years of the newest year in the indicator. */
export function latestMap(key: string, maxAge = 3): { year: number; values: Record<string, { year: number; value: number }> } {
  const ind = indicators[key];
  const newest = Math.max(...Object.values(ind.series).map((s) => s.at(-1)![0]));
  const values: Record<string, { year: number; value: number }> = {};
  for (const [iso, s] of Object.entries(ind.series)) {
    const [year, value] = s.at(-1)!;
    if (newest - year <= maxAge) values[iso] = { year, value };
  }
  return { year: newest, values };
}

export function latest(key: string, iso: string): { year: number; value: number } | null {
  const s = indicators[key]?.series[iso];
  if (!s?.length) return null;
  const [year, value] = s.at(-1)!;
  return { year, value };
}

export function seriesOf(key: string, iso: string): [number, number][] {
  return indicators[key]?.series[iso] ?? [];
}

/** Continental roll-up per year: total for counts, median for rates and percentages. */
export function continental(key: string, how: 'sum' | 'median', minCountries = 30): [number, number][] {
  const byYear = new Map<number, number[]>();
  for (const s of Object.values(indicators[key].series)) for (const [y, v] of s) byYear.set(y, [...(byYear.get(y) ?? []), v]);
  return [...byYear.entries()]
    .filter(([, vs]) => vs.length >= minCountries)
    .sort((a, b) => a[0] - b[0])
    .map(([y, vs]) => {
      if (how === 'sum') return [y, vs.reduce((a, b) => a + b, 0)] as [number, number];
      const sorted = vs.slice().sort((a, b) => a - b);
      const m = sorted.length / 2;
      return [y, sorted.length % 2 ? sorted[Math.floor(m)] : (sorted[m - 1] + sorted[m]) / 2] as [number, number];
    });
}

export function median(vs: number[]): number {
  const s = vs.slice().sort((a, b) => a - b);
  const m = s.length / 2;
  // Added up in a computer, 37.2 and 37.5 have their middle at 37.349999999999994, which would be printed as 37.3.
  return s.length % 2 ? s[Math.floor(m)] : Number(((s[m - 1] + s[m]) / 2).toPrecision(15));
}

// ---- IHR readiness -------------------------------------------------------
interface Readiness {
  fetchedAt: string;
  label: string;
  unit: string;
  source: string;
  /** The page for people. The scores are read from WHO's data service, under its code. */
  sourceUrl: string;
  api?: string;
  code?: string;
  latestYear: number;
  capacities: Record<string, string>;
  /** In how many countries WHO's own score for an area differs from its questions, or is missing. */
  corrected: Record<string, number>;
  /** `caps`: the averages we work out from WHO's questions. `who`: WHO's own score for each area, where it gives one. */
  countries: Record<string, { total: [number, number][]; capYear: number; caps: Record<string, number>; who?: Record<string, number> }>;
}
/**
 * `official` lists the scores for an area where WHO's own differs from the average of its questions by more than one point:
 * { KEN: { C15: 20 }, SDN: { C15: null } }. Null: WHO gives none. A copy of an older day lacks WHO's scores, and has no such list.
 */
export const ihr: Readiness & { api: string; code: string; official?: Record<string, Record<string, number | null>> } = (() => {
  const raw = ihrRaw as unknown as Readiness;
  const known = Object.values(raw.countries).some((c) => c.who);
  const official = Object.fromEntries(Object.entries(raw.countries).flatMap(([iso, { caps, who }]) => {
    const odd = who ? Object.entries(caps).filter(([area, ours]) => who[area] == null || Math.abs(who[area] - ours) > 1).map(([area]) => [area, who[area] ?? null]) : [];
    return odd.length ? [[iso, Object.fromEntries(odd)]] : [];
  }));
  return { ...raw, api: raw.api ?? 'https://ghoapi.azureedge.net/api/SDGIHR2021', code: raw.code ?? 'SDGIHR2021', ...(known && { official }) };
})();

export function ihrLatest(): Record<string, { year: number; value: number }> {
  const out: Record<string, { year: number; value: number }> = {};
  for (const [iso, c] of Object.entries(ihr.countries)) {
    const [year, value] = c.total.at(-1)!;
    if (ihr.latestYear - year <= 2) out[iso] = { year, value };
  }
  return out;
}

// ---- Outbreak signals ----------------------------------------------------
export { everNamed, findable, inText, isNamed, endedIn, isOver } from './events.ts';
export type { Signal, WiderNotice, OutbreakEvent, CountryEvent, CountryNotices } from './events.ts';
export const signals = signalsRaw as unknown as { fetchedAt: string; source: string; sourceUrl: string; scanned: number; inWindow: number; items: Signal[]; wider: WiderNotice[] };

/** Every outbreak on record, newest notice first. The rules are in events.ts. */
export const outbreakEvents = (): OutbreakEvent[] => (grouped ??= groupNotices(signals.items));
let grouped: OutbreakEvent[] | undefined;
/** The outbreaks that named one country, with that country's own dates and counts. */
export const eventsOf = (iso: string): CountryEvent[] => eventsNaming(iso, outbreakEvents());
/** Every notice that names one country: its own, regional ones and wider ones. */
export const noticesOf = (iso: string): CountryNotices => noticesNaming(iso, outbreakEvents(), signals.items, signals.wider);

export interface WiderEvent { disease: string; named: string[]; latest: WiderNotice; notices: WiderNotice[] }
/** Wider notices grouped the same way as events. Never mixed with them. */
export function widerEvents(): WiderEvent[] {
  const out: WiderEvent[] = [];
  for (const w of signals.wider) {
    const same = out.find((e) => eventKey(e.disease) === eventKey(w.disease) && new Date(e.notices.at(-1)!.date).getTime() - new Date(w.date).getTime() <= 120 * 86_400_000);
    if (!same) out.push({ disease: w.disease, named: [...w.named], latest: w, notices: [w] });
    else {
      same.notices.push(w);
      for (const c of w.named) if (!same.named.includes(c)) same.named.push(c);
    }
  }
  return out;
}

/** The day the notices were read. Counted in whole days, so that the hour of a refresh never decides whether a notice is recent. */
const readOn = new Date(signals.fetchedAt.slice(0, 10)).getTime();
/** Events with a WHO notice in the `days` before the snapshot was taken. */
export function recentEvents(days = 120): OutbreakEvent[] {
  const ref = readOn;
  return outbreakEvents().filter((e) => (ref - new Date(e.latest.date).getTime()) / 86_400_000 <= days);
}

const recentNotices = (days: number) => signals.items.filter((s) => (readOn - new Date(s.date).getTime()) / 86_400_000 <= days);
/** Countries with a notice of their own in the last `days` days. */
export const recentCountries = (days = 120): string[] => [...new Set(recentNotices(days).flatMap((s) => s.countries))];
/** Countries named in the text of a regional notice in the last `days` days, and in no notice of their own. */
export function recentRegional(days = 120): string[] {
  const own = new Set(recentCountries(days));
  return [...new Set(recentNotices(days).flatMap((s) => s.named ?? []))].filter((c) => !own.has(c));
}
/** Every country named in a notice of the last `days` days, in the title or in the text of a regional one. */
export const recentNamed = (days = 120): string[] => [...recentCountries(days), ...recentRegional(days)];
/** How a map shows those of the last 120 days: with an outbreak of their own that is not over, named in a regional notice, or declared over since. */
export const recentShown = (): Record<string, Shown> => momentAt(lanesOf(outbreakEvents()), signals.fetchedAt.slice(0, 10)).shown;
/** " The outbreak in Nigeria has since been declared over." The countries with a recent notice of their own that the map no longer shows as such. */
export function saidOver(): string {
  const now = recentShown(), done = recentCountries().filter((iso) => now[iso] && now[iso] !== 'own').map((iso) => theName(byIso.get(iso)!.name)).sort();
  return done.length ? ` The ${done.length === 1 ? 'outbreak' : 'outbreaks'} in ${listed(done)} ${done.length === 1 ? 'has' : 'have'} since been declared over.` : '';
}

// ---- Rainfall ------------------------------------------------------------
export const rainfall = rainfallRaw as unknown as {
  fetchedAt: string;
  source: string;
  sourceUrl: string;
  today: string;
  unit: string;
  /** A day the weather service sent no figure for is null, never zero. */
  cities: { iso3: string; city: string; days: [string, number | null][] }[];
};

export function rainSummary() {
  return rainfall.cities.map((c) => {
    const past = c.days.filter(([d]) => d < rainfall.today);
    const next = c.days.filter(([d]) => d >= rainfall.today);
    const sum = (a: [string, number | null][]) => Math.round(a.reduce((t, [, v]) => t + (v ?? 0), 0) * 10) / 10;
    const gaps = (a: [string, number | null][]) => a.filter(([, v]) => v == null).length;
    return {
      ...c, country: byIso.get(c.iso3)!, past30: sum(past), last7: sum(past.slice(-7)), next7: sum(next),
      wettest: Math.max(0, ...c.days.map(([, v]) => v ?? 0)), missing: gaps(past), missingNext: gaps(next),
    };
  });
}

// ---- How fresh is all this? ----------------------------------------------
export interface SourceStatus { lastSuccess?: string; lastAttempt?: string; ok: boolean; error?: string; carried?: Record<string, { since: string; why: string }>; held?: Record<string, unknown> }
export const sourceStatus = statusRaw as unknown as Record<string, SourceStatus>;
/**
 * The date in the bar at the top of every page: the older of the two sources most
 * pages rest on, so the bar never claims more than is true. A source that has
 * fallen more than three days behind the rest is counted separately.
 */
export const refreshedAt = [sourceStatus.signals?.lastSuccess ?? signals.fetchedAt, sourceStatus.indicators?.lastSuccess ?? indicatorsFetchedAt].sort()[0];
/** A sentence on those of these WHO measures that are older than the date beside them. Empty when there is none. */
export const olderMeasures = (keys: string[] = Object.keys(indicators), most?: number): string => olderAmong(olderOnes(keys), most);
export const olderOnes = (keys: string[] = Object.keys(indicators)): { name: string; read: string }[] => keys.flatMap((k) => {
  const since = sourceStatus.indicators?.carried?.[k]?.since;
  return indicators[k] && since && since < indicatorsFetchedAt.slice(0, 10) ? [{ name: indicators[k].label, read: since }] : [];
});
export const behind = Object.values(sourceStatus).filter((s) => !s.lastSuccess || new Date(refreshedAt).getTime() - new Date(s.lastSuccess).getTime() > 3 * 86_400_000).length;

// ---- Demographics (World Bank) -------------------------------------------
import demographicsRaw from '../data/generated/demographics.json';
import subnationalRaw from '../data/generated/subnational.json';
import areasRaw from '../data/areas.json';
import { groupNotices, eventsNaming, noticesNaming, eventKey, type Signal, type WiderNotice, type OutbreakEvent, type CountryEvent, type CountryNotices } from './events.ts';

export interface Measure { code: string; label: string; unit: string; decimals: number; series: Record<string, [number, number][]> }
const bankRaw = demographicsRaw as unknown as { fetchedAt: string; source: string; sourceUrl: string; sourceUpdated: string; measures: Record<string, Measure> };
export const demographics = { ...bankRaw, measures: Object.fromEntries(Object.entries(bankRaw.measures).map(([key, m]) => [key, bankNamed(key, m)])) };
/** Latest value of a demographic measure for one country. */
export function demo(key: string, iso: string): { year: number; value: number } | null {
  const s = demographics.measures[key]?.series[iso];
  return s?.length ? { year: s.at(-1)![0], value: s.at(-1)![1] } : null;
}
/** Everyone who lives in the 54 countries, with the year of the newest of these figures. */
export const africaPopulation = () => {
  const all = countries.flatMap((c) => demo('population', c.iso3) ?? []);
  return { year: Math.max(...all.map((x) => x.year)), value: all.reduce((t, x) => t + x.value, 0) };
};

// ---- Provinces, regions and counties -------------------------------------
export interface Area { id: string; name: string; type: string; alt: string[] }
export const areas = areasRaw as unknown as Record<string, { box: number[]; areas: Area[] }>;
export const areaKey = (s: string) =>
  String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, 'and')
    .replace(/\b(province|region|state|county|district|governorate|city)\b/g, '').replace(/[^a-z0-9]/g, '');
/** Find an area of a country by any of its names. */
export function findArea(iso: string, name: string): Area | undefined {
  const k = areaKey(name);
  const list = areas[iso]?.areas ?? [];
  return list.find((a) => areaKey(a.name) === k) ?? list.find((a) => a.alt.some((n) => areaKey(n) === k));
}

/** Survey results below national level (DHS Program). Rows are [name, value, area id or null, low?, high?]. */
export type SubRow = [string, number, string | null, number?, number?];
export interface SubMeasure { key: string; label: string; unit: string; group: string; dir: 'worse' | 'better' | 'neutral'; decimals: number; code: string }
export const subnational = subnationalRaw as unknown as {
  fetchedAt: string; source: string; sourceUrl: string; catalogue: SubMeasure[];
  countries: Record<string, { surveys: Record<string, { year: number; label: string }>; measures: Record<string, { survey: string; rows: SubRow[] }[]> }>;
};
