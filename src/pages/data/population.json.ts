/** Population of every country, year by year, for pages that show a count per 100,000 people. */
import type { APIRoute } from 'astro';
import { changed } from '../../lib/changed.ts';
import { citeMeasure } from '../../lib/credit.ts';
import { demographics } from '../../lib/data';
import { MEANINGS, SOURCES } from '../../lib/dictionary.ts';
import { u } from '../../lib/paths';
import { site } from '../../site';
export const GET: APIRoute = () => {
  const { source, sourceUrl, sourceUpdated, fetchedAt, measures } = demographics;
  const { code, label, unit, decimals, series } = measures.population;
  const { official, note } = MEANINGS.population;
  const credit = citeMeasure({ source: 'bank', official, updated: sourceUpdated, retrieved: fetchedAt.slice(0, 10), by: site.name, page: new URL(u('/data/?m=population'), import.meta.env.SITE).href });
  return new Response(JSON.stringify({ key: 'population', code, label, unit, group: 'People and economy', kind: 'estimate', note, decimals, sex: false, source, sourceUrl, terms: SOURCES.bank.termsUrl, credit, sourceUpdated, fetchedAt, whatWeChanged: changed('population', 'bank'), series }), { headers: { 'content-type': 'application/json; charset=utf-8' } });
};
