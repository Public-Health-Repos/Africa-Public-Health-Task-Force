import type { APIRoute } from 'astro';
import { countries } from '../../lib/data';
import { fitted, chances, gapOfCell } from '../../lib/outlooks';
import { indicators } from '../../lib/data';

/** Where nothing is projected, the last column says why. */
const WHY = { free: 'none to reduce', few: 'too few cases', none: 'no recent figure' };

/** Every projection on the Road to 2030 in one table, one row for each country and goal. */
const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
export const GET: APIRoute = () => {
  const out = ['iso3,country,measure,indicator,unit,latest_year,latest_value,goal,goal_is,meets_goal_now,middle_2030,low80_2030,high80_2030,low50_2030,high50_2030,chance_of_goal_percent,status'];
  for (const c of countries) for (const f of fitted) {
    const x = chances[c.iso3][f.m.key];
    if (!x) {
      const last = indicators[f.m.key].series[c.iso3]?.at(-1);
      const why = gapOfCell(f.m.key, c.iso3);
      out.push([c.iso3, q(c.name), f.m.key, q(f.label), q(f.unit), last?.[0] ?? '', last?.[1] ?? '', '', '', why === 'free' ? 'yes' : '', '', '', '', '', '', '', WHY[why]].join(','));
      continue;
    }
    const r = (v: number) => +v.toFixed(f.m.decimals + 1);
    const { o, aim } = x;
    out.push([c.iso3, q(c.name), f.m.key, q(f.label), q(f.unit), o.base.year, o.base.value, r(aim.value), aim.type === 'max' ? 'at most' : 'at least', x.met ? 'yes' : 'no', r(o.middle.at(-1)!), r(o.low80.at(-1)!), r(o.high80.at(-1)!), r(o.low50.at(-1)!), r(o.high50.at(-1)!), Math.round(x.p * 100), 'projected'].join(','));
  }
  return new Response(out.join('\n') + '\n', { headers: { 'content-type': 'text/csv; charset=utf-8' } });
};
