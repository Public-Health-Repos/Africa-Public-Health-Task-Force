/**
 * A small map of one country among its neighbours, and its place on the continent.
 * Drawn while the site is built, from the same world-atlas borders as every other map here.
 * Used on the country profiles. No page code in here, and nothing that a browser loads.
 */
import fs from 'node:fs';
import path from 'node:path';
import { geoAzimuthalEqualArea, geoPath, geoCentroid, geoArea, geoContains } from 'd3-geo';
import { feature, merge } from 'topojson-client';

type Pt = [number, number];
export interface Place { iso3: string; name: string; num: string; city: string; lat: number; lon: number }
export interface Locator {
  w: number; h: number;
  /** The country. */
  d: string;
  /** Everything else in view. `at` is the middle of its name, for the African countries with room for one. */
  near: { iso3: string | null; d: string; lines: string[]; at: Pt | null }[];
  /** The city that countries.json keeps for the country. In three countries it is not the capital (gazetteer.ts). */
  city: { x: number; y: number; name: string; side: 'start' | 'end' };
  /** A round distance and its length on this map. */
  bar: { km: number; px: number };
  /** Some of the country's islands are too far away to be in view. */
  cropped: boolean;
  /** The corner with the most room for the small map of Africa: its left and top edge. */
  inset: { x: number; y: number };
}
export interface Inset {
  w: number; h: number;
  /** Africa, the same on every page. */
  d: string;
  /** The country on it, and a ring around it when it is too small to see. */
  mine: string; dot: Pt; ring: boolean;
}

const W = 360, H = 270, PAD = 34;
const load = (file: string) => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'node_modules/world-atlas', file), 'utf8'));
let coarse: any, fine: any;
const world = (small: boolean) => {
  if (small) { fine ??= load('countries-10m.json'); return fine; }
  coarse ??= load('countries-50m.json');
  return coarse;
};
const SOMALIA = '706';
/** Somaliland is drawn apart in the source. The site shows it as part of Somalia, as WHO's figures do. */
const numOf = (g: any): string => (g.properties?.name === 'Somaliland' ? SOMALIA : String(g.id ?? '').padStart(3, '0'));
interface Land { num: string; parts: any[] }
const lands = new Map<any, Land[]>();
/** Every country as a list of polygons, with Somalia in one piece. */
function landsOf(w: any): Land[] {
  if (!lands.has(w)) {
    const geoms = w.objects.countries.geometries;
    const list: Land[] = geoms.filter((g: any) => numOf(g) !== SOMALIA).map((g: any) => ({ num: numOf(g), parts: polygons((feature(w, g) as any).geometry) }));
    list.push({ num: SOMALIA, parts: polygons(merge(w, geoms.filter((g: any) => numOf(g) === SOMALIA)) as any) });
    lands.set(w, list);
  }
  return lands.get(w)!;
}
const polygons = (g: any): any[] => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map((coordinates: any) => ({ type: 'Polygon', coordinates }));
const righted = new WeakMap<object, any>();
/** A few specks in the source run the wrong way round, which would make them cover the whole globe except themselves. */
function right(p: any): any {
  if (!righted.has(p)) righted.set(p, geoArea(p) > 2 * Math.PI ? { type: 'Polygon', coordinates: p.coordinates.map((r: any) => r.slice().reverse()) } : p);
  return righted.get(p);
}
/** The angle between two points on the globe, in radians. The same as geoDistance, and quick enough for every point of every border. */
function apart(a: Pt, b: Pt): number {
  const k = Math.PI / 180;
  const h = Math.sin(((b[1] - a[1]) * k) / 2) ** 2 + Math.cos(a[1] * k) * Math.cos(b[1] * k) * Math.sin(((b[0] - a[0]) * k) / 2) ** 2;
  return 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}
/** A circle that holds a polygon, so that far ones need not be drawn at all. */
const circles = new WeakMap<object, { at: Pt; r: number }>();
function circleOf(p: any) {
  let c = circles.get(p);
  if (!c) {
    const at = p.coordinates[0][0] as Pt;
    c = { at, r: 0 };
    for (const v of p.coordinates[0]) c.r = Math.max(c.r, apart(at, v));
    circles.set(p, c);
  }
  return c;
}
const together = (geometries: any[]) => ({ type: 'GeometryCollection', geometries }) as any;
const km2 = (parts: any[]) => parts.reduce((s, p) => s + geoArea(p), 0) * 6371 ** 2;

