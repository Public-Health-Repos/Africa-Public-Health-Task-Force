/**
 * "Compare two measures" (/watch/compare/): keeps the pickers, the sentence, the chart, the notes and the address
 * telling the same story. What is worked out and said comes from src/lib/compare.ts, the chart from comparebubbles.ts.
 */
import { mountBubbles } from './comparebubbles';
import { answer, shortAnswer, cardOf, csvOf, fetchedText, givenIncome, incomeText, isLate, limitsAtZero, limitsText, linkOf, missingText, pairsInHundred, pairsText, pointsAt, seedFor, sideOf, stopsOf, trapText, viewOf, warnings, withinCountries, withinText, withoutParts, yearList, yearsText, sortPoints, type Credit, type Data, type Link, type Place, type Point, type Side, type SortKey, type View, type Yearly } from '../lib/compare';
import { axisText, mostPeople } from '../lib/comparechart';
import { cardHtml, holdHtml, holdRows, hundredHtml, notesHtml, sizeHtml, standoutsHtml, tableHtml, withinHtml } from '../lib/comparehtml';
import { QUESTIONS, START, inText, wordsOf } from '../lib/comparewords';
import { esc } from '../lib/linechart';
import { asksFor, fits } from '../lib/match';
import { mine as remembered } from './mine';
import { forPages } from '../lib/figures';
import { sentenceOf } from '../lib/passon';
import { shareButton } from './share';

interface Cfg { places: [iso: string, name: string, region: string, slug: string, text: string][]; pop: Yearly; income: Yearly; data: string; base: string; credit: Omit<Credit, 'page'> }
/** What the reader has chosen. `year` null means the newest; `raw` shows plain numbers in place of rates. */
interface State { y: string; x: string; year: number | null; c: string | null; r: string | null; raw: boolean }
interface Pair { x: Side; y: Side; stops: number[]; years: Point[][]; links: Map<number, Link> }

const root = document.getElementById('compare');
if (root) init(root);

