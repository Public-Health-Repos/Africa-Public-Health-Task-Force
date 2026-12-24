/**
 * What the review says about the sources themselves: is everything fresh, is anything kept
 * back, is something wrong with our own copies. The checks of single figures are in
 * scripts/review-sources.mjs. No files and no network in here (tests/review.test.mjs).
 *
 * A check is { group, level, title, detail, items, tech?, todo? }:
 *   level   flag = a person should look.  note = known and worth watching.  ok = passed.
 *   items   one line for each case, in plain words. Shown to everyone on the page "Today's data check".
 *   tech    what our program wrote down, word for word. Behind a disclosure on that page.
 *   todo    what a person can do. Only in the issue on GitHub (see scripts/alarm.mjs).
 */
import { abovePopulation, missingNotices } from './gate.mjs';
import { hasSigns } from './signs.mjs';
import { site } from '../../src/site.ts';

/** Every source: who publishes it, how we call them at the start of a sentence, what we take from it, and where a person can look. */
export const SOURCES = {
  indicators: { publisher: 'WHO Global Health Observatory', who: 'WHO', what: 'Health indicators for every country', page: 'https://www.who.int/data/gho/data/indicators' },
  ihr: { publisher: 'WHO e-SPAR', who: 'WHO', what: 'Emergency readiness scores', page: 'https://extranet.who.int/e-spar' },
  signals: { publisher: 'WHO Disease Outbreak News', who: 'WHO', what: 'Outbreak notices', page: 'https://www.who.int/emergencies/disease-outbreak-news' },
  rainfall: { publisher: 'Open-Meteo', who: 'The weather service', what: 'Rainfall for one city in each country', page: 'https://open-meteo.com/' },
  demographics: { publisher: 'World Bank, World Development Indicators', who: 'The World Bank', what: 'Population and age structure', page: 'https://data.worldbank.org/' },
  subnational: { publisher: 'The DHS Program', who: 'The survey programme', what: 'Survey results by province or county', page: 'https://www.dhsprogram.com/' },
};
/** The page on GitHub where a person writes down a decision. It opens the file ready for typing. */
/**
 * Asks an address a second time after a pause. A publisher that has let two addresses in a row go unanswered
 * is not asked again in this run: the site still has to be built, and a silent source would use up its time.
 */
export function asker(get, { pause = 5000, wait = (ms) => new Promise((done) => { setTimeout(done, ms); }) } = {}) {
  const failed = new Map();
  return async (url) => {
    const { host } = new URL(url);
    if ((failed.get(host) ?? 0) >= 2) throw new Error(`${host} had stopped answering`);
    for (let again = 1; ; again--) {
      try { const answer = await get(url); failed.set(host, 0); return answer; }
      catch (err) {
        if (!again) { failed.set(host, (failed.get(host) ?? 0) + 1); throw err; }
        await wait(pause);
      }
    }
  };
}

export const DECIDE = `${site.repo}/edit/main/src/data/review-acknowledged.json`;
/** A source that has not answered for longer than this is behind. It is asked at least twice a day. */
export const BEHIND_DAYS = 2;