/** The outline as it lands on the map, ring by ring. */
function rings(draw: (ctx: any) => void): Pt[][] {
  const out: Pt[][] = [];
  draw({ moveTo: (x: number, y: number) => out.push([[x, y]]), lineTo: (x: number, y: number) => out.at(-1)!.push([x, y]), closePath() {}, beginPath() {}, arc() {} });
  return out;
}
const areaOf = (r: Pt[]) => Math.abs(r.reduce((s, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]; return s + x * b - a * y; }, 0)) / 2;
/** Leaves out points that move the line by less than `tol` pixels (Douglas and Peucker). */
function simpler(r: Pt[], tol: number): Pt[] {
  if (r.length < 5) return r;
  const keep = new Uint8Array(r.length);
  keep[0] = keep[r.length - 1] = 1;
  // A ring starts and ends at one point, so split it at the point farthest from there first.
  const stack: Pt[] = [];
  const far = r.reduce((m, p, i) => (Math.hypot(p[0] - r[0][0], p[1] - r[0][1]) > Math.hypot(r[m][0] - r[0][0], r[m][1] - r[0][1]) ? i : m), 0);
  keep[far] = 1;
  stack.push([0, far], [far, r.length - 1]);
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = r[a], [bx, by] = r[b];
    const len = Math.hypot(bx - ax, by - ay) || 1e-9;
    let worst = 0, at = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((by - ay) * r[i][0] - (bx - ax) * r[i][1] + bx * ay - by * ax) / len;
      if (d > worst) { worst = d; at = i; }
    }
    if (worst > tol) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return r.filter((_, i) => keep[i]);
}
/** Relative steps with one decimal: the shortest way to write a line. */
function toPath(rs: Pt[][], tol: number, least: number): string {
  let out = '';
  for (const r0 of rs) {
    if (areaOf(r0) < least) continue;
    const r = simpler(r0, tol);
    if (r.length < 3) continue;
    let [px, py] = [Math.round(r[0][0] * 10), Math.round(r[0][1] * 10)];
    out += `M${px / 10} ${py / 10}l`;
    const steps: string[] = [];
    for (let i = 1; i < r.length; i++) {
      const [x, y] = [Math.round(r[i][0] * 10), Math.round(r[i][1] * 10)];
      if (x === px && y === py) continue;
      steps.push(`${(x - px) / 10} ${(y - py) / 10}`);
      [px, py] = [x, y];
    }
    out += `${steps.join(' ').replace(/ -/g, '-').replace(/\b0\./g, '.')}z`;
  }
  return out;
}
const inside = (r: Pt[], x: number, y: number) => {
  let hit = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) hit = !hit;
  return hit;
};
/** The size of the names on the map: 12 pixels at full width. */
const LINE = 13, CHAR = 6.2;
/** Breaks a name into lines of at most about 13 letters. */
const wrapName = (name: string): string[] => {
  const out: string[] = [];
  for (const w of name.split(' ')) if (out.length && (out.at(-1)! + ' ' + w).length <= 13) out[out.length - 1] += ` ${w}`; else out.push(w);
  return out;
};
type Box = [number, number, number, number];
const crosses = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
/** The spot with the most room for a name: the farther from the shape's edge, the better. Null when the name does not fit. */
function roomFor(rs: Pt[][], lines: string[], taken: Box[]): Pt | null {
  if (!rs.length) return null;
  const hw = (Math.max(...lines.map((l) => l.length)) * CHAR) / 2, hh = (lines.length * LINE) / 2;
  // Inside the shape, and not in a hole: Lesotho is a hole in South Africa.
  const on = (x: number, y: number) => rs.reduce((n, r) => n + (inside(r, x, y) ? 1 : 0), 0) % 2 === 1;
  let best: Pt | null = null, most = -1;
  for (let y = hh + 4; y <= H - hh - 3; y += 6) for (let x = hw + 4; x <= W - hw - 4; x += 6) {
    if (!on(x, y) || taken.some((t) => crosses([x - hw, y - hh, x + hw, y + hh], t))) continue;
    // The corners and edge middles of the name have to be on the shape as well.
    if (!([[x - hw, y - hh], [x + hw, y - hh], [x - hw, y + hh], [x + hw, y + hh], [x, y - hh], [x, y + hh]] as Pt[]).every(([a, b]) => on(a, b))) continue;
    let near = Infinity;
    for (const r of rs) for (const [a, b] of r) near = Math.min(near, Math.hypot((a - x) / 1.6, b - y));
    if (near > most) { most = near; best = [Math.round(x), Math.round(y)]; }
  }
  return best;
}

/** The side of the small map of Africa, and how far it stands from the edge. */
const INSET = 84, EDGE = 7;
/** The corner where the small map covers least of the country, its city and its name. The scale bar has the bottom left. */
function cornerFor(shape: Pt[][], city: Box): Pt {
  const corners: Pt[] = [[W - EDGE - INSET, EDGE], [W - EDGE - INSET, H - EDGE - INSET], [EDGE, EDGE]];
  const cost = ([x, y]: Pt) => {
    let n = crosses([x - 4, y - 4, x + INSET + 4, y + INSET + 4], city) ? 200 : 0;
    for (let a = x; a <= x + INSET; a += 6) for (let b = y; b <= y + INSET; b += 6) if (shape.reduce((k, r) => k + (inside(r, a, b) ? 1 : 0), 0) % 2) n++;
    return n;
  };
  return corners.map((at) => ({ at, n: cost(at) })).sort((a, b) => a.n - b.n)[0].at;
}

