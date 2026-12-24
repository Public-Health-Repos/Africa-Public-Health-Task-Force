/**
 * The alarm: what is wrong with the refresh as a whole, and what to do with the one issue on
 * GitHub that tells the owner. No files and no network in here (tests/alarm.test.mjs).
 *
 * It answers one question: did the site get its new figures? What the figures themselves look
 * like is the business of the source review, which has an issue of its own.
 *
 * What it cannot do: when GitHub runs nothing at all, nothing here runs either. Readers are
 * then warned by the bar at the top of every page after three days (src/scripts/fresh.ts).
 */
import { SOURCES, date, sourceStates } from './review.mjs';

/** The refresh runs twice a day. GitHub can start a run many hours late, so we allow one missed run and some delay. */
export const OLD_HOURS = 36;
const HOUR = 36e5;
const list = (a) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);

/** What each step of the run means when it did not end well. Keys as in .github/workflows/deploy.yml. */
const STEPS = {
  build: 'The last run stopped before the site was finished. The last good version of the site stays online, without the newest figures and notices. The next run, within half a day, often goes well by itself. If this is still here tomorrow, send this page to the person who looks after the program. For them: the log of the run says which step failed, and a test that failed names the rule that was broken.',
  deploy: 'The site was built, and GitHub Pages did not publish it. The last good version stays online.',
  data: 'No source could be read in the last run. The site keeps the last good copies.',
  review: 'The review of the sources did not finish, so the page "Today\'s data check" shows an older result.',
  saved: 'The new copies could not be saved in the repository. The site is up to date. The record of this refresh is lost, and so are the days counted for versions that are kept back. A rule on the main branch that refuses pushes is the usual cause: see docs/MEMBERS.md, one-time setup, step 2.',
  drill: 'The gate for new figures has a hole, or it has become too strict. After the last refresh we broke the new figures on purpose, and a fault got through or an honest change was stopped. The real figures did pass the gate and are on the site. The log of the step "Break the new figures on purpose" names the fault, and so does the page /sources/#drill. Do not loosen the gate: see docs/PUBLISHING.md, "When new figures are kept back".',
  own: 'The task force\'s own figures could not be read from the private repository. The token PRIVATE_DATA_TOKEN has probably expired: see docs/PRIVATE-DATA.md.',
};

/**
 * Everything that is wrong, as [{ key, text }]. The key stays the same for as long as the problem lasts.
 *   status, history, review   the saved files of the same name in src/data/generated (null when one cannot be read)
 *   steps                     how the steps of this run ended: { build: 'success' | 'failure' | 'cancelled' | 'skipped' | '', … }
 *   label                     turns a source and a part of it into words
 */
export function problems({ status, history, review, steps = {}, label = (_, p) => p, now }) {
  const out = [];
  const say = (key, text) => out.push({ key, text });
  for (const [key, text] of Object.entries(STEPS)) if (steps[key] === 'failure') say(key, text);
  if (steps.build === 'cancelled') say('build', 'The last run was stopped before it ended. It took too long, or a person stopped it. The last good version of the site stays online.');

  for (const [name, file] of Object.entries({ status, history, review })) if (!file) say(`file-${name}`, `Our own file src/data/generated/${name}.json is missing or damaged. Bring back the last good copy with \`git log\` and \`git checkout\`.`);

  const last = history?.runs?.[0]?.at;
  if (history && (!last || now - Date.parse(last) > OLD_HOURS * HOUR)) say('old', last ? `The last refresh was on ${date(last)}. It should run twice a day. Look at Actions, "Refresh data and deploy": is it switched off, waiting, or failing?` : 'There is no record of any refresh.');
  if (status) {
    const states = sourceStates(status, now);
    for (const s of states.filter((x) => x.behind)) say(`source-${s.key}`, `${s.publisher} (${s.what.toLowerCase()}) is more than two days behind: ${s.lastSuccess ? `our copy is from ${date(s.lastSuccess)}` : 'never read'}.${s.error ? ` The program wrote down: ${s.error}` : ''}`);
    for (const s of states.filter((x) => !x.behind)) {
      // One measure or one country that has been failing for days, while the rest of its source is fine.
      const old = Object.entries(status[s.key]?.carried ?? {}).filter(([, c]) => c.kind !== 'held' && now - Date.parse(c.since || 0) > 72 * HOUR);
      if (old.length) say(`parts-${s.key}`, `${SOURCES[s.key].publisher}: ${old.length} ${old.length === 1 ? 'part has' : 'parts have'} not been refreshed for more than two days (${list(old.slice(0, 6).map(([p, c]) => `${label(s.key, p)}, ${date(c.since)}`))}${old.length > 6 ? ' and more' : ''}). The program wrote down: ${old[0][1].why}`);
    }
  }
  if (review?.fullCheckedAt && now - Date.parse(review.fullCheckedAt) > 72 * HOUR) say('second-look', `The nightly second look, which reads figures again from WHO, last ran on ${date(review.fullCheckedAt)}.`);
  return out;
}

