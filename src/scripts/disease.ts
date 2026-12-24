/**
 * The disease pages: choose a measure, the number or the rate per 100,000 people, and up to three countries.
 *
 * Every choice is in the address (?m=…&as=number&c=ZMB,KEN#trend), so a view can be shared and Back undoes
 * the last choice. The page is complete before this runs. It opens on the first measure, and without
 * JavaScript it shows them all.
 */
import { mountChart } from './charts';
import { mine } from './mine';
import { withYears, type ChartSpec, type Band, type Series } from '../lib/linechart';
import { per100k, rateDecimals, rateSeries, type Points } from '../lib/percapita';
import { sayOwn } from '../lib/diseasewords';
import { capital, listed, theName } from '../lib/format';
import { limitOf, type Limit } from '../lib/atmost';
import { exact, outwards, rangeText } from '../lib/chartwords';
import { asksFor } from '../lib/match';
import { forPages } from '../lib/figures';

interface Cfg {
  profiles: string;
  measures: { key: string; label: string; count: boolean; src: string; range: string | null }[];
  countries: [string, string][];
  population: string | null;
}
interface Table { series: Record<string, Points>; range?: Record<string, [number, number, number][]> }

const cfg: Cfg = JSON.parse(document.getElementById('dz-data')!.textContent!);
const nameOf = new Map(cfg.countries);
const start = cfg.measures[0].key;
const live = document.getElementById('dz-live')!;
const all = <T extends Element>(sel: string, root: ParentNode = document) => [...root.querySelectorAll<T>(sel)];

const read = () => {
  const q = new URLSearchParams(location.search);
  const m = q.get('m') ?? '';
  return {
    m: cfg.measures.some((x) => x.key === m) ? m : start,
    as: q.get('as') === 'number' ? 'number' : 'rate',
    // The place in this list is the colour of the country.
    c: asksFor(q, cfg.countries).slice(0, 3),
  };
};
let st = read();

/** A new entry in the history for every choice. A chosen country is seen in the chart, so the address points there. */
function remember() {
  const q = new URLSearchParams(location.search);
  const put = (key: string, value: string) => (value ? q.set(key, value) : q.delete(key));
  put('m', st.m === start ? '' : st.m);
  put('as', st.as === 'number' ? 'number' : '');
  put('c', st.c.filter(Boolean).join(','));
  const s = q.toString().replace(/%2C/g, ',');
  const hash = st.c.some(Boolean) ? '#trend' : location.hash === '#trend' ? '' : location.hash;
  history.pushState(null, '', `${location.pathname}${s ? `?${s}` : ''}${hash}`);
}

const loaded = new Map<string, Promise<Table>>();
function load(src: string): Promise<Table> {
  if (!loaded.has(src)) {
    const job = fetch(src).then((r) => (r.ok ? (r.json() as Promise<Table>) : Promise.reject(new Error(String(r.status))))).then(forPages);
    // A failed download is tried again the next time it is asked for.
    job.catch(() => loaded.delete(src));
    loaded.set(src, job);
  }
  return loaded.get(src)!;
}

/** The country lists are made when a chart is first shown. They work only with this script, so the page does not carry them. */
function pickers(box: HTMLElement): HTMLSelectElement[] {
  const host = box.querySelector<HTMLElement>('[data-picks]')!;
  if (!host.childElementCount) {
    ['Compare with a country', 'Second country', 'Third country'].forEach((text, n) => {
      const label = host.appendChild(document.createElement('label'));
      const head = label.appendChild(document.createElement('span'));
      head.append(Object.assign(document.createElement('i'), { className: `lc-sw lc-b${n + 1}` }), text);
      const select = label.appendChild(document.createElement('select'));
      select.add(new Option(n ? 'None' : 'Choose a country', ''));
      for (const [iso, name] of cfg.countries) select.add(new Option(name, iso));
      select.addEventListener('change', () => {
        st.c = all<HTMLSelectElement>('select', host).map((s) => s.value);
        remember();
        render();
      });
    });
  }
  const selects = all<HTMLSelectElement>('select', host);
  selects.forEach((s, n) => {
    s.value = st.c[n] ?? '';
    for (const o of s.options) o.disabled = !!o.value && o.value !== s.value && st.c.includes(o.value);
  });
  return selects;
}

