/** The check that presses every button has to know a broken answer when it reads one, and leave good answers alone. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { broken, judge, says, schoolFault, serve, verdict } from '../scripts/press-buttons.mjs';
import { checkPages } from '../scripts/lib/pagecheck.mjs';

const BAD = ['NaN% of adults', 'NaNmm of rain', 'Deaths in undefined: 12', 'Infinity times more', '-Infinity', '[object Object]', 'About null in 100'];
const GOOD = ['7.3 in 1,000 people', 'The null hypothesis was not rejected.', 'A null result', 'Banana, Nancy and infinity pools', 'no figure', 'An object of study', '–'];

test('text with a missing number or name is broken, other text is not', () => {
  for (const t of BAD) assert.ok(broken(t), t);
  for (const t of GOOD) assert.equal(broken(t), '', t);
  assert.equal(broken(undefined), '');
});
test('what is reported is the line around the hole, not the whole page', () => {
  const page = `First line\n${'a '.repeat(80)}In Egypt about NaN% of children were ill ${'b '.repeat(80)}\nLast line`;
  const said = broken(page);
  assert.match(said, /In Egypt about NaN% of children/);
  assert.ok(said.length < 120 && !/First|Last/.test(said), said);
});
test('the finished pages are held to the same rule', () => {
  const page = (t) => `<html><head><title>T</title><meta name="description" content="D"></head><body><h1>H</h1><p>${t}</p></body></html>`;
  const stopped = (t) => checkPages(new Map([['/a/', page(t)]]), new Set()).stop.some((x) => x.rule === 'holes');
  for (const t of BAD.filter((t) => t !== 'NaNmm of rain')) assert.ok(stopped(t), t);
  for (const t of GOOD) assert.ok(!stopped(t), t);
});
test('an answer has to say something', () => {
  for (const t of ['12', 'Yes', 'Côte d’Ivoire', 'ማላሪያ']) assert.ok(says(t), t);
  for (const t of ['', ' \n', '–', '%', undefined]) assert.ok(!says(t), String(t));
});
test('one look at a page: every kind of fault is named in plain words, and a good page has none', () => {
  assert.deepEqual(judge({ title: 'Malaria', words: 'About 12 in 100', labels: ['Map of Africa'], answers: { 'the answer': '12 in 100' }, wide: 0 }), []);
  assert.deepEqual(judge({ title: '', words: 'fine' }), ['the page has no title']);
  assert.deepEqual(judge({ title: 'T', words: 'x\nNaN mm\ny', labels: ['Lusaka, undefined'] }), ['“NaN mm” is on the page', '“Lusaka, undefined” is on the page']);
  assert.deepEqual(judge({ answers: { 'the answer for Kenya': ' ', 'the answer for Mali': 'NaN in 100' } }), ['the answer for Kenya is empty', 'the answer for Mali reads “NaN in 100”']);
  assert.deepEqual(judge({ title: 'T', wide: 34.4 }), ['the page is 34 px wider than its screen']);
  assert.deepEqual(judge({ title: 'T', wide: 1 }), []);
});
test('a page full of holes gives a short report', () => {
  const r = judge({ title: 'T', labels: Array.from({ length: 9 }, (_, i) => `Day ${i}: NaN mm`) });
  assert.equal(r.length, 4);
  assert.equal(r[3], '6 more texts like that');
});
test('in the school, only children who are not protected catch measles', () => {
  assert.equal(schoolFault('Ethiopia 44 caught measles of 44 not protected WHO’s 95% 6 caught measles\nof 9 not protected'), '');
  assert.match(schoolFault('Ethiopia 44 caught measles of 44 not protected WHO’s 95% 12 caught measles of 9 not protected'), /12 caught measles, but only 9/);
  assert.equal(schoolFault('1,020 caught measles of 1,100 not protected'), '');
  assert.match(schoolFault('Ethiopia'), /missing/);
});
test('only a failure that comes three times out of three counts', () => {
  assert.equal(verdict([[]]), 'good');
  assert.equal(verdict([['x']]), 'again');
  assert.equal(verdict([['x'], ['x']]), 'again');
  assert.equal(verdict([['x'], ['x'], ['y']]), 'broken');
  assert.equal(verdict([['x'], []]), 'unsteady');
  assert.equal(verdict([['x'], ['x'], []]), 'unsteady');
});
test('the small server answers like the live one, also under an address with capitals', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'press-'));
  mkdirSync(join(dir, 'watch'));
  writeFileSync(join(dir, 'index.html'), 'home'); writeFileSync(join(dir, 'watch', 'index.html'), 'watch'); writeFileSync(join(dir, '404.html'), 'lost'); writeFileSync(join(dir, 'a.json'), '{}');
  try {
    for (const [base, root] of [['/', '/'], ['', '/'], ['/Task-Force', '/Task-Force/'], ['/Task-Force/', '/Task-Force/']]) {
      const site = await serve(dir, base);
      const get = async (path, o = {}) => { const r = await fetch(site.origin + path, { redirect: 'manual', ...o }); return [r.status, await r.text(), r.headers.get('content-type')]; };
      assert.equal(site.root, root);
      assert.deepEqual((await get(root)).slice(0, 2), [200, 'home']);
      assert.deepEqual((await get(`${root}watch/?c=zmb`)).slice(0, 2), [200, 'watch']);
      assert.equal((await get(`${root}watch`))[0], 301);
      assert.deepEqual(await get(`${root}a.json`), [200, '{}', 'application/json']);
      assert.deepEqual((await get(`${root}a.json`, { method: 'HEAD' })).slice(0, 2), [200, '']);
      assert.deepEqual((await get(`${root}nothing/`)).slice(0, 2), [404, 'lost']);
      assert.equal((await get(`${root}%E0%A4%A/`))[0], 404);
      if (root !== '/') assert.equal((await get('/watch/'))[0], 404);
      site.stop();
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
