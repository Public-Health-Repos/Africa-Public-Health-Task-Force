#!/usr/bin/env node
/**
 * Reads the finished site in dist/ before it is published. See scripts/lib/pagecheck.mjs for the rules.
 *
 *   node scripts/check-site.mjs [folder] [--base /address/of/the/site/] [--summary file.md]
 *
 * Writes what it found to dist/data/page-check.json, which the page "Today's data check" shows to everyone.
 * Ends with an error, and so stops the publishing, only for faults that nobody should ever read.
 */
import { readFileSync, readdirSync, writeFileSync, appendFileSync, mkdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { checkPages, checkDownload, checkFigures, grouped, RULES } from './lib/pagecheck.mjs';
import { WOMEN_ONLY } from '../src/lib/dictionary.ts';
import { site, sections, trustPages } from '../src/site.ts';
import { topics } from '../src/lib/topics.ts';

const args = process.argv.slice(2);
const option = (name) => { const i = args.indexOf(name); return i < 0 ? undefined : args.splice(i, 2)[1]; };
const base = option('--base') ?? process.env.SITE_BASE ?? '';
const summary = option('--summary') ?? process.env.GITHUB_STEP_SUMMARY;
const dist = args[0] ?? 'dist';

const files = new Set(), pages = new Map(), downloads = [];
(function walk(dir) {
  for (const f of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, f.name);
    if (f.isDirectory()) { walk(path); continue; }
    const at = `/${relative(dist, path).split(sep).join('/')}`;
    files.add(at);
    if (at.endsWith('.html')) pages.set(at.replace(/index\.html$/, ''), readFileSync(path, 'utf8'));
    else if (/\.(csv|json)$/.test(at)) downloads.push([at, path]);
  }
})(dist);

const countries = JSON.parse(readFileSync(new URL('../src/data/countries.json', import.meta.url), 'utf8'));
// The members' own addresses are theirs to publish on their profile. Nobody else's may appear.
const people = new URL('../src/content/people/', import.meta.url);
const theirs = readdirSync(people).flatMap((f) => readFileSync(new URL(f, people), 'utf8').match(/^email:\s*['"]?([^\s'"]+@[^\s'"]+)/m)?.[1] ?? []);
// What WHO writes in its outbreak notices, as we show it.
const { items, wider = [] } = JSON.parse(readFileSync(new URL('../src/data/generated/signals.json', import.meta.url), 'utf8'));
const quoted = [...items, ...wider].flatMap((n) => [n.title, n.summary, n.count?.says, ...(n.quotes ?? []).map((q) => q.text)]).filter((t) => typeof t === 'string');
const expected = [
  ...countries.flatMap((c) => [`/watch/countries/${c.slug}/`, `/watch/countries/${c.slug}/brief/`]),
  ...topics.map((t) => `/watch/diseases/${t.slug}/`),
  ...[...sections.flatMap((s) => s.pages), ...trustPages].map((p) => p.href.split(/[?#]/)[0]),
];
const { stop, note: every, count } = checkPages(pages, files, { base, allowed: [site.contactEmail, ...theirs].filter(Boolean).map((m) => m.toLowerCase()), expected: [...new Set(expected)], quoted });
const keep = (file) => JSON.parse(readFileSync(new URL(`../src/data/generated/${file}.json`, import.meta.url), 'utf8'));
const measures = { ...keep('indicators').indicators, ...keep('demographics').measures };
for (const [at, path] of downloads) {
  const text = readFileSync(path, 'utf8'), bad = checkDownload(at, text), measure = measures[at.match(/^\/data\/(\w+)\.\w+$/)?.[1]];
  if (bad) stop.push({ rule: 'downloads', page: at, what: bad });
  else if (measure) { const other = checkFigures(at, text, measure, WOMEN_ONLY.has(measure.key) ? 'female' : 'both'); if (other) stop.push({ rule: 'figures', page: at, what: other }); }
}

const note = grouped(every);
const found = (rule) => [...stop, ...note].filter((x) => x.rule === rule).length;
const result = { checkedAt: new Date().toISOString(), ...count, downloads: downloads.length, rules: Object.entries(RULES).map(([id, says]) => ({ id, says, found: found(id) })), notes: note.slice(0, 40).map(({ rule, page, what, pages: on }) => ({ rule, page, what, pages: on })) };
mkdirSync(join(dist, 'data'), { recursive: true });
writeFileSync(join(dist, 'data', 'page-check.json'), `${JSON.stringify(result)}\n`);

const heavy = [...pages].map(([p]) => [p, statSync(join(dist, p.endsWith('/') ? `${p}index.html` : p)).size]).sort((a, b) => b[1] - a[1])[0];
const head = `${count.pages} pages, ${count.links} links, ${count.pictures} pictures and ${downloads.length} downloads read: ${stop.length} to stop for, ${note.length} to put right. Heaviest page: ${heavy[0]} (${Math.round(heavy[1] / 1024)} KB).`;
const line = (x) => `${x.page}${x.pages > 1 ? ` and ${x.pages - 1} more` : ''} · ${x.what} [${x.rule}]`;
console.log(head);
for (const x of stop) console.log(`STOP  ${line(x)}`);
for (const x of note.slice(0, 60)) console.log(`note  ${line(x)}`);
if (note.length > 60) console.log(`… and ${note.length - 60} more`);
if (summary) appendFileSync(summary, `## The finished pages\n\n${head}\n${[...stop.map((x) => `- **Stop:** ${line(x)}`), ...note.slice(0, 30).map((x) => `- ${line(x)}`)].join('\n')}\n`);
if (stop.length) { console.error('\nThe new version is not published. The last good one stays online.'); process.exit(1); }
