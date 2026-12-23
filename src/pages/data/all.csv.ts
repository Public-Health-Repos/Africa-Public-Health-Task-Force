import type { APIRoute } from 'astro';
import { allCsv } from '../../lib/opendata';

/** Every measure, country and year in one long table. */
export const GET: APIRoute = () => new Response(allCsv(), { headers: { 'content-type': 'text/csv; charset=utf-8' } });
