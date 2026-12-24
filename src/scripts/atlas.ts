/**
 * Country atlas behaviour: zoom from the continent into a country, draw its provinces, colour them by what a survey
 * found or by what has clearly changed since the one before, and fill the panel. Markup is in src/components/Atlas.astro.
 *
 * What the surveys found, how sure it is and which changes are clear was worked out in the build (src/lib/survey.ts).
 * The map, the list and the sentences here all read that one result, so they cannot disagree.
 *
 * The view lives in the address bar (?c=zmb&a=copperbelt&m=hiv&v=change&t=inside), so any view can be shared,
 * bookmarked or linked to from a briefing. Every choice is one step for the Back button.
 */
import { bare, sayLimit } from '../lib/atmost.ts';
import { exact } from '../lib/chartwords.ts';
import { capital, inWords, listed, theName } from '../lib/format.ts';
import { closeTo, placeOf, ranked, regionId, shades, told, tone, unpack, unpackNation, type Found, type Nation, type SurveyResults, type Told, type Why } from '../lib/survey.ts';
import { PARTLY, areaName, caution, changeWord, kindOf, kindWords, mainKind, many as plural, sayChanges, sayMissing, sayMonths, sayNation, sayNoSurvey, sayPart, sayPlace, sayRegion, sayRegionChange, sayWhole, sayWhy, unitOf, type Kind, type Measure, type Setting } from '../lib/surveywords.ts';
import { arrows } from './maparrows';
import { asksFor } from '../lib/match';
import { mine } from './mine';

/** `cond`: what the figure counts or takes as given, or why it is not rated (conditions.ts). */
interface Figure { key: string; label: string; unit: string; v: string; y: number; range?: string; words: string; tone: string; cond?: string; reported?: true; from?: string; s: [number, number][] }
interface People { key: string; label: string; unit: string; d: number; v: number; y: number; s?: [number, number][] }
interface Writing { t: string; h: string; date: string; kind: string; by: string; areas: string[]; names: string[] }
interface CountryData {
  iso3: string; slug: string; name: string; region: string; profile: string; brief: string;
  story: string[]; hundred: { key: string; n: number; exact: number; of: string; text: string; tone: string; year: number; note?: string }[];
  demog: People[]; figures: { group: string; items: Figure[] }[];
  notices: { disease: string; date: string; first: string; n: number; url: string; shared: boolean; scope: 'country' | 'region' | 'world'; about?: string; over?: true }[];
  writing: Writing[]; africaWide: number; limits: string[]; sub: SurveyResults | null; sources: Record<string, string>;
}
interface Area { id: string; name: string; type: string; d: string; c: [number, number]; box: number[]; km2: number }
interface Geo { box: number[]; areas: Area[] }
interface Meta { iso3: string; slug: string; name: string; region: string; box: number[] | null }
interface Layer { key: string; label: string; year: number; ramp: string; legend: [number, string][]; unit: string; v: Record<string, [number, string]>; say: string[] }
/** One measure in the open country: the newest survey, the one it can be compared with, and every region. */
interface View { m: Measure; survey: Survey; before: Survey | null; why: Why | null; doubt?: string; regions: Found[]; set: Setting }
type Survey = SurveyResults['surveys'][string];
/** What a bar or a pair of dots shows: a region, or the whole country. */
type Bar = Pick<Found, 'value' | 'lo' | 'hi' | 'was' | 'change'>;

/** Places around the middle of an area, nearest first, in lines of text. */
const AROUND = Array.from({ length: 81 }, (_, k) => [(k % 9) - 4, Math.floor(k / 9) - 4]).filter(([i, j]) => i || j).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));

const root = document.querySelector<HTMLElement>('[data-atlas]');
if (root) init(root);

