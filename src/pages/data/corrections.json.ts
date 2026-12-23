import type { APIRoute } from 'astro';
import { corrections } from '../../data/corrections';

/** The corrections log as data, so that anyone reusing our figures can check for errors by machine. */
export const GET: APIRoute = () =>
  new Response(JSON.stringify({ about: 'Every error found on this site, newest first.', corrections }, null, 1), { headers: { 'content-type': 'application/json; charset=utf-8' } });
