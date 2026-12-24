import { renderLineChart, legendHTML, layout, compact, esc, type ChartSpec } from '../lib/linechart';
import { bounded, chartLabel, chartSentence, chartTable, exact, limitAt, nameX, outwards, rangeText } from '../lib/chartwords';

/** Only one read-out is open on a page. Opening another, or a tap anywhere else, closes it. */
let openPlot: HTMLElement | null = null;
let closeOpen = () => {};
document.addEventListener('pointerdown', (ev) => {
  if (openPlot && !openPlot.contains(ev.target as Node)) closeOpen();
});

type After = (svg: SVGSVGElement, width: number) => void;
interface Chart { update(next: ChartSpec): void }
/** Charts that are already alive. A page script that mounts one again takes it over, and does not start a second one on top. */
const alive = new WeakMap<HTMLElement, (spec: ChartSpec, after?: After) => Chart>();

const KEYS: Record<string, (i: number, last: number) => number> = {
  ArrowLeft: (i) => i - 1,
  ArrowDown: (i) => i - 1,
  ArrowRight: (i) => i + 1,
  ArrowUp: (i) => i + 1,
  PageDown: (i, last) => i - Math.max(1, Math.round(last / 10)),
  PageUp: (i, last) => i + Math.max(1, Math.round(last / 10)),
  Home: () => 0,
  End: (_, last) => last,
};

