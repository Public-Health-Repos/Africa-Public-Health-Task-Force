import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { countries, indicators, latest, latestMap, seriesOf, median, noticesOf, demographics, demo, subnational, areas, type SubRow } from '../../../lib/data';
import { coverageOf } from '../../../lib/coverage';
import { u } from '../../../lib/paths';
import { countryStory, hundreds } from '../../../lib/story';
import { countryLimits } from '../../../lib/limits';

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
/** Surveys older than this say little about today, so the atlas leaves them out. */
const OLDEST_SURVEY = 2010;
const thin = (s: [number, number][], n = 24) => (s.length <= n ? s : s.filter((_, i) => i % Math.ceil(s.length / n) === 0 || i === s.length - 1));

export const GET: APIRoute = async ({ props }) => {
  const c = (props as any).c as (typeof countries)[number];
  const iso = c.iso3;

  const figures = GROUPS.map(([group, keys]) => ({
    group,
    items: keys.flatMap((key) => {
      const v = latest(key, iso);
      const ind = indicators[key];
      if (!v || !ind) return [];
      const all = Object.entries(latestMap(key).values).map(([k, x]) => [k, x.value] as [string, number]);
      const med = median(all.map(([, x]) => x));
      const sorted = all.sort((a, b) => (ind.dir === 'better' ? b[1] - a[1] : a[1] - b[1]));
      const rank = sorted.findIndex(([k]) => k === iso) + 1;
      return [{ key, label: ind.label, unit: ind.unit, d: ind.decimals, dir: ind.dir, kind: ind.kind, v: v.value, y: v.year, med, rank: rank || null, of: sorted.length, s: thin(seriesOf(key, iso)) }];
    }),
  })).filter((g) => g.items.length);

  const demog = DEMO.flatMap((key) => {
    const m = demographics.measures[key];
    const v = demo(key, iso);
    if (!m || !v) return [];
    const all = countries.map((x) => demo(key, x.iso3)?.value).filter((x): x is number => x != null);
    return [{ key, label: m.label, unit: m.unit, d: m.decimals, v: v.value, y: v.year, med: key === 'population' ? null : median(all), s: key === 'population' ? thin(m.series[iso]) : undefined }];
  });

  const { own, regional, wider } = noticesOf(iso);
  const notices = [
    ...own.map((e) => ({ disease: e.disease, date: e.latest.date, first: e.first, n: e.notices.length, url: e.latest.url, shared: e.latest.countries.length > 1, scope: 'country' })),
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

  // Province-level survey results: newest surveys only, one row per map area.
  const src = subnational.countries[iso];
  let sub: any = null;
  if (src) {
    const measures: Record<string, any> = {};
    for (const m of subnational.catalogue) {
      const runs = (src.measures[m.key] ?? []).filter((r) => src.surveys[r.survey]?.year >= OLDEST_SURVEY).map((r) => {
        const seen = new Set<string>();
        const rows = r.rows.map((row) => {
          const id = row[2] && !seen.has(row[2]) ? row[2] : null;
          if (id) seen.add(id);
          return [row[0], row[1], id, ...row.slice(3)] as SubRow;
        });
        return { survey: r.survey, rows };
      });
      if (runs.length) measures[m.key] = runs;
    }
    const used = new Set(Object.values(measures).flatMap((l: any) => l.map((r: any) => r.survey)));
    // Open on a measure the map can actually shade: the first whose newest survey
    // lines up with most of the areas drawn.
    const fit = (k: string) => { const rows = measures[k][0].rows; return rows.filter((r: SubRow) => r[2]).length / rows.length; };
    const keys = subnational.catalogue.map((m) => m.key).filter((k) => measures[k]);
    const first = keys.find((k) => fit(k) >= 0.6) ?? keys.slice().sort((a, b) => fit(b) - fit(a))[0];
    if (used.size) sub = { first, surveys: Object.fromEntries(Object.entries(src.surveys).filter(([k]) => used.has(k))), catalogue: subnational.catalogue.filter((m) => measures[m.key]), measures };
  }

  const body = {
    iso3: iso, slug: c.slug, name: c.name, region: c.region, capital: c.city,
    profile: u(`/watch/countries/${c.slug}/`), brief: u(`/watch/countries/${c.slug}/brief/`),
    areaCount: areas[iso]?.areas.length ?? 0,
    story: countryStory(iso), hundred: hundreds(iso),
    demog, figures, notices, writing, africaWide, sub,
    limits: countryLimits(iso),
    sources: { figures: 'WHO Global Health Observatory', demog: demographics.source, sub: subnational.source, notices: 'WHO Disease Outbreak News' },
  };
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
};
