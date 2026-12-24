import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { countries, gaps, indicators, demographics, areas, noticesOf, outbreakEvents, signals, widerEvents } from '../lib/data';
import { topics } from '../lib/topics';
import { methods } from '../lib/methods';
import { glossary } from '../data/glossary';
import { sections, trustPages, isOpen } from '../site';
import { buildIndex, type IndexRow } from '../lib/findindex';

/** The file behind the search box. The browser asks for it only when the box is opened. */
export const GET: APIRoute = async () => {
  const more: IndexRow[] = [];
  const add = (...r: IndexRow) => more.push(r);
  for (const m of await getCollection('models')) add(m.data.title, 'Model', `/models/${m.id}/`, 'simulation simulator simulate', (m.data as any).summary ?? '');
  for (const b of await getCollection('briefings', (x) => !x.data.draft)) add(b.data.title, b.data.type, `/briefings/${b.id}/`, b.data.tags.join(' '), b.data.summary);
  for (const b of await getCollection('breakthroughs')) add((b.data as any).title, 'Method on trial', `/breakthroughs/${b.id}/`, '', (b.data as any).summary ?? '');
  for (const s of await getCollection('software')) add((s.data as any).name ?? (s.data as any).title, 'Software', '/software/', 'app tool program', (s.data as any).summary ?? '');
  for (const r of await getCollection('programmes')) add(r.data.title, 'Research programme', '/research/', '', r.data.question);
  for (const m of methods) if (m.used.some((x) => isOpen(x.href))) add(m.name, 'Method', `/methods/#${m.id}`, 'method assumptions formula');
  for (const p of await getCollection('people')) add(p.data.name, 'Member', `/task-force/${p.id}/`, p.data.role, `${p.data.discipline} ${p.data.skills.join(' ')} ${p.data.interests.join(' ')}`);
  for (const s of await getCollection('seats', (x) => x.data.open)) add((s.data as any).title, 'Open seat', '/join/', 'volunteer seat job');
  for (const n of await getCollection('notes', (x) => !x.data.draft)) add(n.data.title, 'Member note', `/notes/${n.id}/`, '', n.data.summary ?? '');
  add('What WHO advises in an outbreak', 'Page', '/watch/signals/#advice', 'advice advise recommend recommendation recommendations guidance guidelines action actions what should be done to do respond response measures protect prevent', 'WHO’s own advice, notice by notice. We publish figures, not advice.');
  const menu = sections.flatMap((s) => s.pages);
  const index = buildIndex({
    countries: countries as any, areas, topics, gaps, indicators: indicators as any, people: demographics.measures,
    pages: [...menu, ...trustPages.filter((t) => !menu.some((p) => p.href === t.href))], glossary,
    events: outbreakEvents(), wider: widerEvents(), noticesOf, since: signals.items.at(-1)!.date, now: signals.fetchedAt, more,
  });
  return new Response(JSON.stringify(index), { headers: { 'Content-Type': 'application/json' } });
};
