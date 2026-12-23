import type { APIRoute, GetStaticPaths } from 'astro';
import { indicators, newMethod } from '../../lib/data';

/** One small JSON file per indicator, loaded on demand by the explorer. */
export const getStaticPaths: GetStaticPaths = () => Object.keys(indicators).map((key) => ({ params: { key } }));

export const GET: APIRoute = ({ params }) => {
  const { source, sourceUrl, api, ...ind } = indicators[params.key!];
  // A year from which the figures cannot be compared with earlier ones, and why.
  const method = newMethod(params.key!);
  return new Response(JSON.stringify(method ? { ...ind, newMethod: method } : ind), { headers: { 'content-type': 'application/json; charset=utf-8' } });
};
