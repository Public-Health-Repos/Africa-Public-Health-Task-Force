/**
 * Country atlas behaviour: zoom from the continent into a country, draw its
 * provinces, and fill the side panel. Markup is in src/components/Atlas.astro.
 *
 * The view lives in the address bar (?c=zmb&a=copperbelt&m=hiv&t=inside) so any
 * view can be shared, bookmarked or linked to from a briefing.
 */
type Row = [string, number, string | null, number?, number?];
interface SubMeasure { key: string; label: string; unit: string; group: string; dir: 'worse' | 'better' | 'neutral'; decimals: number }
interface Figure { key: string; label: string; unit: string; d: number; dir?: string; kind?: string; v: number; y: number; med: number | null; rank?: number | null; of?: number; s?: [number, number][] }
interface CountryData {
  iso3: string; slug: string; name: string; region: string; capital: string; profile: string; brief: string; areaCount: number;
  story: string[]; hundred: { key: string; n: number; exact: number; of: string; text: string; tone: string; year: number }[];
  demog: Figure[]; figures: { group: string; items: Figure[] }[];
  notices: { disease: string; date: string; first: string; n: number; url: string; shared: boolean; scope: 'country' | 'region' | 'world' }[];
  writing: { t: string; h: string; date: string; kind: string; by: string; areas: string[]; names: string[] }[];
  africaWide: number; limits: string[];
  sub: null | { first?: string; surveys: Record<string, { year: number; label: string }>; catalogue: SubMeasure[]; measures: Record<string, { survey: string; rows: Row[] }[]> };
  sources: Record<string, string>;
}
interface Geo { box: number[]; areas: { id: string; name: string; type: string; d: string; c: [number, number]; box: number[]; km2: number }[] }
interface Meta { iso3: string; slug: string; name: string; region: string; box: number[] | null; n: number; pop: number | null }

const root = document.querySelector<HTMLElement>('[data-atlas]');
if (root) init(root);

