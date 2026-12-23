import type { APIRoute, GetStaticPaths } from 'astro';
import { indicators, ihr, byIso, signals } from '../../lib/data';

/** Open data: every dashboard table is downloadable as CSV. */
export const getStaticPaths: GetStaticPaths = () => [...Object.keys(indicators), 'ihr_spar', 'outbreak_signals'].map((key) => ({ params: { key } }));

const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

export const GET: APIRoute = ({ params }) => {
  const key = params.key!;
  const lines: string[] = [];
  if (key === 'outbreak_signals') {
    // regional: the notice is about the African Region as a whole. Its countries are named in the text, not the title.
    // The last three columns hold WHO's running total, where its summary gives one in the form that we read.
    lines.push('date,disease,countries_iso3,title,url,regional,named_in_text_iso3,counted_until,confirmed_cases,deaths_among_confirmed');
    for (const s of signals.items) lines.push([s.date, q(s.disease), q(s.countries.join(' ')), q(s.title), s.url, s.regional && !s.countries.length ? 'yes' : 'no', q((s.named ?? []).join(' ')), s.count?.at ?? '', s.count?.cases ?? '', s.count?.deaths ?? ''].join(','));
  } else if (key === 'ihr_spar') {
    lines.push('iso3,country,year,ihr_spar_average_score');
    for (const [iso, c] of Object.entries(ihr.countries)) for (const [y, v] of c.total) lines.push([iso, q(byIso.get(iso)?.name), y, v].join(','));
  } else {
    const ind = indicators[key];
    const sexes: [string, Record<string, [number, number][]>][] = [['both', ind.series]];
    if (ind.bySex) sexes.push(['female', ind.bySex.F], ['male', ind.bySex.M]);
    lines.push(`iso3,country,year,sex,value,indicator,unit,who_gho_code`);
    for (const [sex, series] of sexes) for (const [iso, s] of Object.entries(series)) for (const [y, v] of s) lines.push([iso, q(byIso.get(iso)?.name), y, sex, v, q(ind.label), q(ind.unit), ind.code].join(','));
  }
  return new Response(lines.join('\n') + '\n', { headers: { 'content-type': 'text/csv; charset=utf-8' } });
};
