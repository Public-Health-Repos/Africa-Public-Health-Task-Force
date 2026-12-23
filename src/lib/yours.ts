/**
 * "Your country first": one or two sentences about the country a reader has chosen, on pages about all 54.
 * No data in here. Tested in tests/yours.test.mjs.
 */
import { capital, fmtDate, fmtNum, inSentence, listed } from './format.ts';

export interface Notice { disease: string; date: string; scope: 'country' | 'region' | 'world'; /** The day of the notice that says it is over in this country. */ over?: string }
const SCOPE = { country: '', region: 'a notice about the region, ', world: 'a notice about several parts of the world, ' };

/** What WHO has said about one country lately. "No notice" never stands alone: many outbreaks never get one. */
export function noticeLine(notices: Notice[], now: string | number, days = 120): string {
  const since = (typeof now === 'number' ? now : Date.parse(now)) - days * 86_400_000;
  const recent = notices.filter((n) => Date.parse(n.date) >= since);
  return recent.length
    ? `Named in WHO outbreak notices in the last ${days} days: ${listed(recent.map((n) => `${inSentence(n.disease)} (${SCOPE[n.scope]}${fmtDate(n.date)}${n.over ? `, declared over${n.over > n.date ? ' since' : ''}` : ''})`))}.`
    : `No WHO outbreak notice has been about it in the last ${days} days. That is not the same as no outbreak.`;
}

/** Rain in the capital. Days the weather service sent nothing for are said, never counted as dry. */
export function rainLine(r: { city: string; past30: number; next7: number; missing: number; missingNext: number }): string {
  const mm = (v: number) => (v > 0 && v < 0.5 ? 'less than 1 mm' : `${fmtNum(v)} mm`);
  const gone = r.missing + r.missingNext;
  const next = r.next7 > 0 ? `${mm(r.next7)} of rain forecast for the next 7 days` : 'no rain forecast for the next 7 days';
  return `${r.city}: ${next}, after ${r.past30 > 0 ? mm(r.past30) : 'none'} in the last 30${gone ? ` (${gone} ${gone === 1 ? 'day' : 'days'} missing)` : ''}.`;
}

export const readyLine = (score: number, year: number, middle: number): string =>
  `${capital('emergency readiness')} ${fmtNum(score)} out of 100 by its own scoring in ${year}. The middle African country scores ${fmtNum(middle)}.`;
