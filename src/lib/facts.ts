/**
 * Facts that several pages repeat: how many models, methods and briefings there are, who is on the team,
 * how long a seat takes and how often the data are read. All of it is counted from the content when the site
 * is built, so two pages can never give two answers. A page that says "4 models" or "twice a day" takes it
 * from here and never types it.
 */
import { getCollection } from 'astro:content';
import { tools } from '../data/tools';
import type { Output } from './outputs';

/** How often every source is read. The schedule is in .github/workflows/deploy.yml, and tests/facts.test.mjs compares the two. */
export const READ_OFTEN = 'twice a day';
/** Where Rain watch looks. The three countries where it is not the capital are named in src/lib/limits.ts, entry climate. */
export const RAIN_PLACES = 'one city in each country, nearly always the capital';

/** "1 briefing", "3 briefings". */
export const counted = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** Where the tools of src/data/tools.ts live. */
const WHERE: Record<keyof typeof tools, string> = { outlook: '/watch/outlook/', school: '/models/measles-school/', compare: '/watch/compare/' };

export async function facts() {
  const briefings = await getCollection('briefings', (b) => !b.data.draft);
  const models = await getCollection('models');
  const methods = await getCollection('breakthroughs');
  const seats = await getCollection('seats', (s) => s.data.open);
  const people = await getCollection('people');
  const simulations = Object.values(tools).filter((t) => t.kind === 'Simulation');
  const hours = seats.flatMap((s) => s.data.commitment?.match(/\d+/g) ?? []).map(Number);
  return {
    briefings: briefings.length,
    /** Models in the Model Lab. */
    models: models.length,
    /** Simulations that stand beside the Model Lab: Road to 2030 and Measles in one school. */
    simulations: simulations.length,
    /** Tools that set two measures side by side: Compare two measures. */
    comparisons: Object.values(tools).filter((t) => t.kind === 'Comparison').length,
    /** Ways to find outbreaks, on /breakthroughs/. */
    methods: methods.length,
    seats: seats.length,
    members: people.length,
    /** The time a seat takes, from the shortest to the longest: "2 to 6 hours a week". */
    seatTime: hours.length ? `${Math.min(...hours)} to ${Math.max(...hours)} hours a week` : 'a few hours a week',
    allOnTrial: [...models.map((m) => m.data), ...methods.map((m) => m.data), ...simulations].every((x) => x.status === 'On trial'),
  };
}

/** The tools as rows of the register on /research/ and of a member's own page. */
export async function simulationRows(): Promise<Output[]> {
  const people = await getCollection('people');
  return (Object.keys(tools) as (keyof typeof tools)[]).map((id) => {
    const t = tools[id];
    return { title: t.title, href: WHERE[id], external: false, category: 'Model', type: t.kind, date: t.updated, members: [...t.authors], authorLine: t.authors.map((a) => people.find((p) => p.id === a)?.data.name ?? a).join(', '), status: t.status, summary: t.says, taskForce: true };
  });
}

/** What the day beside a row means. A model carries the day of its latest version, everything else the day it came out. */
export const dayWord = (o: Output): string => (o.category === 'Model' ? 'Updated' : 'Published');
