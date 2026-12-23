import type { APIRoute, GetStaticPaths } from 'astro';
import { tables, tableOf, csvOf } from '../../lib/opendata';

/** Open data: every table on the site as a CSV file. What is in them is decided in src/lib/opendata.ts. */
export const getStaticPaths: GetStaticPaths = () => tables.map((t) => ({ params: { key: t.id } }));
export const GET: APIRoute = ({ params }) => new Response(csvOf(tableOf.get(params.key!)!), { headers: { 'content-type': 'text/csv; charset=utf-8' } });
