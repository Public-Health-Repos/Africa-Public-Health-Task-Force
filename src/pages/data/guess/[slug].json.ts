import type { APIRoute } from 'astro';
import { countries } from '../../../lib/data';
import { countryRounds } from '../../../lib/guessdata';
import { theName } from '../../../lib/format';

export const getStaticPaths = () => countries.map((c) => ({ params: { slug: c.slug }, props: { c } }));
/** One country's questions for "Draw your guess". Loaded when a reader chooses that country. */
export const GET: APIRoute = ({ props }) => {
  const c = props.c as (typeof countries)[number];
  return new Response(JSON.stringify({ slug: c.slug, name: theName(c.name), rounds: countryRounds(c.iso3) }), { headers: { 'content-type': 'application/json' } });
};
