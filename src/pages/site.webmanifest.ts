import type { APIRoute } from 'astro';
import { site } from '../site';
import { u } from '../lib/paths';

/** Lets phones add the site to the home screen with the task force mark. "minimal-ui" keeps the Back button, which a site of many pages needs. */
export const GET: APIRoute = () =>
  new Response(
    JSON.stringify({
      name: site.name,
      short_name: site.short,
      description: site.description,
      lang: 'en',
      id: u('/'),
      start_url: u('/'),
      scope: u('/'),
      display: 'minimal-ui',
      background_color: '#f6f3ec',
      theme_color: '#0f2a23',
      icons: [
        { src: u('/icon-192.png'), sizes: '192x192', type: 'image/png' },
        { src: u('/icon-512.png'), sizes: '512x512', type: 'image/png' },
        { src: u('/icon-cut-512.png'), sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        { src: u('/favicon.svg'), sizes: 'any', type: 'image/svg+xml' },
      ],
      // Press and hold the icon.
      shortcuts: [
        { name: 'Outbreak notices', url: u('/watch/') },
        { name: 'Countries', url: u('/watch/countries/') },
        { name: 'Draw your guess', url: u('/watch/guess/') },
      ],
    }),
    { headers: { 'Content-Type': 'application/manifest+json' } },
  );
