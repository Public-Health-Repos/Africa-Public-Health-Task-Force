import type { APIRoute } from 'astro';
import { site } from '../site';
import { u } from '../lib/paths';

/** Lets phones add the site to the home screen with the task force mark. */
export const GET: APIRoute = () =>
  new Response(
    JSON.stringify({
      name: site.name,
      short_name: site.short,
      description: site.description,
      lang: 'en-GB',
      id: u('/'),
      scope: u('/'),
      start_url: u('/'),
      display: 'standalone',
      background_color: '#f6f3ec',
      theme_color: '#0f2a23',
      icons: [
        { src: u('/apple-touch-icon.png'), sizes: '180x180', type: 'image/png' },
        { src: u('/brand/mark.png'), sizes: '512x512', type: 'image/png' },
        { src: u('/favicon.svg'), sizes: 'any', type: 'image/svg+xml' },
      ],
      // Shown when someone holds a finger on the icon.
      shortcuts: [
        { name: 'Outbreaks today', url: u('/watch/') },
        { name: 'Choose a country', url: u('/watch/countries/') },
        { name: 'Download data', url: u('/data/') },
      ],
    }),
    { headers: { 'Content-Type': 'application/manifest+json' } },
  );
