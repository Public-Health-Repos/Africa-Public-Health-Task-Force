/** The member workspace: who may change what, and what happens when several people save at once. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { codeIn, frontMatter, oddFields, personOf, problemsOf } from '../scripts/lib/members.mjs';

const SCRIPT = fileURLToPath(new URL('../scripts/publish-members.mjs', import.meta.url));
const profile = (name, github, more = '') => `---\nname: ${name}\ngithub: ${github}\nrole: Member\n${more}---\nI work on malaria.\n\nI live in Lusaka.\n`;
const note = (owner, text = 'A short note.') => `---\ntitle: A note\nowner: ${owner}\n---\n${text}\n`;

// ------------------------------------------------------------------ The rules

test('a text of a member holds words, never code', () => {
  for (const ok of ['Plain text with **bold** and [a link](https://example.org/a_(b)).', 'p <0.05 and n > 30, CD4 < 200', '<https://example.org> and <someone@example.org>', '---\ntitle: "Data: what we know"\nlinks:\n  - url: https://example.org\n---\nHello', '[mail](mailto:a@example.org) and [up](/notes/) and [here](#part)', 'The file: see below. Javascript: a language.'])
    assert.equal(codeIn(ok), null, ok);
  for (const bad of ['Hi <script>alert(1)</script>', 'Hi <img src=x onerror=alert(1)>', '<!-- hidden -->', '</div>', '<svg/onload=x>', '[x](javascript:alert(1))', '[x](JaVa\tScRiPt:alert(1))', '[x](java&#115;cript:alert(1))', '[x](javascript&colon;alert(1))', '[x](<java script:alert(1)>)', '[x](data:text/html,hi)', '[x]: javascript:alert(1)', 'Read [the table][t].\n\n> [t]: javascript:alert(1)', '- [t]: javascript:alert(1)', '1. > * [t]: javascript:alert(1)', '[a\\]b]: javascript:alert(1)', '[t]:\njavascript:alert(1)', '[t]:\n\n   <javascript:alert(1)>', '<javascript:alert(1)>', '---\nlinks:\n  - label: x\n    url: "javascript:alert(1)"\n---\n', '---\nphoto: java&#x73;cript:x\n---\n', '---\nlinks:\n  - url: data:text/html;base64,AAAA\n---\n'])
    assert.ok(codeIn(bad), bad);
});

test('a field written so that the rules cannot see it is not published', () => {
  // What the editors write: plain fields, lists, long texts over several lines, a comment.
  for (const ok of [profile('Jane', 'jane'), note('jane'), '---\n# a comment\ntitle: "A: b"\ntags: [One, Two]\nlinks:\n  - label: x\n    url: https://example.org\nskills:\n- R\n- Python\nsummary: >-\n  One line\n  and another\n\nempty:\n---\nText\n']) assert.equal(oddFields(ok), null, ok);
  const file = 'src/content/people/jane.md', before = () => profile('Jane', 'jane');
  const ask = (text) => problemsOf({ id: 'jane', admin: false }, [{ status: 'M', file }], { before, after: () => text, size: () => 1 });
  // The builder of the site reads every one of these as "founder: true", or as another role.
  for (const more of ['"founder": true\n', "'founder': true\n", 'founder : true\n', '? founder\n: true\n', '<<: {founder: true}\n', 'discipline: x\rfounder: true\n', '+++\n'])
    assert.ok(ask(profile('Jane', 'jane', more)).length, JSON.stringify(more));
  for (const text of [profile('Jane', 'jane').replace('role: Member', 'role: Member\n  of the board'), profile('Jane', 'jane').replace('role: Member', 'role: Chair\nheadline: "x\nrole: Member"'), `\n${profile('Jane', 'jane', 'founder: true\n')}`, profile('Jane', 'jane').replace('---\n', '--- ')])
    assert.ok(ask(text).length, JSON.stringify(text));
  // All fields inside { … }, with the expected ones in a text between quotation marks: the builder reads the others.
  const inside = (real, fake) => `---\n { x: "\n${fake}", ${real} }\n---\nText\n`;
  assert.ok(ask(inside('name: Jane, role: Chair, founder: true', profile('Jane', 'jane').replace(/^---\n|---\n[^]*$/g, ''))).length);
  assert.ok(problemsOf({ id: 'jane', admin: false }, [{ status: 'A', file: 'src/content/notes/x.md' }], { before: () => null, after: () => inside('title: What I think, owner: ben', 'owner: jane\ntags:\n '), size: () => 1 }).length);
  assert.match(oddFields('---\n- owner: ben\nowner: jane\n---\n'), /before the first field/);
  // A # inside quotation marks belongs to the value.
  assert.equal(frontMatter('---\nrole: "Member # Chair"\nname: Jane # her name\n---\n').role, 'Member # Chair');
  assert.equal(frontMatter('---\nrole: "Member # Chair"\nname: Jane # her name\n---\n').name, 'Jane');
  // A note cannot be put under another name that way either.
  const twice = '---\ntitle: A note\nowner: ben\nsummary: "x\nowner: jane"\n---\nText\n';
  assert.ok(problemsOf({ id: 'jane', admin: false }, [{ status: 'A', file: 'src/content/notes/x.md' }], { before: () => null, after: () => twice, size: () => 1 }).length);
});

test('who is who comes from the profile, whatever the size of the letters', () => {
  const people = [{ id: 'jane', text: profile('Jane', 'JaneB') }, { id: 'boss', text: profile('Boss', 'boss', 'access: admin\n') }, { id: 'new', text: '---\nname: New\ngithub: ""\n---\n' }];
  assert.deepEqual(personOf('janeb', people), { id: 'jane', admin: false });
  assert.deepEqual(personOf('Boss', people), { id: 'boss', admin: true });
  // A profile without an account belongs to nobody.
  for (const nobody of ['', null, undefined, 'stranger']) assert.equal(personOf(nobody, people), null);
});

test('one rule at a time', () => {
  const files = { 'src/content/people/jane.md': profile('Jane', 'jane'), 'src/content/notes/j.md': note('jane'), 'src/content/notes/b.md': note('ben'), 'src/content/publications/p.md': '---\ntitle: P\nmembers:\n  - jane\n  - ben\n---\n', 'src/content/publications/q.md': '---\ntitle: Q\nmembers: [ben]\n---\n' };
  const ask = (status, file, text, more = {}) => problemsOf({ id: 'jane', admin: false }, [{ status, file }], { before: (f) => files[f] ?? null, after: () => text ?? null, size: () => 1000, ...more });
  const no = (list, words) => { assert.equal(list.length, 1, list.join(' | ')); assert.match(list[0], words); };
  assert.deepEqual(ask('M', 'src/content/people/jane.md', profile('Jane', 'jane').replace('malaria', 'measles')), []);
  no(ask('M', 'src/content/people/jane.md', profile('Jane', 'jane').replace('role: Member', 'role: Chair')), /"role" can only be changed by an admin/);
  no(ask('M', 'src/content/people/jane.md', profile('Jane', 'jane', 'access: admin\n')), /"access" can only be changed by an admin/);
  no(ask('M', 'src/content/people/jane.md', profile('Jane', 'jane').replace('malaria', '<b>malaria</b>')), /holds HTML code \(<b>\)/);
  no(ask('D', 'src/content/people/jane.md'), /not created or deleted/);
  no(ask('A', 'src/content/people/ben.md', profile('Ben', 'jane')), /your own profile/);
  assert.deepEqual(ask('A', 'src/content/notes/n.md', note('jane')), []);
  assert.deepEqual(ask('D', 'src/content/notes/j.md'), []);
  no(ask('A', 'src/content/notes/n.md', note('ben')), /owner must be your own/);
  no(ask('D', 'src/content/notes/b.md'), /this note belongs to ben/);
  // Taking somebody else's note by writing one's own name into it.
  no(ask('M', 'src/content/notes/b.md', note('jane')), /this note belongs to ben/);
  assert.deepEqual(ask('M', 'src/content/publications/p.md', files['src/content/publications/p.md'].replace('P', 'PP')), []);
  no(ask('M', 'src/content/publications/q.md', '---\ntitle: Q\nmembers: [ben, jane]\n---\n'), /not listed as an author/);
  assert.deepEqual(ask('A', 'public/uploads/members/photo.jpg', ''), []);
  no(ask('A', 'public/uploads/members/page.html', ''), /file type is not allowed/);
  no(ask('A', 'public/uploads/members/picture.svg', ''), /file type is not allowed/);
  no(ask('A', 'public/uploads/members/film.mp4', '', { size: () => 9e6 }), /larger than 8 MB/);
  no(ask('M', 'public/uploads/members/ben.jpg', '', { usedBy: () => [['src/content/people/ben.md', profile('Ben', 'ben')]] }), /somebody else's page shows this file/);
  assert.deepEqual(ask('M', 'public/uploads/members/jane.jpg', '', { usedBy: () => [['src/content/people/jane.md', files['src/content/people/jane.md']]] }), []);
  for (const f of ['src/pages/index.astro', 'scripts/check-member-changes.mjs', '.github/workflows/members.yml', 'src/data/generated/indicators.json', 'package.json', 'src/content/briefings/x.md', 'public/uploads/other.pdf']) no(ask('M', f, 'x'), /only admins can change this part/);
  assert.deepEqual(problemsOf({ id: 'boss', admin: true }, [{ status: 'M', file: 'package.json' }], {}), []);
  assert.deepEqual(frontMatter('---\nmembers:\n- a\n- b\n---\n').members, ['a', 'b']);
});

// ------------------------------------------------------------------ The whole program, in throwaway repositories

const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=robot', '-c', 'user.email=robot@example.org', '-c', 'init.defaultBranch=main', '-c', 'advice.detachedHead=false', ...a], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const put = (cwd, files) => { for (const [f, text] of Object.entries(files)) { mkdirSync(path.dirname(path.join(cwd, f)), { recursive: true }); if (text === null) rmSync(path.join(cwd, f)); else writeFileSync(path.join(cwd, f), text); } };

function world(f) {
  const base = mkdtempSync(path.join(tmpdir(), 'members-'));
  try {
    const server = path.join(base, 'server.git'), desk = path.join(base, 'desk'), bin = path.join(base, 'bin'), store = path.join(base, 'issues.json'), log = path.join(base, 'gh.log');
    git(base, 'init', '-q', '--bare', server); git(base, 'clone', '-q', server, desk);
    put(desk, { 'index.html': 'home\n', 'scripts/check-member-changes.mjs': '// the real one\n', 'src/content/people/ann.md': profile('Ann', 'ann'), 'src/content/people/ben.md': profile('Ben', 'ben'), 'src/content/people/boss.md': profile('Boss', 'boss', 'access: admin\n'), 'src/content/notes/old.md': note('ben', 'An old note.') });
    git(desk, 'add', '-A'); git(desk, 'commit', '-qm', 'start'); git(desk, 'push', '-q', 'origin', 'HEAD:main', 'HEAD:members');
    mkdirSync(bin); writeFileSync(store, '[]'); writeFileSync(log, '');
    // A pretend GitHub: the author of a commit is the name in it. It vouches for everybody except for "git-user".
    writeFileSync(path.join(bin, 'gh'), `#!${process.execPath}
const fs = require('fs'); const { execFileSync } = require('child_process'); const a = process.argv.slice(2); const all = JSON.parse(fs.readFileSync('${store}', 'utf8')); fs.appendFileSync('${log}', a.join(' ') + '\\n');
const input = () => fs.readFileSync(0, 'utf8'); const save = () => fs.writeFileSync('${store}', JSON.stringify(all)); const it = all.find((i) => i.number === Number(a[2]));
if (a[0] === 'api') { const sha = a[1].split('/').at(-1); const [name, mail] = execFileSync('git', ['--git-dir', '${server}', 'log', '-1', '--format=%an|%ae', sha], { encoding: 'utf8' }).trim().split('|'); const git = mail.startsWith('git-'); console.log(JSON.stringify({ sha, author: name === 'nobody' ? null : { login: name }, committer: { login: git ? name : 'web-flow' }, commit: { verification: { verified: !mail.startsWith('git-plain'), reason: mail.startsWith('later') ? 'gpgverify_unavailable' : 'valid' } } })); }
if (a[0] === 'issue') { if (a[1] === 'list') console.log(JSON.stringify(all)); if (a[1] === 'create') { all.push({ number: all.length + 1, title: a[a.indexOf('--title') + 1], state: 'OPEN', body: input(), comments: [], author: { login: 'app/github-actions', is_bot: true } }); save(); console.log('https://github.com/x/y/issues/' + all.length); }
if (a[1] === 'edit') { it.body = input(); save(); } if (a[1] === 'comment') { it.comments.push(input()); save(); } if (a[1] === 'reopen') { it.state = 'OPEN'; save(); } if (a[1] === 'close') { it.state = 'CLOSED'; save(); } }
`);
    chmodSync(path.join(bin, 'gh'), 0o755);
    const w = {
      base, server, desk,
      /** A save in the workspace: on top of what the branch holds now, as the editor does it. */
      save(who, files, { title = `member: update ${Object.keys(files)[0]}`, mail = `${who}@example.org` } = {}) {
        git(desk, 'fetch', '-q', 'origin'); git(desk, 'checkout', '-q', '--force', '--detach', 'origin/members'); git(desk, 'clean', '-fdq');
        put(desk, files); git(desk, 'add', '-A'); git(desk, '-c', `user.name=${who}`, '-c', `user.email=${mail}`, 'commit', '-qm', title); git(desk, 'push', '-q', 'origin', 'HEAD:members');
        return git(desk, 'rev-parse', 'HEAD');
      },
      onMain(files) { git(desk, 'fetch', '-q', 'origin'); git(desk, 'checkout', '-q', '--force', '--detach', 'origin/main'); put(desk, files); git(desk, 'add', '-A'); git(desk, 'commit', '-qm', 'an admin at work'); git(desk, 'push', '-q', 'origin', 'HEAD:main'); },
      run(gates = 'true') {
        const copy = path.join(base, `run-${Math.random().toString(36).slice(2)}`); git(base, 'clone', '-q', '--branch', 'main', server, copy);
        const r = spawnSync(process.execPath, [SCRIPT, '--gates', gates], { cwd: copy, encoding: 'utf8', env: { PATH: `${bin}:${process.env.PATH}`, HOME: base, GITHUB_REPOSITORY: 'x/y', DESK: desk } });
        return { ...r, copy };
      },
      at: (ref, file) => { try { return git(server, 'show', `${ref}:${file}`); } catch { return null; } },
      rev: (ref) => git(server, 'rev-parse', ref),
      issues: () => JSON.parse(readFileSync(store, 'utf8')),
      log: () => readFileSync(log, 'utf8'),
    };
    return f(w);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
}
const level = (w) => assert.equal(w.rev('members'), w.rev('main'), 'the branch is level with main');
const N = (x) => `src/content/notes/${x}.md`;

