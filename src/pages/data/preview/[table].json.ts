import type { APIRoute, GetStaticPaths } from 'astro';
import { tables, tableOf, cardOf, newestMatrix } from '../../../lib/opendata';

/** What /data/ shows about a table before anyone downloads it. Loaded when a reader chooses it. */
export const getStaticPaths: GetStaticPaths = () => [...tables.map((t) => t.id), 'newest'].map((table) => ({ params: { table } }));
export const GET: APIRoute = async ({ params }) =>
  new Response(params.table === 'newest' ? newestMatrix() : JSON.stringify(await cardOf(tableOf.get(params.table!)!)), { headers: { 'content-type': 'application/json; charset=utf-8' } });
