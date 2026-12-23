/** The pictures of the trials may only show what the texts of the methods already say. */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { TRIALS, points } from '../src/lib/trials.ts';

const dir = new URL('../src/content/breakthroughs/', import.meta.url);
const text = (id) => readFileSync(new URL(`${id}.md`, dir), 'utf8');
/** Is this number printed by itself, and not as a part of another one? */
const says = (page, n) => new RegExp(`(?<![\\d.])${String(n).replace('.', '\\.')}(?![\\d]|\\.\\d)`).test(page);

test('every method has its trial described, and no other', () => {
  assert.deepEqual(Object.keys(TRIALS).sort(), readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => f.replace(/\.md$/, '')).sort());
});

test('every number in a picture is already in the text of its method', () => {
  for (const [id, t] of Object.entries(TRIALS)) {
    const page = text(id);
    for (const p of t.pictures) {
      for (const r of p.rows) {
        const n = Math.abs(r.found ?? r.points).toFixed(1);
        assert.ok(says(page, n), `${id}: ${r.name} ${n} is not in the text`);
      }
      const trial = p.trial.match(/Trial (T\d)/)[1];
      assert.ok(page.includes(trial), `${id}: the text does not name trial ${trial}`);
    }
    // Numbers in the words around the pictures as well.
    for (const s of [t.how, t.against, t.lost, ...t.pictures.flatMap((p) => [p.when, p.trial, p.result])]) {
      for (const [n] of s.replace(/\bT\d\b|\bC2\b/g, '').matchAll(/\d+(?:\.\d+)?/g)) if (n !== '100') assert.ok(says(page, n), `${id}: ${n} is not in the text: ${s}`);
    }
  }
});

test('where a method lost is said, and a loss is drawn as a loss', () => {
  for (const [id, t] of Object.entries(TRIALS)) assert.ok(t.lost.length > 20, id);
  assert.equal(TRIALS['reading-late-reports'].pictures[0].rows.at(-1).points, -1.8);
  assert.match(text('reading-late-reports'), /the rule cost 1\.8 points/);
  assert.match(text('episphere-detection'), /3\.3 points behind seasonal regression/);
  assert.equal(points(-1.8), '−1.8');
  assert.equal(points(3), '+3.0');
});

test('no sentence is longer than 25 words', () => {
  for (const [id, t] of Object.entries(TRIALS)) {
    for (const s of [t.how, t.against, t.lost, ...t.pictures.flatMap((p) => [p.when, p.trial, p.result])].join('\n').split(/(?<=[.!?:])\s+|\n/)) {
      assert.ok(s.split(/\s+/).length <= 25, `${id}: ${s}`);
    }
  }
});
