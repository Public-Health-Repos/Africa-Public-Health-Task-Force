import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { countries, indicatorList, familyOf, areas } from '../lib/data';
import { topics } from '../lib/topics';
import { u } from '../lib/paths';
import { glossary, slugify } from '../data/glossary';

/** Build-time index for the search box: [title, kind, address, extra words]. */
export const GET: APIRoute = async () => {
  const rows: [string, string, string, string][] = [];
  const add = (t: string, k: string, h: string, x = '') => rows.push([t, k, u(h), x]);
  for (const [t, h, x] of [
    ['Today at a glance', '/watch/', 'surveillance desk watch dashboard today'],
    ['Africa Health Bulletin', '/watch/bulletin/', 'weekly situation report sitrep print'],
    ['Africa Health Scorecard', '/watch/scorecard/', 'targets sdg goals progress ranking'],
    ['Data explorer', '/watch/explorer/', 'map chart compare indicators download'],
    ['Disease atlas', '/watch/diseases/', 'topics conditions'],
    ['Outbreak signals', '/watch/signals/', 'who disease outbreak news alerts'],
    ['Emergency readiness', '/watch/readiness/', 'ihr spar capacity preparedness'],
    ['Climate and rainfall', '/watch/climate/', 'rain weather flood forecast'],
    ['Country atlas', '/watch/countries/', 'map zoom provinces regions counties profiles demographics population'],
    ['Model Lab', '/models/', 'simulation seir forecast'],
    ['Breakthroughs', '/breakthroughs/', 'models methods on trial evidence access setup partner'],
    ['Research and publications', '/research/', 'papers programmes register'],
    ['Briefings', '/briefings/', 'blog analysis articles'],
    ['Software', '/software/', 'tools apps code'],
    ['The task force', '/task-force/', 'team people members governance mission vision values about'],
    ['Advisory', '/advisory/', 'consulting ministries partners'],
    ['Join the task force', '/join/', 'apply seats volunteer careers'],
    ['Library', '/library/', 'files templates downloads open data'],
    ['Standards and methods', '/standards/', 'sources methodology corrections'],
    ['Source review', '/sources/', 'daily check sources freshness flags stale data quality audit updated'],
    ['Limitations', '/limitations/', 'limits caveats outdated boundaries what the data cannot tell you'],
    ['Roadmap', '/roadmap/', 'plans'],
    ['Member notes', '/notes/', 'blog members'],
    ['Glossary', '/glossary/', 'definitions terms meaning dictionary'],
    ['Press and media', '/press/', 'journalists boilerplate logo seal contact interview'],
  ] as const) add(t, 'Page', h, x);
  for (const c of countries) add(c.name, 'Country', `/watch/countries/${c.slug}/`, `${c.iso3} ${c.city} ${c.aliases.join(' ')} ${c.region} Africa`);
  for (const c of countries) for (const a of areas[c.iso3]?.areas ?? []) add(`${a.name}, ${c.name}`, a.type, `/watch/countries/?c=${c.slug}&a=${a.id}`, a.alt.join(' '));
  for (const t of topics) add(t.name, 'Disease topic', `/watch/diseases/${t.slug}/`, `${t.family} ${t.lede}`);
  for (const i of indicatorList) add(i.label, 'Indicator', `/watch/explorer/?i=${i.key}`, `${familyOf(i.group).short} ${i.unit} ${i.code}`);
  for (const b of await getCollection('briefings', (x) => !x.data.draft)) add(b.data.title, b.data.type, `/briefings/${b.id}/`, `${b.data.summary} ${b.data.tags.join(' ')}`);
  for (const p of await getCollection('people')) add(p.data.name, 'Member', `/task-force/${p.id}/`, `${p.data.role} ${p.data.discipline} ${p.data.skills.join(' ')} ${p.data.interests.join(' ')}`);
  for (const m of await getCollection('models')) add(m.data.title, 'Model', `/models/#${m.id}`, (m.data as any).summary ?? '');
  for (const s of await getCollection('software')) add((s.data as any).name ?? (s.data as any).title, 'Software', '/software/', (s.data as any).summary ?? '');
  for (const r of await getCollection('programmes')) add(r.data.title, 'Research programme', '/research/', r.data.question);
  for (const s of await getCollection('seats', (x) => x.data.open)) add((s.data as any).title, 'Open seat', '/join/', '');
  for (const n of await getCollection('notes', (x) => !x.data.draft)) add(n.data.title, 'Member note', `/notes/${n.id}/`, n.data.summary ?? '');
  for (const g of glossary) add(g.term, 'Definition', `/glossary/#${slugify(g.term)}`, `${g.also ?? ''} ${g.text}`);
  return new Response(JSON.stringify(rows), { headers: { 'Content-Type': 'application/json' } });
};
