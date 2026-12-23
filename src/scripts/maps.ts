/**
 * A map of Africa is one stop for the Tab key, not 54. The arrow keys move to the nearest country in
 * that direction and Enter opens its profile. A map with an id belongs to the script of its own page.
 */
const NS = 'http://www.w3.org/2000/svg';
const WAY: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

document.querySelectorAll<SVGSVGElement>('.map:not([id]) > svg[role="group"]').forEach((svg) => {
  const links = [...svg.querySelectorAll<SVGAElement>('a[data-iso]')];
  if (links.length < 2) return;
  const stop = (on: SVGAElement) => links.forEach((a) => a.setAttribute('tabindex', a === on ? '0' : '-1'));
  stop(links[0]);
  // The border of the chosen country is drawn on top of its neighbours. The country itself stays where it is, so the focus does too.
  const ring = svg.appendChild(document.createElementNS(NS, 'g'));
  ring.setAttribute('class', 'map-ring');
  const middle = (a: SVGAElement) => {
    const b = a.getBBox();
    return [b.x + b.width / 2, b.y + b.height / 2];
  };
  svg.addEventListener('focusin', (ev) => {
    const a = (ev.target as Element).closest<SVGAElement>('a[data-iso]');
    if (!a) return;
    stop(a);
    const shape = a.firstElementChild!;
    ring.replaceChildren();
    if (!a.matches(':focus-visible')) return;
    if (shape.tagName === 'circle') ring.append(shape.cloneNode());
    else {
      const use = document.createElementNS(NS, 'use');
      use.setAttribute('href', `#c-${a.dataset.iso}`);
      ring.append(use);
    }
  });
  svg.addEventListener('focusout', () => ring.replaceChildren());
  svg.addEventListener('keydown', (ev) => {
    const way = WAY[ev.key];
    const a = (ev.target as Element).closest<SVGAElement>('a[data-iso]');
    if (!way || !a || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    ev.preventDefault();
    const [x, y] = middle(a);
    let best: SVGAElement | null = null;
    let least = Infinity;
    for (const b of links) {
      if (b === a) continue;
      const [bx, by] = middle(b);
      const along = (bx - x) * way[0] + (by - y) * way[1];
      const across = Math.abs((bx - x) * way[1]) + Math.abs((by - y) * way[0]);
      const cost = along + across * 2;
      if (along > 1 && across < along * 1.6 && cost < least) { least = cost; best = b; }
    }
    (best as SVGAElement | null)?.focus();
  });
});
