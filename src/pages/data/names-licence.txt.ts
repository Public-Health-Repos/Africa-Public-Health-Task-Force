import type { APIRoute } from 'astro';
import licence from '../../data/unicode-licence.txt?raw';

/** The French and Portuguese country names come from Unicode, whose licence asks that this notice goes with them. */
export const GET: APIRoute = () => new Response(`The French and Portuguese names of countries in our files come from Unicode CLDR 48.\n\n${licence}`, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