function tableHTML(spec: ChartSpec): string {
  const t = chartTable(spec);
  const head = t.head.map((h, i) => `<th scope="col"${i ? ' class="num"' : ''}>${esc(h)}</th>`).join('');
  // A line of the future has no past, and the other way round. Only in a chart of past years is a gap a missing figure.
  const none = spec.ahead ? '' : `<span class="muted">${esc(spec.none ?? 'no figure')}</span>`;
  const body = t.rows.map((r) => `<tr><th scope="row">${esc(r.x)}</th>${r.cells.map((c) => `<td class="num">${c ? esc(c) : none}</td>`).join('')}</tr>`).join('');
  return `<div class="lc-table" tabindex="0" role="region" aria-label="${esc(`The numbers of the chart. ${t.caption}`)}"><table><caption>${esc(t.caption)}</caption><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

/**
 * Mount a chart into `el` (a .lc container). It is drawn again at the container's real width, so that
 * text stays readable on phones, and it gives up its numbers in three ways:
 *
 * - a mouse or a finger on the picture opens a read-out. On a touch screen it stays after the finger
 *   lifts, moves with a sideways drag, and closes on a tap elsewhere;
 * - the picture is one stop for the Tab key. Left and right read one point at a time, Home and End go to
 *   the ends, Page up and Page down take bigger steps, and Escape closes the read-out;
 * - "Show the numbers" opens a table, which is made only then.
 *
 * `after` runs each time the picture is drawn, for scripts that add their own marks (see `scales` in lib/linechart).
 */
export function mountChart(el: HTMLElement, initial: ChartSpec, after?: After): Chart {
  const take = alive.get(el);
  if (take) return take(initial, after);
  let spec = initial;
  const plot = el.querySelector<HTMLElement>('.lc-plot')!;
  const legend = el.querySelector<HTMLElement>('.lc-legend');
  const says = el.querySelector<HTMLElement>('.lc-say');
  const make = (tag: string, cls: string) => el.appendChild(Object.assign(document.createElement(tag), { className: cls }));
  const tip = el.querySelector<HTMLElement>('.lc-tip') ?? make('div', 'lc-tip');
  tip.hidden = true;
  tip.setAttribute('aria-hidden', 'true');
  const live = make('p', 'sr');
  live.setAttribute('role', 'status');
  if (says) says.setAttribute('aria-live', 'polite');

  // Charts written by hand get the same "Show the numbers" as the others. A page with a table of its own says data-numbers="off".
  let numbers = el.querySelector<HTMLDetailsElement>('.lc-data');
  if (!numbers && el.dataset.numbers !== 'off') {
    numbers = make('details', 'data lc-data') as HTMLDetailsElement;
    numbers.innerHTML = '<summary>Show the numbers</summary><div></div>';
  }
  const box = numbers?.querySelector<HTMLElement>(':scope > div');
  const fill = () => { if (box) box.innerHTML = numbers!.open ? tableHTML(spec) : ''; };
  numbers?.addEventListener('toggle', fill);

  let width = 0;
  /** The point whose values are showing, or -1. */
  let at = -1;

  const hide = () => {
    at = -1;
    tip.hidden = true;
    plot.querySelector('.lc-cross')?.setAttribute('visibility', 'hidden');
    if (openPlot === plot) openPlot = null;
  };
  const rowsAt = (k: number) => {
    // A line that does not exist at this point (the past of a projection, say) is left out unless every line is missing.
    const some = spec.series.some((s) => s.values[k] != null);
    const lines = spec.series.flatMap((s, i) => (s.values[k] == null && some && spec.ahead ? [] : [{ name: s.name, slot: s.slot ?? ((i % 4) + 1), v: s.values[k], is: limitAt(s, k), flag: !!s.flags?.includes(k) }]));
    const ranges = (spec.bands ?? []).flatMap((b) => (b.lo[k] == null || b.hi[k] == null ? (b.said?.[k] ? [{ name: b.name, slot: b.slot ?? 1, tone: b.tone ?? 'narrow', say: () => b.said![k]! }] : []) : [{ name: b.name, slot: b.slot ?? 1, tone: b.tone ?? 'narrow', say: (f: (v: number) => string) => rangeText(b, k, (v, is) => f(outwards(v, spec.decimals ?? 0, is))) }]));
    return { lines, ranges };
  };
  const show = (k: number, hint = false) => {
    const svg = plot.querySelector('svg');
    if (!svg || k < 0 || k >= spec.x.length) return hide();
    if (openPlot !== plot) {
      closeOpen();
      openPlot = plot;
      closeOpen = hide;
    }
    at = k;
    const d = spec.decimals ?? 0;
    const unit = /%/.test(spec.yLabel ?? '') ? '%' : '';
    // Beside the finger as in the table; only from 10,000 up in short, "16.5K". Nothing above zero is written as 0.
    const num = (v: number) => `${v < 1e4 ? exact(v, d) : compact(v, d)}${unit}`;
    const L = layout(spec, width);
    const pw = L.w - L.l - L.r;
    const cx = L.l + (L.x1 === L.x0 ? pw / 2 : ((spec.x[k] - L.x0) / (L.x1 - L.x0)) * pw);
    const cross = svg.querySelector<SVGLineElement>('.lc-cross');
    cross?.setAttribute('x1', String(cx));
    cross?.setAttribute('x2', String(cx));
    cross?.setAttribute('visibility', 'visible');
    const { lines, ranges } = rowsAt(k);
    tip.innerHTML =
      `<div class="lc-tip-x">${esc(nameX(spec.x[k], spec))}</div>` +
      lines.map((l) => `<div class="lc-tip-row"><i class="lc-sw lc-b${l.slot}"></i><span>${esc(l.name)}</span><b>${l.v == null ? esc(spec.none ?? 'no figure') : bounded(l.is, num(outwards(l.v, d, l.is)))}${l.flag ? ' ⚑' : ''}</b></div>`).join('') +
      ranges.map((r) => `<div class="lc-tip-row"><i class="lc-sw lc-sw-band ${r.tone} lc-b${r.slot}"></i><span>${esc(r.name)}</span><b>${r.say(num)}</b></div>`).join('') +
      (hint ? '<div class="lc-tip-hint">← → to move, Esc to close</div>' : '');
    tip.hidden = false;
    const rect = svg.getBoundingClientRect();
    const outer = el.getBoundingClientRect();
    const left = (cx / L.w) * rect.width + (rect.left - outer.left);
    const flip = left > el.clientWidth / 2;
    tip.style.left = `${left + (flip ? -12 : 12)}px`;
    tip.style.transform = flip ? 'translateX(-100%)' : 'none';
    tip.style.top = `${rect.top - outer.top + L.t}px`;
    tip.style.maxWidth = `${Math.max(150, (flip ? left : el.clientWidth - left) - 14)}px`;
  };

  const paper = matchMedia('print');
  const draw = (wide = plot.clientWidth) => {
    const x = at < 0 ? null : spec.x[at];
    width = Math.max(280, Math.round(wide));
    // On paper a narrow chart is flatter than on a screen, so that more of them share a page.
    const tall = (Array.isArray(spec.height) ? spec.height[1] : spec.height) ?? 300;
    plot.toggleAttribute('data-paper', paper.matches);
    plot.innerHTML = renderLineChart(paper.matches ? { ...spec, height: Math.min(tall, Math.max(160, Math.round(width * 0.55))) } : spec, width);
    const svg = plot.querySelector('svg')!;
    // The plot around the picture carries its label, because that is what takes the keyboard.
    svg.setAttribute('aria-hidden', 'true');
    if (legend) legend.innerHTML = legendHTML(spec);
    after?.(svg, width);
    // An open read-out follows the new numbers.
    if (x != null) show(spec.x.indexOf(x));
  };
  const label = () => {
    plot.setAttribute('aria-label', `${chartLabel(spec)} Left and right arrow keys read one point at a time.`);
    if (says) says.textContent = chartSentence(spec);
    fill();
  };

  const point = (ev: PointerEvent) => {
    const svg = plot.querySelector('svg');
    if (!svg) return;
    const L = layout(spec, width);
    const rect = svg.getBoundingClientRect();
    const px = ((ev.clientX - rect.left) / rect.width) * L.w;
    const xv = L.x0 + ((px - L.l) / (L.w - L.l - L.r)) * (L.x1 - L.x0);
    let k = 0;
    spec.x.forEach((v, i) => { if (Math.abs(v - xv) < Math.abs(spec.x[k] - xv)) k = i; });
    if (k !== at || tip.hidden) show(k);
  };
  let before = -1;
  plot.addEventListener('pointermove', point);
  plot.addEventListener('pointerdown', (ev) => { before = at; point(ev); });
  // A finger that lifts also "leaves": there the read-out has to stay.
  plot.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'mouse') hide(); });
  // The finger turned out to be scrolling the page: put things back as they were.
  plot.addEventListener('pointercancel', () => show(before));

  plot.tabIndex = 0;
  plot.setAttribute('role', 'application');
  plot.setAttribute('aria-roledescription', 'chart');
  /** Points with something to read. Empty years are stepped over. */
  const stops = () => spec.x.flatMap((_, k) => (spec.series.some((s) => s.values[k] != null) || (spec.bands ?? []).some((b) => b.lo[k] != null) ? [k] : []));
  plot.addEventListener('focus', () => { if (plot.matches(':focus-visible')) show(at < 0 ? stops().at(-1) ?? -1 : at, true); });
  plot.addEventListener('blur', hide);
  plot.addEventListener('keydown', (ev) => {
    if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
    if (ev.key === 'Escape' && at >= 0) {
      ev.stopPropagation();
      live.textContent = '';
      return hide();
    }
    const step = KEYS[ev.key];
    const all = stops();
    if (!step || !all.length) return;
    ev.preventDefault();
    const last = all.length - 1;
    // The first key opens the newest point; from then on every key moves from where the reader is.
    const here = all.reduce((m, k, i) => (Math.abs(k - at) < Math.abs(all[m] - at) ? i : m), 0);
    const to = at < 0 ? (ev.key === 'Home' ? 0 : last) : Math.max(0, Math.min(last, step(here, last)));
    const k = all[to];
    show(k, true);
    const d = spec.decimals ?? 0;
    const unit = /%/.test(spec.yLabel ?? '') ? '%' : '';
    const full = (v: number) => exact(v, d) + unit;
    const { lines, ranges } = rowsAt(k);
    live.textContent = `${nameX(spec.x[k], spec)}. ${[...lines.map((l) => `${l.name}: ${l.v == null ? spec.none ?? 'no figure' : bounded(l.is, full(outwards(l.v, d, l.is)))}${l.flag ? ', flagged' : ''}`), ...ranges.map((r) => `${r.name}: ${r.say(full)}`)].join('. ')}.`;
  });

  const fit = () => { if (Math.abs(plot.clientWidth - width) > 4) draw(); };
  new ResizeObserver(fit).observe(plot);
  // A picture that is only made smaller for the paper gets letters that nobody can read. So it is drawn again for the width it
  // has there. Chrome and Edge tell the page once the paper is laid out. The others only say that they will print: there a wide
  // chart is drawn for a page of A4.
  addEventListener('beforeprint', () => { if (plot.clientWidth > 640) draw(640); });
  paper.addEventListener('change', fit);
  addEventListener('afterprint', fit);
  const update = (next: ChartSpec) => {
    spec = next;
    draw();
    label();
  };
  update(spec);
  alive.set(el, (next, then) => {
    after = then;
    update(next);
    return { update };
  });
  return { update };
}

/** Hydrate every server-rendered chart that carries its spec. */
export function hydrateCharts(root: ParentNode = document) {
  root.querySelectorAll<HTMLElement>('.lc[data-spec]:not([data-live])').forEach((el) => {
    el.dataset.live = '1';
    mountChart(el, JSON.parse(el.dataset.spec!));
  });
}
