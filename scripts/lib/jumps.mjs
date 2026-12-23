/**
 * Finds the steps in which an estimate moved by more than 40% the same way in at least
 * 80% of countries at once. Health does not change that fast everywhere, so such a step
 * nearly always means a new method. Steps before 2011 are left out: HIV treatment really
 * did grow that fast in the 2000s.
 */
export function sharedJumps(ind, { move = 0.4, share = 0.8, minCountries = 20, after = 2010 } = {}) {
  if (ind.kind !== 'estimate') return [];
  const maps = Object.values(ind.series ?? {}).map((s) => new Map(s.map(([y, v]) => [y, v])));
  const years = [...new Set(maps.flatMap((m) => [...m.keys()]))].sort((a, b) => a - b);
  const out = [];
  years.slice(1).forEach((to, i) => {
    const from = years[i];
    if (to <= after) return;
    const moves = maps.filter((m) => m.get(from) > 0 && m.has(to)).map((m) => m.get(to) / m.get(from) - 1);
    if (moves.length < minCountries) return;
    for (const up of [true, false]) {
      const s = moves.filter((x) => (up ? x > move : x < -move)).length / moves.length;
      if (s >= share) out.push({ from, to, up, n: moves.length, share: Math.round(s * 100) });
    }
  });
  return out;
}
