import type { APIRoute, GetStaticPaths } from 'astro';
import { countries, byIso } from '../../../lib/data';
import { countryCsv } from '../../../lib/opendata';

/** Every measure for one country, in the same columns as every other measure file. */
export const getStaticPaths: GetStaticPaths = () => countries.map((c) => ({ params: { iso: c.iso3 } }));
export const GET: APIRoute = ({ params }) => new Response(countryCsv(byIso.get(params.iso!)!), { headers: { 'content-type': 'text/csv; charset=utf-8' } });
