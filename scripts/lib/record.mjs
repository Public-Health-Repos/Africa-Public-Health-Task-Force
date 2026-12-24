/**
 * What a refresh writes in our record: every difference between the copy we had and the one that takes its place.
 *
 * Dates stand as YYYY-MM-DD: the site puts them into words (src/lib/changes.ts). It also reads the words "revised",
 * "withdrawn" and "new figures" as a change in the figures, so no line about a notice or a new survey uses them.
 *
 * Pure functions, tested in tests/change-record.test.mjs.
 */
import { describe, describeParts, diffEntries, diffSeries } from './gate.mjs';
import { hasSigns, turnedSigns } from './signs.mjs';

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

// ------------------------------------------------------------------ Figures

const SEXES = ['F', 'M'];
/** [`ISO3|year|sex`, value] for every figure that WHO gives for women or for men. */
const bySex = (m) => SEXES.flatMap((s) => Object.entries(m?.bySex?.[s] ?? {}).flatMap(([iso, l]) => l.map(([y, v]) => [`${iso}|${y}|${s}`, v])));
/**
 * The same for WHO's ranges: for everybody, for women and for men. A copy from before 24 December 2026 has none whose two
 * ends are the same, because we left those out ourselves: `whole` is false then, and nobody at WHO has added them since.
 */
const ranges = (whole) => (m) => [['', m?.range], ...SEXES.map((s) => [s, m?.rangeBySex?.[s]])].flatMap(([s, r]) => Object.entries(r ?? {}).flatMap(([iso, l]) => l.filter(([, lo, hi]) => whole || lo !== hi).map(([y, lo, hi]) => [`${iso}|${y}|${s}`, [lo, hi]])));

/** One of WHO's yearly measures: the figures for everybody, those for women and men, and the ranges, in one line. Then its signs. */
export function measureLines(a, b, label) {
  const all = describe(label, diffSeries(a?.series, b.series));
  if (!a) return all ? [all] : [];
  const { gone = [], come = [] } = turnedSigns(a, b) ?? {};
  const turned = [gone.length && `${n(gone.length)} revised from a limit such as “<100” to an exact figure`, come.length && `${n(come.length)} revised from an exact figure to a limit such as “<100”`].filter(Boolean).join(', ');
  return [...figureLines(a, b, label, all), ...(turned ? [`${label}: ${turned}`] : [])];
}
function figureLines(a, b, label, all) {
  const more = [['women and men', 'figure', bySex], ['WHO’s ranges', 'range', ranges(hasSigns(a))]].map(([what, one, of]) => [what, one, diffEntries(of(a), of(b))]);
  if (!all) return more.map(([what, one, d]) => describe(`${label}, ${what}`, d, one)).filter(Boolean);
  return [[all, ...more.flatMap(([what, one, d]) => { const said = describeParts(d, one); return said ? [`${what[0].toUpperCase()}${what.slice(1)}: ${said}`] : []; })].join('. ')];
}

/**
 * For the person who has to decide about a version that is kept back: up to three figures, the one we show beside the new one.
 * The countries whose newest figure moved furthest come first. Where nothing moved there, WHO's figures for women and men are
 * looked at, and then its ranges.
 */
