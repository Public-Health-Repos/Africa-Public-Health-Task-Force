/** The methods page: open the method an address points to, open or print them all, and two things to try. */
import { placesOf, quantile, type Ranged } from '../lib/stats';
import { ordinal } from '../lib/format';

const all = [...document.querySelectorAll<HTMLDetailsElement>('details.m')];

// ---- Addresses such as /methods/#ranks open that method
function openHash() {
  const id = decodeURIComponent(location.hash.slice(1));
  const el = id ? document.getElementById(id) : null;
  if (!(el instanceof HTMLDetailsElement)) return;
  el.open = true;
  requestAnimationFrame(() => el.scrollIntoView({ block: 'start' }));
}
openHash();
addEventListener('hashchange', openHash);

const button = document.querySelector<HTMLButtonElement>('[data-m-all]');
if (button) {
  button.hidden = false;
  const paint = () => {
    const open = all.every((d) => d.open);
    button.textContent = open ? 'Close all' : 'Open all';
    button.setAttribute('aria-pressed', String(open));
  };
  button.addEventListener('click', () => { const open = !all.every((d) => d.open); all.forEach((d) => (d.open = open)); paint(); });
  all.forEach((d) => d.addEventListener('toggle', paint));
}

// On paper everything is open.
let closed: HTMLDetailsElement[] = [];
addEventListener('beforeprint', () => { closed = [...document.querySelectorAll<HTMLDetailsElement>('main details:not([open])')]; closed.forEach((d) => (d.open = true)); });
addEventListener('afterprint', () => { closed.forEach((d) => (d.open = false)); closed = []; });

document.addEventListener('click', async (e) => {
  const b = (e.target as Element).closest<HTMLButtonElement>('[data-m-link]');
  if (!b) return;
  const url = new URL(location.href);
  url.hash = b.dataset.mLink!;
  history.replaceState(null, '', url);
  try { await navigator.clipboard.writeText(url.href); b.textContent = 'Link copied'; } catch { b.textContent = 'The link is in the address bar'; }
  setTimeout(() => (b.textContent = 'Copy link to this method'), 2500);
});

const one = (v: number) => v.toLocaleString('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// ---- The middle country and the average
const middle = document.querySelector<HTMLElement>('[data-try="middle"]');
if (middle) {
  const svg = middle.querySelector('svg')!;
  const range = middle.querySelector<HTMLInputElement>('input')!;
  const [farV, n, mean, mid] = ['far', 'n', 'mean', 'median'].map((k) => Number(range.dataset[k]));
  const max = Number(svg.dataset.max);
  const [left, wide] = [Number(svg.dataset.l), Number(svg.dataset.w)];
  const x = (v: number) => left + (v / max) * wide;
  const dot = svg.querySelector<SVGCircleElement>('.far')!;
  const line = svg.querySelector<SVGLineElement>('[data-avg]')!;
  const text = svg.querySelector<SVGTextElement>('[data-avg-t]')!;
  range.addEventListener('input', () => {
    const v = farV * Number(range.value);
    const avg = mean + (v - farV) / n;
    dot.setAttribute('cx', String(x(v)));
    for (const a of ['x1', 'x2']) line.setAttribute(a, String(x(avg)));
    text.setAttribute('x', String(x(avg) + 5));
    range.setAttribute('aria-valuetext', `${Math.round(v)} deaths per 1,000 live births`);
    middle.querySelector('[data-say]')!.textContent = v === farV
      ? `Middle country: ${one(mid)}. Average: ${one(mean)}. Move the slider and see which one changes.`
      : `Middle country: still ${one(mid)}. Average: from ${one(mean)} to ${one(avg)}, though ${n - 1} of ${n} countries did not change. That is why we use the middle one.`;
  });
}

// ---- Where a country could rank
const places = document.querySelector<HTMLElement>('[data-try="places"]');
if (places) {
  const cfg = JSON.parse(places.querySelector('[data-demo]')!.textContent!) as { level: number; start: string; items: [string, string, string, string, number, number?, number?][] };
  const items: Ranged[] = cfg.items.map(([id, , , , value, lo, hi]) => ({ id, value, lo, hi }));
  const select = places.querySelector<HTMLSelectElement>('[data-who]')!;
  const towers = [...places.querySelectorAll<SVGRectElement>('[data-towers] rect')];
  const span = places.querySelector<SVGRectElement>('[data-span]')!;
  const say = places.querySelector<HTMLElement>('[data-say]')!;
  const n = items.length;
  const box = places.querySelector('svg')!;
  const w = Number(box.dataset.w) / n;
  const BASE = Number(box.dataset.base);
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let seen: number[] = [];
  let gen = placesOf(items, cfg.start, 'low', cfg.level);
  let frame = 0;
  const who = () => cfg.items.find((x) => x[0] === select.value)![2];
  const rank = () => 1 + items.filter((x) => x.value < items.find((y) => y.id === select.value)!.value).length;

  function paint(last?: number) {
    const count = new Array<number>(n).fill(0);
    for (const p of seen) count[p - 1]++;
    const top = Math.max(8, ...count);
    const enough = seen.length >= 100;
    const [lo, hi] = enough ? [0.05, 0.95].map((q) => Math.round(quantile(seen, q))) : [0, 0];
    towers.forEach((t, i) => {
      const h = (count[i] / top) * (BASE - 8);
      t.setAttribute('height', String(h));
      t.setAttribute('y', String(BASE - h));
      t.setAttribute('class', `tower${enough && i + 1 >= lo && i + 1 <= hi ? ' in' : ''}${last === i + 1 && !enough ? ' now' : ''}`);
    });
    span.setAttribute('x', String((lo - 1) * w));
    span.setAttribute('width', String(enough ? (hi - lo + 1) * w : 0));
    if (!seen.length) say.textContent = `On WHO’s own figures ${who()} is ${ordinal(rank())} of ${n}. Draw once to see where it might really be.`;
    else if (!enough) say.textContent = `This time ${who()} came ${ordinal(last!)}. ${seen.length === 1 ? 'Draw again: it will move.' : `Its places so far run from ${Math.min(...seen)} to ${Math.max(...seen)}, in ${seen.length} draws.`}`;
    else say.textContent = `In ${seen.length.toLocaleString('en-GB')} draws ${who()} came between ${lo} and ${hi} nine times in ten. On WHO’s own figures it is ${ordinal(rank())}, and that single place says less than it seems to.`;
  }
  function reset() {
    cancelAnimationFrame(frame);
    seen = [];
    gen = placesOf(items, select.value, 'low', cfg.level);
    paint();
  }
  function draw(k: number) {
    cancelAnimationFrame(frame);
    if (k === 1) { seen.push(gen.next().value); return paint(seen.at(-1)); }
    seen = [];
    gen = placesOf(items, select.value, 'low', cfg.level);
    const step = still.matches ? k : 12;
    say.setAttribute('aria-live', 'off');
    const tick = () => {
      for (let i = 0; i < step && seen.length < k; i++) seen.push(gen.next().value);
      if (seen.length >= k) say.setAttribute('aria-live', 'polite');
      paint();
      if (seen.length < k) frame = requestAnimationFrame(tick);
    };
    tick();
  }
  places.querySelectorAll<HTMLButtonElement>('[data-draw]').forEach((b) => b.addEventListener('click', () => draw(Number(b.dataset.draw))));
  select.addEventListener('change', reset);
  // Start from the country this browser remembers.
  const saved = (() => { try { return localStorage.getItem('country') ?? ''; } catch { return ''; } })();
  const mine = cfg.items.find((x) => x[3] === saved);
  if (mine) select.value = mine[0];
  reset();
}
