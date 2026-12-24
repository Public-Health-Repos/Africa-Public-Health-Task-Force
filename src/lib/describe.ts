/**
 * The same tables described for machines, in the two languages they read:
 *   - datapackage.json, the Frictionless Data Package (https://datapackage.org), for R, Python and data portals;
 *   - schema.org DataCatalog and Dataset, for search engines (Google Dataset Search needs a name and a description).
 *
 * Only facts from the tables go in. No data in here, so both are tested on tables made up for the purpose
 * (tests/opendata.test.mjs).
 */
import { SOURCES, sourceLine, type Column, type SourceId } from './dictionary.ts';
import { ORIGIN, type FileKind } from './conditions.ts';

export interface FileFacts { url: string; bytes: number }
export interface TableFacts {
  id: string;
  title: string;
  text: string;
  note?: string;
  /** What we changed in the publisher's data (changed.ts). */
  changed?: string;
  topic: string;
  source: SourceId;
  /** For our own tables: whose figures they rest on, and whose stand inside them, under their own terms. */
  from?: { title: string; path: string }[];
  inside?: SourceId;
  /** For a publisher's table whose main figures we worked out from its rows: that, in a sentence. */
  made?: string;
  /** The publisher's name for it, where it is one measure. */
  official?: string;
  unit?: string;
  kind?: FileKind;
  years?: [number, number];
  countries?: number;
  api: string;
  about?: string;
  columns: Column[];
  key: string[];
  rows: number;
  /** The day the publisher last changed a figure, and the day we last read them. */
  updated?: string;
  retrieved: string;
  csv: FileFacts;
  xlsx?: FileFacts;
  json?: FileFacts;
}
export interface PackageFacts { name: string; title: string; text: string; home: string; publisher: string; date: string }

const TOTAL = 54;
const licence = (id: SourceId) => ({ title: SOURCES[id].terms, path: SOURCES[id].termsUrl, ...(SOURCES[id].terms === 'CC BY 4.0' ? { name: 'CC-BY-4.0' } : {}) });
/** Our own work is under one licence, and a publisher's figures inside it stay under another. A file with figures of both publishers has both too. */
const licences = (t: TableFacts) => (t.source === 'mixed' ? [licence('who'), licence('bank')] : [...new Set([t.source, ...(t.inside ? [t.inside] : [])])].map(licence));
/** A file with the figures of both names both, so that a list of sources is never shorter than what is inside. */
const publishers = (t: TableFacts): SourceId[] => (t.source === 'mixed' ? ['who', 'bank'] : t.source === 'own' ? (t.inside ? [t.inside] : []) : [t.source]);
const covers = (t: TableFacts) => (t.years ? `${t.countries} of ${TOTAL} African countries, ${t.years[0]} to ${t.years[1]}` : `${TOTAL} African countries`);

/** One sentence more than the page shows: a description has to make sense on its own in a list of search results. */
export function longText(t: TableFacts): string {
  const from = t.made ?? (t.source === 'own' ? 'Prepared by the Africa Public Health Task Force.' : `Published by ${SOURCES[t.source].name.replace(/^World/, 'the World')}.`);
  return [t.text, t.unit ? `Unit: ${t.unit}.` : '', t.kind ? `${ORIGIN[t.id]?.kind ?? (t.kind === 'estimate' ? 'Estimates' : 'Figures reported by governments')} for ${covers(t)}.` : '', t.note ?? '', from].filter(Boolean).join(' ');
}

/** Columns that hold one of a few fixed words, or nothing. A program can then refuse a word it does not know. */
export const WORDS: Record<string, string[]> = {
  sex: ['both', 'female', 'male'],
  kind: ['estimate', 'projection', 'country report', 'worked out from country reports', 'country report or estimate'],
  value_is: ['less than', 'more than'],
  latest_value_is: ['less than', 'more than'],
  start_value_is: ['less than', 'more than'],
  low_is: ['less than', 'more than'],
  high_is: ['less than', 'more than'],
  regional: ['yes', 'no'],
  scope: ['country', 'region', 'wider'],
  day_type: ['past', 'forecast'],
  goal_is: ['at most', 'at least'],
  meets_goal_now: ['yes', 'no', 'too close to call'],
  chance_is: ['less than', 'more than'],
  inside_range: ['yes', 'no'],
  scale: ['ln(rate)', 'ln(p/(1-p))'],
};
const field = (c: Column, key: string[]) => {
  const constraints = { ...(key.includes(c.name) ? { required: true } : {}), ...(WORDS[c.name] ? { enum: WORDS[c.name] } : {}), ...(c.name === 'iso3' ? { pattern: '[A-Z]{3}' } : {}) };
  return { name: c.name, type: c.type, description: c.text, ...(Object.keys(constraints).length ? { constraints } : {}) };
};