const DAY = 864e5;
const one = (n, single, many) => (n === 1 ? single : many);
const n = (v) => v.toLocaleString('en-GB');
export const date = (iso) => new Date(`${String(iso).slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const check = (group, level, title, detail, items = [], more = {}) => ({ group, level, title, detail, items, ...more });

/** The state of each source, for the table on the page. */
export function sourceStates(status, now) {
  return Object.entries(SOURCES).map(([key, { publisher, what }]) => {
    const s = status[key] ?? {};
    const age = s.lastSuccess ? (now - Date.parse(s.lastSuccess)) / DAY : null;
    return { key, publisher, what, lastSuccess: s.lastSuccess ?? null, ok: s.ok !== false && age != null, ageDays: age == null ? null : Math.floor(age), behind: age == null || age > BEHIND_DAYS, kind: s.ok === false ? s.kind ?? 'no-answer' : null, error: s.error ?? null };
  });
}

/**
 * Checks on the sources.
 *   status   src/data/generated/status.json
 *   broken   [{ file, what, why }] our own copies that could not be read
 *   label    turns a source and a part of it into words: ('indicators', 'dtp3') → 'DTP3 coverage'
 *   own      how it went with figures from the task force's own data store: 'success', 'failure' or 'skipped'
 *   look     addresses where a person can see a part of a source at its publisher: ('indicators', 'dtp3') → ['https://…']
 */
export function sourceChecks({ status, broken = [], label = (_, part) => part, own = 'skipped', look = () => [], now }) {
  const out = [];
  const states = sourceStates(status, now);
  const said = (key, part) => (part === 'all' ? SOURCES[key].what : label(key, part));

  if (broken.length) out.push(check('Sources', 'flag', `${broken.length} of our own data ${one(broken.length, 'files', 'files')} could not be read`,
    'A damaged file is read again from its source at the next refresh. Until then the site stays as it was.',
    broken.map((b) => b.what), { tech: broken.map((b) => `${b.file}: ${b.why}`), todo: broken.map((b) => `Bring back the last good copy: \`git log --oneline -- src/data/generated/${b.file}\`, then \`git checkout <commit> -- src/data/generated/${b.file}\``) }));

  // 1. A source that does not answer.
  const late = states.filter((s) => s.behind);
  const missed = states.filter((s) => !s.behind && s.kind === 'no-answer');
  const age = (s) => (!s.lastSuccess ? 'never read' : s.kind === 'held' || s.kind === 'refused' ? `our copy is from ${date(s.lastSuccess)}, the newer one is not used` : `last read on ${date(s.lastSuccess)}`);
  if (late.length) out.push(check('Sources', 'flag', `${late.length} of ${states.length} sources ${one(late.length, 'is', 'are')} more than two days behind`,
    'Every source is asked at least twice a day. The site still shows the last good copy, with its date.',
    late.map((s) => `${s.publisher}: ${age(s)}`), { tech: late.filter((s) => s.error).map((s) => `${s.publisher}: ${s.error}`) }));
  if (missed.length) out.push(check('Sources', 'note', `${missed.length} of ${states.length} sources did not answer the last time we asked`,
    'We ask again within hours. The site still shows the last good copy, with its date.',
    missed.map((s) => `${s.publisher}: ${age(s)}`), { tech: missed.map((s) => `${s.publisher}: ${s.error ?? 'no detail'}`) }));
  if (!late.length && !missed.length) out.push(check('Sources', 'ok', `All ${states.length} sources were read within the last two days`, 'Every source answered with data in the form we expect.'));

  // 2. New versions that we do not use.
  const held = Object.entries(status).flatMap(([key, s]) => Object.entries(s?.held ?? {}).map(([part, h]) => ({ key, part, ...h })));
  const since = (h) => `${said(h.key, h.part)}: kept back since ${date(h.days[0])}`;
  // Everything a person needs who has never seen a program: the figures side by side, where to look, and what to press.
  const line = (h, word) => `\`{ "${word}": "${h.key}${h.part === 'all' ? '' : `.${h.part}`}", "version": "${h.fingerprint}", "why": "…" },\``;
  const where = (h) => { const [first, raw] = [...look(h.key, h.part), SOURCES[h.key].page]; return `[${SOURCES[h.key].publisher}](${first})${raw && raw !== SOURCES[h.key].page ? `, [the figures as the program reads them](${raw})` : ''}`; };
  const side = (h) => `**${said(h.key, h.part)}**: ${(h.figures?.length ? h.figures : h.reasons).join('; ')}. Look at ${where(h)}.`;
  const under = (l) => l.map((t) => `\n  - ${t}`).join('');
  const paste = (l, word) => `open [the list of decisions](${DECIDE}). Click at the end of its first line, which holds nothing but a bracket, and press Enter. Paste this there, with the comma at its end, and write your reason in place of the dots.${under(l.map((h) => `${said(h.key, h.part)}: ${line(h, word)}`))}\n\n  Then press "Commit changes".`;
  const list = held.filter((h) => h.key === 'signals'), rest = held.filter((h) => h.key !== 'signals');
  const needs = rest.filter((h) => h.person && !h.refused), waits = rest.filter((h) => !h.person), no = held.filter((h) => h.refused);
  if (needs.length) out.push(check('Sources', 'flag', `${needs.length} new ${one(needs.length, 'version', 'versions')} will be used only after a person has looked`,
    'The figures changed so much, or in such a way, that a mistake is more likely than news. The last good figures stay on the site.',
    needs.map(since), { tech: needs.map((h) => `${said(h.key, h.part)}: ${h.reasons.join('; ')}`), todo: [
      `Compare the figure we show with the new one.${under(needs.map(side))}`,
      'If the new figures are wrong, or if you are not sure, do nothing. The last good figures stay on the site.',
      `If they are right, ${paste(needs, 'accept')} The next refresh uses them.`,
    ] }));
  if (waits.length) out.push(check('Sources', 'flag', `${waits.length} new ${one(waits.length, 'version is', 'versions are')} kept back for up to three days`,
    'Something changed more than we expect. A slip at the source is usually put right within days, so we use the new figures only when the source gives them again on three different days. The last good figures stay on the site.',
    waits.map(since), { tech: waits.map((h) => `${said(h.key, h.part)}: ${h.reasons.join('; ')}`), todo: [
      `Compare the figure we show with the new one.${under(waits.map((h) => `${side(h)} Seen on ${h.days.length} of 3 days.`))}`,
      'If the new figures are right, do nothing. They are used on the third day on which the source sends them.',
      `If they are wrong, stop them before that day: ${paste(waits, 'refuse')}`,
    ] }));
  if (no.length) out.push(check('Sources', 'note', `${no.length} new ${one(no.length, 'version', 'versions')} looked at by a person and not used`,
    'The last good figures stay on the site until the source sends other ones.', no.map((h) => `${since(h)}. ${h.refused}`), { tech: no.map((h) => `${said(h.key, h.part)}: ${h.reasons.join('; ')}`) }));
  // The list of notices is another matter: a new notice is published whatever we think of the list it came in.
  for (const h of list.filter((x) => !x.refused)) out.push(check('Outbreak notices', 'flag', h.person ? 'A person has to look at WHO’s list of outbreak notices' : 'WHO’s list of outbreak notices looks incomplete',
    `We take nothing off our own list ${h.person ? 'until then' : 'for now. If WHO’s list is still the same on the third day, ours follows it'}. New notices are still added on the day they appear.`, h.reasons.map((w) => `${w[0].toUpperCase()}${w.slice(1).replace(/\d{4}-\d\d-\d\d/g, date)}`), { todo: [
      `Look at [WHO’s list](${SOURCES.signals.page}). Is a notice gone there that we still show?`,
      ...(h.person ? ['If WHO’s list is broken, or if you are not sure, do nothing.', `If WHO really took these notices down, ${paste([h], 'accept')} They then leave our list three days after they went missing.`]
        : ['If WHO really took these notices down, do nothing.', `If WHO’s list is broken, ${paste([h], 'refuse')} Our list then keeps every notice until WHO’s changes again.`]),
    ] }));

  // 3. Parts of a source that are older than the rest.
  const parts = Object.entries(status).flatMap(([key, s]) => (states.find((x) => x.key === key)?.behind ? [] : Object.entries(s?.carried ?? {}).filter(([, c]) => c.kind !== 'held').map(([part, c]) => ({ key, part, refused: c.kind === 'refused', age: c.since ? (now - Date.parse(c.since)) / DAY : 99, ...c }))));
  const asked = (p) => `${said(p.key, p.part)}: this copy is from ${p.since ? date(p.since) : 'an earlier day'}. ${p.refused ? 'The newer one held figures that cannot exist' : `${SOURCES[p.key].who} did not answer${p.tried ? ` on ${date(p.tried)}` : ''}`}.`;
  // `since` is a day without an hour, so two full days have passed for certain only on the third.
  const bad = parts.filter((p) => p.refused || p.age > BEHIND_DAYS + 1);
  if (parts.length) out.push(check('Sources', bad.length ? 'flag' : 'note', `${parts.length} ${one(parts.length, 'part of our data is', 'parts of our data are')} older than the rest`,
    'The newest version did not arrive, or it could not be right. The last good copy stays, with its own date.', parts.map(asked), { tech: parts.map((p) => `${said(p.key, p.part)}: ${p.why}`) }));

  // 4. Figures from the task force's own data store (docs/PRIVATE-DATA.md).
  if (own === 'failure') out.push(check('Sources', 'flag', 'The task force’s own figures could not be read', 'Pages that show them leave them out for now. All other figures are up to date.', [], { todo: ['The token PRIVATE_DATA_TOKEN has probably expired. See docs/PRIVATE-DATA.md.'] }));
  return out;
}

