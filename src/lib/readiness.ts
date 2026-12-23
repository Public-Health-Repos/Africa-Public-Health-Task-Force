/**
 * Emergency readiness: the 15 areas every country scores itself on, and how scores are compared.
 * No data in here, so the tests can run it (tests/readiness.test.mjs). What the scores can and
 * cannot say is in methods.ts, under `readiness`.
 */

/** Each area by a name that fits inside a sentence. WHO's own names are in the data. */
export const areaName: Record<string, string> = {
  C01: 'policy and law',
  C02: 'coordination',
  C03: 'financing',
  C04: 'laboratories',
  C05: 'surveillance',
  C06: 'human resources',
  C07: 'emergency management',
  C08: 'health services',
  C09: 'infection prevention and control',
  C10: 'risk communication',
  C11: 'border health',
  C12: 'diseases from animals',
  C13: 'food safety',
  C14: 'chemical events',
  C15: 'radiation emergencies',
};

export interface AreaScore { id: string; value: number }
/** The areas that share the lowest score, or the highest. Small gaps between areas are kept as they are: the scores are given, not estimated. */
export function areasAt(scores: AreaScore[], end: 'low' | 'high'): { value: number; ids: string[] } {
  const vs = scores.map((s) => s.value);
  const value = end === 'low' ? Math.min(...vs) : Math.max(...vs);
  return { value, ids: scores.filter((s) => s.value === value).map((s) => s.id) };
}

/** The difference between two scores in points: "+13", "−2", "0". A score is a mark out of 100, so a percentage of it would mean nothing. */
export const points = (from: number, to: number): string => {
  const d = Math.round(to) - Math.round(from);
  return d === 0 ? '0' : `${d > 0 ? '+' : '−'}${Math.abs(d)}`;
};
/** The same in words: "13 points more", "2 points less", "the same". */
export const pointsInWords = (from: number, to: number): string => {
  const d = Math.round(to) - Math.round(from);
  return d === 0 ? 'the same' : `${Math.abs(d)} ${Math.abs(d) === 1 ? 'point' : 'points'} ${d > 0 ? 'more' : 'less'}`;
};