function init(el: HTMLElement) {
  const $ = <T extends Element = HTMLElement>(k: string) => el.querySelector<T>(`[data-a="${k}"]`)!;
  const cfg = JSON.parse($('data').textContent!) as { root: string; countries: Meta[]; /** The colour and the words of each country with a recent notice. */ notice: Record<string, [string, string]>; layers: Layer[]; notices: string[] };
  const svg = $<SVGSVGElement>('svg');
  const [gBase, gAreas, gRing, gLabels] = ['base', 'areas', 'ring', 'labels'].map((k) => $<SVGGElement>(k));
  const hatch = $<SVGPatternElement>('hatch'), stripes = $<SVGPatternElement>('stripes');
  const [mapbox, legend, sayBox, acts, when, home, pane] = ['mapbox', 'legend', 'say', 'acts', 'when', 'home', 'detail'].map((k) => $(k));
  const [selCountry, selArea, selLayer, selMeasure] = ['country', 'area', 'layer', 'measure'].map((k) => $<HTMLSelectElement>(k));
  const [btnMore, btnOut] = [...acts.querySelectorAll<HTMLButtonElement>('button')];
  const FULL = svg.getAttribute('viewBox')!.split(' ').map(Number);
  const homeLegend = legend.innerHTML;
  const bySlug = new Map(cfg.countries.map((c) => [c.slug, c]));
  const byIso = new Map(cfg.countries.map((c) => [c.iso3, c]));
  const cache = new Map<string, Promise<[CountryData, Geo]>>();
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const NS = 'http://www.w3.org/2000/svg';

  /** `v`: '' for the newest survey, 'change' for the change since the one before. `by`: the layer of the continental map. */
  const state = { c: '', a: '', m: '', v: '', t: 'overview', by: '' };
  let cur: { data: CountryData; geo: Geo } | null = null;
  let views = new Map<string, View | null>();

  // ---------- small helpers ----------
  const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);
  const p = (t: string, cls = '') => (t ? `<p${cls && ` class="${cls}"`}>${esc(t)}</p>` : '');
  const num = (v: number, d = 0) => exact(v, d, true);
  const big = (v: number) => (v >= 1e9 ? `${num(v / 1e9, 2)} billion` : v >= 1e6 ? `${num(v / 1e6, 1)} million` : num(v));
  const day = (iso: string) => new Date(iso + (iso.length === 10 ? 'T00:00:00Z' : '')).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const soften = (l: string) => (/^[A-Z][a-z]/.test(l) ? l[0].toLowerCase() + l.slice(1) : l);
  const spark = (s: [number, number][] | undefined) => {
    if (!s || s.length < 3) return '';
    const xs = s.map((q) => q[0]), ys = s.map((q) => bare(q[1]));
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const px = (x: number) => (((x - x0) / (x1 - x0 || 1)) * 116 + 2).toFixed(1);
    const py = (y: number) => (26 - ((y - y0) / (y1 - y0 || 1)) * 22).toFixed(1);
    const [first, last] = [s[0], s.at(-1)!];
    // WHO's "<0.1" is read out as "under 0.1".
    const said = ([x, v]: [number, number]) => `${sayLimit(v, exact(v, 1))} in ${x}`;
    return `<svg class="spark" viewBox="0 0 120 30" preserveAspectRatio="none" role="img" aria-label="${said(first)}, ${said(last)}"><path d="M${s.map((q, i) => `${px(q[0])} ${py(ys[i])}`).join('L')}"/><circle cx="${px(last[0])}" cy="${py(ys.at(-1)!)}" r="2.4"/></svg><span class="atlas-years">${x0} to ${x1}</span>`;
  };
  /** Change something above an element and keep the element where the reader touched it. */
  const steady = (at: Element | null | undefined, act: () => void) => {
    const y = at?.getBoundingClientRect().top ?? 0;
    act();
    if (at?.isConnected) scrollBy({ top: at.getBoundingClientRect().top - y, behavior: 'instant' });
  };

  // ---------- what the surveys found ----------
  const areaOf = (id: string) => cur?.geo.areas.find((a) => a.id === id);
  const viewOf = (key: string): View | null => {
    const sub = cur?.data.sub;
    const found = sub?.results[key];
    if (!found) return null;
    let v = views.get(key);
    if (!v) {
      const iso = cur!.data.iso3;
      const regions = found.r.map(unpack);
      const [survey, before] = [sub.surveys[found.s], found.b ? sub.surveys[found.b] : null];
      const kind = kindWords(iso, ranked(regions).map((r) => (r.area ? areaOf(r.area)?.type ?? null : null)));
      v = { m: sub.catalogue.find((m) => m.key === key)!, survey, before, why: found.y, doubt: found.d, regions, set: { kind, type: (r) => (r.area ? kindOf(iso, areaOf(r.area)?.type) : null), year: survey.year, then: before?.year, whole: found.w ? unpackNation(found.w) : null } };
      views.set(key, v);
    }
    return v;
  };
  const find = (v: View | null, id: string) => v?.regions.find((r) => regionId(r) === id);
  const changing = (v: View | null) => !!v?.before && state.v === 'change';
  const nameOf = (id: string): string => areaOf(id)?.name ?? cur?.data.sub?.catalogue.map((m) => find(viewOf(m.key), id)).find(Boolean)?.name ?? '';
  /** Figures that stand in a column keep their last zero, so that they line up. */
  const col = (m: Measure, v: number) => `${num(v, m.decimals)}${m.unit.startsWith('%') ? '%' : ''}`;
  const colour = (m: Measure, c: Told) => { const t = tone(m, c); return c === 'apart' || c === 'unknown' ? 'q0' : c === 'none' ? 'c-none' : t ? `c-${t}` : `c-${c}`; };
  /** The survey drew regions of its own, which our map cannot show. */
  const drewOthers = (v: View) => v.regions.some((r) => !r.area);
  /** Beside a region of which a survey reached only a part. With two surveys on the screen, it says which one. */
  const partlyIn = (r: Found, v: View, change: boolean) => (r.part ? `${PARTLY}${change ? ` in ${v.survey.year}` : ''}` : change && r.partThen && v.before ? `${PARTLY} in ${v.before.year}` : '');
  const MARK: Record<string, string> = { rise: '▲', fall: '▼' };
  /** Green where more is better, red where more is a burden, blue where neither is true. */
  const rampOf = (m?: Measure) => (m?.dir === 'better' ? 'cover' : m?.dir === 'neutral' ? 'neutral' : 'burden');

  // ---------- map ----------
  let view = FULL.slice();
  let raf = 0;
  /** Map units for one pixel on this screen. Letters, stripes and marks keep their size on the screen at every zoom. */
  let unit = 1;
  const draw = (box: number[]) => {
    svg.setAttribute('viewBox', box.map((n) => n.toFixed(2)).join(' '));
    const r = svg.getBoundingClientRect();
    unit = r.width && r.height ? Math.max(box[2] / r.width, box[3] / r.height) : 1;
    svg.style.setProperty('--px', unit.toFixed(4));
    hatch.setAttribute('patternTransform', `rotate(45) scale(${(unit * 0.72).toFixed(4)})`);
    stripes.setAttribute('patternTransform', `rotate(-45) scale(${(unit * 0.72).toFixed(4)})`);
  };
  const setView = (box: number[], animate = true) => {
    cancelAnimationFrame(raf);
    const from = view.slice();
    view = box.slice();
    gLabels.replaceChildren();
    if (!animate || calm.matches) { draw(box); labels(); return; }
    const t0 = performance.now();
    const step = (now: number) => {
      // A busy browser can hand over the time of a picture that began before we did.
      const k = Math.min(1, Math.max(0, now - t0) / 650);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      draw(from.map((v, i) => v + (box[i] - v) * e));
      if (k < 1) raf = requestAnimationFrame(step); else labels();
    };
    raf = requestAnimationFrame(step);
  };
  /** Pad a bounding box and give it the map's own proportions, so nothing is cut off. */
  const frame = (b: number[], pad = 0.14) => {
    let w = Math.max(b[2] - b[0], 6), h = Math.max(b[3] - b[1], 6);
    const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    w *= 1 + pad * 2; h *= 1 + pad * 2;
    const r = svg.getBoundingClientRect();
    const ratio = r.width > 40 && r.height > 40 ? r.width / r.height : FULL[2] / FULL[3];
    if (w / h > ratio) h = w / ratio; else w = h * ratio;
    return [cx - w / 2, cy - h / 2, w, h];
  };
  /** Bring the chosen area into view without losing the rest of the country. */
  const goal = () => {
    const meta = bySlug.get(state.c);
    if (!meta?.box) return FULL;
    const a = areaOf(state.a);
    const b = cur?.geo.box ?? meta.box;
    return a ? frame([0, 1, 2, 3].map((i) => a.box[i] * 0.55 + b[i] * 0.45), 0.1) : frame(b);
  };

  /** Where the name of an area goes: on its largest part. An area of several islands has its middle in the sea. */
  const spot = (a: Area): { c: number[]; box: number[] } => {
    const parts = a.d.split('M').slice(1);
    if (parts.length < 2) return a;
    let best = { size: -1, c: a.c as number[], box: a.box };
    for (const part of parts) {
      const n = part.match(/-?[\d.]+/g)!.map(Number);
      const xs = n.filter((_, i) => i % 2 === 0), ys = n.filter((_, i) => i % 2);
      let size = 0, cx = 0, cy = 0;
      xs.forEach((x, i) => {
        const j = (i + 1) % xs.length, k = x * ys[j] - xs[j] * ys[i];
        size += k; cx += (x + xs[j]) * k; cy += (ys[i] + ys[j]) * k;
      });
      if (Math.abs(size) > best.size) best = { size: Math.abs(size), c: size ? [cx / (3 * size), cy / (3 * size)] : [xs[0], ys[0]], box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
    }
    return best;
  };
  const pen = document.createElement('canvas').getContext('2d')!;
  /** The names of the areas: 12 pixels high at every zoom, the largest areas first, and never one name over another. */
  const labels = () => {
    gLabels.replaceChildren();
    if (!cur) return;
    const v = viewOf(state.m);
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const size = 0.75 * rem;
    pen.font = `500 ${size}px ${getComputedStyle(svg).fontFamily}`;
    const wide = (s: string) => pen.measureText(s).width * unit;
    const line = size * 1.15 * unit;
    const taken: number[][] = [];
    const free = (b: number[]) => taken.every((t) => b[2] <= t[0] || b[0] >= t[2] || b[3] <= t[1] || b[1] >= t[3]);
    const inView = (x: number, half: number) => Math.min(Math.max(x, view[0] + half + 3 * unit), view[0] + view[2] - half - 3 * unit);
    const order = cur.geo.areas.slice().sort((a, b) => Number(b.id === state.a) - Number(a.id === state.a) || b.km2 - a.km2);
    for (const a of order) {
      const own = a.id === state.a;
      const { c, box: part } = spot(a);
      const mark = changing(v) ? MARK[find(v, a.id)?.change ?? ''] ?? '' : '';
      const room = (part[2] - part[0]) * (own ? 9 : 1.35);
      // On a map of states, "Kano" is enough.
      const name = a.name.replace(/ (State|Province|Region|County|District|Department|Governorate)$/, '');
      const broken = name.replace(/[ -](?=[^ -]{3,}$)/, (gap) => `${gap === '-' ? '-' : ''}\n`).split('\n');
      const whole = [`${mark && `${mark} `}${name}`];
      const ways: { lines: string[]; under?: boolean }[] = [{ lines: whole }];
      if (broken.length > 1) ways.push({ lines: [`${mark && `${mark} `}${broken[0]}`, broken[1]] });
      // An island too small for its name has it underneath, where the sea is empty.
      ways.push({ lines: whole, under: true });
      if (mark) ways.push({ lines: [mark, name] }, { lines: [mark] });
      // Where a neighbour's name covers the middle, look for another place inside the area.
      let shape: Path2D | undefined;
      const within = (x: number, y: number) => pen.isPointInPath((shape ??= new Path2D(a.d)), x, y);
      const place = (half: number, tall: number, under?: boolean): [number, number, number[]] | null => {
        const at = (dx: number, dy: number): [number, number, number[]] => {
          const x = inView(c[0] + dx, half), y = (under ? part[3] + tall : c[1]) + dy;
          return [x, y, [x - half - 3 * unit, y - tall, x + half + 3 * unit, y + tall]];
        };
        const first = at(0, 0);
        if (free(first[2])) return first;
        if (under || own) return null;
        for (const [i, j] of AROUND) {
          const [x, y, box] = at(i * line, j * line);
          if (free(box) && within(x, y) && within(x - half * 0.6, y) && within(x + half * 0.6, y)) return [x, y, box];
        }
        return null;
      };
      for (const { lines, under } of ways) {
        const half = Math.max(...lines.map(wide)) / 2;
        const tall = (line * lines.length) / 2;
        if (!under && (half * 2 > room || (!own && lines[0] !== mark && tall * 2 > (part[3] - part[1]) * 1.1))) continue;
        const found = place(half, tall, under);
        if (!found) continue;
        const [x, y, box] = found;
        if (under && (box[3] > view[1] + view[3] || cur.geo.areas.some((b) => b !== a && box[0] < b.box[2] && box[2] > b.box[0] && box[1] < b.box[3] && box[3] > b.box[1]))) continue;
        taken.push(box);
        const t = gLabels.appendChild(document.createElementNS(NS, 'text'));
        t.setAttribute('class', own ? 'own' : '');
        lines.forEach((l, i) => {
          const s = t.appendChild(document.createElementNS(NS, 'tspan'));
          s.setAttribute('x', x.toFixed(2));
          s.setAttribute('y', (y + (i - (lines.length - 1) / 2) * line).toFixed(2));
          s.textContent = l;
        });
        break;
      }
    }
  };
  /** Borders of the chosen area and of the one with the keyboard's focus, drawn on top. The shape itself never moves, so the focus stays. */
  const border = (cls: string, d: string | null | undefined) => {
    gRing.querySelector(`.${cls}`)?.remove();
    if (!d) return;
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('class', cls);
    path.setAttribute('d', d);
    gRing.append(path);
  };
  const focusOn = (a: SVGAElement | null) => border('foc', a?.querySelector('path')?.getAttribute('d'));
  const baseKeys = arrows(gBase, 'a[data-iso]:not(.here)', focusOn);
  const areaKeys = arrows(gAreas, 'a[data-area]', focusOn);

  const swatch = (cls: string, text: string) => `<span class="key"><i class="${cls}"></i>${esc(text)}</span>`;
  const paintBase = () => {
    const layer = state.c ? undefined : cfg.layers.find((l) => l.key === state.by);
    gBase.querySelectorAll<SVGAElement>('a[data-iso]').forEach((a) => {
      const iso = a.dataset.iso!;
      const c = byIso.get(iso)!;
      const own = state.c === c.slug;
      const [look, notice] = cfg.notice[iso] ?? ['ctx', 'No recent notice'];
      const x = layer?.v[iso];
      const cls = state.c ? 'ctx' : layer ? (x ? `q${x[0]}` : 'q0') : look;
      a.setAttribute('class', `${cls}${own ? ' here' : state.c ? ' away' : ''}`);
      const tip = state.c ? `${c.name}|Go to this country` : `${c.name}|${layer ? (x ? `${x[1]}${layer.unit.startsWith('%') ? '' : ` ${layer.unit}`}|${layer.year}` : 'No figure') : notice}`;
      a.dataset.tip = tip;
      a.setAttribute('aria-label', tip.replaceAll('|', ', '));
    });
    gBase.querySelector('.none')!.setAttribute('class', `none ${layer ? 'q0' : 'ctx'}`);
    baseKeys.reset();
    if (state.c) return;
    ['cover', 'burden', 'neutral'].forEach((x) => mapbox.classList.toggle(x, x === (layer?.ramp ?? 'burden')));
    legend.className = `legend ${layer?.ramp ?? ''}`;
    legend.innerHTML = layer ? `<span class="unit">${esc(capital(layer.unit))}, ${layer.year}</span>${layer.legend.map(([s, l]) => swatch(`q${s}`, l)).join('')}${cfg.countries.some((c) => !layer.v[c.iso3]) ? swatch('q0', 'No figure') : ''}` : homeLegend;
    tell(layer ? layer.say : cfg.notices);
    show('as-events', !layer);
    show('as-typical', !!layer);
  };

  const drawAreas = () => {
    gAreas.innerHTML = cur!.geo.areas.map((a) => `<a href="?c=${state.c}&amp;a=${a.id}" data-area="${a.id}" role="button"><path d="${a.d}"/></a>`).join('');
    areaKeys.reset();
  };
  const paintAreas = () => {
    if (!cur) return;
    const v = viewOf(state.m);
    const change = changing(v);
    const m = v?.m;
    const drawn = (v?.regions ?? []).filter((r) => r.area);
    const c = v && !change && drawn.length ? shades(drawn.map((r) => r.value), (x, d) => exact(x, d, true), m!.decimals) : null;
    const ramp = rampOf(m);
    ['cover', 'burden', 'neutral'].forEach((x) => mapbox.classList.toggle(x, x === ramp));
    const used = new Set<string>();
    const striped = new Set<Told>();
    gAreas.querySelectorAll<SVGAElement>('a').forEach((a) => {
      const g = areaOf(a.dataset.area!)!;
      const r = find(v, g.id);
      const cls = !drawn.length ? 'plain' : !r ? 'q0' : change ? colour(m!, told(r)) : `q${c!.step(r.value)}`;
      used.add(cls);
      if (cls === 'q0') striped.add(r ? told(r) : 'apart');
      a.setAttribute('class', cls);
      a.setAttribute('aria-pressed', String(g.id === state.a));
      const part = r && v ? partlyIn(r, v, change) : '';
      const fact = !v || !drawn.length ? kindOf(cur!.data.iso3, g.type) : !r ? (drewOthers(v) ? 'No figure for these borders' : 'No figure in this survey') : change ? (r.was ? `${col(m!, r.was.value)} in ${v.before!.year}, ${col(m!, r.value)} in ${v.survey.year}|${changeWord(m!, told(r))}` : `${col(m!, r.value)}|Not compared${part && `|${part}`}`) : `${col(m!, r.value)}${m!.unit.startsWith('%') ? '' : ` ${m!.unit}`}|${v.survey.year} survey${part && `|${part}`}`;
      a.dataset.tip = `${g.name}|${fact}`;
      a.setAttribute('aria-label', `${g.name}, ${fact.replaceAll('|', ', ')}`);
    });
    border('sel', areaOf(state.a)?.d);
    // The key names only what is on the map.
    legend.className = `legend ${ramp}`;
    if (c && m) legend.innerHTML = `<span class="unit">${esc(capital(unitOf(m)))}</span>${c.key.map(([step, l]) => swatch(`q${step}`, l)).join('')}${used.has('q0') ? swatch('q0', 'No figure') : ''}`;
    else if (change && m && drawn.length) {
      const kinds = (['rise', 'fall'] as Told[]).sort((a) => (tone(m, a) === 'good' ? -1 : 1));
      legend.innerHTML = [...kinds.filter((k) => used.has(colour(m, k))).map((k) => swatch(colour(m, k), `${MARK[k]} ${changeWord(m, k)}`)), used.has('c-none') ? swatch('c-none', 'No clear change') : '', used.has('q0') ? swatch('q0', striped.size > 1 ? 'Cannot say, or not compared' : changeWord(m, [...striped][0])) : ''].join('');
    } else legend.innerHTML = v ? '<span class="unit">The survey divided the country in another way, so this map cannot show its figures. They are in the list.</span>' : '';
  };

  // ---------- the sentence under the map ----------
  const show = (k: string, on: boolean) => { $(k).hidden = !on; };
  /** One short text, read aloud when it changes. */
  const tell = (lines: string[]) => {
    const html = lines.map((t) => p(t)).join('');
    if (sayBox.innerHTML !== html) sayBox.innerHTML = html;
  };
  /** What the figures say about the whole country, or about the chosen area. */
  const sentences = (v: View, id: string): string[] => {
    const change = changing(v);
    const r = find(v, id);
    if (!id) return change ? [sayNation(v.m, v.set), sayChanges(v.m, v.regions, v.set)] : [sayWhole(v.m, v.regions, v.set)];
    if (!r) return [sayMissing(nameOf(id), v.survey.year, drewOthers(v))];
    return [change ? sayRegionChange(v.m, r, v.set) : sayRegion(v.m, v.regions, r, v.set)];
  };
  /** The word for all areas of the open country: "provinces". */
  const areasOf = (): Kind => kindWords(cur!.data.iso3, cur!.geo.areas.map((a) => a.type));
  const strip = () => {
    if (!cur) return;
    const { data: d, geo } = cur;
    const v = viewOf(state.m);
    show('as-events', false);
    show('as-typical', false);
    show('as-surveys', !!v);
    when.hidden = !v?.before;
    // Where the switch would be, the reason why there is none. And where the whole map turns grey, what that means, above the map.
    const kinds = v && changing(v) ? new Set(v.regions.map(told).filter((t) => t !== 'apart')) : null;
    const plain = kinds?.size === 1 ? [...kinds][0] : null;
    const why = v?.why ? sayWhy(v.why, v.survey.year) : plain === 'none' ? `Grey means no clear change. None of the ${v!.set.kind.many} has one.` : plain === 'unknown' ? 'Stripes mean that we cannot say: these surveys give no margin of error for this figure.' : '';
    show('why', !!why);
    $('why').textContent = why;
    if (v?.before) {
      const [a, b] = [...when.querySelectorAll('button')];
      a.textContent = `${v.survey.year} survey`;
      b.textContent = `Change since ${v.before.year}`;
      a.setAttribute('aria-pressed', String(!changing(v)));
      b.setAttribute('aria-pressed', String(changing(v)));
    }
    if (v) tell([...sentences(v, state.a), caution(v.m.key, changing(v)), v.doubt ?? ''].filter(Boolean));
    else {
      const k = areasOf();
      tell(state.a
        ? [`${nameOf(state.a)}: our sources have no survey from 2010 or later with figures for it.`]
        : [`${sayNoSurvey(theName(d.name))} The map shows its ${geo.areas.length === 1 ? k.one : `${inWords(geo.areas.length)} ${k.many}`}.`]);
    }
    const n = v ? ranked(v.regions).length : 0;
    btnMore.textContent = state.a ? `All figures for ${nameOf(state.a)}` : v ? `Compare the ${inWords(n)} ${v.set.kind.many}` : '';
    btnMore.hidden = v ? !state.a && n < 2 : true;
    btnOut.textContent = state.a ? 'Whole country' : 'All of Africa';
  };

  // ---------- panel ----------
  const figureRow = (f: Figure) => `
    <li>
      <div><b>${esc(f.label)}</b><small>${esc(f.unit)}</small></div>
      <div class="val"><strong>${esc(f.v)}</strong>${f.range ? `<small>${esc(f.range)}</small>` : ''}</div>
      <div class="tr">${spark(f.s)}</div>
      <div class="vs"><span class="cmp ${f.tone}">${esc(f.words)}</span><small>${f.y}, ${f.from ? esc(f.from) : f.reported ? 'reported' : 'estimate'}${new Date().getFullYear() - f.y >= 5 ? ', five years old or more' : ''}</small></div>
      ${f.cond ? `<small class="cond">${esc(f.cond)}</small>` : ''}
    </li>`;
  const dots = (n: number) => `<div class="dots" aria-hidden="true">${Array.from({ length: 100 }, (_, i) => `<i${i < n ? ' class="on"' : ''}></i>`).join('')}</div>`;
  const hundredTile = (h: CountryData['hundred'][number]) => `
    <figure class="hund ${h.tone}">${dots(h.n)}<figcaption><b>${h.exact > 0 && h.n === 0 ? 'Fewer than 1' : h.exact < 100 && h.n === 100 ? 'More than 99' : h.n}</b> of every 100 ${esc(h.of)} <span>${esc(h.text)}</span><small>${h.year}${h.note ? `. ${esc(h.note)}` : ''}</small></figcaption></figure>`;

  const overview = (d: CountryData) => `
    <div class="atlas-story"><p class="kicker">In plain words</p>${d.story.map((t) => p(t)).join('')}</div>
    ${d.hundred.length ? `<h3 class="atlas-h">Out of every 100</h3><div class="hunds">${d.hundred.map(hundredTile).join('')}</div><p class="small muted">Each picture has its own group of 100, named beneath it. Rounded to whole people. Diabetes, high blood pressure and tobacco are not drawn here. WHO adjusts those shares for age, so they are not shares of real people. You find them in the lists.</p>` : ''}
    <h3 class="atlas-h">People</h3>
    <dl class="atlas-demo">${d.demog.map((f) => `
      <div><dt>${esc(f.label)}</dt><dd>${f.key === 'population' ? big(f.v) : f.key === 'gdp_per_head' ? `$${num(f.v)}` : num(f.v, f.d)}<small>${f.key === 'population' ? `${f.y}` : `${esc(f.unit)}, ${f.y}`}</small>${f.key === 'population' ? spark(f.s) : ''}</dd></div>`).join('')}
    </dl>
    <h3 class="atlas-h">Its health figures</h3>
    ${d.figures.map((g, i) => `<details class="atlas-group" ${i === 0 ? 'open' : ''}><summary>${esc(g.group)}<span>${g.items.length} figures</span></summary><ul class="atlas-figs">${g.items.map(figureRow).join('')}</ul></details>`).join('')}
    <p class="small muted">The small numbers under a figure are WHO’s range: the true figure probably lies between them. An estimate is worked out from surveys, records or models. The number of doctors is worked out from country reports: some count everyone who is registered, others only those who are working.</p>
    <div data-put="as-figures"></div>
    <p class="small muted">Sources: ${esc(d.sources.figures)}; ${esc(d.sources.demog)}.</p>`;

  const writingList = (items: Writing[]) => items.length
    ? `<ul class="atlas-list">${items.map((w) => `<li><a href="${esc(w.h)}">${esc(w.t)}</a><span>${esc(w.kind)} · ${day(w.date)}${w.by ? ` · ${esc(w.by)}` : ''}${w.names.length ? ` · ${esc(w.names.join(', '))}` : ''}</span></li>`).join('')}</ul>`
    : '';

  /** The largest end of the scale for a list of regions: the highest figure or the top of its range, never more than 100%. */
  const topOf = (v: View, change: boolean) => {
    const top = Math.max(...v.regions.flatMap((r) => [r.value, r.hi ?? 0, change ? r.was?.value ?? 0 : 0]), 0.0001);
    return v.m.unit.startsWith('%') ? Math.min(100, top) : top;
  };
  const pct = (x: number, top: number) => `${Math.max(0, Math.min(100, (x / top) * 100)).toFixed(1)}%`;
  const oneBar = (r: Bar, v: View, top: number, look = rampOf(v.m)) => `<span class="bar-track"><span class="bar-fill ${look}" style="width:${pct(r.value, top)}"></span>${r.lo != null && r.hi != null ? `<u style="left:${pct(r.lo, top)};width:${pct(r.hi - r.lo, top)}"></u>` : ''}</span>`;
  const twoDots = (r: Bar, v: View, top: number) => {
    const [a, b] = [r.was!.value, r.value];
    return `<span class="two ${colour(v.m, told(r))}"><b style="left:${pct(Math.min(a, b), top)};width:${pct(Math.abs(b - a), top)}"></b><i class="was" style="left:${pct(a, top)}"></i><i style="left:${pct(b, top)}"></i></span>`;
  };
  /** In a view of changes every row stands on the same track, also one that has no earlier figure: a single full dot, never a bar. */
  const oneDot = (r: Bar, top: number) => `<span class="two"><i style="left:${pct(r.value, top)}"></i></span>`;
  const mark = (r: Bar, v: View, top: number, change: boolean, look?: string) => (!change ? oneBar(r, v, top, look) : r.was ? twoDots(r, v, top) : oneDot(r, top));
  const written = (r: Bar, v: View, change: boolean) => (change && r.was ? `${col(v.m, r.was.value)} <span>to</span> ${col(v.m, r.value)}` : col(v.m, r.value));
  /** Room for the longest of these numbers, in widths of a digit. Without it a short number would leave its row a longer track, and equal figures would not stand under each other. */
  const room = (rows: Bar[], v: View) => `${Math.max(...rows.map((r) => [...written(r, v, true).replace(/<[^>]*>/g, '')].reduce((n, c) => n + (/[\d<]/.test(c) ? 1.01 : c === '%' ? 1.56 : c === ' ' || c === '.' || c === ',' ? 0.46 : 0.77), 0))).toFixed(1)}ch`;
  const row = (r: Found, v: View, top: number, change: boolean, mapped: boolean) => {
    const id = regionId(r);
    const note = [r.inside ? `Part of ${r.inside}` : mapped && !r.area ? 'Not drawn on the map' : '', partlyIn(r, v, change)].filter(Boolean).join(' · ');
    return `<li data-r="${esc(id)}"><button type="button" class="region" data-act="region" data-v="${esc(id)}" aria-expanded="false"><span class="name">${esc(r.name)}${note && `<small>${esc(note)}</small>`}</span>${mark(r, v, top, change)}<span class="val">${written(r, v, change)}</span></button></li>`;
  };
  /** The first row of the list: the same survey's figure for the whole country. In the list it is also a thin upright line through all bars. */
  const nationRow = (w: Nation | null | undefined, v: View, top: number, change: boolean, style: string) => {
    if (!w) return '';
    const note = [change ? changeWord(v.m, told(w)) : '', v.regions.some((r) => r.part) ? PARTLY : ''].filter(Boolean).join(' · ');
    return `<ul class="atlas-regions"${style}><li><div class="region is-all"><span class="name">Whole country${note && `<small>${note}</small>`}</span>${mark(w, v, top, change, 'all')}<span class="val">${written(w, v, change)}</span></div></li></ul>`;
  };
  const inside = (d: CountryData, geo: Geo) => {
    const v = viewOf(state.m);
    if (!v) {
      return `<p class="callout">${esc(sayNoSurvey(theName(d.name)))} Briefings can still be tagged to its areas.</p>
        <div class="atlas-chips">${geo.areas.map((a) => `<button type="button" class="tag" data-act="region" data-v="${a.id}" aria-expanded="false">${esc(a.name)}</button>`).join('')}</div>`;
    }
    const change = changing(v);
    const top = topOf(v, change);
    const mapped = v.regions.some((r) => r.area);
    const n = ranked(v.regions).length;
    const whole = n > 1 ? v.set.whole : null;
    const same = change ? ` style="--val:${room([...v.regions, ...(whole ? [whole] : [])], v)}"` : '';
    const rows = (rs: Found[]) => `<ol class="atlas-regions"${whole && !change ? ` style="--all:${pct(whole.value, top)}"` : same}>${rs.map((r) => row(r, v, top, change, mapped)).join('')}</ol>`;
    const age = new Date().getFullYear() - v.survey.year;
    const none = mapped ? geo.areas.filter((a) => !find(v, a.id)).map((a) => a.name) : [];
    const kinds: Told[] = [...(['rise', 'fall'] as Told[]).sort((a) => (tone(v.m, a) === 'good' ? -1 : 1)), 'none', 'unknown', 'apart'];
    /** "2024 (visits from January to June)". */
    const done = (s: Survey) => `${s.year}${sayMonths(s) && ` (visits ${sayMonths(s)})`}`;
    const list = change
      ? kinds.map((k) => [k, v.regions.filter((r) => told(r) === k)] as const).filter(([, rs]) => rs.length).map(([k, rs]) => `<h4><i class="${colour(v.m, k)}"></i>${changeWord(v.m, k)} <span>${rs.length}</span></h4>${rows(rs)}`).join('')
      : rows(v.regions);
    return `
      <div class="atlas-title"><h3>${esc(v.m.label)}${change ? `: change since ${v.before!.year}` : ''}</h3><button type="button" class="linkish" data-act="measure">Change the measure</button></div>
      <p class="small muted">${esc(capital(v.m.unit))}. ${change ? `Surveys of ${done(v.before!)} and ${done(v.survey)}` : `Survey of ${done(v.survey)}`}, ${inWords(n)} ${n === 1 ? v.set.kind.one : v.set.kind.many}${v.set.kind.note ? ` (${v.set.kind.note})` : ''}.${age > 6 ? ` <strong>The survey is ${age} years old.</strong>` : ''}</p>
      ${nationRow(whole, v, top, change, same)}${list}
      ${none.length ? `<p class="small muted">${drewOthers(v) ? 'No figure with the borders on this map' : 'No figure in this survey'} for ${esc(listed(none))}.</p>` : ''}
      <p class="small muted">${change ? 'The open dot is the earlier survey, the full dot the newer one.' : v.regions.some((r) => r.lo != null) ? 'The thin line on a bar is the margin of error: the true figure probably lies on it.' : 'These surveys give no margin of error for this figure, so small gaps may be chance.'}${whole && !change ? ' The upright line is the whole country.' : ''} Source: ${esc(d.sources.sub)}.</p>
      ${whole ? '<p class="small muted">WHO’s figures for the country, under Overview, can differ from a survey’s. They are estimates that also use records and other surveys.</p>' : ''}`;
  };

  /** Everything we have about one area, opened under its row in the list. */
  const card = (d: CountryData, id: string): string => {
    const a = areaOf(id);
    const name = nameOf(id);
    const v = viewOf(state.m);
    const change = changing(v);
    const top: string[] = [], bottom: string[] = [];
    let sure = true, lines = false;
    const groups = new Map<string, string[]>();
    /** What each survey left out here, said once for all of its figures. */
    const cut = new Set<string>();
    for (const m of d.sub?.catalogue ?? []) {
      const w = viewOf(m.key)!;
      const r = find(w, id);
      if (!r) continue;
      const pl = placeOf(w.regions, r);
      const near = closeTo(w.regions, r);
      if (pl && pl.n >= 4 && !pl.ties && !near?.length && (pl.high === 1 || pl.low === 1)) {
        (pl.high === 1 ? top : bottom).push(soften(m.label));
        sure &&= near != null;
      }
      if (r.part) cut.add(sayPart(name, r.part, w.survey.year));
      const all = ranked(w.regions).map((x) => x.value);
      const [lo, hi] = [Math.min(...all), Math.max(...all)];
      const at = (x: number) => pct(x - lo, hi - lo || 1);
      const all1 = all.length > 1 ? w.set.whole : null;
      lines ||= !!all1;
      const place = !pl ? (r.inside ? `Part of ${r.inside}` : '') : pl.n > 1 ? (pl.ties === pl.n - 1 ? 'The same everywhere' : `${capital(sayPlace(pl))} of ${pl.n}${pl.ties ? ', shared' : ''}`) : '';
      groups.set(m.group ?? '', [...(groups.get(m.group ?? '') ?? []), `<li${m.key === state.m ? ' class="on"' : ''}>
        <div><b>${esc(m.label)}</b><small>${esc(m.unit.replace(/^% /, ''))}, ${w.survey.year}${r.part ? ` · ${soften(PARTLY)}` : ''}</small></div>
        <div class="val"><strong>${col(m, r.value)}</strong>${r.lo != null && r.hi != null ? `<small>${col(m, r.lo)} to ${col(m, r.hi)}</small>` : ''}</div>
        <div class="rg">${pl && pl.n > 1 && hi > lo ? `<span class="range">${all1 ? `<u style="left:${at(all1.value)}"></u>` : ''}<i style="left:${at(r.value)}"></i></span>` : ''}<small>${esc(place)}</small>${all1 ? `<small>Whole country: ${col(m, all1.value)}</small>` : ''}</div>
        <div class="ch">${r.change && r.was ? `<span class="cmp ${tone(m, told(r))}">${changeWord(m, told(r))}</span><small>${col(m, r.was.value)} in ${w.before!.year}</small>` : ''}</div></li>`]);
    }
    const open = v && find(v, id) ? v.m.group : [...groups.keys()][0];
    const said = (xs: string[]) => esc(xs.length > 4 ? `${xs.slice(0, 4).join(', ')} and ${inWords(xs.length - 4)} more` : listed(xs));
    const among = v ? v.set.kind.many : 'areas';
    const tagged = a ? d.writing.filter((w) => w.areas.includes(a.id)) : [];
    const about = v ? sentences(v, id) : [];
    const rest = [...cut].filter((t) => !about.some((s) => s.includes(t)));
    return `<div class="atlas-area-head"><div><h3 tabindex="-1">${esc(name)}</h3><p class="small muted">${a ? `${esc(kindOf(d.iso3, a.type))}, about ${num(a.km2)} square kilometres` : 'Survey region, not drawn on the map'}</p></div><button type="button" class="btn ghost sm" data-act="close">Close</button></div>
      ${v ? `<div class="atlas-story">${about.map((t) => p(t)).join('')}${change || !top.length ? '' : `<p>${sure ? 'Clearly the' : 'The'} highest of all ${among} for ${said(top)}.</p>`}${change || !bottom.length ? '' : `<p>${sure ? 'Clearly the' : 'The'} lowest of all ${among} for ${said(bottom)}.</p>`}</div>` : ''}
      ${rest.map((t) => p(t, 'small')).join('')}
      ${[...groups].map(([g, list]) => `<details class="atlas-group" ${g === open ? 'open' : ''}><summary>${esc(g)}<span>${list.length} ${list.length === 1 ? 'measure' : 'measures'}</span></summary><ul class="atlas-rows">${list.join('')}</ul></details>`).join('')}
      ${groups.size ? `<p class="small muted">The mark shows where ${esc(name)} stands between the lowest and the highest figure${lines ? ', the thin line where the whole country stands' : ''}. The small numbers under a figure are its margin of error. Source: ${esc(d.sources.sub)}.</p>` : v ? '' : p(`No survey from 2010 or later in our sources has figures for ${name}.`, 'small muted')}
      ${tagged.length ? `<h4 class="atlas-h">Writing about ${esc(name)}</h4>${writingList(tagged)}` : ''}`;
  };

  const news = (d: CountryData) => {
    const a = areaOf(state.a);
    const items = a ? d.writing.filter((w) => w.areas.includes(a.id)) : d.writing;
    return `
      <h3 class="atlas-h">WHO outbreak notices naming ${esc(theName(d.name))}</h3>
      ${d.notices.length ? `<ul class="atlas-list">${d.notices.map((n) => `<li><a href="${esc(n.url)}" rel="noopener">${esc(n.disease)}</a><span>${n.n > 1 ? `${n.n} notices, ${day(n.first)} to ${day(n.date)}` : day(n.date)}${n.scope === 'region' ? ' · named in a notice about the African Region' : n.scope === 'world' ? ` · named in a wider notice${n.about ? ` about ${esc(n.about)}` : ''}` : n.shared ? ' · with other countries' : ''}${n.over ? ' · declared over since' : ''}</span></li>`).join('')}</ul>` : `<p class="small muted">We found no WHO outbreak notice about ${esc(theName(d.name))} in the last two years. That is not the same as no outbreaks.</p>`}
      <p class="small"><a href="${cfg.root}watch/signals/">All outbreak notices, on a map and week by week</a></p>
      <h3 class="atlas-h">Our writing about ${esc(a ? `${a.name}, ${d.name}` : theName(d.name))}</h3>
      ${writingList(items) || `<p class="small muted">No briefing or member note is tagged to ${esc(a ? a.name : theName(d.name))} yet.</p>`}
      <p class="small"><a href="${cfg.root}briefings/?country=${d.iso3}">All briefings about ${esc(theName(d.name))}</a> · <a href="${cfg.root}briefings/?country=AFRICA">${d.africaWide} Africa-wide ${d.africaWide === 1 ? 'briefing' : 'briefings'}</a></p>`;
  };

  const body = () => pane.querySelector<HTMLElement>('.atlas-body');
  /** The text of the open tab. The heading, the links and the tabs stay as they are, so the focus on them does too. */
  const renderBody = () => {
    const to = body();
    if (!cur || !to) return;
    const { data: d, geo } = cur;
    pane.querySelectorAll('[data-act="tab"]').forEach((b) => b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.v === state.t)));
    to.innerHTML = state.t === 'inside' ? inside(d, geo) : state.t === 'news' ? news(d) : overview(d);
    to.querySelectorAll<HTMLElement>('[data-put]').forEach((x) => x.replaceWith($<HTMLTemplateElement>(x.dataset.put!).content.cloneNode(true)));
    placeCard();
  };
  const placeCard = () => {
    const to = body();
    if (!cur || !to) return;
    to.querySelector('#atlas-area')?.remove();
    const buttons = [...to.querySelectorAll<HTMLElement>('[data-act="region"]')];
    buttons.forEach((b) => { b.setAttribute('aria-expanded', 'false'); b.removeAttribute('aria-controls'); });
    if (!state.a || state.t !== 'inside') return;
    const own = buttons.find((b) => b.dataset.v === state.a);
    const s = document.createElement('section');
    s.id = 'atlas-area';
    s.className = 'atlas-area';
    s.setAttribute('aria-label', nameOf(state.a));
    s.innerHTML = card(cur.data, state.a);
    const li = own?.closest('li');
    if (li) li.append(s); else to.prepend(s);
    // The card is taller than a phone, so without a word the chosen area looks like the last of the list.
    const after = own ? buttons.length - 1 - buttons.indexOf(own) : 0;
    const kind = viewOf(state.m)?.set.kind;
    if (after && kind) s.insertAdjacentHTML('beforeend', `<p class="small muted">The list goes on below: ${inWords(after)} more ${after === 1 ? kind.one : kind.many}.</p>`);
    own?.setAttribute('aria-expanded', 'true');
    own?.setAttribute('aria-controls', s.id);
  };
  const renderPanel = (focus: boolean) => {
    const { data: d, geo } = cur!;
    const k = areasOf();
    const tabs: [string, string][] = [['overview', 'Overview'], ['inside', plural(mainKind(d.iso3, geo.areas.map((a) => a.type)))], ['news', 'News']];
    pane.innerHTML = `
      <p class="eyebrow">${esc(d.region)} Africa · ${geo.areas.length} ${geo.areas.length === 1 ? k.one : k.many}</p>
      <h2 tabindex="-1">${esc(d.name)}</h2>
      <div class="btn-row atlas-links"><a class="btn sm" href="${esc(d.profile)}">Full profile</a><a class="btn ghost sm" href="${esc(d.brief)}">Two-page brief</a></div>
      <div class="seg atlas-tabs" role="group" aria-label="What to show about ${esc(theName(d.name))}">${tabs.map(([t, l]) => `<button type="button" data-act="tab" data-v="${t}">${esc(l)}</button>`).join('')}</div>
      <div class="atlas-body"></div>
      <details class="atlas-limits">
        <summary>What this cannot tell you about ${esc(theName(d.name))}<span>${d.limits.length} limits</span></summary>
        <ul class="limits-list">${d.limits.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
        <p class="small"><a href="${cfg.root}limitations/#atlas">All limitations, page by page</a></p>
      </details>`;
    renderBody();
    if (focus) pane.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  };

  // ---------- the lists above the map ----------
  const fillAreas = () => {
    const { data: d, geo } = cur!;
    const other = (viewOf(state.m)?.regions ?? []).filter((r) => !r.area);
    const option = (id: string, name: string) => `<option value="${esc(id)}">${esc(name)}</option>`;
    const byName = <T extends { name: string }>(xs: T[]) => xs.slice().sort((a, b) => a.name.localeCompare(b.name));
    $('area-label').textContent = mainKind(d.iso3, geo.areas.map((a) => a.type));
    selArea.innerHTML = `<option value="">Whole country</option>${byName(geo.areas).map((a) => option(a.id, a.name)).join('')}${other.length ? `<optgroup label="Not drawn on the map">${byName(other).map((r) => option(regionId(r), r.name)).join('')}</optgroup>` : ''}`;
    selArea.value = state.a;
    show('area-wrap', geo.areas.length + other.length > 1);
  };
  const fillMeasures = () => {
    const sub = cur!.data.sub;
    show('measure-wrap', !!sub);
    if (!sub) return;
    selMeasure.innerHTML = [...new Set(sub.catalogue.map((m) => m.group))].map((g) => `<optgroup label="${esc(g)}">${sub.catalogue.filter((m) => m.group === g).map((m) => `<option value="${m.key}">${esc(m.label)}</option>`).join('')}</optgroup>`).join('');
    selMeasure.value = state.m;
  };

  // ---------- state ----------
  const openTab = () => (state.a ? 'inside' : 'overview');
  const writeUrl = () => {
    const q = new URLSearchParams();
    if (state.c) {
      q.set('c', state.c);
      if (state.a) q.set('a', state.a);
      if (state.m && state.m !== cur?.data.sub?.first) q.set('m', state.m);
      if (state.v) q.set('v', state.v);
      if (state.t !== openTab()) q.set('t', state.t);
    } else if (state.by) q.set('by', state.by);
    const url = `${location.pathname}${q.size ? `?${q}` : ''}`;
    if (url !== location.pathname + location.search) history.pushState(null, '', url);
  };

  const load = (slug: string) => {
    let got = cache.get(slug);
    if (!got) {
      const get = (path: string) => fetch(`${cfg.root}${path}`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); });
      got = Promise.all([get(`data/atlas/${slug}.json`), get(`geo/${slug}.json`)]).then(([d, g]: [CountryData, Geo]) => {
        g.areas.forEach((a) => { a.name = areaName(a.name); });
        return [d, g];
      });
      got.catch(() => cache.delete(slug));
      cache.set(slug, got);
    }
    return got;
  };

  const leaveCountry = () => {
    cur = null;
    views = new Map();
    gAreas.replaceChildren();
    gLabels.replaceChildren();
    gRing.replaceChildren();
  };
  const showHome = (animate = true) => {
    leaveCountry();
    Object.assign(state, { c: '', a: '', m: '', v: '', t: 'overview' });
    el.classList.remove('zoomed', 'loading');
    home.hidden = false;
    pane.hidden = true;
    ['area-wrap', 'measure-wrap', 'when', 'why', 'acts', 'as-surveys'].forEach((k) => show(k, false));
    show('layer-wrap', true);
    selCountry.value = '';
    selLayer.value = state.by;
    paintBase();
    setView(FULL, animate);
    svg.setAttribute('aria-label', 'Map of Africa. Choose a country to zoom in.');
  };

  interface Wish { a?: string; m?: string; v?: string; t?: string; animate?: boolean; focus?: boolean }
  /** What is asked of the country that is on its way. On a slow line a reader can already choose a measure for it. */
  let wish: Wish = {};
  /** Take over what the address asks for, as far as this country has it. */
  const take = (o: Wish) => {
    const sub = cur!.data.sub;
    state.m = sub?.results[o.m ?? ''] ? o.m! : sub?.first ?? '';
    state.v = o.v === 'change' ? 'change' : '';
    state.a = o.a && nameOf(o.a) ? o.a : '';
    state.t = ['overview', 'inside', 'news'].includes(o.t ?? '') ? o.t! : openTab();
  };
  /** Draw everything again for the open country. */
  const refresh = () => {
    fillAreas();
    fillMeasures();
    paintAreas();
    strip();
  };
  const showCountry = async (slug: string, o: Wish = {}) => {
    const meta = bySlug.get(slug);
    if (!meta) return showHome();
    leaveCountry();
    wish = { ...o };
    Object.assign(state, { c: slug, a: '', m: '', v: '' });
    selCountry.value = slug;
    el.classList.add('zoomed', 'loading');
    home.hidden = true;
    pane.hidden = false;
    ['layer-wrap', 'area-wrap', 'when', 'why'].forEach((k) => show(k, false));
    // The way back is there from the first moment, also when the download is slow or fails.
    acts.hidden = false;
    btnMore.hidden = true;
    btnOut.textContent = 'All of Africa';
    paintBase();
    legend.innerHTML = '';
    tell([`Loading the map and the figures for ${theName(meta.name)}.`]);
    setView(goal(), o.animate !== false);
    pane.innerHTML = `<p class="eyebrow">${esc(meta.region)} Africa</p><h2>${esc(meta.name)}</h2>`;
    try {
      const [data, geo] = await load(slug);
      if (state.c !== slug) return;
      cur = { data, geo };
      take(wish);
      drawAreas();
      refresh();
      renderPanel(!!o.focus);
      svg.setAttribute('aria-label', `Map of ${theName(data.name)}. Choose an area to see its figures.`);
      el.classList.remove('loading');
      // The country is on its way into view already. Turn towards the area that the address names.
      if (state.a) setView(goal(), o.animate !== false); else if (!raf || calm.matches || o.animate === false) labels(); else setTimeout(() => state.c === slug && labels(), 700);
    } catch {
      if (state.c !== slug) return;
      el.classList.remove('loading');
      show('measure-wrap', false);
      tell([`The figures for ${theName(meta.name)} could not be loaded.`]);
      pane.innerHTML = `<h2>${esc(meta.name)}</h2><p class="callout alert">The figures for ${esc(theName(meta.name))} could not be loaded. Your connection may be slow or gone.</p><div class="btn-row"><button type="button" class="btn sm" data-act="again">Try again</button><a class="btn ghost sm" href="${cfg.root}watch/countries/${slug}/">Open the full profile</a></div>`;
    }
  };

  /** On a small phone the sentence can lie just below the screen. Then the page moves up a little, never so far that the map leaves it. */
  const reveal = () => {
    // The page's own measure of how much the bars at the top cover.
    const under = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    const need = sayBox.getBoundingClientRect().bottom + 12 - innerHeight;
    const may = svg.getBoundingClientRect().top - under;
    if (need > 0 && may > 0) scrollBy({ top: Math.min(need, may), behavior: calm.matches ? 'instant' : 'smooth' });
  };
  const setArea = (id: string, from?: Element | null) => {
    if (!cur) return;
    state.a = id;
    selArea.value = id;
    paintAreas();
    strip();
    steady(from, () => (state.t === 'news' ? renderBody() : placeCard()));
    setView(goal());
    writeUrl();
  };
  const setMeasure = (key: string) => {
    if (!cur) { wish.m = key; return; }
    state.m = key;
    // An area that this survey does not name, such as a larger region of another survey, is let go.
    if (state.a && !areaOf(state.a) && !find(viewOf(key), state.a)) state.a = '';
    refresh();
    labels();
    if (state.t === 'inside') renderBody();
    writeUrl();
  };
  const setWhen = (v: string) => {
    if (!cur) return;
    state.v = v;
    paintAreas();
    strip();
    labels();
    if (state.t === 'inside') renderBody();
    writeUrl();
  };
  /** Go to the list of areas, or to the card of the chosen one. Only when the reader asks for it. */
  const goInside = () => {
    if (state.t !== 'inside') { state.t = 'inside'; renderBody(); writeUrl(); }
    const to = body()?.querySelector<HTMLElement>(state.a ? '#atlas-area' : '.atlas-title');
    to?.scrollIntoView({ block: 'start', behavior: calm.matches ? 'auto' : 'smooth' });
    const h = to?.querySelector<HTMLElement>('h3');
    h?.setAttribute('tabindex', '-1');
    h?.focus({ preventScroll: true });
  };

  // ---------- events ----------
  const plain = (e: MouseEvent) => !(e.metaKey || e.ctrlKey || e.shiftKey || e.button);
  gBase.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<SVGAElement>('a[data-iso]');
    if (!a || !plain(e)) return;
    e.preventDefault();
    const c = byIso.get(a.dataset.iso!)!;
    if (c.slug !== state.c) showCountry(c.slug, { focus: true }).then(writeUrl);
  });
  gAreas.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<SVGAElement>('a[data-area]');
    if (!a || !plain(e)) return;
    e.preventDefault();
    setArea(a.dataset.area === state.a ? '' : a.dataset.area!);
    reveal();
  });
  gAreas.addEventListener('keydown', (e) => {
    const a = (e.target as Element).closest<SVGAElement>('a[data-area]');
    if (a && e.key === ' ') { e.preventDefault(); a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); }
  });
  selCountry.addEventListener('change', () => { if (selCountry.value) showCountry(selCountry.value).then(writeUrl); else { showHome(); writeUrl(); } });
  selArea.addEventListener('change', () => setArea(selArea.value));
  selLayer.addEventListener('change', () => { state.by = selLayer.value; paintBase(); writeUrl(); });
  selMeasure.addEventListener('change', () => setMeasure(selMeasure.value));
  when.addEventListener('click', (e) => { const b = (e.target as Element).closest<HTMLElement>('button'); if (b) setWhen(b.dataset.v!); });
  const out = () => { showHome(); writeUrl(); selCountry.focus(); };
  btnMore.addEventListener('click', goInside);
  // One step out: from the area to the country, from the country to the continent. Escape does the same.
  btnOut.addEventListener('click', () => (state.a ? setArea('') : out()));
  el.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !state.c) return;
    if (!state.a) return out();
    const was = state.a;
    const held = document.activeElement?.closest('#atlas-area, .atlas-acts');
    setArea('');
    if (held) (body()?.querySelector<HTMLElement>(`[data-act="region"][data-v="${CSS.escape(was)}"]`) ?? selArea).focus();
  });
  el.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-act]');
    if (!b) return;
    const v = b.dataset.v ?? '';
    if (b.dataset.act === 'open') showCountry(v, { focus: true }).then(writeUrl);
    if (b.dataset.act === 'again') showCountry(state.c, { focus: true }).then(writeUrl);
    if (b.dataset.act === 'tab' && v !== state.t) { state.t = v; renderBody(); writeUrl(); }
    if (b.dataset.act === 'region') setArea(v === state.a ? '' : v, b);
    if (b.dataset.act === 'measure') selMeasure.focus();
    if (b.dataset.act === 'close') {
      const own = body()?.querySelector<HTMLElement>('[data-act="region"][aria-expanded="true"]');
      own?.focus({ preventScroll: true });
      setArea('');
      own?.scrollIntoView({ block: 'nearest' });
    }
  });

  const fromUrl = (animate: boolean) => {
    const q = new URLSearchParams(location.search);
    const get = (k: string) => q.get(k) ?? '';
    const c = asksFor(q, cfg.countries.map((x) => [x.slug, x.name]))[0] ?? '';
    const asked = { a: get('a'), m: get('m'), v: get('v'), t: get('t') };
    state.by = cfg.layers.some((l) => l.key === get('by')) ? get('by') : '';
    if (!bySlug.has(c)) return showHome(animate);
    if (c !== state.c || !cur) return void showCountry(c, { ...asked, animate });
    // Back or forward inside one country: only what differs is drawn again.
    take(asked);
    refresh();
    renderBody();
    setView(goal());
  };
  addEventListener('popstate', () => fromUrl(true));

  // The map keeps its shape when the window changes: turned phones, side panels, larger text.
  let width = 0, height = 0;
  new ResizeObserver(() => {
    const r = svg.getBoundingClientRect();
    if (Math.abs(r.width - width) < 2 && Math.abs(r.height - height) < 2) return;
    [width, height] = [r.width, r.height];
    if (!el.classList.contains('loading')) setView(goal(), false);
  }).observe(svg);
  // On paper nothing can be opened, so every group of figures prints.
  let shut: HTMLDetailsElement[] = [];
  addEventListener('beforeprint', () => { shut = [...el.querySelectorAll<HTMLDetailsElement>('.atlas-group:not([open])')]; shut.forEach((d) => { d.open = true; }); });
  addEventListener('afterprint', () => shut.forEach((d) => { d.open = false; }));

  const own = bySlug.get(mine());
  if (own) {
    show('yours', true);
    $('yours').innerHTML = `<button type="button" class="btn sm" data-act="open" data-v="${own.slug}">Open ${esc(theName(own.name))}</button> <span class="small muted">The country you chose on this site.</span>`;
  }
  fromUrl(false);
}