/** `inside`: the files lie beside the description, as in all.zip. Paths are relative in both cases, as the standard asks. */
export function datapackage(tables: TableFacts[], p: PackageFacts) {
  const names = new Set(tables.map((t) => t.id));
  return {
    $schema: 'https://datapackage.org/profiles/2.0/datapackage.json',
    name: p.name,
    id: `${p.home}datapackage.json`,
    title: p.title,
    description: p.text,
    homepage: p.home,
    version: p.date.replaceAll('-', '.'),
    created: `${p.date}T00:00:00Z`,
    contributors: [{ title: p.publisher, path: p.home, roles: ['publisher'] }],
    keywords: ['health', 'Africa', 'open data', 'countries', 'time series'],
    licenses: [...new Map(tables.flatMap(licences).map((x) => [x.path, x])).values()],
    sources: [...new Map(tables.flatMap(publishers).map((id) => [id, { title: SOURCES[id].name, path: SOURCES[id].home }])).values()],
    resources: tables.map((t) => ({
      name: t.id,
      type: 'table',
      path: `${t.id}.csv`,
      title: t.title,
      description: [longText(t), t.changed].filter(Boolean).join(' '),
      format: 'csv',
      mediatype: 'text/csv',
      encoding: 'utf-8',
      bytes: t.csv.bytes,
      licenses: licences(t),
      ...(t.source === 'own' ? (t.from ? { sources: t.from } : {}) : t.source === 'mixed' ? { sources: publishers(t).map((id) => ({ title: SOURCES[id].name, path: SOURCES[id].home })) } : { sources: [{ title: sourceLine(t.source, t.official), path: t.api }] }),
      schema: {
        $schema: 'https://datapackage.org/profiles/2.0/tableschema.json',
        fields: t.columns.map((c) => field(c, t.key)),
        missingValues: [''],
        ...(t.key.length ? { primaryKey: t.key } : {}),
        ...(t.id !== 'countries' && names.has('countries') && t.columns.some((c) => c.name === 'iso3') ? { foreignKeys: [{ fields: ['iso3'], reference: { resource: 'countries', fields: ['iso3'] } }] } : {}),
      },
    })),
  };
}

const TYPES = { csv: 'text/csv', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', json: 'application/json' } as const;
const ORGANISATION: Partial<Record<SourceId, { name: string; url: string }>> = {
  who: { name: 'World Health Organization', url: 'https://www.who.int/' },
  espar: { name: 'World Health Organization', url: 'https://www.who.int/' },
  news: { name: 'World Health Organization', url: 'https://www.who.int/' },
  bank: { name: 'World Bank', url: 'https://www.worldbank.org/' },
  rain: { name: 'Open-Meteo', url: 'https://open-meteo.com/' },
};

export function catalogue(tables: TableFacts[], p: PackageFacts) {
  const us = { '@type': 'Organization', name: p.publisher, url: p.home.replace(/data\/$/, '') };
  return {
    '@context': 'https://schema.org',
    '@type': 'DataCatalog',
    '@id': p.home,
    name: p.title,
    description: p.text,
    url: p.home,
    inLanguage: 'en',
    publisher: us,
    dataset: tables.map((t) => {
      // Scores that we worked out from a publisher's rows are ours, and rest on the publisher's.
      const maker = t.made ? undefined : ORGANISATION[t.source];
      const terms = licences(t).map((x) => x.path), rests = t.from?.map((x) => x.path) ?? (t.made ? [SOURCES[t.source].home] : undefined);
      return {
        '@type': 'Dataset',
        '@id': `${p.home}?m=${t.id}`,
        name: `${t.title}, African countries${t.years ? `, ${t.years[0]} to ${t.years[1]}` : ''}`,
        description: longText(t),
        url: `${p.home}?m=${t.id}`,
        ...(t.about ? { sameAs: t.about } : {}),
        license: terms.length === 1 ? terms[0] : terms,
        ...(rests ? { isBasedOn: rests } : {}),
        creator: maker ? { '@type': 'Organization', ...maker } : us,
        publisher: us,
        isAccessibleForFree: true,
        ...(t.years ? { temporalCoverage: `${t.years[0]}/${t.years[1]}` } : {}),
        spatialCoverage: { '@type': 'Place', name: 'Africa' },
        dateModified: t.updated ?? t.retrieved,
        ...(t.unit ? { variableMeasured: { '@type': 'PropertyValue', name: t.official ?? t.title, unitText: t.unit } } : {}),
        distribution: (['csv', 'xlsx', 'json'] as const).flatMap((k) => {
          const f = t[k];
          return f ? [{ '@type': 'DataDownload', encodingFormat: TYPES[k], contentUrl: f.url, contentSize: `${Math.max(1, Math.round(f.bytes / 1000))} KB` }] : [];
        }),
      };
    }),
  };
}