/** The text of the issue. */
export function alarmText(found, { runUrl, today }) {
  if (!found.length) return `All is well on ${date(today)}. The figures are fresh, every source answered and the site was published.\n`;
  return `${found.map((p) => `- ${p.text}`).join('\n')}\n\nThe site itself stays online with its last good copy, and shows the date of every figure. This issue closes by itself when all is well again.\n${runUrl ? `\nThe run that found this: ${runUrl}\n` : ''}`;
}

// ------------------------------------------------------------------ One standing issue

const MARK = /<!-- open: (.*?) -->/s;
/** The same line with another number in it is still the same problem: "1 source is 3 days behind" and "2 sources are 4 days behind". */
const stable = (key) => key.toLowerCase().replace(/\d[\d.,]*/g, '#').replace(/\b(is|are|has|have|was|were|does|do)\b/g, '').replace(/ies\b/g, 'y').replace(/s+\b/g, '').replace(/[^a-z#|]+/g, ' ').trim().slice(0, 120);

/** GitHub refuses texts of more than 65,536 letters. */
const ROOM = 45_000;
/** The issue text with a hidden line that says what it is about, so that the next run can tell what is new. */
export function withMark(body, keys) {
  const text = body.length > ROOM ? `${body.slice(0, body.lastIndexOf('\n', ROOM))}\n\nThe rest is on the site at /sources/.` : body.trimEnd();
  return `${text}\n\n<!-- open: ${JSON.stringify([...new Set(keys.map(stable))].slice(0, 150))} -->\n`;
}

/** What the source review found, one line for each case, so that a new case is news even when the number of flags stays the same. */
export function reviewNews(checks) {
  const cases = checks.filter((c) => c.level === 'flag').flatMap((c) => (c.items.length ? c.items.slice(0, 20).map((i) => ({ key: `${c.title}|${i.split(': ')[0]}`, text: `${c.title}: ${i}` })) : [{ key: c.title, text: c.title }]));
  return { keys: cases.map((c) => c.key), news: cases.map((c) => c.text) };
}

/**
 * What to do with the standing issue. `issue` is { number, state: 'OPEN' | 'CLOSED', body } or null.
 * A comment, and so an e-mail, goes out only when something new is wrong and when all is well again.
 *   keys  what is wrong now, one key for each problem
 *   news  the same, in words, for the comment
 *   keepBody  the issue exists on good days too, closed, with the last result in it
 *   addOnly   for a run that sees only part of the picture: it may add what it found, and never closes or replaces anything
 * Gives a list of steps: { do: 'create' | 'edit' | 'reopen' | 'comment' | 'close', body? }.
 */
export function issueSteps(issue, { body, keys, news = keys, keepBody = false, addOnly = false }) {
  const text = withMark(body, keys);
  if (addOnly && !keys.length) return [];
  if (!issue) return keys.length || keepBody ? [{ do: 'create', body: text }, ...(keys.length ? [] : [{ do: 'close' }])] : [];
  const open = issue.state === 'OPEN';
  if (!keys.length) {
    if (open) return [{ do: 'edit', body: text }, { do: 'comment', body: 'All is well again.' }, { do: 'close' }];
    return keepBody ? [{ do: 'edit', body: text }] : [];
  }
  let known = [];
  try { known = open ? JSON.parse(MARK.exec(issue.body ?? '')?.[1] ?? '[]') : []; } catch { /* a text that a person has changed: treat everything as new */ }
  const fresh = news.filter((_, i) => !known.includes(stable(keys[i]))).slice(0, 30);
  if (addOnly && open) return fresh.length ? [{ do: 'edit', body: withMark(`${(issue.body ?? '').replace(MARK, '').trimEnd()}\n${fresh.map((t) => `- ${t}`).join('\n')}`, [...known, ...keys]) }, { do: 'comment', body: `New since the last run:\n${fresh.map((t) => `- ${t}`).join('\n')}\n\nWhat to do stands at the top of this page.` }] : [];
  return [{ do: 'edit', body: text }, ...(open ? [] : [{ do: 'reopen' }]), ...(fresh.length ? [{ do: 'comment', body: `New since the last run:\n${fresh.map((t) => `- ${t}`).join('\n')}\n\nWhat to do stands at the top of this page.` }] : [])];
}
