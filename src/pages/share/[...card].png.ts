import type { APIRoute, GetStaticPaths } from 'astro';
import { getCollection } from 'astro:content';
import { ARTICLES, articleCard, fixedCards, type Card } from '../../lib/cards';
import { png } from '../../lib/drawcard';

let waiting: Card[] = [];
const drawn = new Map<string, Promise<Buffer>>();

/** One picture for each country, disease, menu page and article, shown when its address is shared. */
export const getStaticPaths = (async () => {
  const articles = await Promise.all((Object.keys(ARTICLES) as (keyof typeof ARTICLES)[]).map(async (folder) => (await getCollection(folder)).map((e) => articleCard(folder, e.id, e.data.title))));
  waiting = [...fixedCards(), ...articles.flat()];
  return waiting.map((card) => ({ params: { card: card.file.replace(/^\/share\/|\.png$/g, '') }, props: { card } }));
}) satisfies GetStaticPaths;

export const GET: APIRoute<{ card: Card }> = async ({ props }) => {
  // While the site is built, the first request starts them all, so that they are drawn side by side.
  if (import.meta.env.PROD) for (const c of waiting.splice(0)) drawn.set(c.file, png(c));
  return new Response(new Uint8Array(await (drawn.get(props.card.file) ?? png(props.card))), { headers: { 'content-type': 'image/png' } });
};
