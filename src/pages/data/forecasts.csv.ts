import type { APIRoute } from 'astro';
import { byIso } from '../../lib/data';
import { saved, seriesNow } from '../../lib/onrecord';
import { mark } from '../../lib/record';
import { outlookMeasures, inHundred } from '../../lib/aims';

/** Every saved projection, one row for each country, goal and year, with the figure WHO has published for that year since. */
const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const chance = (p: number) => (inHundred(p) < 5 ? '<5' : inHundred(p) > 95 ? '>95' : inHundred(p));
export const GET: APIRoute = () => {
  const out = ['saved_on,method_chosen_on,measure,goal,iso3,country,from_year,from_value,year,middle,low80,high80,goal_2030,chance_of_goal_percent,who_figure_since,inside_range'];
  for (const s of saved) {
    const name = outlookMeasures.find((m) => m.key === s.goal)?.short ?? s.goal;
    const since = new Map(mark(s, seriesNow(s.goal)).map((k) => [`${k.iso}|${k.year}`, k]));
    for (const [iso, r] of Object.entries(s.rows)) r.mid.forEach((mid, i) => {
      const year = r.from[0] + 1 + i, k = since.get(`${iso}|${year}`);
      out.push([s.saved, s.method, s.goal, q(name), iso, q(byIso.get(iso)?.name ?? iso), r.from[0], r.from[1], year, mid, r.lo[i], r.hi[i], r.aim, chance(r.p), k?.value ?? '', k ? (k.held ? 'yes' : 'no') : ''].join(','));
    });
  }
  return new Response('\uFEFF' + out.join('\n') + '\n', { headers: { 'content-type': 'text/csv; charset=utf-8' } });
};
