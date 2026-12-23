import type { APIRoute, GetStaticPaths } from 'astro';
import { tables, tableOf, recordsOf, bankJson } from '../../lib/opendata';

/**
 * JSON for the tables that are not a WHO measure. WHO's measures are in [key].json.ts, which the data explorer
 * loads; population, the outbreak notices and the source review have files of their own.
 */
const own = new Set(['population', 'outbreak_signals', 'review']);
export const getStaticPaths: GetStaticPaths = () => tables.filter((t) => t.source !== 'who' && !own.has(t.id)).map((t) => ({ params: { table: t.id } }));
export const GET: APIRoute = ({ params }) => {
  const t = tableOf.get(params.table!)!;
  return new Response(t.source === 'bank' ? bankJson(t) : recordsOf(t), { headers: { 'content-type': 'application/json; charset=utf-8' } });
};
