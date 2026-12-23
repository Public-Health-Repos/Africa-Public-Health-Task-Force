// The script that keeps opened pages on the reader's own device (public/sw.js), run here with a made-up browser around it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
const ORIGIN = 'https://health.example', BASE = '/site/';

function browser(answer, { wait: slow = false } = {}) {
  const store = new Map(), handlers = {}, asked = [];
  const url = (x) => new URL(typeof x === 'string' ? x : x.url, ORIGIN).href;
  const cache = (name) => {
    if (!store.has(name)) store.set(name, new Map());
    const m = store.get(name);
    return {
      match: async (x) => m.get(url(x))?.clone(), put: async (x, r) => void m.set(url(x), r), delete: async (x) => m.delete(url(x)),
      keys: async () => [...m.keys()].map((u) => ({ url: u })), addAll: async (l) => { for (const x of l) m.set(url(x), await answer(url(x))); },
    };
  };
  const self = { location: new URL(`${BASE}sw.js`, ORIGIN), registration: {}, clients: { claim: async () => {} }, skipWaiting: async () => {}, addEventListener: (n, f) => { handlers[n] = f; } };
  const world = { self, URL, Headers, Response, Date, Promise, Array, Math, setTimeout: (f) => { if (slow) setImmediate(f); }, caches: { open: async (n) => cache(n), keys: async () => [...store.keys()], delete: async (n) => store.delete(n) }, Request: class { constructor(u) { this.url = new URL(u, ORIGIN).href; } }, fetch: async (x) => { asked.push(url(x)); return answer(url(x)); } };
  vm.runInNewContext(source, world);
  const wait = []; const waitUntil = (p) => wait.push(p);
  const fire = async (name, e = {}) => { handlers[name]({ waitUntil, ...e }); while (wait.length) await wait.shift(); };
  /** What the browser gets for an address: the answer of the script, or undefined when the script leaves it alone. `after` runs once the answer is there, before the script's work behind it is waited for. */
  const get = async (path, { mode = 'navigate', method = 'GET', headers = {}, after } = {}) => {
    let given; handlers.fetch({ request: { url: new URL(path, ORIGIN).href, mode, method, headers: new Headers(headers) }, preloadResponse: Promise.resolve(undefined), waitUntil, respondWith: (p) => { given = p; } });
    const r = await given; after?.(); while (wait.length) await wait.shift(); return r;
  };
  return { store, fire, get, asked };
}
const html = (t) => new Response(`<!doctype html><html lang="en"><title>${t}</title>`, { headers: { 'content-type': 'text/html; charset=utf-8' } });
const names = (b, name) => [...(b.store.get(name)?.keys() ?? [])].map((u) => u.replace(ORIGIN + BASE, ''));

test('with a connection the newest page is given, never the saved one; without one, the saved one, and it says so', async () => {
  let version = 1, online = true;
  const b = browser(async (u) => { if (!online) throw new TypeError('no connection'); return html(`${u} v${version}`); });
  await b.fire('install'); await b.fire('activate');
  assert.match(await (await b.get('/site/watch/')).text(), / v1</);
  version = 2;
  assert.match(await (await b.get('/site/watch/')).text(), / v2</);
  online = false;
  const saved = await (await b.get('/site/watch/?c=ken')).text();
  assert.match(saved, / v2</, 'the newest copy is kept, and the same one whatever follows the question mark');
  assert.match(saved, /^<!doctype html><html data-saved="20\d\d-\d\d-\d\dT[^"]+" lang="en">/);
  assert.match(await (await b.get('/site/never-opened/')).text(), /offline\.html/, 'a page never opened: the page that lists the saved ones');
  assert.match(await (await b.get('/site/favicon.svg', { mode: 'no-cors' })).text(), /favicon/, 'with its mark');
  online = true; version = 3;
  const again = await (await b.get('/site/watch/')).text();
  assert.match(again, / v3</); assert.doesNotMatch(again, /data-saved/);
});

test('a network that hardly moves: the saved copy is shown after a while, and the late answer is kept for the next time', async () => {
  let release, slow = false, version = 1;
  const b = browser(async (u) => { const v = version; if (slow) await new Promise((r) => { release = r; }); return html(`${u} v${v}`); }, { wait: true });
  await b.get('/site/a/');
  slow = true; version = 2;
  // The network answers only after the reader has the page: an order, not a number of milliseconds, so a busy machine changes nothing.
  const text = await (await b.get('/site/a/', { after: () => release() })).text();
  assert.match(text, / v1</); assert.match(text, /data-saved/);
  assert.match(await b.store.get('aphtf-pages-1').get(`${ORIGIN}/site/a/`).clone().text(), / v2</);
  // Without a copy there is nothing better than to wait.
  const other = b.get('/site/b/'); setTimeout(() => release(), 20);
  assert.match(await (await other).text(), /\/b\/ v2</);
});

