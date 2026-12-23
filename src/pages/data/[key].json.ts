import type { APIRoute, GetStaticPaths } from 'astro';
import { indicators, newMethod } from '../../lib/data';
import { limitFields } from '../../lib/signs.ts';

/** One small JSON file per indicator, loaded on demand by the explorer. */
export const getStaticPaths: GetStaticPaths = () => Object.keys(indicators).map((key) => ({ params: { key } }));

export const GET: APIRoute = ({ params }) => {
  const { source, sourceUrl, api, ...ind } = indicators[params.key!];
  // A year from which the figures cannot be compared with earlier ones, and why.
  const method = newMethod(params.key!);
  // Figures that are only a limit: atMost [100] means that 100 stands for "fewer than 100".
  const limits = limitFields(params.key!, Object.values(ind.series).flatMap((s) => s.map(([, v]) => v)));
  return new Response(JSON.stringify({ ...ind, ...(method && { newMethod: method }), ...limits }), { headers: { 'content-type': 'application/json; charset=utf-8' } });
};
