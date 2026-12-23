/** The keyboard on every map of Africa. A map with an id belongs to the script of its own page. */
import { arrows } from './maparrows';
const NS = 'http://www.w3.org/2000/svg';

document.querySelectorAll<SVGSVGElement>('.map:not([id]) > svg[role="group"]').forEach((svg) => {
  // The border of the chosen country is drawn on top of its neighbours. The country itself stays where it is, so the focus does too.
  const top = svg.appendChild(document.createElementNS(NS, 'g'));
  top.setAttribute('class', 'map-ring');
  arrows(svg, 'a[data-iso]', (a) => {
    top.replaceChildren();
    const shape = a?.firstElementChild;
    if (!a || !shape) return;
    if (shape.tagName === 'circle') top.append(shape.cloneNode());
    else {
      const use = document.createElementNS(NS, 'use');
      use.setAttribute('href', `#c-${a.dataset.iso}`);
      top.append(use);
    }
  });
});