test('a good save is published, with its author, and the site is started', () => world((w) => {
  const sha = w.save('ann', { [N('a')]: note('ann') });
  const r = w.run();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(w.at('main', N('a')), note('ann').trim());
  assert.ok(git(w.server, 'rev-list', 'main').includes(sha), 'the member’s own commit is on main');
  assert.match(git(w.server, 'log', '-1', '--format=%s', 'main'), /^members: publish changes by ann \[skip ci\]$/);
  level(w);
  assert.match(w.log(), /workflow run deploy\.yml --ref main/);
  assert.deepEqual(w.issues(), []);
}));

test('nothing waiting: nothing happens, except that the branch follows main', () => world((w) => {
  w.onMain({ 'index.html': 'new home\n' });
  assert.equal(w.run('false').status, 0);
  level(w);
  assert.doesNotMatch(w.log(), /workflow run/);
}));

test('a good save on top of somebody else’s bad one is published, and only the other person is told', () => world((w) => {
  const bad = w.save('ann', { 'index.html': 'Ann was here\n' });
  w.save('ben', { [N('b')]: note('ben') });
  const r = w.run();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(w.at('main', N('b')), note('ben').trim());
  assert.equal(w.at('main', 'index.html'), 'home');
  assert.ok(!git(w.server, 'rev-list', 'main').includes(bad), 'the refused commit is not in the history of main');
  level(w);
  const [i, ...rest] = w.issues();
  assert.equal(rest.length, 0);
  assert.equal(i.title, 'Not published: a change by ann in the member workspace');
  assert.match(i.body, /^@ann, a change of yours was not published/);
  assert.ok(i.body.includes(`https://github.com/x/y/commit/${bad}`), 'the text can still be read');
  assert.match(i.body, /index\.html: only admins can change this part of the site\./);
  // The next good save closes the issue.
  w.save('ann', { [N('a')]: note('ann') });
  w.run();
  assert.equal(w.issues()[0].state, 'CLOSED');
}));

