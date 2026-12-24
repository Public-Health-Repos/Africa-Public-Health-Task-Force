/** The alarm: one issue that opens when the site gets no new figures, and closes when all is well. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, chmodSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { alarmText, issueSteps, problems, reviewNews, withMark } from '../scripts/lib/alarm.mjs';
import { SOURCES } from '../scripts/lib/review.mjs';

const now = Date.parse('2026-12-23T12:00:00Z');
const at = (hours) => new Date(now - hours * 36e5).toISOString();
const good = { status: Object.fromEntries(Object.keys(SOURCES).map((k) => [k, { lastSuccess: at(1), ok: true }])), history: { runs: [{ at: at(1) }] }, review: { fullCheckedAt: at(14), checks: [] }, steps: { build: 'success', deploy: 'success', data: 'success', review: 'success', saved: 'success', own: 'skipped' }, now };
const keys = (more) => problems({ ...good, ...more }).map((p) => p.key);

test('nothing is wrong on an ordinary day', () => {
  assert.deepEqual(keys({}), []);
  assert.match(alarmText([], { today: '2026-12-23' }), /^All is well on 23 December 2026\./);
});

test('each step that fails is named', () => {
  for (const k of ['build', 'deploy', 'data', 'review', 'saved', 'own']) assert.deepEqual(keys({ steps: { ...good.steps, [k]: 'failure' } }), [k]);
  assert.deepEqual(keys({ steps: { ...good.steps, build: 'cancelled', deploy: 'skipped' } }), ['build']);
});

test('the five days without a refresh in December 2026 would have raised it', () => {
  const [p] = problems({ ...good, history: { runs: [{ at: '2026-12-17T17:04:00Z' }] }, status: Object.fromEntries(Object.keys(SOURCES).map((k) => [k, { lastSuccess: '2026-12-17T17:04:00Z', ok: true }])) });
  assert.equal(p.key, 'old');
  assert.match(p.text, /^The last refresh was on 17 December 2026\. It should run twice a day\./);
  // One late run is ordinary.
  assert.deepEqual(keys({ history: { runs: [{ at: at(30) }] } }), []);
  assert.deepEqual(keys({ history: { runs: [{ at: at(37) }] } }), ['old']);
});

test('a source that is behind for more than two days, and a single measure that is', () => {
  const behind = { ...good.status, rainfall: { lastSuccess: at(49), ok: false, error: 'HTTP 503' } };
  const [p] = problems({ ...good, status: behind });
  assert.equal(p.key, 'source-rainfall');
  assert.match(p.text, /Open-Meteo \(rainfall for one city in each country\) is more than two days behind: our copy is from 21 December 2026\. The program wrote down: HTTP 503/);
  assert.deepEqual(keys({ status: { ...good.status, rainfall: { lastSuccess: at(47), ok: false, error: 'x' } } }), []);
  const part = (since, kind = 'no-answer') => ({ ...good.status, indicators: { lastSuccess: at(1), ok: true, carried: { dtp3: { since, kind, why: 'HTTP 503' } } } });
  assert.deepEqual(keys({ status: part('2026-12-19') }), ['parts-indicators']);
  assert.deepEqual(keys({ status: part('2026-12-22') }), []);
  // A version that is kept back on purpose is the business of the source review.
  assert.deepEqual(keys({ status: part('2026-12-01', 'held') }), []);
});

test('files of our own that cannot be read, and a second look that no longer runs', () => {
  assert.deepEqual(keys({ status: null, history: null }), ['file-status', 'file-history']);
  assert.deepEqual(keys({ review: { fullCheckedAt: at(80), checks: [] } }), ['second-look']);
});

const issue = (keys, state = 'OPEN') => ({ number: 7, state, body: withMark('text', keys) });
const steps = (i, keys, more) => issueSteps(i, { body: 'text', keys, ...more }).map((s) => s.do);

test('the issue opens once, speaks up only for something new, and closes when all is well', () => {
  assert.deepEqual(steps(null, []), []);
  assert.deepEqual(steps(null, ['data']), ['create']);
  assert.deepEqual(steps(issue(['data']), ['data']), ['edit']);
  assert.deepEqual(steps(issue(['data']), ['data', 'source-rainfall']), ['edit', 'comment']);
  // One problem in place of another: the number stays the same, and it is still news.
  assert.deepEqual(steps(issue(['data']), ['saved']), ['edit', 'comment']);
  assert.deepEqual(steps(issue(['data']), []), ['edit', 'comment', 'close']);
  assert.deepEqual(steps(issue(['data'], 'CLOSED'), []), []);
  assert.deepEqual(steps(issue(['data'], 'CLOSED'), ['data']), ['edit', 'reopen', 'comment']);
  // The review keeps its last result in a closed issue.
  assert.deepEqual(steps(null, [], { keepBody: true }), ['create', 'close']);
  assert.deepEqual(steps(issue([], 'CLOSED'), [], { keepBody: true }), ['edit']);
  // A text that a person has changed by hand does not break it.
  assert.deepEqual(steps({ number: 7, state: 'OPEN', body: '<!-- open: [oops -->' }, ['data']), ['edit', 'comment']);
  assert.deepEqual(steps({ number: 7, state: 'OPEN', body: null }, ['data']), ['edit', 'comment']);
});

test('the second workflow may add to the issue, and never closes it', () => {
  const watch = { addOnly: true };
  assert.deepEqual(steps(null, [], watch), []);
  assert.deepEqual(steps(null, ['old'], watch), ['create']);
  assert.deepEqual(steps(issue(['deploy']), [], watch), []);
  assert.deepEqual(steps(issue(['deploy'], 'CLOSED'), ['old'], watch), ['edit', 'reopen', 'comment']);
  const [edit, comment] = issueSteps(issue(['deploy']), { body: 'other text', keys: ['old'], news: ['The last refresh was long ago.'], addOnly: true });
  assert.match(edit.body, /^text\n- The last refresh was long ago\.\n\n<!-- open: \["deploy","old"\] -->/);
  assert.equal(comment.do, 'comment');
  // Said once is enough.
  assert.deepEqual(steps({ number: 7, state: 'OPEN', body: edit.body }, ['old'], watch), []);
});

test('other numbers are not news, another case is', () => {
  const flag = (title, ...items) => ({ level: 'flag', title, items });
  const seen = (checks) => ({ number: 7, state: 'OPEN', body: withMark('x', reviewNews(checks).keys) });
  const next = (before, after) => issueSteps(seen(before), { body: 'x', ...reviewNews(after) }).filter((s) => s.do === 'comment').map((s) => s.body);
  assert.deepEqual(next([flag('No new WHO notice about Africa for 46 days')], [flag('No new WHO notice about Africa for 47 days')]), []);
  const one = flag('1 new version is kept back for up to three days', 'DTP3: kept back since 22 December 2026');
  const two = flag('2 new versions are kept back for up to three days', 'DTP3: kept back since 22 December 2026', 'Maternal mortality: kept back since 23 December 2026');
  const three = flag('3 new versions are kept back for up to three days', ...two.items, 'Obesity: kept back since 23 December 2026');
  assert.deepEqual(next([one], [one]), []);
  assert.deepEqual(next([one], [two]), ['New since the last run:\n- 2 new versions are kept back for up to three days: Maternal mortality: kept back since 23 December 2026\n\nWhat to do stands at the top of this page.']);
  assert.equal(next([two], [three]).length, 1);
  assert.deepEqual(next([three], [two]), []);
  assert.deepEqual(reviewNews([{ level: 'note', title: 'x', items: ['a'] }]).keys, []);
});

test('a very long text is cut before GitHub refuses it', () => {
  const text = withMark('- a line that is long enough\n'.repeat(5000), Array.from({ length: 900 }, (_, i) => `${'k'.repeat(200)} ${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + ((i / 26) | 0))}`));
  assert.ok(text.length < 65_000, String(text.length));
  assert.match(text, /The rest is on the site at \/sources\/\./);
});

test('the command itself, with a pretend GitHub', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'alarm-'));
  try {
    const store = path.join(dir, 'issues.json'), log = path.join(dir, 'log.txt');
    writeFileSync(store, JSON.stringify([{ number: 3, title: 'The site is not being refreshed', state: 'OPEN', body: 'opened by a stranger', author: { login: 'someone', is_bot: false } }]));
    writeFileSync(path.join(dir, 'gh'), `#!${process.execPath}
const fs = require('fs'); const a = process.argv.slice(2); const all = JSON.parse(fs.readFileSync('${store}', 'utf8')); fs.appendFileSync('${log}', a.join(' ') + '\\n');
const input = () => fs.readFileSync(0, 'utf8'); const save = () => fs.writeFileSync('${store}', JSON.stringify(all)); const it = all.find((i) => i.number === Number(a[2]));
if (a[1] === 'list') console.log(JSON.stringify(all));
if (a[1] === 'create') { if (a.includes('--assignee') && a.at(-1) === 'an-organisation') process.exit(1); const n = Math.max(0, ...all.map((i) => i.number)) + 1; all.push({ number: n, title: a[a.indexOf('--title') + 1], state: 'OPEN', body: input(), author: { login: 'app/github-actions', is_bot: true } }); save(); console.log('https://github.com/x/y/issues/' + n); }
if (a[1] === 'edit' && a[3] === '--add-assignee') { if (a[4] === 'an-organisation') process.exit(1); it.assignees = [{ login: a[4] }]; save(); } else if (a[1] === 'edit') { it.body = input(); save(); } if (a[1] === 'comment') { (it.comments ??= []).push(input()); save(); } if (a[1] === 'reopen') { it.state = 'OPEN'; save(); } if (a[1] === 'close') { it.state = 'CLOSED'; save(); }
`);
    chmodSync(path.join(dir, 'gh'), 0o755);
    const run = (env) => execFileSync(process.execPath, [fileURLToPath(new URL('../scripts/alarm.mjs', import.meta.url)), 'refresh'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], env: { PATH: `${dir}:${process.env.PATH}`, ...env } });
    const ours = () => JSON.parse(readFileSync(store, 'utf8')).find((i) => i.author.is_bot);
    run({ STEP_SAVED: 'failure', OWNER: 'an-organisation', RUN_URL: 'https://github.com/x/y/actions/runs/1' });
    assert.equal(ours().number, 4, 'the stranger’s issue with the same title is left alone');
    assert.match(ours().body, /could not be saved in the repository[\s\S]*actions\/runs\/1[\s\S]*<!-- open: .*saved.* -->/);
    run({ STEP_SAVED: 'failure' });
    assert.equal(ours().comments, undefined);
    run({ STEP_SAVED: 'failure', STEP_DEPLOY: 'failure' });
    assert.equal(ours().comments.length, 1);
    assert.match(ours().comments[0], /GitHub Pages did not publish it/);
    assert.doesNotMatch(ours().comments[0], /could not be saved/);
    // An issue that nobody has is given to the person in charge with the next piece of news. An organisation cannot have one.
    run({ STEP_SAVED: 'failure', STEP_DEPLOY: 'failure', STEP_OWN: 'failure', OWNER: 'an-organisation' });
    assert.equal(ours().assignees, undefined);
    assert.equal(ours().comments.length, 2);
    run({ STEP_SAVED: 'failure', STEP_DEPLOY: 'failure', STEP_OWN: 'failure', STEP_DRILL: 'failure', OWNER: 'a-person' });
    assert.deepEqual(ours().assignees, [{ login: 'a-person' }]);
    assert.match(ours().comments[2], /The gate for new figures has a hole/);
    assert.equal(JSON.parse(readFileSync(store, 'utf8'))[0].body, 'opened by a stranger');
    assert.ok(existsSync(log));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
