/**
 * The gate: every download is compared with the copy we already have before it
 * is allowed to replace it.
 *
 *   refuse  impossible or broken; never used
 *   hold    possible but unusual; the old copy stays on the site, marked, and a
 *           flag goes up the same day. What happens next depends on the reason:
 *             a few countries look odd   the same new version must come back on
 *                                        HOLD_DAYS different days, then it is used
 *             most countries changed at  it waits until a person has looked and
 *             once, or the figures        adds a line to review-acknowledged.json
 *             contradict each other
 *   accept  the normal case
 *
 * A slip about one country is usually gone the next day, and a real revision is
 * still there, so waiting sorts one from the other. That does not work when
 * everything is wrong at once. In December 2026 the deaths from unsafe water on this
 * site were about three times too high in the middle country, and the same wrong
 * figures came back every day for a week.
 *
 * No limit here is one number for all. `limits()` reads from the copy we already
 * have how far a measure moves from year to year, and a country is also compared
 * with its own past. The limits were set on 282 real updates of 41 of these measures
 * between 2016 and 2026, and tests/gate-history.test.mjs replays all of them.
 */
import { createHash } from 'node:crypto';

export const HOLD_DAYS = 3;
/** A notice that is no longer on WHO's list stays on the site, marked, for this many days. */
export const MISSING_DAYS = 3;
const DAY = 86_400_000;
const { log: ln, exp, abs, max, min } = Math;

/** The same figures in another order are the same version, so keys are sorted first. */
const tidy = (x) => (Array.isArray(x) ? x.map(tidy) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, tidy(x[k])])) : x);
export const fingerprint = (data) => createHash('sha256').update(JSON.stringify(tidy(data))).digest('hex').slice(0, 16);

