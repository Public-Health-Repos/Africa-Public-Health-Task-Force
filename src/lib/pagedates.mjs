/**
 * The day each page last changed, for the sitemap that search engines read (astro.config.mjs).
 *
 * An article has its own date. A page that shows figures changes when the figures are read again, twice a day.
 * Every other page gets no date: search engines stop believing a site that gives them wrong ones.
 * Plain JavaScript, because the settings of the site are read before anything else is built. Tested in tests/sitemap.test.mjs.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** Collections whose entries are pages with an address of their own, below the page that lists them. */
const ARTICLES = ['briefings', 'models', 'breakthroughs', 'notes'];
/** Pages that show what the last reading of the sources brought. "/watch/" stands for everything below it. */
const FIGURES = [/^\/$/, /^\/watch\//, /^\/data\/$/, /^\/sources\/$/];

const field = (head, key) => head.match(new RegExp(`^${key}:\\s*["']?(\\d{4}-\\d\\d-\\d\\d)`, 'm'))?.[1];

/** The date in an entry: the day it was last changed, or else the day it was published. Undefined for a draft. */
export function entryDate(markdown) {
  const head = markdown.split(/^---\s*$/m)[1] ?? '';
  if (/^draft:\s*true/m.test(head)) return undefined;
  return field(head, 'updated') ?? field(head, 'date');
}

/** Address without the sub-address of the site → day, such as "/briefings/why-a-task-force/" → "2026-12-23". */
export function pageDates(root = process.cwd()) {
  const dates = new Map();
  for (const name of [...ARTICLES, 'library']) {
    const dir = join(root, 'src/content', name);
    let newest = '';
    let files = [];
    try { files = readdirSync(dir).filter((f) => /\.mdx?$/.test(f)); } catch { /* an empty collection has no folder */ }
    for (const file of files) {
      const day = entryDate(readFileSync(join(dir, file), 'utf8'));
      if (!day) continue;
      if (name !== 'library') dates.set(`/${name}/${file.replace(/\.mdx?$/, '')}/`, day);
      if (day > newest) newest = day;
    }
    // The page that lists them changes with the newest of them.
    if (newest) dates.set(`/${name}/`, newest);
  }
  const read = ['indicators', 'demographics', 'signals', 'rainfall', 'ihr'].map((f) => String(JSON.parse(readFileSync(join(root, 'src/data/generated', `${f}.json`), 'utf8')).fetchedAt ?? '').slice(0, 10)).sort().at(-1);
  return { dates, read };
}

/** The date of one address, or undefined. `base` is the sub-address the site is served under. */
export function dateOf(url, base, { dates, read }) {
  const path = new URL(url).pathname;
  const here = path.startsWith(base) ? `/${path.slice(base.length)}` : path;
  return dates.get(here) ?? (FIGURES.some((f) => f.test(here)) ? read : undefined);
}
