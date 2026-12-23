/** Population of every country, year by year, for pages that show a count per 100,000 people. */
import type { APIRoute } from 'astro';
import { demographics } from '../../lib/data';
export const GET: APIRoute = () => {
  const { source, sourceUrl, sourceUpdated, fetchedAt, measures } = demographics;
  return new Response(JSON.stringify({ source, sourceUrl, sourceUpdated, fetchedAt, series: measures.population.series }), { headers: { 'content-type': 'application/json' } });
};
