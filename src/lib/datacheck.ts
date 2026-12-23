/**
 * What the page "Today's data check" (/sources/) says, worked out from the records our programs keep.
 * Pure functions, so that every sentence is tested for a good day, a day on which something is kept back
 * and a day on which nothing answers (tests/datacheck.test.mjs). The browser uses the last one as well.
 */
import { longDate, whyOlder } from './ages.ts';
import { changesOf, type Change } from './changes.ts';
import { inSentence, listed } from './format.ts';

const DAY = 86_400_000;
const is = (n: number, one: string, many: string) => (n === 1 ? one : many);
const day = (iso: string) => iso.slice(0, 10);
/** "on 23 December 2026", "on 22 and 23 December 2026", "between 28 December 2026 and 1 January 2027". */
function onDays(isos: string[]): string {
  const days = [...new Set(isos.map(day))].sort().map(longDate);
  if (days.length > 2) return `between ${days[0]} and ${days.at(-1)}`;
  const [a, b] = days.map((d) => d.split(' '));
  return `on ${!b ? days[0] : `${a[2] !== b[2] ? days[0] : a[1] !== b[1] ? `${a[0]} ${a[1]}` : a[0]} and ${days[1]}`}`;
}

// ------------------------------------------------------------------ What is not the newest

/** One entry of src/data/generated/status.json. */
export interface Status {
  lastSuccess?: string; lastAttempt?: string; ok?: boolean; kind?: string; error?: string;
  carried?: Record<string, { since?: string; tried?: string; kind?: string; why?: string }>;
  held?: Record<string, { person?: boolean; refused?: string; days?: string[]; reasons?: string[] }>;
}
export interface Kept {
  source: string;
  /** What it is, as at the start of a line: "DTP3 vaccine coverage". */
  label: string;
  since?: string;
  tried?: string;
  kind: 'held' | 'refused' | 'no-answer';
  /** The whole source, and not only a part of it. */
  whole: boolean;
  /** Waits until a person has looked. */
  person: boolean;
  /** Why it is not the newest, in one sentence. */
  says: string;
  /** What the program wrote down. Out of sight on the page. */
  raw?: string;
}

/**
 * Everything on the site that is not from the last time we asked, and why.
 *   label  turns a source and a part of it into words; the part 'all' is the whole source
 *   who    the publisher, as at the start of a sentence
 */
export function keptBack(status: Record<string, Status>, label: (source: string, part: string) => string, who: (source: string) => string): Kept[] {
  const out: Kept[] = [];
  const add = (source: string, part: string, c: { since?: string; tried?: string; kind?: string; why?: string }) => {
    const h = status[source].held?.[part];
    const kind = c.kind === 'held' || c.kind === 'refused' ? c.kind : 'no-answer';
    const says = h?.refused
      ? `A person has looked at what ${inPlace(who(source))} sent and we do not use it. ${h.refused}${c.since ? ` This is the copy from ${longDate(c.since)}.` : ''}`
      : whyOlder({ ...c, kind }, who(source)) ?? (kind === 'no-answer' ? 'It could not be read the last time we asked.' : 'The newest version did not pass our checks.');
    out.push({ source, label: label(source, part), since: c.since, tried: c.tried, kind, whole: part === 'all', person: Boolean(h?.person && !h.refused), says, raw: c.why });
  };
  for (const [source, s] of Object.entries(status)) {
    // A source that is out as a whole is said once, and not again for each of its parts.
    const parts = Object.entries(s.carried ?? {});
    if (s.ok === false && (s.kind === 'no-answer' || !parts.length)) add(source, 'all', { since: s.lastSuccess, tried: s.lastAttempt, kind: s.kind, why: s.error });
    else for (const [part, c] of parts) add(source, part, c);
  }
  return out.sort((a, b) => (a.since ?? '').localeCompare(b.since ?? '') || a.label.localeCompare(b.label));
}
const inPlace = (who: string) => who.replace(/^The /, 'the ');

