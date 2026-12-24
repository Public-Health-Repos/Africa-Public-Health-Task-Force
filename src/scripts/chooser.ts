/**
 * A list to choose from and a table of all countries for what is chosen. Health targets and Emergency readiness
 * both work this way: the page says what to draw, and this file does the rest.
 *
 * - Everything chosen is in the address, so a view can be shared and Back undoes it. Typing and opening a row
 *   replace the address; every other choice adds a step to go back to.
 * - The whole table is one stop for the Tab key. Inside it the arrow keys move from cell to cell. Home and End go
 *   to the ends of a row, with Ctrl to the ends of the table. Page Up and Page Down go ten rows.
 * - A country opens in place, one at a time. The row that was touched stays where it is on the screen.
 * - The reader's own country stands first.
 */
import { asksFor, fits } from '../lib/match.ts';
import { mine } from './mine';

export interface Line { tr: HTMLTableRowElement; slug: string; name: string; region: string; text: string }
/** t: what is chosen in the list. s: the order. c: the country that is open. */
export interface State { t: string; region: string; q: string; s: string; c: string }
export type Sorted = 'ascending' | 'descending';

export interface Page<L extends Line> {
  /** The word for the choice in the address: ?t= for a target, ?cap= for an area. */
  word: string;
  choices: string[];
  /** The orders that fit a choice, beside the first one, which is never written in the address. */
  orders: (t: string) => string[];
  line: (l: Line) => L;
  /** Draws the head and the columns for the choice. `at` is its place in the list, or -1 for the first entry, everything. */
  show: (at: number, s: State) => void;
  compare: (at: number, s: State) => (a: L, b: L) => number;
  says: (at: number, s: State, seen: L[]) => string;
  /** An open country in words. */
  words: (at: number, l: L) => HTMLElement[];
  /** The headings that the table is sorted by. */
  sorted: (at: number, s: State) => Map<Element, Sorted>;
}

export interface Chooser<L extends Line> {
  lines: L[];
  state: State;
  /** Changes what is chosen, writes the address and draws the page again. */
  choose: (over: Partial<State>, push?: boolean) => void;
  /** Another choice with this country open, its row in view and the focus on it. */
  toCountry: (t: string, l: L) => void;
  start: () => void;
}

export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};

/** The heading of a column as a button. */
export const headButton = (th: Element, label: string, run: () => void): void => {
  const b = el('button', { type: 'button' }, el('span', { textContent: label }));
  b.addEventListener('click', run);
  th.replaceChildren(b);
};

