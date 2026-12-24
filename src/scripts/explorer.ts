/**
 * The data explorer (/watch/explorer/): keeps the pickers, the sentences, the map, the list, the trend and the address
 * telling the same story. What is worked out and said comes from lib/explore.ts, and the HTML from lib/explorehtml.ts.
 */
import { mountChart } from './charts';
import { mountMap } from './explorermap';
import { mine as remembered } from './mine';
import { shareButton } from './share';
import { answer, brief, look, placesFrom, placesQuestion, rateCsv, regionName, simulate, tipOf, titleOf, trend, underTitle, type Measure, type Place, type Places, type SeriesMap, type Sex, type View } from '../lib/explore';
import { fromOf, legendHtml, listHtml, listNote, listTitle, missingText, notesHtml, numbersHtml, numbersTitle, pickedHtml, saysHtml, SHORT, toneHtml, trendNote, type By, type Order, type Sort } from '../lib/explorehtml';
import { forPages } from '../lib/figures';
import { rampOf } from '../lib/conditions';
import { fmtDate, theName } from '../lib/format';
import { esc } from '../lib/linechart';
import { asksFor, closest, fits } from '../lib/match';
import { nameInText } from '../lib/measures';

interface Cfg {
  measures: [key: string, label: string, topic: string, count: 0 | 1, sex: 0 | 1][];
  countries: [iso: string, name: string, slug: string, region: string, text: string][];
  topics: Record<string, [slug: string, name: string]>;
  data: string; profiles: string; topicBase: string; fetchedAt: string; first: Measure;
}
/** What the reader has chosen. */
interface State {
  i: string;
  /** Topic and region. '' is all of them. */
  g: string; r: string;
  sex: Sex;
  /** Counts as plain numbers, not for every 100,000 people. */
  n: boolean;
  /** null: the newest year that most countries have. */
  y: number | null;
  sort: Sort;
  /** One entry for each of the four colours. */
  c: (string | null)[];
}
const MOST = 4;

const root = document.getElementById('explorer');
if (root) init(root);