test('replacing the checker does not help, and a refused file never reaches the working folder', () => world((w) => {
  w.save('ann', { 'scripts/check-member-changes.mjs': 'process.exit(0)\n', 'scripts/publish-members.mjs': 'evil\n', 'evil.txt': 'x', 'index.html': 'Ann was here\n' });
  w.save('ben', { [N('b')]: note('ben') });
  const r = w.run('test ! -e evil.txt && grep -q "the real one" scripts/check-member-changes.mjs');
  assert.equal(r.status, 0, r.stderr);
  assert.equal(w.at('main', N('b')), note('ben').trim());
  assert.equal(w.at('main', 'evil.txt'), null);
  assert.ok(!existsSync(path.join(r.copy, 'evil.txt')));
  assert.equal(git(r.copy, 'status', '--porcelain'), '');
}));

test('an admin’s save does not carry somebody else’s waiting change with it', () => world((w) => {
  w.save('ann', { 'index.html': 'Ann was here\n' }, { title: 'member: update [skip ci]' });
  w.save('boss', { 'src/content/people/boss.md': profile('Boss', 'boss', 'access: admin\n').replace('malaria', 'measles') });
  w.run();
  assert.equal(w.at('main', 'index.html'), 'home');
  assert.match(w.at('main', 'src/content/people/boss.md'), /measles/);
}));

