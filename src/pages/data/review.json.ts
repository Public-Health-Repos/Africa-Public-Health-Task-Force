import type { APIRoute } from 'astro';
import review from '../../data/generated/review.json';
import { site } from '../../site';
import { changed } from '../../lib/changed';
import { u } from '../../lib/paths';

/**
 * The latest source review as data, for people who want to read it with a program.
 * The same findings are on /sources/ for reading and at /data/review.csv as a spreadsheet.
 */
export const GET: APIRoute = ({ site: origin }) => {
  const full = (path: string) => new URL(u(path), origin).href;
  const { memory: _memory, boundaries: _boundaries, ...open } = review as Record<string, unknown>;
  const body = {
    about: `Daily source review of the ${site.name}. This file is meant for programs. To read the review, open the page below.`,
    page: full('/sources/'),
    spreadsheet: full('/data/review.csv'),
    what_we_changed: changed('review', 'own'),
    levels: { flag: 'A person should look before the figure is quoted', note: 'A known gap or oddity, worth knowing', ok: 'Checked and in order' },
    ...open,
  };
  return new Response(JSON.stringify(body, null, 2) + '\n', { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
