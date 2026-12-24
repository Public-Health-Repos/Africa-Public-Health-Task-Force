/**
 * The map of the data explorer: its colours, what each country says, the marks on chosen countries, and moving about
 * with the keyboard. The whole map is one stop for the Tab key; the arrow keys go to the country next door.
 */
import { rampOf } from '../lib/conditions';
import { neighbour, stepOf, tipOf, type End, type Place, type Places, type Point, type View } from '../lib/explore';

type Shape = SVGPathElement | SVGCircleElement;
const make = <T extends SVGElement>(tag: string, cls: string): T => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag) as T; e.setAttribute('class', cls); return e; };
const KEYS: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

export interface ExplorerMap {
  paint(v: View, from: End, sure: Places | null, chosen: (string | null)[]): void;
  /** Draws a line around one country, or around none. */
  ring(iso: string | null): void;
}

/** `start`: where the arrow keys begin, unless a country is chosen. */
export function mountMap(box: HTMLElement, places: Map<string, Place>, start: string, choose: (iso: string) => void): ExplorerMap {
  const svg = box.querySelector('svg')!;
  const parts = new Map<string, SVGAElement[]>();
  for (const a of svg.querySelectorAll<SVGAElement>('a[data-iso]')) parts.set(a.dataset.iso!, [...(parts.get(a.dataset.iso!) ?? []), a]);
  const shapeOf = (a: SVGAElement) => a.firstElementChild as Shape;
  const size = (a: SVGAElement) => { const b = shapeOf(a).getBBox(); return b.width * b.height; };
  for (const list of parts.values()) {
    // Somalia is drawn in two parts. The larger one speaks for both.
    if (list.length > 1) list.sort((a, b) => size(b) - size(a));
    list.forEach((a, k) => { a.setAttribute('tabindex', '-1'); if (k) a.setAttribute('aria-hidden', 'true'); else a.setAttribute('role', 'button'); });
  }
  svg.setAttribute('aria-describedby', 'ex-map-how');
  const over = make('g', 'ex-over');
  const marks = make('g', '');
  const ringed = make('g', '');
  over.setAttribute('aria-hidden', 'true');
  over.append(marks, ringed);
  svg.append(over);

  /** A point well inside a country. The middle of the box around it can lie in the country next door. */
  const spots = new Map<string, Point>();
  function spot(iso: string): Point {
    if (!spots.has(iso)) {
      const el = shapeOf(parts.get(iso)![0]);
      const b = el.getBBox();
      let at = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      if (el instanceof SVGPathElement) {
        const inside: { x: number; y: number }[] = [];
        for (let i = 0; i < 144; i++) {
          const p = Object.assign(svg.createSVGPoint(), { x: b.x + (((i % 12) + 0.5) / 12) * b.width, y: b.y + ((Math.floor(i / 12) + 0.5) / 12) * b.height });
          if (el.isPointInFill(p)) inside.push({ x: p.x, y: p.y });
        }
        if (inside.length) {
          const [mx, my] = [inside.reduce((t, p) => t + p.x, 0) / inside.length, inside.reduce((t, p) => t + p.y, 0) / inside.length];
          at = inside.reduce((p, q) => (Math.hypot(q.x - mx, q.y - my) < Math.hypot(p.x - mx, p.y - my) ? q : p));
        }
      }
      spots.set(iso, { id: iso, ...at });
    }
    return spots.get(iso)!;
  }
  /** Copies of the outline, drawn on top so that no neighbour covers half of the line. */
  const outline = (iso: string, cls = ''): Shape[] => ['under', cls].flatMap((c) => parts.get(iso)!.map((a) => { const e = shapeOf(a).cloneNode() as Shape; e.removeAttribute('id'); e.setAttribute('class', c); return e; }));

  /** One region fills the map, so that small countries are large enough to press. */
  const whole = svg.getAttribute('viewBox')!.split(/[\s,]+/).map(Number);
  let near = '';
  function show(region: string) {
    if (region === near) return;
    near = region;
    let [x, y, w, h] = whole;
    if (region) {
      const b = [...parts].filter(([iso]) => places.get(iso)!.region === region).flatMap(([, list]) => list.map((a) => shapeOf(a).getBBox()));
      const [l, t, r, u] = [Math.min(...b.map((q) => q.x)), Math.min(...b.map((q) => q.y)), Math.max(...b.map((q) => q.x + q.width)), Math.max(...b.map((q) => q.y + q.height))];
      // The same shape of frame as before, so that nothing below the map moves.
      const k = Math.min(1, Math.max((r - l + 28) / w, (u - t + 28) / h));
      [x, y, w, h] = [(l + r - w * k) / 2, (t + u - h * k) / 2, w * k, h * k];
    }
    svg.setAttribute('viewBox', [x, y, w, h].map((q) => q.toFixed(1)).join(' '));
    box.classList.toggle('near', !!region);
  }
  /** How many units of the drawing go into one pixel of the screen. */
  const unit = () => svg.viewBox.baseVal.width / (svg.getBoundingClientRect().width || 600);

  let stop = '';
  const stopAt = (iso: string) => { if (stop) parts.get(stop)![0].setAttribute('tabindex', '-1'); stop = iso; parts.get(iso)![0].setAttribute('tabindex', '0'); };
  const ring = (iso: string | null) => ringed.replaceChildren(...(iso ? outline(iso, 'ring') : []));
  const at = (e: Event) => (e.target as Element).closest<SVGAElement>('a[data-iso]');

  box.addEventListener('click', (e) => {
    const a = at(e);
    // With a key held down, the link to the profile opens in a new tab as links do.
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    choose(a.dataset.iso!);
  });
  box.addEventListener('keydown', (e) => {
    const a = at(e);
    if (!a) return;
    const iso = a.dataset.iso!;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(iso); return; }
    const way = KEYS[e.key];
    if (!way) return;
    e.preventDefault();
    const next = neighbour([...parts.keys()].map(spot), iso, ...way);
    if (next) parts.get(next)![0].focus({ preventScroll: true });
  });
  box.addEventListener('focusin', (e) => { const a = at(e); if (!a) return; stopAt(a.dataset.iso!); ring(a.matches(':focus-visible') ? a.dataset.iso! : null); });
  box.addEventListener('focusout', () => ring(null));

  return {
    ring,
    paint(v, from, sure, chosen) {
      for (const ramp of ['cover', 'burden', 'neutral']) box.classList.toggle(ramp, ramp === rampOf(v.m));
      show(v.region);
      for (const [iso, list] of parts) {
        const p = places.get(iso)!;
        const x = v.at.get(iso)?.get(v.year);
        const tip = tipOf(v, p, from, sure?.get(iso));
        for (const a of list) {
          shapeOf(a).setAttribute('class', `q${x ? stepOf(v, x) : 0}`);
          a.setAttribute('class', v.region && p.region !== v.region ? 'dim' : '');
          a.dataset.tip = tip;
        }
        list[0].setAttribute('aria-label', tip.replaceAll('|', ', '));
        list[0].setAttribute('aria-pressed', String(chosen.includes(iso)));
      }
      marks.replaceChildren(...chosen.flatMap((iso, k) => {
        if (!iso) return [];
        const dot = make<SVGCircleElement>('circle', `dot s${k + 1}`);
        const { x, y } = spot(iso);
        dot.setAttribute('cx', String(x)); dot.setAttribute('cy', String(y)); dot.setAttribute('r', String(6 * unit()));
        return [...outline(iso), dot];
      }));
      if (!box.contains(document.activeElement)) stopAt(chosen.find((iso) => iso) ?? start);
    },
  };
}
