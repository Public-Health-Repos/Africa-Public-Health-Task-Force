/**
 * Health targets: choose one target or all of them, filter and order the countries, and open one in words.
 * Everything chosen is in the address (?t=measles-vaccine&region=West&s=name&c=zmb), so a view can be shared
 * and Back undoes it. The whole table is one stop for the Tab key; the arrow keys move inside it.
 */
import { kinds, kindLabel, kindMark, type Target } from '../lib/goals.ts';
import { byMet, byTarget, placeOn, sayTally, scaleOf, shortFigure, tallyKinds, type Cell, type Order, type Row } from '../lib/onescale.ts';
import { fits } from '../lib/match.ts';
import { mine } from './mine';

type Info = Pick<Target, 'short' | 'key' | 'kind' | 'threshold' | 'cut' | 'step' | 'due' | 'baseYear'> & { slug: string; sign: string; close: string; road: boolean };
interface Data { base: string; labels: string[]; targets: Info[]; cells: Record<string, [number, number, string, number | null, number?, number?][]> }
interface Line extends Row { tr: HTMLTableRowElement; slug: string; region: string; text: string; tds: HTMLTableCellElement[] }

const root = document.querySelector<HTMLElement>('[data-ht]');
if (root) {
  const $ = <T extends Element = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const data: Data = JSON.parse($('[data-h-data]').textContent!);
  const { targets } = data;
  const table = $<HTMLTableElement>('[data-h-grid]'), body = table.tBodies[0], head = table.tHead!.rows[0];
  const lines: Line[] = [...body.rows].map((tr) => ({
    tr, slug: tr.dataset.c!, region: tr.dataset.region!, text: tr.dataset.text!, name: tr.querySelector('a')!.textContent!, tds: [...tr.querySelectorAll<HTMLTableCellElement>('.hc')],
    cells: data.cells[tr.dataset.c!].map(([k, l, brief, x, lo, hi]): Cell => ({ k: kinds[k], label: data.labels[l], brief, x, lo, hi })),
  }));
  const lineOf = new Map(lines.map((l) => [l.slug, l]));
  const phone = matchMedia('(max-width: 699px)');
  const pick = $<HTMLSelectElement>('[data-h-t]'), region = $<HTMLSelectElement>('[data-h-region]'), order = $<HTMLSelectElement>('[data-h-s]'), find = $<HTMLInputElement>('[data-h-q]');
  const about = $('[data-h-about]'), aboutAll = [...about.childNodes], rule = $('[data-h-rule]'), ruleAll = [...rule.childNodes].map((n) => n.cloneNode(true));
  const links = [...root.querySelectorAll<HTMLAnchorElement>('[data-t]')];
  const heads = [...head.querySelectorAll<HTMLTableCellElement>('.hc')];
  const page = location.pathname;

  // ------------------------------------------------------------------ What is chosen, and the address
  const state = { t: '', region: '', q: '', s: '', c: '' };
  const read = () => {
    const p = new URLSearchParams(location.search);
    const one = (k: string, ok: (v: string) => boolean) => { const v = p.get(k) ?? ''; return ok(v) ? v : ''; };
    state.t = one('t', (v) => targets.some((t) => t.slug === v));
    state.region = one('region', (v) => [...region.options].some((o) => o.value === v));
    state.s = one('s', (v) => v === 'worst' || v === 'name' || targets.some((t) => t.slug === v));
    state.c = one('c', (v) => lineOf.has(v.toLowerCase())).toLowerCase();
    state.q = p.get('q') ?? '';
    if (state.t && targets.some((t) => t.slug === state.s)) state.s = '';
  };
  const address = (over: Partial<typeof state> = {}) => {
    const p = new URLSearchParams(Object.entries({ ...state, ...over }).filter(([, v]) => v));
    return `${page}${p.size ? `?${p}` : ''}`;
  };
  const keep = (push: boolean) => history[push ? 'pushState' : 'replaceState'](null, '', address());
  const at = () => targets.findIndex((t) => t.slug === state.t);

  // ------------------------------------------------------------------ One stop for Tab, arrows inside
  let stop: HTMLElement | null = null;
  /** What takes the focus in each visible cell of a row: its link or button, or on wide screens the cell itself. */
  const stopsOf = (tr: HTMLTableRowElement) => [...tr.cells].filter((c) => c.offsetParent !== null || c.getClientRects().length > 0).flatMap((c) => { const e = c.querySelector<HTMLElement>('a, button') ?? (c.hasAttribute('tabindex') ? c : null); return e && e.getClientRects().length ? [e] : []; });
  const setStop = (e: HTMLElement | null) => { if (stop && stop !== e) stop.tabIndex = -1; stop = e; if (e) e.tabIndex = 0; };
  const rowsNow = () => [head, ...lines.map((l) => l.tr).filter((tr) => !tr.hidden).sort((a, b) => (a.compareDocumentPosition(b) & 4 ? -1 : 1))];
  function settle() {
    for (const e of table.querySelectorAll<HTMLElement>('tr:not(.ht-open) :is(a, button), td.hc')) if (e !== stop) { if (e.matches('td')) { if (phone.matches) e.removeAttribute('tabindex'); else e.tabIndex = -1; } else e.tabIndex = -1; }
    if (!stop?.isConnected || !stop.getClientRects().length || (phone.matches && stop.matches('td'))) setStop(null);
    if (!stop) { const first = rowsNow()[1] ?? head; setStop(stopsOf(first)[0] ?? stopsOf(head)[0] ?? null); }
  }
  table.addEventListener('focusin', (e) => { const t = e.target as HTMLElement; if (!t.closest('.ht-open')) setStop(t); });
  table.addEventListener('keydown', (e) => {
    const from = e.target as HTMLElement, tr = from.closest('tr')!;
    if (e.key === 'Escape' && state.c) { const back = tr.matches('.ht-open') ? (tr.previousElementSibling as HTMLTableRowElement) : tr; open(''); (stop?.getClientRects().length && back.contains(stop) ? stop : stopsOf(back)[0])?.focus(); return; }
    if (tr.matches('.ht-open') || e.altKey || e.metaKey) return;
    const all = rowsNow(), r = all.indexOf(tr as HTMLTableRowElement), here = stopsOf(all[r]), c = here.indexOf(from);
    if (e.key === 'Enter' || e.key === ' ') { if (from.matches('td')) { e.preventDefault(); open(state.c === tr.dataset.c ? '' : tr.dataset.c!); } return; }
    // Columns are counted from the right, because the row of headings has no button over some of them.
    const goRow = (n: number) => { const row = all[Math.max(0, Math.min(all.length - 1, n))], to = stopsOf(row); return to[c === 0 ? 0 : Math.max(0, to.length - (here.length - c))]; };
    const to = ({ ArrowRight: () => here[c + 1], ArrowLeft: () => here[c - 1], ArrowDown: () => goRow(r + 1), ArrowUp: () => goRow(r - 1), PageDown: () => goRow(r + 10), PageUp: () => goRow(r - 10), Home: () => (e.ctrlKey ? stopsOf(all[1] ?? head)[0] : here[0]), End: () => (e.ctrlKey ? stopsOf(all.at(-1)!)[0] : here.at(-1)) } as Record<string, () => HTMLElement | undefined>)[e.key]?.();
    if (!to) return;
    e.preventDefault();
    to.focus({ preventScroll: true });
    to.scrollIntoView({ block: 'nearest' });
  });

  // ------------------------------------------------------------------ The figure behind a mark: pointing at it or moving to it shows it
  const tell = (td: HTMLTableCellElement | null) => {
    if (!td || td.dataset.tip) return;
    const l = lineOf.get((td.parentElement as HTMLElement).dataset.c ?? ''); if (!l) return;
    const i = l.tds.indexOf(td), [first, ...rest] = td.querySelector('.visually-hidden')!.textContent!.split('. ');
    td.dataset.tip = `${l.name}: ${targets[i].short}|${first}|${rest.join('. ')}`;
  };
  body.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') tell((e.target as Element).closest('td.hc')); });
  body.addEventListener('focusin', (e) => tell((e.target as Element).closest('td.hc')));
  // A finger is wider than a mark on a phone, so a tap opens the row, which says all of it.
  body.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') delete (e.target as Element).closest<HTMLElement>('td.hc')?.dataset.tip; }, true);

  // ------------------------------------------------------------------ A row in words
  let shown: HTMLTableRowElement | null = null;
  const mark = (c: Cell) => { const i = el('i', { className: `sc ${c.k}`, textContent: kindMark[c.k] }); i.setAttribute('aria-hidden', 'true'); return i; };
  function words(l: Line): HTMLElement[] {
    const i = at(), more = el('p', { className: 'links' }, el('a', { href: `${data.base}countries/${l.slug}/`, textContent: `Full profile of ${l.name}` }));
    const road = (key?: string) => el('a', { href: `${data.base}outlook/?c=${l.slug}${key ? `&m=${key}` : ''}`, textContent: 'Where it is heading by 2030' });
    if (i < 0) {
      more.append(road());
      return [el('ul', { className: 'ht-words' }, ...l.cells.map((c, n) => el('li', {}, mark(c), el('b', { textContent: targets[n].short }), el('span', { textContent: `${c.label}. ${c.brief}` })))), more];
    }
    if (targets[i].road && l.cells[i].x != null) more.append(road(targets[i].key));
    const back = el('button', { type: 'button', textContent: `All its ${targets.length} marks` });
    back.addEventListener('click', () => { state.t = ''; state.c = l.slug; keep(true); paint(); toRow(l); stopsOf(l.tr)[1]?.focus({ preventScroll: true }); });
    more.append(back);
    return [el('p', { textContent: l.tds[i].querySelector('.visually-hidden')!.textContent! }), more];
  }
  /** Opens one country, or none. The row that was touched stays where it is on the screen. */
  function open(slug: string, quiet = false) {
    const l = lineOf.get(slug), before = l?.tr.getBoundingClientRect().top;
    shown?.remove(); shown = null;
    state.c = l ? slug : '';
    if (l && !l.tr.hidden) {
      const td = el('td'); td.setAttribute('role', 'gridcell'); td.append(...words(l));
      shown = el('tr', { className: 'ht-open' }, td); shown.setAttribute('role', 'row');
      l.tr.after(shown);
    }
    for (const x of lines) {
      const on = String(x === l && !!shown);
      x.tr.querySelector('.hm button')?.setAttribute('aria-expanded', on);
      x.tds.forEach((td, i) => (i === at() ? td.setAttribute('aria-expanded', on) : td.removeAttribute('aria-expanded')));
    }
    if (quiet) return;
    keep(false);
    if (l && before != null) scrollBy({ top: l.tr.getBoundingClientRect().top - before, behavior: 'instant' });
  }
  const toRow = (l: Line) => { const r = l.tr.getBoundingClientRect(), top = table.tHead!.getBoundingClientRect().height + 130; if (r.top < top || r.bottom > innerHeight - 80) scrollBy({ top: r.top - top - 20, behavior: 'instant' }); };
  body.addEventListener('click', (e) => {
    const t = e.target as Element, tr = t.closest('tr');
    if (!tr || tr.matches('.ht-open') || t.closest('a')) return;
    open(state.c === tr.dataset.c ? '' : tr.dataset.c!);
  });

  // ------------------------------------------------------------------ One target on its scale
  const px = (v: number) => `${(v * 100).toFixed(2)}%`;
  const bit = (cls: string, css: string) => { const i = el('i', { className: cls }); i.style.cssText = css; return i; };
  let drawn = -1;
  function draw(i: number) {
    if (drawn === i) return;
    if (drawn >= 0) for (const c of [heads[drawn], ...lines.map((l) => l.tds[drawn])]) { c.classList.remove('on'); c.querySelectorAll('.ht-axis, .ht-strip, .ht-fg, .ht-why').forEach((x) => x.remove()); }
    drawn = i;
    if (i < 0) { delete table.dataset.one; return; }
    table.dataset.one = targets[i].slug;
    const t = targets[i], s = scaleOf(t as Target, lines.map((l) => l.cells[i]), t.sign);
    const goalText = t.kind === 'cut' ? `Target: ${t.cut === 1 / 3 ? 'one third' : `${Math.round(t.cut! * 100)}%`} lower` : `${t.due ? 'Target' : 'Benchmark'}: ${t.threshold!.toLocaleString('en-GB')}${t.sign}`;
    const goal = el('span', { className: `goal${s.goal > 0.5 ? ' end' : ''}`, textContent: goalText }); goal.style.left = px(s.goal);
    const n = s.ticks.length;
    const ticks = s.ticks.map((k, j) => { const e = el('span', { className: `tick${(n - 1 - j) % 2 ? ' odd' : ''}${k.at > 0.95 ? ' last' : ''}`, textContent: k.text }); e.style.left = px(k.at); if (j === 0) e.style.transform = 'none'; return e; });
    const turn = el('button', { type: 'button', textContent: t.kind === 'cut' ? `Since ${t.baseYear}` : 'Figure' });
    turn.addEventListener('click', () => { state.s = state.s ? '' : 'worst'; keep(true); paint(); });
    const plot = el('div', {}, goal, ...ticks); plot.setAttribute('aria-hidden', 'true');
    heads[i].classList.add('on');
    heads[i].append(el('span', { className: 'ht-axis' }, plot, turn));
    for (const l of lines) {
      const c = l.cells[i], td = l.tds[i], words = td.querySelector('.visually-hidden')!;
      td.classList.add('on');
      if (c.x == null) { const w = el('span', { className: 'ht-why', textContent: c.brief === c.label ? c.label : `${c.label}. ${c.brief}` }); w.setAttribute('aria-hidden', 'true'); words.before(w); continue; }
      const p = placeOn(s, c.x), strip = el('span', { className: 'ht-strip' },
        bit('ts-good', s.good === 'left' ? `left:0;right:${px(1 - s.goal)}` : `left:${px(s.goal)};right:0`),
        ...(s.zero != null ? [bit('ts-zero', `left:${px(s.zero)}`)] : []), ...(s.step != null ? [bit('ts-step', `left:${px(s.step)}`)] : []), bit('ts-line', `left:${px(s.goal)}`),
        ...(s.zero != null ? [bit('ts-way', `left:${px(Math.min(s.zero, p.at))};right:${px(1 - Math.max(s.zero, p.at))}`)] : []),
        ...(c.lo != null ? [bit(`ts-range${placeOn(s, c.hi!).beyond && t.kind === 'max' ? ' on' : ''}`, `left:${px(placeOn(s, c.lo).at)};right:${px(1 - placeOn(s, c.hi!).at)}`)] : []),
        p.beyond ? bit('ts-off', '') : bit('ts-now', `left:${px(p.at)}`));
      const f = shortFigure(c.brief), fig = el('span', { className: 'ht-fg' }, el('b', { textContent: f.figure }), ...(f.year ? [' ', el('small', { textContent: f.year })] : []));
      strip.setAttribute('aria-hidden', 'true'); fig.setAttribute('aria-hidden', 'true');
      words.before(strip, fig);
    }
  }

  // ------------------------------------------------------------------ Putting it all on the page
  const orders = [...order.children].map((o) => o.cloneNode(true));
  const own = () => mine();
  let was = '';
  function paint() {
    const i = at(), t = targets[i];
    pick.value = state.t; region.value = state.region; if (find.value !== state.q) find.value = state.q;
    links.forEach((a) => { if (a.dataset.t === state.t) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); a.href = `${address({ t: a.dataset.t!, c: '', s: state.s === 'worst' || state.s === 'name' ? state.s : '' })}#ht-table`; });
    if (was !== state.t || !order.options.length) order.replaceChildren(...(t ? [new Option('Best first', ''), new Option('Worst first', 'worst'), new Option('A to Z', 'name')] : orders.map((o) => o.cloneNode(true))));
    order.value = state.s;
    was = state.t;
    draw(i);

    // The head: what is shown, by whose rule, and what "Close" means here.
    $('[data-h-title]').textContent = t ? t.short : pick.options[0].text;
    const src = t && document.getElementById(`t-${t.slug}`);
    if (src) {
      const goal = src.querySelector('summary > span')!.textContent!, by = src.querySelector('.ht-by')!.cloneNode(true) as HTMLElement, note = [...src.querySelectorAll('.ht-src-in > p:not(.ht-by)')][0];
      by.className = ''; by.prepend(`${goal}. `);
      about.replaceChildren(by, ...(note && !note.textContent!.startsWith('“Close”') ? [note.cloneNode(true)] : []));
      const key: (Node | string)[] = t.kind === 'cut' ? ['The dot is the change up to the latest figure, and the pale part of the scale is where the target is met. '] : [lines.some((l) => l.cells[i].lo != null) ? 'The dot is the latest figure, the grey bar is WHO’s range, and the pale part of the scale is where the target is met. ' : 'The dot is the latest figure, and the pale part of the scale is where the target is met. WHO gives no range for these figures. '];
      if (t.step) key.push(`The dashed line is the step set for ${t.step.year}. `);
      if (lines.some((l) => l.cells[i].x != null && placeOn(scaleOf(t as Target, lines.map((x) => x.cells[i]), t.sign), l.cells[i].x!).beyond)) key.push('An arrow means more than 50% higher. ');
      rule.replaceChildren(...key, ruleAll.at(-1)!.cloneNode(true));
    } else { about.replaceChildren(...aboutAll); rule.replaceChildren(...ruleAll.map((n) => n.cloneNode(true))); }
    root!.querySelectorAll<HTMLElement>('[data-h-key]').forEach((k) => { const id = k.dataset.hKey as (typeof kinds)[number]; k.textContent = id === 'near' && t ? `Close: ${t.close}` : kindLabel[id]; });

    // The rows: which ones, and in what order. The reader's own country stands first.
    const mineNow = own(), way: Order = state.s === 'worst' || state.s === 'name' ? state.s : 'best', by = targets.findIndex((x) => x.slug === state.s);
    const good = (x: Info) => (x.kind === 'min' ? 'right' : 'left') as 'left' | 'right';
    const sorted = [...lines].sort(t ? byTarget(i, good(t), way) : by >= 0 ? byTarget(by, good(targets[by]), 'best') : byMet(way));
    const first = sorted.findIndex((l) => l.slug === mineNow);
    if (first > 0) sorted.unshift(...sorted.splice(first, 1));
    shown?.remove(); shown = null;
    body.append(...sorted.map((l) => l.tr));
    for (const l of lines) { l.tr.hidden = !((!state.region || l.region === state.region) && fits(state.q, l.text)); l.tr.classList.toggle('own', l.slug === mineNow); }
    const seen = lines.filter((l) => !l.tr.hidden);
    $('[data-h-empty]').hidden = seen.length > 0;
    const where = state.region && !state.q ? `${state.region} Africa` : '', cells = seen.flatMap((l) => (t ? [l.cells[i]] : l.cells)), n = tallyKinds(cells.map((c) => c.k)), rated = cells.length - n.none;
    const says = !seen.length ? '' : seen.length === 1 && t ? `${seen[0].name}: ${seen[0].cells[i].label}. ${seen[0].cells[i].brief}.` : t ? sayTally(n, where, t.due ? 'target' : 'benchmark') : `${where ? `${where}: ` : seen.length < lines.length ? `${seen.length === 1 ? seen[0].name : `${seen.length} countries`}: ` : ''}${n.met} of ${rated} marks are “Target met”. ${n.open} ${n.open === 1 ? 'is' : 'are'} too close to call.`;
    if ($('[data-h-says]').textContent !== says) $('[data-h-says]').textContent = says;

    // What the table is sorted by, for the headings. The best figure is the lowest one for a limit and the highest for a minimum.
    const sort = (th: Element, v: string) => th.setAttribute('aria-sort', v), up = (x: Info) => ((good(x) === 'left') === (state.s !== 'worst') ? 'ascending' : 'descending');
    sort(head.cells[0], state.s === 'name' ? 'ascending' : 'none');
    sort(head.cells[1], !t && by < 0 && state.s !== 'name' ? (state.s === 'worst' ? 'ascending' : 'descending') : 'none');
    heads.forEach((th, j) => sort(th, (t && j === i && state.s !== 'name') || (!t && j === by) ? up(targets[j]) : 'none'));
    if (state.c) open(state.c, true);
    settle();
  }

  // ------------------------------------------------------------------ The controls
  const choose = (over: Partial<typeof state>, push = true) => { Object.assign(state, over); keep(push); paint(); };
  const fresh = (t: string): Partial<typeof state> => ({ t, s: state.s === 'worst' || state.s === 'name' ? state.s : '', c: '' });
  pick.addEventListener('change', () => choose(fresh(pick.value)));
  region.addEventListener('change', () => choose({ region: region.value }));
  order.addEventListener('change', () => choose({ s: order.value }));
  find.addEventListener('input', () => choose({ q: find.value }, false));
  links.forEach((a) => a.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    choose(fresh(a.dataset.t!));
    // Beside the table nothing has to move. Above it, on a phone, the table comes into view.
    if ($('.ht-side').getBoundingClientRect().bottom <= $('.ht-fig').getBoundingClientRect().top + 40) { $('.ht-fig').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); $('[data-h-title]').focus({ preventScroll: true }); }
  }));
  const press = (th: Element, label: string, run: () => void) => { const b = el('button', { type: 'button' }, el('span', { textContent: label })); b.addEventListener('click', run); th.replaceChildren(b); };
  press(head.cells[0], 'Country', () => choose({ s: state.s === 'name' ? '' : 'name' }));
  press(head.cells[1], 'Met', () => choose({ s: state.s === '' ? 'worst' : '' }));
  heads.forEach((th, i) => press(th, th.textContent!.trim(), () => choose({ s: state.s === targets[i].slug ? '' : targets[i].slug })));
  for (const l of lines) {
    const td = l.tr.querySelector('.hm')!, b = el('button', { type: 'button' }, ...td.childNodes);
    b.setAttribute('aria-expanded', 'false');
    b.append(el('span', { className: 'visually-hidden', textContent: `. Show the ${targets.length} marks of ${l.name} in words` }));
    td.append(b);
  }
  table.dataset.live = '';
  $('[data-h-bar]').hidden = false;
  phone.addEventListener('change', settle);
  document.addEventListener('country', paint);
  addEventListener('popstate', () => { read(); paint(); });
  addEventListener('pageshow', (e) => { if (e.persisted) { read(); paint(); } });
  read();
  paint();
  if (state.c) requestAnimationFrame(() => toRow(lineOf.get(state.c)!));
}