/** How much of the site is older than it should be: a heading, and a sentence for the reader who quotes a figure. */
export function olderWords(kept: Kept[], sources: number): { title: string; says: string } {
  const n = kept.length;
  if (!n) return { title: '', says: 'Every figure on this site is the newest one its publisher has sent us. The line under each chart gives the day that figure was read.' };
  if (kept.filter((k) => k.whole).length >= sources) return { title: 'Everything here is an older copy', says: 'No figure on this site is from the last time we asked. The line under each chart gives the day it was read, and why there is no newer one.' };
  const parts = n === 1 ? 'One part' : `${n} parts`;
  return { title: `${parts} ${is(n, 'is', 'are')} older than the rest`, says: `${parts} of our data ${is(n, 'is', 'are')} older than the rest. The line under each chart says so, with the reason. Everything else is the newest its publisher has sent us.` };
}

// ------------------------------------------------------------------ The answers at the top

export interface Answer { id: 'fresh' | 'held' | 'check' | 'drill' | 'pages'; asks: string; state: 'good' | 'watch' | 'bad'; word: string; says: string; href: string; go: string }
export interface Day3 {
  /** From sourceStates() in scripts/lib/review.mjs. */
  states: { key: string; publisher: string; what: string; lastSuccess: string | null; behind: boolean; kind: string | null }[];
  kept: Kept[];
  /** WHO's list of notices looks incomplete, so nothing is taken off ours. */
  doubtfulList?: boolean;
  totals: { flag: number; note: number; ok: number };
  checkedAt: string;
  drill: { faults: number; caught: number };
}
export function answers({ states, kept, doubtfulList, totals, checkedAt, drill }: Day3): Answer[] {
  const read = states.filter((s) => s.lastSuccess).map((s) => s.lastSuccess!).sort();
  // A source that answered with something we do not use yet is not silent. It is told under "held back".
  const waits = (s: Day3['states'][number]) => s.kind === 'held' || s.kind === 'refused';
  const late = states.filter((s) => s.behind && !waits(s)), missed = states.filter((s) => !s.behind && s.kind === 'no-answer');
  const silent = kept.filter((k) => k.kind === 'no-answer' && !missed.some((m) => m.key === k.source) && !late.some((m) => m.key === k.source));
  const doubt = kept.filter((k) => k.kind !== 'no-answer');
  const since = (s: { lastSuccess: string | null }) => (s.lastSuccess ? `since ${longDate(s.lastSuccess)}` : 'yet');
  const fresh: Pick<Answer, 'state' | 'word' | 'says'> =
    late.length === states.length ? { state: 'bad', word: 'No', says: read.length ? `None of our ${states.length} sources has been read since ${longDate(read.at(-1)!)}. The site shows the last good copies.` : 'No source has been read yet.' }
    : late.length ? { state: 'bad', word: 'No', says: `${listed(late.map((s) => `${s.publisher} has not answered ${since(s)}`))}. The site shows the last good ${is(late.length, 'copy', 'copies')}.` }
    : missed.length ? { state: 'watch', word: 'Almost', says: `${listed(missed.map((s) => s.publisher))} did not answer the last time we asked. We ask again within hours.` }
    : silent.length ? { state: 'watch', word: 'Almost', says: `All ${states.length} sources answered, but ${silent.length <= 2 ? listed(silent.map((k) => inSentence(k.label))) : `${silent.length} parts of our data`} could not be read, so an older copy stays.` }
    : doubt.length ? { state: 'watch', word: 'Almost', says: `All ${states.length} sources answered. Only what is held back is older.` }
    : { state: 'good', word: 'Yes', says: `All ${states.length} sources were read ${onDays(read)}.` };

  const person = doubt.filter((k) => k.person).length;
  const list = doubt.length <= 2 ? listed(doubt.map((k, i) => (i ? inSentence(k.label) : k.label))) : `${doubt.length} new versions`;
  const heldSays = [
    doubt.length ? `${list}: what was sent looks doubtful, so the last good figures stay.${person ? ` ${person === doubt.length ? is(person, 'A person has to look first.', 'A person has to look at each of them first.') : `A person has to look at ${person} of them first.`}` : ''}` : '',
    doubtfulList ? 'WHO’s list of outbreak notices looks incomplete, so we take none off ours. New notices are still added.' : '',
  ].filter(Boolean).join(' ');

  const all = totals.flag + totals.note + totals.ok;
  return [
    { id: 'fresh', asks: 'Is everything up to date?', ...fresh, href: '#freshness', go: 'Source by source' },
    { id: 'held', asks: 'Is anything held back?', ...(heldSays ? { state: 'watch' as const, word: 'Yes', says: heldSays } : { state: 'good' as const, word: 'No', says: 'Everything new that our sources sent is in use.' }), href: doubt.length ? '#older' : '#drill', go: doubt.length ? 'What, and why' : 'What would be held back' },
    { id: 'check', asks: 'Did the last check pass?', href: '#found', go: 'What it found', ...(totals.flag
      ? { state: 'bad' as const, word: 'No', says: `${totals.flag} of ${all} findings on ${longDate(checkedAt)} ${is(totals.flag, 'needs', 'need')} a person to look.` }
      : { state: 'good' as const, word: 'Yes', says: `${longDate(checkedAt)}: none of ${all} findings needs a person to step in. ${totals.note} ${is(totals.note, 'is a known gap', 'are known gaps')}.` }) },
    { id: 'drill', asks: 'Does our safety gate hold?', href: '#drill', go: 'What we broke, and what gets past', ...(drill.caught === drill.faults
      ? { state: 'good' as const, word: 'Yes', says: `We broke the data on purpose, in ${drill.faults} ways. All ${drill.faults} were caught.` }
      : { state: 'bad' as const, word: 'No', says: `We broke the data on purpose, in ${drill.faults} ways. ${drill.caught} were caught, ${drill.faults - drill.caught} got through.` }) },
    { id: 'pages', asks: 'Did every finished page pass?', href: '#pages', go: 'What is looked for', ...pagesPassed() },
  ];
}

