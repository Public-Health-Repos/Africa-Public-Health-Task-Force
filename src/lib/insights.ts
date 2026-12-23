/**
 * Plain sentences written from the numbers on each data page, so that every
 * visual comes with its reading. Nothing here is typed by hand: when the data
 * change, the sentences change with them.
 */
import { countries, byIso, ihr, ihrLatest, median, outbreakEvents, everNamed, endedIn, recentEvents, recentNamed, rainSummary, signals, africaPopulation, latestMap, type OutbreakEvent } from './data';
import { targets, scorecard } from './targets';
import { fmtNum, fmtDate, theName, inSentence, inWords, capital, soften as lower } from './format';
import { running, sayCount } from './counts';
import { oneIn } from './story';

const list = (names: string[]) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
const nameOf = (iso: string) => theName(byIso.get(iso)?.name ?? iso);
/** Countries in the titles of earlier notices only: "Kenya (last on 20 Nov 2026); Nigeria and Uganda (declared over since)", or ''. */
export function earlierText(e: OutbreakEvent): string {
  const done = new Set(endedIn(e).map((x) => x.iso));
  const groups = new Map<string, string[]>();
  for (const x of e.earlier) {
    const how = done.has(x.iso) ? 'declared over since' : `last on ${fmtDate(x.last)}`;
    groups.set(how, [...(groups.get(how) ?? []), nameOf(x.iso)]);
  }
  return [...groups].map(([how, names]) => `${list(names.sort())} (${how})`).join('; ');
}
/** The outbreaks with a notice of the newest day. Often more than one. */
const newest = (events: OutbreakEvent[]) => events.filter((e) => e.latest.date === events[0].latest.date);
/** Long names last. "Ebola disease caused by Bundibugyo virus and yellow fever" sounds like one disease with two causes. */
const shortFirst = (names: string[]) => [...names].sort((a, b) => a.length - b.length);
const whereOf = (e: OutbreakEvent) => (e.countries.length ? list(e.countries.map(nameOf)) : 'the WHO African Region');

export function sayContinent(): string[] {
  const lives = latestMap('life_expectancy'), life = median(Object.values(lives.values).map((v) => v.value));
  const recent = recentEvents(120);
  const named = recentNamed(120);
  return [
    `Africa is home to about ${fmtNum(africaPopulation() / 1e9, 2)} billion people in ${countries.length} countries.`,
    `In the middle African country, a baby born in ${lives.year} could expect to live about ${fmtNum(life, 0)} years.`,
    recent.length
      ? `In the last 120 days WHO has published notices on ${recent.length} outbreak ${recent.length === 1 ? 'event' : 'events'}${named.length ? `, naming ${named.length} ${named.length === 1 ? 'country' : 'countries'}` : ''}. The latest, of ${fmtDate(recent[0].latest.date)}, ${newest(recent).length === 1 ? 'is' : 'are'} about ${list(shortFirst(newest(recent).map((e) => inSentence(e.disease))))}.`
      : 'WHO has published no outbreak notice naming an African country in the last 120 days.',
  ];
}

export function sayScorecard(): string[] {
  const rows = scorecard(countries.map((c) => c.iso3));
  const pairs = rows.reduce((n, r) => n + r.rated, 0);
  const met = rows.reduce((n, r) => n + r.met, 0);
  const per = targets.map((t, i) => ({ t, met: rows.filter((r) => r.cells[i].r.status === 'met').length }));
  const top = Math.max(...per.map((p) => p.met));
  const most = per.filter((p) => p.met === top), none = per.filter((p) => p.met === 0);
  const names = (xs: { t: { short: string } }[]) => list(xs.map((x) => lower(x.t.short)));
  const dated = targets.filter((t) => /\bby 20\d\d\b/.test(t.goal)).length, open = targets.length - dated;
  const best = rows.slice().sort((a, b) => b.met - a.met)[0];
  return [
    `This page reads every country against ${targets.length} health targets. ${capital(inWords(dated))} have a date.${open ? ` The other ${inWords(open)} are levels that WHO or UNAIDS says are needed.` : ''}`,
    `Of the ${fmtNum(pairs)} country-and-target pairs we can rate, ${met} are met: ${oneIn(met / pairs)}.`,
    `The target met by the most countries is ${names(most)}, in ${top} of ${countries.length}.${none.length ? ` No country we can rate has met ${none.length === 1 ? 'the one' : `the ${inWords(none.length)}`} on ${names(none)}.` : ''}`,
    `${best.country.name} meets the most targets: ${best.met} of the ${best.rated} it can be rated on.`,
  ];
}