/** Notices that need a word: no longer on WHO's list, or dated in the future. */
export function noticeChecks(signals, now) {
  const out = [];
  const gone = missingNotices(signals);
  const tomorrow = new Date(now + DAY).toISOString().slice(0, 10);
  const ahead = [...(signals?.items ?? []), ...(signals?.wider ?? [])].filter((s) => s.date > tomorrow);
  if (gone.length) out.push(check('Outbreak notices', 'note', `${gone.length} ${one(gone.length, 'notice is', 'notices are')} no longer on WHO’s list`, 'WHO may have taken them down, or its list may be incomplete. One or two leave our list too after three days. When more are gone at once, they stay until WHO’s list is clear, or until a person has looked.', gone.map((s) => `${s.title}, ${date(s.date)}: missing since ${date(s.missing)}`)));
  if (ahead.length) out.push(check('Outbreak notices', 'flag', `${ahead.length} ${one(ahead.length, 'notice carries', 'notices carry')} a date that has not come yet`, 'This is a slip at WHO. The notice is shown with the date WHO gave it.', ahead.map((s) => `${s.title}: ${date(s.date)}`)));
  return out;
}

/**
 * What WHO prints beside its numbers: a sign, as in "<100", and a warning. The reader keeps both (parse.mjs), and the pages
 * print them. A copy that was read before the signs were kept row by row says nothing about them.
 */