/** The night's review writes for its own record. A reader gets the word of the whole site, "measure", proper apostrophes and dates in words. */
export const forReaders = (text: string): string =>
  text.replace(/\bHealth indicators\b/g, 'Health figures').replace(/\bindicator(s?)\b/g, 'measure$1').replace(/(?<=\p{L})'(?=\p{L}|\s|$)/gu, '’')
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, (day) => longDate(day));

/** What scripts/check-site.mjs found in the finished pages: /data/page-check.json. */
export interface PageCheck { checkedAt: string; pages: number; links: number; pictures: number; downloads: number; rules: { id: string; found: number }[]; notes: { rule: string; page: string; what: string; pages: number }[] }
/**
 * The last answer. The pages are read after they are made, so the page itself cannot know the result: the browser asks
 * for it. Without it the sentence still holds, because a version with a serious fault is never published.
 */
export function pagesPassed(d?: PageCheck): Pick<Answer, 'state' | 'word' | 'says'> {
  if (!d?.pages) return { state: 'good', word: 'Yes', says: 'Every page was read before this version went online. One serious fault would have stopped it.' };
  const found = d.rules.reduce((t, r) => t + r.found, 0);
  const read = `All ${d.pages.toLocaleString('en-GB')} pages were read on ${longDate(d.checkedAt)}.`;
  return found ? { state: 'watch', word: 'Almost', says: `${read} ${found} small ${is(found, 'thing is', 'things are')} left to put right.` } : { state: 'good', word: 'Yes', says: `${read} Nothing was left to put right.` };
}

// ------------------------------------------------------------------ The record, day by day

export const CELLS = {
  ok: 'Read', part: 'Partly read, the rest is from before', held: 'New version kept back', fail: 'No answer', none: 'No refresh', idle: 'Not asked that day',
} as const;
export type Cell = keyof typeof CELLS;
export interface Day { day: string; runs: number; cells: Record<string, Cell> }
export interface Run { at: string; sources: Record<string, string>; changes: string[] }
/** A stretch of days without a full record, and why. Written by a person in src/data/generated/history.json. */
export interface Gap { from: string; to: string; kind: string; why: string }
/** "18 to 22 December 2026" */
export function gapDays({ from, to }: Gap): string {
  const [a, b] = [longDate(from).split(' '), longDate(to).split(' ')];
  return from === to ? longDate(to) : `${a[2] !== b[2] ? a.join(' ') : a[1] !== b[1] ? `${a[0]} ${a[1]}` : a[0]} to ${b.join(' ')}`;
}