export function examples(a, b, name) {
  const fig = (v) => v.toLocaleString('en-GB', { maximumFractionDigits: 3 });
  const far = (x, y) => (x > 0 && y > 0 ? Math.abs(Math.log(y / x)) : 9);
  const band = (r) => r && Object.fromEntries(Object.entries(r).map(([iso, l]) => [iso, l.map(([y, lo, hi]) => [y, hi - lo, `${fig(lo)} to ${fig(hi)}`])]));
  const lists = [['', (m) => m?.series], ['women', (m) => m?.bySex?.F], ['men', (m) => m?.bySex?.M], ['WHO’s range', (m) => band(m?.range)]];
  for (const [who, of] of lists) {
    const now = of(b) ?? {};
    const rows = Object.entries(of(a) ?? {}).flatMap(([iso, l]) => {
      const say = ([, v, text]) => text ?? fig(v), at = new Map((now[iso] ?? []).map((p) => [p[0], p])), last = l.at(-1), newer = now[iso]?.at(-1);
      const where = [name(iso), who].filter(Boolean).join(', ');
      if (!last) return [];
      if (!newer) return [[9, `${where}: ${say(last)} in ${last[0]}, now no figure`]];
      const same = l.filter((p) => at.has(p[0]) && say(at.get(p[0])) !== say(p)).sort((p, q) => q[0] - p[0])[0];
      if (same) return [[far(same[1], at.get(same[0])[1]), `${where}, ${same[0]}: ${say(same)}, now ${say(at.get(same[0]))}`]];
      return newer[0] === last[0] ? [] : [[far(last[1], newer[1]), `${where}: ${say(last)} in ${last[0]}, now ${say(newer)} in ${newer[0]}`]];
    });
    if (rows.length) return rows.sort((p, q) => q[0] - p[0]).slice(0, 3).map(([, says]) => says);
  }
  return [];
}

/** Readiness: the average of each country, and its scores for the single areas. Of those we keep the newest year only. */
export function readinessLines(a, b) {
  const totals = (d) => Object.fromEntries(Object.entries(d?.countries ?? {}).map(([k, c]) => [k, c.total]));
  const all = describe('Readiness scores', diffSeries(totals(a), totals(b)));
  if (!a) return all ? [all] : [];
  const areas = (d) => Object.entries(d?.countries ?? {}).flatMap(([iso, c]) => Object.entries(c.caps ?? {}).map(([k, v]) => [`${iso}|${c.capYear}|${k}`, v]));
  // A new year takes the place of the year before it. Nothing was withdrawn then.
  const now = areas(b), years = new Map(Object.entries(b.countries ?? {}).map(([iso, c]) => [iso, c.capYear]));
  const had = areas(a).filter(([k]) => { const [iso, year] = k.split('|'); return !years.has(iso) || years.get(iso) === Number(year); });
  return [all, describe('Readiness scores for single areas', diffEntries(had, now))].filter(Boolean);
}

/** Surveys we had already whose figures are not the same any more, one line for each survey. */
export function surveyChanges(a, b, country) {
  if (!a) return [];
  const of = (c, key, id) => c.measures?.[key]?.find((s) => s.survey === id);
  return Object.entries(b.surveys ?? {}).filter(([id]) => a.surveys?.[id]).flatMap(([id, s]) => {
    // A measure keeps its last three surveys, so one that left the list was not withdrawn. Only what both copies hold is compared.
    const keys = Object.keys(b.measures ?? {}).filter((k) => of(a, k, id) && of(b, k, id));
    const list = (c) => keys.flatMap((k) => [
      ...of(c, k, id).rows.map(([name, v]) => [`${country}|${s.year}|${k}|${name}`, v]),
      // The figure for the whole country is kept since 24 December 2026. Where the older copy has none, it is not a change.
      ...(of(a, k, id).whole && of(b, k, id).whole ? [[`${country}|${s.year}|${k}|`, of(c, k, id).whole[0]]] : []),
    ]);
    const said = describeParts({ ...diffEntries(list(a), list(b)), newest: 0 });
    return said ? [`${country}, survey ${s.label}: ${said}`] : [];
  });
}

/** New surveys of one country. One that is older than the newest we had is not new: we have only begun to read it. */
export function surveyLines(a, b, country) {
  if (!a) return [];
  const newest = Math.max(...Object.values(a.surveys ?? {}).map((s) => s.year ?? 0));
  return Object.entries(b.surveys ?? {}).filter(([id]) => !a.surveys?.[id]).map(([, s]) => `${s.year < newest ? 'Older survey added' : 'New survey'} for ${country}: ${s.label}`);
}
