/**
 * Publishes what members saved in the workspace at /members/.
 *
 *   node scripts/publish-members.mjs [--gates "<command>"]
 *
 * The editor saves to the branch "members". This program runs from the main branch only
 * (.github/workflows/members.yml), so a member cannot change it, and it reads the branch
 * "members" as data. Each time it looks at everything that is waiting there, so no save is
 * forgotten when several people save at once:
 *
 * 1. Who made it? Every save in the editor is one commit that GitHub signs, with the signed-in
 *    person as its author. Nobody can write another name there. A commit without GitHub's own
 *    signature came from somewhere else and is not published.
 * 2. Is it theirs to change? scripts/check-member-changes.mjs, one save at a time, on top of the
 *    site as it is now. What one person did wrong does not touch what another did right.
 * 3. Does the site still pass every check? The same checks as before each publication.
 *    When they fail, the saves are tried one by one to find the one that breaks it.
 *
 * What passes is merged into main and published. Then the branch is put level with main, but only
 * when nobody has saved in the meantime; a newer save waits for the next run. A save that is
 * refused stays readable on GitHub, and its author is told why in an issue.
 *
 * Steps 1 and 2 happen inside git's own store. A file that has not passed them is never written to
 * the working folder, because programs run from that folder.
 *
 * Needs: a full checkout of main, the command `gh`, and in the environment GH_TOKEN and GITHUB_REPOSITORY.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { checkChange, readPeople } from './check-member-changes.mjs';
import { issueSteps } from './lib/alarm.mjs';
import { carryOut, findIssue, gh } from './lib/github.mjs';

const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > -1 ? process.argv[i + 1] : fallback; };
const GATES = arg('gates', 'npm ci && npm test && npm run build && node scripts/check-site.mjs dist');
const REPO = process.env.GITHUB_REPOSITORY;
const ENV = { ...process.env, GIT_COMMITTER_NAME: 'aphtf-members-bot', GIT_COMMITTER_EMAIL: '41898282+github-actions[bot]@users.noreply.github.com', GIT_AUTHOR_NAME: 'aphtf-members-bot', GIT_AUTHOR_EMAIL: '41898282+github-actions[bot]@users.noreply.github.com' };
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', env: ENV, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 256 * 1024 * 1024 }).trim();
const can = (...a) => { try { git(...a); return true; } catch (e) { console.log(String(e.stderr ?? e.message).trim()); return false; } };
const rev = (ref) => git('rev-parse', '--verify', `${ref}^{commit}`);
const parentsOf = (sha) => git('rev-list', '--parents', '-n', '1', sha).split(' ').slice(1);
const list = (s) => s.split('\n').filter(Boolean);
const say = (text) => { console.log(text); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n\n`); };

/** Who made this commit, according to GitHub: { login } or { problem }. */
function authorOf(sha) {
  const c = JSON.parse(gh(['api', `repos/${REPO}/commits/${sha}`]));
  const v = c.commit?.verification;
  if (/^gpgverify/.test(v?.reason ?? '')) throw new Error('GitHub could not check a signature just now. Nothing was decided; the saves are tried again.');
  // "web-flow" is GitHub itself. A signature by somebody else proves who signed, and not who is named as the author.
  if (!v?.verified || c.committer?.login !== 'web-flow' || !c.author?.login) return { login: c.author?.login ?? null, problem: 'This change was not made in the editor at /members/, so GitHub does not vouch for its author.' };
  return { login: c.author.login };
}

/** What `sha` changed, put on top of `state`: the new commit, or null when the two do not fit. Nothing is written to the working folder. */
function apply(state, sha) {
  const r = spawnSync('git', ['merge-tree', '--write-tree', '--no-messages', `--merge-base=${parentsOf(sha)[0]}`, state, sha], { encoding: 'utf8' });
  if (r.status === 1) return null;
  if (r.status !== 0) throw new Error(r.stderr);
  const [name, email, date] = git('log', '-1', '--format=%an%n%ae%n%ad', '--date=raw', sha).split('\n');
  return execFileSync('git', ['commit-tree', r.stdout.trim(), '-p', state, '-F', '-'], { encoding: 'utf8', input: git('log', '-1', '--format=%B', sha), env: { ...ENV, GIT_AUTHOR_NAME: name || 'unknown', GIT_AUTHOR_EMAIL: email, GIT_AUTHOR_DATE: date } }).trim();
}

/** All the checks a publication has to pass, on this commit. Gives null when they pass, or what they printed last. */
function gates(commit) {
  git('checkout', '--quiet', '--force', '--detach', commit);
  const r = spawnSync('bash', ['-c', GATES], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, env: { ...process.env, GH_TOKEN: '', GITHUB_TOKEN: '' } });
  if (r.status === 0) return null;
  const out = `${r.stdout}\n${r.stderr}`.replace(/\u001b\[[0-9;]*m/g, '').split('\n').filter((l) => l.trim());
  const telling = out.filter((l) => /^not ok|error|✗|problem|src\/content/i.test(l));
  return [...new Set([...telling.slice(0, 12), ...out.slice(-12)])].join('\n').slice(0, 4000) || 'The checks stopped without saying why.';
}

