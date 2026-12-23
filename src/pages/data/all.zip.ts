import type { APIRoute } from 'astro';
import { allZip } from '../../lib/opendata';

/** Everything in one file: every figure, the lists that go with it, and a note on how to read and credit it. */
export const GET: APIRoute = async () => new Response(new Uint8Array(await allZip()), { headers: { 'content-type': 'application/zip' } });