const sorted = (a) => a.slice().sort((x, y) => x - y);
const mid = (a) => { const s = sorted(a); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const at = (a, p) => sorted(a)[min(a.length - 1, Math.floor(p * a.length))];
const n = (v) => v.toLocaleString('en-GB');
const pct = (v) => `${Math.round(v * 100)}%`;
/** "2.6 times", or "34% of" when a figure fell. */
const times = (r) => (r >= 1 ? `${r >= 9.5 ? n(Math.round(r)) : r >= 2 ? r.toFixed(1) : r.toFixed(2)} times` : `${r < 0.095 ? (r * 100).toFixed(1) : Math.round(r * 100)}% of`);
const list = (a, most = 4) => (a.length <= 1 ? `${a[0] ?? ''}` : a.length <= most ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : `${a.slice(0, most - 1).join(', ')} and ${a.length - most + 1} more`);
const values = (series) => Object.entries(series ?? {}).flatMap(([iso, s]) => s.map(([y, v]) => [`${iso}|${y}`, v]));
const same = (i) => i;

/** Collects the reasons. `ask` marks one that a person has to settle. */
function verdict() {
  const refuse = [], hold = [], person = [];
  return {
    refuse: (why) => refuse.push(why),
    wait: (why) => hold.push(why),
    ask: (why) => { hold.push(why); person.push(why); },
    /** Take over the reasons of another verdict, with a few words in front. */
    add: (v, before = '') => {
      refuse.push(...v.refuse.map((w) => before + w));
      hold.push(...v.hold.map((w) => before + w));
      person.push(...(v.person ?? []).map((w) => before + w));
    },
    result: () => (person.length ? { refuse, hold, person } : { refuse, hold }),
  };
}

// ------------------------------------------------------------------ What a measure can do

/** Counts of people reported by countries. In an outbreak they jump for good reasons. */
export const isCount = (unit) => /^(reported cases|estimated deaths|people)$/.test(unit ?? '');

/** Measures whose unit does not tell the whole story. */
const OWN_BOUNDS = {
  // Patients found, divided by an estimate of all patients: a low estimate takes it above 100.
  tb_treatment: [0, 300],
  // One person can have malaria several times in a year.
  malaria_incidence: [0, 5_000],
  population: [10_000, 2_000_000_000],
  pop_growth: [-25, 25],
  density: [0, 50_000],
  gdp_per_head: [20, 1_000_000],
};

/** The lowest and highest figure that can exist at all, read from the unit. */
export function possible({ key = '', unit = '' } = {}) {
  if (OWN_BOUNDS[key]) return OWN_BOUNDS[key];
  if (/^%/.test(unit) || /0 to 100/.test(unit)) return [0, 100];
  const per = /\bper (1,000|10,000|100,000)\b/.exec(unit);
  if (per) return [0, Number(per[1].replace(/,/g, ''))];
  if (unit === 'years') return [10, 95];
  if (/^litres/.test(unit)) return [0, 50];
  if (/fertility rate/.test(unit)) return [0.3, 12];
  return [0, Infinity];
}

/** Every step from one figure to the next in one country, as the size of its ratio. */
const steps = (s, last = 99) => {
  const out = [];
  for (let j = max(1, s.length - last); j < s.length; j++) if (s[j - 1][1] > 0 && s[j][1] > 0) out.push(abs(ln(s[j][1] / s[j - 1][1])));
  return out;
};

/** How a measure has moved so far, read from the copy we already have. */
export function pace(series) {
  const all = Object.values(series ?? {}).filter((s) => s.length);
  const years = sorted([...new Set(all.flatMap((s) => s.map(([y]) => y)))]);
  const typical = [], repeats = [], noughts = [];
  for (const y of years.slice(-10)) {
    const move = [];
    let pairs = 0, equal = 0, had = 0, gone = 0;
    for (const s of all) {
      const j = s.findIndex(([v]) => v === y);
      if (j < 1) continue;
      const [y0, a] = s[j - 1];
      const b = s[j][1];
      if (a || b) { pairs++; if (a === b) equal++; }
      if (a > 0) { had++; if (b === 0) gone++; }
      if (a > 0 && b > 0) move.push(ln(b / a) / (y - y0));
    }
    if (move.length >= 10) typical.push(abs(mid(move)));
    if (pairs >= 10) repeats.push(equal / pairs);
    if (had >= 10) noughts.push(gone / had);
  }
  const single = all.flatMap((s) => steps(s));
  return {
    // The second largest move of the middle country: one strange year must not loosen the limit for good.
    typical: typical.length >= 3 ? sorted(typical).at(-2) : null,
    single: single.length >= 100 ? at(single, 0.99) : null,
    repeats: max(0, ...repeats),
    noughts: max(0, ...noughts),
  };
}

const known = new WeakMap();
/** The limits for one measure. All of them follow from its unit, its kind and its own past. */
export function limits(series, { unit = '', key = '', kind = 'estimate' } = {}) {
  // The past of one copy does not change, and the fault drill asks for it many times.
  let p = series && known.get(series);
  if (!p) { p = pace(series); if (series) known.set(series, p); }
  const count = kind === 'reported' && isCount(unit);
  return {
    possible: possible({ key, unit }),
    /** How far the middle country's newest figure may move, as a ratio, over `gap` years. */
    middle: (gap = 1) => (p.typical == null ? 1.35 : 1.15 * exp(2 * p.typical * min(3, max(1, gap)))),
    /** How far one country's newest figure may move. A country with a wild past gets more room. */
    single: count ? 8 : p.single == null ? 5 : min(5, max(2, exp(4 * p.single))),
    /** A move that only one in a hundred earlier steps of this measure went beyond. When many countries make it at once, something is wrong. */
    crowd: max(1.4, exp(p.single ?? 0)),
    /** Counts below this are too small to judge by a ratio. */
    least: count ? 100 : 0,
    /** How many countries may repeat last year's figure exactly. */
    repeats: max(0.75, p.repeats + 0.15),
    /** How many countries may fall to nought at once. */
    noughts: max(0.15, p.noughts + 0.25),
  };
}

/** Whether one country's newest figure moved further than its measure, and its own past, let us expect. `past` is what we had for that country. */
export const tooFar = (past, figure, lim) => {
  const last = past.at(-1)[1];
  return last > 0 && figure > 0 && max(last, figure) >= lim.least && abs(ln(figure / last)) > max(ln(lim.single), 1.5 * max(0, ...steps(past, 12)));
};

// ------------------------------------------------------------------ One set of country series

/** Two countries whose figures changed places. */
function exchanged(prev, next) {
  const share = (a, b) => {
    const m = new Map(b);
    const both = a.filter(([y]) => m.has(y));
    return both.length >= 3 ? both.filter(([y, v]) => m.get(y) === v).length / both.length : null;
  };
  const moved = Object.keys(prev).filter((i) => next[i]?.length && (share(next[i], prev[i]) ?? 1) < 0.5);
  const out = [];
  for (let a = 0; a < moved.length; a++)
    for (let b = a + 1; b < moved.length; b++)
      if ((share(next[moved[a]], prev[moved[b]]) ?? 0) >= 0.9 && (share(next[moved[b]], prev[moved[a]]) ?? 0) >= 0.9) out.push([moved[a], moved[b]]);
  return out;
}

/** The share of figures that are the ones we had, each under the next year (1) or the year before (-1). Honest updates stay below 0.25. */
function late(prev, next, by) {
  const hits = Object.entries(next).flatMap(([i, s]) => {
    const m = new Map(prev[i] ?? []);
    return s.filter(([y]) => m.has(y) && m.has(y - by) && m.get(y) !== m.get(y - by)).map(([y, x]) => x === m.get(y - by));
  });
  return hits.length >= 20 ? hits.filter(Boolean).length / hits.length : 0;
}

/** Groups of countries with exactly the same figures in every year. Short and flat series can agree by chance and do not count. */
function twins(series) {
  const by = new Map();
  for (const [i, s] of Object.entries(series ?? {})) if (new Set(s.map(([, x]) => x)).size >= 5) { const k = JSON.stringify(s); by.set(k, [...(by.get(k) ?? []), i]); }
  return [...by.values()].filter((l) => l.length > 1);
}

/**
 * Compare two versions of one set of country series, [[year, figure], …] by country.
 *   people  population by country, [[year, people], …], to spot a count larger than the country
 *   name    turns a country code into a name for the messages
 */
export function compareSeries(prev, next, { unit = '', key = '', kind = 'estimate', people = null, name = same } = {}) {
  const v = verdict();
  const now = values(next);
  const before = new Map(values(prev));
  if (!now.length) v.refuse('it came back empty');
  const lim = limits(prev, { unit, key, kind });
  const where = (k) => k.replace(/^([^|]*)\|/, (_, i) => `${name(i)} `);

  // 1. Figures that cannot exist, whatever happened in the country.
  const [lo, hi] = lim.possible;
  const impossible = now.filter(([, x]) => !Number.isFinite(x) || x < lo - 1e-9 || x > hi + 0.05);
  if (impossible.length) v.refuse(`${n(impossible.length)} impossible ${impossible.length === 1 ? 'figure' : 'figures'} (${impossible.slice(0, 2).map(([k, x]) => `${where(k)}: ${x}`).join(', ')})`);
  const thisYear = new Date().getUTCFullYear();
  const wrongYear = now.filter(([k]) => { const y = Number(k.split('|')[1]); return !Number.isInteger(y) || y > thisYear || y < 1900; });
  if (wrongYear.length) v.refuse(`${n(wrongYear.length)} ${wrongYear.length === 1 ? 'figure carries' : 'figures carry'} a year that cannot be right (${where(wrongYear[0][0])})`);
  const twice = Object.entries(next ?? {}).filter(([, s]) => s.some(([y], j) => j && y <= s[j - 1][0]));
  if (twice.length) v.refuse(`the same year appears twice (${list(twice.map(([i]) => name(i)))})`);
  if (!before.size || !now.length) return v.result();

  // 2. Countries and figures that were there before.
  const nowMap = new Map(now);
  const had = Object.keys(prev).filter((i) => prev[i]?.length);
  const lost = had.filter((i) => !next[i]?.length);
  if (lost.length) {
    const why = lost.length === 1 ? `${name(lost[0])} disappeared` : `${lost.length} countries disappeared (${list(lost.map(name))})`;
    // Half of the countries missing is a broken file. A few can be a real change of who is counted.
    (lost.length > max(5, had.length * 0.12) ? v.ask : v.wait)(why);
  }
  const kept = [...before].filter(([k]) => !lost.includes(k.split('|')[0]));
  const missing = kept.filter(([k]) => !nowMap.has(k)).length;
  if (missing > max(10, before.size * 0.05)) v.wait(`${n(missing)} of ${n(before.size)} figures disappeared`);
  const newest = (m) => max(...[...m.keys()].map((k) => Number(k.split('|')[1])));
  const [yearNow, yearBefore] = [newest(nowMap), newest(before)];
  const back = had.filter((i) => next[i]?.length && next[i].at(-1)[0] < prev[i].at(-1)[0]);
  if (yearNow < yearBefore) v.ask(`the newest year went back from ${yearBefore} to ${yearNow}`);
  else if (back.length >= 3) v.wait(`${back.length} countries lost their newest figure (${list(back.map(name))})`);

  // 3. Figures we had published already. A wrong unit or a wrong breakdown moves everything at once.
  const moves = kept.filter(([k, x]) => nowMap.has(k) && x > 0).map(([k, x]) => abs(nowMap.get(k) - x) / x);
  if (moves.length >= 20) {
    if (mid(moves) > 0.25) v.ask(`half of all past figures moved by more than ${pct(mid(moves))}`);
    const far = moves.filter((m) => m > 0.5).length / moves.length;
    if (far > 0.25) v.ask(`${pct(far)} of past figures moved by more than half`);
    else if (far > 0.1) v.wait(`${pct(far)} of past figures moved by more than half`);
  }
  const swapped = exchanged(prev, next);
  if (swapped.length) v.ask(`the figures of ${list(swapped.map(([a, b]) => `${name(a)} and ${name(b)}`), 3)} changed places`);
  for (const [by, where] of [[1, 'the next year'], [-1, 'the year before']]) {
    const share = late(prev, next, by);
    if (share > 0.6) v.ask(`${pct(share)} of the figures are the ones we had, now under ${where}`);
  }
  const old = new Set(twins(prev).map(String));
  const alike = twins(next).filter((t) => !old.has(String(t)));
  if (alike.length) v[alike.length > 3 ? 'ask' : 'wait'](`${list(alike.map((t) => `${name(t[0])} with ${list(t.slice(1).map(name))}`), 3)} now share the same figures in every year`);
  const rewritten = had.filter((i) => {
    const m = new Map(next[i] ?? []);
    const r = prev[i].filter(([y, x]) => x > 0 && m.get(y) > 0 && max(x, m.get(y)) >= lim.least).map(([y, x]) => abs(ln(m.get(y) / x)));
    return r.length >= 5 && mid(r) > ln(3);
  });
  if (rewritten.length && !swapped.length) v.wait(`the whole past of ${list(rewritten.map(name))} moved by more than three times`);

  // 4. The newest figure of each country against the last one we published for it.
  const step = had.flatMap((i) => {
    const a = prev[i].at(-1), b = next[i]?.at(-1);
    return b && b[0] >= a[0] && a[1] > 0 ? [{ i, gap: b[0] - a[0], a: a[1], b: b[1] }] : [];
  });
  const moved = step.filter((s) => s.b > 0);
  if (moved.length >= 10) {
    const r = exp(mid(moved.map((s) => ln(s.b / s.a))));
    const room = lim.middle(mid(moved.map((s) => s.gap)));
    if (r > room || r < 1 / room) v.ask(`the middle country's newest figure is ${times(r)} the last one we published, and for this measure we expect ${r > 1 ? `at most ${times(room)}` : `at least ${pct(1 / room)}`}`);
  }
  const leaps = moved.filter((s) => tooFar(prev[s.i], s.b, lim));
  if (leaps.length) {
    const why = `${leaps.length === 1 ? 'the newest figure of one country' : `the newest figures of ${leaps.length} countries`} moved much further than before (${list(leaps.sort((x, y) => abs(ln(y.b / y.a)) - abs(ln(x.b / x.a))).map((s) => `${name(s.i)} from ${n(s.a)} to ${n(s.b)}`), 3)})`;
    (leaps.length >= 10 && leaps.length > moved.length / 4 ? v.ask : v.wait)(why);
  }
  const crowd = moved.filter((s) => max(s.a, s.b) >= lim.least && abs(ln(s.b / s.a)) > ln(lim.crowd));
  if (crowd.length >= 5 && crowd.length > moved.length / 10 && crowd.length > leaps.length) v.wait(`${crowd.length} of ${moved.length} countries moved at once by more than ${times(lim.crowd)}, which is rare for this measure (${list(crowd.sort((x, y) => abs(ln(y.b / y.a)) - abs(ln(x.b / x.a))).map((s) => `${name(s.i)} from ${n(s.a)} to ${n(s.b)}`), 2)})`);
  const nought = step.filter((s) => s.b === 0);
  if (step.length >= 10 && nought.length / step.length > lim.noughts) (nought.length > step.length / 2 ? v.ask : v.wait)(`the newest figure fell to 0 in ${nought.length} of ${step.length} countries`);

  // 5. A new year that is only the old year again.
  for (const y of [...new Set(now.map(([k]) => Number(k.split('|')[1])))].filter((y) => y > yearBefore)) {
    const pairs = Object.values(next).flatMap((s) => { const j = s.findIndex(([z]) => z === y); return j > 0 && (s[j][1] || s[j - 1][1]) ? [s[j][1] === s[j - 1][1]] : []; });
    const share = pairs.filter(Boolean).length / (pairs.length || 1);
    if (pairs.length >= 10 && share > lim.repeats) v.ask(`the figures for ${y} are the same as the year before in ${pct(share)} of countries`);
  }

  // 6. A count of people that has become larger than the country. Where the newest figure was larger already, the next one is no news.
  if (people && isCount(unit)) {
    const over = (k, x) => x > peopleIn(people, ...k.split('|'));
    const was = new Set(had.filter((i) => over(`${i}|${prev[i].at(-1)[0]}`, prev[i].at(-1)[1])));
    const fresh = new Set(now.filter(([k, x]) => over(k, x) && !(before.has(k) ? over(k, before.get(k)) : was.has(k.split('|')[0]))).map(([k]) => k.split('|')[0]));
    if (fresh.size) v.wait(`the count for ${list([...fresh].map(name))} is larger than the population`);
  }
  return v.result();
}

/** Population of a country in a year, or in the nearest year we have. */
export function peopleIn(people, iso, year) {
  const s = people?.[iso];
  if (!s?.length) return Infinity;
  return s.reduce((best, p) => (abs(p[0] - year) < abs(best[0] - year) ? p : best))[1];
}

/** Counts of people that are larger than the whole country, newest year first. */
export function abovePopulation(series, people) {
  return values(series).map(([k, x]) => { const [iso, y] = k.split('|'); return { iso, year: Number(y), value: x, people: peopleIn(people, iso, Number(y)) }; })
    .filter((r) => r.value > r.people).sort((a, b) => b.year - a.year || b.value / b.people - a.value / a.people);
}

// ------------------------------------------------------------------ One WHO indicator

/** The figure for both sexes is an average of women and men, so it lies between them. WHO's own rounding moves it by 0.2 at most. */
const between = (b, f, m) => { const room = max(0.3, abs(b) * 0.02); return b >= min(f, m) - room && b <= max(f, m) + room; };

/**
 * What is odd about one copy by itself, without a second one beside it. `at` gives the figures it is about, so that a
 * case we have already is not news again: it is on the site because a person looked at it and accepted it.
 */
function oddities({ series, bySex, range, outside = [] }) {
  const get = (x) => new Map(values(x));
  const out = [];
  const say = (id, why, at = {}) => out.push({ id, why, at });
  const b = get(series);
  if (outside.length) say('outside', (l, name) => `${n(l.length)} ${l.length === 1 ? 'figure lies' : 'figures lie'} outside WHO's own range (${list(l.map((k) => k.replace(/^\S+/, name)), 3)})`, Object.fromEntries(outside.map((k) => [k, b.get(k.replace(' ', '|')) ?? null])));
  // One end of WHO's range sent in place of the figure. In honest data at most one figure in eight stands on an end.
  const ends = Object.entries(range ?? {}).flatMap(([i, r]) => { const m = new Map(series[i]); return r.filter(([y, lo, hi]) => m.has(y) && hi > lo).map(([y, lo, hi]) => ({ lower: m.get(y) === lo, upper: m.get(y) === hi })); });
  for (const which of ['lower', 'upper']) {
    const share = ends.filter((e) => e[which]).length / (ends.length || 1);
    if (ends.length >= 20 && share > 0.5) say(which, () => `${pct(share)} of the figures are the ${which} end of WHO's own range`);
  }
  if (!bySex) return out;
  const [f, m] = [get(bySex.F), get(bySex.M)];
  const all = [...b].filter(([k]) => f.has(k) && m.has(k));
  const apart = all.filter(([k, x]) => !between(x, f.get(k), m.get(k)));
  if (apart.length) say('apart', (l, name) => `${n(l.length)} ${l.length === 1 ? 'figure' : 'figures'} for everybody ${l.length === 1 ? 'does' : 'do'} not lie between women and men (${list(l.map((k) => `${name(k.split('|')[0])} ${k.split('|')[1]}: ${b.get(k)}`), 3)})`, Object.fromEntries(apart.map(([k, x]) => [k, [x, f.get(k), m.get(k)].join()])));
  // Rows for one sex sent as if they were for everybody.
  const differ = all.filter(([k]) => f.get(k) !== m.get(k));
  for (const [who, s] of [['women', f], ['men', m]]) if (differ.length >= 20 && differ.filter(([k, x]) => x === s.get(k)).length / differ.length > 0.9) say(`only-${who}`, () => `the figures for everybody are the figures for ${who}`);
  const pairs = [...f].filter(([k]) => m.has(k));
  const equal = pairs.filter(([k, x]) => x === m.get(k)).length / (pairs.length || 1);
  if (pairs.length >= 20 && equal > 0.6) say('alike', () => `women and men have the same figure in ${pct(equal)} of cases`);
  return out;
}

/**
 * One WHO measure: the figures for everybody, for women and for men, and WHO's own
 * range around each of them. `next.outside` lists figures that lie outside that range
 * (scripts/lib/parse.mjs); in 48,000 real figures there was not one.
 */
export function compareIndicator(prev, next, { people = null, name = same } = {}) {
  const { unit, key, kind } = next;
  // When we ourselves read a measure from another table, the old copy is no yardstick.
  const old = prev && prev.code === next.code ? prev : null;
  const v = verdict();
  v.add(compareSeries(old?.series, next.series, { unit, key, kind, people, name }));
  if (next.bySex) {
    const { F = {}, M = {} } = next.bySex;
    // What is already said about everybody is not said again about women and about men.
    const plain = (w) => w.replace(/\(.*\)/, '').replace(/[\d.,]+/g, '#');
    const said = new Set([...v.result().refuse, ...v.result().hold].map(plain));
    for (const [who, now, before] of [['women', F, old?.bySex?.F], ['men', M, old?.bySex?.M]]) {
      const s = compareSeries(before, now, { unit, key, kind, name });
      const fresh = (l = []) => l.filter((w) => !said.has(plain(w)));
      v.add({ refuse: fresh(s.refuse), hold: fresh(s.hold), person: fresh(s.person) }, `${who}: `);
    }
    if (old?.bySex) {
      const get = (s) => new Map(values(s));
      const [f, m, f0, m0] = [get(F), get(M), get(old.bySex.F), get(old.bySex.M)];
      const both = [...f].filter(([k]) => m.has(k) && f0.has(k) && m0.has(k) && f0.get(k) !== m0.get(k));
      if (both.length >= 20 && both.filter(([k, x]) => x === m0.get(k) && m.get(k) === f0.get(k)).length / both.length > 0.9) v.ask('the figures for women and men changed places');
    }
  }
  const had = new Map((old ? oddities(old) : []).map((o) => [o.id, o.at]));
  for (const { id, why, at } of oddities(next)) {
    const l = Object.keys(at), fresh = l.filter((k) => had.get(id)?.[k] !== at[k]);
    if (l.length ? fresh.length : !had.has(id)) v.ask(why(fresh, name));
  }
  return v.result();
}
/** What makes one version of an indicator different from another. */
export const versionOf = (ind) => ({ series: ind.series, bySex: ind.bySex ?? null, range: ind.range ?? null, ...(ind.rangeBySex && { rangeBySex: ind.rangeBySex }) });

// ------------------------------------------------------------------ Outbreak notices

const isMissing = (known) => (s) => !known.has(s.url) && !known.has(s.id);
const seenIn = (d) => new Set([...(d?.items ?? []), ...(d?.wider ?? [])].flatMap((s) => [s.url, s.id].filter(Boolean)));

/**
 * Outbreak notices. A new notice is never held back: whatever this says, mergeNotices()
 * publishes it. The list as a whole is doubted when its newest notice is older than the
 * newest one we had, or when more than two notices are gone. One or two can be a withdrawal
 * by WHO: they stay for three days, marked, and then leave.
 */
export function compareNotices(prev, next, now = Date.now()) {
  const v = verdict();
  if (!next.items?.length) v.refuse('no notices about Africa were found');
  if (prev?.items?.length && next.items?.length) {
    // A date in the future is a slip of the pen and must not count as the newest.
    const cap = new Date(now + DAY).toISOString().slice(0, 10);
    const newest = (d) => d.items.map((s) => s.date).filter((d) => d <= cap).sort().at(-1) ?? '';
    // Those that have been marked for three days have had their time and are no reason for new doubts.
    const gone = missingNotices(mergeNotices(prev, next, new Date(now).toISOString().slice(0, 10), { keep: true })).filter((s) => now - Date.parse(s.missing) < MISSING_DAYS * DAY).length;
    if (newest(next) < newest(prev)) (gone > 2 ? v.ask : v.wait)(`the newest notice went back from ${newest(prev)} to ${newest(next)}`);
    else if (gone > 2) v.wait(`${gone} notices that we had are no longer on WHO's list`);
  }
  return v.result();
}
/** What makes one list different from another. */
export const versionOfNotices = (d) => [...(d.items ?? []), ...(d.wider ?? [])].map((s) => [s.url, s.date]).sort();

/**
 * The list we publish: everything WHO sends today, plus notices that were on WHO's list
 * and no longer are. Those carry `missing`, the first day we did not find them, and leave
 * after MISSING_DAYS. With `keep` (the list is doubted) none of them leaves.
 */
export function mergeNotices(prev, next, today, { keep = false } = {}) {
  const known = seenIn(next);
  // A notice about to turn two years old leaves by itself and is not missing.
  const window = new Date(Date.parse(today) - 725 * DAY).toISOString().slice(0, 10);
  const left = (list) => (list ?? []).filter((s) => s.date >= window && isMissing(known)(s))
    .map((s) => ({ ...s, missing: s.missing ?? today }))
    .filter((s) => keep || Date.parse(today) - Date.parse(s.missing) < MISSING_DAYS * DAY);
  const join = (now, before) => [...(now ?? []), ...left(before)].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return { items: join(next.items, prev?.items), wider: join(next.wider, prev?.wider) };
}
/** Notices we still show although WHO's list no longer has them. */
export const missingNotices = (d) => [...(d?.items ?? []), ...(d?.wider ?? [])].filter((s) => s.missing);

// ------------------------------------------------------------------ Rainfall

/** Rainfall: every capital, a full past month, a forecast, and believable amounts. */
export function checkRain(next, cities) {
  const v = verdict();
  if (next.cities.length < cities) v.refuse(`${cities - next.cities.length} ${cities - next.cities.length === 1 ? 'city is' : 'cities are'} missing`);
  const short = next.cities.filter((c) => c.days.length < 30);
  if (short.length) v.refuse(`${short.length} ${short.length === 1 ? 'city has' : 'cities have'} less than 30 days`);
  const all = next.cities.flatMap((c) => c.days.map(([, x]) => x));
  const empty = all.filter((x) => x == null).length;
  if (all.length && empty / all.length > 0.25) v.refuse(`${Math.round((empty / all.length) * 100)}% of days have no figure`);
  if (all.some((x) => x != null && (x < 0 || x > 1500))) v.refuse('an impossible amount of rain');
  return v.result();
}

/** Rain that has already fallen does not change, the days run on without a gap, and capitals differ. */
export function compareRain(prev, next, cities, today) {
  const v = verdict();
  v.add(checkRain(next, cities));
  const days = next.cities.map((c) => c.days.map(([d]) => d));
  const gap = days.some((l) => l.some((d, j) => j && Date.parse(d) - Date.parse(l[j - 1]) !== DAY));
  if (gap) v.refuse('the days do not follow each other');
  if (today && days.some((l) => !l.includes(today))) v.refuse(`today, ${today}, is not among the days`);
  const wet = next.cities.filter((c) => c.days.some(([, x]) => x > 0));
  if (wet.length >= 10 && new Set(wet.map((c) => JSON.stringify(c.days))).size === 1) v.refuse('every capital has the same rain');
  if (prev?.cities?.length) {
    const old = new Map(prev.cities.map((c) => [c.iso3, new Map(c.days)]));
    // Only days that were over when we took the old copy: anything later was a forecast.
    const pairs = next.cities.map((c) => c.days.filter(([d, x]) => d < prev.today && x != null && old.get(c.iso3)?.get(d) != null).map(([d, x]) => [old.get(c.iso3).get(d), x]));
    const sum = (l, k) => l.reduce((t, p) => t + p[k], 0);
    const r = pairs.filter((l) => sum(l, 0) >= 5).map((l) => (sum(l, 1) + 0.01) / sum(l, 0));
    const rainy = pairs.flat().filter(([a, b]) => a > 0.2 || b > 0.2);
    const changed = rainy.filter(([a, b]) => abs(a - b) > 0.2).length / (rainy.length || 1);
    if (r.length >= 10 && (mid(r) > 1.5 || mid(r) < 1 / 1.5)) v.ask(`rain that fell on past days is now ${times(mid(r))} what it was in the middle capital`);
    // In 46 versions kept in December 2026 not one past day changed.
    else if (rainy.length >= 50 && changed > 0.5) v.ask(`${pct(changed)} of past rainy days now have another amount`);
  }
  return v.result();
}
/**
 * What makes one version of the rain different from another. New days come in every day, so
 * only the days that the old copy has as past are looked at. A held version can then repeat itself.
 */
export function versionOfRain(prev, next) {
  if (!prev?.cities?.length) return next.cities;
  const from = new Date(Date.parse(prev.today) - 20 * DAY).toISOString().slice(0, 10);
  return next.cities.map((c) => [c.iso3, c.days.filter(([d]) => d >= from && d < prev.today)]);
}

// ------------------------------------------------------------------ Emergency readiness

/** Readiness scores: 0 to 100, no country may lose its history, and they may not all move at once. */
export function compareReadiness(prev, next, { name = same } = {}) {
  const v = verdict();
  const all = Object.entries(next.countries ?? {});
  if (all.length < 10) v.refuse(`only ${all.length} countries`);
  const bad = all.filter(([, c]) => [...c.total.map(([, x]) => x), ...Object.values(c.caps)].some((x) => x != null && (x < 0 || x > 100)));
  if (bad.length) v.refuse(`${bad.length} countries have a score outside 0 to 100`);
  const totals = (d) => Object.fromEntries(Object.entries(d?.countries ?? {}).map(([i, c]) => [i, c.total]));
  if (prev?.countries) {
    const s = compareSeries(totals(prev), totals(next), { unit: 'average of 15 capacities, 0 to 100', key: 'readiness', kind: 'reported', name });
    v.add({ ...s, refuse: s.refuse.filter((w) => !/impossible/.test(w)) });
    if (prev.latestYear && next.latestYear < prev.latestYear && !s.hold.some((w) => /went back/.test(w))) v.ask(`the newest year went back from ${prev.latestYear} to ${next.latestYear}`);
    // The scores for single capacities, all together.
    const r = all.flatMap(([i, c]) => Object.entries(c.caps).flatMap(([k, x]) => { const was = prev.countries[i]?.caps?.[k]; return was > 0 && x > 0 ? [x / was] : []; }));
    if (r.length >= 50 && (mid(r) > 1.35 || mid(r) < 1 / 1.35)) v.ask(`the middle score for one capacity is ${times(mid(r))} what it was`);
  }
  return v.result();
}

// ------------------------------------------------------------------ Surveys by region

/**
 * One country's survey results. A survey that has been published does not change, so its
 * figures are compared one by one. `units` gives the unit of each measure by its key.
 * When we have changed our own reading rules (`rules`), regions may leave but no figure may change.
 * `mixed` says that a survey seems to have its regions under each other's names (scripts/lib/doubts.mjs).
 */
export function compareSurveys(prev, next, { units = {}, rules = true, mixed } = {}) {
  const v = verdict();
  if (mixed) v.ask(mixed);
  const rows = (c) => Object.entries(c?.measures ?? {}).flatMap(([k, l]) => l.flatMap((s) => s.rows.map((r) => ({ k, s: s.survey, name: r[0], x: r[1], lo: r[3], hi: r[4] }))));
  const now = rows(next);
  if (!now.length) v.refuse('its surveys came back empty');
  const bad = now.filter((r) => { const [lo, hi] = possible({ key: r.k, unit: units[r.k] ?? '' }); return !Number.isFinite(r.x) || r.x < lo || r.x > hi + 0.05; });
  if (bad.length) v.refuse(`${n(bad.length)} impossible ${bad.length === 1 ? 'figure' : 'figures'} (${bad[0].name}: ${bad[0].x})`);
  const out = now.filter((r) => r.lo != null && r.hi != null && (r.x < r.lo - 0.15 || r.x > r.hi + 0.15));
  if (out.length) v.ask(`${n(out.length)} ${out.length === 1 ? 'figure lies' : 'figures lie'} outside the survey's own range (${out[0].name}: ${out[0].x})`);
  if (!prev?.measures || !now.length) return v.result();
  const lost = Object.keys(prev.measures).filter((k) => !next.measures?.[k]?.length);
  if (lost.length) v[lost.length > Object.keys(prev.measures).length / 2 ? 'ask' : 'wait'](`${lost.length} of ${Object.keys(prev.measures).length} survey measures disappeared`);
  // A new survey pushes the oldest of three off the list. Any other survey that goes is a loss.
  const gone = new Set();
  for (const [k, l] of Object.entries(prev.measures)) {
    const has = next.measures?.[k];
    if (!has?.length) continue;
    const year = (c, id) => c.surveys?.[id]?.year ?? 0;
    const oldest = min(...has.map((s) => year(next, s.survey)));
    for (const s of l) if (!has.some((x) => x.survey === s.survey) && (has.length < 3 || year(prev, s.survey) > oldest)) gone.add(s.survey);
  }
  if (gone.size) v.wait(`${gone.size === 1 ? 'a survey' : `${gone.size} surveys`} disappeared (${list([...gone].map((id) => prev.surveys?.[id]?.label ?? id))})`);
  const nowBy = new Map(now.map((r) => [`${r.k}|${r.s}|${r.name}`, r.x]));
  const published = new Set(now.map((r) => `${r.k}|${r.s}`));
  const was = rows(prev).filter((r) => published.has(`${r.k}|${r.s}`));
  const pairs = was.filter((r) => nowBy.has(`${r.k}|${r.s}|${r.name}`)).map((r) => [r.x, nowBy.get(`${r.k}|${r.s}|${r.name}`), r.name]);
  const changed = pairs.filter(([a, b]) => abs(a - b) > 0.05).length;
  const ratio = pairs.filter(([a, b]) => a > 0 && b > 0).map(([a, b]) => b / a);
  if (ratio.length >= 10 && (mid(ratio) > 1.35 || mid(ratio) < 1 / 1.35)) v.ask(`the middle figure of surveys already published is ${times(mid(ratio))} what it was`);
  else if (changed > max(3, pairs.length * 0.05)) v.wait(`${n(changed)} of ${n(pairs.length)} figures of surveys already published changed`);
  const leap = pairs.filter(([a, b]) => abs(a - b) > 5 && min(a, b) < max(a, b) / 3);
  if (leap.length) v.wait(`a figure of a survey already published became three times higher or lower (${list(leap.map(([a, b, who]) => `${who} from ${a} to ${b}`), 2)})`);
  // A new survey against the one before it: the middle region of each measure, and then the middle measure. In 86 of 90 real surveys this moved by less than half.
  for (const id of Object.keys(next.surveys ?? {}).filter((id) => !prev.surveys?.[id])) {
    const move = Object.values(next.measures ?? {}).flatMap((l) => {
      const j = l.findIndex((s) => s.survey === id);
      const [b, a] = [l[j], l[j + 1]].map((s) => s?.rows.length && j >= 0 ? mid(s.rows.map((r) => r[1])) : 0);
      return a > 0.5 && b > 0 ? [ln(b / a)] : [];
    });
    if (move.length >= 6 && abs(mid(move)) > ln(1.6)) v.wait(`the new survey (${next.surveys[id].label ?? id}) is ${times(exp(mid(move)))} the survey before it in the middle measure`);
  }
  if (rules) {
    // A new list in which a county stands beside its own province.
    const odd = Object.entries(next.odd ?? {}).filter(([id]) => !prev.odd?.[id]);
    if (odd.length) v.ask(`the regions of one survey hold more people than the whole country (${odd.map(([id, share]) => `${next.surveys?.[id]?.label ?? id}: ${share}%`).join(', ')})`);
    // A region that was only given another name keeps its figure.
    const spare = new Map();
    const old = new Set(was.map((r) => `${r.k}|${r.s}|${r.name}`));
    for (const r of now) if (!old.has(`${r.k}|${r.s}|${r.name}`)) { const k = `${r.k}|${r.s}|${r.x}`; spare.set(k, (spare.get(k) ?? 0) + 1); }
    let without = 0;
    for (const r of was) if (!nowBy.has(`${r.k}|${r.s}|${r.name}`)) { const k = `${r.k}|${r.s}|${r.x}`; if (spare.get(k)) spare.set(k, spare.get(k) - 1); else without++; }
    if (without > max(3, was.length * 0.05)) v.wait(`${n(without)} of ${n(was.length)} regional figures disappeared`);
  }
  return v.result();
}

// ------------------------------------------------------------------ The decision

/**
 * Decide what to do with a new version, given what was held before.
 *   held      the record we kept last time: { fingerprint, days: ['2026-12-23', …], reasons, person? }
 *   approved  versions a person has looked at: [{ version, why, no? }], from review-acknowledged.json.
 *             With `no` the person does not accept it, and then it is never let in by waiting.
 */
export function decide({ refuse, hold, person = [] }, next, held, today, approved = []) {
  if (refuse.length) return { action: 'refuse', reasons: refuse };
  if (!hold.length) return { action: 'accept', reasons: [] };
  const print = fingerprint(next);
  const said = approved.find((a) => a.version === print);
  if (said && !said.no) return { action: 'accept', reasons: hold, approved: said.why };
  const days = held?.fingerprint === print ? [...new Set([...held.days, today])] : [today];
  if (days.length >= HOLD_DAYS && !person.length && !said) return { action: 'accept', reasons: hold, afterHold: days.length };
  const record = { fingerprint: print, days, reasons: hold };
  if (person.length || said) record.person = true;
  if (said) record.refused = said.why;
  return { action: 'hold', reasons: hold, held: record };
}

// ------------------------------------------------------------------ What changed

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
