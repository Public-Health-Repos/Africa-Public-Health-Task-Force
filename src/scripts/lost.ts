/** Page not found: read the address and offer the pages it was probably meant to be. */
import { closest, fits, norm } from '../lib/match.ts';

const says = document.querySelector<HTMLElement>('[data-lost-says]');
const list = document.querySelector<HTMLElement>('[data-lost-list]');
const data = document.getElementById('lost-places');
if (says && list && data) {
  const places = JSON.parse(data.textContent ?? '[]') as [string, string, string][];
  let path = location.pathname;
  try { path = decodeURIComponent(path); } catch { /* a broken % code: use the address as it is */ }
  // The last part of an address says the most: /watch/countries/zambai/brief/ → "brief", "zambai", …
  // Each part is tried whole, then word by word, leaving out words that are in every second address.
  const DULL = /^(watch|data|page|pages|index|html?|africa|african|health|country|countrys?|countries|disease|diseases|model|models|the|and|for|of|in|to|profile|brief)$/;
  const parts = path.replace(/\.html?$/i, '').split('/').map((p) => norm(p.replace(/[_+-]+/g, ' '))).reverse();
  const tries = parts.flatMap((p) => [p, ...p.split(' ').sort((a, b) => b.length - a.length)]).filter((t) => t.length > 2 && !DULL.test(t));
  let found: [string, string, string][] = [];
  for (const t of tries) { found = places.filter((p) => fits(t, p[2])); if (found.length) break; }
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
