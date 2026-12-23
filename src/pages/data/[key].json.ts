import type { APIRoute, GetStaticPaths } from 'astro';
import { indicators } from '../../lib/data';
import { measureFile } from '../../lib/measurefile';

/** One small JSON file per indicator, loaded on demand by the explorer. */
export const getStaticPaths: GetStaticPaths = () => Object.keys(indicators).map((key) => ({ params: { key } }));

export const GET: APIRoute = ({ params }) => new Response(JSON.stringify(measureFile(params.key!)), { headers: { 'content-type': 'application/json; charset=utf-8' } });
