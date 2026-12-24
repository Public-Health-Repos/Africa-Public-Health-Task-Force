/**
 * Could tomorrow's data stop the site from being published?
 *
 *   npm run test:revised            six copies
 *   npm run test:revised -- 12      twelve copies
 *   npm run test:revised -- 1 9     one copy, number 9 (the same number gives the same copy)
 *   npm run test:revised -- 1 9 build   the same copy, and its pages are built and read as well (about a minute more)
 *
 * A test in tests/ that fails stops all publishing. Most of these tests read our real data, so a test can be right
 * today and wrong after the next refresh: "Morocco is at 99%", "nobody is above 100". This script makes copies of
 * the project in a folder of the system for passing files, changes the data in each the way the sources change them,
 * and runs every test there, and the fault drill on the changed figures (a miss would set off a false alarm):
 *   - half of the measures get a figure for one more year, and all older figures move by a few percent;
 *   - the figures for women and for men move with the figure for everybody, which always lies between them, and so do their ranges;
 *   - a figure that WHO gives only as a limit, such as "<500", mostly stays one, and nothing exact lies below it;
 *   - a few countries lose their newest figure, and in some measures one country is gone altogether;
 *   - WHO publishes one to five new outbreak notices, some about a whole region, and the oldest ones drop out;
 *   - it rains differently in every city;
 *   - the World Bank adds a year that goes on as the last one did, and WHO a year of readiness scores;
 *   - up to three countries have a new survey of the same regions;
 *   - the record of refreshes goes on, so its oldest ones drop out, sometimes in the middle of a day;
 *   - everything is read on a later day, one day to three weeks from now, so no test may count on the day it was written;
 *   - in every second copy it is a bad day: two versions are held back, a source is silent and the review found something.
 * The last one, and a measure that is a year ahead of the others, show only when the pages are built.
 * The changed data are made up. They never touch src/data, and nothing is published from here.
 *
 * It is not part of publishing. Run it after you write or change a test, or a rule in src/lib.
 */
import { execFile } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hasSigns, marked } from './lib/signs.mjs';

const root = fileURLToPath(new URL('..', import.meta.url)), data = 'src/data/generated';
const [copies = 6, first = 1] = process.argv.slice(2).filter((x) => /^\d+$/.test(x)).map(Number), build = process.argv.includes('build');
const read = (f) => JSON.parse(readFileSync(join(root, f), 'utf8'));
const real = Object.fromEntries(['indicators', 'signals', 'rainfall', 'demographics', 'ihr', 'subnational', 'history', 'status', 'review'].map((f) => [f, read(`${data}/${f}.json`)]));
const countries = read('src/data/countries.json').map((c) => c.iso3);
const DAY = 86_400_000, day = (ms) => new Date(ms).toISOString().slice(0, 10);

