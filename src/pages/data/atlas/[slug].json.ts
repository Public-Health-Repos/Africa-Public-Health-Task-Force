import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { countries, indicators, latest, latestMap, rangeOf, notRated, isCount, seriesOf, median, noticesOf, demographics, demo, subnational, areas } from '../../../lib/data';
import { coverageOf } from '../../../lib/coverage';
import { u } from '../../../lib/paths';
import { countryStory, hundreds } from '../../../lib/story';
import { countryLimits, partlyVisited, surveyDoubts } from '../../../lib/limits';
import { verdict } from '../../../lib/judge';
import { limitOf, sayLimit } from '../../../lib/atmost';
import { figure } from '../../../lib/diseasewords';
import { ageUnit } from '../../../lib/adjusted';
import { projectedFrom, projectedShort, smokingOnly } from '../../../lib/projected';
import { OLDEST, pack, resultOf, type About, type Found, type SurveyResults, type SurveyRun } from '../../../lib/survey';
import { areaName, regionName } from '../../../lib/surveywords';

export function getStaticPaths() {
  return countries.map((c) => ({ params: { slug: c.slug }, props: { c } }));
}

/** What the country atlas loads when a visitor opens a country. Built once per deploy. */
const GROUPS: [string, string[]][] = [
  ['Infectious disease', ['malaria_incidence', 'tb_incidence', 'hiv_prevalence', 'art_coverage', 'mcv1', 'dtp3', 'wash_mortality']],
  ['Chronic disease and risks', ['ncd_premature', 'diabetes', 'hypertension', 'hypertension_controlled', 'obesity', 'tobacco', 'alcohol', 'suicide']],
  ['Mothers and children', ['maternal_mortality', 'under5_mortality', 'neonatal_mortality', 'stunting']],
  ['Health system', ['life_expectancy', 'uhc_index', 'doctors', 'health_spending']],
];
const DEMO = ['population', 'pop_growth', 'urban', 'under15', 'over65', 'fertility', 'density', 'gdp_per_head'];
const thin = (s: [number, number][], n = 24) => (s.length <= n ? s : s.filter((_, i) => i % Math.ceil(s.length / n) === 0 || i === s.length - 1));

/** One national figure beside the African median. The rule is the one of the profiles and the explorer (judge.ts). */
function figureOf(key: string, iso: string) {
  const ind = indicators[key];
  const v = latest(key, iso);
  if (!v || !ind) return [];
  const say = (x: number) => figure(x, ind);
  // A figure more than three years older than the newest is shown, but not compared.
  const { values } = latestMap(key);
  // Where WHO writes only a limit, such as "0.1 or less", the ends of the range are limits too.
  const published = rangeOf(key, iso, v.year);
  const range = published && !limitOf(key, published.lo) && !limitOf(key, published.hi) ? published : null;
  const middle = median(Object.values(values).map((x) => x.value));
  const is = !values[iso] || isCount(key) ? null : verdict({ value: v.value, lo: range?.lo, hi: range?.hi }, middle, notRated.has(key) ? 'neutral' : ind.dir === 'better' ? 'high' : 'low');
  const med = `African median (${say(middle)})`;
  // Smoking is only a part of tobacco use, so a low figure is not called better.
  const part = smokingOnly(ind, iso) && is?.is !== 'worse';
  const survey = projectedFrom(ind, iso, v.year);
  const words = part ? 'Smoking only, not compared' : !is ? 'Too old to compare' : is.is === 'better' ? `Better than the ${med}` : is.is === 'worse' ? `Worse than the ${med}` : is.is === 'unrated' ? `African median: ${say(middle)}` : is.by === 'range' ? `Too close to the ${med} to call` : `About the same as the ${med}`;
  return [{ key, label: ind.label, unit: ageUnit(key, ind.unit).replace(/^% /, ''), v: sayLimit(key, v.value, say(v.value)), y: v.year, range: range ? `${say(range.lo)} to ${say(range.hi)}` : undefined, words, tone: part ? '' : is?.is === 'better' ? 'good' : is?.is === 'worse' ? 'bad' : '', reported: ind.kind === 'reported' || undefined, from: survey ? projectedShort(survey) : undefined, s: thin(seriesOf(key, iso)) }];
}

