/**
 * Addresses people type, say aloud or guess: /zambia/, /malaria/, /outbreaks/. Each one leads to the real
 * page (src/pages/[...short].ts), and the "not found" page offers them when an address is nearly right.
 */
import { countries } from './data';
import { topics } from './topics';
import { norm } from './match.ts';
import { isOpen } from '../site';

export interface Shortcut { short: string; to: string; name: string }

/** "Côte d’Ivoire" → "cote-divoire" */
export const plain = (s: string): string => norm(s).replace(/'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const pages: Record<string, [to: string, name: string]> = {
  outbreaks: ['/watch/signals/', 'Outbreak notices'],
  ebola: ['/watch/signals/', 'Outbreak notices'],
  mpox: ['/watch/signals/', 'Outbreak notices'],
  countries: ['/watch/countries/', 'Countries'],
  diseases: ['/watch/diseases/', 'Diseases'],
  explorer: ['/watch/explorer/', 'Data explorer'],
  compare: ['/watch/compare/', 'Compare two measures'],
  bulletin: ['/watch/bulletin/', 'Weekly bulletin'],
  readiness: ['/watch/readiness/', 'Emergency readiness'],
  rain: ['/watch/climate/', 'Rain watch'],
  targets: ['/watch/scorecard/', 'Health targets'],
  scorecard: ['/watch/scorecard/', 'Health targets'],
  outlook: ['/watch/outlook/', 'Road to 2030'],
  2030: ['/watch/outlook/', 'Road to 2030'],
  guess: ['/watch/guess/', 'Draw your guess'],
  today: ['/watch/', 'Today at a glance'],
  about: ['/task-force/', 'Who we are'],
  team: ['/task-force/', 'Who we are'],
  help: ['/contact/#help', 'Ask us for help'],
  report: ['/corrections/#report', 'Report a mistake'],
  volunteer: ['/join/', 'Join us'],
  feed: ['/rss.xml', 'News feed'],
};

/** Everyday names for the disease pages, beside each page's own name. */
const words: Record<string, string[]> = {
  tuberculosis: ['tb'],
  hiv: ['aids'],
  'hepatitis-b': ['hepatitis'],
  'neglected-tropical-diseases': ['ntds'],
  'water-sanitation-and-diarrhoeal-disease': ['cholera', 'diarrhoea', 'water', 'sanitation', 'toilets'],
  'diphtheria-and-tetanus': ['diphtheria', 'tetanus'],
  'heart-disease-cancer-diabetes-lung-disease': ['heart-disease', 'cancer', 'chronic-disease'],
  hypertension: ['blood-pressure'],
  'diabetes-and-obesity': ['diabetes', 'obesity'],
  'mental-health-and-alcohol': ['mental-health', 'suicide', 'alcohol'],
  'tobacco-and-air-pollution': ['tobacco', 'smoking', 'air-pollution'],
  'road-injuries': ['road-deaths'],
  'maternal-health': ['maternal-mortality', 'mothers'],
  'child-survival-and-nutrition': ['child-health', 'children', 'nutrition'],
  'health-systems': ['health-workers'],
};

const all: Shortcut[] = [
  ...Object.entries(pages).filter(([, [to]]) => isOpen(to)).map(([short, [to, name]]) => ({ short, to, name })),
  ...topics.flatMap((t) => [t.slug, ...(words[t.slug] ?? [])].map((short) => ({ short, to: `/watch/diseases/${t.slug}/`, name: t.name }))),
  ...countries.flatMap((c) => {
    const to = `/watch/countries/${c.slug}/`;
    const names = [...new Set([c.name, ...(c.aliases ?? [])].map(plain))].filter((n) => n.length > 2 && n !== c.slug);
    return names.flatMap((n) => [{ short: n, to, name: c.name }, { short: `watch/countries/${n}`, to, name: c.name }]);
  }),
];

/** The first use of an address wins; a second page wanting the same one is a mistake in the lists above. */
export const shortcuts: Shortcut[] = (() => {
  const seen = new Map<string, Shortcut>();
  for (const s of all) {
    const had = seen.get(s.short);
    if (had && had.to !== s.to) throw new Error(`Two pages want the address /${s.short}/: ${had.to} and ${s.to}`);
    if (!had) seen.set(s.short, s);
  }
  return [...seen.values()];
})();