export function limitChecks(indicators, name) {
  const all = Object.values(indicators), whole = all.filter(hasSigns), rows = (m) => [m.signs, m.signsBySex?.F, m.signsBySex?.M].flatMap((s) => Object.values(s ?? {}).flat());
  const strange = all.flatMap((m) => (m.strange ?? []).map((x) => `${m.label}, ${x.replace(/^\S+/, name)}`));
  const care = all.flatMap((m) => Object.entries(m.caution ?? {}).map(([iso, says]) => `${m.label}, ${name(iso)}: “${says}”`));
  const figures = whole.flatMap(rows).filter((r) => r[1]).length, ends = whole.flatMap(rows).reduce((t, r) => t + Boolean(r[2]) + Boolean(r[3]), 0), of = whole.filter((m) => rows(m).length);
  const out = [];
  if (strange.length) out.push(check('Health indicators', 'flag', `WHO prints ${n(strange.length)} ${one(strange.length, 'figure', 'figures')} in a way that we cannot read`, 'For very small numbers WHO writes, for example, “<100” in place of a figure. Here it writes something that our pages have no words for, so they show the number as if it were exact.', strange, { todo: ['Look at what WHO writes, and add it to signsIn in scripts/lib/parse.mjs.'] }));
  if (care.length) out.push(check('Health indicators', 'note', `WHO writes a warning beside the figures of ${care.length} ${one(care.length, 'country', 'countries')}`, 'Our pages show WHO’s words beside these figures. They give them no place in an order and call them neither better nor worse. This counts only warnings beside single figures. What WHO says about a whole measure stands with that measure.', care));
  if (whole.length && !strange.length) out.push(check('Health indicators', 'ok', 'Figures that are only a limit are shown as a limit', `For very small and very high numbers WHO prints a limit, such as “<100” or “>98”, in place of a figure. We found ${n(figures)} such figures, and ${n(ends)} such ends of a range, in ${of.length} ${one(of.length, 'measure', 'measures')}. Our pages and files give WHO’s own sign with each.`));
  return out;
}