export function chooser<L extends Line>(root: HTMLElement, page: Page<L>): Chooser<L> {
  const $ = <T extends Element = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const table = $<HTMLTableElement>('[data-h-grid]'), body = table.tBodies[0], head = table.tHead!.rows[0];
  const pick = $<HTMLSelectElement>('[data-h-t]'), region = $<HTMLSelectElement>('[data-h-region]'), order = $<HTMLSelectElement>('[data-h-s]'), find = $<HTMLInputElement>('[data-h-q]');
  const links = [...root.querySelectorAll<HTMLAnchorElement>('[data-t]')];
  const lines = [...body.rows].map((tr) => page.line({ tr, slug: tr.dataset.c!, region: tr.dataset.region!, text: tr.dataset.text!, name: tr.querySelector('a')!.textContent! }));
  const lineOf = new Map(lines.map((l) => [l.slug, l]));

  // ------------------------------------------------------------------ What is chosen, and the address
  const state: State = { t: '', region: '', q: '', s: '', c: '' };
  const fitting = (t: string, s: string) => (page.orders(t).includes(s) ? s : '');
  const read = () => {
    const p = new URLSearchParams(location.search), get = (k: string) => p.get(k) ?? '', t = get(page.word);
    state.t = page.choices.includes(t) ? t : '';
    state.region = [...region.options].some((o) => o.value === get('region')) ? get('region') : '';
    state.q = get('q');
    state.s = fitting(state.t, get('s'));
    state.c = asksFor(p, lines.map((l) => [l.slug, l.name]))[0] ?? '';
  };
  const address = (over: Partial<State> = {}) => {
    const { t, ...rest } = { ...state, ...over }, p = new URLSearchParams(Object.entries({ [page.word]: t, ...rest }).filter(([, v]) => v));
    return `${location.pathname}${p.size ? `?${p}` : ''}`;
  };
  const keep = (push: boolean) => history[push ? 'pushState' : 'replaceState'](null, '', address());
  const at = () => page.choices.indexOf(state.t);
  /** Another choice keeps the order when it fits there too, and closes the open country. */
  const fresh = (t: string): Partial<State> => ({ t, s: fitting(t, state.s), c: '' });
  const choose = (over: Partial<State>, push = true) => { Object.assign(state, over); keep(push); paint(); };

  // ------------------------------------------------------------------ One stop for Tab, arrows inside
  let stop: HTMLElement | null = null;
  const seenNow = (e: Element) => e.getClientRects().length > 0;
  /** What takes the focus in each visible cell of a row: its button or link, or else the cell itself. */
  const stopsOf = (tr: HTMLTableRowElement) => [...tr.cells].filter(seenNow).flatMap((c) => { const e = [...c.querySelectorAll<HTMLElement>('a, button')].find(seenNow) ?? (c.matches('td.hc') ? c : null); return e ? [e] : []; });
  const setStop = (e: HTMLElement | null) => { if (stop && stop !== e) stop.tabIndex = -1; stop = e; if (e) e.tabIndex = 0; };
  const rowsNow = () => [head, ...body.querySelectorAll<HTMLTableRowElement>('tr:not([hidden], .ht-open)')];
  function settle() {
    table.querySelectorAll<HTMLElement>('tr:not(.ht-open) :is(a, button), td.hc').forEach((e) => { if (e !== stop) e.tabIndex = -1; });
    if (stop?.isConnected && seenNow(stop)) return;
    const [, first] = rowsNow();
    setStop((first && stopsOf(first)[0]) ?? stopsOf(head)[0] ?? null);
  }
  table.addEventListener('focusin', (e) => { const t = e.target as HTMLElement; if (!t.closest('.ht-open')) setStop(t); });
  table.addEventListener('keydown', (e) => {
    const from = e.target as HTMLElement, tr = from.closest('tr')!;
    if (e.key === 'Escape' && state.c) {
      const back = tr.matches('.ht-open') ? (tr.previousElementSibling as HTMLTableRowElement) : tr;
      open('');
      (stop && back.contains(stop) && seenNow(stop) ? stop : stopsOf(back)[0])?.focus();
      return;
    }
    if (tr.matches('.ht-open') || e.altKey || e.metaKey) return;
    if (e.key === 'Enter' || e.key === ' ') { if (from.matches('td')) { e.preventDefault(); toggle(tr.dataset.c!); } return; }
    const all = rowsNow(), r = all.indexOf(tr as HTMLTableRowElement), here = stopsOf(all[r]), c = here.indexOf(from);
    // Columns are counted from the right, because on a phone the row of headings has fewer buttons.
    const goRow = (n: number) => { const to = stopsOf(all[Math.max(0, Math.min(all.length - 1, n))]); return to[c === 0 ? 0 : Math.max(0, to.length - (here.length - c))]; };
    const to = ({
      ArrowRight: () => here[c + 1], ArrowLeft: () => here[c - 1], ArrowDown: () => goRow(r + 1), ArrowUp: () => goRow(r - 1), PageDown: () => goRow(r + 10), PageUp: () => goRow(r - 10),
      Home: () => (e.ctrlKey ? stopsOf(all[1] ?? head) : here)[0], End: () => (e.ctrlKey ? stopsOf(all.at(-1)!) : here).at(-1),
    } as Record<string, () => HTMLElement | undefined>)[e.key]?.();
    if (!to) return;
    e.preventDefault();
    to.focus({ preventScroll: true });
    to.scrollIntoView({ block: 'nearest' });
  });

  // ------------------------------------------------------------------ One country in words
  let shown: HTMLTableRowElement | null = null;
  function open(slug: string, quiet = false) {
    const l = lineOf.get(slug), before = l?.tr.getBoundingClientRect().top;
    shown?.remove(); shown = null;
    state.c = l ? slug : '';
    if (l && !l.tr.hidden) {
      const td = el('td', {}, ...page.words(at(), l)); td.setAttribute('role', 'gridcell');
      shown = el('tr', { className: 'ht-open' }, td); shown.setAttribute('role', 'row');
      l.tr.after(shown);
    }
    for (const x of lines) x.tr.querySelectorAll('.hm button, .hc.on').forEach((e) => e.setAttribute('aria-expanded', String(x === l && !!shown)));
    if (quiet) return;
    keep(false);
    if (l && before != null) scrollBy({ top: l.tr.getBoundingClientRect().top - before, behavior: 'instant' });
  }
  const toggle = (slug: string) => open(state.c === slug ? '' : slug);
  /** The bars at the top of the page take 130 px, and more when the reader has set larger letters. */
  const bars = () => Math.max(130, Math.floor(parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)));
  const toRow = (l: L) => { const r = l.tr.getBoundingClientRect(), top = table.tHead!.getBoundingClientRect().height + bars(); if (r.top < top || r.bottom > innerHeight - 80) scrollBy({ top: r.top - top - 20, behavior: 'instant' }); };
  body.addEventListener('click', (e) => {
    const t = e.target as Element, tr = t.closest('tr');
    if (tr && !tr.matches('.ht-open') && !t.closest('a')) toggle(tr.dataset.c!);
  });

  // ------------------------------------------------------------------ Putting it on the page
  function paint() {
    const i = at(), own = mine();
    page.show(i, state);
    pick.value = state.t; region.value = state.region; order.value = state.s;
    if (find.value !== state.q) find.value = state.q;
    links.forEach((a) => {
      if (a.dataset.t === state.t) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      a.href = `${address(fresh(a.dataset.t!))}#ht-table`;
    });
    const sorted = [...lines].sort(page.compare(i, state)), first = sorted.findIndex((l) => l.slug === own);
    if (first > 0) sorted.unshift(...sorted.splice(first, 1));
    shown?.remove(); shown = null;
    body.append(...sorted.map((l) => l.tr));
    for (const l of lines) { l.tr.hidden = !((!state.region || l.region === state.region) && fits(state.q, l.text)); l.tr.classList.toggle('own', l.slug === own); }
    const seen = sorted.filter((l) => !l.tr.hidden), says = seen.length ? page.says(i, state, seen) : '';
    $('[data-h-empty]').hidden = seen.length > 0;
    if ($('[data-h-says]').textContent !== says) $('[data-h-says]').textContent = says;
    const by = page.sorted(i, state);
    for (const th of head.cells) th.setAttribute('aria-sort', by.get(th) ?? 'none');
    if (state.c) open(state.c, true);
    settle();
  }

  // ------------------------------------------------------------------ The controls
  pick.addEventListener('change', () => choose(fresh(pick.value)));
  region.addEventListener('change', () => choose({ region: region.value }));
  order.addEventListener('change', () => choose({ s: order.value }));
  find.addEventListener('input', () => choose({ q: find.value }, false));
  links.forEach((a) => a.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    choose(fresh(a.dataset.t!));
    // Below the list, on a phone, the table comes into view and takes the focus. Beside it, only its head comes back if it was scrolled away.
    const fig = $('.ht-fig'), top = fig.getBoundingClientRect().top, below = $('.ht-side').getBoundingClientRect().bottom <= top + 40;
    if (below || top < 60) fig.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    if (below) $('[data-h-title]').focus({ preventScroll: true });
  }));
  // Other cells are in view where the layout changes: on a phone, and on a phone with very large letters.
  for (const width of ['43.69em', '19.9em']) matchMedia(`(max-width: ${width})`).addEventListener('change', settle);
  document.addEventListener('country', paint);
  addEventListener('popstate', () => { read(); paint(); });
  addEventListener('pageshow', (e) => { if (e.persisted) { read(); paint(); } });

  return {
    lines, state, choose,
    toCountry(t, l) { choose({ ...fresh(t), c: l.slug }); toRow(l); (stopsOf(l.tr)[1] ?? stopsOf(l.tr)[0])?.focus({ preventScroll: true }); },
    start() {
      table.dataset.live = '';
      $('[data-h-bar]').hidden = false;
      read();
      paint();
      if (state.c) requestAnimationFrame(() => toRow(lineOf.get(state.c)!));
    },
  };
}
