/** Home page: "Start with your country" answers on the spot, and the map shows where it is. */
import { capital, fmtDate, inSentence, listed, possessive, theName } from '../lib/format';

const box = document.querySelector<HTMLElement>('[data-answer]')!;
const base = box.dataset.base!;
interface Notice { disease: string; date: string; scope: 'country' | 'region' | 'world' }
interface Country { iso3: string; name: string; slug: string; story: string[]; notices: Notice[] }

const el = (tag: string, text?: string, cls?: string) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
const link = (href: string, text: string, cls: string) => { const a = el('a', text, cls) as HTMLAnchorElement; a.href = base + href; return a; };
const SCOPE = { country: '', region: 'a notice about the region, ', world: 'a notice about several parts of the world, ' };

let last = '';
async function show(slug: string) {
  last = slug;
  box.hidden = false;
  box.replaceChildren(el('p', 'Loading…', 'muted'));
  let c: Country;
  try {
    const res = await fetch(`${base}data/atlas/${slug}.json`);
    if (!res.ok) throw new Error(String(res.status));
    c = await res.json();
  } catch {
    if (last === slug) box.replaceChildren(el('p', 'The figures did not load. Check your connection, or open the page itself.'), link(`watch/countries/${slug}/`, 'Open the page', 'btn sm'));
    return;
  }
  if (last !== slug) return;
  const since = Date.now() - 120 * 86_400_000;
  const recent = c.notices.filter((n) => Date.parse(n.date) >= since);
  const facts = el('ul');
  for (const s of c.story.slice(0, 3)) facts.append(el('li', s));
  facts.append(el('li', recent.length
    ? `Named in WHO outbreak notices in the last 120 days: ${listed(recent.map((n) => `${inSentence(n.disease)} (${SCOPE[n.scope]}${fmtDate(n.date)})`))}.`
    : 'No WHO outbreak notice has named it in the last 120 days.', recent.length ? 'on' : undefined));
  const row = el('div', undefined, 'btn-row');
  row.append(link(`watch/countries/${slug}/`, `Open ${possessive(theName(c.name))} page`, 'btn sm'), link(`watch/countries/${slug}/brief/`, 'Two-page brief', 'btn sm ghost'), link(`watch/outlook/?c=${c.iso3.toLowerCase()}`, 'Its road to 2030', 'btn sm ghost'));
  box.replaceChildren(el('h2', capital(theName(c.name))), facts, row);
  document.querySelectorAll('.situation .sel').forEach((m) => m.classList.remove('sel'));
  const shape = document.querySelector(`.situation [data-iso="${c.iso3}"]`);
  if (shape) { shape.classList.add('sel'); shape.parentElement!.append(shape); }
}
document.addEventListener('country', (e) => void show((e as CustomEvent<string>).detail));