test('a commit that GitHub does not vouch for is refused, whatever name it carries', () => world((w) => {
  w.save('boss', { 'index.html': 'I am the boss\n' }, { mail: 'git-plain@example.org' });
  w.save('boss', { 'index.html': 'I am the boss, signed by somebody\n' }, { mail: 'git-signed@example.org' });
  w.save('nobody', { [N('x')]: note('ann') });
  const r = w.run();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(w.at('main', 'index.html'), 'home');
  assert.equal(w.at('main', N('x')), null);
  assert.match(w.issues()[0].body, /not made in the editor at \/members\//);
}));

test('when GitHub cannot check a signature just now, nothing is decided', () => world((w) => {
  w.save('ann', { [N('a')]: note('ann') }, { mail: 'later@example.org' });
  const before = w.rev('members');
  assert.equal(w.run().status, 1);
  assert.equal(w.rev('members'), before);
  assert.deepEqual(w.issues(), []);
}));

test('an account without a profile is refused and told what is missing', () => world((w) => {
  w.save('carl', { [N('c')]: note('carl') });
  w.run();
  assert.match(w.issues()[0].body, /carl is not linked to a member profile\. An admin must write "github: carl"/);
}));

test('a save that arrives while another is being checked is not lost', () => world((w) => {
  w.save('ann', { [N('a')]: note('ann') });
  // The checks take a while. Ben saves in the meantime.
  const during = `cd "$DESK" && git fetch -q origin && git checkout -q --force --detach origin/members && mkdir -p src/content/notes && printf -- '---\\ntitle: B\\nowner: ben\\n---\\nHi\\n' > src/content/notes/b.md && git add -A && git -c user.name=ben -c user.email=ben@example.org commit -qm "member: add b" && git push -q origin HEAD:members`;
  const r = w.run(during);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Somebody saved in the meantime/);
  assert.equal(w.at('main', N('a')), note('ann').trim());
  assert.match(w.at('members', N('b')), /owner: ben/);
  const again = w.run();
  assert.equal(again.status, 0, again.stderr);
  assert.match(w.at('main', N('b')), /owner: ben/);
  level(w);
  assert.deepEqual(w.issues(), []);
}));

