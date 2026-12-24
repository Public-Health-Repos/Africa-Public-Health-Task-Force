/**
 * Plain sentences written from the numbers on each data page, so that every
 * visual comes with its reading. Nothing here is typed by hand: when the data
 * change, the sentences change with them.
 */
import { countries, byIso, ihr, ihrLatest, median, outbreakEvents, everNamed, endedIn, recentEvents, recentNamed, rainfall, rainSummary, signals, africaPopulation, latestMap, type OutbreakEvent } from './data';
import { forecastDays } from './ages';
import { targets, dated, benchmarks, scorecard } from './targets';
import { fmtNum, fmtDate, theName, inSentence, inWords, capital } from './format';
import { running, sayCount } from './counts';
import { bigNumber, oneIn } from './story';
import { extremes } from './judge.ts';
import { sayPeople, spoken } from './spoken.ts';
import { areasAt, areasListed } from './readiness.ts';

const list = (names: string[]) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
const nameOf = (iso: string) => theName(byIso.get(iso)?.name ?? iso);
/** "seven", but "16". A number that starts a sentence or stands before a noun. */
const count = (n: number) => (n === 0 ? 'none' : inWords(n));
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
  const people = africaPopulation();
  return [
    sayPeople(`the ${countries.length} countries of Africa`, bigNumber(people.value), people.year),
    `In the middle African country, a baby born in ${lives.year} could expect to live about ${fmtNum(life, 0)} years.`,
    recent.length
      ? `In the last 120 days WHO has published notices on ${recent.length} outbreak ${recent.length === 1 ? 'event' : 'events'}${named.length ? `, naming ${named.length} ${named.length === 1 ? 'country' : 'countries'}` : ''}. The latest, of ${fmtDate(recent[0].latest.date)}, ${newest(recent).length === 1 ? 'is' : 'are'} about ${list(shortFirst(newest(recent).map((e) => inSentence(e.disease))))}.`
      : 'WHO has published no outbreak notice naming an African country in the last 120 days.',
  ];
}

export function sayScorecard(): string[] {
  const rows = scorecard(countries.map((c) => c.iso3));
  const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((n, r) => n + f(r), 0);
  const rated = sum((r) => r.rated);
  const met = sum((r) => r.met);
  const open = sum((r) => r.cells.filter((c) => c.r.tooClose).length);
  const per = targets.map((t, i) => ({ name: spoken(t.key), met: rows.filter((r) => r.cells[i].r.status === 'met').length }));
  const most = extremes(per, (t) => t.met, 'high');
  const nobody = per.filter((t) => t.met === 0).map((t) => t.name);
  const best = extremes(rows, (r) => r.met, 'high');
  const out = [
    `This page reads every country against ${targets.length} targets. ${capital(count(dated.length))} have a date and ${count(benchmarks.length)} are benchmarks without one.`,
    `${rows.length} countries and ${targets.length} targets make ${fmtNum(rows.length * targets.length)} pairs, and ${fmtNum(rated)} have figures we can rate. ${met} of these are “Target met”, ${oneIn(met / rated)}. Another ${open} are too close to call.`,
    `The target met most often is ${list(most.map((t) => t.name))}, in ${most[0].met} of ${countries.length} countries.${nobody.length ? ` No country we can rate has met ${nobody.length === 1 ? '' : `${count(nobody.length)} of them yet: `}${list(nobody)}${nobody.length === 1 ? ' yet' : ''}.` : ''}`,
  ];
  if (best[0].met > 0) out.push(best.length === 1 ? `${capital(theName(best[0].country.name))} has met the most: ${best[0].met} of the ${best[0].rated} we can rate it on.` : `${capital(list(best.map((r) => theName(r.country.name))))} have met the most: ${best[0].met} each.`);
  return out;
}

/** The African median of each of the 15 areas, on every country's latest scores. */
export const areaMedians = (): { id: string; value: number; n: number }[] =>
  Object.keys(ihr.capacities).map((id) => {
    const vs = Object.values(ihr.countries).map((c) => c.caps[id]).filter((v) => v != null);
    return { id, value: median(vs), n: vs.length };
  });
/** "Five of the 15 areas share the lowest African median, 40: policy and law, …. The highest is surveillance, at 80." */
function sayAreas(scores: { id: string; value: number }[], whose: string): string {
  const low = areasAt(scores, 'low');
  const high = areasAt(scores, 'high');
  const lowest = low.ids.length === 1 ? `The lowest of the ${scores.length} areas is ${areasListed(low.ids)}, with ${whose} of ${fmtNum(low.value)}.` : `${capital(count(low.ids.length))} of the ${scores.length} areas share the lowest ${whose}, ${fmtNum(low.value)}: ${areasListed(low.ids)}.`;
  return `${lowest} The highest ${high.ids.length === 1 ? 'is' : 'are'} ${areasListed(high.ids)}, at ${fmtNum(high.value)}.`;
}
export function sayReadiness(): string[] {
  const all = Object.entries(ihrLatest()).map(([iso, v]) => ({ iso, value: v.value }));
  const lo = extremes(all, (x) => x.value, 'low');
  const hi = extremes(all, (x) => x.value, 'high');
  return [
    `Each government scores its own readiness for a health emergency. In ${ihr.latestYear} the middle African country gave itself ${fmtNum(median(all.map((x) => x.value)))} out of 100.`,
    `Scores run from ${fmtNum(lo[0].value)} in ${list(lo.map((x) => nameOf(x.iso)))} to ${fmtNum(hi[0].value)} in ${list(hi.map((x) => nameOf(x.iso)))}.`,
    sayAreas(areaMedians(), 'median'),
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
    `The most rain forecast for ${forecastDays(rainfall.today)} is in ${ahead.city}, ${ahead.country.name}: ${fmtNum(ahead.next7)} mm.`,
    `Over the last 30 days the most rain is estimated to have fallen in ${behind.city}, ${behind.country.name}: ${fmtNum(behind.past30)} mm.`,
    `${dry} of ${all.length} cities expect less than 5 mm in those seven days.`,
  ];
}
