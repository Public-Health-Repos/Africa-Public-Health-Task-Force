/**
 * Builds the first-level administrative boundaries (provinces, regions, counties)
 * used by the country atlas, in the same flat coordinates as the Africa map so the
 * page can zoom from the continent into a country without redrawing anything.
 *
 * Source: Natural Earth 10m "admin 1 states and provinces" (public domain).
 * Where Natural Earth is behind a country's current divisions, the NEWER table
 * below swaps in geoBoundaries (https://www.geoboundaries.org) for that country.
 * Run by hand when boundaries change:  node scripts/build-geo.mjs <path-to-geojson>
 * Without a path the file is downloaded. The newer boundaries are always downloaded.
 *
 * Writes public/geo/<iso3>.json (loaded when a visitor opens a country),
 * src/data/areas.json (names only, for tagging and search) and
 * src/data/atlas-base.json (country outlines for the continental view).
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { geoAzimuthalEqualArea, geoPath, geoArea, geoBounds, geoCentroid } from 'd3-geo';
import { feature, merge } from 'topojson-client';
import { topology } from 'topojson-server';
import { presimplify, simplify, quantile } from 'topojson-simplify';
import { labelled } from './lib/labels.mjs';

const SRC = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson';
const W = 560, H = 600;
const countries = JSON.parse(await readFile('src/data/countries.json', 'utf8'));
const byNum = new Map(countries.map((c) => [c.num, c]));
const iso = new Set(countries.map((c) => c.iso3));
const alias = { SDS: 'SSD', SOL: 'SOM' }; // Natural Earth codes for South Sudan and Somaliland

// The projection must match src/components/AfricaMap.astro exactly.
const w110 = JSON.parse(await readFile('node_modules/world-atlas/countries-110m.json', 'utf8'));
const fit = feature(w110, w110.objects.countries).features.filter((f) => byNum.has(String(f.id).padStart(3, '0')) || ['Somaliland', 'W. Sahara'].includes(f.properties.name));
const projection = geoAzimuthalEqualArea().rotate([-18, -3]).fitExtent([[6, 6], [W - 6, H - 6]], { type: 'FeatureCollection', features: fit });
const path = geoPath(projection).digits(2);
const r2 = (n) => Math.round(n * 100) / 100;
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Continental view: 50m outlines, sharper than the 110m map when zoomed.
const w50 = JSON.parse(await readFile('node_modules/world-atlas/countries-50m.json', 'utf8'));
const base = [];
for (const f of feature(w50, w50.objects.countries).features) {
  const c = byNum.get(String(f.id).padStart(3, '0')) ?? (f.properties.name === 'Somaliland' ? countries.find((x) => x.iso3 === 'SOM') : undefined);
  if (!c && f.properties.name !== 'W. Sahara') continue;
  const [[x0, y0], [x1, y1]] = path.bounds(f);
  base.push({ iso3: c?.iso3 ?? null, d: geoPath(projection).digits(1)(f), box: [x0, y0, x1, y1].map(r2) });
}
const drawn = new Set(base.map((b) => b.iso3));
const islands = countries.filter((c) => !drawn.has(c.iso3)).map((c) => { const [x, y] = projection([c.lon, c.lat]); return { iso3: c.iso3, x: r2(x), y: r2(y) }; });
await writeFile('src/data/atlas-base.json', JSON.stringify({ w: W, h: H, shapes: base, islands }));

const raw = JSON.parse(process.argv[2] ? await readFile(process.argv[2], 'utf8') : await (await fetch(SRC)).text());
const groups = {};
for (const f of raw.features) {
  const a = alias[f.properties.adm0_a3] ?? f.properties.adm0_a3;
  if (iso.has(a) && f.geometry) (groups[a] ??= []).push(f);
}

// ---------------------------------------------------------------------------
// Newer boundaries for countries whose divisions changed after Natural Earth.
// ---------------------------------------------------------------------------
const NE_CREDIT = 'Natural Earth (public domain)';
const GB = 'https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/main/releaseData/gbOpen';
const NEWER = {
  // Luanda and Bengo have had other borders since 2011. Natural Earth draws Luanda seven times too small.
  AGO: {
    level: 'ADM1', type: 'Province',
    credit: 'geoBoundaries, from the U.S. Census Bureau (public domain)',
    alt: {
      Bengo: ['Bengo Province'], Benguela: ['Benguella'], Bié: ['Provincia do Bie'], 'Cuando Cubango': ['Kuando Kubango'],
      'Cuanza Norte': ['Cuanza-Nord', 'Kwanza Norte', 'Cuanza Norte Province'], 'Cuanza Sul': ['Cuanza-Sud', 'Kwanza Sul'], Cunene: ['Cunene Province'],
      Huíla: ['Huila Province'], Luanda: ['Loanda', 'Luanda Province'], 'Lunda Norte': ['Lunda Norte Province'], Malanje: ['Malange', 'Malanje Province'],
      Namibe: ['Moçâmedes', 'Mossamedes', 'Namibe Province'], Uíge: ['Provincia do Uige', 'Uige'],
    },
  },
  KEN: {
    level: 'ADM1', type: 'County',
    credit: 'geoBoundaries, from the RCMRD GeoPortal (public domain)',
    rename: { Tharaka: 'Tharaka-Nithi' },
    alt: { 'Tharaka-Nithi': ['Tharaka', 'Tharaka Nithi'] },
  },
  GHA: {
    level: 'ADM1', type: 'Region',
    credit: 'geoBoundaries, from OpenStreetMap contributors (CC BY-SA 2.0)',
    clean: (n) => n.replace(/ Region$/, ''),
    alt: { 'North East': ['Northeast'] },
  },
  COD: {
    level: 'ADM1', type: 'Province',
    credit: 'geoBoundaries, from OpenStreetMap contributors (ODbL 1.0)',
    rename: { 'Central Kasai': 'Kasai-Central', 'Lower Uele': 'Bas-Uele', 'Upper Uele': 'Haut-Uele', 'Kongo-Central': 'Kongo Central' },
    alt: {
      'Kasai-Central': ['Central Kasai', 'Kasaï-Central', 'Kasai Central'], 'Bas-Uele': ['Lower Uele'], 'Haut-Uele': ['Upper Uele'],
      'Kongo Central': ['Bas-Congo', 'Kongo-Central'], 'North Kivu': ['Nord-Kivu'], 'South Kivu': ['Sud-Kivu'],
      'Haut-Lomami': ['Haut-Lomani'], Lomami: ['Lomani'], Tanganyika: ['Tanganyka'], Kasai: ['Kasaï'], 'Kasai-Oriental': ['Kasaï-Oriental'],
    },
  },
  BFA: {
    level: 'ADM1', type: 'Region',
    credit: 'geoBoundaries, from the World Bank (CC BY 4.0)',
    alt: { 'Boucle du Mouhoun': ['Boucle de Mouhoun'], Centre: ['Centre (including Ouagadougou)'] },
  },
  CIV: {
    level: 'ADM1', type: 'District',
    credit: 'geoBoundaries, from the World Bank Group and OCHA (CC BY 4.0)',
    rename: {
      "District Autonome D'Abidjan": 'Abidjan', 'District Autonome De Yamoussoukro': 'Yamoussoukro', Comoe: 'Comoé', Denguele: 'Denguélé',
      'Goh-Djiboua': 'Gôh-Djiboua', 'Sassandra-Marahoue': 'Sassandra-Marahoué', 'Valle Du Bandama': 'Vallée du Bandama',
    },
  },
  GMB: {
    level: 'ADM1', type: 'Local government area',
    credit: 'geoBoundaries, from the World Bank Data Catalog (CC BY 4.0)',
  },
  GIN: {
    level: 'ADM1', type: 'Region',
    credit: 'geoBoundaries, from the World Food Programme and OCHA (CC BY 3.0 IGO)',
    rename: { Boke: 'Boké', Labe: 'Labé', Nzerekore: 'Nzérékoré' },
    alt: { Nzérékoré: ["N'Zérékoré"] },
  },
  SLE: {
    level: 'ADM2', type: 'District',
    credit: 'geoBoundaries, from the Government of Sierra Leone and OCHA (CC BY 3.0 IGO)',
    alt: { 'Western Area Rural': ['Western Rural'], 'Western Area Urban': ['Western Urban'] },
  },
  BDI: {
    level: 'ADM1', type: 'Province',
    credit: 'geoBoundaries, from Wikimedia (CC0, public domain)',
    alt: { Karuzi: ['Karusi'] },
  },
  MDG: {
    level: 'ADM1', type: 'Region',
    credit: 'geoBoundaries, from OpenStreetMap contributors (ODbL 1.0)',
    rename: { 'Matsiatra Ambony': 'Haute Matsiatra' },
    alt: { 'Haute Matsiatra': ['Matsiatra Ambony'], "Amoron'i Mania": ["Anamoroni'i Mania"], Vakinankaratra: ['Vakinankarata'] },
  },
  // Uganda has no first-level provinces in everyday use: health surveys report
  // by 15 sub-regions, so districts are grouped into those.
  UGA: {
    level: 'ADM2', type: 'Sub-region',
    credit: 'geoBoundaries district boundaries (public domain), grouped into the 15 sub-regions used by the Uganda Demographic and Health Survey',
    groupBy: { survey: 'UG2016DHS', country: 'UG' },
    rename: { 'Bugisu/Elgon': 'Bugisu' },
    alt: { Bugisu: ['Elgon', 'Bugisu/Elgon'] },
  },
};
// Spellings the surveys use for areas that stay on Natural Earth.
const SPELLINGS = {
  RWA: { Southern: ['South'], Western: ['West'], Northern: ['North'], Eastern: ['East'], Kigali: ['Kigali City', 'City of Kigali'] },
  BEN: { Atakora: ['Atacora'], Kouffo: ['Couffo'], Littoral: ['Littoral (Cotonou)'] },
  MRT: { 'Hodh Ech Chargui': ['Hodh Echargui'], 'Hodh El Gharbi': ['Hodh Gharbi'] },
  LBR: { Montserrado: ['Montserrado incl. Monrovia'] },
  STP: { Príncipe: ['Região do Principe'] },
  LSO: { "Qacha's Nek": ["Qasha's Nek"] },
  ZWE: { Harare: ['Harare Chitungwiza'] },
  NGA: { 'Federal Capital Territory': ['FCT Abuja', 'FCT'] },
};
const getJson = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); return r.json(); };
// d3 reads a ring wound the "wrong" way as the whole globe minus the shape.
const rewind = (geom) => {
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  for (const poly of polys) if (geoArea({ type: 'Polygon', coordinates: poly }) > 2 * Math.PI) poly.forEach((ring) => ring.reverse());
  return geom;
};
const rings = (wkt) => [...wkt.matchAll(/\(([^()]+)\)/g)].map((m) => m[1].split(',').map((p) => p.trim().split(/\s+/).map(Number)));
const inside = ([x, y], list) => {
  let hit = false;
  for (const ring of list) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};
async function newer(iso3) {
  const spec = NEWER[iso3];
  const gj = await getJson(`${GB}/${iso3}/${spec.level}/geoBoundaries-${iso3}-${spec.level}_simplified.geojson`);
  let feats = gj.features.filter((f) => f.geometry).map((f) => ({ type: 'Feature', properties: { name: f.properties.shapeName }, geometry: rewind(f.geometry) }));
  if (spec.groupBy) {
    // Give each district to the survey region that holds its centre, then merge.
    const { survey, country } = spec.groupBy;
    const geo = (await getJson(`https://api.dhsprogram.com/rest/dhs/geometry/${country}?f=json&perpage=500`)).Data.filter((r) => r.SurveyId === survey && String(r.LevelRank) === '1');
    const lab = (await getJson(`https://api.dhsprogram.com/rest/dhs/data?surveyIds=${survey}&indicatorIds=FE_FRTR_W_TFR&breakdown=subnational&f=json&perpage=500&returnFields=CharacteristicLabel,RegionId`)).Data;
    const label = new Map(lab.map((r) => [r.RegionId, String(r.CharacteristicLabel).replace(/^\.+/, '').trim()]));
    const regions = geo.map((r) => ({ name: label.get(r.RegionID), rings: rings(r.Coordinates) })).filter((r) => r.name);
    const centre = (f) => { const [[x0, y0], [x1, y1]] = geoBounds(f); const c = geoCentroid(f); return [c, [(x0 + x1) / 2, (y0 + y1) / 2]]; };
    const dist = (p, r) => Math.min(...r.rings.flat().map(([x, y]) => (x - p[0]) ** 2 + (y - p[1]) ** 2));
    const topo = topology({ a: { type: 'FeatureCollection', features: feats } }, 1e6);
    const bucket = new Map();
    topo.objects.a.geometries.forEach((g, i) => {
      const pts = centre(feats[i]);
      const home = regions.find((r) => inside(pts[0], r.rings)) ?? regions.find((r) => inside(pts[1], r.rings)) ?? regions.slice().sort((a, b) => dist(pts[0], a) - dist(pts[0], b))[0];
      (bucket.get(home.name) ?? bucket.set(home.name, []).get(home.name)).push(g);
    });
    feats = [...bucket].map(([name, geoms]) => ({ type: 'Feature', properties: { name }, geometry: merge(topo, geoms) }));
    console.log(`${iso3}: ${gj.features.length} districts grouped into ${feats.length} of ${regions.length} survey regions`);
  }
  return feats.map((f) => {
    let name = (spec.clean ? spec.clean(f.properties.name) : f.properties.name).trim();
    name = spec.rename?.[name] ?? name;
    return { ...f, properties: { name_en: name, type_en: spec.type, name_alt: (spec.alt?.[name] ?? []).join('|') } };
  });
}

await mkdir('public/geo', { recursive: true });
const names = {};
let bytes = 0;
for (const c of countries) {
  let feats = groups[c.iso3] ?? [];
  let credit = NE_CREDIT;
  if (NEWER[c.iso3]) {
    try {
      feats = await newer(c.iso3);
      credit = NEWER[c.iso3].credit;
      console.log(`${c.iso3}: ${feats.length} areas from newer boundaries`);
    } catch (err) {
      console.warn(`${c.iso3}: newer boundaries unavailable (${err.message}); using Natural Earth`);
    }
  }
  if (!feats.length) { console.warn('no boundaries for', c.iso3); continue; }
  // Share borders between neighbours, then drop detail the screen cannot show.
  let topo = presimplify(topology({ a: { type: 'FeatureCollection', features: feats } }, 1e5));
  let keep = feats.length > 60 ? 0.9 : feats.length > 25 ? 0.82 : 0.72;
  let out;
  // Detailed sources need a firmer hand to stay light on a phone connection.
  for (;;) {
    out = feature(simplify(topo, quantile(topo, keep)), topo.objects.a).features;
    const weight = out.reduce((n, f) => n + (path(f)?.length ?? 0), 0);
    if (weight < 80000 || keep < 0.02) break;
    keep *= 0.8; // keep a smaller share of the points
  }
  const seen = new Map();
  const areas = [];
  let box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const f of out) {
    const p = f.properties;
    const d = path(f);
    if (!d) continue;
    const name = (p.name_en || p.name || p.gn_name || '').trim();
    if (!name) continue;
    let id = slug(name);
    seen.set(id, (seen.get(id) ?? 0) + 1);
    if (seen.get(id) > 1) id += `-${seen.get(id)}`;
    const [[x0, y0], [x1, y1]] = path.bounds(f);
    box = [Math.min(box[0], x0), Math.min(box[1], y0), Math.max(box[2], x1), Math.max(box[3], y1)];
    const [cx, cy] = path.centroid(f);
    const alt = [p.name, p.name_alt, p.name_local, p.gn_name, p.woe_name, ...(SPELLINGS[c.iso3]?.[name] ?? [])].flatMap((s) => (s ? String(s).split('|') : [])).map((s) => s.trim()).filter((s) => s && s !== name);
    areas.push(labelled(c.iso3, { id, name, type: p.type_en || 'Area', alt: [...new Set(alt)], d, c: [r2(cx), r2(cy)], box: [x0, y0, x1, y1].map(r2), km2: Math.round(geoArea(f) * 6371 * 6371), fill: path.area(f) / (Math.max(x1 - x0, 0.01) * Math.max(y1 - y0, 0.01)) }));
  }
  // Frame the country on its main landmass. A few small, far-off islands
  // (Rodrigues, Agaléga, Annobón) would otherwise shrink the mainland to a dot.
  // They are still drawn and can be picked from the list.
  const union = (list) => list.reduce((b, a) => [Math.min(b[0], a.box[0]), Math.min(b[1], a.box[1]), Math.max(b[2], a.box[2]), Math.max(b[3], a.box[3])], [Infinity, Infinity, -Infinity, -Infinity]);
  const size = (b) => Math.max(b[2] - b[0], 0.01) * Math.max(b[3] - b[1], 0.01);
  const total = areas.reduce((n, a) => n + a.km2, 0) || 1;
  let core = areas.slice();
  let dropped = 0;
  for (;;) {
    if (core.length < 2) break;
    const now = size(union(core));
    let best = null;
    for (const a of core) {
      // Droppable if it is a small share of the land, or a scatter of islets
      // (land filling under 2% of the box that holds it, as with Seychelles' outer islands).
      const scatter = a.fill < 0.02;
      if (!scatter && a.km2 / total > 0.08) continue;
      const s = size(union(core.filter((x) => x !== a)));
      if (!best || s < best.s) best = { a, s, scatter };
    }
    if (!best || best.s > now * 0.45) break;
    if (!best.scatter) {
      if (dropped + best.a.km2 / total > 0.15) break;
      dropped += best.a.km2 / total;
    }
    core = core.filter((x) => x !== best.a);
  }
  if (core.length < areas.length) {
    console.log(`${c.iso3}: framed without ${areas.filter((a) => !core.includes(a)).map((a) => a.name).join(', ')}`);
    box = union(core);
  }
  areas.sort((a, b) => a.name.localeCompare(b.name));
  const json = JSON.stringify({ iso3: c.iso3, box: box.map(r2), credit, areas: areas.map(({ alt, fill, ...a }) => a) });
  bytes += json.length;
  await writeFile(`public/geo/${c.slug}.json`, json);
  names[c.iso3] = { box: box.map(r2), credit, areas: areas.map(({ id, name, type, alt }) => ({ id, name, type, alt })) };
}
await writeFile('src/data/areas.json', JSON.stringify(names));
console.log(`${Object.keys(names).length} countries, ${Object.values(names).reduce((n, v) => n + v.areas.length, 0)} areas, ${(bytes / 1024).toFixed(0)} KB of boundaries`);