/** The areas with the lowest and with the highest African median. Several can share a place, and then all of them are named. */
export function readinessAreas() {
  const all = Object.keys(ihr.capacities).map((id) => ({ id, name: ihr.capacities[id], v: median(Object.values(ihr.countries).map((c) => c.caps[id]).filter((x) => x != null)) })).sort((a, b) => a.v - b.v);
  return { all, lowest: all.filter((c) => c.v === all[0].v), highest: all.filter((c) => c.v === all.at(-1)!.v) };
}

export function sayReadiness(): string[] {
  const latest = ihrLatest();
  const ranked = Object.entries(latest).sort((a, b) => a[1].value - b[1].value);
  const med = median(ranked.map(([, v]) => v.value));
  const { all, lowest, highest } = readinessAreas();
  const names = (xs: { name: string }[]) => list(xs.map((x) => lower(x.name)));
  const lo = ranked[0], hi = ranked.at(-1)!;
  return [
    `In ${ihr.latestYear}, the typical African government scored its own readiness for a health emergency at ${fmtNum(med)} out of 100.`,
    `Scores run from ${fmtNum(lo[1].value)} in ${byIso.get(lo[0])?.name} to ${fmtNum(hi[1].value)} in ${byIso.get(hi[0])?.name}.`,
    lowest.length === 1 ? `The weakest of the ${all.length} areas is ${names(lowest)}, with an African median of ${fmtNum(lowest[0].v)}.` : `${capital(inWords(lowest.length))} of the ${all.length} areas share the lowest African median, ${fmtNum(lowest[0].v)}: ${names(lowest)}.`,
    `The highest ${highest.length === 1 ? 'is' : 'are'} ${names(highest)}, at ${fmtNum(highest[0].v)}.`,
  ];
}

export function saySignals(): string[] {
  const events = outbreakEvents();
  const recent = recentEvents(120);
  const named = recentNamed(120);
  const count = new Map<string, number>();
  for (const e of events) for (const c of everNamed(e)) count.set(c, (count.get(c) ?? 0) + 1);
  const most = Math.max(0, ...count.values());
  const top = [...count].filter(([, n]) => n === most).map(([iso]) => nameOf(iso)).sort();
  const since = signals.items.at(-1)?.date;
  const out: string[] = [];
  if (recent.length) {
    const last = newest(recent);
    out.push(`WHO has published notices on ${recent.length} outbreak ${recent.length === 1 ? 'event' : 'events'} in Africa in the last 120 days${named.length ? `, naming ${named.length} ${named.length === 1 ? 'country' : 'countries'}` : ''}.`);
    out.push(`The latest ${last.length === 1 ? 'notice' : 'notices'}, of ${fmtDate(last[0].latest.date)}, ${last.length === 1 ? 'is' : 'are'} about ${list(last.map((e) => `${inSentence(e.disease)} in ${whereOf(e)}`))}.`);
    for (const e of last) {
      const r = running(e);
      if (r) out.push(sayCount(r.counts.at(-1)!, nameOf(r.of), e.disease));
    }
    for (const e of last) if (e.earlier.length) {
      const over = endedIn(e).map((x) => nameOf(x.iso)).sort();
      out.push(`Earlier notices about ${inSentence(e.disease)} also had ${list(e.earlier.map((x) => nameOf(x.iso)).sort())} in the title.${over.length ? ` WHO has since said that it was declared over in ${list(over)}.` : ''}`);
    }
  } else {
    out.push('WHO has published no outbreak notice naming an African country in the last 120 days.');
  }
  if (top.length && since) out.push(top.length === 1 ? `Since ${fmtDate(since)}, WHO has written about more outbreaks in ${top[0]} than in any other country (${most}).` : `Since ${fmtDate(since)}, WHO has written about the most outbreaks in ${list(top)} (${most} each).`);
  return out;
}

export function sayClimate(): string[] {
  const all = rainSummary();
  const ahead = all.slice().sort((a, b) => b.next7 - a.next7)[0];
  const behind = all.slice().sort((a, b) => b.past30 - a.past30)[0];
  const dry = all.filter((c) => c.next7 < 5).length;
  return [
    `The most rain forecast for the coming week is in ${ahead.city}, ${ahead.country.name}: ${fmtNum(ahead.next7)} mm.`,
    `Over the last 30 days the most rain is estimated to have fallen in ${behind.city}, ${behind.country.name}: ${fmtNum(behind.past30)} mm.`,
    `${dry} of ${all.length} cities expect less than 5 mm this week.`,
  ];
}