function init(el: HTMLElement) {
  const $ = <T extends Element = HTMLElement>(k: string) => el.querySelector<T>(`[data-a="${k}"]`)!;
  const cfg = JSON.parse($('data').textContent!) as { root: string; countries: Meta[]; recent: string[]; mentioned: string[]; layers: { key: string; label: string; ramp: string; ranges: string[]; v: Record<string, [number, string, number]> }[] };
  const svg = $<SVGSVGElement>('svg');
  const gBase = $<SVGGElement>('base');
  const gAreas = $<SVGGElement>('areas');
  const gLabels = $<SVGGElement>('labels');
  const mapbox = $('mapbox');
  const legend = $('legend');
  const selCountry = $<HTMLSelectElement>('country');
  const selArea = $<HTMLSelectElement>('area');
  const selLayer = $<HTMLSelectElement>('layer');
  const areaWrap = $('area-wrap');
  const layerWrap = $('layer-wrap');
  const btnOut = $<HTMLButtonElement>('out');
  const home = $('home');
  const pane = $('detail');
  const FULL = svg.getAttribute('viewBox')!.split(' ').map(Number);
  const homeLegend = legend.innerHTML;
  const bySlug = new Map(cfg.countries.map((c) => [c.slug, c]));
  const byIso = new Map(cfg.countries.map((c) => [c.iso3, c]));
  const cache = new Map<string, Promise<[CountryData, Geo]>>();
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const state = { c: '', a: '', m: '', t: 'overview', layer: '' };
  let cur: { data: CountryData; geo: Geo } | null = null;
  let view = FULL.slice();
  let raf = 0;

  // ---------- small helpers ----------
  const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);
  const num = (v: number, d = 0) => new Intl.NumberFormat('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
  const big = (v: number) => (v >= 1e9 ? `${num(v / 1e9, 2)} billion` : v >= 1e6 ? `${num(v / 1e6, 1)} million` : num(v));
  const day = (iso: string) => new Date(iso + (iso.length === 10 ? 'T00:00:00Z' : '')).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const spark = (s: [number, number][] | undefined, cls = '') => {
    if (!s || s.length < 3) return '';
    const xs = s.map((p) => p[0]), ys = s.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const px = (x: number) => (((x - x0) / (x1 - x0 || 1)) * 116 + 2).toFixed(1);
    const py = (y: number) => (26 - ((y - y0) / (y1 - y0 || 1)) * 22).toFixed(1);
    return `<svg class="spark ${cls}" viewBox="0 0 120 30" preserveAspectRatio="none" role="img" aria-label="Trend ${x0} to ${x1}"><path d="M${s.map((p) => `${px(p[0])} ${py(p[1])}`).join('L')}"/><circle cx="${px(s.at(-1)![0])}" cy="${py(s.at(-1)![1])}" r="2.4"/></svg><span class="atlas-years">${x0}–${x1}</span>`;
  };
  const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
  /** A share as people say it: "about 1 in 12", "about 4 in 10". */
  const oneIn = (p: number) => {
    if (!(p > 0)) return 'almost none';
    if (p >= 0.95) return 'almost all';
    if (p >= 0.15) return `about ${Math.min(9, Math.max(2, Math.round(p * 10)))} in 10`;
    return `about 1 in ${num(Math.round(1 / p))}`;
  };
  const NOW = new Date().getFullYear();
  /** How the number was made, and whether it is getting old. */
  const how = (f: Figure) => `<span class="how ${f.kind === 'reported' ? 'rep' : 'est'}" title="${f.kind === 'reported' ? 'Counted and reported by the country. Depends on how much testing and reporting is done.' : 'Modelled by WHO and partners from surveys and records. Revised when new data arrive.'}">${f.kind === 'reported' ? 'Reported count' : 'Estimate'}</span>${NOW - f.y >= 5 ? '<span class="how old" title="The latest available figure is five or more years old.">Older data</span>' : ''}`;
  /** How a figure compares with the African median, in words. */
  const versus = (f: Figure) => {
    if (f.med == null || !f.dir || f.dir === 'neutral') return '';
    const gap = f.med === 0 ? 0 : (f.v - f.med) / Math.abs(f.med);
    if (Math.abs(gap) < 0.05) return `<span class="cmp">Near the African median</span>`;
    const good = f.dir === 'better' ? gap > 0 : gap < 0;
    return `<span class="cmp ${good ? 'good' : 'bad'}">${good ? 'Better' : 'Worse'} than the African median (${num(f.med, f.d)})</span>`;
  };

  // ---------- map ----------
  const setView = (box: number[], animate = true) => {
    cancelAnimationFrame(raf);
    const from = view.slice();
    const done = () => { view = box.slice(); svg.setAttribute('viewBox', box.map((n) => n.toFixed(2)).join(' ')); svg.style.setProperty('--u', String(box[2] / FULL[2])); };
    if (!animate || calm) return done();
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 650);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      const b = from.map((v, i) => v + (box[i] - v) * e);
      svg.setAttribute('viewBox', b.map((n) => n.toFixed(2)).join(' '));
      svg.style.setProperty('--u', String(b[2] / FULL[2]));
      if (k < 1) raf = requestAnimationFrame(step); else done();
    };
    raf = requestAnimationFrame(step);
  };
  /** Pad a bounding box and give it the map's own proportions, so nothing is cut off. */
  const frame = (b: number[], pad = 0.14) => {
    let w = Math.max(b[2] - b[0], 6), h = Math.max(b[3] - b[1], 6);
    const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    w *= 1 + pad * 2; h *= 1 + pad * 2;
    // Fill whatever shape the map area has on this screen.
    const r = svg.getBoundingClientRect();
    const ratio = r.width > 40 && r.height > 40 ? r.width / r.height : FULL[2] / FULL[3];
    if (w / h > ratio) h = w / ratio; else w = h * ratio;
    return [cx - w / 2, cy - h / 2, w, h];
  };

  const paintBase = () => {
    const layer = cfg.layers.find((l) => l.key === state.layer);
    mapbox.classList.toggle('cover', !state.c && layer?.ramp === 'cover');
    mapbox.classList.toggle('burden', !!state.c || layer?.ramp !== 'cover');
    gBase.querySelectorAll<SVGAElement>('a[data-iso]').forEach((a) => {
      const iso = a.dataset.iso!;
      const shape = a.firstElementChild!;
      const c = byIso.get(iso)!;
      let cls = 'ctx';
      let note = cfg.recent.includes(iso) ? 'Recent outbreak notice' : cfg.mentioned.includes(iso) ? 'Named in a recent regional notice' : 'Select to open';
      if (!state.c) {
        if (layer) { const v = layer.v[iso]; cls = v ? `q${v[0]}` : 'q0'; note = v ? `${v[1]}|${v[2]}` : 'No recent data'; }
        else if (cfg.recent.includes(iso)) cls = 'hl';
        else if (cfg.mentioned.includes(iso)) cls = 'hm';
      }
      shape.setAttribute('class', cls);
      a.classList.toggle('here', !!state.c && c.slug === state.c);
      a.classList.toggle('away', !!state.c && c.slug !== state.c);
      a.dataset.tip = state.c && c.slug !== state.c ? `${c.name}|Select to move here` : `${c.name}|${note}`;
    });
    if (state.c) return;
    legend.className = `legend ${layer ? layer.ramp : ''}`;
    legend.innerHTML = layer ? layer.ranges.map((r, i) => `<span class="key"><i class="q${i + 1}"></i>${esc(r)}</span>`).join('') + '<span class="key"><i class="q0"></i>No data</span>' : homeLegend;
  };

  /** Five classes by quantile, the same way the continental maps are binned. */
  const binner = (values: number[]) => {
    const s = values.slice().sort((a, b) => a - b);
    const q = (p: number) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
    const breaks = [...new Set([q(0.2), q(0.4), q(0.6), q(0.8)])].filter((b) => b > s[0]);
    return { breaks, bin: (v: number) => 1 + breaks.filter((b) => v >= b).length };
  };
  const latestRun = (key: string) => cur?.data.sub?.measures[key]?.[0];

  const paintAreas = () => {
    if (!cur) return;
    const { data, geo } = cur;
    const m = data.sub?.catalogue.find((x) => x.key === state.m);
    const run = m ? latestRun(m.key) : undefined;
    const byArea = new Map<string, Row>();
    run?.rows.forEach((r) => r[2] && byArea.set(r[2], r));
    const { breaks, bin } = binner([...byArea.values()].map((r) => r[1]));
    mapbox.classList.toggle('cover', m?.dir === 'better');
    mapbox.classList.toggle('burden', m?.dir !== 'better');
    gAreas.querySelectorAll<SVGAElement>('a').forEach((a) => {
      const id = a.dataset.area!;
      const g = geo.areas.find((x) => x.id === id)!;
      const r = byArea.get(id);
      a.firstElementChild!.setAttribute('class', r ? `q${bin(r[1])}` : byArea.size ? 'q0' : 'plain');
      a.classList.toggle('sel', id === state.a);
      a.dataset.tip = `${g.name}|${r && m ? `${num(r[1], m.decimals)} ${m.unit}` : g.type}${r ? `|${data.sub!.surveys[run!.survey].label}` : ''}`;
      a.setAttribute('aria-label', `${g.name}${r && m ? `, ${num(r[1], m.decimals)} ${m.unit}` : ''}${id === state.a ? ', selected' : ''}`);
    });
    if (m && byArea.size) {
      const d = m.decimals;
      const ranges = breaks.length ? [`< ${num(breaks[0], d)}`, ...breaks.slice(0, -1).map((b, i) => `${num(b, d)} to ${num(breaks[i + 1], d)}`), `${num(breaks.at(-1)!, d)} +`] : [];
      legend.className = `legend ${m.dir === 'better' ? 'cover' : 'burden'}`;
      legend.innerHTML = `<span class="key"><b>${esc(m.label)}</b></span>` + ranges.map((r, i) => `<span class="key"><i class="q${i + 1}"></i>${r}</span>`).join('') + '<span class="key"><i class="q0"></i>Not in the survey</span>';
    } else {
      legend.className = 'legend';
      legend.innerHTML = `<span class="key">${geo.areas.length} ${geo.areas.length === 1 ? 'area' : 'areas'} of ${esc(data.name)}. Select one to see what is tagged to it.</span>`;
    }
  };

  const drawAreas = () => {
    if (!cur) return;
    const { geo } = cur;
    gAreas.innerHTML = geo.areas.map((a) => `<a href="#" data-area="${a.id}" role="button"><path d="${a.d}" class="plain"/></a>`).join('');
    gLabels.innerHTML = geo.areas.length <= 20 ? geo.areas.map((a) => `<text x="${a.c[0]}" y="${a.c[1]}">${esc(a.name)}</text>`).join('') : '';
    paintAreas();
  };

  // ---------- panel ----------
  const figureRow = (f: Figure) => `
    <li>
      <div><b>${esc(f.label)}</b><small>${esc(f.unit)}</small></div>
      <div class="val"><strong>${num(f.v, f.d)}</strong><small>${f.y}${f.rank ? ` · ${ordinal(f.rank)} of ${f.of}` : ''}</small></div>
      <div class="tr">${spark(f.s)}</div>
      <div class="vs">${how(f)}${versus(f)}</div>
    </li>`;

  const dots = (n: number) => `<div class="dots" aria-hidden="true">${Array.from({ length: 100 }, (_, i) => `<i${i < n ? ' class="on"' : ''}></i>`).join('')}</div>`;
  const hundredTile = (h: CountryData['hundred'][number]) => `
    <figure class="hund ${h.tone}">${dots(h.n)}<figcaption><b>${h.exact > 0 && h.n === 0 ? 'Fewer than 1' : h.n}</b> of every 100 ${esc(h.of)} <span>${esc(h.text)}</span><small>${h.year}</small></figcaption></figure>`;

  const overview = (d: CountryData) => `
    <div class="atlas-story"><p class="kicker">In plain words</p>${d.story.map((t) => `<p>${esc(t)}</p>`).join('')}</div>
    ${d.hundred.length ? `<h3 class="atlas-h">Out of every 100</h3><div class="hunds">${d.hundred.map(hundredTile).join('')}</div><p class="small muted">Each picture has its own group of 100, named beneath it. Rounded to whole people. Shares that WHO adjusts for age, such as diabetes and high blood pressure, are close to but not exactly the share you would count on the street.</p>` : ''}
    <h3 class="atlas-h">People</h3>
    <dl class="atlas-demo">${d.demog.map((f) => `
      <div><dt>${esc(f.label)}</dt><dd>${f.key === 'population' ? big(f.v) : f.key === 'gdp_per_head' ? `$${num(f.v)}` : num(f.v, f.d)}<small>${f.key === 'population' ? `${f.y}` : `${esc(f.unit)} · ${f.y}`}</small>${f.key === 'population' ? spark(f.s) : ''}</dd></div>`).join('')}
    </dl>
    <h3 class="atlas-h">The figures behind it</h3>
    ${d.figures.map((g, i) => `<details class="atlas-group" ${i === 0 ? 'open' : ''}><summary>${esc(g.group)}<span>${g.items.length} figures</span></summary><ul class="atlas-figs">${g.items.map(figureRow).join('')}</ul></details>`).join('')}
    <p class="small muted">Rank 1st is the best-placed country in Africa on that measure. Sources: ${esc(d.sources.figures)}; ${esc(d.sources.demog)}.</p>`;

  const writingList = (items: CountryData['writing']) => items.length
    ? `<ul class="atlas-list">${items.map((w) => `<li><a href="${esc(w.h)}">${esc(w.t)}</a><span>${esc(w.kind)} · ${day(w.date)}${w.by ? ` · ${esc(w.by)}` : ''}${w.names.length ? ` · ${esc(w.names.join(', '))}` : ''}</span></li>`).join('')}</ul>`
    : '';

  /**
   * Where one area sits among the areas on this map, for one measure. Surveys also report
   * larger regions, such as Kenya's old provinces beside its counties. Those contain the
   * areas they would be ranked against, so only areas on the map are compared.
   */
  const onMap = (rows: Row[]) => rows.filter((r) => r[2]);
  const placeOf = (rows: Row[], id: string) => {
    const sorted = onMap(rows).sort((x, y) => y[1] - x[1]);
    const i = sorted.findIndex((x) => x[2] === id);
    return i < 0 ? null : { pos: i + 1, n: sorted.length, row: sorted[i] };
  };
  const placeWords = (pos: number, n: number) => (pos === 1 ? 'the highest' : pos === n ? 'the lowest' : pos <= n / 2 ? `the ${ordinal(pos)} highest` : `the ${ordinal(n - pos + 1)} lowest`);
  const soften = (l: string) => (/^[A-Z][a-z]/.test(l) ? l[0].toLowerCase() + l.slice(1) : l);

  const areaCard = (d: CountryData, geo: Geo) => {
    const a = geo.areas.find((x) => x.id === state.a);
    if (!a) return '';
    const cat = d.sub?.catalogue ?? [];
    const sel = cat.find((x) => x.key === state.m);
    let lead = '';
    if (sel) {
      const pl = placeOf(d.sub!.measures[sel.key][0].rows, a.id);
      if (pl) lead = `${esc(a.name)} has ${placeWords(pl.pos, pl.n)} figure for ${esc(soften(sel.label))} among the ${pl.n} areas of ${esc(d.name)} on this map: ${num(pl.row[1], sel.decimals)}${sel.unit.startsWith('%') ? `% (${oneIn(pl.row[1] / 100)})` : ` ${esc(sel.unit)}`}.`;
    }
    const top: string[] = [], bottom: string[] = [];
    const byGroup = new Map<string, string[]>();
    const rows = cat.flatMap((m) => {
      const runs = d.sub!.measures[m.key];
      const pl = placeOf(runs[0].rows, a.id);
      if (!pl) return [];
      const r = pl.row;
      if (pl.n >= 4 && pl.pos === 1) top.push(soften(m.label));
      if (pl.n >= 4 && pl.pos === pl.n) bottom.push(soften(m.label));
      const all = onMap(runs[0].rows).map((x) => x[1]);
      const lo = Math.min(...all), hi = Math.max(...all);
      const pos = hi === lo ? 50 : ((r[1] - lo) / (hi - lo)) * 100;
      const prev = runs[1]?.rows.find((x) => x[0] === r[0]);
      const change = prev ? r[1] - prev[1] : null;
      const good = change == null || m.dir === 'neutral' || Math.abs(change) < 10 ** -m.decimals ? '' : (m.dir === 'better' ? change > 0 : change < 0) ? 'good' : 'bad';
      const html = `<li class="${m.key === state.m ? 'on' : ''}">
        <div><b>${esc(m.label)}</b><small>${esc(m.unit)} · ${d.sub!.surveys[runs[0].survey].year}</small></div>
        <div class="val"><strong>${num(r[1], m.decimals)}</strong>${r[3] != null ? `<small title="The range the survey is confident of">${num(r[3], m.decimals)} to ${num(r[4]!, m.decimals)}</small>` : ''}</div>
        <div class="rg"><span class="range"><i style="left:${pos.toFixed(0)}%"></i></span><small>${num(lo, m.decimals)} lowest · ${num(hi, m.decimals)} highest</small></div>
        <div class="ch">${change == null ? '' : `<span class="cmp ${good}">${change > 0 ? '+' : ''}${num(change, m.decimals)}</span><small>since ${d.sub!.surveys[runs[1].survey].year}</small>`}</div></li>`;
      byGroup.set(m.group, [...(byGroup.get(m.group) ?? []), html]);
      return [html];
    });
    const openGroup = sel?.group ?? [...byGroup.keys()][0];
    const grouped = [...byGroup].map(([g, list]) => `<details class="atlas-group" ${g === openGroup ? 'open' : ''}><summary>${esc(g)}<span>${list.length} ${list.length === 1 ? 'measure' : 'measures'}</span></summary><ul class="atlas-rows">${list.join('')}</ul></details>`).join('');
    const tagged = d.writing.filter((w) => w.areas.includes(a.id));
    const say = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
    return `<section class="atlas-area">
      <div class="atlas-area-head"><div><p class="kicker">${esc(a.type)} of ${esc(d.name)} · about ${num(a.km2)} sq km</p><h3>${esc(a.name)}</h3></div><button type="button" class="btn ghost sm" data-act="area" data-v="">Whole country</button></div>
      ${lead || top.length || bottom.length ? `<div class="atlas-story">${lead ? `<p>${lead}</p>` : ''}${top.length ? `<p>Highest on this map for ${esc(say(top.slice(0, 4)))}.</p>` : ''}${bottom.length ? `<p>Lowest on this map for ${esc(say(bottom.slice(0, 4)))}.</p>` : ''}</div>` : ''}
      ${rows.length ? `${grouped}<p class="small muted">The marker shows where ${esc(a.name)} sits between the lowest and highest area on this map. Small numbers under a value are the range the survey is confident of. Source: ${esc(d.sources.sub)}.</p>` : `<p class="callout">No survey results in our sources line up with ${esc(a.name)} on this map.</p>`}
      <h4 class="atlas-h">Writing about ${esc(a.name)}</h4>
      ${writingList(tagged) || `<p class="small muted">Nothing has been tagged to ${esc(a.name)} yet.</p>`}
    </section>`;
  };

  const inside = (d: CountryData, geo: Geo) => {
    if (!d.sub) {
      return `${areaCard(d, geo)}
        <p class="callout">Our sources hold no recent survey results below national level for ${esc(d.name)}. Its ${geo.areas.length} areas are on the map, and briefings can be tagged to them.</p>
        <div class="atlas-chips">${geo.areas.map((a) => `<button type="button" class="tag ${a.id === state.a ? 'solid' : ''}" data-act="area" data-v="${a.id}">${esc(a.name)}</button>`).join('')}</div>`;
    }
    const m = d.sub.catalogue.find((x) => x.key === state.m) ?? d.sub.catalogue.find((x) => x.key === d.sub!.first) ?? d.sub.catalogue[0];
    const run = d.sub.measures[m.key][0];
    const survey = d.sub.surveys[run.survey];
    const rows = run.rows.slice().sort((a, b) => b[1] - a[1]);
    const max = Math.max(...rows.map((r) => r[1]), 0.0001);
    const groups = [...new Set(d.sub.catalogue.map((x) => x.group))];
    const bar = (r: Row) => {
      const body = `<span class="name">${esc(r[0])}</span><span class="bar-track"><span class="bar-fill ${m.dir === 'better' ? 'cover' : ''}" style="width:${((r[1] / max) * 100).toFixed(1)}%"></span></span><span class="val">${num(r[1], m.decimals)}</span>`;
      return r[2] ? `<button type="button" class="bar-row ${r[2] === state.a ? 'on' : ''}" data-act="area" data-v="${r[2]}">${body}</button>` : `<div class="bar-row off">${body}</div>`;
    };
    // Regions with no shape on this map: larger groupings, or areas drawn differently today. Listed apart, never ranked with the rest.
    const others = rows.filter((r) => !r[2]);
    const mapped = onMap(rows);
    return `
      <label class="fgroup atlas-measure"><span class="flabel">Compare areas on</span>
        <select data-act="measure">${groups.map((g) => `<optgroup label="${esc(g)}">${d.sub!.catalogue.filter((x) => x.group === g).map((x) => `<option value="${x.key}" ${x.key === m.key ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</optgroup>`).join('')}</select>
      </label>
      ${areaCard(d, geo)}
      <h3 class="atlas-h">${esc(m.label)}</h3>
      <p class="small muted">${esc(m.unit)} · ${esc(survey.label)} survey${survey.year < new Date().getFullYear() - 6 ? ' · <strong>this survey is more than six years old</strong>' : ''}</p>
      ${mapped.length ? `<div class="bars atlas-bars">${mapped.map(bar).join('')}</div>` : ''}
      ${others.length ? `${mapped.length ? '<h4 class="atlas-h">Survey regions not on this map</h4><p class="small muted">Larger regions, or areas whose borders differ from the ones drawn here.</p>' : '<p class="small muted">This survey used regions that differ from the areas drawn here, so the map is not shaded.</p>'}<div class="bars atlas-bars">${others.map(bar).join('')}</div>` : ''}
      <p class="small muted">Survey estimates carry a margin of error, and small differences between areas may not be real. Source: ${esc(d.sources.sub)}.</p>`;
  };

  const news = (d: CountryData) => {
    const a = cur!.geo.areas.find((x) => x.id === state.a);
    const items = a ? d.writing.filter((w) => w.areas.includes(a.id)) : d.writing;
    return `
      <h3 class="atlas-h">WHO outbreak notices naming ${esc(d.name)}</h3>
      ${d.notices.length ? `<ul class="atlas-list">${d.notices.map((n) => `<li><a href="${esc(n.url)}" rel="noopener">${esc(n.disease)}</a><span>${n.n > 1 ? `${n.n} notices, ${day(n.first)} to ${day(n.date)}` : day(n.date)}${n.scope === 'region' ? ' · named in a notice about the African Region' : n.scope === 'world' ? ' · named in a notice about several parts of the world' : n.shared ? ' · with other countries' : ''}</span></li>`).join('')}</ul>` : `<p class="small muted">We found no WHO outbreak notice about ${esc(d.name)} in the last two years. That is not the same as no outbreaks.</p>`}
      <h3 class="atlas-h">Our writing about ${esc(a ? `${a.name}, ${d.name}` : d.name)}</h3>
      ${writingList(items) || `<p class="small muted">No briefing or member note is tagged to ${esc(a ? a.name : d.name)} yet.</p>`}
      <p class="small"><a href="${cfg.root}briefings/?country=${d.iso3}">All briefings about ${esc(d.name)}</a> · <a href="${cfg.root}briefings/?country=AFRICA">${d.africaWide} Africa-wide ${d.africaWide === 1 ? 'briefing' : 'briefings'}</a></p>`;
  };

  const renderPanel = (focus = false) => {
    if (!cur) return;
    const { data: d, geo } = cur;
    const tabs: [string, string][] = [['overview', 'Overview'], ['inside', `Inside ${d.name}`], ['news', 'News and analysis']];
    pane.innerHTML = `
      <p class="eyebrow">${esc(d.region)} Africa · capital ${esc(d.capital)}</p>
      <h2 tabindex="-1">${esc(d.name)}</h2>
      <div class="btn-row atlas-links"><a class="btn sm" href="${esc(d.profile)}">Full profile</a><a class="btn ghost sm" href="${esc(d.brief)}">Two-page brief</a></div>
      <div class="seg atlas-tabs" role="group" aria-label="Sections">${tabs.map(([k, l]) => `<button type="button" data-act="tab" data-v="${k}" aria-pressed="${state.t === k}">${esc(l)}</button>`).join('')}</div>
      <div class="atlas-body">${state.t === 'inside' ? inside(d, geo) : state.t === 'news' ? news(d) : overview(d)}</div>
      <details class="atlas-limits"${state.t === 'inside' ? ' open' : ''}>
        <summary>What this cannot tell you about ${esc(d.name)}<span>${d.limits.length} limits</span></summary>
        <ul class="limits-list">${d.limits.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
        <p class="small" style="margin:0 0 0.8rem"><a href="${cfg.root}limitations/#atlas">All limitations, page by page</a></p>
      </details>`;
    if (focus) pane.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  };

  // ---------- state ----------
  const writeUrl = (push: boolean) => {
    const p = new URLSearchParams();
    if (state.c) p.set('c', state.c);
    if (state.c && state.a) p.set('a', state.a);
    if (state.c && state.m) p.set('m', state.m);
    if (state.c && state.t !== 'overview') p.set('t', state.t);
    if (!state.c && state.layer) p.set('by', state.layer);
    const url = `${location.pathname}${p.size ? `?${p}` : ''}`;
    if (push) history.pushState(null, '', url); else history.replaceState(null, '', url);
  };

  const load = (slug: string) => {
    if (!cache.has(slug)) {
      const get = (path: string) => fetch(`${cfg.root}${path}`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); });
      const p = Promise.all([get(`data/atlas/${slug}.json`), get(`geo/${slug}.json`)]) as Promise<[CountryData, Geo]>;
      p.catch(() => cache.delete(slug));
      cache.set(slug, p);
    }
    return cache.get(slug)!;
  };

  const showHome = (animate = true) => {
    cur = null;
    Object.assign(state, { c: '', a: '', m: '', t: 'overview' });
    gAreas.innerHTML = '';
    gLabels.innerHTML = '';
    el.classList.remove('zoomed');
    home.hidden = false;
    pane.hidden = true;
    areaWrap.hidden = true;
    layerWrap.hidden = false;
    btnOut.hidden = true;
    selCountry.value = '';
    paintBase();
    setView(FULL, animate);
    svg.setAttribute('aria-label', 'Map of Africa. Select a country to zoom in.');
  };

  const showCountry = async (slug: string, opts: { a?: string; m?: string; t?: string; animate?: boolean; focus?: boolean } = {}) => {
    const meta = bySlug.get(slug);
    if (!meta) return showHome();
    state.c = slug;
    selCountry.value = slug;
    el.classList.add('zoomed', 'loading');
    home.hidden = true;
    pane.hidden = false;
    layerWrap.hidden = true;
    btnOut.hidden = false;
    gAreas.innerHTML = '';
    gLabels.innerHTML = '';
    paintBase();
    if (meta.box) setView(frame([meta.box[0], meta.box[1], meta.box[2], meta.box[3]]), opts.animate !== false);
    pane.innerHTML = `<p class="eyebrow">${esc(meta.region)} Africa</p><h2>${esc(meta.name)}</h2><p class="muted">Loading the latest figures…</p>`;
    try {
      const [data, geo] = await load(slug);
      if (state.c !== slug) return;
      cur = { data, geo };
      state.a = geo.areas.some((x) => x.id === opts.a) ? opts.a! : '';
      state.m = data.sub?.catalogue.some((x) => x.key === opts.m) ? opts.m! : (data.sub?.first ?? data.sub?.catalogue[0]?.key ?? '');
      state.t = ['overview', 'inside', 'news'].includes(opts.t ?? '') ? opts.t! : state.a ? 'inside' : 'overview';
      const kind = geo.areas[0]?.type && geo.areas.every((x) => x.type === geo.areas[0].type) ? geo.areas[0].type : 'Area';
      $('area-label').textContent = kind;
      selArea.innerHTML = `<option value="">Whole country</option>` + geo.areas.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('');
      selArea.value = state.a;
      areaWrap.hidden = geo.areas.length < 2;
      drawAreas();
      renderPanel(opts.focus);
      svg.setAttribute('aria-label', `Map of ${data.name} with its ${geo.areas.length} areas. Select an area for detail.`);
      if (state.a) focusArea(false);
    } catch {
      pane.innerHTML = `<h2>${esc(meta.name)}</h2><p class="callout alert">The figures for ${esc(meta.name)} could not be loaded. Check your connection and try again, or open the <a href="${cfg.root}watch/countries/${slug}/">full profile</a>.</p>`;
    } finally {
      el.classList.remove('loading');
    }
  };

  /** Bring the selected area into view without losing the rest of the country. */
  const focusArea = (animate = true) => {
    if (!cur) return;
    const a = cur.geo.areas.find((x) => x.id === state.a);
    const b = cur.geo.box;
    if (!a) return setView(frame(b), animate);
    const mix = (i: number) => a.box[i] * 0.55 + b[i] * 0.45;
    setView(frame([mix(0), mix(1), mix(2), mix(3)], 0.1), animate);
  };

  const setArea = (id: string) => {
    if (!cur) return;
    state.a = id;
    selArea.value = id;
    if (id && state.t === 'overview') state.t = 'inside';
    paintAreas();
    focusArea();
    renderPanel();
    writeUrl(false);
  };

  // ---------- events ----------
  gBase.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<SVGAElement>('a[data-iso]');
    if (!a || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    const c = byIso.get(a.dataset.iso!)!;
    if (c.slug === state.c) return;
    showCountry(c.slug, { focus: true }).then(() => writeUrl(true));
  });
  gAreas.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<SVGAElement>('a[data-area]');
    if (!a) return;
    e.preventDefault();
    setArea(a.dataset.area === state.a ? '' : a.dataset.area!);
  });
  selCountry.addEventListener('change', () => {
    if (selCountry.value) showCountry(selCountry.value).then(() => writeUrl(true));
    else { showHome(); writeUrl(true); }
  });
  selArea.addEventListener('change', () => setArea(selArea.value));
  selLayer.addEventListener('change', () => { state.layer = selLayer.value; paintBase(); writeUrl(false); });
  btnOut.addEventListener('click', () => { showHome(); writeUrl(true); selCountry.focus(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.c && el.contains(document.activeElement)) { showHome(); writeUrl(true); }
  });
  pane.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-act]');
    if (!b || b.tagName === 'SELECT') return;
    if (b.dataset.act === 'tab') { state.t = b.dataset.v!; renderPanel(); writeUrl(false); pane.querySelector<HTMLElement>(`[data-act="tab"][data-v="${state.t}"]`)?.focus(); }
    if (b.dataset.act === 'area') setArea(b.dataset.v === state.a ? '' : b.dataset.v!);
  });
  pane.addEventListener('change', (e) => {
    const s = (e.target as Element).closest<HTMLSelectElement>('select[data-act="measure"]');
    if (!s) return;
    state.m = s.value;
    paintAreas();
    renderPanel();
    writeUrl(false);
    pane.querySelector<HTMLElement>('select[data-act="measure"]')?.focus();
  });

  const fromUrl = (animate: boolean) => {
    const p = new URLSearchParams(location.search);
    const c = (p.get('c') ?? '').toLowerCase();
    state.layer = cfg.layers.some((l) => l.key === p.get('by')) ? p.get('by')! : '';
    selLayer.value = state.layer;
    if (bySlug.has(c)) showCountry(c, { a: p.get('a') ?? '', m: p.get('m') ?? '', t: p.get('t') ?? '', animate });
    else showHome(animate);
  };
  addEventListener('popstate', () => fromUrl(true));
  fromUrl(false);
}