function judge() {
  git('fetch', '--quiet', '--no-tags', 'origin', '+refs/heads/main:refs/remotes/origin/main');
  if (!can('fetch', '--quiet', '--no-tags', 'origin', '+refs/heads/members:refs/remotes/origin/members')) return null;
  const main = rev('origin/main'), head = rev('origin/members');
  const people = readPeople(main);
  // Everything on the branch that main does not have. What was published before under another number counts as had.
  const waiting = list(git('rev-list', '--reverse', '--topo-order', '--right-only', '--cherry-pick', `${main}...${head}`));
  const good = [], refused = [];
  let state = main;
  for (const sha of waiting) {
    const save = { sha, title: git('log', '-1', '--format=%s', sha), ...authorOf(sha) };
    const no = (...why) => refused.push({ ...save, why });
    if (save.problem) { no(save.problem); continue; }
    if (parentsOf(sha).length !== 1) { no('This change joins two versions of the site. Please make it again in the editor.'); continue; }
    const next = apply(state, sha);
    if (!next) { no('This change does not fit the site as it is now. It builds on an earlier save that was not published, or somebody changed the same lines. Please open the editor again and repeat it.'); continue; }
    const { problems } = checkChange({ actor: save.login, base: state, head: next, people });
    if (problems.length) no(...problems);
    else { good.push(save); state = next; }
  }
  return { main, head, waiting, good, refused, state };
}

/** One commit on top of main that holds exactly the files that were checked. The members' own commits are kept when all of them passed. */
function join({ main, head, good, refused, state }) {
  if (!good.length) return main;
  const names = [...new Set(good.map((s) => s.login))].join(', ');
  return git('commit-tree', `${state}^{tree}`, '-p', main, '-p', refused.length ? state : head, '-m', `members: publish changes by ${names} [skip ci]`);
}

function publish() {
  for (let round = 1; round <= 3; round++) {
    const j = judge();
    if (!j) { say('There is no branch "members" yet.'); return { published: [], refused: [] }; }
    if (!j.waiting.length) say('Nothing is waiting.');
    let final = join(j);
    let trouble = j.good.length ? gates(final) : null;
    if (trouble !== null) {
      // Something breaks a check. If the site fails without these saves too, it is not the members' doing.
      const own = gates(j.main);
      if (own !== null) { say(`The site does not pass its own checks right now, so nothing was published and nothing was refused. The saves stay on the branch and are tried again.\n\n\`\`\`\n${own}\n\`\`\``); process.exitCode = 1; return { published: [], refused: [] }; }
      const good = []; let state = j.main;
      for (const save of j.good) {
        const next = apply(state, save.sha);
        trouble = next ? gates(next) : 'It builds on another save that was not published.';
        if (trouble !== null) j.refused.push({ ...save, why: ['The site does not pass its checks with this change.'], log: trouble });
        else { good.push(save); state = next; }
      }
      Object.assign(j, { good, state });
      final = join(j);
    }
    if (final !== j.main && !can('push', '--quiet', 'origin', `${final}:refs/heads/main`)) {
      if (round < 3 && (git('fetch', '--quiet', 'origin', '+refs/heads/main:refs/remotes/origin/main'), rev('origin/main') !== j.main)) continue;
      throw new Error('The main branch did not take the changes. A rule on the branch that refuses pushes is the usual cause: see docs/MEMBERS.md, one-time setup.');
    }
    // Only when the branch is still what we looked at. A newer save stays, and has a run of its own.
    // No "+" before the commit: it would cancel the condition.
    if (final !== j.head && !can('push', '--quiet', `--force-with-lease=refs/heads/members:${j.head}`, 'origin', `${final}:refs/heads/members`)) say('Somebody saved in the meantime. The next run looks at it.');
    return { published: j.good, refused: j.refused };
  }
}

let result;
try { result = publish(); } finally { can('checkout', '--quiet', '--force', '--detach', 'origin/main'); }
const { published, refused } = result;
for (const s of published) say(`Published: "${s.title}" by ${s.login}.`);
if (published.length) gh(['workflow', 'run', 'deploy.yml', '--ref', 'main']);

// Each person hears about their own saves. The next good save closes the issue.
const people = new Map();
for (const s of [...published.map((x) => ({ ...x, ok: true })), ...refused]) if (s.login && !/\[bot\]$/.test(s.login)) people.set(s.login, [...(people.get(s.login) ?? []), s]);
for (const s of refused) say(`Not published: "${s.title}" by ${s.login ?? 'an unknown account'}. ${s.why.join(' ')}`);
for (const [login, saves] of people) {
  const bad = saves.filter((s) => !s.ok);
  const title = `Not published: a change by ${login} in the member workspace`;
  const words = (s) => `"${s.title}" ([your text](https://github.com/${REPO}/commit/${s.sha}))\n${s.why.map((w) => `  - ${w}`).join('\n')}${s.log ? `\n\n<details><summary>What the checks printed</summary>\n\n\`\`\`\n${s.log.replace(/```/g, "'''")}\n\`\`\`\n</details>` : ''}`;
  const body = bad.length
    ? `@${login}, a change of yours was not published. The site stays as it was, and your text is not lost: follow the link to read it.\n\n${bad.map((s) => `- ${words(s)}`).join('\n')}\n\nOpen the editor at /members/ again and repeat the change without this problem. If you think it should be allowed, answer here and an admin will look. This issue closes by itself with your next change that is published.\n`
    : 'The last change was published.\n';
  carryOut(title, issueSteps(findIssue(title), { body, keys: bad.map((s) => s.sha), news: bad.map((s) => `@${login}: ${words(s)}`) }));
}
