/** Everything published, corrected or changed, newest first. Read by /new/, the home page and the RSS feed. */
import { getCollection } from 'astro:content';
import { launches } from '../data/launches';
import { corrections } from '../data/corrections';
import history from '../data/generated/history.json';
import { fmtDate } from './format';

export type NewsKind = 'tool' | 'reading' | 'correction' | 'data';
export const newsKinds: { id: NewsKind; label: string; one: string }[] = [
  { id: 'tool', label: 'New on the site', one: 'New' },
  { id: 'reading', label: 'To read or use', one: 'To read' },
  { id: 'correction', label: 'Corrections', one: 'Correction' },
  { id: 'data', label: 'Changes in the data', one: 'Data' },
];
export interface News {
  /** YYYY-MM-DD */
  date: string;
  kind: NewsKind;
  title: string;
  text?: string;
  /** Single changes in the data, one line each. */
  lines?: string[];
  href: string;
  /** What kind of thing it is, more exactly: "Policy brief", "Template". */
  label?: string;
  authors?: string[];
}
const day = (d: Date) => d.toISOString().slice(0, 10);

export async function news(): Promise<News[]> {
  const briefings = await getCollection('briefings', (p) => !p.data.draft);
  const notes = await getCollection('notes', (n) => !n.data.draft);
  const videos = await getCollection('videos', (v) => !v.data.draft);
  const library = await getCollection('library');

  // One entry a day for the data, however many refreshes found something.
  const byDay = new Map<string, Set<string>>();
  for (const r of (history as { runs: { at: string; changes: string[] }[] }).runs) {
    if (!r.changes.length) continue;
    const d = r.at.slice(0, 10);
    byDay.set(d, new Set([...(byDay.get(d) ?? []), ...r.changes.map((c) => c.replace(/\d{4}-\d{2}-\d{2}/g, fmtDate))]));
  }
  const all: News[] = [
    ...launches.map((l): News => ({ ...l, kind: 'tool' })),
    ...briefings.map((p): News => ({ date: day(p.data.date), kind: 'reading', title: p.data.title, text: p.data.summary, href: `/briefings/${p.id}/`, label: p.data.type, authors: p.data.authors })),
    ...notes.map((n): News => ({ date: day(n.data.date), kind: 'reading', title: n.data.title, text: n.data.summary, href: `/notes/${n.id}/`, label: 'Member note', authors: [n.data.owner] })),
    ...videos.map((v): News => ({ date: day(v.data.date), kind: 'reading', title: v.data.title, text: v.data.summary, href: `/videos/${v.id}/`, label: 'Video' })),
    ...library.map((f): News => ({ date: day(f.data.date), kind: 'reading', title: f.data.title, text: f.data.description, href: `/library/#${f.id}`, label: f.data.kind })),
    ...corrections.map((c): News => ({ date: c.fixed, kind: 'correction', title: c.title, href: `/corrections/#${c.id}` })),
    ...[...byDay].map(([date, lines]): News => ({ date, kind: 'data', title: lines.size === 1 ? [...lines][0] : `${lines.size} changes in the data`, lines: lines.size === 1 ? undefined : [...lines], href: '/sources/#changes' })),
  ];
  const order = newsKinds.map((k) => k.id);
  return all.sort((a, b) => b.date.localeCompare(a.date) || order.indexOf(a.kind) - order.indexOf(b.kind));
}
