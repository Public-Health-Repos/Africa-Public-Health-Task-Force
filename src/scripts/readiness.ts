/**
 * Emergency readiness: one of the 15 areas, or their average, on the map, by region and in the table.
 * The address (?cap=surveillance), the filters, the keyboard and the open row are in chooser.ts.
 */
import { bandOf, sayScores } from '../lib/readiness.ts';
import { median } from '../lib/stats.ts';
import { chooser, el, headButton, type Chooser, type Line, type Sorted } from './chooser.ts';

/** `two`: a sentence for where WHO’s data give two scores (sayTwoScores in lib/readiness.ts), or nothing. */
interface Area { slug: string; name: string; say: string; who: string; mid: number; low: boolean; two: string }
interface Own { iso: string; v: number; d: string | null; a: (number | null)[]; two: string; out?: [url: string, text: string] }
interface Data { base: string; year: number; since: number; twice: { href: string; text: string }; areas: Area[]; lowest: number; mid: number; rows: Record<string, Own> }
/** Somalia is drawn as two shapes, so a country has a list of them. */
interface Scores extends Line { own: Own; shapes: Element[] }

const root = document.querySelector<HTMLElement>('[data-ht]');
if (root) {
  const $ = <T extends Element = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const data: Data = JSON.parse($('[data-h-data]').textContent!), { areas } = data;
  const table = $<HTMLTableElement>('[data-h-grid]'), head = table.tHead!.rows[0], order = $<HTMLSelectElement>('[data-h-s]'), about = $('[data-h-about]'), aboutAll = [...about.childNodes];
  const gains = [...order.options].filter((o) => o.value === 'up' || o.value === 'down');
  const NUMBERS = ['', '', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  const scoreOf = (l: Scores, i: number) => (i < 0 ? l.own.v : l.own.a[i]);
  const gain = (l: Scores) => Number((l.own.d ?? '0').replace('−', '-'));
  const set = (e: Element | null, v: number) => e?.setAttribute('style', `width:${v}%`);
  const explain = () => el('a', { href: data.twice.href, textContent: data.twice.text });

  let was: number | null = null;
  function show(i: number) {
    if (was === i) return;
    was = i;
    const a = areas[i], mid = a ? a.mid : data.mid;
    $('[data-h-title]').textContent = a ? a.name : $<HTMLSelectElement>('[data-h-t]').options[0].dataset.title!;
    if (a) about.replaceChildren(el('p', {}, `Scores for ${data.year}. WHO calls this area “${a.who}”.${a.low && data.lowest > 1 ? ` It is one of ${NUMBERS[data.lowest] ?? data.lowest} areas that share the lowest African median.` : a.low ? ' It has the lowest African median of all areas.' : ''}`, ...(a.two ? [` ${a.two} `, explain()] : [])));
    else about.replaceChildren(...aboutAll);
    // A change is known for the average only, so the last column of an area gives the average for comparison.
    order.replaceChildren(...[...order.options].filter((o) => !gains.includes(o)), ...(a ? [] : gains));
    if (a) headText(head.cells[2], 'Average'); else headButton(head.cells[2], `Since ${data.since}`, () => ui.choose({ s: ui.state.s === 'up' ? 'down' : 'up' }));
    table.style.setProperty('--mid', `${mid}%`);
    head.querySelector('.goal')!.textContent = `African median: ${Math.round(mid)}`;
    head.querySelector('.goal')!.className = `goal${mid > 45 ? ' end' : ''}`;
    const counts = [0, 0, 0, 0, 0];
    for (const l of lines) {
      const v = scoreOf(l, i), [, value, last] = l.tr.cells;
      set(value.querySelector('i'), v ?? 0);
      value.querySelector('b')!.textContent = v == null ? 'No score' : String(v);
      last.textContent = a ? String(l.own.v) : l.own.d ?? 'New';
      if (v != null) counts[bandOf(v) - 1]++;
      const says = v == null ? 'No score' : `${v} of 100${a ? `|${a.name}, ${data.year}` : `|Average of ${areas.length} areas, ${data.year}`}`;
      for (const s of l.shapes) {
        s.querySelector('path, circle')!.setAttribute('class', v == null ? 'q0' : `q${bandOf(v)}`);
        s.setAttribute('data-tip', `${l.name}|${says}`);
        s.setAttribute('aria-label', `${l.name}, ${says.replace('|', ', ')}`);
      }
    }
    counts.forEach((n, k) => { $(`[data-h-band="${k + 1}"]`).textContent = String(n); });
    const regions = [...root!.querySelectorAll<HTMLElement>('[data-h-reg]')].map((e) => ({ e, v: median(lines.filter((l) => l.region === e.dataset.hReg).flatMap((l) => scoreOf(l, i) ?? [])) }));
    for (const { e, v } of regions) { set(e.querySelector('i'), v); e.querySelector('b')!.textContent = String(Math.round(v)); }
    regions[0].e.parentElement!.append(...regions.sort((x, y) => y.v - x.v).map((x) => x.e));
  }
  const headText = (th: Element, text: string) => th.replaceChildren(el('span', { className: 'rd-h', textContent: text }));

  function words(_: number, l: Scores): HTMLElement[] {
    const scores = areas.map((a, n) => ({ a, v: l.own.a[n] })).sort((x, y) => (x.v ?? 101) - (y.v ?? 101) || x.a.name.localeCompare(y.a.name));
    const { out } = l.own, more = el('p', { className: 'links' }, el('a', { href: `${data.base}${l.slug}/`, textContent: `Full profile of ${l.name}` }));
    if (out) more.append(el('a', { href: out[0], rel: 'noopener', textContent: out[1] }));
    return [
      el('ul', { className: 'rd-all' }, ...scores.map(({ a, v }) => { const bar = el('i'); set(bar, v ?? 0); const track = el('span', { className: 'rd-track' }, bar); track.setAttribute('aria-hidden', 'true'); track.style.setProperty('--m', `${a.mid}%`); return el('li', {}, el('span', { textContent: a.name }), track, el('b', { textContent: v == null ? 'No score' : String(v) })); })),
      el('p', { textContent: `The line in each bar is the African median for that area.${out ? '' : ' WHO lists no report by outside experts for this country.'}` }),
      ...(l.own.two ? [el('p', {}, `${l.own.two} `, explain())] : []),
      more,
    ];
  }

  const slugs = areas.map((a) => a.slug);
  const ui: Chooser<Scores> = chooser<Scores>(root, {
    word: 'cap', choices: slugs, orders: (t) => ['low', 'name', ...(t ? [] : ['up', 'down'])],
    line: (l) => ({ ...l, own: data.rows[l.slug], shapes: [...root.querySelectorAll(`#rd-map [data-iso="${data.rows[l.slug].iso}"]`)] }),
    show, words,
    compare: (i, s) => (a, b) => {
      const name = a.name.localeCompare(b.name), high = (scoreOf(b, i) ?? -1) - (scoreOf(a, i) ?? -1);
      return s.s === 'name' ? name : s.s === 'low' ? -high || name : s.s === 'up' ? gain(b) - gain(a) || name : s.s === 'down' ? gain(a) - gain(b) || name : high || name;
    },
    says: (i, s, seen) => {
      const rows = seen.flatMap((l) => { const value = scoreOf(l, i); return value == null ? [] : [{ name: l.name, value }]; });
      const said = rows.length ? sayScores(rows, areas[i]?.say, s.region && !s.q ? `${s.region} Africa` : '') : '';
      return rows.length === 1 && i < 0 && seen[0].own.d ? `${said.slice(0, -1)}, ${changeWords(seen[0].own.d)} in ${data.since}.` : said;
    },
    sorted: (_, s) => new Map<Element, Sorted>([s.s === 'name' ? [head.cells[0], 'ascending'] : s.s === 'up' ? [head.cells[2], 'descending'] : s.s === 'down' ? [head.cells[2], 'ascending'] : [head.cells[1], s.s === 'low' ? 'ascending' : 'descending']]),
  });
  const { lines } = ui;
  /** "+13" is "13 points more than". */
  const changeWords = (d: string) => { const n = Math.abs(Number(d.replace('−', '-'))); return n === 0 ? 'the same as' : `${n} ${n === 1 ? 'point' : 'points'} ${d.startsWith('+') ? 'more' : 'less'} than`; };

  headButton(head.cells[0], 'Country', () => ui.choose({ s: ui.state.s === 'name' ? '' : 'name' }));
  const axis = head.querySelector('.rd-axis')!;
  headButton(head.cells[1], 'Score', () => ui.choose({ s: ui.state.s === '' ? 'low' : '' }));
  head.cells[1].prepend(axis);
  for (const l of lines) {
    const b = el('button', { type: 'button' }, el('span', { className: 'visually-hidden', textContent: `All ${areas.length} scores of ${l.name}` }));
    b.setAttribute('aria-expanded', 'false');
    l.tr.querySelector('.hm')!.append(b);
    // The table has every link and figure of the map, so the map needs no stop for the Tab key. Its country is outlined for the row in use.
    l.shapes.forEach((s) => s.setAttribute('tabindex', '-1'));
    const mark = (on: boolean) => () => l.shapes.forEach((s) => s.classList.toggle('sel', on));
    l.tr.addEventListener('pointerenter', mark(true)); l.tr.addEventListener('pointerleave', mark(false));
    l.tr.addEventListener('focusin', mark(true)); l.tr.addEventListener('focusout', mark(false));
  }
  ui.start();
}
