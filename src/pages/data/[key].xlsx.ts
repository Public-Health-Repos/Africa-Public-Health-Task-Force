import type { APIRoute, GetStaticPaths } from 'astro';
import { tables, tableOf, xlsxOf } from '../../lib/opendata';

/** The same tables as Excel files, which open correctly whatever language Excel is set to. */
export const getStaticPaths: GetStaticPaths = () => tables.map((t) => ({ params: { key: t.id } }));
export const GET: APIRoute = ({ params }) =>
  new Response(new Uint8Array(xlsxOf(tableOf.get(params.key!)!)), { headers: { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' } });
