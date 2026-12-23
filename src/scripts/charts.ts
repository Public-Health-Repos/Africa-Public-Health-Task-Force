import { renderLineChart, legendHTML, layout, compact, fmtX, esc, type ChartSpec } from '../lib/linechart';

/**
 * Mount a chart into `el` (a .lc container). Re-renders at the container's real
 * width so text stays readable on phones, and adds a crosshair read-out.
 * `after` runs each time the picture is drawn, for scripts that add their own marks (see `scales` in lib/linechart).
 */
export function mountChart(el: HTMLElement, initial: ChartSpec, after?: (svg: SVGSVGElement, width: number) => void) {
  let spec = initial;
  const plot = el.querySelector<HTMLElement>('.lc-plot')!;
  const legend = el.querySelector<HTMLElement>('.lc-legend');
  let tip = el.querySelector<HTMLElement>('.lc-tip');
  if (!tip) {
    tip = document.createElement('div');
    tip.className = 'lc-tip';
    tip.hidden = true;
    el.appendChild(tip);
  }
  let width = 0;

  const draw = () => {
    width = Math.max(280, Math.round(plot.clientWidth));
    plot.innerHTML = renderLineChart(spec, width);
    if (legend) legend.innerHTML = legendHTML(spec);
    after?.(plot.querySelector('svg')!, width);
  };

  const move = (ev: PointerEvent) => {
    const svg = plot.querySelector('svg');
    if (!svg) return;
    const L = layout(spec, width);
    const rect = svg.getBoundingClientRect();
    const px = ((ev.clientX - rect.left) / rect.width) * L.w;
    const pw = L.w - L.l - L.r;
    const xv = L.x0 + ((px - L.l) / pw) * (L.x1 - L.x0);
    let k = 0;
    let best = Infinity;
    spec.x.forEach((v, i) => {
      const d = Math.abs(v - xv);
      if (d < best) ((best = d), (k = i));
    });
    const cx = L.l + (L.x1 === L.x0 ? pw / 2 : ((spec.x[k] - L.x0) / (L.x1 - L.x0)) * pw);
    const cross = svg.querySelector<SVGLineElement>('.lc-cross');
    cross?.setAttribute('x1', String(cx));
    cross?.setAttribute('x2', String(cx));
    cross?.setAttribute('visibility', 'visible');
    const say = (v: number) => spec.limits?.[v] ?? compact(v, spec.decimals ?? 0);
    // At an end of a range "over 98" can also be exactly 98.
    const end = (v: number) => say(v).replace(/^over (.+)$/, '$1 or more');
    // A line that does not exist at this point (the past of a projection, say) is left out unless every line is missing.
    const some = spec.series.some((s) => s.values[k] != null);
    const rows = spec.series
      .map((s, i) => {
        const v = s.values[k];
        if (v == null && some && spec.ahead) return '';
        const slot = s.slot ?? ((i % 4) + 1);
        const flagged = s.flags?.includes(k) ? ' ⚑' : '';
        return `<div class="lc-tip-row"><i class="lc-sw lc-b${slot}"></i><span>${esc(s.name)}</span><b>${v == null ? 'no data' : say(v)}${flagged}</b></div>`;
      })
      .join('');
    const ranges = (spec.bands ?? [])
      .filter((b) => b.lo[k] != null && b.hi[k] != null)
      .map((b) => `<div class="lc-tip-row"><i class="lc-sw lc-sw-band ${b.tone ?? 'narrow'} lc-b${b.slot ?? 1}"></i><span>${esc(b.name)}</span><b>${end(b.lo[k]!)} to ${end(b.hi[k]!)}</b></div>`)
      .join('');
    tip!.innerHTML = `<div class="lc-tip-x">${fmtX(spec.x[k], spec.xFmt)}</div>${rows}${ranges}`;
    tip!.hidden = false;
    const left = (cx / L.w) * rect.width + (rect.left - el.getBoundingClientRect().left);
    const flip = left > el.clientWidth * 0.6;
    tip!.style.left = `${left + (flip ? -12 : 12)}px`;
    tip!.style.transform = flip ? 'translateX(-100%)' : 'none';
    tip!.style.top = `${L.t}px`;
  };
  const leave = () => {
    tip!.hidden = true;
    plot.querySelector('.lc-cross')?.setAttribute('visibility', 'hidden');
  };

  plot.addEventListener('pointermove', move);
  plot.addEventListener('pointerdown', move);
  plot.addEventListener('pointerleave', leave);
  new ResizeObserver(() => {
    if (Math.abs(plot.clientWidth - width) > 4) draw();
  }).observe(plot);
  draw();

  return {
    update(next: ChartSpec) {
      spec = next;
      draw();
    },
  };
}

/** Hydrate every server-rendered chart that carries its spec. */
export function hydrateCharts(root: ParentNode = document) {
  root.querySelectorAll<HTMLElement>('.lc[data-spec]:not([data-live])').forEach((el) => {
    el.dataset.live = '1';
    mountChart(el, JSON.parse(el.dataset.spec!));
  });
}
