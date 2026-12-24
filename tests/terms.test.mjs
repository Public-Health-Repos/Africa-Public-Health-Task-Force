import test from 'node:test';
import assert from 'node:assert/strict';
import { glossary, slugify } from '../src/data/glossary.ts';
import { explain, inShort } from '../src/lib/terms.ts';

const page = (body) => `<html><head><title>incidence</title></head><body><nav><p>incidence</p></nav><main id="main">${body}</main><footer><p>incidence</p></footer></body></html>`;
const run = (body) => explain(page(body), '/glossary/').match(/<main id="main">([\s\S]*)<\/main>/)[1];
const marked = (html) => [...html.matchAll(/<a class="term" href="\/glossary\/#([\w-]+)"[^>]*>([^<]*)<\/a>/g)].map((m) => `${m[1]}:${m[2]}`);
const plain = (html) => html.replace(/<a class="term"[^>]*>([^<]*)<\/a>/g, '$1');

test('the first use of a hard word is explained, and only the first', () => {
  const out = run('<p>Incidence rose. Then incidence fell, and prevalence with it.</p><p>The incidence is high.</p>');
  assert.deepEqual(marked(out), ['incidence:Incidence', 'prevalence:prevalence']);
  assert.match(out, /data-tip="Incidence\|New cases arising in a population over a period, usually given per 1,000 or 100,000 people per year\."/);
});
test('headings, links, buttons, quotations, charts and programs are left alone', () => {
  const body = '<h2>Incidence</h2><p><a href="/x/">incidence</a> <button>incidence</button> <strong>incidence</strong></p><blockquote><p>incidence</p></blockquote><svg><text>incidence</text></svg><script>const p = "<p>incidence</p>";</script><div>incidence</div><p title="incidence > 5" data-x=\'{"a":"incidence"}\'>Nothing here.</p><!-- <p>incidence</p> --><div class="m-refs refs"><ul><li>The incidence of measles. The Lancet.</li></ul></div>';
  assert.equal(run(body), body);
});
test('a word that is only there for screen readers is not made into a link that nobody can see', () => {
  const out = run('<p><span class="visually-hidden">incidence </span><span class="sr">prevalence</span>5</p><p>The incidence is high.</p>');
  assert.deepEqual(marked(out), ['incidence:incidence']);
  assert.match(out, /<p>The <a class="term"/);
});
test('capital letters and whole words count', () => {
  const out = run('<p>Wash your hands. WASH works. The codes SDGHIV and IHRX mean nothing. R0 and R₀. A co-incidence, incidences.</p>');
  assert.deepEqual(marked(out), ['wash:WASH', 'basic-reproduction-number:R0']);
});
test('a word explained only inside a closed box is explained again in the open text', () => {
  const out = run('<details><summary>Assumptions</summary><p>The median.</p><p>The median again.</p></details><p>The median country.</p><details open><p>median</p></details>');
  assert.deepEqual(marked(out), ['median:median', 'median:median']);
});
test('nothing else on the page changes, whatever the HTML looks like', () => {
  const odd = '<p>a < b & c</p><ul><li>one<br>incidence<img alt="x > y" src=\'a.png\'></li><li>two</li></ul><table><tbody><tr><td data-label="A">median <em>R0</em></td></tr></tbody></table><p>5 &lt; 6 prevalence&nbsp;rate</p>';
  assert.equal(plain(run(odd)), odd);
  assert.deepEqual(marked(run(odd)), ['incidence:incidence', 'median:median', 'basic-reproduction-number:R0', 'prevalence:prevalence']);
  assert.equal(explain('<html><body>no main here</body></html>', '/glossary/'), '<html><body>no main here</body></html>');
});
test('every entry has its own address and its own words, and says what it means in one short sentence', () => {
  const ids = glossary.map((t) => slugify(t.term));
  assert.equal(new Set(ids).size, ids.length);
  const words = glossary.flatMap((t) => t.match ?? []);
  assert.equal(new Set(words).size, words.length);
  for (const t of glossary.filter((x) => x.match)) { const s = inShort(t); assert.ok(s.length <= 180 && /[.!?]$/.test(s), `${t.term}: ${s.length} ${s}`); }
});
