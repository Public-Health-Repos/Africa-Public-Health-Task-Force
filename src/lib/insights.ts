/**
 * Plain sentences written from the numbers on each data page, so that every
 * visual comes with its reading. Nothing here is typed by hand: when the data
 * change, the sentences change with them.
 */
import { countries, byIso, ihr, ihrLatest, median, outbreakEvents, recentEvents, recentCountries, rainSummary, signals, africaPopulation, latestMap } from './data';
import { targets, scorecard } from './targets';
import { fmtNum, fmtDate } from './format';
import { oneIn } from './story';

const list = (names: string[]) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
const lower = (s: string) => s[0].toLowerCase() + s.slice(1);

export function sayContinent(): string[] {
  const life = median(Object.values(latestMap('life_expectancy').values).map((v) => v.value));
  const recent = recentEvents(120);
  const named = recentCountries(120);
  return [
    `Africa is home to about ${fmtNum(africaPopulation() / 1e9, 2)} billion people in ${countries.length} countries.`,
    `In the typical African country, a baby born today can expect to live about ${fmtNum(life, 0)} years.`,
    recent.length
      ? `In the last 120 days WHO has published notices on ${recent.length} outbreak ${recent.length === 1 ? 'event' : 'events'}${named.length ? `, naming ${named.length} ${named.length === 1 ? 'country' : 'countries'}` : ''}. The latest is ${lower(recent[0].disease)}.`
      : 'WHO has published no outbreak notice naming an African country in the last 120 days.',
  ];
}

export function sayScorecard(): string[] {
  const rows = scorecard(countries.map((c) => c.iso3));
  const pairs = rows.reduce((n, r) => n + r.rated, 0);
  const met = rows.reduce((n, r) => n + r.met, 0);
  const per = targets.map((t, i) => ({ t, met: rows.filter((r) => r.cells[i].r.status === 'met').length }));
  const most = per.slice().sort((a, b) => b.met - a.met)[0];
  const least = per.slice().sort((a, b) => a.met - b.met)[0];
  const best = rows.slice().sort((a, b) => b.met - a.met)[0];
  return [
    `Governments have signed up to ${targets.length} dated health targets. Of the ${fmtNum(pairs)} country-and-target pairs we can rate, ${met} are met: ${oneIn(met / pairs)}.`,
    `The target met by the most countries is ${lower(most.t.short)} (${most.met} of ${countries.length}). The one met by the fewest is ${lower(least.t.short)} (${least.met}).`,
    `${best.country.name} meets the most targets: ${best.met} of the ${best.rated} it can be rated on.`,
  ];
}

export function sayReadiness(): string[] {
  const latest = ihrLatest();
  const ranked = Object.entries(latest).sort((a, b) => a[1].value - b[1].value);
  const med = median(ranked.map(([, v]) => v.value));
  const caps = Object.keys(ihr.capacities).map((id) => ({ name: ihr.capacities[id], v: median(Object.values(ihr.countries).map((c) => c.caps[id]).filter((x) => x != null)) })).sort((a, b) => a.v - b.v);
  const lo = ranked[0], hi = ranked.at(-1)!;
  return [
    `In ${ihr.latestYear}, the typical African government scored its own readiness for a health emergency at ${fmtNum(med)} out of 100.`,
    `Scores run from ${fmtNum(lo[1].value)} in ${byIso.get(lo[0])?.name} to ${fmtNum(hi[1].value)} in ${byIso.get(hi[0])?.name}.`,
    `Across the continent the weakest area is ${lower(caps[0].name)} (median ${fmtNum(caps[0].v)}). The strongest is ${lower(caps.at(-1)!.name)} (median ${fmtNum(caps.at(-1)!.v)}).`,
  ];
}

export function saySignals(): string[] {
  const events = outbreakEvents();
  const recent = recentEvents(120);
  const named = recentCountries(120);
  const count = new Map<string, number>();
  for (const e of events) for (const c of e.countries) count.set(c, (count.get(c) ?? 0) + 1);
  const top = [...count.entries()].sort((a, b) => b[1] - a[1])[0];
  const since = signals.items.at(-1)?.date;
  const out: string[] = [];
  if (recent.length) {
    const e = recent[0];
    const where = e.countries.length ? list(e.countries.map((c) => byIso.get(c)?.name ?? c).slice(0, 4)) : 'the WHO African Region';
    out.push(`WHO has published notices on ${recent.length} outbreak ${recent.length === 1 ? 'event' : 'events'} in Africa in the last 120 days${named.length ? `, naming ${named.length} ${named.length === 1 ? 'country' : 'countries'}` : ''}.`);
    out.push(`The latest is ${lower(e.disease)} in ${where}, published on ${fmtDate(e.latest.date)}.`);
  } else {
    out.push('WHO has published no outbreak notice naming an African country in the last 120 days.');
  }
  if (top && since) out.push(`Since ${fmtDate(since)}, ${byIso.get(top[0])?.name} has been named in more events than any other country (${top[1]}).`);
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
    `${dry} of ${all.length} capital cities expect less than 5 mm this week.`,
  ];
}
