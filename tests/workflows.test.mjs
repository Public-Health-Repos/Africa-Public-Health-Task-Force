/**
 * The workflows cannot be started from here. What can be tested is tested: they can be read, every name they
 * use exists, nothing a stranger can choose ends up inside a command, and the shell parts do their work in
 * throwaway repositories.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const root = fileURLToPath(new URL('..', import.meta.url));
const dir = path.join(root, '.github/workflows');
const flows = Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith('.yml')).map((f) => [f, { text: readFileSync(path.join(dir, f), 'utf8'), y: parse(readFileSync(path.join(dir, f), 'utf8')) }]));
const jobs = Object.entries(flows).flatMap(([file, { y }]) => Object.entries(y.jobs).map(([id, job]) => ({ file, id, job, y })));
const step = (file, name) => { const s = Object.values(flows[file].y.jobs).flatMap((j) => j.steps).find((x) => x.name === name || x.id === name); assert.ok(s, `${file} has no step "${name}"`); return s; };

test('every workflow can be read, and every job has a time limit', () => {
  assert.ok(jobs.length >= 6);
  for (const { file, id, job } of jobs) {
    assert.ok(job.steps?.length && job['runs-on'], `${file} ${id}`);
    assert.ok(job['timeout-minutes'] > 0 && job['timeout-minutes'] <= 45, `${file} ${id}: no time limit`);
  }
  for (const { y } of Object.values(flows)) assert.ok((y.on ?? y[true]) && y.jobs);
});

test('every step, job and output that is asked about exists', () => {
  for (const { file, id, job, y } of jobs) {
    const text = JSON.stringify(job);
    const ids = new Set(job.steps.map((s) => s.id).filter(Boolean));
    for (const [, s] of text.matchAll(/steps\.([\w-]+)\./g)) assert.ok(ids.has(s), `${file} ${id}: no step with the id ${s}`);
    for (const [, n, what, out] of text.matchAll(/needs\.([\w-]+)\.(result|outputs)(?:\.([\w-]+))?/g)) {
      assert.ok([job.needs].flat().includes(n), `${file} ${id}: uses ${n} without needing it`);
      if (what === 'outputs') assert.ok(y.jobs[n].outputs?.[out], `${file} ${id}: ${n} gives no ${out}`);
    }
    for (const [, s] of JSON.stringify(job.outputs ?? {}).matchAll(/steps\.([\w-]+)\./g)) assert.ok(ids.has(s), `${file} ${id}: output from an unknown step ${s}`);
    for (const [a] of text.matchAll(/node (scripts\/[\w-]+\.mjs|tests\/[\w.-]+\.mjs)/g)) assert.ok(existsSync(path.join(root, a.slice(5))), `${file}: ${a}`);
  }
});

test('nothing that a person can choose is written into a command', () => {
  // A branch, a commit message or a user name inside ${{ }} becomes part of the command itself. Through `env` it stays a value.
  for (const { file, id, job } of jobs) for (const s of job.steps) if (s.run) assert.doesNotMatch(s.run, /\$\{\{/, `${file} ${id}: ${s.name ?? s.run.slice(0, 40)}`);
});

test('publishing goes through the tests, the drill and the page check, in this order', () => {
  const steps = flows['deploy.yml'].y.jobs.build.steps;
  const at = (f) => { const i = steps.findIndex(f); assert.ok(i >= 0); return i; };
  const order = [(s) => s.run === 'npm test', (s) => s.id === 'data', (s) => /drill\.test/.test(s.run ?? ''), (s) => s.id === 'review', (s) => s.id === 'save', (s) => s.run === 'npm run build', (s) => /check-site/.test(s.run ?? ''), (s) => /press-buttons/.test(s.run ?? ''), (s) => /upload-pages/.test(s.uses ?? '')].map(at);
  assert.deepEqual(order, order.slice().sort((a, b) => a - b));
  // What must stop the publishing has no way around it.
  for (const i of [order[0], order[2], order[5], order[6], order[7]]) assert.equal(steps[i]['continue-on-error'], undefined, steps[i].name);
  // What must not stop an urgent correction does not.
  for (const id of ['data', 'own', 'review', 'save']) assert.equal(step('deploy.yml', id)['continue-on-error'], true, id);
  assert.match(flows['deploy.yml'].y.jobs.alarm.if, /always\(\)/);
});

test('the refresh has less time in all than its step', async () => {
  const minutes = [...readFileSync(path.join(root, 'scripts/fetch-data.mjs'), 'utf8').matchAll(/minutes: (\d+)/g)].map((m) => Number(m[1]));
  assert.equal(minutes.length, 6);
  assert.ok(minutes.reduce((a, b) => a + b, 0) < step('deploy.yml', 'data')['timeout-minutes']);
});

// ------------------------------------------------------------------ Shell parts, in throwaway repositories

const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.org', '-c', 'init.defaultBranch=main', ...a], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const put = (cwd, file, text) => { mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true }); writeFileSync(path.join(cwd, file), text); };
const show = (repo, ref, file) => git(repo, 'show', `${ref}:${file}`);

/** A server with one commit on main, and copies of it made the way GitHub makes them: only the newest commit. */
function world(f) {
  const base = mkdtempSync(path.join(tmpdir(), 'flow-'));
  try {
    const server = path.join(base, 'server.git'), first = path.join(base, 'first'), bin = path.join(base, 'bin');
    git(base, 'init', '-q', '--bare', server);
    git(base, 'clone', '-q', server, first);
    put(first, 'src/data/generated/history.json', 'day 0\n');
    put(first, 'src/data/generated/status.json', 'ok\n');
    put(first, 'page.txt', 'old page\n');
    git(first, 'add', '-A'); git(first, 'commit', '-qm', 'start'); git(first, 'push', '-q', 'origin', 'HEAD:main');
    // No waiting in tests.
    mkdirSync(bin); writeFileSync(path.join(bin, 'sleep'), '#!/bin/sh\n'); chmodSync(path.join(bin, 'sleep'), 0o755);
    const copy = (name) => { git(base, 'clone', '-q', '--depth', '1', '--branch', 'main', `file://${server}`, path.join(base, name)); return path.join(base, name); };
    const run = (cwd, script, env = {}) => spawnSync('bash', ['-e', '-o', 'pipefail', '-c', script], { cwd, encoding: 'utf8', env: { PATH: `${bin}:${process.env.PATH}`, HOME: base, ...env } });
    return f({ base, server, first, copy, run });
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
}
const SAVE = () => step('deploy.yml', 'save').run;

test('saving: the new copies reach the main branch', () => world(({ server, copy, run }) => {
  const robot = copy('robot');
  put(robot, 'src/data/generated/history.json', 'day 1\n');
  put(robot, 'src/data/generated/indicators.json.next', 'half a file');
  const r = run(robot, SAVE());
  assert.equal(r.status, 0, r.stderr);
  assert.equal(show(server, 'main', 'src/data/generated/history.json'), 'day 1');
  assert.match(git(server, 'log', '-1', '--format=%s', 'main'), /^data: refresh snapshots \d{4}-\d\d-\d\d \[skip ci\]$/);
  assert.doesNotMatch(git(server, 'ls-tree', '-r', '--name-only', 'main'), /\.next/);
  // Nothing new: nothing is saved, and that is no error.
  assert.equal(run(robot, SAVE()).status, 0);
}));

test('saving: when somebody else was faster, both changes are kept, and the build uses what was tested', () => world(({ server, copy, run }) => {
  const robot = copy('robot'), person = copy('person');
  put(person, 'page.txt', 'new page\n'); git(person, 'commit', '-qam', 'edit'); git(person, 'push', '-q');
  put(robot, 'src/data/generated/history.json', 'day 1\n');
  const r = run(robot, SAVE());
  assert.equal(r.status, 0, r.stderr);
  assert.equal(show(server, 'main', 'src/data/generated/history.json'), 'day 1');
  assert.equal(show(server, 'main', 'page.txt'), 'new page');
  assert.equal(readFileSync(path.join(robot, 'page.txt'), 'utf8'), 'old page\n');
  assert.equal(readFileSync(path.join(robot, 'src/data/generated/history.json'), 'utf8'), 'day 1\n');
}));

test('saving: a refused push is an error, and the site is still built with the new figures', () => world(({ server, copy, run }) => {
  const robot = copy('robot');
  writeFileSync(path.join(server, 'hooks/pre-receive'), '#!/bin/sh\necho "rule: updates are restricted" >&2\nexit 1\n'); chmodSync(path.join(server, 'hooks/pre-receive'), 0o755);
  put(robot, 'src/data/generated/history.json', 'day 1\n');
  const r = run(robot, SAVE());
  assert.equal(r.status, 1);
  assert.match(r.stdout, /::error::The new snapshots were not saved/);
  assert.equal(readFileSync(path.join(robot, 'src/data/generated/history.json'), 'utf8'), 'day 1\n');
  assert.equal(show(server, 'main', 'src/data/generated/history.json'), 'day 0');
}));

test('saving: when both changed the same file it stops, and leaves a clean copy to build from', () => world(({ server, copy, run }) => {
  const robot = copy('robot'), person = copy('person');
  put(person, 'src/data/generated/history.json', 'by hand\n'); git(person, 'commit', '-qam', 'edit'); git(person, 'push', '-q');
  put(robot, 'src/data/generated/history.json', 'day 1\n');
  const r = run(robot, SAVE());
  assert.equal(r.status, 1);
  assert.equal(readFileSync(path.join(robot, 'src/data/generated/history.json'), 'utf8'), 'day 1\n');
  assert.equal(git(robot, 'status', '--porcelain'), '');
  assert.equal(show(server, 'main', 'src/data/generated/history.json'), 'by hand');
}));

test('the task force’s own figures: an empty folder is no error', () => world(({ copy, run }) => {
  const robot = copy('robot');
  put(robot, '.private/published/a.json', '{}'); put(robot, '.private/published/notes.txt', 'x');
  const text = step('deploy.yml', 'Copy published figures into the build').run;
  assert.equal(run(robot, text).status, 0);
  assert.deepEqual(readdirSync(path.join(robot, 'src/data/private')), ['a.json']);
  mkdirSync(path.join(robot, '.private'));
  assert.equal(run(robot, text).status, 0);
}));
