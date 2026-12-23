import type { APIRoute } from 'astro';
import { outbreaksJson } from '../../lib/opendata';

/** Every WHO outbreak notice that names an African country, for programs. The feed at /outbreaks.xml has the same list. */
export const GET: APIRoute = () => new Response(outbreaksJson(), { headers: { 'content-type': 'application/json; charset=utf-8' } });
