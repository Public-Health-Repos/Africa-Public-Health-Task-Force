import type { APIRoute } from 'astro';
import { u } from '../lib/paths';
import { site } from '../site';

/**
 * What a reader sees without a connection when a page was never opened on this device: a list of the pages
 * that were. It stands alone, without other files, because nothing else may be there (public/sw.js).
 */
export const GET: APIRoute = () => new Response(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta name="description" content="There is no connection. These are the pages saved on your device.">
<title>No connection · ${site.short}</title>
<link rel="icon" href="${u('/favicon.svg')}">
<style>
:root { --bg: #f6f3ec; --surface: #fffdf9; --ink: #14211c; --ink-2: #4c5952; --line: #dcd6c8; --brand: #0e5a48; --on: #f6f3ec; }
:root[data-theme='dark'] { --bg: #0d1512; --surface: #15201c; --ink: #eef0ea; --ink-2: #b4c0b9; --line: #2a3a33; --brand: #63c9a8; --on: #0d1512; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--ink); font: 1.06rem/1.55 system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
main { max-width: 40rem; margin: 0 auto; padding: clamp(1.4rem, 6vw, 4rem) 1.1rem; }
.who { display: flex; align-items: center; gap: 0.7rem; font-weight: 600; margin: 0 0 1.8rem; } .who img { width: 38px; height: 38px; }
h1 { font: 600 clamp(1.7rem, 6vw, 2.4rem)/1.15 Georgia, 'Times New Roman', serif; margin: 0 0 0.6rem; } h2 { font-size: 1.1rem; margin: 2rem 0 0.4rem; }
p { margin: 0 0 1rem; color: var(--ink-2); }
button { min-height: 46px; padding: 0 1.3rem; border: 0; border-radius: 8px; background: var(--brand); color: var(--on); font: inherit; font-weight: 600; cursor: pointer; }
ul { list-style: none; margin: 0; padding: 0; background: var(--surface); border: 1px solid var(--line); border-radius: 10px; }
li + li { border-top: 1px solid var(--line); }
a { display: block; padding: 0.75rem 1rem; color: var(--brand); text-decoration: none; } a b { font-weight: 500; text-decoration: underline; } small { display: block; color: var(--ink-2); font-weight: 400; }
:focus-visible { outline: 3px solid #b86e0e; outline-offset: 2px; }
</style>
</head>
<body>
<main>
<p class="who"><img src="${u('/favicon.svg')}" alt="" width="38" height="38">${site.name}</p>
<h1>No connection</h1>
<p>You have not opened this page on this device before, so there is no saved copy. Try again when you are connected.</p>
<button type="button" id="again">Try again</button>
<section id="saved" hidden><h2>Pages you can read now</h2><ul></ul></section>
</main>
<script>
try { if (localStorage.getItem('theme') === 'dark') document.documentElement.dataset.theme = 'dark'; } catch (e) {}
document.getElementById('again').addEventListener('click', function () { location.reload(); });
addEventListener('online', function () { location.reload(); });
(async function () {
  if (!('caches' in window) || !(await caches.has('aphtf-pages-1'))) return;
  var cache = await caches.open('aphtf-pages-1'), list = document.querySelector('#saved ul');
  for (const request of (await cache.keys()).reverse()) {
    const saved = await cache.match(request), html = await saved.text();
    // Short addresses only lead on to the real page.
    if (/http-equiv="?refresh/i.test(html)) continue;
    const doc = new DOMParser().parseFromString(html, 'text/html'), li = document.createElement('li'), a = document.createElement('a'), b = document.createElement('b'), small = document.createElement('small');
    a.href = request.url; b.textContent = doc.title.split(' · ${site.short}')[0];
    small.textContent = 'Saved ' + new Date(saved.headers.get('x-saved')).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    a.append(b, small); li.append(a); list.append(li);
  }
  document.getElementById('saved').hidden = !list.children.length;
})();
</script>
</body>
</html>
`, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
