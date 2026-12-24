/**
 * Brings back a saved file of ours that can no longer be read, from its last good version in git.
 *
 *   node scripts/mend-data.mjs            the files in src/data/generated
 *   node scripts/mend-data.mjs <folder>   the same in another copy of the project
 *
 * The tests read these files before anything is refreshed, so one of them cut in half would stop every refresh, the
 * one that would repair it included. This runs first (.github/workflows/deploy.yml). It looks only at whether a file
 * can be read: what is in it is the business of the gate and of the review. The warning it prints shows on the run.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(process.argv[2] ?? fileURLToPath(new URL('..', import.meta.url)));
const dir = 'src/data/generated';
/** Without one of these the site cannot be built. */
const NEEDED = ['demographics', 'history', 'ihr', 'indicators', 'rainfall', 'review', 'signals', 'status', 'subnational'].map((f) => `${dir}/${f}.json`);

const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 2 ** 28, stdio: ['ignore', 'pipe', 'pipe'] });
const sound = (text) => { try { const v = JSON.parse(text); return v !== null && typeof v === 'object'; } catch { return false; } };
const here = (file) => { const at = path.join(root, file); return existsSync(at) ? readFileSync(at, 'utf8') : ''; };

const files = existsSync(path.join(root, dir)) ? readdirSync(path.join(root, dir), { recursive: true }).filter((f) => String(f).endsWith('.json')).map((f) => `${dir}/${f}`) : [];
const damaged = [...new Set([...NEEDED, ...files])].filter((f) => !sound(here(f)));
if (!damaged.length) console.log(`Each of our ${files.length} saved files can be read.`);
else {
  // GitHub gives a run only the newest commit. The older versions are fetched when they are needed.
  try { if (git('rev-parse', '--is-shallow-repository').trim() === 'true') git('fetch', '--quiet', '--deepen', '300'); } catch (err) { console.log(`The older versions could not be fetched: ${err.message.split('\n')[0]}`); }
  for (const file of damaged) {
    let good;
    for (const line of git('log', '--format=%H %cs', '--', file).trim().split('\n').filter(Boolean)) {
      const [commit, day] = line.split(' ');
      let text = '';
      try { text = git('show', `${commit}:${file}`); } catch { /* this commit removed it */ }
      if (sound(text)) { good = { text, day }; break; }
    }
    if (good) {
      writeFileSync(path.join(root, file), good.text);
      console.log(`::warning title=A damaged file was brought back::${file} could not be read. It is now as it was saved on ${good.day}.`);
    } else {
      console.log(`::error title=A damaged file::${file} cannot be read, and no earlier version of it can.`);
      process.exitCode = 1;
    }
  }
}
