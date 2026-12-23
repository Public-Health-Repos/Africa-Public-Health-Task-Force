/** Page not found: read the address and offer the pages it was probably meant to be. */
import { closest, fits, plainPath, searchedFor } from '../lib/match.ts';
import { u } from '../lib/paths';

const says = document.querySelector<HTMLElement>('[data-lost-says]');
const list = document.querySelector<HTMLElement>('[data-lost-list]');
const data = document.getElementById('lost-places');
if (says && list && data) {
  const places = JSON.parse(data.textContent ?? '[]') as [string, string, string][];
  let path = location.pathname;
  try { path = decodeURIComponent(path); } catch { /* a broken % code: use the address as it is */ }
  // Many wrong addresses are right apart from capitals or accents, such as /TB/ for /tb/. If that page exists, go there.
  const root = u('/'), plain = root + plainPath(path.slice(root.length));
  if (path.startsWith(root) && plain !== path) fetch(plain, { method: 'HEAD' }).then((r) => { if (r.ok) location.replace(new URL(r.url).pathname + location.search + location.hash); }).catch(() => {});
  const tries = searchedFor(path, root);
  let found: [string, string, string][] = [];
  // Two letters fit half the list, so they have to be a whole name: "tb".
  for (const t of tries) { found = places.filter((p) => (t.length > 2 ? fits(t, p[2]) : p[2].split(' | ').includes(t))); if (found.length) break; }
  // Nothing begins like that: perhaps a letter is wrong ("zambai", "maleria").
  if (!found.length) for (const t of tries) { found = closest(t, places.map((p) => p[2])).map((i) => places[i]); if (found.length) break; }
  if (found.length) {
    says.textContent = found.length === 1 ? 'Were you looking for this page?' : 'Were you looking for one of these?';
    list.replaceChildren(...found.slice(0, 5).map(([name, href]) => {
      const li = document.createElement('li'), a = document.createElement('a');
      a.href = href; a.textContent = name; li.append(a); return li;
    }));
    list.hidden = false;
  }
}
