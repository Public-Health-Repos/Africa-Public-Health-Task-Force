import type { APIRoute, GetStaticPaths } from 'astro';
import { countries, byIso } from '../../../lib/data';
import { countryXlsx } from '../../../lib/opendata';

/** Every measure for one country as an Excel file: newest figures, year by year, all rows, and what it all means. */
export const getStaticPaths: GetStaticPaths = () => countries.map((c) => ({ params: { iso: c.iso3 } }));
export const GET: APIRoute = ({ params }) =>
  new Response(new Uint8Array(countryXlsx(byIso.get(params.iso!)!)), { headers: { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' } });
