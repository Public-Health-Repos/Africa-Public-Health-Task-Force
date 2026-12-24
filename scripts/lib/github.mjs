/** The few things the workflows ask of GitHub, through the command `gh`. Nothing outside GitHub. */
import { execFileSync } from 'node:child_process';

export const gh = (args, input) => execFileSync('gh', args, { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'inherit'], maxBuffer: 64 * 1024 * 1024 }).trim();

let issues = null;
/** A standing issue by its exact title. Anyone may open an issue here, so only one that our own workflow opened counts. */
export function findIssue(title) {
  issues ??= JSON.parse(gh(['issue', 'list', '--state', 'all', '--limit', '1000', '--json', 'number,title,state,body,author,assignees']) || '[]');
  return issues.find((i) => i.title === title && (i.author?.is_bot || /github-actions/.test(i.author?.login ?? ''))) ?? null;
}

/**
 * Carries out the steps that issueSteps() in scripts/lib/alarm.mjs has worked out.
 * `assignee`: giving the issue to a person is what sends the e-mail. An organisation cannot be given an issue; then it is created without.
 * An issue that nobody has yet is given to that person before the first comment.
 */
export function carryOut(title, steps, { assignee, log = console.log } = {}) {
  let issue = steps.length ? findIssue(title) : null;
  if (issue && assignee && !(issue.assignees ?? []).some((a) => a.login === assignee) && steps.some((s) => s.do === 'reopen' || s.do === 'comment')) {
    try { gh(['issue', 'edit', String(issue.number), '--add-assignee', assignee]); } catch { log(`  this issue cannot be given to ${assignee}, so nobody gets an e-mail`); }
  }
  for (const step of steps) {
    log(`  ${step.do}${issue ? ` #${issue.number}` : ''}`);
    if (step.do === 'create') {
      const base = ['issue', 'create', '--title', title, '--body-file', '-'];
      let url;
      try { url = gh(assignee ? [...base, '--assignee', assignee] : base, step.body); } catch { log(`  this issue cannot be given to ${assignee}, so nobody gets an e-mail`); url = gh(base, step.body); }
      issue = { number: url.split('/').at(-1) };
      continue;
    }
    const n = String(issue.number);
    if (step.do === 'edit') gh(['issue', 'edit', n, '--body-file', '-'], step.body);
    if (step.do === 'comment') gh(['issue', 'comment', n, '--body-file', '-'], step.body);
    if (step.do === 'reopen') gh(['issue', 'reopen', n]);
    if (step.do === 'close') gh(['issue', 'close', n]);
  }
}