const charts = new WeakMap<HTMLElement, { base: ChartSpec; update: (s: ChartSpec) => void; shows: string }>();
let turn = 0;
/** The line of the chosen measure, with the chosen countries. */
async function draw(box: HTMLElement, m: Cfg['measures'][number]) {
  const mine = ++turn;
  const el = box.querySelector<HTMLElement>(m.count ? `[data-as="${st.as}"] .lc` : '.lc')!;
  const fail = box.querySelector<HTMLElement>('.dz-fail')!;
  const ranges = box.querySelector<HTMLElement>('[data-ranges]');
  const picked = st.c.flatMap((iso, n) => (iso ? [{ iso, name: nameOf.get(iso)!, slot: n + 1 }] : []));
  const rate = m.count && st.as === 'rate';
  if (!charts.has(el) && !picked.length) {
    if (ranges) ranges.hidden = true;
    fail.hidden = true;
    return;
  }
  let data: Table | null = null;
  let people: Table | null = null;
  if (picked.length) {
    box.setAttribute('aria-busy', 'true');
    try {
      [data, people] = await Promise.all([load(m.src), rate ? load(cfg.population!) : null]);
    } catch {
      if (mine === turn) {
        fail.querySelector('p')!.textContent = `The figures for ${listed(picked.map((p) => theName(p.name)))} could not be loaded. Your connection may be slow or gone.`;
        fail.querySelector('button')!.onclick = () => draw(box, m);
        fail.hidden = false;
      }
      return;
    } finally {
      if (mine === turn) box.removeAttribute('aria-busy');
    }
    // Something else was chosen while this was loading.
    if (mine !== turn) return;
  }
  fail.hidden = true;
  let c = charts.get(el);
  if (!c) {
    const base: ChartSpec = JSON.parse(el.dataset.spec!);
    charts.set(el, (c = { base, update: mountChart(el, base).update, shows: '' }));
  }
  const shows = picked.map((p) => `${p.slot}${p.iso}`).join();
  const lines = new Map(picked.map((p) => [p.iso, rate ? rateSeries(data!.series[p.iso] ?? [], people!.series[p.iso]) : data!.series[p.iso] ?? []]));
  const base = withYears(c.base, [...lines.values()].flat().map(([y]) => y));
  const onto = (pts: Points) => {
    const of = new Map(pts);
    return base.x.map((y) => of.get(y) ?? null);
  };
  /** Which figures of a country are only a limit. A rate is one when the number it was worked out from is. */
  const limitsOf = (iso: string): (Limit | null)[] => {
    const of = new Map(data!.series[iso] ?? []);
    return base.x.map((y) => (of.has(y) ? limitOf(of.get(y)!) ?? null : null));
  };
  const series = picked.map((p) => ({ name: p.name, slot: p.slot as Series['slot'], says: `In ${theName(p.name)} it`, limits: limitsOf(p.iso), values: onto(lines.get(p.iso)!) }));
  // WHO's range is drawn for one country. Two or three would lie on top of each other.
  const one = picked.length === 1 ? data!.range?.[picked[0].iso] : undefined;
  const folk = new Map(rate && one ? people!.series[picked[0].iso] : []);
  const scale = (y: number, v: number) => (rate ? per100k(v, folk.get(y)) : v);
  // Around a figure that is only a limit there is nothing to draw a range around.
  const spans = base.x.map((y, k) => (series[0]?.limits[k] ? undefined : one?.find((r) => r[0] === y)));
  const edge = (v?: number): Limit | null => (v == null ? null : limitOf(v) ?? null);
  const bands: Band[] = m.range && spans.some(Boolean)
    ? [{
        name: `${m.range} for ${picked[0].name}`, slot: 1, tone: 'narrow',
        lo: spans.map((r) => (r ? scale(r[0], r[1]) : null)), hi: spans.map((r) => (r ? scale(r[0], r[2]) : null)),
        limits: { lo: spans.map((r) => edge(r?.[1])), hi: spans.map((r) => edge(r?.[2])) },
      }]
    : [];
  if (ranges) ranges.hidden = !bands.length;
  if (c.shows === shows) return;
  c.shows = shows;
  // The African total is so much larger than one country that beside it every country would lie flat on the axis.
  const africa = picked.length && m.count && !rate ? [] : base.series.map((s) => ({ ...s, dashed: picked.length > 0, says: picked.length ? '' : s.says }));
  // As many decimals as the largest and the latest figure of a line need, so that a small one is never read as 0.
  const sizes = [...series, ...africa].flatMap((s) => { const v = s.values.filter((n): n is number => n != null); return v.length ? [Math.max(...v), v.at(-1)!] : []; });
  const decimals = rate ? Math.max(0, ...sizes.map(rateDecimals)) : base.decimals;
  // WHO's range beside a limit is not drawn, but it is told: "<500 [<500 - 780]".
  for (const b of bands) b.said = base.x.map((y, k) => {
    const r = series[0].limits[k] ? one?.find((q) => q[0] === y) : undefined;
    return r ? rangeText({ lo: [scale(y, r[1])], hi: [scale(y, r[2])], limits: { lo: [edge(r[1])], hi: [edge(r[2])] } }, 0, (v, is) => exact(outwards(v, decimals ?? 0, is), decimals)) : null;
  });
  c.update({ ...base, series: [...series, ...africa], bands, decimals });
}

/**
 * The reader's own country, where this browser remembers one: its figure under the tiles and its border on the map.
 * The figures are read from the table at the end of the page, so nothing is downloaded for this.
 */
