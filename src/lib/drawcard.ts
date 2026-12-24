/**
 * Draws a share picture, 1200 by 630. Letters are turned into shapes first, so the picture looks the same on any
 * machine, whatever typefaces it has. Used only while the site is built.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { geoAzimuthalEqualArea, geoPath } from 'd3-geo';
import opentype from 'opentype.js';
import sharp from 'sharp';
import { feature } from 'topojson-client';
import world from 'world-atlas/countries-110m.json';
import brand from '../data/brand.json';
import { countries } from './data';
import type { Card } from './cards';
import { site } from '../site';

const W = 1200, H = 630, FOOT = 78, GUT = 64;
const LOOK = {
  paper: { bg: '#f6f3ec', ink: '#14211c', soft: '#4c5952', accent: '#8a5006', land: '#dcd6c8', edge: '#f6f3ec', figure: '#0e5a48' },
  deep: { bg: '#0f2a23', ink: '#eef0ea', soft: '#a9b8b0', accent: '#e0a03c', land: '#24564a', edge: '#0f2a23', figure: '#eef0ea' },
};
const RAMP = { burden: ['#f6dcc9', '#edb794', '#dc8a5e', '#c25c36', '#96361a'], cover: ['#d6ece3', '#a3d5c3', '#63b69d', '#2a8f76', '#0b5f4c'], neutral: ['#e0e9f3', '#b4cdea', '#84aee0', '#538fd7', '#2370cd'] };

type Face = ReturnType<typeof opentype.parse>;
const open = (path: string): Face => { const b = readFileSync(join(process.cwd(), path)); return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const faces = {
  display: open('src/assets/fonts/share.woff'),
  italic: open('src/assets/fonts/share-italic.woff'),
  sans: open('node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff'),
  bold: open('node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-600-normal.woff'),
};
const n1 = (v: number) => String(Math.round(v * 10) / 10 || 0);
/** Path data written by hand: the library's own writer drops coordinates that are exactly zero. */
const outline = (commands: any[]) => commands.map((c) => (c.type === 'Z' ? 'Z' : c.type + [c.x1, c.y1, c.x2, c.y2, c.x, c.y].filter((v) => v !== undefined).map(n1).join(' '))).join('');
const wide = (face: Face, text: string, size: number) => face.getAdvanceWidth(text, size);
const write = (face: Face, text: string, x: number, y: number, size: number, fill: string) => `<path fill="${fill}" d="${outline(face.getPath(text, x, y, size).commands)}"/>`;
/** Breaks a text into lines no wider than `room`. */
function lines(face: Face, text: string, size: number, room: number): string[] {
  const out: string[] = [];
  for (const word of text.split(' ')) {
    const last = out.at(-1);
    if (last && wide(face, `${last} ${word}`, size) <= room) out[out.length - 1] = `${last} ${word}`;
    else out.push(word);
  }
  return out;
}
/** The largest size, from `sizes`, at which a text takes no more than `most` lines and no word is cut. */
function fitted(face: Face, text: string, sizes: number[], room: number, most: number): { size: number; rows: string[] } {
  for (const size of sizes) { const rows = lines(face, text, size, room); if (rows.length <= most && rows.every((r) => wide(face, r, size) <= room)) return { size, rows }; }
  return { size: sizes.at(-1)!, rows: lines(face, text, sizes.at(-1)!, room) };
}

const byNum = new Map(countries.map((c) => [c.num, c]));
const shapes = ((feature(world as any, (world as any).objects.countries) as any).features as any[]).flatMap((f) => {
  const c = byNum.get(String(f.id).padStart(3, '0')) ?? (f.properties.name === 'Somaliland' ? countries.find((x) => x.iso3 === 'SOM') : undefined);
  return c || f.properties.name === 'W. Sahara' ? [{ f, iso: c?.iso3 ?? '' }] : [];
});
const drawn = new Set(shapes.map((s) => s.iso));

/** Where the shades change, and the shades themselves. Many equal values (zero cases) leave fewer than five shades, and the key shows only those. */
function shades(m: NonNullable<Card['map']>): { cuts: number[]; ramp: string[] } {
  const vals = Object.values(m.values ?? {}).sort((a, b) => a - b), full = RAMP[m.ramp ?? 'burden'];
  const cuts = [...new Set([0.2, 0.4, 0.6, 0.8].map((q) => vals[Math.min(vals.length - 1, Math.floor(q * vals.length))]))].filter((c) => c > vals[0]);
  return { cuts, ramp: Array.from({ length: cuts.length + 1 }, (_, i) => full[Math.round((i * 4) / Math.max(1, cuts.length))]) };
}