test('“/watch” without the last stroke finds the copy of “/watch/”', async () => {
  let online = true; const b = browser(async (u) => { if (!online) throw new TypeError('no connection'); return html(u); });
  await b.get('/site/watch/'); online = false;
  assert.match(await (await b.get('/site/watch')).text(), /data-saved/);
});

test('when the site itself fails, a saved copy is better than an error page; without one the error is shown', async () => {
  let down = false;
  const b = browser(async (u) => (down ? new Response('sorry', { status: 503 }) : html(u)));
  await b.fire('install'); await b.get('/site/a/'); down = true;
  assert.match(await (await b.get('/site/a/')).text(), /data-saved/);
  assert.equal((await b.get('/site/b/')).status, 503);
});

test('a page that does not exist is not kept', async () => {
  const b = browser(async () => new Response('<html>', { status: 404, headers: { 'content-type': 'text/html' } }));
  assert.equal((await b.get('/site/wrong/')).status, 404);
  assert.deepEqual(names(b, 'aphtf-pages-1'), []);
});

test('the members’ area, the admin area, downloads, other sites and anything but reading are left alone', async () => {
  const b = browser(async (u) => html(u));
  for (const p of ['/site/members/', '/site/members/index.html', '/site/admin/', '/site/sw.js', '/site/data/all.zip', '/site/data/mcv1.csv', '/site/rss.xml', '/episphere/', '/', 'https://www.who.int/']) assert.equal(await b.get(p), undefined, p);
  assert.equal(await b.get('/site/watch/', { method: 'POST' }), undefined);
  assert.equal(await b.get('/site/data/x.json', { mode: 'cors', headers: { range: 'bytes=0-1' } }), undefined);
  assert.deepEqual(b.asked, []);
});

test('files whose name changes with their contents come from the device; other files are asked for again', async () => {
  let online = true; const b = browser(async (u) => { if (!online) throw new TypeError('no connection'); return new Response(u); });
  await b.get('/site/_astro/a.123.css', { mode: 'no-cors' }); await b.get('/site/_astro/a.123.css', { mode: 'no-cors' });
  await b.get('/site/search.json', { mode: 'cors' }); await b.get('/site/search.json', { mode: 'cors' });
  assert.equal(b.asked.filter((x) => x.includes('_astro')).length, 1);
  assert.equal(b.asked.filter((x) => x.includes('search.json')).length, 2);
  online = false;
  assert.ok(await b.get('/site/search.json?x=1', { mode: 'cors' }));
  assert.equal((await b.get('/site/other.json', { mode: 'cors' })).type, 'error', 'a file that is not there fails, as it would without this script');
});

test('forty pages at most, the oldest go first, and opening one again makes it the newest', async () => {
  const b = browser(async (u) => html(u));
  for (let i = 0; i < 40; i++) await b.get(`/site/p${i}/`);
  await b.get('/site/p0/'); await b.get('/site/p40/');
  const kept = names(b, 'aphtf-pages-1');
  assert.equal(kept.length, 40); assert.ok(kept.includes('p0/')); assert.ok(!kept.includes('p1/')); assert.equal(kept.at(-1), 'p40/');
});

test('caches of other sites at the same address are not touched; old ones of ours are removed', async () => {
  const b = browser(async (u) => html(u));
  b.store.set('episphere-1', new Map()); b.store.set('aphtf-pages-0', new Map());
  await b.fire('install'); await b.fire('activate');
  assert.ok(b.store.has('episphere-1')); assert.ok(!b.store.has('aphtf-pages-0'));
});

test('the first page hands itself over', async () => {
  const b = browser(async (u) => (new URL(u).pathname.endsWith('/') ? html(u) : new Response(u)));
  await b.fire('message', { data: { keep: [`${ORIGIN}/site/watch/?c=ken`, `${ORIGIN}/site/_astro/a.css`, `${ORIGIN}/site/members/`, 'https://www.who.int/x.png'] } });
  assert.deepEqual(names(b, 'aphtf-pages-1'), ['watch/']); assert.deepEqual(names(b, 'aphtf-files-1'), ['_astro/a.css']);
  await b.fire('message', { data: 'nonsense' });
});
