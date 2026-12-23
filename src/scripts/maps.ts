/** The keyboard on the maps of Africa. A map with an id takes part when its page asks for it (`keys`); otherwise the script of its page looks after it. */
import { arrows } from './maparrows';
const NS = 'http://www.w3.org/2000/svg';

document.querySelectorAll<SVGSVGElement>('.map[data-keys] > svg[role="group"]').forEach((svg) => {
  // The border of the chosen country is drawn on top of its neighbours. The country itself stays where it is, so the focus does too.
  const top = svg.appendChild(document.createElementNS(NS, 'g'));
  top.setAttribute('class', 'map-ring');
  arrows(svg, 'a[data-iso]', (a) => {
    // A copy without the id and the colour of the shape: only its border.
    const copy = a?.firstElementChild?.cloneNode() as Element | undefined;
    ['id', 'class'].forEach((x) => copy?.removeAttribute(x));
    top.replaceChildren(...(copy ? [copy] : []));
  });
});
