/**
 * The chooser on /data/. The first card is in the page; every other one is made here from a small file,
 * /data/preview/<table>.json, with the same functions (src/lib/datacard.ts).
 */
import { filesHtml, factsHtml, stripHtml, stripText, steady, rowsHtml, rowsNote, newestHtml, newestText, columnsHtml, mapTitle, mapCells, mapScale, examples, citation, answer, search, withUnit, type Card, type Place } from '../lib/datacard.ts';
import { classes, keyLabels, keySteps } from '../lib/breaks.ts';
import { fmtNum, fmtDate, theName } from '../lib/format.ts';
import { mine, keepMine } from './mine.ts';

interface Cfg { places: Place[]; packs: Record<string, [string, string]>; start: Card; base: string; units: Record<string, [string, number]> }
interface Matrix { measures: string[]; figures: Record<string, ([number, number] | 0)[]> }

const root = document.getElementById('dl');
if (root) init(root);

function init(root: HTMLElement) {
  const cfg: Cfg = JSON.parse(document.getElementById('dl-data')!.textContent!);
  const $ = <T extends HTMLElement>(n: string) => document.querySelector<T>(`[data-d="${n}"]`)!;
  const names = new Map(cfg.places.map((p) => [p.iso, p.name]));
  const cards = new Map<string, Promise<Card>>([[cfg.start.id, Promise.resolve(cfg.start)]]);
  const links = [...root.querySelectorAll<HTMLAnchorElement>('.dl-list a[data-m]')];
  const byId = new Map(links.map((a) => [a.dataset.m!, a]));
  const phone = matchMedia('(max-width: 899px)');
  const el = { q: $<HTMLInputElement>('q'), topics: $('topics'), list: $('list'), card: $('card'), country: $<HTMLSelectElement>('country'), answer: $('answer'), live: $('live'), error: $('error'), pack: $<HTMLSelectElement>('pack'), hint: $('hint'), nothing: $('nothing') };
  const map = document.getElementById('dl-map')!;
  const today = new Date().toISOString().slice(0, 10);

  const load = (id: string): Promise<Card> => {
    if (!cards.has(id)) {
      cards.set(id, fetch(`${cfg.base}preview/${id}.json`).then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      }));
      // A failed download may work the next time.
      cards.get(id)!.catch(() => cards.delete(id));
    }
    return cards.get(id)!;
  };

  const fromAddress = () => {
    const p = new URLSearchParams(location.search);
    const iso = (p.get('c') ?? '').toUpperCase();
    return { m: byId.has(p.get('m') ?? '') ? p.get('m')! : cfg.start.id, c: names.has(iso) ? iso : '' };
  };
  const st = { ...fromAddress(), topic: '' };
  if (!st.c && names.has(mine().toUpperCase())) st.c = mine().toUpperCase();
  let card = cfg.start;

  // ---------------------------------------------------------------- The card
  function paintMap(c: Card) {
    const m = c.m!;
    const cls = classes(mapScale(c), c.id === 'population');
    const cells = mapCells(c, names, cls);
    map.className = `map dl-${m.map.ramp} ${m.map.ramp}`;
    map.querySelectorAll<SVGAElement>('[data-iso]').forEach((a) => {
      const iso = a.dataset.iso!;
      const { step, tip } = cells.get(iso)!;
      const shape = a.querySelector('path, circle, use') ?? a.firstElementChild;
      shape?.setAttribute('class', `q${step}`);
      a.dataset.tip = tip;
      a.setAttribute('aria-label', tip.replaceAll('|', ', '));
      a.classList.toggle('sel', iso === st.c);
      // The same figures are in the table below, so the keyboard does not have to pass 54 countries.
      a.setAttribute('tabindex', '-1');
    });
    const steps = keySteps(cls);
    const key = $('key');
    key.className = `legend ${m.map.ramp} dl-${m.map.ramp}`;
    key.innerHTML = `${keyLabels(cls, fmtNum).map((l, i) => `<span class="key"><i class="q${steps[i]}"></i>${l}</span>`).join('')}<span class="key"><i class="q0"></i>${[...cells.values()].some((x) => x.limit) ? 'No figure, or only a limit' : 'No figure'}</span>`;
    $('map-title').textContent = mapTitle(c);
  }
  function paintCountry() {
    const has = Boolean(card.m && st.c);
    el.answer.hidden = !has;
    if (has) el.answer.textContent = answer(card, st.c, names.get(st.c)!);
    el.country.value = st.c;
    map.querySelectorAll<SVGAElement>('[data-iso]').forEach((a) => a.classList.toggle('sel', a.dataset.iso === st.c));
    document.querySelectorAll<HTMLElement>('[data-d="newest"] tr[data-iso]').forEach((r) => r.classList.toggle('on', r.dataset.iso === st.c));
    const ex = examples(card, st.c, names);
    document.querySelectorAll<HTMLElement>('[data-ex]').forEach((p) => { p.textContent = ex[p.dataset.ex as keyof typeof ex]; });
    $('sheets-one').hidden = !ex.sheetsOne;
  }
  function paint(c: Card) {
    card = c;
    $('dot').className = `fam${c.slot ? ` f${c.slot}` : ''}`;
    $('dot').hidden = !c.slot;
    for (const k of ['topic', 'title', 'text'] as const) $(k).textContent = c[k];
    $('note').textContent = c.note ?? '';
    $('note').hidden = !c.note;
    $('files').innerHTML = filesHtml(c);
    const page = $<HTMLAnchorElement>('page');
    page.hidden = !c.page;
    if (c.page) { page.href = c.page.href; page.textContent = c.page.label; }
    $('facts').innerHTML = factsHtml(c, names);
    $('look').classList.toggle('plain', !c.m);
    for (const k of ['map-box', 'newest-box'] as const) $(k).hidden = !c.m;
    $('strip-box').hidden = !c.m || steady(c);
    el.country.closest<HTMLElement>('.dl-ask')!.hidden = !c.m;
    if (c.m) {
      $('strip').innerHTML = stripHtml(c);
      $('strip-from').textContent = String(c.m.years[0]);
      $('strip-to').textContent = c.m.years[0] === c.m.years[1] ? '' : String(c.m.years[1]);
      $('strip-text').textContent = stripText(c);
      $('newest').innerHTML = newestHtml(c, names);
      paintMap(c);
    }
    $('rows').innerHTML = rowsHtml(c);
    $('rows-note').textContent = rowsNote(c);
    $('rows-note').hidden = !rowsNote(c);
    $('columns-box').hidden = !c.columns;
    $('columns').innerHTML = columnsHtml(c);
    document.querySelectorAll<HTMLElement>('[data-assume]').forEach((d) => { d.hidden = d.dataset.assume !== c.assume; });
    $('cite').textContent = citation(c, today);
    const terms = $<HTMLAnchorElement>('terms');
    terms.href = c.terms.href;
    terms.textContent = c.terms.label;
    $('ex-title').textContent = c.title;
    links.forEach((a) => (a.dataset.m === c.id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
    paintCountry();
    reveal(c.id);
    dispatchEvent(new Event('resize')); // lets the page mark tables that scroll sideways
  }
  /** Keeps the chosen table in view in the list beside the card, without moving the page. */
  function reveal(id: string) {
    const a = byId.get(id);
    if (!a?.offsetParent) return;
    const [box, at] = [el.list.getBoundingClientRect(), a.getBoundingClientRect()];
    if (at.top < box.top + 36 || at.bottom > box.bottom) el.list.scrollTop += at.top - box.top - 80;
  }
  /** Puts the chosen table on the card. `move` brings the reader to it, on a phone or from further down the page. */
  async function show(id: string, move = false) {
    const wait = setTimeout(() => el.card.setAttribute('aria-busy', 'true'), 150);
    try {
      const c = await load(id);
      if (st.m !== id) return; // the reader has already chosen something else
      el.error.hidden = true;
      paint(c);
      el.live.textContent = `Now showing: ${c.title}. ${c.m ? `${c.m.years[0]} to ${c.m.years[1]}, ${c.m.countries} countries.` : `${fmtNum(c.rows)} rows.`}`;
    } catch {
      if (st.m !== id) return;
      const name = byId.get(id)?.querySelector('b')?.textContent ?? id;
      // The card keeps what it showed, and says so. The files themselves have fixed addresses.
      el.error.innerHTML = '';
      el.error.append(`We could not load the preview of “${name}”. The card below still shows “${card.title}”. You can take the file itself: `);
      for (const [k, n] of [['xlsx', 'Excel'], ['csv', 'CSV']] as const) {
        const a = Object.assign(document.createElement('a'), { href: `${cfg.base}${id}.${k}`, textContent: n });
        a.setAttribute('download', '');
        el.error.append(a, k === 'xlsx' ? ', ' : '. ');
      }
      const again = Object.assign(document.createElement('button'), { type: 'button', className: 'linkish', textContent: 'Try again' });
      again.onclick = () => show(id, true);
      el.error.append(again);
      el.error.hidden = false;
    } finally {
      clearTimeout(wait);
      el.card.removeAttribute('aria-busy');
    }
    if (move) {
      (el.error.hidden ? $('title') : el.error.querySelector('button')!).focus({ preventScroll: true });
      el.card.scrollIntoView({ block: 'start' });
    }
  }
  const address = () => {
    const p = new URLSearchParams();
    if (st.m !== cfg.start.id || st.c) p.set('m', st.m);
    if (st.c) p.set('c', st.c);
    const q = p.toString();
    return `${location.pathname}${q ? `?${q}` : ''}`;
  };
  /** Each choice is a step that Back undoes. The country is kept with it, because a remembered one is not in the address. */
  const step = () => history.pushState({ m: st.m, c: st.c }, '', address());
  function choose(id: string, move: boolean, iso = '') {
    const place = Boolean(iso) && iso !== st.c;
    if (place) { st.c = iso; keepMine(iso); el.pack.value = iso; paintPack(); }
    const same = id === st.m && !place;
    st.m = id;
    if (!same) step();
    open(false);
    show(id, move);
  }
  function setCountry(iso: string, push = true) {
    if (iso === st.c) return;
    st.c = iso;
    keepMine(iso);
    if (push) step();
    paintCountry();
    if (iso) { el.pack.value = iso; paintPack(); }
  }
  addEventListener('popstate', (e) => {
    // A link to a part of this page also ends here. It has no state of its own, and leaves the country as it is.
    const read = fromAddress();
    const to: { m: string; c: string } = e.state ?? { m: read.m, c: read.c || st.c };
    const other = to.m !== st.m;
    st.c = to.c;
    st.m = to.m;
    if (other) show(st.m);
    else paintCountry();
  });

  // ---------------------------------------------------------------- Finding a measure
  /** On a phone the list is closed until the reader types or picks a topic. */
  function open(yes: boolean) { root.classList.toggle('open', yes); }
  let matrix: Promise<Matrix> | undefined;
  const texts = links.map((a) => a.dataset.q!);
  const topicOf = links.map((a) => a.closest<HTMLElement>('.dl-group')!.dataset.topic!);
  /** The country in the question, and a number for each question, so that a late answer is not written under a newer one. */
  let asked = '', turn = 0;
  async function filter() {
    const typed = el.q.value.trim();
    const { iso, hits, how, said } = search(typed, cfg.places, texts, (i) => !st.topic || topicOf[i] === st.topic);
    const n = hits.length, now = ++turn;
    asked = iso;
    links.forEach((a, i) => { a.parentElement!.hidden = !hits.includes(i); });
    root.querySelectorAll<HTMLElement>('.dl-group').forEach((g) => { g.hidden = !g.querySelector('li:not([hidden])'); });
    el.nothing.hidden = how === 'fits';
    if (how === 'elsewhere') el.nothing.textContent = `Not under “${el.topics.querySelector('[aria-pressed="true"]')!.firstChild!.textContent!.trim()}”. This is what the other topics have.`;
    if (how === 'respelt') el.nothing.textContent = `Nothing here is called “${typed}”. This is for “${said}”.`;
    if (how === 'partly') el.nothing.textContent = `Nothing here has every word of “${typed}”. This comes closest.`;
    if (how === 'nothing') el.nothing.textContent = /\b(provinces?|districts?|counties|county|regions?|regional|survey|surveys|dhs)\b/i.test(typed)
      ? 'Results by province are not offered here as files yet. The reason, and where to ask for them, is at the end of “Every file” further down.'
      : `Nothing here is called “${typed}”. Try a shorter or more general word, such as “malaria”, “water” or “doctors”.`;
    el.live.textContent = typed || st.topic ? `${how === 'fits' ? '' : `${el.nothing.textContent} `}${n} ${n === 1 ? 'table' : 'tables'} found.` : '';
    el.hint.hidden = !iso;
    if (iso) {
      const name = names.get(iso)!;
      const [xlsx, csv] = cfg.packs[iso];
      el.hint.innerHTML = `<b>Everything for ${theName(name)}</b> <span><a href="${cfg.base}country/${iso}.xlsx" download>Excel <small>${xlsx}</small></a> <a href="${cfg.base}country/${iso}.csv" download>CSV <small>${csv}</small></a></span>`;
      // Many people say only "Congo" for either country.
      if (iso === 'COG') {
        const other = Object.assign(document.createElement('button'), { type: 'button', className: 'linkish', textContent: 'Show the Democratic Republic of the Congo' });
        other.onclick = () => { el.q.value = el.q.value.replace(/\bcongo\b/i, 'DR Congo'); el.q.focus(); filter(); };
        const p = document.createElement('small');
        p.className = 'dl-which';
        p.append('This is the Republic of the Congo, with Brazzaville as its capital. ', other);
        el.hint.append(p);
      }
    }
    // With a country in the question, each measure answers it at once.
    if (iso) {
      matrix ??= fetch(`${cfg.base}preview/newest.json`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));
      const m = await matrix.catch(() => (matrix = undefined, null));
      if (turn !== now) return;
      const got = m && new Map(m.measures.map((id, i) => [id, m.figures[iso][i]]));
      for (const a of links) {
        const p = got?.get(a.dataset.m!);
        const unit = cfg.units[a.dataset.m!];
        const small = a.querySelector('small')!;
        small.textContent = !unit || !got ? small.dataset.line! : p ? `${names.get(iso)}, ${p[0]}: ${withUnit(p[1], unit[0], unit[1], a.dataset.m!)}` : `No figure for ${theName(names.get(iso)!)}`;
        small.classList.toggle('said', Boolean(unit && got));
      }
    } else for (const a of links) { const s = a.querySelector('small')!; s.textContent = s.dataset.line!; s.classList.remove('said'); }
  }
  el.q.addEventListener('input', () => { open(Boolean(el.q.value.trim() || st.topic)); filter(); });
  el.q.addEventListener('keydown', (e) => {
    const first = links.find((a) => a.offsetParent);
    if (e.key === 'Enter' && first) { e.preventDefault(); first.click(); }
    if (e.key === 'ArrowDown' && first) { e.preventDefault(); first.focus(); }
    if (e.key === 'Escape' && el.q.value) { e.preventDefault(); el.q.value = ''; open(Boolean(st.topic)); filter(); }
  });
  // Up and down move through the list, as in any list of choices.
  el.list.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const on = links.filter((a) => a.offsetParent);
    const i = on.indexOf(document.activeElement as HTMLAnchorElement);
    if (i < 0) return;
    e.preventDefault();
    (on[i + (e.key === 'ArrowDown' ? 1 : -1)] ?? (e.key === 'ArrowUp' ? el.q : on[i])).focus();
  });
  el.topics.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button');
    if (!b) return;
    // On a phone, tapping the open topic again closes the list.
    const again = b.dataset.topic === st.topic && root.classList.contains('open') && !el.q.value;
    st.topic = b.dataset.topic!;
    el.topics.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    open(!again);
    filter();
    el.list.scrollTop = 0;
  });
  document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[data-m]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const listed = el.list.contains(a);
    choose(a.dataset.m!, phone.matches || !listed, listed ? asked : '');
  });

  // ---------------------------------------------------------------- The card's own controls
  el.country.addEventListener('change', () => setCountry(el.country.value));
  const strip = $('strip');
  strip.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1, Home: -999, End: 999 }[e.key];
    if (!step) return;
    e.preventDefault();
    const bars = [...strip.children] as HTMLElement[];
    const i = bars.indexOf(document.activeElement as HTMLElement);
    const to = bars[Math.min(bars.length - 1, Math.max(0, i + step))];
    bars.forEach((b) => (b.tabIndex = b === to ? 0 : -1));
    to.focus();
  });
  const said = (b: HTMLElement, text: string) => {
    const old = (b.dataset.was ??= b.textContent!);
    b.textContent = text;
    setTimeout(() => (b.textContent = old), 1800);
  };
  $('address').addEventListener('click', async (e) => {
    const b = e.currentTarget as HTMLElement;
    try { await navigator.clipboard.writeText(card.files.csv.full); said(b, 'Address copied'); } catch { said(b, card.files.csv.full); }
  });
  // The box with the numbers scrolls up and down. The site measures its tables when the window changes, and
  // lets the keyboard reach only those that scroll sideways.
  const tall = root.querySelector<HTMLElement>('.dl-tall')!;
  addEventListener('resize', () => setTimeout(() => { tall.tabIndex = 0; tall.setAttribute('role', 'region'); }));
  $('newest-box').addEventListener('toggle', () => dispatchEvent(new Event('resize')));
  $('copy-newest').addEventListener('click', async (e) => {
    const b = e.currentTarget as HTMLElement;
    try { await navigator.clipboard.writeText(newestText(card, names, today)); said(b, 'Copied'); } catch { said(b, 'Your browser did not allow it'); }
  });

  // ---------------------------------------------------------------- One country, and the examples
  function paintPack() {
    const iso = el.pack.value;
    const name = names.get(iso)!;
    document.querySelectorAll<HTMLAnchorElement>('[data-d="pack-files"] a').forEach((a) => {
      const k = a.dataset.kind as 'xlsx' | 'csv';
      a.href = `${cfg.base}country/${iso}.${k}`;
      a.querySelector('[data-name]')!.textContent = `${name}, `;
      a.querySelector('.dl-size')!.textContent = cfg.packs[iso][k === 'xlsx' ? 0 : 1];
    });
    const page = $<HTMLAnchorElement>('pack-page');
    // By attribute: a whole address would be marked as a link to another site.
    page.setAttribute('href', page.getAttribute('href')!.replace(/[a-z]{3}\/$/, `${iso.toLowerCase()}/`));
    page.querySelector('span')!.textContent = theName(name);
  }
  el.pack.addEventListener('change', () => { keepMine(el.pack.value); paintPack(); });
  const tools = $('tools');
  const pick = (id: string) => {
    tools.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === id)));
    document.querySelectorAll<HTMLElement>('.dl-tool').forEach((d) => { d.hidden = d.dataset.tool !== id; });
  };
  tools.addEventListener('click', (e) => { const b = (e.target as Element).closest<HTMLButtonElement>('button'); if (b) pick(b.dataset.tool!); });

  // ---------------------------------------------------------------- Start
  root.classList.add('ready');
  history.replaceState({ m: st.m, c: st.c }, '');
  pick('excel');
  $('cite').textContent = citation(card, today);
  $('day').textContent = fmtDate(today);
  if (st.c) { el.pack.value = st.c; paintPack(); }
  paintMap(card);
  paintCountry();
  if (st.m !== cfg.start.id) show(st.m, false);
}
