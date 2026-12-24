/**
 * Health targets: one target on a scale that all countries share, or all targets as marks.
 * The address, the filters, the keyboard and the open row are in chooser.ts.
 */
import { kinds, kindMark, type Target } from '../lib/goals.ts';
import { byMet, byTarget, EDGE, placeOn, sayTally, scaleOf, shortFigure, tallyKinds, type Cell, type Order, type Row } from '../lib/onescale.ts';
import { chooser, el, headButton, type Chooser, type Line, type Sorted } from './chooser.ts';

type Info = Pick<Target, 'short' | 'key' | 'kind' | 'threshold' | 'cut' | 'step' | 'due' | 'baseYear'> & { slug: string; sign: string; close: string; road: boolean };
interface Data { base: string; labels: string[]; targets: Info[]; cells: Record<string, [number, number, string, number | null, number?, number?][]> }
interface Marks extends Line, Row { tds: HTMLTableCellElement[] }

const root = document.querySelector<HTMLElement>('[data-ht]');
if (root) {
  const $ = <T extends Element = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const data: Data = JSON.parse($('[data-h-data]').textContent!), { targets } = data;
  const table = $<HTMLTableElement>('[data-h-grid]'), body = table.tBodies[0], head = table.tHead!.rows[0], heads = [...head.querySelectorAll<HTMLTableCellElement>('.hc')];
  const order = $<HTMLSelectElement>('[data-h-s]'), pick = $<HTMLSelectElement>('[data-h-t]');
  const about = $('[data-h-about]'), aboutAll = [...about.childNodes], rule = $('[data-h-rule]'), ruleAll = [...rule.childNodes].map((n) => n.cloneNode(true)), orders = [...order.children];
  const slugs = targets.map((t) => t.slug), good = (t: Info) => (t.kind === 'min' ? 'right' : 'left') as 'left' | 'right';
  const wordsOf = (td: Element) => td.querySelector('.visually-hidden')!.textContent!;
  /** A mark and its figure: "Target met. 9.2%". Where there is none, "No figure" is said once. */
  const both = (c: Cell) => (c.brief === c.label ? c.label : `${c.label}. ${c.brief}`);

  // ------------------------------------------------------------------ One target on its scale
  const px = (v: number) => `${(v * 100).toFixed(2)}%`;
  const bit = (cls: string, css: string) => { const i = el('i', { className: cls }); i.style.cssText = css; return i; };
  const quiet = <T extends Element>(e: T) => { e.setAttribute('aria-hidden', 'true'); return e; };
  let drawn = -1;
  function draw(i: number) {
    if (drawn === i) return;
    if (drawn >= 0) for (const c of [heads[drawn], ...lines.map((l) => l.tds[drawn])]) { c.classList.remove('on'); c.removeAttribute('aria-expanded'); c.querySelectorAll('.ht-axis, .ht-strip, .ht-fg, .ht-why').forEach((x) => x.remove()); }
    drawn = i;
    if (i < 0) { delete table.dataset.one; return; }
    table.dataset.one = targets[i].slug;
    const t = targets[i], s = scaleOf(t, lines.map((l) => l.cells[i]), t.sign);
    const goal = el('span', { className: `goal${s.goal > 0.5 ? ' end' : ''}`, textContent: t.kind === 'cut' ? `Target: ${t.cut === 1 / 3 ? 'one third' : `${Math.round(t.cut! * 100)}%`} lower` : `${t.due ? 'Target' : 'Benchmark'}: ${t.threshold!.toLocaleString('en-GB')}${t.sign}` });
    goal.style.left = px(s.goal);
    // A number that the target line would cross is left out: at once when it is very near, on phones when it is near.
    const ticks = s.ticks.flatMap((k, j) => {
      const away = Math.abs(k.at - s.goal), e = el('span', { className: `tick${j % 2 || away < 0.17 ? ' odd' : ''}${k.at > 0.95 ? ' last' : ''}${k.at < 0.02 ? ' first' : ''}`, textContent: k.text });
      e.style.left = px(k.at);
      return away < 0.075 ? [] : [e];
    });
    const turn = el('button', { type: 'button', textContent: t.kind === 'cut' ? 'Change' : 'Figure' });
    turn.addEventListener('click', () => ui.choose({ s: ui.state.s ? '' : 'worst' }));
    heads[i].classList.add('on');
    heads[i].append(el('span', { className: 'ht-axis' }, quiet(el('div', {}, goal, ...ticks)), turn));
    for (const l of lines) {
      const c = l.cells[i], td = l.tds[i], hidden = td.querySelector('.visually-hidden')!;
      td.classList.add('on');
      if (c.x == null) { hidden.before(quiet(el('span', { className: 'ht-why', textContent: c.brief === 'No figure' ? c.brief : `${c.label}: ${c.brief}` }))); continue; }
      const p = placeOn(s, c.x), lo = c.lo == null ? null : placeOn(s, c.lo), hi = c.hi == null ? null : placeOn(s, c.hi), f = shortFigure(c.brief);
      hidden.before(
        quiet(el('span', { className: 'ht-strip' },
          bit('ts-good', s.good === 'left' ? `left:0;right:${px(1 - s.goal)}` : `left:${px(s.goal)};right:0`),
          ...(s.zero != null ? [bit('ts-zero', `left:${px(s.zero)}`)] : []), ...(s.step != null ? [bit('ts-step', `left:${px(s.step)}`)] : []), bit('ts-line', `left:${px(s.goal)}`),
          ...(s.zero != null ? [bit('ts-way', `left:${px(Math.min(s.zero, p.at))};right:${px(1 - Math.max(s.zero, p.at))}`)] : []),
          ...(lo && hi ? [bit(`ts-range${hi.beyond && t.kind === 'max' ? ' on' : ''}`, `left:${px(lo.at)};right:${px(1 - hi.at)}`)] : []),
          p.beyond ? bit('ts-off', '') : bit('ts-now', `left:${px(p.at)}`))),
        quiet(el('span', { className: 'ht-fg' }, el('b', { textContent: f.figure }), ...(f.year ? [' ', el('small', { textContent: f.year })] : []))),
      );
    }
  }

  // ------------------------------------------------------------------ The head: what is shown, by whose rule, and what "Close" means here
  let was: string | null = null;
  function show(i: number) {
    const t = targets[i], src = t && document.getElementById(`t-${t.slug}`);
    if (was === (t?.slug ?? '')) return;
    was = t?.slug ?? '';
    draw(i);
    order.replaceChildren(...(t ? [new Option('Best first', ''), new Option('Worst first', 'worst'), new Option('A to Z', 'name')] : orders));
    $('[data-h-title]').textContent = t ? t.short : pick.options[0].text;
    if (!src) { about.replaceChildren(...aboutAll); rule.replaceChildren(...ruleAll.map((n) => n.cloneNode(true))); return; }
    const by = src.querySelector('.ht-by')!.cloneNode(true) as HTMLElement, note = src.querySelector('.ht-src-in > p:not(.ht-by)');
    by.className = '';
    by.prepend(`${src.querySelector('summary > span')!.textContent}. `);
    by.append(' ', el('a', { className: 'ht-more', href: `#${src.id}`, textContent: 'About this target' }));
    about.replaceChildren(by, ...(note && !note.textContent!.startsWith('“Close”') ? [note.cloneNode(true)] : []));
    const has = (f: (c: Cell) => boolean) => lines.some((l) => f(l.cells[i])), cut = t.kind === 'cut';
    const key = [`Dot: the ${cut ? 'change up to the ' : ''}latest figure.`, has((c) => c.lo != null) ? 'Grey bar: WHO’s range.' : !cut ? 'WHO gives no range for these figures.' : '', 'Pale side: the target is met.', `“Close” means ${t.close}${t.step ? ' (dashed line)' : ''}.`, cut && has((c) => c.x != null && c.x > EDGE) ? 'Arrow: more than 50% higher.' : ''];
    rule.replaceChildren(`${key.filter(Boolean).join(' ')} `, ruleAll.at(-1)!.cloneNode(true));
  }

  // ------------------------------------------------------------------ A country in words
  function words(i: number, l: Marks): HTMLElement[] {
    const more = el('p', { className: 'links' }, el('a', { href: `${data.base}countries/${l.slug}/`, textContent: `Full profile of ${l.name}` }));
    const road = (key = '') => el('a', { href: `${data.base}outlook/?c=${l.slug}${key && `&m=${key}`}`, textContent: 'Where it is heading by 2030' });
    if (i < 0) {
      more.append(road());
      return [el('ul', { className: 'ht-words' }, ...l.cells.map((c, n) => el('li', {}, quiet(el('i', { className: `sc ${c.k}`, textContent: kindMark[c.k] })), el('b', { textContent: targets[n].short }), el('span', { textContent: both(c) })))), more];
    }
    if (targets[i].road && l.cells[i].x != null) more.append(road(targets[i].key));
    const back = el('button', { type: 'button', textContent: `All ${targets.length} marks of ${l.name}` });
    back.addEventListener('click', () => ui.toCountry('', l));
    more.append(back);
    return [el('p', { textContent: wordsOf(l.tds[i]) }), more];
  }

  const ui: Chooser<Marks> = chooser<Marks>(root, {
    word: 't', choices: slugs, orders: (t) => ['worst', 'name', ...(t ? [] : slugs)],
    line: (l) => ({ ...l, tds: [...l.tr.querySelectorAll<HTMLTableCellElement>('.hc')], cells: data.cells[l.slug].map(([k, w, brief, x, lo, hi]): Cell => ({ k: kinds[k], label: data.labels[w], brief, x, lo, hi })) }),
    show, words,
    compare: (i, s) => {
      const way = (s.s === 'worst' || s.s === 'name' ? s.s : 'best') as Order, by = i >= 0 ? i : slugs.indexOf(s.s);
      return by >= 0 ? byTarget(by, good(targets[by]), way) : byMet(way);
    },
    says: (i, s, seen) => {
      const t = targets[i], where = s.region && !s.q ? `${s.region} Africa` : '', cells = seen.flatMap((l) => (t ? [l.cells[i]] : l.cells)), n = tallyKinds(cells.map((c) => c.k));
      if (t) return seen.length === 1 ? `${seen[0].name}: ${both(cells[0])}.` : sayTally(n, where, t.due ? 'target' : 'benchmark');
      const who = where || (seen.length === lines.length ? '' : seen.length === 1 ? seen[0].name : `${seen.length} countries`);
      return `${who && `${who}: `}${n.met} of ${cells.length - n.none} marks are “Target met”. ${n.open} ${n.open === 1 ? 'is' : 'are'} too close to call.`;
    },
    // The best figure is the lowest one for a limit and the highest for a minimum.
    sorted: (i, s) => {
      const by = i >= 0 ? i : slugs.indexOf(s.s), up = (best: boolean): Sorted => (best === (s.s !== 'worst') ? 'ascending' : 'descending');
      return new Map([s.s === 'name' ? [head.cells[0], 'ascending'] : by >= 0 ? [heads[by], up(good(targets[by]) === 'left')] : [head.cells[1], up(false)]]);
    },
  });
  const { lines } = ui;

  // ------------------------------------------------------------------ The headings, and the count of a country as a button
  headButton(head.cells[0], 'Country', () => ui.choose({ s: ui.state.s === 'name' ? '' : 'name' }));
  headButton(head.cells[1], 'Met', () => ui.choose({ s: ui.state.s === '' ? 'worst' : '' }));
  heads.forEach((th, i) => headButton(th, th.textContent!.trim(), () => ui.choose({ s: ui.state.s === slugs[i] ? '' : slugs[i] })));
  for (const l of lines) {
    const td = l.tr.querySelector('.hm')!, b = el('button', { type: 'button' }, ...td.childNodes, el('span', { className: 'visually-hidden', textContent: `. Show the ${targets.length} marks of ${l.name} in words` }));
    b.setAttribute('aria-expanded', 'false');
    td.append(b);
  }

  // ------------------------------------------------------------------ The figure behind a mark: pointing at it or moving to it shows it
  const tell = (td: HTMLTableCellElement | null) => {
    if (!td || td.dataset.tip) return;
    const l = lines.find((x) => x.tr === td.parentElement)!, [first, ...rest] = wordsOf(td).split('. ');
    td.dataset.tip = `${l.name}: ${targets[l.tds.indexOf(td)].short}|${first}|${rest.join('. ')}`;
  };
  body.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') tell((e.target as Element).closest('td.hc')); });
  body.addEventListener('focusin', (e) => { const td = (e.target as Element).closest<HTMLTableCellElement>('td.hc'); if (td?.matches(':focus-visible')) tell(td); });
  // A finger is wider than a mark on a phone, so a tap opens the row, which says all of it.
  body.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') delete (e.target as Element).closest<HTMLElement>('td.hc')?.dataset.tip; }, true);

  ui.start();
}
