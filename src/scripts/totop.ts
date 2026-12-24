/**
 * The way back up. Long pages keep their list of parts and the country picker at the top, up to twenty phone screens away.
 * The button shows while the reader scrolls up, from the third screen on, so it never covers what is being read on the way down.
 * It leaves again as soon as the reader touches something on the page, such as a slider that ends under it.
 */
const button = document.createElement('button');
button.type = 'button';
button.id = 'totop';
button.hidden = true;
button.title = 'Back to the top';
button.setAttribute('aria-label', 'Back to the top of the page');
button.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 16.5V4M4.8 9.2 10 4l5.2 5.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path></svg>';
document.body.append(button);

let last = scrollY;
/** On its way up after a press: it stays away until the reader scrolls again. */
let going = false;
addEventListener('scroll', () => {
  const y = scrollY;
  if (Math.abs(y - last) < 8) return;
  if (y > last || y < 10) going = false;
  button.hidden = going || y > last || y < 2 * innerHeight;
  last = y;
}, { passive: true });
addEventListener('pointerdown', (e) => { if (!button.contains(e.target as Node)) button.hidden = true; });
button.addEventListener('click', () => {
  going = true;
  button.hidden = true;
  scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  const main = document.getElementById('main')!;
  main.tabIndex = -1;
  main.focus({ preventScroll: true });
});
