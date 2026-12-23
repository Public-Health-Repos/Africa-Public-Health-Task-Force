/**
 * Keeps one issue on GitHub in step with what is wrong. Used by the workflows; needs the
 * command `gh` and a token that may write issues.
 *
 *   node scripts/alarm.mjs refresh            did the site get its new figures? (issue "The site is not being refreshed")
 *   node scripts/alarm.mjs watch              the same question from the workflow watch.yml, which sees only the saved files
 *   node scripts/alarm.mjs review <file.md>   the nightly review of the sources (issue "Source review")
 *   --dry                                     only print what would be done
 *
 * `refresh` reads how the steps of the run ended from the variables STEP_BUILD, STEP_DEPLOY, STEP_DATA,
 * STEP_REVIEW, STEP_SAVED and STEP_OWN, and the address of the run from RUN_URL. The issue is given to
 * the account named in OWNER, so that GitHub sends that person an e-mail.
 *
 * The rules are in scripts/lib/alarm.mjs. Nothing outside GitHub is used.
 */
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { INDICATORS, WB } from './lib/catalogue.mjs';
import { alarmText, issueSteps, problems, reviewNews } from './lib/alarm.mjs';
import { readCopy } from './lib/files.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const generated = async (name) => (await readCopy(path.join(root, `src/data/generated/${name}.json`))).data;
const [what, file] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const DRY = process.argv.includes('--dry');

const gh = (args, input) => execFileSync('gh', args, { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'inherit'] }).trim();

/** The standing issue. Anyone may open an issue here, so only one that our own workflow opened counts. */
function find(title) {
  const all = JSON.parse(gh(['issue', 'list', '--state', 'all', '--limit', '1000', '--json', 'number,title,state,body,author']) || '[]');
  return all.find((i) => i.title === title && (i.author?.is_bot || /github-actions/.test(i.author?.login ?? ''))) ?? null;
}

function act(title, step, issue) {
  if (step.do === 'create') {
    const base = ['issue', 'create', '--title', title, '--body-file', '-'];
    // Giving the issue to a person is what sends the e-mail. An organisation cannot be given an issue; then it is created without.
    let url;
    try { url = gh(process.env.OWNER ? [...base, '--assignee', process.env.OWNER] : base, step.body); } catch { url = gh(base, step.body); }
    return { number: url.split('/').at(-1) };
  }
  const n = String(issue.number);
  if (step.do === 'edit') gh(['issue', 'edit', n, '--body-file', '-'], step.body);
  if (step.do === 'comment') gh(['issue', 'comment', n, '--body-file', '-'], step.body);
  if (step.do === 'reopen') gh(['issue', 'reopen', n]);
  if (step.do === 'close') gh(['issue', 'close', n]);
  return issue;
}

let title, plan;
if (what === 'refresh' || what === 'watch') {
  title = 'The site is not being refreshed';
  const countries = JSON.parse(await readFile(path.join(root, 'src/data/countries.json'), 'utf8'));
  const names = new Map([...[...INDICATORS, ...WB].map((m) => [m.key, m.label]), ...countries.map((c) => [c.iso3, c.name])]);
  const steps = Object.fromEntries(['build', 'deploy', 'data', 'review', 'saved', 'own'].map((k) => [k, process.env[`STEP_${k.toUpperCase()}`] ?? '']));
  const [status, history, review] = await Promise.all(['status', 'history', 'review'].map(generated));
  const found = problems({ status, history, review, steps, label: (_, p) => names.get(p) ?? p, now: Date.now() });
  plan = { body: alarmText(found, { runUrl: process.env.RUN_URL, today: new Date().toISOString() }), keys: found.map((p) => p.key), news: found.map((p) => p.text), addOnly: what === 'watch' };
} else if (what === 'review' && file) {
  title = 'Source review';
  // This issue also keeps the result of a good night, closed.
  plan = { body: await readFile(file, 'utf8'), ...reviewNews((await generated('review')).checks), keepBody: true };
} else {
  console.error('Usage: node scripts/alarm.mjs refresh | watch | review <file.md>  [--dry]');
  process.exit(2);
}

console.log(plan.keys.length ? `${title}: ${plan.keys.length} open\n${plan.news.map((t) => `- ${t}`).join('\n')}` : `${title}: nothing is wrong`);
let issue = DRY ? null : find(title);
for (const step of issueSteps(issue, plan)) {
  console.log(`  ${step.do}${issue ? ` #${issue.number}` : ''}`);
  if (!DRY) issue = act(title, step, issue);
}
