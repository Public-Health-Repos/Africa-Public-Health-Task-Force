import { mountChart } from './charts';
import type { ChartSpec } from '../lib/linechart';

type Pt = [number, number];
type SeriesMap = Record<string, Pt[]>;
interface Meta { key: string; label: string; unit: string; group: string; dir: 'worse' | 'better'; kind: string; decimals: number; sex: boolean; code: string; sourceUpdated?: string }
interface Ind extends Meta { newMethod?: { from: number; note: string }; series: SeriesMap; bySex?: { F: SeriesMap; M: SeriesMap } }
interface Cfg {
  catalogue: Meta[];
  groups: { id: string; short: string }[];
  countries: { iso: string; name: string; slug: string; region: string }[];
  topics: Record<string, { slug: string; name: string }>;
  dataBase: string;
  profileBase: string;
  topicBase: string;
  initial: Ind;
}

const root = document.getElementById('explorer');
if (root) init(root);

function init(root: HTMLElement) {
  const cfg: Cfg = JSON.parse(document.getElementById('explorer-data')!.textContent!);
  const $ = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-x="${name}"]`)!;
  const meta = new Map(cfg.catalogue.map((m) => [m.key, m]));
  const country = new Map(cfg.countries.map((c) => [c.iso, c]));
  const cache = new Map<string, Ind>([[cfg.initial.key, cfg.initial]]);
  const MAX = 4;

  const p = new URLSearchParams(location.search);
  const st = {
    i: meta.has(p.get('i') ?? '') ? p.get('i')! : cfg.initial.key,
    sex: (['F', 'M'].includes(p.get('sex') ?? '') ? p.get('sex') : 'B') as 'B' | 'F' | 'M',
    region: cfg.countries.some((c) => c.region === p.get('r')) ? p.get('r')! : '',
    year: Number(p.get('y')) || 0,
    sel: p.getAll('c').filter((c) => country.has(c)).slice(0, MAX),
    sort: (['low', 'az'].includes(p.get('sort') ?? '') ? p.get('sort') : 'high') as 'high' | 'low' | 'az',
    group: cfg.groups.some((g) => g.id === p.get('g')) ? p.get('g')! : '',
    q: '',
    /** On a phone the ranking opens short; this is set once someone asks for all of it. */
    all: false,
  };

  const els = {
    group: $('group'), indicator: $<HTMLSelectElement>('indicator'), sex: $('sex'), region: $('region'),
    title: $('title'), sub: $('sub'), tags: $('tags'), stats: $('stats'),
    yearWrap: $('year-wrap'), year: $<HTMLInputElement>('year'), yearOut: $('year-out'), play: $<HTMLButtonElement>('play'), yearNote: $('year-note'),
    mapTitle: $('map-title'), map: root.querySelector<HTMLElement>('#explorer-map')!, legend: $('legend'),
    rankTitle: $('rank-title'), rank: $('rank'), rankAll: $('rank-all'), rankNote: $('rank-note'), sort: $('sort'), search: $<HTMLInputElement>('search'),
    picks: $('picks'), trendTitle: $('trend-title'), chart: root.querySelector<HTMLElement>('.lc')!,
    table: $('table'), tableSum: $('table-summary'), csv: $<HTMLAnchorElement>('csv'), code: $('code'), cover: $('cover'), updated: $('updated'), share: $<HTMLButtonElement>('share'), cite: $('cite'), citeCopy: $<HTMLButtonElement>('cite-copy'),
  };
  els.chart.dataset.live = '1';
  const chart = mountChart(els.chart, JSON.parse(els.chart.dataset.spec!));

  const fmt = (v: number, d: number) => v.toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d });
  const shortUnit = (u: string) => (u.startsWith('%') ? '%' : u.replace(/, .*$/, ''));
  const withUnit = (v: number, m: Meta) => {
    const s = shortUnit(m.unit);
    return s === '%' ? `${fmt(v, m.decimals)}%` : `${fmt(v, m.decimals)} ${s}`;
  };
  const isCount = (m: Meta) => /^(reported cases|estimated deaths|people)$/.test(m.unit);
  const median = (vs: number[]) => {
    const s = [...vs].sort((a, b) => a - b);
    const m = s.length / 2;
    return s.length % 2 ? s[Math.floor(m)] : (s[m - 1] + s[m]) / 2;
  };
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const regionName = (r: string) => (r ? `${r} Africa` : 'Africa');
  const inScope = (iso: string) => !st.region || country.get(iso)?.region === st.region;

  async function load(key: string): Promise<Ind> {
    if (!cache.has(key)) {
      root.setAttribute('aria-busy', 'true');
      const res = await fetch(`${cfg.dataBase}${key}.json`);
      if (!res.ok) throw new Error(`Could not load ${key}`);
      cache.set(key, await res.json());
      root.removeAttribute('aria-busy');
    }
    return cache.get(key)!;
  }

  function breaksFor(vals: number[]) {
    const s = [...vals].sort((a, b) => a - b);
    if (!s.length) return { breaks: [] as number[], floor: false };
    const min = s[0];
    // When many countries share the lowest value (usually zero cases), give it its own class.
    const floor = s.filter((v) => v === min).length > s.length * 0.3;
    const pool = floor ? s.filter((v) => v > min) : s;
    if (!pool.length) return { breaks: [], floor };
    const q = (f: number) => pool[Math.min(pool.length - 1, Math.floor(f * pool.length))];
    const raw = floor ? [pool[0], ...[q(0.25), q(0.5), q(0.75)].map((v) => Number(v.toPrecision(2)))] : [q(0.2), q(0.4), q(0.6), q(0.8)].map((v) => Number(v.toPrecision(2)));
    return { breaks: [...new Set(raw)].filter((b) => b > min).sort((a, b) => a - b), floor };
  }
  const SPREAD: Record<number, number[]> = { 1: [3], 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5] };

  let playing: number | undefined;
  const stop = () => {
    clearInterval(playing);
    playing = undefined;
    els.play.setAttribute('aria-pressed', 'false');
    els.play.textContent = '▶ Play';
  };

  function fillSelect() {
    const list = cfg.catalogue.filter((m) => !st.group || m.group === st.group);
    if (!list.some((m) => m.key === st.i)) st.i = list[0].key;
    els.indicator.innerHTML = cfg.groups
      .filter((g) => list.some((m) => m.group === g.id))
      .map((g) => `<optgroup label="${esc(g.id)}">${list.filter((m) => m.group === g.id).map((m) => `<option value="${m.key}">${esc(m.label)}</option>`).join('')}</optgroup>`)
      .join('');
    els.indicator.value = st.i;
  }
  const press = (el: HTMLElement, value: string) => el.querySelectorAll<HTMLElement>('[data-value]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.value === value)));

  let token = 0;
  async function render() {
    const mine = ++token;
    // A topic without the current indicator opens on its first one, before anything is loaded or drawn.
    const pool = cfg.catalogue.filter((m) => !st.group || m.group === st.group);
    if (!pool.some((m) => m.key === st.i)) { st.i = pool[0].key; st.year = 0; }
    let ind: Ind;
    try {
      ind = await load(st.i);
    } catch {
      els.sub.textContent = 'This indicator could not be loaded. Check your connection and try again.';
      root.removeAttribute('aria-busy');
      return;
    }
    if (mine !== token) return;
    if (!ind.sex) st.sex = 'B';
    const series = st.sex === 'B' ? ind.series : ind.bySex![st.sex];
    const count = new Map<number, number>();
    for (const s of Object.values(series)) for (const [y] of s) count.set(y, (count.get(y) ?? 0) + 1);
    const most = Math.max(...count.values());
    const years = [...count.keys()].filter((y) => count.get(y)! >= Math.max(5, most * 0.3)).sort((a, b) => a - b);
    const full = Math.max(...years.filter((y) => count.get(y)! >= most * 0.8));
    if (!years.includes(st.year)) st.year = full;
    const year = st.year;
    const at = (iso: string, y: number) => series[iso]?.find(([yy]) => yy === y)?.[1];
    const vals = new Map<string, number>();
    for (const iso of Object.keys(series)) {
      const v = at(iso, year);
      if (v != null && country.has(iso)) vals.set(iso, v);
    }
    const scoped = [...vals].filter(([iso]) => inScope(iso));
    const counts = isCount(ind);
    const sexLabel = st.sex === 'F' ? 'women and girls' : st.sex === 'M' ? 'men and boys' : '';
    const scopeCountries = cfg.countries.filter((c) => inScope(c.iso));

    // Controls
    press(els.group, st.group);
    press(els.region, st.region);
    press(els.sex, st.sex);
    press(els.sort, st.sort);
    fillSelect();
    els.sex.closest<HTMLElement>('.fgroup')!.classList.toggle('off', !ind.sex);
    els.sex.querySelectorAll<HTMLButtonElement>('button').forEach((b) => (b.disabled = !ind.sex && b.dataset.value !== 'B'));

    // Heading
    els.title.textContent = ind.label;
    els.sub.textContent = `${ind.unit[0].toUpperCase()}${ind.unit.slice(1)}${sexLabel ? `, ${sexLabel}` : ''} · ${regionName(st.region)} · ${year}`;
    const topic = cfg.topics[ind.key];
    els.tags.innerHTML =
      `<span class="tag">${ind.kind === 'estimate' ? 'Modelled estimate' : 'Reported by countries'}</span><span class="tag">${esc(cfg.groups.find((g) => g.id === ind.group)?.short ?? ind.group)}</span>` +
      `<span class="tag ${ind.dir === 'better' ? 'brand' : 'warn'}">${ind.dir === 'better' ? 'Higher is better' : 'Higher is worse'}</span>` +
      (topic ? `<a class="tag link" href="${cfg.topicBase}${topic.slug}/">${esc(topic.name)}: background and caveats →</a>` : '');

    // Year slider
    els.yearWrap.hidden = years.length < 2;
    els.yearNote.hidden = years.length >= 2;
    els.yearNote.textContent = `WHO publishes this indicator for ${years[0]} only.`;
    els.year.max = String(years.length - 1);
    els.year.value = String(years.indexOf(year));
    els.yearOut.textContent = String(year);
    els.year.setAttribute('aria-valuetext', String(year));
    (els.year as any)._years = years;

    // Stats
    const sv = scoped.map(([, v]) => v);
    const sorted = [...scoped].sort((a, b) => b[1] - a[1]);
    const summary = (y: number) => {
      const v = Object.keys(series).filter((iso) => country.has(iso) && inScope(iso)).map((iso) => at(iso, y)).filter((x): x is number => x != null);
      return v.length ? (counts ? v.reduce((a, b) => a + b, 0) : median(v)) : null;
    };
    const first = years.find((y) => count.get(y)! >= most * 0.8 && summary(y) != null) ?? years[0];
    const a = summary(first);
    const b = summary(year);
    // A percentage only between estimates made with one method. Reported figures jump from year to year, and so does the list of countries that report.
    const crosses = ind.newMethod != null && first < ind.newMethod.from && year >= ind.newMethod.from;
    const change = a && b != null && first < year && ind.kind === 'estimate' && !crosses ? ((b - a) / a) * 100 : null;
    // Reported counts are read beside the lowest and highest years of the ten before.
    const before = counts && ind.kind === 'reported' ? years.filter((y) => y < year && y >= year - 10 && count.get(y)! >= most * 0.8).flatMap((y) => { const v = summary(y); return v == null ? [] : [[y, v] as [number, number]]; }) : [];
    const swing = before.length > 2 ? { lo: before.reduce((p, q) => (q[1] < p[1] ? q : p)), hi: before.reduce((p, q) => (q[1] > p[1] ? q : p)) } : null;
    const good = change == null ? '' : (change < 0) === (ind.dir === 'worse') ? 'good' : 'bad';
    const stat = (label: string, value: string, note: string, cls = '') => `<div class="stat ${cls}"><div class="label">${label}</div><div class="value">${value}</div><div class="note">${note}</div></div>`;
    const big = (v: number) => (Math.abs(v) >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : Math.abs(v) >= 1e4 ? `${Math.round(v / 1e3)}K` : fmt(v, ind.decimals));
    els.stats.innerHTML = sv.length
      ? stat(counts ? `${regionName(st.region)} total` : `${regionName(st.region)} median`, big(b!), `${shortUnit(ind.unit)} · ${year}`) +
        stat('Highest', big(sorted[0][1]), esc(country.get(sorted[0][0])!.name)) +
        stat('Lowest', big(sorted.at(-1)![1]), esc(country.get(sorted.at(-1)![0])!.name)) +
        (change != null ? stat(`Change since ${first}`, `${change > 0 ? '+' : ''}${fmt(change, Math.abs(change) < 10 ? 1 : 0)}%`, `${counts ? 'Total' : 'Median'} ${change < 0 ? 'fell' : 'rose'} from ${big(a!)} to ${big(b!)}`, good) : '') +
        (swing ? stat('Ten years before', `${big(swing.lo[1])} <small style="font-size:0.5em;color:var(--ink-3)">to</small> ${big(swing.hi[1])}`, `Lowest in ${swing.lo[0]}, highest in ${swing.hi[0]}`) : '') +
        stat('Countries with data', `${sv.length}`, `of ${scopeCountries.length} in ${regionName(st.region)}`)
      : stat('No data', 'n/a', `No country in ${regionName(st.region)} has a value for ${year}`);

    // The same figures as sentences, for readers who would rather read than decode a chart.
    const says = document.getElementById('ex-says');
    if (says) {
      const where = regionName(st.region);
      const u1 = counts ? '' : ` ${shortUnit(ind.unit)}`.replace(' %', '%');
      const lines = sv.length
        ? [
            `${ind.label}${sexLabel ? ` (${sexLabel})` : ''}: the ${counts ? `total for ${where}` : `figure for the typical country in ${where}`} was ${big(b!)}${u1} in ${year}${change != null && Math.abs(change) >= 1 ? `, ${change < 0 ? 'down' : 'up'} ${fmt(Math.abs(change), 0)}% since ${first}` : ''}.`,
            `The highest is ${country.get(sorted[0][0])!.name} (${big(sorted[0][1])}) and the lowest is ${country.get(sorted.at(-1)![0])!.name} (${big(sorted.at(-1)![1])}). ${sv.length} of ${scopeCountries.length} countries have a figure for ${year}.`,
            ...(crosses ? [ind.newMethod!.note] : []),
            ...(swing ? [`In the ten years before, the lowest yearly total was ${big(swing.lo[1])} (${swing.lo[0]}) and the highest ${big(swing.hi[1])} (${swing.hi[0]}).`] : []),
            ind.kind === 'estimate' ? 'These are modelled estimates, not counts.' : ind.unit === 'reported cases' ? 'These are cases that countries reported, so they depend on how well each country detects and reports.' : 'These are figures that countries reported themselves. Some report late, and some not at all.',
          ]
        : [`No country in ${where} has a figure for ${ind.label.toLowerCase()} in ${year}.`];
      says.innerHTML = lines.map((l) => `<p>${esc(l)}</p>`).join('');
    }

    // Map
    const { breaks, floor } = breaksFor([...vals.values()]);
    const spread = SPREAD[breaks.length + 1];
    const cls = (v: number) => spread[breaks.filter((x) => v >= x).length];
    const ramp = ind.dir === 'better' ? 'cover' : 'burden';
    els.map.className = `map ${ramp} interactive`;
    els.map.querySelectorAll<HTMLElement>('[data-iso]').forEach((el) => {
      const iso = el.dataset.iso!;
      const v = vals.get(iso);
      el.firstElementChild!.setAttribute('class', v == null ? 'q0' : `q${cls(v)}`);
      el.classList.toggle('dim', !inScope(iso));
      const k = st.sel.indexOf(iso);
      el.setAttribute('class', `${el.classList.contains('dim') ? 'dim ' : ''}${k >= 0 ? `sel sel${k + 1}` : ''}`.trim());
      const name = country.get(iso)!.name;
      el.dataset.tip = v == null ? `${name}|No data for ${year}` : `${name}|${withUnit(v, ind)}|${year}`;
      el.setAttribute('aria-label', el.dataset.tip.replaceAll('|', ', ') + (k >= 0 ? ', selected for comparison' : ''));
      el.removeAttribute('aria-pressed');
    });
    const bd = breaks.some((x) => Math.abs(x * 10 - Math.round(x * 10)) > 1e-9) ? 2 : breaks.some((x) => x % 1) ? 1 : 0;
    const min = Math.min(...vals.values());
    const labels = breaks.length
      ? [floor ? fmt(min, bd) : `< ${fmt(breaks[0], bd)}`, ...breaks.slice(0, -1).map((x, i) => `${fmt(x, bd)} to ${fmt(breaks[i + 1], bd)}`), `${fmt(breaks.at(-1)!, bd)} +`]
      : vals.size ? [fmt(min, bd)] : [];
    els.legend.className = `legend ${ramp}`;
    els.legend.innerHTML = labels.map((l, i) => `<span class="key"><i class="q${spread[i]}"></i>${l}</span>`).join('') + '<span class="key"><i class="q0"></i>No data</span>';
    els.mapTitle.textContent = `${ind.label}, ${year}`;

    // Ranking
    const order = [...scoped].sort((x, y) => (st.sort === 'az' ? country.get(x[0])!.name.localeCompare(country.get(y[0])!.name) : st.sort === 'low' ? x[1] - y[1] : y[1] - x[1]));
    const rankOf = new Map(sorted.map(([iso], i) => [iso, i + 1]));
    const top = Math.max(...sv, 0) || 1;
    const needle = st.q.trim().toLowerCase();
    const rows = order.filter(([iso]) => !needle || country.get(iso)!.name.toLowerCase().includes(needle));
    els.rank.innerHTML =
      rows
        .map(([iso, v]) => {
          const k = st.sel.indexOf(iso);
          return `<button type="button" class="rank-row${k >= 0 ? ` sel sel${k + 1}` : ''}" data-iso="${iso}" aria-pressed="${k >= 0}"><span class="rk">${rankOf.get(iso)}</span><span class="name">${esc(country.get(iso)!.name)}</span><span class="bar-track"><span class="bar-fill ${ramp === 'cover' ? 'cover' : ''}" style="width:${Math.max(0.6, (v / top) * 100).toFixed(1)}%"></span></span><span class="val">${Math.abs(v) >= 1e5 ? big(v) : fmt(v, ind.decimals)}</span></button>`;
        })
        .join('') || `<p class="empty">No country matches.</p>`;
    // On a phone the list opens at its first 15 countries. A search, or the button, shows the rest.
    els.rank.classList.toggle('short', !st.all && !needle && rows.length > 15);
    els.rankAll.textContent = `Show all ${rows.length} countries`;
    const missing = scopeCountries.filter((c) => !vals.has(c.iso));
    els.rankTitle.textContent = `${st.sort === 'az' ? 'Countries' : st.sort === 'low' ? 'Lowest first' : 'Highest first'}, ${regionName(st.region)}`;
    els.rankNote.textContent = missing.length ? `No ${year} value for: ${missing.map((c) => c.name).join(', ')}.` : '';

    // Trend
    const x = Array.from({ length: years.at(-1)! - years[0] + 1 }, (_, i) => years[0] + i);
    // A median or total of a few reporting countries would mislead, so it is drawn only for years when most reported.
    const sumYears = new Set(years.filter((y) => (!counts && ind.kind === 'estimate') || count.get(y)! >= most * 0.8));
    const lines: ChartSpec['series'] = st.sel.map((iso, k) => {
      const m = new Map(series[iso] ?? []);
      return { name: country.get(iso)!.name, slot: (k + 1) as 1 | 2 | 3 | 4, values: x.map((y) => m.get(y) ?? null) };
    });
    lines.push({ name: `${regionName(st.region)} ${counts ? 'total' : 'median'}`, slot: 'muted', dashed: st.sel.length > 0, values: x.map((y) => (sumYears.has(y) ? summary(y) : null)) });
    // A total dwarfs single countries, so leave it out once countries are being compared.
    const shown = counts && st.sel.length ? lines.slice(0, -1) : lines;
    chart.update({ x, xFmt: 'year', yLabel: shortUnit(ind.unit) === '%' ? '%' : shortUnit(ind.unit), decimals: ind.decimals, series: shown, height: 320, breakAt: ind.newMethod?.from, marks: x.length > 1 ? [{ x: year, label: String(year) }] : [] });
    els.trendTitle.textContent = `${ind.label} over time`;
    els.picks.innerHTML = st.sel.length
      ? st.sel.map((iso, k) => `<button type="button" class="pick" data-iso="${iso}" aria-label="Remove ${esc(country.get(iso)!.name)}"><i class="lc-sw lc-b${k + 1}"></i>${esc(country.get(iso)!.name)}<span aria-hidden="true">×</span></button>`).join('') +
        `<a class="pick go" href="${cfg.profileBase}${country.get(st.sel[0])!.slug}/">Open ${esc(country.get(st.sel[0])!.name)} profile →</a>`
      : `<span class="hint">Select up to ${MAX} countries on the map or in the ranking to compare them.</span>`;

    // Table and footer
    els.tableSum.textContent = `Show the data table (${scoped.length} countries, ${year})`;
    els.table.innerHTML = [...scoped]
      .sort((p1, p2) => country.get(p1[0])!.name.localeCompare(country.get(p2[0])!.name))
      .map(([iso, v]) => `<tr><td><a href="${cfg.profileBase}${country.get(iso)!.slug}/">${esc(country.get(iso)!.name)}</a></td><td class="col-region">${country.get(iso)!.region}</td><td class="num">${fmt(v, ind.decimals)}</td><td class="num">${rankOf.get(iso)}</td></tr>`)
      .join('');
    els.csv.href = `${cfg.dataBase}${ind.key}.csv`;
    els.code.textContent = ind.code;
    els.cover.textContent = years.length > 1 ? `${years[0]} to ${years.at(-1)}` : String(years[0]);
    const upd = meta.get(ind.key)?.sourceUpdated;
    els.updated.textContent = upd ? new Date(`${upd}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : 'not stated';

    // Address bar
    const q = new URLSearchParams();
    q.set('i', st.i);
    if (st.year !== full) q.set('y', String(st.year));
    if (st.sex !== 'B') q.set('sex', st.sex);
    if (st.region) q.set('r', st.region);
    if (st.group) q.set('g', st.group);
    if (st.sort !== 'high') q.set('sort', st.sort);
    st.sel.forEach((c) => q.append('c', c));
    history.replaceState(null, '', `${location.pathname}?${q}`);
    const today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    els.cite.textContent = `Africa Public Health Task Force. ${ind.label}, ${year}. Data explorer. Data: World Health Organization, Global Health Observatory (indicator ${ind.code}). Accessed ${today}. ${location.href}`;
  }

  const toggle = (iso: string) => {
    const k = st.sel.indexOf(iso);
    if (k >= 0) st.sel.splice(k, 1);
    else {
      if (st.sel.length >= MAX) st.sel.shift();
      st.sel.push(iso);
    }
    render();
  };
  const seg = (el: HTMLElement, fn: (v: string) => void) =>
    el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-value]');
      if (!b || b.disabled) return;
      stop();
      fn(b.dataset.value!);
      render();
    });
  seg(els.group, (v) => ((st.group = v), (st.year = 0)));
  seg(els.region, (v) => (st.region = v));
  seg(els.sex, (v) => (st.sex = v as typeof st.sex));
  seg(els.sort, (v) => (st.sort = v as typeof st.sort));
  els.indicator.addEventListener('change', () => (stop(), (st.i = els.indicator.value), (st.year = 0), render()));
  els.year.addEventListener('input', () => (stop(), (st.year = (els.year as any)._years[+els.year.value]), render()));
  els.search.addEventListener('input', () => ((st.q = els.search.value), render()));
  els.play.addEventListener('click', () => {
    if (playing) return stop();
    const years: number[] = (els.year as any)._years;
    if (years.indexOf(st.year) >= years.length - 1) st.year = years[0];
    els.play.setAttribute('aria-pressed', 'true');
    els.play.textContent = '❚❚ Pause';
    render();
    playing = window.setInterval(() => {
      const i = years.indexOf(st.year);
      if (i >= years.length - 1) return stop();
      st.year = years[i + 1];
      render();
    }, 700);
  });
  els.map.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLElement>('[data-iso]');
    if (!a) return;
    e.preventDefault();
    toggle(a.dataset.iso!);
  });
  els.rankAll.addEventListener('click', () => {
    st.all = true;
    els.rank.classList.remove('short');
    els.rank.querySelectorAll<HTMLElement>('.rank-row')[15]?.focus();
  });
  els.rank.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-iso]');
    if (b) toggle(b.dataset.iso!);
  });
  els.picks.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('button[data-iso]');
    if (b) toggle(b.dataset.iso!);
  });
  els.citeCopy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(els.cite.textContent ?? '');
      els.citeCopy.textContent = 'Copied';
    } catch {
      els.citeCopy.textContent = 'Select the text to copy';
    }
    setTimeout(() => (els.citeCopy.textContent = 'Copy citation'), 1800);
  });
  els.share.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      els.share.textContent = 'Link copied';
    } catch {
      els.share.textContent = 'Copy the address bar';
    }
    setTimeout(() => (els.share.textContent = 'Copy link to this view'), 1800);
  });

  render();
}
