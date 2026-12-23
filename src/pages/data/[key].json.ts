import type { APIRoute, GetStaticPaths } from 'astro';
import { indicators } from '../../lib/data';
import { measureFile } from '../../lib/measurefile';
import { limitFields } from '../../lib/signs.ts';

/** One small JSON file per measure, loaded on demand by the explorer. */
export const getStaticPaths: GetStaticPaths = () => Object.keys(indicators).map((key) => ({ params: { key } }));

export const GET: APIRoute = ({ params }) => {
  const file = measureFile(params.key!);
  // Figures that are only a limit: atMost [100] means that 100 stands for "fewer than 100".
  const limits = limitFields(params.key!, Object.values(file.series).flatMap((s) => s.map(([, v]) => v)));
  return new Response(JSON.stringify({ ...file, ...limits }), { headers: { 'content-type': 'application/json; charset=utf-8' } });
};
