/**
 * Draws the task force seal and its small partner mark.
 *   node scripts/build-logo.mjs
 * Writes src/data/brand.json (shapes the site inlines), public/brand/*.svg (files to download) and the icons for a phone's home screen.
 * The lettering is converted to outlines, so the files look the same on any machine.
 */
import { geoAzimuthalEqualArea, geoPath } from 'd3-geo';
import { merge } from 'topojson-client';
import opentype from 'opentype.js';
import sharp from 'sharp';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const at = (p) => new URL(p, import.meta.url);
const world = JSON.parse(readFileSync(at('../node_modules/world-atlas/countries-110m.json')));
const countries = JSON.parse(readFileSync(at('../src/data/countries.json')));
const r1 = (n) => Math.round(n * 10) / 10;

// ---- Africa as one outline, in a 100 x 100 box, with the Copperbelt, where the task force was founded, located on it ----
const nums = new Set(countries.map((c) => c.num));
const land = merge(world, world.objects.countries.geometries.filter((g) => nums.has(String(g.id).padStart(3, '0')) || ['Somaliland', 'W. Sahara'].includes(g.properties.name)));
const proj = geoAzimuthalEqualArea().rotate([-18, -3]).fitExtent([[0, 0], [100, 100]], land);
const africa = geoPath(proj)(land).replace(/(\d+\.\d)\d+/g, '$1');
const [lx, ly] = proj([28.64, -12.97]); // Ndola, Copperbelt Province, Zambia

// ---- Lettering on a circle, as outlines ----
const buf = readFileSync(at('../node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff'));
const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const C = 120; // centre of the 240 x 240 seal
const SIZE = 13.2, TRACK = 2.7, BAND = 93; // letter size, spacing, and the radius the letters sit around
const cap = (font.tables.os2.sCapHeight / font.unitsPerEm) * SIZE;
const n2 = (v) => String(Math.round(v * 100) / 100 || 0);
/** Path data written by hand: the library's own writer drops coordinates that are exactly zero. */
const outline = (path) =>
  path.commands
    .map((c) => (c.type === 'Z' ? 'Z' : c.type + [c.x1, c.y1, c.x2, c.y2, c.x, c.y].filter((v) => v !== undefined).map(n2).join(' ')))
    .join('');
function ring(text, top) {
  const adv = [...text].map((ch) => (font.charToGlyph(ch).advanceWidth / font.unitsPerEm) * SIZE + TRACK);
  const total = adv.reduce((a, b) => a + b, 0);
  const R = top ? BAND - cap / 2 : BAND + cap / 2; // baseline radius
  let s = -total / 2;
  const out = [];
  [...text].forEach((ch, i) => {
    const mid = s + adv[i] / 2;
    s += adv[i];
    if (ch === ' ') return;
    const a = top ? -Math.PI / 2 + mid / BAND : Math.PI / 2 - mid / BAND;
    const d = outline(font.getPath(ch, -(adv[i] - TRACK) / 2, 0, SIZE));
    out.push(`<path transform="translate(${r1(C + R * Math.cos(a))} ${r1(C + R * Math.sin(a))}) rotate(${r1((a * 180) / Math.PI + (top ? 90 : -90))})" d="${d}"/>`);
  });
  return { svg: out.join(''), half: total / 2 / BAND };
}
const topText = ring('AFRICA PUBLIC HEALTH TASK FORCE', true);
const botText = ring('ZAMBIA · EST. 2026', false);
// A small dot in the middle of each gap between the two lines of lettering.
const gap = (-Math.PI / 2 + topText.half + (Math.PI / 2 - botText.half)) / 2;
const dots = [gap, Math.PI - gap].map((a) => `<circle cx="${r1(C + BAND * Math.cos(a))}" cy="${r1(C + BAND * Math.sin(a))}" r="2.3"/>`).join('');

