/** The last look before publishing has to catch each fault it promises to catch, and leave good pages alone. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkPages, checkDownload, grouped, wordsOn, RULES } from '../scripts/lib/pagecheck.mjs';

const head = '<title>Malaria</title><meta name="description" content="Malaria in 54 countries."><link rel="canonical" href="https://site.org/a/"><meta property="og:image" content="https://site.org/share/a.png">';
const page = (body, extra = '') => `<html><head>${head}${extra}</head><body><main><h1>Malaria</h1>${body}</main></body></html>`;
const files = new Set(['/share/a.png', '/data/a.csv', '/a/index.html', '/b/index.html']);
const run = (body, o = {}, more = {}) => checkPages(new Map([['/a/', page(body, o.extra)], ['/b/', page('<p id="end">Fine.</p>')], ...Object.entries(more)]), files, o);
const rules = (r) => [...r.stop.map((x) => `stop:${x.rule}`), ...r.note.map((x) => `note:${x.rule}`)];

test('a good page passes', () => {
  const r = run('<p>In <b>2025</b>, 1 country and 11 countries (2.1 cases per 1,000) had <a href="/b/#end">a goal</a>. See <a href="/data/a.csv">the file</a>, <a href="https://who.int">WHO</a>, <a href="#top" id="top">up</a>.</p><script>const x = null; undefined;</script>');
  assert.deepEqual(rules(r), []);
  assert.equal(r.count.pages, 2);
  assert.equal(r.count.links, 3);
});
test('a missing number or name stops the publishing', () => {
  for (const bad of ['<p>NaN% of adults</p>', '<p>Deaths in undefined</p>', '<p>[object Object]</p>', '<img src="/share/a.png" alt="Map of null">', '<a href="/b/?c=undefined">x</a>', '<p data-tip="Kenya|Infinity">x</p>']) assert.ok(rules(run(bad)).includes('stop:holes'), bad);
  assert.deepEqual(rules(run('<p>The null hypothesis was not rejected.</p>')), []);
});
test('private addresses and keys stop the publishing; the public contact address does not', () => {
  assert.deepEqual(rules(run('<p>Write to someone@example.org</p>')), ['stop:private']);
  assert.deepEqual(rules(run('<p>Write to Hello@example.org</p>', { allowed: ['hello@example.org'] })), []);
  assert.deepEqual(rules(run(`<p>${'ghp_'}${'a'.repeat(36)}</p>`)), ['stop:private']);
});
test('an odd word that WHO wrote is listed and does not hold back an outbreak notice', () => {
  const quoted = ['The cause of 12 deaths is still undefined, and samples were sent to the laboratory.', 'Write to  outbreak@who.example for details.'];
  assert.deepEqual(rules(run('<blockquote>The cause of 12 deaths is still <b>undefined</b>, and samples were sent to the laboratory.</blockquote>', { quoted })), ['note:wording']);
  assert.deepEqual(rules(run('<p>Write to outbreak@who.example for details.</p>', { quoted })), ['note:private']);
  // The same word in a sentence of ours is still a hole, also on a page that shows WHO's text.
  assert.deepEqual(rules(run('<p>The cause of 12 deaths is still undefined, and samples were sent to the laboratory.</p><p>12 deaths in undefined</p>', { quoted })), ['stop:holes']);
  assert.deepEqual(rules(run('<p>Write to outbreak@who.example or to someone@example.org</p>', { quoted })), ['stop:private', 'note:private']);
});
test('a link that runs a program stops the publishing', () => {
  for (const bad of ['<a href="javascript:alert(1)">x</a>', '<a class="x" href="JaVa\tScRiPt:alert(1)">x</a>', '<a href="java&#115;cript:alert(1)">x</a>', "<a href='vbscript:x'>x</a>", '<form action="javascript:x"></form>', '<a href="data:text/html;base64,AAAA">x</a>']) assert.ok(rules(run(bad)).includes('stop:code'), bad);
  for (const good of ['<a href="https://example.org/javascript:1">x</a>', '<a href="mailto:hello@example.org">x</a>', '<a href="/b/">javascript: a language</a>']) assert.ok(!rules(run(good, { allowed: ['hello@example.org'] })).includes('stop:code'), good);
});
test('a page that was not made stops the publishing', () => {
  assert.deepEqual(rules(run('<p>x</p>', { expected: ['/b/', '/zambia/'] })), ['stop:missing']);
});
test('wrong links and lost pictures are listed, not stopped', () => {
  assert.deepEqual(rules(run('<a href="/nowhere/">x</a>')), ['note:links']);
  assert.deepEqual(rules(run('<a href="/b/#gone">x</a>')), ['note:links']);
  assert.deepEqual(rules(run('<a href="../b/">x</a>')), []);
  assert.deepEqual(rules(run('<img src="/share/lost.png" alt="A map">')), ['note:pictures']);
  assert.deepEqual(rules(run('<p id="x">1</p><p id="x">2</p>')), ['note:links']);
});
test('when many links are wrong, something under all pages broke, and that stops the publishing', () => {
  const many = Array.from({ length: 30 }, (_, i) => `<a href="/gone-${i}/">x</a>`).join('');
  assert.ok(rules(run(many)).includes('stop:links'));
});
test('a site that lives under its own folder is read with that folder', () => {
  const r = checkPages(new Map([['/a/', page('<a href="/force/b/">b</a><a href="/b/">lost</a>')], ['/b/', page('')]]), new Set(['/share/a.png']), { base: '/force/' });
  assert.deepEqual(r.note.map((x) => [x.rule, x.what]), [['links', '/b/: leaves the site’s own address'], ['pictures', '/share/a.png: leaves the site’s own address'], ['pictures', '/share/a.png: leaves the site’s own address']]);
});
test('short addresses must lead somewhere', () => {
  const to = (u) => ({ '/zambia/': `<meta http-equiv="refresh" content="0; url=${u}">` });
  assert.deepEqual(rules(run('<p>x</p>', {}, to('/b/#end'))), []);
  assert.deepEqual(rules(run('<p>x</p>', {}, to('/c/'))), ['note:links']);
});
test('names, doubled words, stray marks and plurals', () => {
  for (const bad of ['<p>The dTP3 vaccine</p>', '<p aria-label="Map of hIV prevalence">x</p>']) assert.deepEqual(rules(run(bad)), ['note:names'], bad);
  for (const bad of ['<p>Named in 1 countries.</p>', '<p>It is in in Kenya.</p>', '<p>5%% of adults</p>', '<p>Kenya ,Uganda</p>', '<p>The end..</p>']) assert.deepEqual(rules(run(bad)), ['note:wording'], bad);
  for (const good of ['<p>1 in 21 children, 0.1 cases, 1–2 years, 1,001 deaths…</p>', '<p>iLearnZed, dS/dt, pH and mRNA.</p>', '<p>What it is, is clear. That that is.</p>']) assert.deepEqual(rules(run(good)), [], good);
});
test('one title, one description, one main heading', () => {
  const r = checkPages(new Map([['/a/', '<html><body><h1>a</h1><h1>b</h1></body></html>']]), new Set(), {});
  assert.deepEqual(r.note.map((x) => x.what), ['no title', 'no description', '2 main headings']);
});
test('downloads open, have rows and no holes', () => {
  assert.equal(checkDownload('/a.csv', 'iso3,country,value\nZMB,"Zambia, a country",1\n'), '');
  assert.equal(checkDownload('/a.csv', '# source: WHO\niso3,value\nZMB,1\n'), '');
  assert.match(checkDownload('/a.csv', 'iso3,value\n'), /no rows/);
  assert.match(checkDownload('/a.csv', 'iso3,value\nZMB,NaN\n'), /row 2 has a missing figure/);
  assert.match(checkDownload('/a.csv', 'iso3,value\nZMB,1,2\n'), /row 2 has 3 columns, the first has 2/);
  assert.equal(checkDownload('/a.json', '{"a":[1,null]}'), '');
  assert.match(checkDownload('/a.json', '{"a":'), /does not open/);
  assert.match(checkDownload('/a.json', '[]'), /empty/);
});
test('the same fault on many pages is listed once', () => {
  assert.deepEqual(grouped([{ rule: 'links', page: '/a/', what: 'x' }, { rule: 'links', page: '/b/', what: 'x' }, { rule: 'names', page: '/a/', what: 'y' }]).map((x) => [x.page, x.pages]), [['/a/', 2], ['/a/', 1]]);
});
test('every rule is described in words for the public page', () => {
  for (const says of Object.values(RULES)) assert.match(says, /^[A-Z].{15,}[^.]$/);
  assert.equal(wordsOn('<p>One <b>word</b></p><p>two&nbsp;&amp; three</p>'), 'One word\ntwo\u00a0& three');
});
