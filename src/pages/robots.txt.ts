import type { APIRoute } from 'astro';
import { u } from '../lib/paths';

/**
 * What search engines may read, and where the sitemap is. They look for this file only at the root of a host, so it counts
 * once the site has a domain of its own. Until then the sitemap has to be given to each search engine by hand.
 */
export const GET: APIRoute = ({ site }) =>
  new Response(`User-agent: *\nAllow: /\nDisallow: ${u('/admin/')}\nDisallow: ${u('/members/')}\n\nSitemap: ${new URL(u('/sitemap-index.xml'), site).href}\n`, { headers: { 'Content-Type': 'text/plain' } });
