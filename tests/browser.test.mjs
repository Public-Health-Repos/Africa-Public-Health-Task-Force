// What a browser loads has to be readable by the browsers people have. A look-behind in a regular expression stops the whole
// file on an iPhone with iOS 15, and with it the search or the page's controls.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const walk = (dir) => readdirSync(join(ROOT, dir)).flatMap((f) => { const p = join(dir, f); return statSync(join(ROOT, p)).isDirectory() ? walk(p) : [p]; });
const imports = (text) => [...text.matchAll(/(?:from|import)\s*\(?\s*'(\.[^']+)'/g)].map((m) => m[1]);
const found = (from, to) => { const p = join(dirname(from), to); return [p, `${p}.ts`, `${p}/index.ts`].find((x) => existsSync(join(ROOT, x)) && statSync(join(ROOT, x)).isFile()); };

/** Every file of ours that ends in a script on a page: the ones in src/scripts, those a page's own script asks for, and all they load. */
function shipped() {
  const start = walk('src/scripts').filter((f) => f.endsWith('.ts'));
  const own = [];
  for (const f of walk('src').filter((x) => x.endsWith('.astro'))) {
    const text = readFileSync(join(ROOT, f), 'utf8').replace(/^---[\s\S]*?\n---/, '');
    for (const [, attrs, body] of text.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
      if (/set:html|type="application/.test(attrs)) continue;
      own.push([f, body]);
      start.push(...imports(body).map((i) => found(f, i)).filter(Boolean));
    }
  }
  const all = new Set();
  const add = (f) => { if (all.has(f)) return; all.add(f); imports(readFileSync(join(ROOT, f), 'utf8').replace(/^import type .*$/gm, '')).map((i) => found(f, i)).filter((x) => x && x.endsWith('.ts')).forEach(add); };
  start.forEach(add);
  return { files: [...all].sort(), own };
}

test('no script on a page needs a browser newer than the ones people have', () => {
  const { files, own } = shipped();
  assert.ok(files.length > 40, `only ${files.length} files found`);
  for (const must of ['src/lib/find.ts', 'src/lib/match.ts', 'src/scripts/charts.ts']) assert.ok(files.includes(must), `${must} is among them`);
  const bad = [...files.map((f) => [f, readFileSync(join(ROOT, f), 'utf8')]), ...own].filter(([, text]) => /\(\?<[=!]/.test(text)).map(([f]) => relative('', f));
  assert.deepEqual(bad, [], 'a look-behind, which Safari knows since 16.4 only');
});