/**
 * Why a count can be larger than the population, for the measures where the publisher explains it.
 * Need for treatment: WHO indicator registry, entry 4671. A person who needs treatment for several diseases is counted
 * once, and the counts are added up from the districts of each country (https://www.who.int/data/gho/indicator-metadata-registry/imr-details/4671).
 */
const LARGER = {
  ntd_interventions: 'WHO counts each person once and takes these numbers from the countries’ own district reports. When a number is higher than the population, the two sources disagree about how many people live there. We show both as published.',
};
/** Counts of people that are larger than the whole country. */
export function peopleChecks(indicators, people, name) {
  return Object.values(indicators).filter((i) => ['people', 'reported cases', 'estimated deaths'].includes(i.unit)).flatMap((i) => {
    const items = abovePopulation(i.series, people).map((r) => `${i.label}, ${name(r.iso)}, ${r.year}: ${n(r.value)} people, in a population of ${n(r.people)}`);
    return items.length ? [check('Health indicators', LARGER[i.key] ? 'note' : 'flag', `${i.label}: ${n(items.length)} ${one(items.length, 'count is', 'counts are')} larger than the population of the country`, LARGER[i.key] ?? 'One of the two figures is wrong or old. We show both as published.', items)] : [];
  });
}

/** Surveys whose regions hold more people than the survey asked: some people stand in two regions of the list. */
export function surveyChecks(subnational, name) {
  const items = Object.entries(subnational.countries ?? {}).flatMap(([iso, c]) => Object.entries(c.odd ?? {}).map(([id, share]) => `${name(iso)}, ${c.surveys?.[id]?.label ?? id}: the regions add up to ${share}% of the people asked`));
  return items.length ? [check('Surveys and maps', 'note', `In ${items.length} ${one(items.length, 'survey', 'surveys')} the regions add up to more people than were asked`, 'The survey lists some people under two regions, and does not say which. We show the figures without the number of people asked.', items)] : [];
}

/** The text of the issue on GitHub. */
export function summary(checks, today) {
  const count = (level) => checks.filter((c) => c.level === level).length;
  const block = (level, heading) => {
    const list = checks.filter((c) => c.level === level);
    if (!list.length) return '';
    return `## ${heading}\n\n${list.map((c) => {
      const lines = c.items.slice(0, 40).map((i) => `- ${i}`);
      const more = c.items.length - 40 + (c.more ?? 0);
      if (more > 0) lines.push(`- and ${n(more)} more`);
      return `**${c.title}** (${c.group})\n${c.detail}\n${lines.join('\n')}${c.todo?.length ? `\n\nWhat to do:\n${c.todo.map((t) => `- ${t}`).join('\n')}` : ''}${level === 'flag' && c.tech?.length ? `\n\n<details><summary>What the program wrote down</summary>\n\n${c.tech.map((t) => `- ${t}`).join('\n')}\n</details>` : ''}`;
    }).join('\n\n')}\n\n`;
  };
  return `Source review, ${today}: ${count('flag')} ${one(count('flag'), 'flag', 'flags')}, ${count('note')} ${one(count('note'), 'note', 'notes')}, ${count('ok')} passed.\n\n${block('flag', 'Flags: a person should look')}${block('note', 'Notes: known, worth watching')}The full review is on the site at /sources/.\n`;
}