/** Everything surveys found inside a country, worked out by the rules in src/lib/survey.ts, so that the browser only has to show it. */
function surveysOf(iso: string): SurveyResults | null {
  const src = subnational.countries[iso] as unknown as { surveys: SurveyResults['surveys']; measures: Record<string, SurveyRun[]> } & About | undefined;
  if (!src) return null;
  const onMap = new Map((areas[iso]?.areas ?? []).map((a) => [a.id, areaName(a.name)]));
  /** A region has the name it has on the map, so that a reader finds it there. Never a name that another region of the list has already. */
  const named = (all: Found[]) => {
    const own = new Map(all.map((x) => [x.name, regionName(x.name)]));
    const taken = new Set(own.values());
    return new Map(all.map((x) => {
      const map = x.area ? onMap.get(x.area) : undefined;
      return [x.name, map && (map === own.get(x.name) || !taken.has(map)) ? map : own.get(x.name)!];
    }));
  };
  const results: SurveyResults['results'] = {};
  const fit: Record<string, number> = {};
  for (const m of subnational.catalogue) {
    const runs = src.measures[m.key] ?? [];
    // Older surveys are used only to show what has changed since.
    if (!runs.length || src.surveys[runs[0].survey].year < OLDEST) continue;
    const r = resultOf(m, runs, src.surveys, { iso, inside: src.inside, alone: src.alone, partly: partlyVisited(iso) });
    const name = named(r.regions);
    const doubt = surveyDoubts(iso).filter((d) => (!d.measure || d.measure === m.key) && [r.survey, r.before].includes(d.survey)).map((d) => d.says).join(' ');
    results[m.key] = { s: r.survey, b: r.before, y: r.why, ...(doubt && { d: doubt }), r: r.regions.map((x) => pack({ ...x, name: name.get(x.name)!, inside: x.inside && (name.get(x.inside) ?? null) }, m.decimals)) };
    fit[m.key] = r.regions.filter((x) => x.area).length / r.regions.length;
  }
  const keys = Object.keys(results);
  if (!keys.length) return null;
  const used = new Set(Object.values(results).flatMap((r) => [r.s, r.b]));
  return {
    // Open on a measure the map can shade: the first whose newest survey lines up with most of the areas drawn.
    first: keys.find((k) => fit[k] >= 0.6) ?? keys.slice().sort((a, b) => fit[b] - fit[a])[0],
    surveys: Object.fromEntries(Object.entries(src.surveys).filter(([k]) => used.has(k))),
    catalogue: subnational.catalogue.filter((m) => results[m.key]).map(({ key, label, unit, group, dir, decimals }) => ({ key, label, unit, group, dir, decimals })),
    results,
  };
}

export const GET: APIRoute = async ({ props }) => {
  const c = (props as any).c as (typeof countries)[number];
  const iso = c.iso3;

  const figures = GROUPS.map(([group, keys]) => ({ group, items: keys.flatMap((key) => figureOf(key, iso)) })).filter((g) => g.items.length);

  const demog = DEMO.flatMap((key) => {
    const m = demographics.measures[key];
    const v = demo(key, iso);
    if (!m || !v) return [];
    return [{ key, label: m.label, unit: m.unit, d: m.decimals, v: v.value, y: v.year, s: key === 'population' ? thin(m.series[iso]) : undefined }];
  });

  const { own, regional, wider } = noticesOf(iso);
  const notices = [
    ...own.map((e) => ({ disease: e.disease, date: e.latest.date, first: e.first, n: e.notices.length, url: e.latest.url, shared: e.latest.countries.length > 1, scope: 'country', over: e.over ? true : undefined })),
    ...regional.map((e) => ({ disease: e.disease, date: e.latest.date, first: e.first, n: e.notices.length, url: e.latest.url, shared: false, scope: 'region' })),
    ...wider.map((w) => ({ disease: w.disease, date: w.date, first: w.date, n: 1, url: w.url, shared: false, scope: 'world' })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);

  const people = await getCollection('people');
  const who = (ids: string[]) => ids.map((id) => people.find((p) => p.id === id)?.data.name ?? id).join(', ');
  const writing: any[] = [];
  let africaWide = 0;
  for (const b of await getCollection('briefings', (x) => !x.data.draft)) {
    const cov = coverageOf(b.data);
    if (cov.africa) africaWide++;
    else if (cov.countries.some((x) => x.iso3 === iso))
      writing.push({ t: b.data.title, h: u(`/briefings/${b.id}/`), date: b.data.date.toISOString().slice(0, 10), kind: b.data.type, by: who(b.data.authors), areas: cov.areas.filter((a) => a.iso3 === iso).map((a) => a.id), names: cov.areas.map((a) => a.name) });
  }
  for (const n of await getCollection('notes', (x) => !x.data.draft)) {
    const cov = coverageOf(n.data);
    if (!cov.africa && cov.countries.some((x) => x.iso3 === iso))
      writing.push({ t: n.data.title, h: u(`/notes/${n.id}/`), date: n.data.date.toISOString().slice(0, 10), kind: 'Member note', by: who([n.data.owner]), areas: cov.areas.filter((a) => a.iso3 === iso).map((a) => a.id), names: cov.areas.map((a) => a.name) });
  }
  writing.sort((a, b) => b.date.localeCompare(a.date));

  const body = {
    iso3: iso, slug: c.slug, name: c.name, region: c.region, capital: c.city,
    profile: u(`/watch/countries/${c.slug}/`), brief: u(`/watch/countries/${c.slug}/brief/`),
    areaCount: areas[iso]?.areas.length ?? 0,
    story: countryStory(iso), hundred: hundreds(iso),
    demog, figures, notices, writing, africaWide, sub: surveysOf(iso),
    limits: countryLimits(iso),
    sources: { figures: 'WHO Global Health Observatory', demog: demographics.source, sub: subnational.source, notices: 'WHO Disease Outbreak News' },
  };
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
};