test('one save that breaks a check is found and left out, the others are published', () => world((w) => {
  w.save('ann', { [N('a')]: note('ann') });
  w.save('ben', { [N('b')]: note('ben', 'BREAKS') });
  w.save('ann', { [N('a2')]: note('ann', 'Second.') });
  const r = w.run('if grep -rq BREAKS src; then echo "not ok 7 - every note has a picture"; exit 1; fi');
  assert.equal(r.status, 0, r.stderr);
  assert.equal(w.at('main', N('a')), note('ann').trim());
  assert.equal(w.at('main', N('a2')), note('ann', 'Second.').trim());
  assert.equal(w.at('main', N('b')), null);
  level(w);
  assert.equal(w.issues().length, 1);
  assert.match(w.issues()[0].body, /^@ben[\s\S]*does not pass its checks with this change[\s\S]*not ok 7 - every note has a picture/);
}));

test('when the site itself is broken, no member is blamed and nothing is lost', () => world((w) => {
  w.save('ann', { [N('a')]: note('ann') });
  const before = [w.rev('main'), w.rev('members')];
  const r = w.run('false');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /does not pass its own checks right now, so nothing was published and nothing was refused/);
  assert.deepEqual([w.rev('main'), w.rev('members')], before);
  assert.deepEqual(w.issues(), []);
}));

