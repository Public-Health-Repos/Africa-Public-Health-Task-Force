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
import { turnedSigns } from './signs.mjs';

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
    /**
     * How far one country's newest figure may move. A country with a wild past gets more room (tooFar). This is as strict as
     * it can be while two in three of the 282 real updates still go through on the same day. A figure at half of what it
     * should be is noticed for about every second country, and one at a tenth for nine in ten.
     */
    single: count ? 8 : p.single == null ? 5 : min(5, max(1.4, exp(2 * p.single))),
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

/**
 * Two countries whose newest figures alone changed places, for the same year. Where two figures lie close together this
 * happens by chance, so they must be a fifth apart. In 282 real updates that was never seen. With a new year it was, six
 * times and by chance, so a figure for a new year is not looked at here.
 */
function exchangedNow(prev, next) {
  const l = Object.keys(prev).flatMap((i) => {
    const [a, b] = [prev[i]?.at(-1), next[i]?.at(-1)];
    return a && b && a[0] === b[0] && a[1] !== b[1] && a[1] > 0 && b[1] > 0 ? [{ i, was: a[1], is: b[1] }] : [];
  });
  return l.flatMap((p, k) => l.slice(k + 1).filter((q) => p.is === q.was && q.is === p.was && abs(ln(p.is / p.was)) > ln(1.2)).map((q) => [p.i, q.i]));
}

/** Which figures are the ones we had, `by` years later (or earlier, below nought): [[figure, whether it is one], …]. */
const shifted = (prev, next, by) => {
  const m = new Map(prev ?? []);
  return (next ?? []).filter(([y]) => m.has(y) && m.has(y - by) && m.get(y) !== m.get(y - by)).map(([y, x]) => [x, x === m.get(y - by)]);
};
const AWAY = [1, -1, 2, -2, 3, -3, 4, -4, 5, -5];
const yearsAway = (by) => `${abs(by) === 1 ? 'one year' : `${abs(by)} years`} ${by > 0 ? 'later' : 'earlier'}`;

/** Everything under another year: how many years, and for which share of the figures. In honest updates the share stays below 0.26. */
const late = (prev, next) => AWAY.map((by) => {
  const hits = Object.keys(next).flatMap((i) => shifted(prev[i], next[i], by));
  return { by, share: hits.length >= 20 ? hits.filter(([, hit]) => hit).length / hits.length : 0 };
}).sort((a, b) => b.share - a.share)[0];

/** The same for one country by itself. With fewer than ten different figures it happens in honest updates too. */
const lateAlone = (prev, next) => Object.keys(next).flatMap((i) => {
  const by = AWAY.find((k) => {
    const hits = shifted(prev[i], next[i], k);
    return new Set(hits.map(([x]) => x)).size >= 10 && hits.filter(([, hit]) => hit).length / hits.length > 0.95;
  });
  return by ? [[i, by]] : [];
});

/** Groups of countries with exactly the same figures in every year. Short and flat series can agree by chance and do not count. */
function twins(series) {
  const by = new Map();
  for (const [i, s] of Object.entries(series ?? {})) if (new Set(s.map(([, x]) => x)).size >= 5) { const k = JSON.stringify(s); by.set(k, [...(by.get(k) ?? []), i]); }
  // In the order of the alphabet: a source may send the same countries in another order any day.
  return [...by.values()].filter((l) => l.length > 1).map((l) => l.sort());
}

/**
 * Compare two versions of one set of country series, [[year, figure], …] by country.
 *   people  population by country, [[year, people], …], to spot a count larger than the country
 *   name    turns a country code into a name for the messages
 *   today   the day of the reading: no figure can be about a later year
 */
