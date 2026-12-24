/**
 * Keeps one issue on GitHub in step with what is wrong. Used by the workflows; needs the
 * command `gh` and a token that may write issues.
 *
 *   node scripts/alarm.mjs refresh            did the site get its new figures? (issue "The site is not being refreshed")
 *   node scripts/alarm.mjs watch              the same question from the workflow watch.yml, which sees only the saved files
 *   node scripts/alarm.mjs review <file.md>   the nightly review of the sources (issue "Source review")
 *   node scripts/alarm.mjs members            did the member workspace work? (issue "The member workspace is not publishing"; STEP_MEMBERS)
 *   --dry                                     only print what would be done
 *
 * `refresh` reads how the steps of the run ended from the variables STEP_BUILD, STEP_DEPLOY, STEP_DATA,
 * STEP_REVIEW, STEP_SAVED, STEP_OWN and STEP_DRILL, and the address of the run from RUN_URL. The issue is given
 * to the account named in OWNER, so that GitHub sends that person an e-mail. It must be a person: GitHub gives no
 * issue to an organisation.
 *
 * The rules are in scripts/lib/alarm.mjs. Nothing outside GitHub is used.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { INDICATORS, WB } from './lib/catalogue.mjs';
import { alarmText, issueSteps, problems, reviewNews } from './lib/alarm.mjs';
import { readCopy } from './lib/files.mjs';
import { carryOut, findIssue } from './lib/github.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const generated = async (name) => (await readCopy(path.join(root, `src/data/generated/${name}.json`))).data;
const [what, file] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const DRY = process.argv.includes('--dry');

let title, plan;
if (what === 'refresh' || what === 'watch') {
  title = 'The site is not being refreshed';
  const countries = JSON.parse(await readFile(path.join(root, 'src/data/countries.json'), 'utf8'));
  const names = new Map([...[...INDICATORS, ...WB].map((m) => [m.key, m.label]), ...countries.map((c) => [c.iso3, c.name])]);
  const steps = Object.fromEntries(['build', 'deploy', 'data', 'review', 'saved', 'own', 'drill'].map((k) => [k, process.env[`STEP_${k.toUpperCase()}`] ?? '']));
  const [status, history, review] = await Promise.all(['status', 'history', 'review'].map(generated));
  const found = problems({ status, history, review, steps, label: (_, p) => names.get(p) ?? p, now: Date.now() });
  plan = { body: alarmText(found, { runUrl: process.env.RUN_URL, today: new Date().toISOString() }), keys: found.map((p) => p.key), news: found.map((p) => p.text), addOnly: what === 'watch' };
} else if (what === 'review' && file) {
  title = 'Source review';
  // This issue also keeps the result of a good night, closed.
  plan = { body: await readFile(file, 'utf8'), ...reviewNews((await generated('review')).checks), keepBody: true };
} else if (what === 'members') {
  title = 'The member workspace is not publishing';
  const bad = process.env.STEP_MEMBERS !== 'success';
  const text = 'What members save is not reaching the site. Their work is safe on the branch "members" and is tried again at the next save. The log of the run says what went wrong.';
  plan = { body: bad ? `- ${text}\n\nThe run that found this: ${process.env.RUN_URL ?? ''}\n\nTo try again now: Actions, "Member workspace", Run workflow. This issue closes by itself when a run ends well.\n` : 'What members save is reaching the site.\n', keys: bad ? ['members'] : [], news: bad ? [text] : [] };
} else {
  console.error('Usage: node scripts/alarm.mjs refresh | watch | members | review <file.md>  [--dry]');
  process.exit(2);
}

console.log(plan.keys.length ? `${title}: ${plan.keys.length} open\n${plan.news.map((t) => `- ${t}`).join('\n')}` : `${title}: nothing is wrong`);
const steps = issueSteps(DRY ? null : findIssue(title), plan);
if (DRY) for (const s of steps) console.log(`  would ${s.do}`);
else carryOut(title, steps, { assignee: process.env.OWNER });
