/** Population of every country, year by year, for pages that show a count per 100,000 people. */
import type { APIRoute } from 'astro';
import { demographics } from '../../lib/data';
export const GET: APIRoute = () => {
  const { source, sourceUrl, sourceUpdated, fetchedAt, measures } = demographics;
  const { code, label, unit, decimals, series } = measures.population;
  return new Response(JSON.stringify({ key: 'population', code, label, unit, group: 'People and economy', kind: 'estimate', decimals, sex: false, source, sourceUrl, sourceUpdated, fetchedAt, series }), { headers: { 'content-type': 'application/json; charset=utf-8' } });
};