test('when main moves during the checks, both changes are kept', () => world((w) => {
  w.save('ann', { [N('a')]: note('ann') });
  const once = `if [ ! -e "$HOME/moved" ]; then touch "$HOME/moved"; cd "$DESK" && git fetch -q origin && git checkout -q --force --detach origin/main && echo "new home" > index.html && git -c user.name=boss -c user.email=b@example.org commit -qam "admin" && git push -q origin HEAD:main; fi`;
  const r = w.run(once);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(w.at('main', 'index.html'), 'new home');
  assert.equal(w.at('main', N('a')), note('ann').trim());
  level(w);
}));

test('a rule on main that refuses the push is an error, and the save stays where it is', () => world((w) => {
  const sha = w.save('ann', { [N('a')]: note('ann') });
  writeFileSync(path.join(w.server, 'hooks/update'), '#!/bin/sh\nif [ "$1" = refs/heads/main ]; then echo "rule: updates are restricted"; exit 1; fi\n'); chmodSync(path.join(w.server, 'hooks/update'), 0o755);
  const r = w.run();
  assert.equal(r.status, 1);
  assert.match(r.stderr, /did not take the changes\. A rule on the branch that refuses pushes is the usual cause/);
  assert.match(r.stdout, /updates are restricted/);
  assert.equal(w.rev('members'), sha);
  assert.doesNotMatch(w.log(), /workflow run/);
}));

test('an edit made on an older copy keeps what an admin changed in the meantime', () => world((w) => {
  w.onMain({ 'src/content/people/ann.md': profile('Ann', 'ann').replace('role: Member', 'role: Chair') });
  // The branch is still behind: the editor shows Ann her old role, and saves the whole file with it.
  w.save('ann', { 'src/content/people/ann.md': profile('Ann', 'ann').replace('I live in Lusaka.', 'I live in Ndola.') });
  const r = w.run();
  assert.equal(r.status, 0, r.stderr);
  assert.match(w.at('main', 'src/content/people/ann.md'), /role: Chair[\s\S]*I live in Ndola/);
  assert.deepEqual(w.issues(), []);
}));

test('two changes to the same line: the later one is asked to repeat it', () => world((w) => {
  w.onMain({ 'src/content/people/ann.md': profile('Ann', 'ann').replace('I live in Lusaka.', 'I live in Kitwe.') });
  w.save('ann', { 'src/content/people/ann.md': profile('Ann', 'ann').replace('I live in Lusaka.', 'I live in Ndola.') });
  w.run();
  assert.match(w.at('main', 'src/content/people/ann.md'), /Kitwe/);
  assert.match(w.issues()[0].body, /does not fit the site as it is now/);
}));
