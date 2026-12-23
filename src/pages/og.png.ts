import type { APIRoute } from 'astro';
import { homeCard } from '../lib/cards';
import { png } from '../lib/drawcard';

/** The picture shown when the home page is shared, or a page without a picture of its own. */
export const GET: APIRoute = async () => new Response(new Uint8Array(await png(homeCard)), { headers: { 'content-type': 'image/png' } });
