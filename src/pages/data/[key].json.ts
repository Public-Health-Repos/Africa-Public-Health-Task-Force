import type { APIRoute, GetStaticPaths } from 'astro';
import { indicators, published, readAt } from '../../lib/data';
import { changed } from '../../lib/changed.ts';
import { citeMeasure } from '../../lib/credit.ts';
import { MEANINGS, PARTNERS, SOURCES } from '../../lib/dictionary.ts';
import { measureFile } from '../../lib/measurefile';
import { u } from '../../lib/paths';
import { site } from '../../site';

/** One small JSON file per measure, loaded on demand by the explorer. */
export const getStaticPaths: GetStaticPaths = () => Object.keys(indicators).map((key) => ({ params: { key } }));

export const GET: APIRoute = ({ params }) => {
  const key = params.key!, { official, note } = MEANINGS[key];
  const credit = citeMeasure({ source: 'who', official, partner: PARTNERS[key], updated: published[key].sourceUpdated, retrieved: (readAt(key) ?? '').slice(0, 10), by: site.name, page: new URL(u(`/data/?m=${key}`), import.meta.env.SITE).href });
  return new Response(JSON.stringify({ ...measureFile(key, published), note, source: SOURCES.who.name, terms: SOURCES.who.termsUrl, credit, whatWeChanged: changed(key, 'who') }), { headers: { 'content-type': 'application/json; charset=utf-8' } });
};
