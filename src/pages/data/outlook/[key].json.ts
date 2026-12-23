import type { APIRoute, GetStaticPaths } from 'astro';
import { fitted, fittedBy, payload } from '../../../lib/outlooks';

/** One file per measure on the Road to 2030: figures, WHO's ranges and the past errors behind the futures. */
export const getStaticPaths: GetStaticPaths = () => fitted.map((f) => ({ params: { key: f.m.key } }));
export const GET: APIRoute = ({ params }) =>
  new Response(JSON.stringify(payload(fittedBy.get(params.key!)!)), { headers: { 'content-type': 'application/json; charset=utf-8' } });
