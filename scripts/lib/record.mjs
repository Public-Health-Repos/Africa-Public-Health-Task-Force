/**
 * What a refresh writes in our record about outbreak notices and surveys. gate.mjs does the same for figures.
 *
 * Dates stand as YYYY-MM-DD: the site puts them into words (src/lib/changes.ts). It also reads the words "revised",
 * "withdrawn" and "new figures" as a change in the figures, so no line in here uses them.
 *
 * Pure functions, tested in tests/change-record.test.mjs.
 */
const n = (v) => v.toLocaleString('en-GB');
const notices = (k) => `${n(k)} outbreak ${k === 1 ? 'notice' : 'notices'}`;
const both = (d) => [...(d?.items ?? []), ...(d?.wider ?? [])];
/** The countries of a notice: those in the headline, and those a regional notice names in its text. */
const places = (s) => [...new Set([...(s.countries ?? []), ...(s.named ?? [])])].sort().join();
const over = (s) => new Set(s.over ?? []);
const total = (c) => `${n(c.cases)} confirmed ${c.cases === 1 ? 'case' : 'cases'} and ${n(c.deaths)} ${c.deaths === 1 ? 'death' : 'deaths'}`;

/**
 * The differences between two copies of the notices: those we did not have, those we had that now say something else,
 * and those that are no longer on WHO's list. Two copies of one notice have the same address or the same number at WHO.
 *   name  turns a country code into a name
 */
export function noticeLines(a, b, name) {
  if (!a) return [];
  const lines = [];
  const had = new Map(both(a).flatMap((s) => [s.url, s.id].filter(Boolean).map((k) => [k, s])));
  const before = (s) => had.get(s.url) ?? had.get(s.id);
  /** "Cholera (Chad, 2026-10-12)". A notice without countries of its own is about the whole region, or about the world. */
  const about = (s) => `${s.disease} (${(s.countries ?? []).map(name).join(', ') || (s.countries ? 'African Region' : 'worldwide')}, ${s.date})`;
  const some = (list) => `${list.slice(0, 5).map(about).join('; ')}${list.length > 5 ? '; and more' : ''}`;

  const fresh = (b.items ?? []).filter((s) => !before(s));
  if (fresh.length) lines.push(`${n(fresh.length)} new outbreak ${fresh.length === 1 ? 'notice' : 'notices'}: ${some(fresh)}`);

  const pairs = both(b).flatMap((s) => { const was = before(s); return was ? [[was, s]] : []; });
  const kinds = [
    ['another date', ([p, q]) => p.date !== q.date],
    ['other countries', ([p, q]) => places(p) !== places(q)],
    ['an outbreak declared over', ([p, q]) => [...over(q)].some((c) => !over(p).has(c))],
    ['an outbreak no longer declared over', ([p, q]) => [...over(p)].some((c) => !over(q).has(c))],
    ['a total we did not have', ([p, q]) => !p.count && Boolean(q.count)],
  ].map(([what, test]) => [what, pairs.filter(test)]).filter(([, l]) => l.length);
  const again = new Set(kinds.flatMap(([, l]) => l));
  if (again.size) lines.push(`${notices(again.size)} read again: ${kinds.map(([what, l]) => `${what} for ${n(l.length)}`).join(', ')}`);

  // WHO's running totals, one line each. The sentence is kept beside the numbers, so we can tell who changed them.
  for (const [{ count: p }, { count: q, date, disease }] of pairs) {
    if (!p) continue;
    const it = `notice of ${date} (${disease})`;
    const moved = [['Confirmed cases', p.cases, q?.cases], ['Deaths', p.deaths, q?.deaths]].filter(([, x, y]) => x !== y).map(([what, x, y]) => `${what}: ${n(x)}, now ${n(y ?? 0)}`).join('. ');
    if (!q) lines.push(`We can no longer read a total in WHO’s ${it}. It was ${total(p)}`);
    else if (moved) lines.push(`${p.says === q.says ? `We read the total in WHO’s ${it} again` : `WHO changed the total in its ${it}`}. ${moved}`);
    else if (p.at !== q.at) lines.push(`WHO changed the day of the total in its ${it}. It was ${p.at}, now ${q.at}`);
  }

  const gone = both(b).filter((s) => s.missing && !before(s)?.missing);
  if (gone.length) lines.push(`${notices(gone.length)} no longer on WHO’s list: ${some(gone)}`);
  return lines;
}

/** New surveys of one country. One that is older than the newest we had is not new: we have only begun to read it. */
export function surveyLines(a, b, country) {
  if (!a) return [];
  const newest = Math.max(...Object.values(a.surveys ?? {}).map((s) => s.year ?? 0));
  return Object.entries(b.surveys ?? {}).filter(([id]) => !a.surveys?.[id]).map(([, s]) => `${s.year < newest ? 'Older survey added' : 'New survey'} for ${country}: ${s.label}`);
}