function init(root: HTMLElement) {
  const cfg: Cfg = JSON.parse(document.getElementById('compare-data')!.textContent!);
  const $ = <T extends HTMLElement>(n: string) => root.querySelector<T>(`[data-c="${n}"]`)!;
  const places: (Place & { slug: string; text: string })[] = cfg.places.map(([iso, name, region, slug, text]) => ({ iso, name, region, slug, text }));
  const place = new Map(places.map((p) => [p.iso, p]));
  const nameOf = (iso: string) => place.get(iso)!.name;
  const region = new Map(places.map((p) => [p.iso, p.region]));
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const most = mostPeople(cfg.pop);
  /** The country this reader looked at elsewhere on the site. It gets a ring and a name, and the rest stays as it is. */
  const home = place.has(remembered().toUpperCase()) ? remembered().toUpperCase() : null;
  const els = {
    y: $<HTMLSelectElement>('y'), x: $<HTMLSelectElement>('x'), says: $('says'), strength: $('strength'), short: $('short'), notes: $('notes'), answer: $('answer'),
    fail: $('fail'), failSays: $('fail-says'), wait: $('wait'), plot: $('plot'), ytitle: $('ytitle'), xtitle: $('xtitle'), regions: $('regions'), size: $('size'),
    time: $('time'), play: $<HTMLButtonElement>('play'), year: $<HTMLInputElement>('year'), yearOut: $('year-out'), years: $('years'), late: $('late'), limits: $('limits'), limitsSay: $('limits-say'), raw: $<HTMLButtonElement>('raw'),
    country: $<HTMLInputElement>('country'), found: $('found'), card: $('card'), live: $('live'), hold: $('hold'), table: $('table'), sources: $('sources'),
  };

  // ---- What the address says
  const known = (k: string | null): string | null => (k && wordsOf.has(k) ? k : null);
  function read(): State {
    const q = new URLSearchParams(location.search);
    const y = known(q.get('y')) ?? START.y;
    let x = known(q.get('x')) ?? START.x;
    if (x === y) x = y === START.x ? START.y : START.x;
    const r = places.find((p) => p.region.toLowerCase() === (q.get('r') ?? '').toLowerCase())?.region ?? null;
    return { y, x, year: Number(q.get('year')) || null, c: asksFor(q, places.map((p) => [p.iso, p.name]))[0] ?? null, r, raw: q.get('n') === '1' };
  }
  function write(how: 'push' | 'replace') {
    const q = new URLSearchParams();
    if (st.y !== START.y || st.x !== START.x || st.year || st.c || st.r || st.raw) { q.set('y', st.y); q.set('x', st.x); }
    if (st.year) q.set('year', String(st.year));
    if (st.c) q.set('c', st.c);
    if (st.r) q.set('r', st.r);
    if (st.raw) q.set('n', '1');
    const to = `${location.pathname}${q.size ? `?${q}` : ''}`;
    if (to === location.pathname + location.search) return;
    history[how === 'push' ? 'pushState' : 'replaceState'](null, '', to);
  }

  // ---- Loading, once for each measure
  const files = new Map<string, Promise<Data>>();
  /** The measures that have arrived, so that a message names only the one that is missing. */
  const fileIn = new Set<string>();
  const load = (key: string): Promise<Data> => {
    let f = files.get(key);
    if (!f) {
      // A phone that has lost its connection can wait for minutes. After half a minute the reader is told.
      f = fetch(`${cfg.data}${key}.json`, { signal: AbortSignal.timeout?.(30_000) }).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<Data>; }).then(forPages);
      f.then(() => fileIn.add(key), () => files.delete(key));
      files.set(key, f);
    }
    return f;
  };
  const pairs = new Map<string, Pair>();
  function pairOf(y: Data, x: Data, raw: boolean): Pair {
    const id = `${y.key}|${x.key}|${raw}`;
    let p = pairs.get(id);
    if (!p) {
      const [a, b] = [sideOf(y, cfg.pop, raw), sideOf(x, cfg.pop, raw)];
      const stops = stopsOf(b, a);
      pairs.set(id, (p = { x: b, y: a, stops, years: stops.map((s) => pointsAt(b, a, s, cfg.pop)), links: new Map() }));
    }
    return p;
  }
  function viewAt(p: Pair, year: number | null): View | null {
    const at = year != null && p.stops.includes(year) ? year : p.stops.at(-1);
    if (at == null) return null;
    const i = p.stops.indexOf(at);
    if (!p.links.has(at)) p.links.set(at, linkOf(p.years[i], seedFor(p.x, p.y, at)));
    return viewOf(p.x, p.y, at, cfg.pop, p.links.get(at), p.stops);
  }

  let st = read();
  /** What was asked for last. On a slow connection a second choice can come before the figures for the first, and it builds on that one. */
  let want = st;
  let pair: Pair | null = null;
  let v: View | null = null;
  let chart: ReturnType<typeof mountBubbles> | null = null;
  /** The axes hold every year once a reader has moved through time or followed one country, until the next pair. */
  let steady = false;
  let playing = false;
  let ticket = 0;
  let sort: { key: SortKey; down: boolean } = { key: 'name', down: false };

  // ---- Going somewhere
  async function go(next: State, how: 'push' | 'replace' | 'none') {
    const mine = ++ticket;
    want = next;
    pause();
    const fresh = !pair || pair.y.d.key !== next.y || pair.x.d.key !== next.x;
    els.y.value = next.y;
    els.x.value = next.x;
    els.fail.hidden = true;
    const slow = setTimeout(() => {
      root.setAttribute('aria-busy', 'true');
      els.wait.textContent = `Loading the figures for ${[next.y, next.x].filter((k) => !fileIn.has(k)).map((k) => inText(wordsOf.get(k)!)).join(' and ')}…`;
      els.wait.hidden = false;
    }, 250);
    let a: Data;
    let b: Data;
    try {
      [a, b] = await Promise.all([load(next.y), load(next.x)]);
    } catch {
      if (mine === ticket) failed(next, how);
      return;
    } finally {
      clearTimeout(slow);
      if (mine === ticket) { root.removeAttribute('aria-busy'); els.wait.hidden = true; }
    }
    if (mine !== ticket) return; // the reader has moved on
    pause(); // the years of the last pair may have been set playing while this one was on its way
    const p = pairOf(a, b, next.raw);
    const view = viewAt(p, next.year);
    if (!view) return failed(next, how, true);
    pair = p;
    st = { ...next, year: next.year != null && p.stops.includes(next.year) && next.year !== p.stops.at(-1) ? next.year : null };
    want = st;
    if (how !== 'none') write(how);
    if (fresh) steady = false;
    if (st.year || st.c) steady = true;
    if (fresh) els.answer.style.minHeight = '';
    v = view;
    if (!chart) {
      chart = mountBubbles(els.plot, { places, most, calm, choose: (iso) => void go({ ...want, c: iso }, 'push') });
      chart.stack(p.years.at(-1)!);
      root.classList.add('on');
      els.play.disabled = els.year.disabled = false;
      new ResizeObserver(() => { if (!v || !chart) return; pause(); chart.settle(); paint(0); }).observe(els.plot);
    }
    paint(700, true);
  }
  function failed(next: State, how: 'push' | 'replace' | 'none', empty = false) {
    const lost = [next.y, next.x].filter((k) => !fileIn.has(k)).map((k) => inText(wordsOf.get(k)!));
    els.failSays.textContent = empty
      ? 'No year has figures for both of these in 25 countries or more. The chart still shows the last pair.'
      : `${lost.length ? `The figures for ${lost.join(' and ')}` : 'The figures'} did not arrive. ${v ? `The chart still shows ${inText(v.y.w)} against ${inText(v.x.w)}.` : 'The picture below is complete, but the controls need the figures.'}`;
    $('retry').hidden = empty;
    els.fail.hidden = false;
    $('retry').onclick = () => void go(next, how);
    // The pickers go back to what the picture shows.
    want = st;
    if (v) { els.y.value = st.y; els.x.value = st.x; }
  }

  // ---- Painting
  const set = (e: HTMLElement, text: string) => { if (e.textContent !== text) e.textContent = text; };
  const axisHtml = (t: ReturnType<typeof axisText>, up: boolean) => `<b>${esc(t.name)},</b> ${esc(t.unit)}${t.better ? ` <small>${up ? (t.better.startsWith('lower') ? '↓' : '↑') : ''} ${t.better}${up ? '' : ` ${t.better.startsWith('lower') ? '←' : '→'}`}</small>` : ''}${t.log ? ` <small class="tw-log">${t.log}</small>` : ''}`;

  /** Everything that changes from one year to the next. */
  function paintYear(view: View, ms: number): Promise<boolean> {
    const said = answer(view);
    set(els.says, said.says);
    set(els.strength, said.strength);
    set(els.short, shortAnswer(view.link));
    const i = view.stops.indexOf(view.year);
    els.year.value = String(i);
    els.year.setAttribute('aria-valuetext', String(view.year));
    set(els.yearOut, String(view.year));
    set(els.years, yearsText(view));
    els.late.hidden = !view.points.some((p) => isLate(p, view.year));
    const limits = limitsText(view);
    set(els.limitsSay, limits);
    els.limits.hidden = !limits || playing;
    const moving = chart!.draw(view, { chosen: st.c, home, region: st.r, years: steady ? pair!.years : null, playing }, ms);
    const d = chart!.drawn();
    const [ty, tx] = [axisHtml(axisText(view.y, d.ay), true), axisHtml(axisText(view.x, d.ax), false)];
    if (els.ytitle.innerHTML !== ty) els.ytitle.innerHTML = ty;
    if (els.xtitle.innerHTML !== tx) els.xtitle.innerHTML = tx;
    return moving;
  }

  let later = 0;
  function paint(ms: number, tell = false) {
    if (!v || !pair || !chart) return;
    const view = v;
    const p = pair;
    els.year.max = String(p.stops.length - 1);
    els.time.hidden = p.stops.length < 2;
    root.querySelectorAll<HTMLButtonElement>('[data-q]').forEach((b) => {
      const q = QUESTIONS.find((o) => o.id === b.dataset.q)!;
      const on = !st.raw && ((q.y === st.y && q.x === st.x) || (q.y === st.x && q.x === st.y));
      if (on && b.getAttribute('aria-pressed') !== 'true') b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: calm.matches ? 'auto' : 'smooth' });
      b.setAttribute('aria-pressed', String(on));
    });
    els.regions.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.region === st.r)));
    const counts = [view.y, view.x].some((s) => s.w.count);
    els.raw.hidden = !counts;
    set(els.raw, st.raw ? 'Show per 100,000 people' : 'Show plain numbers');
    if (document.activeElement !== els.country) els.country.value = st.c ? place.get(st.c)!.name : '';

    const seed = seedFor(view.x, view.y, view.year);
    const parts = withoutParts(view.points, region, seed);
    const zero = limitsAtZero(view, seed);
    const moving = paintYear(view, ms);
    // The one note that a chosen question brings with it comes first.
    const q = QUESTIONS.find((o) => o.trap && o.y === st.y && o.x === st.x);
    const given = q?.trap?.proof === 'income' ? givenIncome(view.points, view.year, cfg.income, seed) : null;
    const within = q?.trap?.proof === 'within' ? withinCountries(view.x, view.y, view.stops) : null;
    const trap = q && !st.raw && st.year == null ? [{ id: 'tie' as const, says: trapText(view, q, given, within) }].filter((t) => t.says) : [];
    const notes = [...trap, ...warnings(view, parts, zero, nameOf)];
    const html = notesHtml(notes);
    if (els.notes.innerHTML !== html) els.notes.innerHTML = html;
    els.notes.hidden = !notes.length;
    paintCard(view);
    const { rmax } = chart.drawn();
    if (els.size.dataset.r !== rmax.toFixed(1)) { els.size.dataset.r = rmax.toFixed(1); els.size.innerHTML = sizeHtml(most, rmax); }
    document.title = `${view.y.w.name} against ${inText(view.x.w)}${tail}`;

    clearTimeout(later);
    void moving.then((there) => {
      if (!there || view !== v) return;
      if (tell) say(view);
      later = window.setTimeout(() => { if (view === v) deeper(view, p, parts, zero, seed); }, 60);
    });
  }
  const tail = document.title.slice(document.title.lastIndexOf(' · '));

  function paintCard(view: View) {
    const html = st.c ? cardHtml(view, place.get(st.c)!, cfg.base) : standoutsHtml(chart!.drawn().odd.slice(0, 4).map((i) => place.get(i)!), view.link.word !== 'none', home ? place.get(home)! : null);
    if (els.card.innerHTML === html) return;
    const had = els.card.contains(document.activeElement);
    els.card.innerHTML = html;
    if (had) els.card.querySelector<HTMLElement>('[data-clear], [data-iso]')?.focus({ preventScroll: true });
  }
  function say(view: View) {
    const { says, strength } = answer(view);
    const c = st.c ? cardOf(view, place.get(st.c)!) : null;
    set(els.live, st.c ? (c ? `${c.name}. ${c.rows.map((r) => `${r.name}: ${r.value}`).join('. ')}. ${c.near}` : missingText(view, place.get(st.c)!)) : `${says} ${strength}`);
  }

  /** The slower part, once the bubbles have arrived: does the link stay the same, the table, and the sources. */
  function deeper(view: View, p: Pair, parts: ReturnType<typeof withoutParts>, zero: Link | null, seed: string) {
    const given = givenIncome(view.points, view.year, cfg.income, seed);
    const within = withinCountries(view.x, view.y, view.stops);
    // The first year in which the countries differ enough for a link, and the newest.
    const first = p.stops.find((y) => Number.isFinite(viewAt(p, y)!.link.rho));
    const others = [first, p.stops.at(-1)].filter((y, i, all): y is number => y != null && y !== view.year && all.indexOf(y) === i).map((year) => ({ year, link: viewAt(p, year)!.link }));
    els.hold.innerHTML = holdHtml(holdRows(view, parts, given, others, zero));
    const fine = Number.isFinite(view.link.rho);
    $('pairs').innerHTML = fine ? hundredHtml(pairsInHundred(view, view.link.rho < 0)) : '';
    set($('pairs-says'), pairsText(view) || 'No number was worked out for this pair and year.');
    set($('income-says'), incomeText(view, given) || (fine ? 'Too few countries have a figure for GDP per person to check this.' : 'There is no link to check.'));
    $('within').innerHTML = withinHtml(within, view.link);
    set($('within-says'), withinText(view, within) || 'Too few countries have figures for enough years to check this.');
    set($('gaps'), view.stops.length > 1 ? `Years with both measures in 25 countries or more: ${yearList(view.stops)}.` : `Only ${view.stops[0]} has both measures in 25 countries or more, so there are no years to play.`);
    paintTable(view);
    els.sources.innerHTML = [view.y, view.x].map((s) => `<a href="${esc(s.d.whoPage ?? cfg.credit.sourceUrl)}" rel="noopener">${esc(s.d.label)}</a> (${esc(s.d.code)})`).join('; ');
    set($('retrieved'), fetchedText(view));
    // Work out the other years while nobody is waiting, so that they play without a hitch.
    let i = p.stops.length;
    const idle = window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 30));
    const ahead = () => { while (--i >= 0) if (!p.links.has(p.stops[i])) { viewAt(p, p.stops[i]); if (pair === p) idle(ahead); return; } };
    idle(ahead);
  }
  function paintTable(view: View) {
    const key = (document.activeElement as HTMLElement | null)?.dataset.sortBy;
    els.table.innerHTML = tableHtml(view, place, sort.key, sort.down, st.c);
    if (key) els.table.querySelector<HTMLElement>(`[data-sort-by="${key}"]`)?.focus({ preventScroll: true });
    measure();
  }
  /** The site checks for tables wider than the screen when a page opens or changes size. This one was folded away then. */
  const measure = () => { if (els.table.clientWidth) dispatchEvent(new Event('resize')); };
  els.table.closest('details')!.addEventListener('toggle', measure);

  // ---- Years
  const hold = () => { els.answer.style.minHeight = `${els.answer.offsetHeight}px`; };
  /** Move to another year of the same pair while the reader is still on the way. */
  function pass(year: number, ms: number): Promise<boolean> {
    steady = true;
    v = viewAt(pair!, year)!;
    st.year = year === pair!.stops.at(-1) ? null : year;
    const now = notesHtml(warnings(v, undefined, undefined, nameOf));
    if (els.notes.innerHTML !== now) els.notes.innerHTML = now;
    els.notes.hidden = !now;
    const moving = paintYear(v, ms);
    if (st.c) paintCard(v);
    hold();
    return moving;
  }
  function pause() {
    if (!playing) return;
    playing = false;
    els.play.querySelector('span')!.textContent = 'Play';
    els.play.classList.remove('going');
  }
  const rest = (ms: number) => new Promise((r) => setTimeout(r, ms));
  let run = 0;
  async function play() {
    if (!pair || !v || !chart) return;
    if (playing) { pause(); chart.settle(); arrive(); return; }
    const mine = ++run;
    const p = pair;
    playing = true;
    els.play.querySelector('span')!.textContent = 'Pause';
    els.play.classList.add('going');
    hold();
    let i = p.stops.indexOf(v.year);
    if (i === p.stops.length - 1) {
      i = 0;
      await pass(p.stops[0], 800);
      if (!playing || mine !== run) return;
      await rest(500);
    }
    while (playing && mine === run && i < p.stops.length - 1) {
      i++;
      const there = await pass(p.stops[i], 460);
      if (!there) break;
      if (calm.matches) await rest(850);
    }
    if (mine !== run || !playing) return;
    pause();
    arrive();
  }
  /** The reader has stopped somewhere: say it in full, and put it in the address. */
  function arrive() {
    if (!v) return;
    write('replace');
    paint(0, true);
  }
  els.play.addEventListener('click', () => void play());
  els.year.addEventListener('input', () => {
    if (!pair) return;
    pause();
    hold();
    void pass(pair.stops[Number(els.year.value)], 200);
  });
  els.year.addEventListener('change', () => { chart?.settle(); arrive(); });

  // ---- Choosing
  const other = (k: 'x' | 'y') => (k === 'x' ? 'y' : 'x');
  for (const k of ['x', 'y'] as const) {
    els[k].addEventListener('change', () => {
      const key = els[k].value;
      // Choosing the measure that is already on the other side swaps the two.
      const next = { ...want, [k]: key };
      if (key === want[other(k)]) next[other(k)] = want[k];
      void go(next, 'push');
    });
  }
  $('swap').addEventListener('click', () => void go({ ...want, x: want.y, y: want.x }, 'push'));
  $('questions').addEventListener('click', (e) => {
    const q = QUESTIONS.find((o) => o.id === (e.target as HTMLElement).closest<HTMLElement>('[data-q]')?.dataset.q);
    if (q) void go({ ...want, y: q.y, x: q.x, year: null, raw: false }, 'push');
  });
  els.regions.addEventListener('click', (e) => {
    const r = (e.target as HTMLElement).closest<HTMLElement>('[data-region]')?.dataset.region;
    if (r) void go({ ...want, r: r === want.r ? null : r }, 'push');
  });
  els.raw.addEventListener('click', () => void go({ ...want, raw: !want.raw }, 'push'));
  els.notes.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-more]');
    if (!b) return;
    const list = els.notes.querySelector('ul')!;
    list.hidden = !list.hidden;
    b.setAttribute('aria-expanded', String(!list.hidden));
  });
  els.card.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const iso = t.closest<HTMLElement>('[data-iso]')?.dataset.iso;
    if (iso) void go({ ...want, c: iso }, 'push');
    else if (t.closest('[data-clear]')) void go({ ...want, c: null }, 'push');
  });
  els.table.addEventListener('click', (e) => {
    const key = (e.target as HTMLElement).closest<HTMLElement>('[data-sort-by]')?.dataset.sortBy as SortKey | undefined;
    if (!key || !v) return;
    // Numbers start with the highest, words with A.
    sort = { key, down: sort.key === key ? !sort.down : key !== 'name' && key !== 'region' };
    paintTable(v);
  });

  // ---- Finding a country
  let list: typeof places = [];
  let on = -1;
  const shut = () => { els.found.hidden = true; els.country.setAttribute('aria-expanded', 'false'); els.country.removeAttribute('aria-activedescendant'); on = -1; };
  function mark(i: number) {
    on = i;
    [...els.found.children].forEach((li, k) => li.setAttribute('aria-selected', String(k === i)));
    if (i >= 0) els.country.setAttribute('aria-activedescendant', `tw-f${i}`); else els.country.removeAttribute('aria-activedescendant');
  }
  function find() {
    const typed = els.country.value.trim();
    if (!typed) { shut(); if (want.c && v) void go({ ...want, c: null }, 'push'); return; }
    list = places.filter((p) => fits(typed, p.text)).slice(0, 7);
    els.found.innerHTML = list.length ? list.map((p, i) => `<li role="option" id="tw-f${i}" aria-selected="false" data-i="${i}"><i class="r-${p.region}"></i>${esc(p.name)}${chart && !v?.points.some((q) => q.iso === p.iso) ? '<small>no figure</small>' : ''}</li>`).join('') : '<li class="none" role="option" aria-disabled="true" aria-selected="false">No African country by that name</li>';
    els.found.hidden = false;
    els.country.setAttribute('aria-expanded', 'true');
    mark(list.length ? 0 : -1);
  }
  function take(i: number) {
    const p = list[i];
    if (!p) return;
    shut();
    els.country.value = p.name;
    els.country.blur();
    chart?.tell(p.iso);
    void go({ ...want, c: p.iso }, 'push').then(() => els.plot.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' }));
  }
  els.country.addEventListener('input', find);
  els.country.addEventListener('focus', () => els.country.select());
  els.country.addEventListener('blur', () => setTimeout(() => { shut(); els.country.value = want.c ? place.get(want.c)!.name : ''; }, 150));
  els.country.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { shut(); return; }
    if (els.found.hidden || !list.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); mark((on + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length); }
    if (e.key === 'Enter') { e.preventDefault(); take(Math.max(0, on)); }
  });
  els.found.addEventListener('pointerdown', (e) => e.preventDefault()); // keep the focus in the box until the click lands
  els.found.addEventListener('click', (e) => { const i = (e.target as HTMLElement).closest<HTMLElement>('[data-i]')?.dataset.i; if (i) take(Number(i)); });

  // ---- Taking it away
  $('csv').addEventListener('click', () => {
    if (!v) return;
    const rows = sortPoints(v.points, place, sort.key, sort.down);
    const text = csvOf(v, rows, place, { ...cfg.credit, page: location.href });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    a.download = `${v.y.d.key}-against-${v.x.d.key}-${v.year}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
  shareButton($('share') as HTMLButtonElement, () => sentenceOf($('says').textContent, $('strength').textContent));
  window.addEventListener('popstate', () => void go(read(), 'none'));

  // A choice made in the pickers before this script was ready counts too.
  if (!location.search && (els.y.value !== START.y || els.x.value !== START.x) && els.y.value !== els.x.value) void go({ ...st, y: els.y.value, x: els.x.value }, 'replace');
  else void go(st, 'none');
}
