/**
 * Plain sentences written from the numbers on each data page, so that every
 * visual comes with its reading. Nothing here is typed by hand: when the data
 * change, the sentences change with them.
 */
import { countries, byIso, ihr, ihrLatest, median, outbreakEvents, everNamed, recentEvents, recentNamed, rainSummary, signals, africaPopulation, latestMap, type OutbreakEvent } from './data';
import { targets, dated, benchmarks, scorecard } from './targets';
import { fmtNum, fmtDate, theName, capital, inSentence, inWords } from './format';
import { oneIn } from './story';
import { extremes } from './judge.ts';
import { listed as list, spoken } from './spoken.ts';
import { areaName, areasAt } from './readiness.ts';

/** "seven", but "16". A number that starts a sentence or stands before a noun. */
const count = (n: number) => (n === 0 ? 'none' : inWords(n));
const nameOf = (iso: string) => theName(byIso.get(iso)?.name ?? iso);
/** "Kenya and Nigeria (last on 20 Nov 2026) and Uganda (last on 17 Jul 2026)", or '' when there are none. */
export function earlierText(e: OutbreakEvent): string {
  const byDate = new Map<string, string[]>();
  for (const x of e.earlier) byDate.set(x.last, [...(byDate.get(x.last) ?? []), nameOf(x.iso)]);
  return list([...byDate].map(([d, names]) => `${list(names.sort())} (last on ${fmtDate(d)})`));
}

/** Several notices can come out on one day. These are all the outbreaks with the latest one. */
const newestOf = (events: OutbreakEvent[]) => events.filter((e) => e.latest.date === events[0].latest.date).sort((a, b) => a.disease.length - b.disease.length);
const placeOf = (e: OutbreakEvent) => (e.countries.length ? list(e.countries.map(nameOf)) : 'the WHO African Region');

export function sayContinent(): string[] {
  const life = median(Object.values(latestMap('life_expectancy').values).map((v) => v.value));
  const recent = recentEvents(120);
  const named = recentNamed(120);
  return [
    `Africa is home to about ${fmtNum(africaPopulation() / 1e9, 2)} billion people in ${countries.length} countries.`,
    `In the middle African country, a baby born today can expect to live about ${fmtNum(life, 0)} years if today’s death rates stay as they are.`,
    recent.length
      ? `In the last 120 days WHO has published notices on ${recent.length} outbreak ${recent.length === 1 ? 'event' : 'events'}${named.length ? `, naming ${named.length} ${named.length === 1 ? 'country' : 'countries'}` : ''}. The latest ${newestOf(recent).length === 1 ? 'is' : 'are'} about ${list(newestOf(recent).map((e) => inSentence(e.disease)))}.`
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
  const names = (ids: string[]) => list(ids.map((id) => areaName[id]));
  const lowest = low.ids.length === 1 ? `The lowest of the ${scores.length} areas is ${names(low.ids)}, with ${whose} of ${fmtNum(low.value)}.` : `${capital(count(low.ids.length))} of the ${scores.length} areas share the lowest ${whose}, ${fmtNum(low.value)}: ${names(low.ids)}.`;
  return `${lowest} The highest ${high.ids.length === 1 ? 'is' : 'are'} ${names(high.ids)}, at ${fmtNum(high.value)}.`;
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
    out.push(`WHO has published notices on ${recent.length} outbreak ${recent.length === 1 ? 'event' : 'events'} in Africa in the last 120 days${named.length ? `, naming ${named.length} ${named.length === 1 ? 'country' : 'countries'}` : ''}.`);
    const now = newestOf(recent);
    const day = fmtDate(now[0].latest.date);
    out.push(now.length === 1 ? `The latest notice, of ${day}, is about ${inSentence(now[0].disease)} in ${placeOf(now[0])}.` : `The latest notices are from ${day}. They are about ${list(now.map((e) => `${inSentence(e.disease)} in ${placeOf(e)}`))}.`);
    for (const e of now) {
      const before = earlierText(e);
      if (before) out.push(`Earlier notices about ${now.length === 1 ? 'this outbreak' : `the outbreak of ${inSentence(e.disease)}`} also named ${before}.`);
    }
  } else {
    out.push('WHO has published no outbreak notice naming an African country in the last 120 days.');
  }
  if (top.length && since) out.push(top.length === 1 ? `Since ${fmtDate(since)}, ${top[0]} has been named in more outbreaks than any other country (${most}).` : `Since ${fmtDate(since)}, ${list(top)} have been named in the most outbreaks (${most} each).`);
  return out;
}

export function sayClimate(): string[] {
  const all = rainSummary();
  const ahead = all.slice().sort((a, b) => b.next7 - a.next7)[0];
  const behind = all.slice().sort((a, b) => b.past30 - a.past30)[0];
  const dry = all.filter((c) => c.next7 < 5).length;
  return [
    `The most rain forecast for the coming week is in ${ahead.city}, ${theName(ahead.country.name)}: ${fmtNum(ahead.next7)} mm.`,
    `Over the last 30 days the most rain is estimated to have fallen in ${behind.city}, ${theName(behind.country.name)}: ${fmtNum(behind.past30)} mm.`,
    `${dry} of ${all.length} capital cities expect less than 5 mm in the coming week.`,
  ];
}