export function compareSeries(prev, next, { unit = '', key = '', kind = 'estimate', people = null, name = same, today } = {}) {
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
  const thisYear = Number((today ?? new Date().toISOString()).slice(0, 4));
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
  const both = (l) => list(l.map(([a, b]) => `${name(a)} and ${name(b)}`), 3);
  const swapped = exchanged(prev, next);
  if (swapped.length) v.ask(`the figures of ${both(swapped)} changed places`);
  const swappedNow = exchangedNow(prev, next).filter((p) => !swapped.some((q) => String(p) === String(q)));
  if (swappedNow.length) v.wait(`the newest figures of ${both(swappedNow)} changed places`);
  const shift = late(prev, next);
  if (shift.share > 0.6) v.ask(`${pct(shift.share)} of the figures are the ones we had, now dated ${yearsAway(shift.by)}`);
  else {
    const alone = lateAlone(prev, next);
    if (alone.length) v.ask(`the figures of ${list(alone.map(([i, by]) => `${name(i)} are the ones we had for it, now dated ${yearsAway(by)}`), 3)}`);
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
function oddities({ series, bySex, range, outside = [], strange = [] }) {
  const get = (x) => new Map(values(x));
  const out = [];
  const say = (id, why, at = {}) => out.push({ id, why, at });
  const b = get(series);
  if (outside.length) say('outside', (l, name) => `${n(l.length)} ${l.length === 1 ? 'figure lies' : 'figures lie'} outside WHO's own range (${list(l.map((k) => k.replace(/^\S+/, name)), 3)})`, Object.fromEntries(outside.map((k) => [k, b.get(k.replace(' ', '|')) ?? null])));
  // A sign that our pages have no words for, such as "~1000". The number beside it would look exact.
  if (strange.length) say('strange', (l, name) => `WHO prints ${n(l.length)} ${l.length === 1 ? 'figure' : 'figures'} in a way that we cannot read (${list(l.map((k) => k.replace(/^\S+/, name)), 3)})`, Object.fromEntries(strange.map((k) => [k, true])));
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

/** WHO's own ranges around the figures. They may not vanish, and in the middle case they keep their width. */
function compareRanges(was, is, before, now, name) {
  const v = verdict();
  const pairs = Object.entries(was ?? {}).flatMap(([i, l]) => {
    const [r, a, b] = [new Map((is?.[i] ?? []).map(([y, lo, hi]) => [y, hi - lo])), new Map(before?.[i]), new Map(now?.[i])];
    // The width beside the figure itself: when a figure doubles, an honest range doubles with it.
    return l.filter(([y]) => b.has(y)).map(([y, lo, hi]) => ({ i, kept: r.has(y), ratio: r.has(y) && hi > lo && a.get(y) > 0 && b.get(y) > 0 ? r.get(y) / b.get(y) / ((hi - lo) / a.get(y)) : null }));
  });
  if (pairs.length < 20) return v.result();
  const gone = pairs.filter((p) => !p.kept).length;
  const without = [...new Set(pairs.map((p) => p.i))].filter((i) => !pairs.some((p) => p.i === i && p.kept));
  if (gone > pairs.length * 0.3) v.ask(`WHO's range is missing for ${pct(gone / pairs.length)} of the figures that had one`);
  else if (without.length) v.wait(`WHO's range is missing for ${list(without.map(name))}`);
  else if (gone > max(10, pairs.length * 0.05)) v.wait(`WHO's range is missing for ${n(gone)} of ${n(pairs.length)} figures that had one`);
  const ratio = pairs.filter((p) => p.ratio != null).map((p) => p.ratio);
  if (ratio.length >= 20 && (mid(ratio) > 1.5 || mid(ratio) < 1 / 1.5)) v.ask(`WHO's ranges now have ${times(mid(ratio))} the width they had, in the middle case`);
  return v.result();
}

/**
 * WHO's signs for a limit, such as "<100". The number alone looks exact, so a sign may not get lost. When WHO works all its
 * figures out again, some limits do become exact figures: that waits, and is let in when it stays.
 */
function compareSigns(old, next, name) {
  const v = verdict();
  const { had = 0, gone = [] } = turnedSigns(old, next) ?? {};
  if (gone.length > max(10, had * 0.05)) (gone.length > had * 0.3 ? v.ask : v.wait)(`the sign for a limit, such as "<", is gone from ${n(gone.length)} of ${n(had)} numbers, and the numbers are the same (${list([...new Set(gone.map((k) => k.split('|')[0]))].map(name), 3)})`);
  return v.result();
}

/** What WHO writes beside a figure of a country: the year of its last survey, that only smoking was counted, or a warning. */
function compareNotes(old, next, name) {
  const v = verdict();
  const have = (x) => (Array.isArray(x) ? x : Object.keys(x ?? {}));
  for (const [field, what] of [['lastSurvey', 'when the last survey was'], ['smokingOnly', 'that only smoking was counted'], ['caution', 'that the figures need care']]) {
    const had = have(old?.[field]).filter((i) => next.series[i]?.length);
    const lost = had.filter((i) => !have(next[field]).includes(i));
    // A new survey can end a projection, and that is let in when it stays. A warning that is gone is looked at by a person.
    if (lost.length) (field === 'caution' || lost.length > max(2, had.length * 0.12) ? v.ask : v.wait)(`WHO no longer says ${what} in ${list(lost.map(name))}`);
  }
  return v.result();
}

/**
 * One WHO measure: the figures for everybody, for women and for men, and WHO's own
 * range around each of them. `next.outside` lists figures that lie outside that range
 * (scripts/lib/parse.mjs); in 48,000 real figures there was not one.
 */
export function compareIndicator(prev, next, { people = null, name = same, today } = {}) {
  const { unit, key, kind } = next;
  // When we ourselves read a measure from another table, the old copy is no yardstick.
  const old = prev && prev.code === next.code ? prev : null;
  const v = verdict();
  v.add(compareSeries(old?.series, next.series, { unit, key, kind, people, name, today }));
  if (next.bySex) {
    const { F = {}, M = {} } = next.bySex;
    // What is already said about everybody is not said again about women and about men.
    const plain = (w) => w.replace(/\(.*\)/, '').replace(/[\d.,]+/g, '#');
    const said = new Set([...v.result().refuse, ...v.result().hold].map(plain));
    for (const [who, now, before] of [['women', F, old?.bySex?.F], ['men', M, old?.bySex?.M]]) {
      const s = compareSeries(before, now, { unit, key, kind, name, today });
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
  if (old) {
    v.add(compareRanges(old.range, next.range, old.series, next.series, name));
    for (const [who, k] of [['women', 'F'], ['men', 'M']]) if (next.bySex) v.add(compareRanges(old.rangeBySex?.[k], next.rangeBySex?.[k], old.bySex?.[k], next.bySex[k], name), `${who}: `);
    v.add(compareNotes(old, next, name));
    v.add(compareSigns(old, next, name));
  }
  const had = new Map((old ? oddities(old) : []).map((o) => [o.id, o.at]));
  for (const { id, why, at } of oddities(next)) {
    const l = Object.keys(at), fresh = l.filter((k) => had.get(id)?.[k] !== at[k]);
    if (l.length ? fresh.length : !had.has(id)) v.ask(why(fresh, name));
  }
  return v.result();
}
/** What makes one version of an indicator different from another. */
export const versionOf = (ind) => ({
  series: ind.series, bySex: ind.bySex ?? null, range: ind.range ?? null,
  ...Object.fromEntries(['rangeBySex', 'lastSurvey', 'smokingOnly', 'caution', 'signs', 'signsBySex'].filter((k) => Object.keys(ind[k] ?? {}).length).map((k) => [k, ind[k]])),
});

// ------------------------------------------------------------------ Outbreak notices

const allNotices = (d) => [...(d?.items ?? []), ...(d?.wider ?? [])];
const isMissing = (known) => (s) => !known.has(s.url) && !known.has(s.id);
const seenIn = (d) => new Set(allNotices(d).flatMap((s) => [s.url, s.id].filter(Boolean)));

/**
 * The newest day among the notices about Africa. A date in the future is a slip of the pen and does not count: the notice
 * then has the date we show for it, `had`, and one that is new to us has none.
 */
const newestNotice = (d, today, had) => (d?.items ?? []).map((s) => (s.date <= today ? s.date : had?.get(s.url) ?? '')).filter((x) => x <= today).sort().at(-1) ?? '';
const datesOf = (d) => new Map(allNotices(d).map((s) => [s.url, s.date]));
/** Notices we have and WHO's list has not, marked or not. */
const goneFrom = (prev, next, today) => missingNotices(mergeNotices(prev, next, today, { keep: true }));
/** Notices that carry another date than before, by more than three days. WHO corrects one now and then. */
const redated = (prev, next) => {
  const had = datesOf(prev);
  return allNotices(next).filter((s) => had.has(s.url) && abs(Date.parse(s.date) - Date.parse(had.get(s.url))) > 3 * DAY);
};

/**
 * Outbreak notices. A new notice is never held back: whatever this says, mergeNotices()
 * publishes it. The list as a whole is doubted when its newest notice is older than the
 * newest one we had, or when notices are gone. One or two can be a withdrawal by WHO: they
 * stay for three days, marked, and then leave. When one in ten is gone, the list was cut
 * short, and all of them stay until a person has looked.
 */
export function compareNotices(prev, next, now = Date.now()) {
  const v = verdict();
  const today = new Date(now).toISOString().slice(0, 10);
  if (!next.items?.length) v.refuse('no notices about Africa were found');
  if (prev?.items?.length && next.items?.length) {
    const many = max(5, allNotices(prev).length * 0.1);
    const gone = goneFrom(prev, next, today);
    const [before, after] = [newestNotice(prev, today), newestNotice(next, today, datesOf(prev))];
    // Those that have been marked for three days have had their time and are no reason for new doubts.
    const lately = gone.filter((s) => now - Date.parse(s.missing) < MISSING_DAYS * DAY).length;
    if (after < before) (gone.length > 2 ? v.ask : v.wait)(`the newest notice went back from ${before} to ${after}`);
    else if (gone.length > many) v.ask(`${gone.length} notices that we had are no longer on WHO's list`);
    else if (lately > 2) v.wait(`${lately} notices that we had are no longer on WHO's list`);
    const moved = redated(prev, next).length;
    if (moved > many) v.ask(`${moved} notices that we had now carry another date`);
  }
  return v.result();
}
/**
 * What makes one doubt about the list different from another: which notices are gone, which carry another date, and
 * how far the list went back. New notices come in every week and are no part of it.
 */
export function versionOfNotices(prev, next, today) {
  const after = newestNotice(next, today, datesOf(prev));
  return {
    gone: goneFrom(prev, next, today).map((s) => s.url).sort(),
    dates: redated(prev, next).map((s) => [s.url, s.date]).sort(),
    back: after < newestNotice(prev, today) ? after : null,
  };
}

/**
 * The list we publish: everything WHO sends today, plus notices that were on WHO's list
 * and no longer are. Those carry `missing`, the first day we did not find them, and leave
 * after MISSING_DAYS. With `keep` (the list is doubted) none of them leaves, and those we
 * had keep their date. No notice comes from the future: a slip in the year would put an
 * old one on top of the board. It gets the date we had for it, or today's.
 */
export function mergeNotices(prev, next, today, { keep = false } = {}) {
  const known = seenIn(next);
  const had = datesOf(prev);
  const dated = (s) => {
    const before = had.get(s.url);
    if (s.date <= today && !(keep && before)) return s;
    return { ...s, date: before && before <= today ? before : s.date <= today ? s.date : today };
  };
  // A notice about to turn two years old leaves by itself and is not missing.
  const window = new Date(Date.parse(today) - 725 * DAY).toISOString().slice(0, 10);
  const left = (list) => (list ?? []).filter((s) => s.date >= window && isMissing(known)(s))
    .map((s) => ({ ...s, missing: s.missing ?? today }))
    .filter((s) => keep || Date.parse(today) - Date.parse(s.missing) < MISSING_DAYS * DAY);
  const join = (now, before) => [...(now ?? []).map(dated), ...left(before)].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return { items: join(next.items, prev?.items), wider: join(next.wider, prev?.wider) };
}
/** Notices we still show although WHO's list no longer has them. */
export const missingNotices = (d) => allNotices(d).filter((s) => s.missing);

// ------------------------------------------------------------------ Rainfall

/** Rainfall: every city, a full past month, a forecast, and believable amounts. */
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

/**
 * Rain that has already fallen does not change, the days run on without a gap, cities differ, and somewhere in Africa it
 * will rain in the coming week. `held` is what we wrote down when the last version was kept back.
 */
export function compareRain(prev, next, cities, today, held) {
  const v = verdict();
  v.add(checkRain(next, cities));
  const days = next.cities.map((c) => c.days.map(([d]) => d));
  const gap = days.some((l) => l.some((d, j) => j && Date.parse(d) - Date.parse(l[j - 1]) !== DAY));
  if (gap) v.refuse('the days do not follow each other');
  if (today && days.some((l) => !l.includes(today))) v.refuse(`today, ${today}, is not among the days`);
  const wet = next.cities.filter((c) => c.days.some(([, x]) => x > 0));
  if (wet.length >= 10 && new Set(wet.map((c) => JSON.stringify(c.days))).size === 1) v.refuse('every city has the same rain');
  const from = today ?? next.today;
  if (from && !next.cities.some((c) => c.days.some(([d, x]) => d >= from && x > 0))) v.refuse('no rain in any city for all of the coming days');
  // The days ahead against the days that are over, all cities together. This needs no older copy, so a wrong forecast cannot
  // let itself in once ours has grown too old. In 52 versions of December 2026 a day ahead had 0.80 to 1.31 times the rain of a past one.
  const perDay = (mine) => { const l = next.cities.flatMap((c) => c.days.filter(([d, x]) => x != null && mine(d)).map(([, x]) => x)); return l.length >= 100 ? l.reduce((t, x) => t + x, 0) / l.length : 0; };
  const [over, ahead] = from ? [perDay((d) => d < from), perDay((d) => d >= from)] : [0, 0];
  if (over >= 0.5 && ahead && (ahead > over * 3 || ahead < over / 3)) v.ask(`an average day ahead has ${times(ahead / over)} the rain of an average day in the past month, all cities together`);
  if (prev?.cities?.length) {
    const old = new Map(prev.cities.map((c) => [c.iso3, new Map(c.days)]));
    // The forecast for the same days, all cities together. In December 2026 a newer one gave 0.66 to 1.49 times the older, even six days on.
    const again = from ? next.cities.flatMap((c) => c.days.filter(([d, x]) => d >= from && d >= prev.today && x != null && old.get(c.iso3)?.get(d) != null).map(([d, x]) => [old.get(c.iso3).get(d), x])) : [];
    const [before, now] = [0, 1].map((k) => again.reduce((t, p) => t + p[k], 0));
    if (before >= 50 && (now > before * 2.5 || now < before / 2.5)) v.ask(`the rain forecast for the same days is now ${times(now / before)} what it was, all cities together`);
    // Only days that were over when we took the old copy: anything later was a forecast.
    const pairs = next.cities.map((c) => c.days.filter(([d, x]) => d < prev.today && x != null && old.get(c.iso3)?.get(d) != null).map(([d, x]) => [old.get(c.iso3).get(d), x]));
    const sum = (l, k) => l.reduce((t, p) => t + p[k], 0);
    const r = pairs.filter((l) => sum(l, 0) >= 5).map((l) => (sum(l, 1) + 0.01) / sum(l, 0));
    const rainy = pairs.flat().filter(([a, b]) => a > 0.2 || b > 0.2);
    const changed = rainy.filter(([a, b]) => abs(a - b) > 0.2).length / (rainy.length || 1);
    if (r.length >= 10 && (mid(r) > 1.5 || mid(r) < 1 / 1.5)) v.ask(`rain that fell on past days is now ${times(mid(r))} what it was in the middle city`);
    // In 52 versions kept in December 2026 not one of 81,486 past days changed.
    else if (rainy.length >= 50 && changed > 0.5) v.ask(`${pct(changed)} of past rainy days now have another amount`);
    // As our copy grows older, fewer and fewer past days are in both, and after a month none is. Too few rainy ones cannot
    // settle a doubt that a person was asked about.
    else if (held?.person && r.length < 10 && rainy.length < 50) for (const why of held.reasons) v.ask(why);
  }
  return v.result();
}
/**
 * What makes one version of the rain different from another. New days come in every day and old ones
 * leave, so only five days are looked at, the last ones that the old copy has as past. A held version can
 * then repeat itself for more than three weeks.
 */
export function versionOfRain(prev, next) {
  if (!prev?.cities?.length) return next.cities;
  const from = new Date(Date.parse(prev.today) - 5 * DAY).toISOString().slice(0, 10);
  return next.cities.map((c) => [c.iso3, c.days.filter(([d]) => d >= from && d < prev.today)]);
}

// ------------------------------------------------------------------ Emergency readiness

/** Readiness scores: 0 to 100, no country may lose its history, and they may not all move at once. */
export function compareReadiness(prev, next, { name = same, today } = {}) {
  const v = verdict();
  const all = Object.entries(next.countries ?? {});
  if (all.length < 10) v.refuse(`only ${all.length} countries`);
  const bad = all.filter(([, c]) => [...c.total.map(([, x]) => x), ...Object.values(c.caps)].some((x) => x != null && (x < 0 || x > 100)));
  if (bad.length) v.refuse(`${bad.length} ${bad.length === 1 ? 'country has' : 'countries have'} a score outside 0 to 100`);
  const totals = (d) => Object.fromEntries(Object.entries(d?.countries ?? {}).map(([i, c]) => [i, c.total]));
  if (prev?.countries) {
    const s = compareSeries(totals(prev), totals(next), { unit: 'average of 15 capacities, 0 to 100', key: 'readiness', kind: 'reported', name, today });
    v.add({ ...s, refuse: s.refuse.filter((w) => !/impossible/.test(w)) });
    if (prev.latestYear && next.latestYear < prev.latestYear && !s.hold.some((w) => /went back/.test(w))) v.ask(`the newest year went back from ${prev.latestYear} to ${next.latestYear}`);
    // The scores for single capacities, all together.
    const r = all.flatMap(([i, c]) => Object.entries(c.caps).flatMap(([k, x]) => { const was = prev.countries[i]?.caps?.[k]; return was > 0 && x > 0 ? [x / was] : []; }));
    if (r.length >= 50 && (mid(r) > 1.35 || mid(r) < 1 / 1.35)) v.ask(`the middle score for one capacity is ${times(mid(r))} what it was`);
    // And one by one. In four real updates (2022 to 2025) no capacity moved by more than 4.5 points in the average country, and
    // at most 37% of countries had, for one capacity, the score they had before for another.
    const caps = [...new Set(all.flatMap(([, c]) => Object.keys(c.caps)))];
    const both = all.filter(([i]) => prev.countries[i]).map(([i, c]) => [prev.countries[i].caps, c.caps]);
    const called = (k) => next.capacities?.[k] ?? k;
    const far = caps.flatMap((k) => {
      const d = both.filter(([a, b]) => a[k] != null && b[k] != null).map(([a, b]) => b[k] - a[k]);
      const m = d.reduce((t, x) => t + x, 0) / (d.length || 1);
      return d.length >= 20 && abs(m) > 9 ? [`${called(k)} by ${Math.round(abs(m))} points`] : [];
    });
    const taken = caps.flatMap((k) => caps.filter((o) => {
      const d = both.filter(([a, b]) => a[k] != null && a[o] != null && b[k] != null && a[k] !== a[o]);
      return o !== k && d.length >= 15 && d.filter(([a, b]) => b[k] === a[o]).length / d.length > 0.6;
    }).map((o) => `${called(k)} has the scores that ${called(o)} had`));
    if (taken.length) v.ask(`${list(taken, 2)}`);
    else if (far.length) v.ask(`the average country moved in ${list(far, 3)}`);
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
  const rows = (c) => Object.entries(c?.measures ?? {}).flatMap(([k, l]) => l.flatMap((s) => [
    ...s.rows.map((r) => ({ k, s: s.survey, name: r[0], x: r[1], lo: r[3], hi: r[4] })),
    ...(s.whole ? [{ k, s: s.survey, name: 'the whole country', x: s.whole[0], lo: s.whole[1], hi: s.whole[2] }] : []),
  ]));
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
    // The furthest of the 90 was 2.15 times (Burundi 2010). Beyond three times it is the unit, and the source will repeat it tomorrow.
    if (move.length >= 6 && abs(mid(move)) > ln(1.6)) v[abs(mid(move)) > ln(3) ? 'ask' : 'wait'](`the new survey (${next.surveys[id].label ?? id}) is ${times(exp(mid(move)))} the survey before it in the middle measure`);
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
  // The days go on when the doubt is the same, word for word, although some other figure has moved since. Otherwise a source
  // that corrects something every other day would keep a version waiting for ever.
  const again = held && (held.fingerprint === print || String(held.reasons) === String(hold));
  const days = again ? [...new Set([...held.days, today])] : [today];
  if (days.length >= HOLD_DAYS && !person.length && !said) return { action: 'accept', reasons: hold, afterHold: days.length };
  const record = { fingerprint: print, days, reasons: hold };
  if (person.length || said) record.person = true;
  if (said) record.refused = said.why;
  return { action: 'hold', reasons: hold, held: record };
}

// ------------------------------------------------------------------ What changed

/** The most decimals that any number in a list has. */
const decimalsIn = (list) => { let most = 0; for (const [, v] of list) for (const x of [v].flat()) most = max(most, (String(x).split('.')[1] ?? '').length); return most; };
/**
 * Are two figures the same? 14.55 that has become 14.546162 is: it only has more digits now, and nobody revised it. Until
 * 24 December 2026 we cut the figures of WHO and the World Bank short ourselves, and a publisher may do so too. Nor is a
 * figure revised when only its tenth digit is another one: that comes from the publisher's computer.
 */
function sameness(prev, next) {
  const had = decimalsIn(prev), more = decimalsIn(next) > had;
  const one = (x, y) => x === y || Math.abs(x - y) <= 1e-9 * Math.abs(y) || (more && typeof y === 'number' && (x === Math.round(y * 10 ** had) / 10 ** had || x === Number(y.toFixed(had))));
  return (x, y) => (Array.isArray(y) ? y.every((v, i) => one(x[i], v)) : one(x, y));
}
/** Counts of figures added, revised and removed between two sets of series. */
export const diffSeries = (prev, next) => diffEntries(values(prev), values(next));
/** The same for any list of [`ISO3|year|…`, value]. A value is a number, or the two ends of a range. */
export function diffEntries(prev, next) {
  const a = new Map(prev), b = new Map(next), same = sameness(prev, next);
  let added = 0, revised = 0, removed = 0;
  let newest = 0;
  const countries = new Set();
  for (const [k, v] of b) {
    if (!a.has(k)) { added++; newest = Math.max(newest, Number(k.split('|')[1])); countries.add(k.split('|')[0]); }
    else if (!same(a.get(k), v)) { revised++; countries.add(k.split('|')[0]); }
  }
  for (const k of a.keys()) if (!b.has(k)) { removed++; countries.add(k.split('|')[0]); }
  // Nothing before and something now: we have begun to read it. Its publisher may have had it for years.
  return { added, revised, removed, newest, countries: countries.size, ...(a.size === 0 && added ? { first: true } : {}) };
}

/** "3 new figures (to 2025), 40 revised". Empty when nothing changed. */
export const describeParts = (d, one = 'figure', many = `${one}s`) => [
  d.added && `${n(d.added)} new ${d.added === 1 ? one : many}${d.newest ? ` (to ${d.newest})` : ''}`,
  d.revised && `${n(d.revised)} revised`,
  d.removed && `${n(d.removed)} withdrawn`,
].filter(Boolean).join(', ');
/** One plain sentence, or null when nothing changed. */
export function describe(label, d, one = 'figure', many = `${one}s`) {
  const where = `in ${d.countries} ${d.countries === 1 ? 'country' : 'countries'}`;
  if (d.first) return `New on this site: ${label}, ${n(d.added)} ${d.added === 1 ? one : many}${d.newest ? ` (to ${d.newest})` : ''}, ${where}`;
  const parts = describeParts(d, one, many);
  return parts ? `${label}: ${parts}, ${where}` : null;
}
