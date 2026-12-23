/**
 * The live bubble chart of "Compare two measures": draws a view, moves the bubbles from one view to the next,
 * and lets a reader reach every country with a mouse, a finger or the arrow keys. Where things go is worked out
 * in src/lib/comparechart.ts; which view to draw is decided in compare.ts.
 */
import { axesSvg, arrowSvg, crossSvg, edge, figuresOf, labelsFor, labelSvg, layout, middle, middleSvg, nameOrder, pathOf, pathSvg, unusual, yearSpot, yearSvg, type Axis, type Bubble, type Layout } from '../lib/comparechart';
import { cardOf, isLate, isOpen, sameMethod, spoken, type Place, type Point, type View } from '../lib/compare';
import { esc } from '../lib/linechart';

export interface Look {
  chosen: string | null;
  /** The country this reader looked at elsewhere on the site. It keeps its name and a ring while no country is chosen. */
  home: string | null;
  region: string | null;
  /** The points of every year, when the axes have to stay still over time. Null fits them to the year shown. */
  years: Point[][] | null;
  playing: boolean;
}
export interface Drawn { ax: Axis; ay: Axis; rmax: number; odd: string[] }
export interface Options { places: Place[]; most: number; choose: (iso: string | null) => void; calm: MediaQueryList }

const NS = 'http://www.w3.org/2000/svg';
const LAYERS = ['axes', 'back', 'middle', 'dots', 'path', 'over', 'names'] as const;
/** How close to a bubble a finger or a mouse has to come. */
const REACH = { mouse: 8, touch: 26 };

