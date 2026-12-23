import type { APIRoute } from 'astro';
import { fitted } from '../../lib/outlooks';

/** What the method chose for each goal, one row for each blend in use. With the figures and the rules on /methods/, enough to repeat every projection. */
export const GET: APIRoute = () => {
  const out = ['measure,goal,scale,first_year,last_year,years_ahead,past_cases,own_pace_weight,african_pace_weight,pace_over_years,stretch'];
  for (const { m, model: x } of fitted) for (const b of x.blends)
    out.push([m.key, `"${m.short}"`, x.scale === 'log' ? 'ln(rate)' : 'ln(p/(1-p))', x.years[0], x.last, x.horizon, x.paths.length, b.own, b.africa, b.years, x.widen].join(','));
  return new Response('\uFEFF' + out.join('\n') + '\n', { headers: { 'content-type': 'text/csv; charset=utf-8' } });
};
