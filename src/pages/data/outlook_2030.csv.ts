import type { APIRoute } from 'astro';
import { countries } from '../../lib/data';
import { fitted, chances, gapOfCell } from '../../lib/outlooks';
import { gapShort, CHANCE_FLOOR } from '../../lib/aims';
import { indicators } from '../../lib/data';

/** Every projection on the Road to 2030 in one table, one row for each country and goal. Where nothing is projected, the last column says why. */
const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
/** As on the pages: never 0 or 100, because the method is not that sure of anything. */
const chance = (p: number) => (p < CHANCE_FLOOR ? '<5' : p > 1 - CHANCE_FLOOR ? '>95' : Math.round(p * 100));
export const GET: APIRoute = () => {
  const out = ['iso3,country,measure,indicator,unit,latest_year,latest_value,goal,goal_is,meets_goal_now,middle_2030,low80_2030,high80_2030,low50_2030,high50_2030,chance_of_goal_percent,status'];
  for (const c of countries) for (const f of fitted) {
    const x = chances[c.iso3][f.m.key];
    if (!x) {
      const last = indicators[f.m.key].series[c.iso3]?.at(-1);
      const why = gapOfCell(f.m.key, c.iso3);
      out.push([c.iso3, q(c.name), f.m.key, q(f.label), q(f.unit), last?.[0] ?? '', last?.[1] ?? '', '', '', why === 'free' ? 'yes' : '', '', '', '', '', '', '', gapShort[why]].join(','));
      continue;
    }
    const r = (v: number) => +v.toFixed(f.m.decimals + 1);
    const { o, aim } = x;
    out.push([c.iso3, q(c.name), f.m.key, q(f.label), q(f.unit), o.base.year, o.base.value, r(aim.value), aim.type === 'max' ? 'at most' : 'at least', x.close ? 'too close to call' : x.met ? 'yes' : 'no', r(o.middle.at(-1)!), r(o.low80.at(-1)!), r(o.high80.at(-1)!), r(o.low50.at(-1)!), r(o.high50.at(-1)!), chance(x.p), 'projected'].join(','));
  }
  return new Response(out.join('\n') + '\n', { headers: { 'content-type': 'text/csv; charset=utf-8' } });
};
