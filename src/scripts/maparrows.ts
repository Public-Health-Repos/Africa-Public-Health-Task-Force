/**
 * A map is one stop for the Tab key, not 54. The arrow keys move to the nearest place in that direction, and Enter
 * opens it. Used by the maps of Africa (maps.ts) and, for countries and for provinces, by the country atlas (atlas.ts).
 */
const WAY: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/**
 * `pick` is the selector of the links. They are looked up at every step, so a script may draw them again.
 * `ring` is called with the place that has the focus and needs a visible border, and with null when it has none:
 * a border drawn on the shape itself would lie half under its neighbours.
 */
export function arrows(group: SVGElement, pick: string, ring: (a: SVGAElement | null) => void): { reset: (on?: Element | null) => void } {
  const links = () => [...group.querySelectorAll<SVGAElement>(pick)];
  const stop = (on: Element | null | undefined) => links().forEach((a, i) => a.setAttribute('tabindex', a === on || (!on && i === 0) ? '0' : '-1'));
  const middle = (a: SVGAElement) => { const b = a.getBBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const place = (ev: Event) => { const a = (ev.target as Element).closest<SVGAElement>(pick); return a && group.contains(a) ? a : null; };
  // The box around the drawing does the listening: a drawing that listens for the focus becomes a stop for the Tab key itself.
  const box = group.closest('svg')!.parentElement!;
  stop(null);
  box.addEventListener('focusin', (ev) => {
    const a = place(ev);
    if (!a) return;
    stop(a);
    ring(a.matches(':focus-visible') ? a : null);
  });
  box.addEventListener('focusout', (ev) => { if (place(ev)) ring(null); });
  box.addEventListener('keydown', (ev) => {
    const way = WAY[ev.key];
    const a = place(ev);
    if (!way || !a || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    ev.preventDefault();
    const [x, y] = middle(a);
    let best: SVGAElement | null = null;
    let least = Infinity;
    for (const b of links()) {
      if (b === a) continue;
      const [bx, by] = middle(b);
      const along = (bx - x) * way[0] + (by - y) * way[1];
      const across = Math.abs((bx - x) * way[1]) + Math.abs((by - y) * way[0]);
      const cost = along + across * 2;
      if (along > 0 && across < along * 1.6 && cost < least) { least = cost; best = b; }
    }
    (best as SVGAElement | null)?.focus();
  });
  return { reset: stop };
}
