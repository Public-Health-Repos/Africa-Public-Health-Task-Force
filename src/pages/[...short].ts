/** Short addresses (/zambia/, /malaria/, /outbreaks/): one small file each, which sends the reader on to the real page. */
import type { APIRoute } from 'astro';
import { shortcuts, type Shortcut } from '../lib/shortcuts';
import { u } from '../lib/paths';

// A short address must never take the place of a real page.
const real = new Set(Object.keys(import.meta.glob('./**/*.{astro,ts}')).map((p) => p.slice(2).replace(/\.(astro|ts)$/, '').replace(/\/index$/, '').split('/')[0]));

export const getStaticPaths = () => shortcuts.map((s) => {
  if (real.has(s.short)) throw new Error(`/${s.short}/ is a page of its own and cannot be a short address`);
  return { params: { short: `${s.short}/index.html` }, props: s };
});

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export const GET: APIRoute<Shortcut> = ({ props, site }) => {
  const to = u(props.to);
  const name = esc(props.name);
  return new Response(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${name}</title><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width">
<link rel="canonical" href="${new URL(to, site)}"><meta http-equiv="refresh" content="0;url=${to}">
<script>location.replace(${JSON.stringify(to)}.replace(/(#.*)?$/, function (h) { return location.search + (location.hash || h); }))</script></head>
<body><p>${name}: this page is at <a href="${to}">${new URL(to, site)}</a></p></body></html>
`, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
};
