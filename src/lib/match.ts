/**
 * Finding a country by whatever name someone types: "ivory", "drc", "swaziland", "cote d’ivoire",
 * "lusaka". One matcher for every search box on the site. No data in here, so scripts can load it cheaply.
 */

/** Small letters, no accents, straight apostrophes, single spaces. */
export const norm = (s: string): string =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\u2018\u2019\u02bc`]/g, "'").toLowerCase().replace(/[-\s]+/g, ' ').trim();

/** An address written the way ours are: small letters, no accents, hyphens for spaces. "/Côte d’Ivoire/" becomes "/cote-divoire/". */
export const plainPath = (path: string): string => path.split('/').map((part) => norm(part).replace(/'/g, '').replace(/[^a-z0-9._]+/g, '-').replace(/^-|-$/g, '')).join('/');

/** Words that stand in every second address and say nothing about the page that was meant. */
const DULL = /^(watch|data|page|pages|index|html?|africa|african|health|country|countrys?|countries|disease|diseases|model|models|the|and|for|of|in|to|profile|brief)$/;
/**
 * What somebody with a wrong address was probably looking for, the best guess first. The last part of an address says the most:
 * /watch/countries/zambai/brief/ gives "zambai". Each part is tried whole, then word by word. `root` is the folder the whole site
 * stands in, such as /Africa-Public-Health-Task-Force/. It is in every address, so it says nothing about the page.
 */
export function searchedFor(path: string, root = '/'): string[] {
  const own = path.startsWith(root) ? path.slice(root.length) : path;
  const parts = own.replace(/\.html?$/i, '').split('/').map((p) => norm(p.replace(/[_+-]+/g, ' '))).reverse();
  return parts.flatMap((p) => [p, ...p.split(' ').sort((a, b) => b.length - a.length)]).filter((t) => t.length > 1 && !DULL.test(t));
}

/**
 * The countries that an address asks for. A link may say `c=ZMB,NGA` or `c=ZMB&c=NGA`, in capitals or not, and
 * somebody who types an address by hand writes a name: `c=zambia`, `c=cote-divoire`. Anything else is passed over.
 */
export function asksFor(q: URLSearchParams, places: Iterable<readonly [code: string, name: string]>): string[] {
  const letters = (s: string) => norm(s).replace(/[^a-z0-9]/g, '');
  const by = new Map<string, string>();
  for (const [code, name] of places) for (const word of [name, code]) by.set(letters(word), code);
  return [...new Set(q.getAll('c').flatMap((x) => x.split(',')).flatMap((x) => by.get(letters(x)) ?? []))];
}

export interface Named { name: string; iso?: string; iso3?: string; city?: string; aliases?: string[] }
/** Everything a country can be found by, ready to put in a `data-` attribute. */
export const countryText = (c: Named): string => norm([c.name, c.iso ?? c.iso3 ?? '', c.city ?? '', ...(c.aliases ?? [])].join(' | '));
/** The same with more names, such as those in French and what people say for short. Each name stands there once. */
export const everyName = (c: Named, more: (string | undefined)[]): string =>
  countryText({ ...c, aliases: [...new Set([...(c.aliases ?? []), ...more])].filter((x): x is string => !!x && x !== c.name) });
/** What was typed, without the signs of a list: "Congo, Dem. Rep." is "congo dem rep", "Gambia, The" is "gambia the", and "&" is "and". */
const words = (typed: string): string => norm(norm(typed).replace(/&/g, ' and ').replace(/[.,;:()/]+/g, ' '));
/** Does what was typed fit this country? Every typed word has to start a word in one of its names. */
export function fits(typed: string, text: string): boolean {
  const q = words(typed);
  if (!q) return true;
  const names = text.split(' | ');
  return names.some((n) => ` ${n}`.includes(` ${q}`)) || q.split(' ').every((w) => ` ${text}`.replace(/[|(']/g, ' ').includes(` ${w}`));
}

/** Letters wrong, missing, added or swapped: how many. Stops counting above `max`. */
export function slips(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let p2: number[] = [], p = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(p[j] + 1, row[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], p2[j - 2] + 1);
    }
    p2 = p; p = row;
    if (Math.min(...row) > max) return max + 1;
  }
  return p[b.length];
}
/** How many letters may be wrong in a word before it is another word. */
export const mayslip = (w: string): number => (w.length < 4 ? 0 : w.length > 6 ? 2 : 1);
/** The names that come closest to what was typed, when none fits. One slip in a short word, two in a long one. */
export function closest(typed: string, texts: string[]): number[] {
  const q = norm(typed).split(' ').filter((w) => w.length > 3);
  if (!q.length) return [];
  let low = Infinity, best: number[] = [];
  texts.forEach((text, i) => {
    const words = text.replace(/[|(']/g, ' ').split(' ').filter((w) => w.length > 2);
    let sum = 0;
    for (const w of q) {
      const max = mayslip(w), d = Math.min(...words.map((v) => (v[0] === w[0] || v[0] === w[1] ? Math.min(slips(w, v, max), v.length > w.length ? slips(w, v.slice(0, w.length), max - 1) + 0.5 : 99) : 99)));
      if (d > max) return;
      sum += d;
    }
    if (sum < low) { low = sum; best = [i]; } else if (sum === low) best.push(i);
  });
  return best;
}
