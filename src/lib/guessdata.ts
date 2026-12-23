/** The figures behind "Draw your guess", for the middle African country or for one country. Read at build time. */
import { indicators, continental } from './data';
import { questions, toRound, type Round } from './guess';
import { rangeLevels } from './levels';

export const middleRounds = (): Round[] => questions.map((q) => toRound(q, continental(q.key, 'median', 30).map(([y, v]) => [y, round(v, indicators[q.key].decimals)]), indicators[q.key].decimals)!);
export const countryRounds = (iso: string): Round[] => questions.flatMap((q) => {
  const ind = indicators[q.key];
  const r = ind.series[iso] && toRound(q, ind.series[iso], ind.decimals, ind.range?.[iso], rangeLevels[q.key]?.level);
  return r ? [r] : [];
});
const round = (v: number, d: number) => +v.toFixed(d + 1);