export function mountBubbles(box: HTMLElement, o: Options) {
  const place = new Map(o.places.map((p) => [p.iso, p]));
  const called = new Map(o.places.map((p) => [p.iso, p.name]));
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('role', 'group');
  const g = Object.fromEntries(LAYERS.map((n) => { const e = document.createElementNS(NS, 'g'); e.setAttribute('class', n); svg.append(e); return [n, e]; })) as Record<(typeof LAYERS)[number], SVGGElement>;
  const tip = document.createElement('div');
  tip.className = 'tw-tip';
  tip.hidden = true;
  box.replaceChildren(svg, tip);

  /** One group for each country, kept for as long as the page is open, so that focus is never lost. */
  const dot = new Map(o.places.map((p) => {
    const e = document.createElementNS(NS, 'g');
    e.dataset.iso = p.iso;
    e.setAttribute('role', 'button');
    e.setAttribute('tabindex', '-1');
    e.innerHTML = '<circle/><g></g>';
    return [p.iso, { e, circle: e.firstChild as SVGCircleElement, arrow: e.lastChild as SVGGElement }];
  }));

  let v: View | null = null;
  let look: Look = { chosen: null, home: null, region: null, years: null, playing: false };
  let l: Layout;
  /** Where each bubble is at this moment, also halfway through a move. */
  const at = new Map<string, { x: number; y: number; r: number }>();
  let frame = 0;
  let land: (() => void) | null = null;
  let axesNow = '';
  /** The bubble the mouse is on. */
  let over: string | null = null;
  /** Names on the chart, and the side each one sits on. */
  const names = new Map<string, { e: SVGGElement; side: number; text: string }>();
  let stop: string | null = null;
  /** A country just chosen: its figures are shown beside it as soon as its bubble has arrived. */
  let told: string | null = null;

  const put = (iso: string) => {
    const p = at.get(iso)!;
    const d = dot.get(iso)!;
    d.e.setAttribute('transform', `translate(${p.x.toFixed(2)},${p.y.toFixed(2)})`);
    d.circle.setAttribute('r', p.r.toFixed(2));
    names.get(iso)?.e.setAttribute('transform', `translate(${p.x.toFixed(2)},${p.y.toFixed(2)})`);
  };
  const again = (e: Element, cls: string) => { e.classList.remove(cls); void (e as SVGElement).getBoundingClientRect(); e.classList.add(cls); };

  // ---- One country: its path, WHO's ranges and a ring
  let lead: SVGLineElement | null = null;
  let twin: SVGGElement | null = null;
  function drawPath(): Pick<ReturnType<typeof pathSvg>, 'boxes' | 'trail'> {
    const iso = look.chosen;
    if (!v || !iso || !at.has(iso)) { g.path.innerHTML = ''; lead = null; return { boxes: [], trail: [] }; }
    const { svg: path, boxes, trail } = pathSvg(v, l, iso);
    g.path.innerHTML = `${path}<line class="so-far lead"/>`;
    lead = g.path.querySelector('.lead');
    return { boxes, trail };
  }
  function drawOver(settled: boolean) {
    const iso = look.chosen;
    const p = iso && v?.points.find((q) => q.iso === iso);
    if (!v || !iso || !p) { g.over.innerHTML = ''; twin = null; return; }
    const late = isLate(p, v.year) ? ' late' : '';
    g.over.innerHTML = `<g class="b me r-${place.get(iso)!.region}${late}"><circle/></g>${settled ? `<g class="cross">${crossSvg(v, p, l)}</g>` : ''}`;
    twin = g.over.firstChild as SVGGElement;
    follow();
  }
  /** Keep the ring, and the line that joins the path to it, on the moving bubble. */
  function follow(from?: { x: number; y: number }) {
    const p = look.chosen ? at.get(look.chosen) : null;
    if (!p || !twin) return;
    twin.setAttribute('transform', `translate(${p.x.toFixed(2)},${p.y.toFixed(2)})`);
    twin.firstElementChild!.setAttribute('r', (p.r + 1).toFixed(2));
    if (lead) {
      if (from) { for (const [k, n] of [['x1', from.x], ['y1', from.y], ['x2', p.x], ['y2', p.y]] as const) lead.setAttribute(k, n.toFixed(1)); lead.style.display = ''; } else lead.style.display = 'none';
    }
  }

  // ---- Names
  function drawNames(settled: boolean, { boxes, trail }: Partial<ReturnType<typeof drawPath>> = {}) {
    if (!v) return;
    const wide = l.size.w > 560;
    const m = v.link.word === 'none' ? null : middle(l.bubbles);
    let order = nameOrder(l, m, wide);
    // While the years play only the names already there and the largest countries stay, so that words do not flicker.
    if (look.playing) order = [...names.keys(), ...l.bubbles.slice(0, wide ? 5 : 3).map((b) => b.iso)];
    if (look.region) order = l.bubbles.filter((b) => place.get(b.iso)!.region === look.region).map((b) => b.iso);
    if (look.chosen) order = look.playing ? [] : order.slice(0, wide ? 8 : 4);
    const first = look.chosen ?? look.home;
    const must = [...(first ? [first] : []), ...edge(l.bubbles)];
    const found = labelsFor(l.bubbles, order, called, l.plot, must, boxes, new Map([...names].map(([k, n]) => [k, n.side])), figuresOf(v, l.bubbles), trail);
    const keep = new Set(found.map((f) => f.iso));
    for (const [iso, n] of names) if (!keep.has(iso)) { n.e.remove(); names.delete(iso); }
    const by = new Map(l.bubbles.map((b) => [b.iso, b]));
    for (const f of found) {
      const b = by.get(f.iso)!;
      const body = labelSvg({ ...f, x: f.x - b.x, y: f.y - b.y });
      const old = names.get(f.iso);
      if (old && old.text === body) continue;
      if (!old && !settled) continue; // a new name waits until its bubble has arrived
      const e = old?.e ?? document.createElementNS(NS, 'g');
      e.innerHTML = body;
      if (!old) { e.setAttribute('class', 'in'); g.names.append(e); }
      names.set(f.iso, { e, side: f.side, text: body });
    }
    for (const [iso, n] of names) {
      n.e.classList.toggle('me', iso === (look.chosen ?? look.home));
      n.e.classList.toggle('dim', isDim(iso));
      if (at.has(iso)) put(iso);
    }
  }
  const isDim = (iso: string): boolean => (look.chosen ? iso !== look.chosen : false) || (look.region ? place.get(iso)!.region !== look.region && iso !== look.chosen : false);

  // ---- Movement
  function moveTo(ms: number, steady: boolean) {
    cancelAnimationFrame(frame);
    land = null;
    const goal = new Map(l.bubbles.map((b) => [b.iso, b as { x: number; y: number; r: number }]));
    const from = new Map<string, { x: number; y: number; r: number }>();
    for (const [iso, b] of goal) from.set(iso, at.get(iso) ?? { x: b.x, y: b.y, r: 0 });
    // A country without a figure for this year shrinks away where it stood.
    for (const [iso, p] of at) if (!goal.has(iso)) { goal.set(iso, { ...p, r: 0 }); from.set(iso, p); }
    for (const iso of goal.keys()) dot.get(iso)!.e.style.display = '';
    // A rate worked out from a limit has no path, so its movement leaves no line either.
    const sure = look.chosen && v!.points.some((p) => p.iso === look.chosen && !isOpen(v!.x, p.x) && !isOpen(v!.y, p.y));
    const lastStop = sure ? from.get(look.chosen!) : undefined;
    const set = (f: number) => {
      for (const [iso, b] of goal) { const a = from.get(iso)!; at.set(iso, { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, r: a.r + (b.r - a.r) * f }); put(iso); }
      follow(steady ? lastStop : undefined);
    };
    const here = new Set(l.bubbles.map((b) => b.iso));
    return new Promise<void>((done) => {
      const end = () => {
        set(1);
        land = null;
        for (const iso of [...at.keys()]) if (!here.has(iso)) at.delete(iso);
        for (const p of o.places) if (!at.has(p.iso)) dot.get(p.iso)!.e.style.display = 'none';
        done();
      };
      if (ms <= 0 || o.calm.matches) return end();
      land = end;
      const t0 = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, Math.max(0, now - t0) / ms);
        if (t >= 1) return end();
        set(steady ? t : t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    });
  }

  // ---- Draw
  let turn = 0;
  /** Resolves once the bubbles have arrived, or straight away with false when another view was drawn meanwhile. */
  async function draw(next: View, how: Look, ms = 0): Promise<boolean> {
    const mine = ++turn;
    const before = v;
    v = next;
    look = how;
    hideTip();
    const size = { w: box.clientWidth, h: box.clientHeight };
    if (size.w < 40) return false;
    l = layout(v, size, o.most, look.years);
    svg.setAttribute('viewBox', `0 0 ${size.w} ${size.h}`);
    const axes = axesSvg(v, l);
    const sameAxes = axes === axesNow;
    if (!sameAxes) { g.axes.innerHTML = axes; axesNow = axes; if (before) again(g.axes, 'in'); }
    g.back.innerHTML = yearSvg(yearSpot(l, look.years ? look.years.filter((_, i, all) => i % 4 === 0 || i === all.length - 1).map((ps) => layoutOf(ps)) : [l.bubbles]), v.year);
    svg.setAttribute('aria-label', `Bubble chart: ${v.y.w.name} up the side, ${v.x.w.name} along the bottom, ${v.points.length} countries, ${v.year}. Use the arrow keys to move between countries and Enter to choose one.`);
    const m = v.link.word === 'none' || look.playing ? null : middle(l.bubbles);
    g.middle.innerHTML = middleSvg(m);
    if (m) again(g.middle, 'in');
    const late = new Set(v.points.filter((p) => isLate(p, v!.year)).map((p) => p.iso));
    for (const [iso, d] of dot) {
      d.e.setAttribute('class', `b r-${place.get(iso)!.region}${late.has(iso) ? ' late' : ''}${isDim(iso) ? ' dim' : ''}${iso === look.home && !look.chosen ? ' home' : ''}`);
      d.e.setAttribute('aria-pressed', String(iso === look.chosen));
      d.arrow.innerHTML = '';
    }
    // Two estimates made with different methods are never joined by a movement: the bubbles jump.
    const jump = before && (!sameMethod(v.x, before.year, v.year) || !sameMethod(v.y, before.year, v.year)) && before.x.d.key === v.x.d.key && before.y.d.key === v.y.d.key;
    if (jump) again(g.dots, 'in');
    // The path belongs to these axes. While the axes change it would point to nothing.
    if (sameAxes && look.chosen) drawPath(); else { g.path.innerHTML = ''; lead = null; }
    drawOver(false);
    if (look.playing) drawNames(false); else for (const [iso, n] of names) if (!l.bubbles.some((b) => b.iso === iso)) { n.e.remove(); names.delete(iso); }
    await moveTo(jump ? 0 : ms, look.playing);
    if (mine !== turn) return false;
    if (look.playing) return true;
    const path = drawPath();
    drawOver(true);
    drawNames(true, path);
    for (const b of l.bubbles) { const d = dot.get(b.iso)!; d.arrow.innerHTML = arrowSvg(b); d.e.setAttribute('aria-label', spoken(v, place.get(b.iso)!)); }
    rove();
    const at_ = document.activeElement;
    const focused = at_ instanceof SVGGElement && g.dots.contains(at_) && at_.matches(':focus-visible') ? at_.dataset.iso! : null;
    if (focused) showTip(focused); else if (told && told === look.chosen) showTip(told);
    told = null;
    return true;
  }
  /** Only the places of the bubbles, for finding an empty corner. */
  const layoutOf = (ps: Point[]): Bubble[] => ps.map((p) => ({ iso: p.iso, x: l.sx(p.x.value).p, y: l.sy(p.y.value).p, r: 5, offX: 0, offY: 0 }));

  // ---- Reaching a country
  function showTip(iso: string) {
    const c = v && cardOf(v, place.get(iso)!);
    const p = at.get(iso);
    if (!c || !p) return hideTip();
    tip.innerHTML = `<b>${esc(c.name)}</b>${c.rows.map((r) => `<span>${esc(r.name)}: <strong>${r.value}</strong>${r.range ? ` (${r.range})` : ''}, ${r.year}</span>`).join('')}<span>${esc(c.people)}</span>`;
    tip.hidden = false;
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    // Above the bubble when there is room, or below it. For the chosen country the place that hides the least of its path.
    const [side, gap] = [Math.min(l.size.w - w, Math.max(0, p.x - w / 2)), p.r + 8];
    const spots = [[side, p.y - gap - h], [side, p.y + gap], [p.x + gap, p.y - h / 2], [p.x - gap - w, p.y - h / 2]].filter(([x, y]) => x >= 0 && x + w <= l.size.w && y > -40 && y + h < l.size.h + 40);
    const path = iso === look.chosen ? [...pathOf(v!, iso).map((s) => [l.sx(s.x.value).p, l.sy(s.y.value).p]), ...[...g.path.querySelectorAll('.when')].map((t) => [Number(t.getAttribute('x')) + 13, Number(t.getAttribute('y')) - 4])] : [];
    const hides = ([x, y]: number[]) => path.filter(([a, b]) => a > x - 4 && a < x + w + 4 && b > y - 4 && b < y + h + 4).length;
    const [x, y] = spots.sort((a, b) => hides(a) - hides(b))[0] ?? [side, p.y + gap];
    tip.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
    dot.get(iso)!.e.classList.add('near');
  }
  function hideTip() {
    tip.hidden = true;
    over = null;
    g.dots.querySelectorAll('.near').forEach((e) => e.classList.remove('near'));
  }
  /** The bubble under a point: the smallest one there, or else the nearest edge within reach. */
  function under(x: number, y: number, reach: number): string | null {
    let best: string | null = null;
    let score = Infinity;
    for (const b of l?.bubbles ?? []) {
      const d = Math.hypot(b.x - x, b.y - y);
      if (d > b.r + reach) continue;
      const s = (d <= b.r ? b.r - 1000 : d - b.r) + (look.region && isDim(b.iso) ? 500 : 0);
      if (s < score) { score = s; best = b.iso; }
    }
    return best;
  }
  const where = (e: MouseEvent) => { const r = svg.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; };
  svg.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || look.playing) return;
    const iso = under(...where(e), REACH.mouse);
    if (iso === over) return;
    hideTip();
    over = iso;
    svg.style.cursor = iso ? 'pointer' : '';
    if (iso) showTip(iso);
  });
  svg.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') hideTip(); });
  let finger = false;
  svg.addEventListener('pointerdown', (e) => { finger = e.pointerType !== 'mouse'; });
  svg.addEventListener('click', (e) => {
    if (e.detail === 0) return; // from the keyboard: handled below
    const iso = under(...where(e), finger ? REACH.touch : REACH.mouse);
    if (iso) stop = told = iso;
    o.choose(iso === look.chosen ? null : iso);
  });

  // Arrow keys: left and right along the bottom measure, up and down along the side measure.
  function rove() {
    const here = l.bubbles.map((b) => b.iso);
    if (!stop || !here.includes(stop)) stop = look.chosen && here.includes(look.chosen) ? look.chosen : here[0] ?? null;
    const lost = document.activeElement instanceof SVGGElement && g.dots.contains(document.activeElement) && !here.includes(document.activeElement.dataset.iso!);
    for (const [iso, d] of dot) d.e.setAttribute('tabindex', iso === stop ? '0' : '-1');
    if (lost && stop) dot.get(stop)!.e.focus({ preventScroll: true });
  }
  g.dots.addEventListener('keydown', (e) => {
    const iso = (e.target as SVGElement).closest<SVGGElement>('[data-iso]')?.dataset.iso;
    if (!iso || !l) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); return o.choose(iso === look.chosen ? null : iso); }
    if (e.key === 'Escape') { hideTip(); if (look.chosen) o.choose(null); return; }
    const across = e.key === 'ArrowLeft' || e.key === 'ArrowRight';
    if (!across && e.key !== 'ArrowUp' && e.key !== 'ArrowDown' && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const k = across || e.key === 'Home' || e.key === 'End' ? 'x' : 'y';
    const line = l.bubbles.filter((b) => !look.region || !isDim(b.iso) || b.iso === iso).sort((a, b) => a[k] - b[k] || (a.iso < b.iso ? -1 : 1));
    const i = line.findIndex((b) => b.iso === iso);
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? line.length - 1 : i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1);
    const next = line[Math.min(line.length - 1, Math.max(0, to))];
    dot.get(iso)!.e.setAttribute('tabindex', '-1');
    stop = next.iso;
    dot.get(stop)!.e.setAttribute('tabindex', '0');
    dot.get(stop)!.e.focus({ preventScroll: true });
  });
  g.dots.addEventListener('focusin', (e) => {
    const e2 = (e.target as SVGElement).closest<SVGGElement>('[data-iso]');
    if (e2?.matches(':focus-visible')) { hideTip(); showTip(e2.dataset.iso!); }
  });
  g.dots.addEventListener('focusout', hideTip);

  // Largest countries first, so that small ones lie on top.
  const ordered = (ps: Point[]) => ps.slice().sort((a, b) => b.pop - a.pop).map((p) => p.iso);
  return {
    draw,
    /** Put the bubbles in the order they are stacked. Called once, before anyone can focus one. */
    stack: (ps: Point[]) => { const first = ordered(ps); g.dots.append(...first.map((i) => dot.get(i)!.e), ...o.places.filter((p) => !first.includes(p.iso)).map((p) => dot.get(p.iso)!.e)); },
    /** Finish a movement at once. */
    settle: () => { cancelAnimationFrame(frame); land?.(); },
    /** Show the figures of this country beside its bubble once the next view has been drawn. */
    tell: (iso: string) => { told = iso; },
    drawn: (): Drawn => ({ ax: l.ax, ay: l.ay, rmax: l.rmax, odd: unusual(l.bubbles, v!.link.word === 'none' ? null : middle(l.bubbles)) }),
  };
}
