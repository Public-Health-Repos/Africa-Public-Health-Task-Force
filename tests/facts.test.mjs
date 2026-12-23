/**
 * Facts that stand on more than one page: how often the data are read, what exists and what is only planned.
 * Each test compares what the pages say with the thing itself.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { sections } from '../src/site.ts';
import { mark } from '../src/lib/guess.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const root = new URL('../', import.meta.url).pathname;
const files = (dir) => readdirSync(join(root, dir)).flatMap((f) => (statSync(join(root, dir, f)).isDirectory() ? (f === 'generated' ? [] : files(`${dir}/${f}`)) : [`${dir}/${f}`]));
const hint = (href) => sections.flatMap((s) => s.pages).find((p) => p.href === href).hint;
/** Entries of a folder that visitors can open. */
const published = (dir) => files(`src/content/${dir}`).filter((f) => f.endsWith('.md') && !/^draft:\s*true/m.test(read(f)));

test('"twice a day" is what the schedule does', () => {
  const said = read('src/lib/facts.ts').match(/READ_OFTEN = '(.+?)'/)[1];
  const runs = read('.github/workflows/deploy.yml').match(/^\s*- cron: '\d+ \d+ \* \* \*'/gm).length;
  assert.equal(said, ['never', 'once a day', 'twice a day', 'three times a day'][runs]);
});

test('no page gives another number for how often the data are read', () => {
  // The library and the data check are being rewritten: take their names away here when they say "twice a day".
  const later = ['src/pages/library/index.astro', 'src/pages/sources/index.astro', 'src/lib/limits.ts'];
  const wrong = /(refreshed|updated|rebuilt|retrieved|fetched)( automatically)? (daily|every day|once a day)|\bdaily (check|outbreak page)\b|outbreak news daily|rain every day/i;
  const found = files('src').filter((f) => /\.(astro|ts|md)$/.test(f) && !later.includes(f))
    .flatMap((f) => { const m = read(f).match(wrong); return m ? [`${f}: "${m[0]}"`] : []; });
  assert.deepEqual(found, []);
});

test('every text about torn bed nets says that a torn net is still better than none', () => {
  assert.match(read('src/content/briefings/coverage-is-not-protection.md'), /A torn net is still better than no net\. Keep sleeping under it until you get a new one\./);
  assert.match(read('src/content/models/malaria-effective-coverage.md'), /keep using a torn net until it is replaced/);
  assert.match(read('src/models/registry.ts'), /id: 'intact'.*still better than no net/);
});

test('the menu does not promise videos or courses before there are any', () => {
  for (const [dir, href, open] of [['videos', '/videos/', () => true], ['courses', '/courses/', (f) => /^status:\s*Open/m.test(read(f))]]) {
    const some = published(dir).some(open);
    assert.equal(/preparing/.test(hint(href)), !some, `${href}: "${hint(href)}", and ${some ? 'something is' : 'nothing is'} published`);
  }
});

test('the totals in the menu are the totals of the data', () => {
  const measures = Object.keys(JSON.parse(read('src/data/generated/indicators.json')).indicators).length;
  assert.match(hint('/watch/explorer/'), new RegExp(`\\b${measures} measures\\b`));
  const cities = JSON.parse(read('src/data/countries.json')).length;
  assert.match(hint('/watch/climate/'), new RegExp(`\\b${cities} cities\\b`));
});

test('Rain watch names the three cities that are not the capital', () => {
  const at = Object.fromEntries(JSON.parse(read('src/data/countries.json')).map((c) => [c.iso3, c.city]));
  const line = read('src/lib/limits.ts').match(/For Burundi, Côte d’Ivoire and Equatorial Guinea[^']+/)?.[0] ?? '';
  for (const iso of ['BDI', 'CIV', 'GNQ']) assert.ok(line.includes(at[iso]), `${iso}: ${at[iso]} is not in "${line}"`);
});

test('no page says that the rain is measured in the capital of every country', () => {
  const found = files('src').filter((f) => /\.(astro|ts|md)$/.test(f))
    .flatMap((f) => { const m = read(f).match(/\b(54|every African|all African) capitals?\b|\beach capital city\b/i); return m ? [`${f}: "${m[0]}"`] : []; });
  assert.deepEqual(found, []);
});

test('the guess page explains "Very close" as the marking does', () => {
  const close = (real, end) => mark({ up: false }, { years: [2000, 2001, 2002], values: [real, real, real], known: 1, top: 200 }, [real, real, end]).close;
  const page = read('src/pages/watch/guess.astro');
  const [share, height] = page.match(/within (\d+)% of WHO’s figure, or within (\d+)% of the height of the chart/).slice(1).map((n) => Number(n) / 100);
  assert.deepEqual([close(100, 100 + share * 100), close(100, 101 + share * 100)], [true, false]);
  assert.deepEqual([close(1, 1 + height * 200), close(1, 1.5 + height * 200)], [true, false]);
});