/**
 * The last days of the record, oldest first. The best answer of a day counts: a source that failed at noon
 * and answered at night was read that day. A refresh that gets nothing at all leaves no record, so the days
 * after the last run are shown up to `now` as days without one. Today is left out until it has a run.
 */
export function calendar(runs: Run[], keys: string[], now = runs[0]?.at, days = 30): Day[] {
  if (!runs.length) return [];
  const last = Math.max(Date.parse(day(runs[0].at)), Date.parse(day(now)) - DAY), first = Math.max(last - (days - 1) * DAY, Date.parse(day(runs.at(-1)!.at)));
  return Array.from({ length: Math.round((last - first) / DAY) + 1 }, (_, i) => {
    const date = new Date(first + i * DAY).toISOString().slice(0, 10);
    const that = runs.filter((r) => day(r.at) === date);
    const cell = (k: string): Cell => {
      const got = that.map((r) => r.sources[k]).filter(Boolean);
      if (!got.length) return that.length ? 'idle' : 'none';
      return got.includes('ok') ? 'ok' : got.some((s) => s.startsWith('ok')) ? 'part' : got.some((s) => s === 'hold' || s === 'refuse') ? 'held' : 'fail';
    };
    return { day: date, runs: that.length, cells: Object.fromEntries(keys.map((k) => [k, cell(k)])) };
  });
}

/** One day in words: "23 December 2026: 5 of 6 sources were read. No answer: rainfall." */
export function dayWords(d: Day, names: Record<string, string>, gaps: Gap[] = []): string {
  const keys = Object.keys(d.cells), of = (c: Cell) => keys.filter((k) => d.cells[k] === c).map((k) => names[k] ?? k);
  const gap = gaps.find((g) => g.kind === 'none' && g.from <= d.day && d.day <= g.to);
  if (!d.runs) return `${longDate(d.day)}: no refresh.${gap ? ` ${gap.why}` : ''}`;
  const read = of('ok').length;
  const rest = ([['part', 'Partly read'], ['held', 'New version kept back'], ['fail', 'No answer'], ['idle', 'Not asked']] as const).map(([c, says]) => (of(c).length ? `${says}: ${listed(of(c))}.` : '')).filter(Boolean);
  return `${longDate(d.day)}: ${read === keys.length ? `all ${keys.length}` : `${read} of ${keys.length}`} sources were read.${rest.length ? ` ${rest.join(' ')}` : ''}`;
}

/** The whole record in words. */
export function recordWords(days: Day[]): string[] {
  if (!days.length) return ['Nothing has been read yet.'];
  const good = days.filter((d) => d.runs && Object.values(d.cells).every((c) => c === 'ok' || c === 'idle')).length;
  const quiet = days.filter((d) => !d.runs).length, some = days.length - good - quiet;
  const out = [`On ${good} of the last ${days.length} days, every source we asked answered.`];
  if (some) out.push(`On ${some} ${is(some, 'day', 'days')} something was missing or kept back.`);
  if (quiet) out.push(`On ${quiet} ${is(quiet, 'day', 'days')} there was no refresh.`);
  return out;
}

/** The changes in the figures, one entry for each day. changes.ts gives the words, and says which were our own doing. */
export function changesByDay(runs: Run[], days = 12): { day: string; lines: Change[] }[] {
  const by = new Map<string, Change[]>();
  for (const c of changesOf(runs, longDate)) by.set(c.day, [...(by.get(c.day) ?? []), c]);
  return [...by].slice(0, days).map(([d, lines]) => ({ day: d, lines }));
}

// ------------------------------------------------------------------ In the reader's browser

/** The first answer, once the page itself is old. A page cannot know that nothing came after it; the browser can. */
export const lateSays = (refreshed: string, days: number): string => `Nothing has been read since ${longDate(refreshed)}, ${days} days ago. Every figure on this site is from that day or earlier.`;
