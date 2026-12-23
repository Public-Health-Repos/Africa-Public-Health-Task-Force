/*
 * Keeps the pages a reader opens on their own device, so that they open again without a connection.
 *
 * With a connection the reader gets the newest page. A saved copy is used only when the network does not answer,
 * and it says that it is a saved copy and from which day (src/scripts/fresh.ts). Files whose names change
 * whenever their contents change (_astro/) are taken from the device first, which also saves data.
 * The members' area and the admin area are never kept. Tested in tests/offline.test.mjs.
 *
 * Other sites share this web address, so every cache of ours starts with "aphtf-" and no other is touched.
 */
const PAGES = 'aphtf-pages-1', FILES = 'aphtf-files-1', CORE = 'aphtf-core-1';
const MAX_PAGES = 40, MAX_FILES = 400, PATIENCE = 8000;
const base = new URL('./', self.location.href).pathname;
const OFFLINE = `${base}offline.html`;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CORE).then((c) => c.addAll([OFFLINE, `${base}favicon.svg`].map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('aphtf-') && ![PAGES, FILES, CORE].includes(k)) await caches.delete(k);
    // The browser may ask for a page while this script is still starting.
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
    await self.clients.claim();
  })());
});

/** What an address is to us: a page, a file whose name changes with its contents, another file a page needs, or nothing to keep. */
function kind(href) {
  const url = new URL(href, self.location.href);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(base)) return '';
  const path = url.pathname.slice(base.length);
  if (/^(admin|members)(\/|$)/.test(path) || path === 'sw.js' || path === 'offline.html') return '';
  if (/^_astro\//.test(path)) return 'fixed';
  // "/watch" is "/watch/" written in a hurry.
  if (/(^|\/|\.html)$/.test(path) || !/\.\w+$/.test(path)) return 'page';
  return /\.(json|svg|png|jpe?g|webp|woff2?)$/.test(path) ? 'file' : '';
}
/** One copy of a page, whatever follows the question mark: the page is the same, its scripts read the rest. */
const keyOf = (href) => { const url = new URL(href, self.location.href); return url.origin + url.pathname + (/(\/|\.\w+)$/.test(url.pathname) ? '' : '/'); };

async function keep(name, key, response, max) {
  try {
    const headers = new Headers(response.headers);
    headers.delete('content-encoding'); headers.delete('content-length');
    headers.set('x-saved', new Date().toISOString());
    const copy = new Response(await response.blob(), { headers }), cache = await caches.open(name);
    // Taken out first, so that the newest always stands last and the oldest go when there are too many.
    await cache.delete(key);
    await cache.put(key, copy);
    const all = await cache.keys();
    for (const old of all.slice(0, Math.max(0, all.length - max))) await cache.delete(old);
  } catch { /* No room left on the device: the page still works, it is only not kept. */ }
}
const isPage = (r) => r.ok && (r.headers.get('content-type') || '').includes('text/html');

/**
 * The network first. The copy at hand is used when the network fails, or when it has not answered after a while:
 * on a connection that hardly moves nobody should have to look at an empty page for a minute.
 */
async function newest(e, name, key, max, good) {
  const asked = (async () => { try { return (await e.preloadResponse) || (await fetch(e.request)); } catch { return null; } })();
  const saved = (await (await caches.open(name)).match(key)) || (await (await caches.open(CORE)).match(key));
  const fresh = saved ? await Promise.race([asked, new Promise((done) => setTimeout(done, PATIENCE))]) : await asked;
  if (fresh) { if (good(fresh)) e.waitUntil(keep(name, key, fresh.clone(), max)); }
  // It comes too late for this time, but not for the next.
  else e.waitUntil(asked.then((late) => late && good(late) && keep(name, key, late, max)));
  return fresh && (fresh.status < 500 || !saved) ? { fresh } : { saved };
}
async function page(e) {
  const { fresh, saved } = await newest(e, PAGES, keyOf(e.request.url), MAX_PAGES, isPage);
  if (fresh) return fresh;
  if (!saved) return (await (await caches.open(CORE)).match(OFFLINE)) || Response.error();
  // The page reads this mark and tells the reader (src/scripts/fresh.ts).
  const html = (await saved.text()).replace('<html', `<html data-saved="${saved.headers.get('x-saved')}"`);
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } });
}
async function file(e) {
  const { fresh, saved } = await newest(e, FILES, keyOf(e.request.url), MAX_FILES, (r) => r.ok);
  return fresh || saved || Response.error();
}
async function fixed(e) {
  const hit = await (await caches.open(FILES)).match(e.request.url);
  if (hit) return hit;
  const r = await fetch(e.request);
  if (r.ok) e.waitUntil(keep(FILES, e.request.url, r.clone(), MAX_FILES));
  return r;
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || e.request.headers.has('range')) return;
  const k = kind(e.request.url);
  if (k === 'page' && e.request.mode === 'navigate') e.respondWith(page(e));
  else if (k === 'fixed') e.respondWith(fixed(e));
  else if (k === 'file') e.respondWith(file(e));
});

/** The very first page was fetched before this script was there. It hands itself over (src/scripts/offline.ts). */
self.addEventListener('message', (e) => {
  const list = Array.isArray(e.data && e.data.keep) ? e.data.keep.slice(0, 120) : [];
  e.waitUntil(Promise.all(list.map(async (href) => {
    const k = kind(href);
    if (!k) return;
    try {
      const r = await fetch(href);
      if (k === 'page' ? isPage(r) : r.ok) await keep(k === 'page' ? PAGES : FILES, k === 'fixed' ? href : keyOf(href), r, k === 'page' ? MAX_PAGES : MAX_FILES);
    } catch { /* next time */ }
  })));
});
