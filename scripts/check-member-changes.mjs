#!/usr/bin/env node
/**
 * Gatekeeper for the member workspace: did this person touch anything but their own content?
 * The rules are in scripts/lib/members.mjs. scripts/publish-members.mjs asks this for every save.
 *
 *   node scripts/check-member-changes.mjs --actor <github username> [--base origin/main] [--head HEAD] [--people origin/main]
 *
 * base    the site before the change
 * head    the site after the change; only read as data, never run
 * people  where the profiles are read that say who is who: always the main branch
 *
 * Exits 0 when every change is allowed, 1 otherwise, printing one line per problem.
 */
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { personOf, problemsOf } from './lib/members.mjs';

const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 256 * 1024 * 1024 });
const show = (ref, file) => { try { return git('show', `${ref}:${file}`); } catch { return null; } };
const lines = (s) => s.split('\0').filter(Boolean);

export const readPeople = (ref) => lines(git('ls-tree', '-r', '-z', '--name-only', ref, 'src/content/people/')).filter((f) => f.endsWith('.md')).map((f) => ({ id: f.split('/').pop().replace(/\.md$/, ''), text: show(ref, f) }));

/** What changed between two commits, as [{ status, file, link }]. `link`: the new version is no ordinary file. */
function changesBetween(base, head) {
  const raw = lines(git('diff', '--raw', '-z', '--no-renames', '--no-abbrev', base, head));
  const out = [];
  for (let i = 0; i + 1 < raw.length; i += 2) {
    const [, mode, , , status] = raw[i].split(' ');
    out.push({ status, file: raw[i + 1], link: status !== 'D' && mode !== '100644' && mode !== '100755' });
  }
  return out;
}

/** → { me, changes, problems }. `me` is null when the account belongs to no profile. */
export function checkChange({ actor, base, head, people }) {
  const me = personOf(actor, people);
  const changes = changesBetween(base, head);
  if (!me) return { me, changes, problems: [`${actor || 'This account'} is not linked to a member profile. An admin must write "github: ${actor || '…'}" on the profile first.`] };
  const problems = problemsOf(me, changes, {
    before: (f) => show(base, f),
    after: (f) => show(head, f),
    size: (f) => Number(git('cat-file', '-s', `${head}:${f}`)),
    usedBy: (f) => { let hits; try { hits = lines(git('grep', '-l', '-z', '-F', '-e', f.replace(/^public/, ''), base, '--', 'src/content')); } catch { hits = []; } return hits.map((h) => { const p = h.slice(h.indexOf(':') + 1); return [p, show(base, p)]; }); },
  });
  if (!me.admin) for (const c of changes) if (c.link) problems.push(`${c.file}: this is a link to another file, not a file.`);
  return { me, changes, problems };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > -1 ? process.argv[i + 1] : fallback; };
  const actor = arg('actor', process.env.GITHUB_ACTOR) ?? '';
  const main = arg('base', 'origin/main'), head = arg('head', 'HEAD');
  const base = git('merge-base', main, head).trim();
  const { me, changes, problems } = checkChange({ actor, base, head, people: readPeople(arg('people', main)) });
  if (!changes.length) console.log('No changes to check.');
  else if (problems.length) {
    console.error(`✗ This change by ${actor} is not allowed:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    process.exitCode = 1;
  } else console.log(`✓ ${changes.length} ${changes.length === 1 ? 'change' : 'changes'} by ${actor} (${me.id}): ${me.admin ? 'an admin may change everything' : 'all within their own content'}.`);
}
