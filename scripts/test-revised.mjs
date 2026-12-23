/**
 * Could tomorrow's data stop the site from being published?
 *
 *   npm run test:revised            six copies
 *   npm run test:revised -- 12      twelve copies
 *   npm run test:revised -- 1 9     one copy, number 9 (the same number gives the same copy)
 *
 * A test in tests/ that fails stops all publishing. Most of these tests read our real data, so a test can be right
 * today and wrong after the next refresh: "Morocco is at 99%", "nobody is above 100". This script makes copies of
 * the project in a folder of the system for passing files, changes the data in each the way the sources change them,
 * and runs every test there:
 *   - half of the measures get a figure for one more year, and all older figures move by a few percent;
 *   - the figures for women and for men move with the figure for everybody, which always lies between them;
 *   - a figure that WHO gives only as a limit, such as "<500", mostly stays one, and nothing exact lies below it;
 *   - a few countries lose their newest figure;
 *   - WHO publishes one to five new outbreak notices, some about a whole region, and the oldest ones drop out;
 *   - it rains differently in every city.
 * The changed data are made up. They never touch src/data, and nothing is published from here.
 *
 * It is not part of publishing. Run it after you write or change a test, or a rule in src/lib.
 */
import { execFile } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { limitOf } from '../src/lib/atmost.ts';

const root = fileURLToPath(new URL('..', import.meta.url)), data = 'src/data/generated';
const [copies = 6, first = 1] = process.argv.slice(2).map(Number);
const read = (f) => JSON.parse(readFileSync(join(root, f), 'utf8'));
const real = Object.fromEntries(['indicators', 'signals', 'rainfall'].map((f) => [f, read(`${data}/${f}.json`)]));
const countries = read('src/data/countries.json').map((c) => c.iso3);
const DAY = 86_400_000, day = (ms) => new Date(ms).toISOString().slice(0, 10);

