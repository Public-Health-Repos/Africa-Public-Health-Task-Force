/**
 * The gate: every download is compared with the copy we already have before it
 * is allowed to replace it.
 *
 *   refuse  impossible or broken; never used
 *   hold    possible but suspicious (countries vanished, everything jumped); the
 *           old copy stays on the site, marked, and the same new version must
 *           come back on HOLD_DAYS different days before it is accepted
 *   accept  the normal case
 *
 * A slip at the source is usually gone the next day. A real revision is still
 * there, so waiting sorts one from the other without anybody having to be awake.
 */
import { createHash } from 'node:crypto';

export const HOLD_DAYS = 3;
export const fingerprint = (data) => createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0, 16);

const isPct = (unit) => /^%/.test(unit ?? '');
const mid = (a) => { const s = a.slice().sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const values = (series) => Object.entries(series ?? {}).flatMap(([iso, s]) => s.map(([y, v]) => [`${iso}|${y}`, v]));

/** Compare two versions of one set of country series. */
export function compareSeries(prev, next, { unit = '', key = '' } = {}) {
  const refuse = [];
  const hold = [];
  const now = values(next);
  const before = new Map(values(prev));
  if (!now.length) refuse.push('it came back empty');
  const impossible = now.filter(([, v]) => !Number.isFinite(v) || v < 0 || (isPct(unit) && v > 110) || (key === 'life_expectancy' && (v < 20 || v > 95)));
  if (impossible.length) refuse.push(`${impossible.length} impossible ${impossible.length === 1 ? 'value' : 'values'} (${impossible.slice(0, 2).map(([k, v]) => `${k.replace('|', ' ')}: ${v}`).join(', ')})`);
  if (before.size) {
    const lostCountries = Object.keys(prev).filter((i) => prev[i]?.length && !next[i]?.length);
    if (lostCountries.length >= 3) hold.push(`${lostCountries.length} countries disappeared`);
    const nowMap = new Map(now);
    const lost = [...before.keys()].filter((k) => !nowMap.has(k)).length;
    if (lost > Math.max(10, before.size * 0.05)) hold.push(`${lost} of ${before.size} figures disappeared`);
    const newest = (m) => Math.max(...[...m.keys()].map((k) => Number(k.split('|')[1])));
    if (newest(nowMap) < newest(before)) hold.push(`the newest year went back from ${newest(before)} to ${newest(nowMap)}`);
    // A wrong unit or a wrong breakdown moves everything at once.
    const moves = [...before].filter(([k, v]) => nowMap.has(k) && v > 0).map(([k, v]) => Math.abs(nowMap.get(k) - v) / v);
    if (moves.length >= 20 && mid(moves) > 0.25) hold.push(`half of all past figures moved by more than ${Math.round(mid(moves) * 100)}%`);
  }
  return { refuse, hold };
}

/** Outbreak notices: the list must not go back in time or lose notices still inside the window. */
export function compareNotices(prev, next, now = Date.now()) {
  const refuse = [];
  const hold = [];
  if (!next.items?.length) refuse.push('no notices about Africa were found');
  if (prev?.items?.length && next.items?.length) {
    if (next.items[0].date < prev.items[0].date) hold.push(`the newest notice went back from ${prev.items[0].date} to ${next.items[0].date}`);
    const cutoff = new Date(now - 720 * 86_400_000).toISOString().slice(0, 10);
    const ids = new Set([...next.items, ...(next.wider ?? [])].map((s) => s.url));
    const gone = prev.items.filter((s) => s.date >= cutoff && !ids.has(s.url));
    if (gone.length > 3) hold.push(`${gone.length} notices disappeared`);
  }
  return { refuse, hold };
}

/** Rainfall: every capital, a full past month, a forecast, and believable amounts. */
export function checkRain(next, cities) {
  const refuse = [];
  if (next.cities.length < cities) refuse.push(`${cities - next.cities.length} capitals are missing`);
  const short = next.cities.filter((c) => c.days.length < 30);
  if (short.length) refuse.push(`${short.length} capitals have less than 30 days`);
  const all = next.cities.flatMap((c) => c.days.map(([, v]) => v));
  const empty = all.filter((v) => v == null).length;
  if (all.length && empty / all.length > 0.25) refuse.push(`${Math.round((empty / all.length) * 100)}% of days have no figure`);
  if (all.some((v) => v != null && (v < 0 || v > 1500))) refuse.push('an impossible amount of rain');
  return { refuse, hold: [] };
}

/** Readiness scores: 0 to 100, and no country may lose its history. */
export function compareReadiness(prev, next) {
  const refuse = [];
  const hold = [];
  const list = Object.entries(next.countries ?? {});
  if (list.length < 10) refuse.push(`only ${list.length} countries`);
  const bad = list.filter(([, c]) => [...c.total.map(([, v]) => v), ...Object.values(c.caps)].some((v) => v != null && (v < 0 || v > 100)));
  if (bad.length) refuse.push(`${bad.length} countries have a score outside 0 to 100`);
  const lost = Object.keys(prev?.countries ?? {}).filter((i) => !next.countries?.[i]);
  if (lost.length >= 3) hold.push(`${lost.length} countries disappeared`);
  if (prev?.latestYear && next.latestYear < prev.latestYear) hold.push(`the newest year went back from ${prev.latestYear} to ${next.latestYear}`);
  return { refuse, hold };
}

/**
 * Decide what to do with a new version, given what was held before.
 * `held` is the record we kept last time: { fingerprint, days: ['2026-12-23', ...], reasons }.
 */
export function decide({ refuse, hold }, next, held, today) {
  if (refuse.length) return { action: 'refuse', reasons: refuse };
  if (!hold.length) return { action: 'accept', reasons: [] };
  const print = fingerprint(next);
  const days = held?.fingerprint === print ? [...new Set([...held.days, today])] : [today];
  if (days.length >= HOLD_DAYS) return { action: 'accept', reasons: hold, afterHold: days.length };
  return { action: 'hold', reasons: hold, held: { fingerprint: print, days, reasons: hold } };
}

// ------------------------------------------------------------------ What changed

const n = (v) => v.toLocaleString('en-GB');

/** Counts of figures added, revised and removed between two sets of series. */
export function diffSeries(prev, next) {
  const a = new Map(values(prev));
  const b = new Map(values(next));
  let added = 0, revised = 0, removed = 0;
  let newest = 0;
  const countries = new Set();
  for (const [k, v] of b) {
    if (!a.has(k)) { added++; newest = Math.max(newest, Number(k.split('|')[1])); countries.add(k.split('|')[0]); }
    else if (a.get(k) !== v) { revised++; countries.add(k.split('|')[0]); }
  }
  for (const k of a.keys()) if (!b.has(k)) { removed++; countries.add(k.split('|')[0]); }
  // Nothing before and something now: we have begun to read it. Its publisher may have had it for years.
  return { added, revised, removed, newest, countries: countries.size, ...(a.size === 0 && added ? { first: true } : {}) };
}

/** One plain sentence, or null when nothing changed. */
export function describe(label, d) {
  const where = `in ${d.countries} ${d.countries === 1 ? 'country' : 'countries'}`;
  if (d.first) return `New on this site: ${label}, ${n(d.added)} ${d.added === 1 ? 'figure' : 'figures'}${d.newest ? ` (to ${d.newest})` : ''}, ${where}`;
  const parts = [];
  if (d.added) parts.push(`${n(d.added)} new ${d.added === 1 ? 'figure' : 'figures'}${d.newest ? ` (to ${d.newest})` : ''}`);
  if (d.revised) parts.push(`${n(d.revised)} revised`);
  if (d.removed) parts.push(`${n(d.removed)} withdrawn`);
  return parts.length ? `${label}: ${parts.join(', ')}, ${where}` : null;
}