const home = mine();
const homeIso = home.toUpperCase();
function ownCountry() {
  if (!nameOf.has(homeIso)) return;
  const line = all<HTMLElement>('[data-own]').find((p) => !p.closest('[hidden]:not([data-own])'));
  if (!line) return;
  const picked = st.c.includes(homeIso);
  if (!line.childNodes.length) {
    const nth = `td:nth-child(${Number(line.dataset.own) + 3})`;
    const row = document.querySelector<HTMLElement>(`#countries tr[data-iso="${homeIso}"]`);
    const cell = row?.querySelector<HTMLElement>(nth);
    const value = (c: Element) => (c as HTMLElement).dataset.v ?? '';
    const own = cell && value(cell) !== '' ? { value: Number(value(cell)), text: cell.textContent!.trim() } : null;
    const others = all(`#countries tbody tr:not([data-iso="${homeIso}"]) ${nth}`).map(value).filter((v) => v !== '').map(Number);
    const link = Object.assign(document.createElement('a'), { href: `${cfg.profiles}${home}/`, textContent: capital(theName(nameOf.get(homeIso)!)) });
    const words = sayOwn(own, line.dataset.unit!, Number(line.dataset.year), others, JSON.parse(line.dataset.apart ?? '{}')[homeIso]);
    line.append(link, own ? `: ${words} ` : ` has ${words} `);
    if (own) {
      const show = Object.assign(document.createElement('button'), { type: 'button', className: 'linkish', textContent: 'Show it over time' });
      show.addEventListener('click', () => {
        if (!st.c.includes(homeIso)) {
          st.c = [homeIso, ...st.c.filter(Boolean)].slice(0, 3);
          remember();
          render();
        }
        const chart = document.querySelector<HTMLElement>(`[data-trend="${st.m}"]`)!;
        chart.scrollIntoView({ block: 'start' });
        chart.querySelector<HTMLElement>('select')?.focus({ preventScroll: true });
      });
      line.append(show);
    }
    line.hidden = false;
    const svg = line.parentElement!.querySelector<SVGSVGElement>('.map > svg[role="group"]');
    const shape = svg?.querySelector(`a[data-iso="${homeIso}"]`)?.firstElementChild;
    if (svg && shape) {
      const NS = 'http://www.w3.org/2000/svg';
      const ring = svg.appendChild(document.createElementNS(NS, 'g'));
      ring.setAttribute('class', 'map-own');
      if (shape.tagName === 'circle') ring.append(shape.cloneNode());
      else ring.appendChild(document.createElementNS(NS, 'use')).setAttribute('href', `#c-${homeIso}`);
    }
  }
  line.querySelector<HTMLElement>('button')?.toggleAttribute('hidden', picked);
}

function render() {
  const m = cfg.measures.find((x) => x.key === st.m)!;
  for (const p of all<HTMLElement>('[data-part]')) p.hidden = p.dataset.part !== st.m;
  for (const b of all('[data-measure]')) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.measure === st.m));
  for (const p of all<HTMLElement>('[data-as]')) p.hidden = p.dataset.as !== st.as;
  for (const b of all('[data-as-set]')) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.asSet === st.as));
  // The explorer opens on the same measure and countries, and as a number where the reader asked for one.
  const along = st.c.filter(Boolean).join(',');
  // Only the part after "?" is written anew: a full address would get the arrow of a link to another website.
  for (const a of all('a[data-explorer]')) a.setAttribute('href', `${a.getAttribute('href')!.split('?')[0]}?i=${st.m}${m.count && st.as === 'number' ? '&n=1' : ''}${along && `&c=${along}`}`);
  const box = document.querySelector<HTMLElement>(`[data-trend="${st.m}"]`);
  if (!box) return;
  pickers(box);
  ownCountry();
  void draw(box, m);
}
/** The button that was pressed stays under the finger, whatever changes above it. */
function holding(el: Element, run: () => void) {
  const y = el.getBoundingClientRect().top;
  run();
  const moved = el.getBoundingClientRect().top - y;
  if (Math.abs(moved) > 1) scrollBy({ top: moved, behavior: 'instant' });
}

document.addEventListener('click', (ev) => {
  const b = (ev.target as Element).closest<HTMLElement>('[data-measure], [data-as-set]');
  if (!b || b.getAttribute('aria-pressed') === 'true') return;
  if (b.dataset.measure) st.m = b.dataset.measure;
  else st.as = b.dataset.asSet!;
  remember();
  holding(b, render);
  const label = cfg.measures.find((x) => x.key === st.m)!.label;
  live.textContent = b.dataset.measure ? `Now showing ${label}.` : `${label}: the map, the lists and the line now show ${st.as === 'rate' ? 'the rate per 100,000 people' : 'the number'}.`;
});
addEventListener('popstate', () => {
  st = read();
  render();
});

render();
// The measure in the address can be longer or shorter than the first one, which moves the place the link points at.
if (location.hash.length > 1 && (st.m !== start || st.as === 'number')) document.getElementById(location.hash.slice(1))?.scrollIntoView();