/** Luck that can be repeated: the same number gives the same copy. */
function luck(seed) {
  let s = seed * 7919;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function revised(number) {
  const r = luck(number), d = structuredClone(real);
  /** Around 0, seldom beyond 2 or -2. */
  const z = () => (r() + r() + r() + r() - 2) * Math.sqrt(3);
  for (const [key, m] of Object.entries(d.indicators.indicators)) {
    const most = m.unit?.startsWith('%') ? 100 : Infinity, moreYears = r() < 0.5, jumpy = /cases|sickness/.test(key);
    // The limits this measure has now: under 100, 200 and 500 deaths, or over 98%.
    const known = [...new Set(Object.values(m.series).flat().map(([, v]) => v))].filter((v) => limitOf(key, v)).sort((a, b) => a - b);
    const under = known.filter((v) => limitOf(key, v) !== 'over'), over = known.find((v) => limitOf(key, v) === 'over') ?? Infinity;
    const print = (v) => { const x = Number(Math.min(most, Math.max(0, v)).toFixed(m.decimals)); return x >= over ? over : under.find((l) => x <= l) ?? x; };
    /** A limit stays the same limit in 19 of 20 cases. An exact figure moves with the others. */
    const moved = (v, by) => (limitOf(key, v) && r() < 0.95 ? v : print(v * by));
    for (const [iso, s] of Object.entries(m.series)) {
      const range = m.range?.[iso], sexes = ['F', 'M'].map((x) => m.bySex?.[x]?.[iso]).filter(Boolean), [year, was] = s.at(-1), shift = 1 + 0.04 * z();
      if (r() < 0.02 && s.length > 3) { for (const l of [s, range, ...sexes]) if (l?.at(-1)?.[0] === year) l.pop(); continue; }
      for (const l of [s, ...sexes]) for (const p of l) p[1] = moved(p[1], shift);
      for (const p of range ?? []) { p[1] = moved(p[1], shift); p[2] = moved(p[2], shift); }
      if (!moreYears) continue;
      const step = jumpy ? Math.exp(z()) : 1 + 0.05 * z(), now = print(s.at(-1)[1] * step), times = now / (was || 1) || 1;
      for (const l of [s, ...sexes]) if (l.at(-1)?.[0] === year) l.push([year + 1, print(l.at(-1)[1] * step)]);
      if (range?.length) { const [, lo, hi] = range.at(-1); range.push([year + 1, print(Math.min(now, lo * times)), print(Math.max(now, hi * times))]); }
    }
  }
  const { items } = d.signals, like = items.find((x) => !x.regional), newest = Date.parse(items.reduce((a, x) => (x.date > a ? x.date : a), ''));
  const diseases = ['Cholera', 'Ebola disease', 'Mpox', 'Measles', 'Yellow fever', 'Lassa fever', 'Marburg virus disease'], extra = 1 + Math.floor(r() * 5);
  for (let i = 1; i <= extra; i++) {
    const disease = diseases[Math.floor(r() * diseases.length)], about = [...new Set(Array.from({ length: 1 + Math.floor(r() * 3) }, () => countries[Math.floor(r() * countries.length)]))], regional = r() < 0.25;
    items.push({ ...structuredClone(like), id: `made-up-${i}`, title: `${disease} - made up`, disease, date: day(newest + i * DAY), url: `https://example.org/${i}`, countries: regional ? [] : about, regional, named: regional ? about : undefined, summary: 'Made up.' });
  }
  items.sort((a, b) => b.date.localeCompare(a.date)).splice(items.length - Math.floor(r() * 6));
  // We read after WHO writes. In every third copy the newest notice carries tomorrow's date.
  d.signals.fetchedAt = `${day(newest + (extra + (number % 3 ? 1 : -1)) * DAY)}T22:09:00.000Z`;
  for (const c of d.rainfall.cities) for (const p of c.days) p[1] = r() < 0.6 ? 0 : Math.round(-Math.log(1 - r()) * 80) / 10;
  return d;
}

/** Runs all tests on one copy and gives back the names of those that failed, each with its reason. */
async function trial(number) {
  const dir = mkdtempSync(join(tmpdir(), 'revised-'));
  try {
    for (const f of readdirSync(root)) if (!['node_modules', '.git', '.astro', 'dist'].includes(f)) cpSync(join(root, f), join(dir, f), { recursive: true });
    symlinkSync(join(root, 'node_modules'), join(dir, 'node_modules'));
    for (const [f, v] of Object.entries(revised(number))) writeFileSync(join(dir, data, `${f}.json`), JSON.stringify(v));
    const tests = readdirSync(join(dir, 'tests')).filter((f) => f.endsWith('.test.mjs')).map((f) => `tests/${f}`);
    const out = await new Promise((done) => execFile(process.execPath, ['--test', '--test-concurrency=2', '--test-reporter=tap', ...tests], { cwd: dir, maxBuffer: 2 ** 26 }, (_, text) => done(text)));
    if (!/^# pass [1-9]/m.test(out)) return ['the tests did not run'];
    return [...out.matchAll(/^not ok \d+ - ([^\n]*)\n[\s\S]*?error: ([\s\S]{0,300})/gm)].map(([, name, why]) => `${name}\n      ${why.replace(/^[|>]-?/, '').replace(/\s+/g, ' ').trim()}`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

const numbers = Array.from({ length: copies }, (_, i) => first + i);
let wrong = 0;
await Promise.all(Array.from({ length: Math.max(1, Math.floor(availableParallelism() / 2)) }, async () => {
  for (let n = numbers.shift(); n; n = numbers.shift()) {
    const failed = await trial(n);
    if (failed.length) wrong++;
    console.log(failed.length ? `copy ${n}: ${failed.length} failed` : `copy ${n}: every test passes`);
    for (const f of failed) console.log(`  - ${f}`);
  }
}));
console.log(wrong ? `\nIn ${wrong} of ${copies} copies a test failed. A refresh like that would stop the site from being published.` : `\nNo test failed on ${copies === 1 ? 'this copy' : `these ${copies} copies`}.`);
process.exit(wrong ? 1 : 0);