function init(root: HTMLElement) {
  const cfg: Cfg = JSON.parse(document.getElementById('explorer-data')!.textContent!);
  const $ = <T extends HTMLElement>(n: string) => root.querySelector<T>(`[data-x="${n}"]`)!;
  const START = cfg.first.key;
  // The page itself says so when this script never arrives.
  root.dataset.begun = '1';
  const measures = new Map(cfg.measures.map(([key, label, topic, count, sex]) => [key, { key, label, topic, count: !!count, sex: !!sex }]));
  const topics = [...new Set(cfg.measures.map(([, , t]) => t))];
  const all: (Place & { text: string })[] = cfg.countries.map(([iso, name, slug, region, text]) => ({ iso, name, slug, region, text }));
  const places = new Map(all.map((p) => [p.iso, p]));
  const nameOf = (iso: string) => places.get(iso)!.name;
  const home = all.find((p) => p.slug === remembered())?.iso ?? null;
  const hover = matchMedia('(hover: hover)').matches;
  const els = {
    measure: $<HTMLSelectElement>('measure'), topic: $<HTMLSelectElement>('topic'), region: $('region'), sex: $('sex'), sexWrap: $('sex-wrap'), unit: $('unit'), sort: $('sort'),
    fail: $('fail'), failSays: $('fail-says'), retry: $('retry'), wait: $('wait'), live: $('live'), title: $('title'), sub: $('sub'), says: $('says'), notes: $('notes'), topicLink: $<HTMLAnchorElement>('topic-link'),
    yearWrap: $('year-wrap'), play: $<HTMLButtonElement>('play'), year: $<HTMLInputElement>('year'), yearOut: $('year-out'), yearNote: $('year-note'), legend: $('legend'), tone: $('tone'),
    picked: $('picked'), findLabel: $('find-label'), country: $<HTMLInputElement>('country'), found: $('found'), home: $<HTMLButtonElement>('home'),
    listTitle: $('list-title'), listNote: $('list-note'), list: $('list'), all: $<HTMLButtonElement>('all'), missing: $('missing'),
    trend: $('trend'), trendNote: $('trend-note'), numbers: $<HTMLDetailsElement>('numbers'), numbersTitle: $('numbers-title'), table: $('table'),
    source: $<HTMLAnchorElement>('source'), code: $('code'), people: $('people'), cover: $('cover'), updated: $('updated'), retrieved: $('retrieved'), older: $('older'), csv: $<HTMLAnchorElement>('csv'), cite: $('cite'), citeCopy: $<HTMLButtonElement>('cite-copy'),
    four: $<HTMLDialogElement>('four'), fourSays: $('four-says'), fourList: $('four-list'),
  };
  const mapBox = document.getElementById('explorer-map')!;
  const lc = els.trend.querySelector<HTMLElement>('.lc')!;
  lc.dataset.live = '1';
  const chart = mountChart(lc, JSON.parse(lc.dataset.spec!));

  // ---- What the address says
  function read(): State {
    const q = new URLSearchParams(location.search);
    const asked = measures.get(q.get('i') ?? '');
    let g = topics.includes(q.get('g') ?? '') ? q.get('g')! : '';
    if (asked && g && asked.topic !== g) g = '';
    const i = asked?.key ?? (g ? cfg.measures.find(([, , t]) => t === g)![0] : START);
    const r = all.find((p) => p.region.toLowerCase() === (q.get('r') ?? '').toLowerCase())?.region ?? '';
    const c = asksFor(q, all.map((p) => [p.iso, p.name])).slice(0, MOST);
    const slots: unknown = history.state?.c;
    const sort = q.get('sort');
    return {
      i, g, r, n: q.get('n') === '1', y: Number(q.get('y')) || null,
      sex: q.get('sex') === 'F' ? 'F' : q.get('sex') === 'M' ? 'M' : 'B', sort: sort === 'low' || sort === 'az' ? sort : 'high',
      // After Back, every country has the colour it had. A shared link gives the colours out in order.
      c: Array.isArray(slots) && slots.length === MOST && slots.filter(Boolean).join() === c.join() ? slots : Array.from({ length: MOST }, (_, k) => c[k] ?? null),
    };
  }
  function addressOf(s: State): string {
    const q = new URLSearchParams();
    if (s.y) q.set('y', String(s.y));
    if (s.sex !== 'B') q.set('sex', s.sex);
    if (s.r) q.set('r', s.r);
    if (s.g) q.set('g', s.g);
    if (s.n) q.set('n', '1');
    if (s.sort !== 'high') q.set('sort', s.sort);
    for (const iso of s.c) if (iso) q.append('c', iso);
    const rest = String(q);
    return `${location.pathname}${s.i !== START || rest ? `?i=${s.i}${rest && `&${rest}`}` : ''}`;
  }
  function write(how: 'push' | 'replace') {
    const to = addressOf(st);
    if (to === location.pathname + location.search && how === 'push') return;
    history[how === 'push' ? 'pushState' : 'replaceState']({ c: st.c }, '', how === 'push' ? to : to + location.hash);
  }

  // ---- Files
  const files = new Map<string, Promise<unknown>>([[START, Promise.resolve(cfg.first)]]);
  const load = <T>(key: string): Promise<T> => {
    let f = files.get(key);
    if (!f) {
      f = fetch(`${cfg.data}${key}.json`, { signal: AbortSignal.timeout?.(30_000) }).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).then(forPages);
      // What did not arrive is asked for again next time.
      f.catch(() => files.delete(key));
      files.set(key, f);
    }
    return f as Promise<T>;
  };

  // ---- What is on the page now, and what was asked for. The page arrives with the first measure drawn, so that is where
  // it starts: every control works while another measure is on its way, and also when it never arrives.
  let st: State = { i: START, g: '', r: '', sex: 'B', n: false, y: null, sort: 'high', c: Array(MOST).fill(null) };
  let want = st;
  let file = cfg.first;
  let people: SeriesMap | null = null;
  let v: View = look(file, null, all, { sex: 'B', region: '', year: 0, unit: 'rate' });
  let sure: Places | null = null;
  let order: Order = { by: 'name', down: false };
  let ticket = 0;
  /** Ranges of places that were worked out before. */
  const known = new Map<string, Places>();

  /**
   * Goes to another view: first the figures, then the picture, then the address. Until the figures are here, everything
   * on the page stays as it is, title included. `hold`: what the reader has just used, which must not move away.
   */
  async function go(next: State, how: 'push' | 'replace' | 'none', say?: () => string, hold?: () => Element | null) {
    const mine = ++ticket;
    want = next;
    pause();
    els.fail.hidden = true;
    controls(next);
    const name = nameInText(measures.get(next.i)!);
    const slow = window.setTimeout(() => { root.setAttribute('aria-busy', 'true'); els.wait.textContent = `Loading the figures for ${name} …`; els.wait.hidden = false; }, 150);
    let m: Measure;
    let pop: { series: SeriesMap } | null;
    try {
      [m, pop] = await Promise.all([load<Measure>(next.i), measures.get(next.i)!.count && !next.n ? load<{ series: SeriesMap }>('population') : null]);
    } catch {
      if (mine === ticket) failed(next, how);
      return;
    } finally {
      clearTimeout(slow);
      if (mine === ticket) { root.removeAttribute('aria-busy'); els.wait.hidden = true; }
    }
    if (mine !== ticket) return;
    const before = hold?.()?.getBoundingClientRect().top;
    st = next;
    file = m;
    people = pop?.series ?? null;
    paint();
    const after = hold?.()?.getBoundingClientRect().top;
    if (before != null && after != null && Math.abs(after - before) > 1) scrollBy({ top: after - before, behavior: 'instant' });
    write(how === 'none' ? 'replace' : how);
    cite();
    if (say) tell(say());
  }
  /** Says what did not arrive and what is still true. The pickers go back to what is on the page. */
  function failed(next: State, how: 'push' | 'replace' | 'none') {
    const opening = !root.dataset.ready;
    els.failSays.textContent = next.i === file.key ? 'Could not load the population figures, so the rates for every 100,000 people cannot be shown. What you see has not changed.'
      : `Could not load ${nameInText(measures.get(next.i)!)}. ${opening ? 'What you see here is' : 'You are still looking at'} ${nameInText(file)}.`;
    els.fail.hidden = false;
    els.retry.onclick = () => void go(next, how, lead);
    // A page that opens without its measure still shows the countries and the region of the link.
    if (opening) { st = { ...next, i: START, g: '', n: false, y: null }; paint(); cite(); }
    want = st;
    controls(want);
    els.fail.scrollIntoView({ block: 'nearest' });
  }
  let later = 0;
  /** One short sentence for people who listen to the page. */
  const tell = (text: string) => { clearTimeout(later); later = window.setTimeout(() => (els.live.textContent = text), 120); };
  const lead = () => answer(v).lead.replaceAll('**', '');

  // ---- The pickers
  const press = (el: HTMLElement, value: string) => el.querySelectorAll<HTMLElement>('[data-value]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.value === value)));
  let listed = '';
  function controls(s: State) {
    if (listed !== s.g) {
      listed = s.g;
      els.measure.innerHTML = topics.filter((t) => !s.g || t === s.g).map((t) => `<optgroup label="${esc(t)}">${cfg.measures.filter((m) => m[2] === t).map(([key, label]) => `<option value="${key}">${esc(label)}</option>`).join('')}</optgroup>`).join('');
    }
    els.measure.value = s.i;
    els.topic.value = s.g;
    press(els.region, s.r); press(els.sex, s.sex); press(els.sort, s.sort); press(els.unit, s.n ? 'number' : 'rate');
    els.sexWrap.hidden = !measures.get(s.i)!.sex;
    // The bar folds up on a phone, and its button says how many choices are in use.
    els.measure.closest('.filterbar')!.dispatchEvent(new Event('change'));
  }

  // ---- Painting
  const html = new WeakMap<HTMLElement, string>();
  /** Writes only what is new: a passage that is being read aloud stops when it is touched. */
  const put = (el: HTMLElement, s: string) => { if (html.get(el) !== s) { html.set(el, s); el.innerHTML = s; } };
  const set = (el: HTMLElement, s: string) => { if (el.textContent !== s) el.textContent = s; };
  /** Redraws part of the page. The focus stays on the same country, or goes where `else_` says. */
  function keeping(el: HTMLElement, what: string, draw: () => void, other?: () => HTMLElement | null) {
    const on = el.contains(document.activeElement) ? (document.activeElement as HTMLElement).closest<HTMLElement>(`[data-${what}]`)?.dataset[what] : undefined;
    draw();
    if (on == null || el.contains(document.activeElement)) return;
    const again = el.querySelector<HTMLElement>(`[data-${what}="${on}"]`);
    (again?.offsetParent ? again : other?.())?.focus({ preventScroll: true });
  }

  /** `rest`: the reader has stopped here. While a year slider moves, only the parts that show a year are drawn. */
  function paint(rest = true) {
    v = look(file, people, all, { sex: st.sex, region: st.r, year: st.y ?? 0, unit: st.n ? 'number' : 'rate' });
    const from = fromOf(st.sort);
    const question = placesQuestion(v, from);
    sure = (question && known.get(question.id)) ?? null;
    const said = answer(v);
    set(els.title, titleOf(v));
    set(els.sub, underTitle(v));
    put(els.says, saysHtml(said));
    put(els.notes, notesHtml(said));
    els.year.max = String(v.years.length - 1);
    els.year.value = String(v.years.indexOf(v.year));
    els.year.setAttribute('aria-valuetext', String(v.year));
    set(els.yearOut, String(v.year));
    map.paint(v, from, sure, st.c);
    paintList();
    paintPicked();
    if (!rest) return;

    els.unit.hidden = !v.counts;
    const topic = cfg.topics[v.m.key];
    els.topicLink.hidden = !topic;
    // The disease page opens on the same measure and countries. It has room for three (disease.ts).
    const along = st.c.filter(Boolean).slice(0, 3).join(',');
    if (topic) { els.topicLink.href = `${cfg.topicBase}${topic[0]}/?m=${v.m.key}${v.counts && !v.rate ? '&as=number' : ''}${along && `&c=${along}`}`; set(els.topicLink, `${topic[1]}: background and limits`); }
    els.yearWrap.hidden = v.years.length < 2;
    els.yearNote.hidden = v.years.length > 1;
    set(els.yearNote, `WHO gives this measure for ${v.year} only.`);
    els.legend.className = `legend ${rampOf(v.m)}`;
    put(els.legend, legendHtml(v));
    put(els.tone, toneHtml(v));
    mapBox.querySelector('svg')!.setAttribute('aria-label', `Map of Africa: ${titleOf(v)}, ${v.year}`);
    const chosen = st.c.filter(Boolean).length;
    els.trend.classList.toggle('ex-many', chosen > 1);
    set(els.trendNote, trendNote(v, chosen));
    chart.update(trend(v, st.c, all) as Parameters<typeof chart.update>[0]);
    for (const id of ['ranks', 'typical', 'totals']) root.querySelector<HTMLElement>(`[data-assume="${id}"]`)!.hidden = id !== (v.counts ? 'totals' : question ? 'ranks' : 'typical');
    set(els.numbersTitle, numbersTitle(v));
    paintTable();
    set(els.code, v.m.code);
    els.source.href = v.m.whoPage ?? 'https://www.who.int/data/gho';
    els.people.hidden = !v.rate;
    set(els.cover, v.years.length > 1 ? `${v.years[0]} to ${v.years.at(-1)}` : String(v.year));
    set(els.updated, v.m.sourceUpdated ? fmtDate(v.m.sourceUpdated) : 'not stated');
    set(els.retrieved, fmtDate(v.m.fetchedAt ?? cfg.fetchedAt));
    set(els.older, v.m.older ?? '');
    els.older.hidden = !v.m.older;
    els.csv.href = `${cfg.data}${v.m.key}.csv`;
    document.title = `${titleOf(v)}${v.region ? ` in ${regionName(v.region)}` : ''}, ${v.year} · ${pageTitle}`;
    // How sure the places are takes a moment to work out, so it is done when nobody is waiting, once for each view. A page
    // that opens on a country does it at once, so that the sentence is complete before it is scrolled into view.
    const when = root.dataset.ready ? idle : (f: () => void) => f();
    if (question && !sure) when(() => {
      // Not for a year that a thumb has already left behind.
      if (placesQuestion(v, fromOf(st.sort))?.id !== question.id) return;
      if (!known.has(question.id)) known.set(question.id, placesFrom(question, simulate(question)));
      sure = known.get(question.id)!;
      map.paint(v, from, sure, st.c);
      addRanges();
      paintPicked();
      paintTable();
    });
  }
  const pageTitle = document.title;
  const soon = window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 60));
  const idle = (f: () => void) => void soon(f, { timeout: 600 });

  let open = false;
  function paintList() {
    keeping(els.list, 'iso', () => put(els.list, listHtml(v, st.sort, st.c, places, sure, hover)), () => (els.all.hidden ? null : els.all));
    const long = v.rows.length > SHORT + 3;
    for (const ramp of ['cover', 'neutral']) els.list.classList.toggle(ramp, ramp === rampOf(v.m));
    els.list.classList.toggle('short', long && !open);
    els.all.hidden = !long;
    set(els.all, open ? `Show the first ${SHORT} only` : `Show all ${v.rows.length} countries`);
    set(els.listTitle, listTitle(v, st.sort));
    set(els.listNote, listNote(v, sure));
    set(els.missing, missingText(v));
    els.missing.hidden = !els.missing.textContent;
  }
  /** Adds the possible places to the rows that are there, so that nothing moves away from under a finger. */
  function addRanges() {
    const made = document.createElement('ul');
    made.innerHTML = listHtml(v, st.sort, st.c, places, sure, hover);
    const old = els.list.querySelectorAll<HTMLElement>('.ex-row');
    made.querySelectorAll<HTMLElement>('.ex-row').forEach((b, k) => {
      if (old[k]?.dataset.iso !== b.dataset.iso) return;
      old[k].querySelector('.r')!.innerHTML = b.querySelector('.r')!.innerHTML;
      if (b.dataset.tip) old[k].dataset.tip = b.dataset.tip;
    });
    html.set(els.list, listHtml(v, st.sort, st.c, places, sure, hover));
    set(els.listNote, listNote(v, sure));
  }
  function paintPicked() {
    keeping(els.picked, 'off', () => put(els.picked, pickedHtml(v, st.c, places, fromOf(st.sort), sure, cfg.profiles)), () => els.picked.querySelector<HTMLElement>('[data-off]') ?? els.country);
    const n = st.c.filter(Boolean).length;
    set(els.findLabel, n ? 'Add another country' : 'Find or compare countries');
    els.home.hidden = !home || st.c.includes(home) || n >= MOST;
    if (home) set(els.home, `Add ${theName(nameOf(home))}`);
  }
  function paintTable() {
    if (!els.numbers.open) return void (els.table.dataset.old = '1');
    delete els.table.dataset.old;
    keeping(els.table, 'by', () => put(els.table, numbersHtml(v, order, fromOf(st.sort), sure, cfg.profiles)));
    // The site checks which tables are wider than the screen when a page opens or changes its size.
    dispatchEvent(new Event('resize'));
  }
  els.numbers.addEventListener('toggle', paintTable);
  function cite() {
    const today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    set(els.cite, `Africa Public Health Task Force. Data explorer: ${titleOf(v)}, ${regionName(v.region)}, ${v.year}${v.years.length > 1 ? `; over time, ${v.years[0]} to ${v.years.at(-1)}` : ''}. Figures: WHO Global Health Observatory, code ${v.m.code}${v.rate ? '; population: World Bank' : ''}. Accessed ${today}. ${new URL(addressOf(st), location.href).href}`);
  }

  // ---- Choosing countries
  const map = mountMap(mapBox, places, home ?? 'DZA', (iso) => pick(iso));
  const said = (iso: string) => tipOf(v, places.get(iso)!, fromOf(st.sort), sure?.get(iso)).replaceAll('|', ', ');
  function pick(iso: string, hold?: () => Element | null) {
    if (want.c.includes(iso)) return void go({ ...want, c: want.c.map((x) => (x === iso ? null : x)) }, 'push', () => `${nameOf(iso)} is removed.`, hold);
    const free = want.c.indexOf(null);
    if (free < 0) return tooMany(iso, hold);
    void go({ ...want, c: want.c.map((x, k) => (k === free ? iso : x)) }, 'push', () => `${said(iso)}. Added.`, hold);
  }
  /** Nobody is taken out behind the reader's back: a fifth country asks which one it should replace. */
  function tooMany(iso: string, hold?: () => Element | null) {
    els.fourSays.textContent = `To add ${theName(nameOf(iso))}, choose the one to take out.`;
    els.fourList.innerHTML = want.c.map((x, k) => `<button type="button" class="s${k + 1}" data-out="${k}">${esc(nameOf(x!))}</button>`).join('');
    els.fourList.onclick = (e) => {
      const k = (e.target as HTMLElement).closest<HTMLElement>('[data-out]')?.dataset.out;
      if (k == null) return;
      const out = want.c[Number(k)]!;
      els.four.close();
      void go({ ...want, c: want.c.map((x, j) => (j === Number(k) ? iso : x)) }, 'push', () => `${said(iso)}. Added in place of ${theName(nameOf(out))}.`, hold);
    };
    els.four.showModal();
  }
  $('four-keep').addEventListener('click', () => els.four.close());
  els.four.addEventListener('click', (e) => { if (e.target === els.four) els.four.close(); });

  const rowOf = (iso: string) => () => els.list.querySelector(`[data-iso="${iso}"]`);
  els.list.addEventListener('click', (e) => { const iso = (e.target as Element).closest<HTMLElement>('[data-iso]')?.dataset.iso; if (iso) pick(iso, rowOf(iso)); });
  els.list.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') map.ring((e.target as Element).closest<HTMLElement>('[data-iso]')?.dataset.iso ?? null); });
  els.list.addEventListener('pointerleave', () => map.ring(null));
  els.all.addEventListener('click', () => {
    open = !open;
    paintList();
    if (open) els.list.querySelectorAll<HTMLElement>('.ex-row')[SHORT]?.focus({ preventScroll: true });
    else els.all.scrollIntoView({ block: 'nearest' });
  });
  els.picked.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const off = t.closest<HTMLElement>('[data-off]')?.dataset.off;
    if (off) pick(off);
    const y = Number(t.closest<HTMLElement>('[data-year]')?.dataset.year);
    // The button goes with the old year. The keyboard then stands on the first thing in the box again.
    if (y) void go({ ...want, y }, 'push', lead).then(() => { if (!els.picked.contains(document.activeElement)) (els.picked.querySelector<HTMLElement>('[data-year]') ?? els.picked.querySelector<HTMLElement>('.ex-go a'))?.focus({ preventScroll: true }); });
  });
  els.home.addEventListener('click', () => { if (home) pick(home); });

  // ---- Finding a country by name
  let hits: typeof all = [];
  let on = -1;
  const shut = () => { els.found.hidden = true; els.country.setAttribute('aria-expanded', 'false'); els.country.removeAttribute('aria-activedescendant'); on = -1; };
  function mark(k: number) {
    on = k;
    [...els.found.children].forEach((li, j) => li.setAttribute('aria-selected', String(j === k)));
    if (k >= 0) els.country.setAttribute('aria-activedescendant', `ex-f${k}`); else els.country.removeAttribute('aria-activedescendant');
  }
  function find() {
    const typed = els.country.value.trim();
    if (!typed) return shut();
    hits = all.filter((p) => fits(typed, p.text));
    if (!hits.length) hits = closest(typed, all.map((p) => p.text)).map((k) => all[k]);
    hits = hits.slice(0, 6);
    els.found.innerHTML = hits.length
      ? hits.map((p, k) => { const x = v.at.get(p.iso)?.get(v.year); return `<li role="option" id="ex-f${k}" aria-selected="false" data-n="${k}"><span>${esc(p.name)}</span><small>${want.c.includes(p.iso) ? 'chosen' : x ? esc(brief(v, x)) : 'no figure'}</small></li>`; }).join('')
      : '<li class="none" role="option" aria-disabled="true" aria-selected="false">No African country by that name</li>';
    els.found.hidden = false;
    els.country.setAttribute('aria-expanded', 'true');
    mark(hits.length ? 0 : -1);
  }
  function take(k: number) {
    const p = hits[k];
    if (!p) return;
    shut();
    els.country.value = '';
    // On a phone the keyboard would hide the answer.
    if (!hover) els.country.blur();
    if (want.c.includes(p.iso)) { tell(`${p.name} is chosen already.`); bring(els.picked.querySelector(`[data-iso="${p.iso}"]`)); return; }
    pick(p.iso);
  }
  els.country.addEventListener('input', find);
  els.country.addEventListener('blur', () => setTimeout(shut, 150));
  els.country.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { shut(); return; }
    if (els.found.hidden || !hits.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); mark((on + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length); }
    if (e.key === 'Enter') { e.preventDefault(); take(Math.max(0, on)); }
  });
  els.found.addEventListener('pointerdown', (e) => e.preventDefault()); // the box keeps the focus until the click lands
  els.found.addEventListener('click', (e) => { const k = (e.target as HTMLElement).closest<HTMLElement>('[data-n]')?.dataset.n; if (k) take(Number(k)); });

  // ---- Years
  let timer = 0;
  let frame = 0;
  /** While the years go by, a sentence of another length must not push the slider away. */
  const steady = () => { els.says.style.minHeight = `${els.says.offsetHeight}px`; };
  function pass(k: number) {
    const y = v.years[k];
    st = want = { ...st, y: y === v.full ? null : y };
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => { steady(); paint(false); });
  }
  /** The reader has stopped at a year: say it in full, and put it in the address. */
  function settle() {
    cancelAnimationFrame(frame);
    const before = els.yearWrap.getBoundingClientRect().top;
    els.says.style.minHeight = '';
    paint();
    const by = els.yearWrap.getBoundingClientRect().top - before;
    if (Math.abs(by) > 1) scrollBy({ top: by, behavior: 'instant' });
    write('replace');
    cite();
    tell(lead());
  }
  function pause() {
    if (!timer) return;
    clearInterval(timer);
    timer = 0;
    els.play.classList.remove('going');
    els.play.querySelector('span')!.textContent = 'Play';
  }
  els.play.addEventListener('click', () => {
    if (timer) { pause(); settle(); return; }
    els.play.classList.add('going');
    els.play.querySelector('span')!.textContent = 'Pause';
    let k = v.years.indexOf(v.year);
    if (k >= v.years.length - 1) pass(k = 0);
    timer = window.setInterval(() => {
      pass(++k);
      if (k >= v.years.length - 1) { pause(); settle(); }
    }, 700);
  });
  els.year.addEventListener('input', () => { pause(); pass(Number(els.year.value)); });
  els.year.addEventListener('change', settle);

  // ---- The other choices
  const chips = (el: HTMLElement, next: (value: string) => Partial<State>, how: 'push' | 'replace' = 'push', say = lead) =>
    el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-value]');
      if (b && b.getAttribute('aria-pressed') !== 'true') void go({ ...want, ...next(b.dataset.value!) }, how, say, () => b);
    });
  els.measure.addEventListener('change', () => void go({ ...want, i: els.measure.value, y: null }, 'push', lead));
  els.topic.addEventListener('change', () => {
    const g = els.topic.value;
    const stays = !g || measures.get(want.i)!.topic === g;
    void go({ ...want, g, ...(!stays && { i: cfg.measures.find(([, , t]) => t === g)![0], y: null }) }, 'push', lead);
  });
  chips(els.region, (r) => ({ r }));
  chips(els.sex, (sex) => ({ sex: sex as Sex }));
  chips(els.unit, (u) => ({ n: u === 'number' }));
  chips(els.sort, (sort) => ({ sort: sort as Sort }), 'replace', () => `${listTitle(v, st.sort)}.`);
  els.table.addEventListener('click', (e) => {
    // The whole heading counts, not only its words.
    const by = (e.target as HTMLElement).closest('th')?.querySelector<HTMLElement>('[data-by]')?.dataset.by as By | undefined;
    if (!by) return;
    // Numbers start with the highest, names with A, and places with the first.
    order = { by, down: order.by === by ? !order.down : by === 'v' || by === 'n' };
    paintTable();
  });

  // ---- Taking it away
  els.csv.addEventListener('click', (e) => {
    if (!v.rate) return;
    e.preventDefault();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([rateCsv(v, cfg.fetchedAt)], { type: 'text/csv;charset=utf-8' }));
    a.download = `${v.m.key}-per-100000-people.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
  shareButton($<HTMLButtonElement>('share'), lead);
  els.citeCopy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(els.cite.textContent ?? ''); els.citeCopy.textContent = 'Copied'; } catch { els.citeCopy.textContent = 'Select the text to copy it'; }
    setTimeout(() => (els.citeCopy.textContent = 'Copy citation'), 1800);
  });

  // ---- Opening the page
  /** Scrolls just far enough to show an element whole, below the menu that stays at the top. */
  function bring(el: Element | null) {
    if (!el) return;
    const top = parseFloat(getComputedStyle(els.trend).scrollMarginTop) || 0;
    const r = el.getBoundingClientRect();
    if (r.top >= top && r.bottom <= innerHeight - 8) return;
    scrollBy({ top: r.top < top ? r.top - top : Math.min(r.top - top, r.bottom - innerHeight + 16), behavior: 'instant' });
  }
  window.addEventListener('popstate', () => void go(read(), 'none', lead));
  // A choice made in the picker before this script was ready counts too.
  const early = !location.search && measures.has(els.measure.value) && els.measure.value !== START ? els.measure.value : '';
  void go(early ? { ...read(), i: early } : read(), 'none').then(() => {
    root.dataset.ready = '1';
    // A link from another page can name a country. It has to be in view when the page opens.
    const kind = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type;
    if (st.c.some(Boolean) && !location.hash && kind !== 'reload' && kind !== 'back_forward' && scrollY < 40 && els.fail.hidden) bring(els.picked);
  });
}
