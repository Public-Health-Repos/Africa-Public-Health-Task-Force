import type { APIRoute } from 'astro';
import { packageJson } from '../../lib/opendata';

/** Every file and column described for programs, in the Frictionless Data Package format. */
export const GET: APIRoute = async () => new Response(await packageJson(), { headers: { 'content-type': 'application/json; charset=utf-8' } });