const done = new Map<string, Locator>();
export function locatorOf(me: Place, all: Place[]): Locator {
  if (done.has(me.iso3)) return done.get(me.iso3)!;
  const byNum = new Map(all.map((c) => [c.num.padStart(3, '0'), c]));
  const num = me.num.padStart(3, '0');
  // Small countries need the finer borders.
  const size = km2(landsOf(world(false)).find((l) => l.num === num)?.parts ?? []);
  const list = landsOf(world(size < 60000));
  const mine = list.find((l) => l.num === num)!.parts.map(right);
  // Fit the map to the main parts, because far islets would shrink the country to a dot. The part with the city always counts.
  const near500 = (p: any) => apart(geoCentroid(p), [me.lon, me.lat]) * 6371 < 500;
  const close = size < 10000 ? mine.filter(near500) : mine;
  const biggest = Math.max(...close.map((p) => geoArea(p)));
  const main = close.filter((p) => geoArea(p) === biggest || (geoArea(p) >= 0.1 * biggest && near500(p)) || geoContains(p, [me.lon, me.lat]));
  const [lon, lat] = geoCentroid(together(main));
  const projection = geoAzimuthalEqualArea().rotate([-lon, -lat]).fitExtent([[PAD, PAD], [W - PAD, H - PAD]], together(main)).clipExtent([[0, 0], [W, H]]);
  const draw = (parts: any[]) => rings((ctx) => geoPath(projection, ctx)(together(parts)));
  const round = (v: number) => Math.round(v * 10) / 10;
  const [x, y] = projection([me.lon, me.lat])!.map(round);
  const side = x > W * 0.62 ? 'end' : 'start';
  const perPx = 6371 / projection.scale();
  const km = [5, 10, 20, 50, 100, 200, 500, 1000].findLast((k) => k / perPx <= W * 0.26) ?? 5;
  const px = Math.round(km / perPx);
  // Names keep clear of the scale bar and of the city.
  const wide = me.city.length * CHAR + 12;
  const cityBox: Box = [side === 'start' ? x - 6 : x - wide, y - 9, side === 'start' ? x + wide : x + 6, y + 9];
  const shape = draw(mine);
  const [ix, iy] = cornerFor(shape, cityBox);
  const taken: Box[] = [[0, H - 30, px + 24, H], cityBox, [ix - 5, iy - 5, ix + INSET + 5, iy + INSET + 5]];
  const reach = Math.hypot(W, H) / 2 / projection.scale() + 0.01;
  const inView = (p: any) => { const c = circleOf(p); return apart(c.at, [lon, lat]) < c.r + reach; };
  const beside = list.filter((l) => l.num !== num).flatMap((l) => {
    const parts = l.parts.filter(inView).map(right);
    if (!parts.length) return [];
    const rs = draw(parts);
    const d = toPath(rs, 0.7, 6);
    if (!d) return [];
    const c = byNum.get(l.num);
    const lines = c ? wrapName(c.name) : [];
    return [{ iso3: c?.iso3 ?? null, d, lines, at: c ? roomFor(rs.filter((r) => areaOf(r) > 60).map((r) => simpler(r, 1.5)), lines, taken) : null }];
  });
  const out: Locator = {
    w: W, h: H, d: toPath(shape, 0.45, size < 60000 ? 0.4 : 1.5), near: beside, city: { x, y, name: me.city, side }, bar: { km, px }, inset: { x: ix, y: iy },
    cropped: mine.some((p) => { const [a, b] = projection.clipExtent(null)(geoCentroid(p) as Pt)!; return a < 0 || b < 0 || a > W || b > H; }),
  };
  done.set(me.iso3, out);
  return out;
}

const IW = INSET, IH = INSET;
let continent: { d: string; at: (lon: number, lat: number) => Pt; shape: (num: string) => string } | undefined;
/** The outline of Africa for the corner of the map, the same on every page, and where one country lies on it. */
export function insetOf(me: Place, all: Place[]): Inset {
  if (!continent) {
    const w = load('countries-110m.json');
    const nums = new Set(all.map((c) => c.num.padStart(3, '0')));
    const land = merge(w, w.objects.countries.geometries.filter((g: any) => nums.has(numOf(g)) || g.properties.name === 'W. Sahara')) as any;
    // The islands that the coarse outline leaves out have to fit in as well.
    const projection = geoAzimuthalEqualArea().rotate([-18, -3]).fitExtent([[5, 2], [IW - 5, IH - 2]], together([land, { type: 'MultiPoint', coordinates: all.map((c) => [c.lon, c.lat]) }]));
    const draw = (g: any) => rings((ctx) => geoPath(projection, ctx)(g));
    continent = {
      d: toPath(draw(land), 0.35, 0.3), at: (lon, lat) => projection([lon, lat]) as Pt,
      shape: (num) => toPath(draw(together(landsOf(world(false)).find((l) => l.num === num)?.parts ?? [])), 0.25, 0.4),
    };
  }
  const num = me.num.padStart(3, '0');
  const dot = continent.at(me.lon, me.lat).map((v) => Math.round(v * 10) / 10) as Pt;
  return { w: IW, h: IH, d: continent.d, mine: continent.shape(num), dot, ring: km2(landsOf(world(false)).find((l) => l.num === num)?.parts ?? []) < 60000 };
}
