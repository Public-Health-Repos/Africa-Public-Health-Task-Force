/**
 * Which countries stand beside a country on its profile. No data in here, so the tests can run
 * it (tests/neighbours.test.mjs). The borders are in src/data/neighbours.json.
 */
export interface Spot { iso3: string; region: string; lat: number; lon: number }

/** Kilometres between two points on the globe. */
export function kmBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export interface Beside {
  isos: string[];
  /** 'land': they share a border. 'near': an island, so these are the closest countries of its region, from capital to capital. */
  by: 'land' | 'near';
  /** How many land neighbours the country has in all. */
  total: number;
}
/** At most three: the land neighbours with the most people, or for an island the three nearest countries of its region. */
export function besideOf(iso: string, land: Record<string, string[]>, spots: Spot[], people: (iso: string) => number, n = 3): Beside {
  const near = land[iso] ?? [];
  if (near.length) return { isos: near.slice().sort((a, b) => people(b) - people(a)).slice(0, n), by: 'land', total: near.length };
  const me = spots.find((s) => s.iso3 === iso)!;
  return { isos: spots.filter((s) => s.iso3 !== iso && s.region === me.region).sort((a, b) => kmBetween(me, a) - kmBetween(me, b)).slice(0, n).map((s) => s.iso3), by: 'near', total: 0 };
}