/** Luck that can be repeated: the same number gives the same copy. */
function luck(seed) {
  let s = seed * 7919;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** One country leaves a measure, with all that belongs to its figures. After three days such a version is let in. */
function drop(m, at) {
  const names = Object.keys(m.series);
  if (at == null || names.length < 40) return;
  const iso = names[Math.floor(at * names.length)];
  for (const l of [m.series, m.range, m.bySex?.F, m.bySex?.M, m.rangeBySex?.F, m.rangeBySex?.M, m.lastSurvey, m.caution, ...(hasSigns(m) ? [m.signs, m.signsBySex?.F, m.signsBySex?.M] : []), ...(m.remarks ?? []).map((x) => x[1])]) if (l) delete l[iso];
  if (m.smokingOnly) m.smokingOnly = m.smokingOnly.filter((x) => x !== iso);
}

function revised(number) {
  const r = luck(number), d = structuredClone(real);
  /** Around 0, seldom beyond 2 or -2. */
  const z = () => (r() + r() + r() + r() - 2) * Math.sqrt(3);
  for (const [key, m] of Object.entries(d.indicators.indicators)) {
    const most = m.unit?.startsWith('%') ? 100 : Infinity, moreYears = r() < 0.5, jumpy = /cases|sickness/.test(key);
    // The limits this measure has now: under 100, 200 and 500 deaths, or over 98%.
    const known = [...new Map([...marked(m).values()].map(([v, sign]) => [`${sign}${v}`, [v, sign]])).values()].sort((a, b) => a[0] - b[0]);
    const under = known.filter(([, sign]) => sign === '<').map(([v]) => v), over = known.find(([, sign]) => sign === '>')?.[0] ?? Infinity;
    /** WHO's signs, by place: "ISO3|year|sex|0, 1 or 2". They are written back when all the numbers have moved. */
    const signs = new Map([...marked(m)].map(([k, [, sign]]) => [k, sign]));
    const put = (k, sign) => { if (sign) signs.set(k, sign); else signs.delete(k); };
    /** A number as WHO would print it: a very small one becomes one of its limits. */
    const print = (v, k) => { const x = Number(Math.min(most, Math.max(0, v)).toFixed(m.decimals)), low = under.find((l) => x <= l); put(k, x >= over ? '>' : low != null ? '<' : ''); return x >= over ? over : low ?? x; };
    /** A limit stays the same limit in 19 of 20 cases. An exact figure moves with the others. */
    const moved = (v, by, k) => (signs.has(k) && r() < 0.95 ? v : print(v * by, k));
    drop(m, r() < 0.4 ? r() : null);
    for (const [iso, s] of Object.entries(m.series)) {
      const lists = [m.series, m.bySex?.F, m.bySex?.M], bands = [m.range, m.rangeBySex?.F, m.rangeBySex?.M], who = ['', 'F', 'M'], [year, was] = s.at(-1), shift = 1 + 0.04 * z();
      const at = (y, j, i) => `${iso}|${y}|${who[j]}|${i}`;
      if (r() < 0.02 && s.length > 3) {
        for (const l of [...lists, ...bands]) if (l?.[iso]?.at(-1)?.[0] === year) { l[iso].pop(); if (!l[iso].length) delete l[iso]; }
        for (const j of [0, 1, 2]) for (const i of [0, 1, 2]) signs.delete(at(year, j, i));
        continue;
      }
      lists.forEach((l, j) => { for (const p of l?.[iso] ?? []) p[1] = moved(p[1], shift, at(p[0], j, 0)); });
      bands.forEach((b, j) => { for (const p of b?.[iso] ?? []) { p[1] = moved(p[1], shift, at(p[0], j, 1)); p[2] = moved(p[2], shift, at(p[0], j, 2)); } });
      if (!moreYears) continue;
      const step = jumpy ? Math.exp(z()) : 1 + 0.05 * z(), now = print(s.at(-1)[1] * step, 'not kept'), times = now / (was || 1) || 1;
      lists.forEach((l, j) => { if (l?.[iso]?.at(-1)?.[0] === year) l[iso].push([year + 1, print(l[iso].at(-1)[1] * step, at(year + 1, j, 0))]); });
      bands.forEach((b, j) => {
        if (!b?.[iso]?.length || lists[j]?.[iso]?.at(-1)?.[0] !== year + 1) return;
        const [, lo, hi] = b[iso].at(-1), v = lists[j][iso].at(-1)[1];
        b[iso].push([year + 1, print(Math.min(v, lo * times), at(year + 1, j, 1)), print(Math.max(v, hi * times), at(year + 1, j, 2))]);
      });
      // What WHO writes beside the newest figure stands beside a newer one as well.
      for (const [, by] of m.remarks ?? []) if (by[iso]?.at(-1) === year) by[iso].push(year + 1);
    }
    if (hasSigns(m)) {
      const rows = { '': {}, F: {}, M: {} };
      for (const [k, sign] of signs) { const [iso, y, s, i] = k.split('|'); if (s != null && m.series[iso]) ((rows[s][iso] ??= {})[y] ??= ['', '', ''])[i] = sign; }
      const tidy = (by) => Object.fromEntries(Object.entries(by).map(([iso, ys]) => [iso, Object.entries(ys).map(([y, l]) => [Number(y), ...l])]));
      m.signs = tidy(rows['']);
      if (m.signsBySex) m.signsBySex = { F: tidy(rows.F), M: tidy(rows.M) };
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

  if (r() < 0.5) for (const m of Object.values(d.demographics.measures)) for (const s of Object.values(m.series)) if (s.length > 1) {
    const [[, before], [year, now]] = s.slice(-2), next = Number((2 * now - before).toFixed(2));
    s.push([year + 1, now < 0 ? next : Math.max(0, next)]);
  }
  for (const m of Object.values(d.demographics.measures)) drop(m, r() < 0.15 ? r() : null);
  if (r() < 0.5) {
    const year = ++d.ihr.latestYear;
    // One country in twenty has not sent its report yet.
    for (const c of Object.values(d.ihr.countries)) if (r() < 0.95) {
      for (const k of Object.keys(c.caps)) c.caps[k] = Math.min(100, Math.max(0, c.caps[k] + 10 * Math.round(z())));
      const all = Object.values(c.caps);
      c.capYear = year;
      c.total.push([year, Math.round(all.reduce((a, b) => a + b, 0) / all.length)]);
    }
  }
  const surveyed = Object.values(d.subnational.countries), unitOf = Object.fromEntries(d.subnational.catalogue.map((m) => [m.key, m.unit]));
  for (let i = Math.floor(r() * 4); i > 0; i--) {
    const c = surveyed[Math.floor(r() * surveyed.length)], year = 1 + Math.max(2025, ...Object.values(c.surveys).map((x) => x.year)), id = `NEW${year}DHS`;
    c.surveys[id] = { year, label: `${year} DHS` };
    for (const [key, lists] of Object.entries(c.measures)) {
      const [list] = lists, top = unitOf[key].startsWith('%') ? 100 : Infinity;
      if (c.inside?.[list.survey]) c.inside[id] = c.inside[list.survey];
      const rows = list.rows.map(([name, v, area, lo, hi, n]) => { const k = 1 + 0.1 * z(), to = (x) => (x == null ? null : Math.min(top, Math.max(0, Number((x * k).toFixed(1))))); return [name, to(v), area, to(lo), to(hi), n]; });
      c.measures[key] = [{ ...list, survey: id, rows }, ...lists].slice(0, 3);
    }
  }
  const { runs } = d.history, later = Math.floor(r() * 21), now = Date.parse(runs[0].at) + later * DAY;
  runs.unshift(...[2, 1].map((i) => ({ at: new Date(now + i * DAY / 2).toISOString(), sources: runs[0].sources, changes: [] })));
  runs.splice(2 + Math.ceil(r() * (runs.length - 2)));

  const read = Date.parse(runs[0].at), ago = (days) => new Date(read - days * DAY).toISOString();
  for (const s of Object.values(d.status)) Object.assign(s, { lastSuccess: ago(0), lastAttempt: ago(0) });
  const stamp = (o) => { for (const [k, v] of Object.entries(o)) if (v && typeof v === 'object') stamp(v); else if (/^(fetchedAt|checkedAt|fullCheckedAt|fullAt)$/.test(k) && typeof v === 'string') o[k] = ago(0); };
  for (const f of ['indicators', 'demographics', 'ihr', 'subnational', 'rainfall', 'review']) stamp(d[f]);
  const moved = Math.round((Date.parse(ago(0).slice(0, 10)) - Date.parse(d.rainfall.today)) / DAY), shifted = (x) => day(Date.parse(x) + moved * DAY);
  d.rainfall.today = shifted(d.rainfall.today);
  for (const c of d.rainfall.cities) for (const p of c.days) p[0] = shifted(p[0]);
  if (number % 2) return d;
  const carried = (kind, days) => ({ since: ago(days).slice(0, 10), tried: ago(0).slice(0, 10), kind, why: 'made up' });
  Object.assign(d.status.indicators, {
    held: { dtp3: { days: [ago(1).slice(0, 10)], reasons: ['made up'] }, malaria_deaths: { person: true, days: [ago(2).slice(0, 10)], reasons: ['made up'] } },
    carried: { dtp3: carried('held', 2), malaria_deaths: carried('held', 3), tb_incidence: carried('no-answer', 1) },
  });
  Object.assign(d.status.rainfall, { lastSuccess: ago(4), ok: false, kind: 'no-answer', error: 'made up' });
  d.review.checks[0].level = 'flag';
  for (const level of ['flag', 'note', 'ok']) d.review.totals[level] = d.review.checks.filter((c) => c.level === level).length;
  return d;
}

/** Runs all tests on one copy, builds it when asked, and gives back what failed, each with its reason. */
async function trial(number) {
  const dir = mkdtempSync(join(tmpdir(), 'revised-'));
  try {
    for (const f of readdirSync(root)) if (!['node_modules', '.git', '.astro', 'dist'].includes(f)) cpSync(join(root, f), join(dir, f), { recursive: true });
    symlinkSync(join(root, 'node_modules'), join(dir, 'node_modules'));
    for (const [f, v] of Object.entries(revised(number))) writeFileSync(join(dir, data, `${f}.json`), JSON.stringify(v));
    const run = (...args) => new Promise((done) => execFile(process.execPath, args, { cwd: dir, maxBuffer: 2 ** 26 }, (err, text, more) => done({ ok: !err, text: `${text}${more}` })));
    const tests = readdirSync(join(dir, 'tests')).filter((f) => f.endsWith('.test.mjs')).map((f) => `tests/${f}`);
    const { text: out } = await run('--test', '--test-concurrency=2', '--test-reporter=tap', ...tests);
    if (!/^# pass [1-9]/m.test(out)) return ['the tests did not run'];
    const pages = [];
    const live = await run('scripts/run-drill.mjs');
    if (!live.ok) pages.push(`the fault drill on these figures\n      ${live.text.trim().split('\n').slice(1, 6).join('\n      ')}`);
    if (build) {
      const made = await run(join(root, 'node_modules/astro/bin/astro.mjs'), 'build');
      const seen = made.ok && (await run('scripts/check-site.mjs', 'dist'));
      if (!made.ok) pages.push(`the pages could not be built\n      ${made.text.match(/^\s*(?:\[?\w*Error\b|\[ERROR\])[^\n]*(?:\n[^\n]*){0,5}/m)?.[0].replace(/\s*\n\s*/g, '\n      ') ?? made.text.trim().split('\n').at(-1)}`);
      else if (!seen.ok) pages.push(`the finished pages did not pass\n      ${seen.text.split('\n').filter((l) => /^STOP/.test(l)).slice(0, 5).join('\n      ')}`);
    }
    return [...pages, ...[...out.matchAll(/^not ok \d+ - ([^\n]*)\n[\s\S]*?error: ([\s\S]{0,300})/gm)].map(([, name, why]) => `${name}\n      ${why.replace(/^[|>]-?/, '').replace(/\s+/g, ' ').trim()}`)];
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