function map(card: Card, box: [number, number, number, number]): string {
  const look = LOOK[card.look], m = card.map!;
  const place = geoAzimuthalEqualArea().rotate([-18, -3]).fitExtent([[box[0], box[1]], [box[0] + box[2], box[1] + box[3]]], { type: 'FeatureCollection', features: shapes.map((s) => s.f) } as any);
  const path = geoPath(place);
  const { cuts, ramp } = shades(m);
  const fill = (iso: string) => {
    if (m.one) return iso === m.one ? look.figure : look.land;
    const v = m.values?.[iso];
    return v === undefined ? look.land : ramp[cuts.filter((c) => v >= c).length];
  };
  const land = shapes.map(({ f, iso }) => `<path d="${(path(f) ?? '').replace(/(\.\d)\d+/g, '$1')}" fill="${fill(iso)}" stroke="${look.edge}" stroke-width="1.2"/>`).join('');
  const isles = countries.filter((c) => !drawn.has(c.iso3)).map((c) => { const [x, y] = place([c.lon, c.lat])!; return `<circle cx="${n1(x)}" cy="${n1(y)}" r="${m.one === c.iso3 ? 7 : 5}" fill="${fill(c.iso3)}"/>`; }).join('');
  // A country too small to be seen from a phone gets a ring around it.
  let ring = '';
  if (m.one) {
    const own = shapes.find((s) => s.iso === m.one), c = countries.find((x) => x.iso3 === m.one)!;
    if (!own || path.area(own.f) < 260) { const [x, y] = own ? path.centroid(own.f) : place([c.lon, c.lat])!; ring = `<circle cx="${n1(x)}" cy="${n1(y)}" r="22" fill="none" stroke="#b86e0e" stroke-width="4"/>`; }
  }
  return land + isles + ring;
}

const seal = (x: number, y: number, size: number, ink: string, point: string) =>
  `<g transform="translate(${x} ${y}) scale(${size / 100})"><path d="${brand.africa}" fill="${ink}"/><circle cx="${brand.home[0]}" cy="${brand.home[1]}" r="9" fill="${point}"/></g>`;

export function draw(card: Card): string {
  const look = LOOK[card.look], out: string[] = [`<rect width="${W}" height="${H}" fill="${look.bg}"/>`];
  const room = 610, floor = H - FOOT;
  out.push(map(card, card.map?.key ? [716, 44, 420, 430] : [716, 48, 420, 456]));
  const home = !card.kicker;
  const head = fitted(faces.display, card.title, card.figure ? [84, 76, 68, 60, 54, 48] : [82, 74, 66, 58, 52, 46], room, home ? 3 : card.figure ? 2 : 4);
  const under = card.line ? lines(faces.sans, card.line, 29, room) : [];
  // With a figure below, the title starts at the top. Without one, the words stand in the middle.
  const tall = (home ? 0 : 47) + head.size * (0.98 + 1.08 * (head.rows.length - 1)) + (under.length ? 26 + 42 * under.length : 0);
  let y = card.figure ? 92 : Math.max(92, (floor - tall) / 2 + 25);
  if (!home) { out.push(write(faces.bold, card.kicker, GUT, y, 25, look.accent)); y += 22; }
  for (const [i, row] of head.rows.entries()) {
    y += i ? head.size * 1.08 : head.size * 0.98;
    // The motto keeps its last word in gold italics, as on the home page.
    const cut = home && i === head.rows.length - 1 ? row.lastIndexOf(' ') + 1 : row.length;
    out.push(write(faces.display, row.slice(0, cut), GUT, y, head.size, look.ink));
    if (cut < row.length) out.push(write(faces.italic, row.slice(cut), GUT + wide(faces.display, row.slice(0, cut), head.size), y, head.size, look.accent));
  }
  y += 20;
  for (const row of under) { y += 42; out.push(write(faces.sans, row, GUT, y, 29, look.soft)); }
  if (card.figure) {
    const f = card.figure, note = lines(faces.sans, f.beside, 25, room), what = lines(faces.bold, f.what, 29, room);
    let b = floor - 38 - (note.length - 1) * 33;
    note.forEach((row, i) => out.push(write(faces.sans, row, GUT, b + i * 33, 25, look.soft)));
    b -= 38 + (what.length - 1) * 36;
    what.forEach((row, i) => out.push(write(faces.bold, row, GUT, b + i * 36, 29, look.ink)));
    out.push(write(faces.display, f.value, GUT - 4, b - 44, 112, look.figure));
    if (f.unit) out.push(write(faces.bold, f.unit, GUT + 10 + wide(faces.display, f.value, 112), b - 44, 34, look.figure));
  }
  if (card.map?.key) {
    const [low, high] = card.map.key, { ramp } = shades(card.map), sw = 34, total = wide(faces.sans, low, 20) + wide(faces.sans, high, 20) + sw * ramp.length + 24;
    let x = Math.min(926 - total / 2, W - GUT - total);
    const ky = floor - 38;
    out.push(write(faces.sans, low, x, ky, 20, look.soft)); x += wide(faces.sans, low, 20) + 12;
    ramp.forEach((c, i) => out.push(`<rect x="${n1(x + i * sw)}" y="${ky - 16}" width="${sw - 2}" height="18" fill="${c}"/>`)); x += sw * ramp.length + 12;
    out.push(write(faces.sans, high, x, ky, 20, look.soft));
  }
  // The foot: who publishes it, and when the figures were read.
  const deep = card.look === 'deep', by = floor + 49;
  out.push(`<rect y="${floor}" width="${W}" height="${FOOT}" fill="${deep ? '#0a201a' : '#0f2a23'}"/>`, seal(GUT, floor + 15, 48, '#eef0ea', '#e0a03c'), write(faces.bold, site.name, GUT + 62, by, 25, '#eef0ea'));
  if (card.foot) out.push(write(faces.sans, card.foot, W - GUT - wide(faces.sans, card.foot, 21), by, 21, '#a9b8b0'));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${out.join('')}</svg>`;
}

export const png = (card: Card): Promise<Buffer> => sharp(Buffer.from(draw(card))).png({ palette: true, colours: 96, dither: 0, effort: 4 }).toBuffer();