// ---- Shapes ----
const K = 1.2; // Africa scale inside the seal
const AX = C - 50 * K - 2, AY = C - 50 * K + 1;
const brand = {
  africa,
  home: [r1(lx), r1(ly)],
  seal: { africa: `translate(${AX} ${AY}) scale(${K})`, point: [r1(AX + lx * K), r1(AY + ly * K)], lettering: topText.svg + botText.svg, dots },
};
/** The seal. `fg` is the ink, `ac` the accent; rings are cut out, so it sits on any background. */
export const seal = (fg, ac, id = 's') => {
  const [px, py] = brand.seal.point;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" role="img" aria-label="Seal of the Africa Public Health Task Force">
<mask id="${id}"><path d="${africa}" transform="${brand.seal.africa}" fill="#fff"/><g fill="none" stroke="#000" stroke-width="3.1">${[13, 26, 39, 52, 65, 78, 91].map((r) => `<circle cx="${px}" cy="${py}" r="${r}"/>`).join('')}</g></mask>
<g fill="none" stroke="${fg}"><circle cx="120" cy="120" r="116.5" stroke-width="3.6"/><circle cx="120" cy="120" r="110.2" stroke-width="1.1"/><circle cx="120" cy="120" r="76" stroke-width="1.3"/></g>
<g fill="${fg}">${brand.seal.lettering}</g><g fill="${ac}">${dots}</g>
<rect width="240" height="240" fill="${fg}" mask="url(#${id})"/>
<circle cx="${px}" cy="${py}" r="5.4" fill="${ac}"/>
</svg>`;
};
/** The partner mark for small sizes: one ring, Africa, the watched point. */
const MK = 0.74, MX = 50 - 50 * MK - 1, MY = 50 - 50 * MK + 0.5;
brand.mark = { africa: `translate(${MX} ${MY}) scale(${MK})`, point: [r1(MX + lx * MK), r1(MY + ly * MK)] };
export const mark = (fg, ac, id = 'm', bg = '') => {
  const [px, py] = brand.mark.point;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img" aria-label="Africa Public Health Task Force">
${bg}<mask id="${id}"><path d="${africa}" transform="${brand.mark.africa}" fill="#fff"/><g fill="none" stroke="#000" stroke-width="3.4">${[12, 24, 36].map((r) => `<circle cx="${px}" cy="${py}" r="${r}"/>`).join('')}</g></mask>
<circle cx="50" cy="50" r="46.5" fill="none" stroke="${fg}" stroke-width="4"/>
<rect width="100" height="100" fill="${fg}" mask="url(#${id})"/>
<circle cx="${px}" cy="${py}" r="5" fill="${ac}"/>
</svg>`;
};

const GREEN = '#0e5a48', PAPER = '#f6f3ec', DEEP = '#0f2a23', AMBER = '#c87f14', AMBER_L = '#e0a040', INK = '#14211c';
mkdirSync(at('../public/brand/'), { recursive: true });
const save = (name, svg) => writeFileSync(at(`../public/brand/${name}`), svg);
save('seal.svg', seal(GREEN, AMBER));
save('seal-on-dark.svg', seal(PAPER, AMBER_L));
save('seal-one-colour.svg', seal(INK, INK));
save('mark.svg', mark(GREEN, AMBER));
save('mark-on-dark.svg', mark(PAPER, AMBER_L));
/** A badge for our products to carry on their own sites: "A product of the Africa Public Health Task Force". */
const badge = (fg, ac, bg, line) => {
  const [px, py] = brand.mark.point;
  const small = outline(font.getPath('A PRODUCT OF THE', 0, 0, 9.5, { letterSpacing: 0.16 }));
  const big = outline(font.getPath('Africa Public Health Task Force', 0, 0, 15.5, { letterSpacing: -0.01 }));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 372 64" role="img" aria-label="A product of the Africa Public Health Task Force">
<rect x="0.75" y="0.75" width="370.5" height="62.5" rx="31.25" fill="${bg}" stroke="${line}" stroke-width="1.5"/>
<g transform="translate(9 9) scale(0.46)"><mask id="b"><path d="${africa}" transform="${brand.mark.africa}" fill="#fff"/><g fill="none" stroke="#000" stroke-width="3.4">${[12, 24, 36].map((r) => `<circle cx="${px}" cy="${py}" r="${r}"/>`).join('')}</g></mask>
<circle cx="50" cy="50" r="46.5" fill="none" stroke="${fg}" stroke-width="4"/><rect width="100" height="100" fill="${fg}" mask="url(#b)"/><circle cx="${px}" cy="${py}" r="5" fill="${ac}"/></g>
<path transform="translate(68 26)" d="${small}" fill="${fg}" opacity="0.7"/><path transform="translate(68 46)" d="${big}" fill="${fg}"/>
</svg>`;
};
save('product-badge.svg', badge(GREEN, AMBER, '#fffdf9', '#c9c2b1'));
save('product-badge-on-dark.svg', badge(PAPER, AMBER_L, DEEP, '#37473f'));
writeFileSync(at('../public/favicon.svg'), mark(PAPER, AMBER_L, 'm', `<rect width="100" height="100" rx="22" fill="${DEEP}"/>`));
// A phone's home screen. Android cuts the second icon to a shape of its own, so there the mark keeps to the middle.
const icon = (name, svg, size) => sharp(Buffer.from(svg), { density: 0.72 * size }).resize(size, size).png({ compressionLevel: 9 }).toFile(new URL(`../public/${name}`, import.meta.url).pathname);
await icon('icon-192.png', mark(PAPER, AMBER_L, 'm', `<rect width="100" height="100" rx="22" fill="${DEEP}"/>`), 192);
await icon('icon-512.png', mark(PAPER, AMBER_L, 'm', `<rect width="100" height="100" rx="22" fill="${DEEP}"/>`), 512);
await icon('icon-cut-512.png', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${DEEP}"/>${mark(PAPER, AMBER_L).replace('<svg ', '<svg x="14" y="14" width="72" height="72" ')}</svg>`, 512);
writeFileSync(at('../src/data/brand.json'), JSON.stringify(brand));
console.log('Seal and mark written to public/brand/, favicon and src/data/brand.json. Home point at', brand.home);
