/** Rain watch: switch between next week, last month and any single day, and play the rain across the map. */
import { FULL, printed, radius, rainSays, shown, type RainCity, type RainView } from '../lib/rain.ts';
import { fmtDate, fmtNum } from '../lib/format';
import { mine } from './mine';

const box = document.querySelector<HTMLElement>('[data-rain]');
if (box) {
  const $ = <T extends Element = HTMLElement>(s: string) => box.querySelector<T>(s)!;
  const $$ = <T extends Element = HTMLElement>(s: string) => [...box.querySelectorAll<T>(s)];
  const { today, dates, cities } = JSON.parse($('[data-r-data]').textContent!) as { today: number; dates: string[]; cities: RainCity[] };
  const by = new Map(cities.map((c) => [c.s, c]));
  const rows = $$('[data-r-rows] > li'), list = $('[data-r-rows]');
  const marks = $$<SVGGElement>('.rw-svg [data-c]');
  const slider = $<HTMLInputElement>('[data-r-day]'), more = $<HTMLButtonElement>('[data-r-more]');
  const FIRST = 12;
  const state = { view: 'next' as RainView, day: today, sort: 'rain', region: '', all: false };
  let timer = 0;
  /** The reader's own country: its city stands first in the list, whatever the order. */
  let own = mine();

  const date = (i: number) => new Date(`${dates[i]}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const kind = (i: number) => (i >= today ? 'forecast' : 'estimate');
  const mm = (c: RainCity) => shown(c, state.view, state.day, today);
  const press = (group: string, v: string) => $$(`${group} button`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v)));

  function order() {
    const val = (li: HTMLElement) => mm(by.get(li.dataset.c!)!) ?? -1;
    const name = (li: HTMLElement) => by.get(li.dataset.c!)!.c;
    list.append(...rows.sort((a, b) => (state.sort === 'name' ? name(a).localeCompare(name(b)) : val(b) - val(a) || name(a).localeCompare(name(b)))));
    const first = rows.find((li) => li.dataset.c === own);
    if (first) list.prepend(first);
    let n = 0;
    for (const li of rows) {
      const here = !state.region || li.dataset.r === state.region;
      li.hidden = !here;
      // Out of sight on the screen until asked for, but always on paper.
      li.classList.toggle('later', here && !state.all && !state.region && li !== first && ++n > FIRST);
    }
    more.hidden = state.all || !!state.region;
    for (const g of marks) g.classList.toggle('off', !!state.region && by.get(g.dataset.c!)!.r !== state.region);
  }

  function paint(quiet = false) {
    const { view, day } = state;
    const isDay = view === 'day';
    $('[data-r-title]').textContent = view === 'next' ? 'Rain in the next 7 days' : view === 'past' ? 'Rain in the last 30 days' : `Rain on ${date(day)}`;
    $('[data-r-unit]').textContent = view === 'next' ? 'mm, next 7' : view === 'past' ? 'mm, last 30' : `mm, ${date(day).replace(/^\w+,? /, '')}`;
    $('[data-r-play]').hidden = !isDay;
    const span = view === 'next' ? 'forecast, next 7 days' : view === 'past' ? 'estimate, last 30 days' : `${date(day)}, ${kind(day)}`;
    for (const g of marks) {
      const c = by.get(g.dataset.c!)!, v = mm(c), drop = g.querySelector('.rw-drop')!;
      drop.setAttribute('r', radius(v ?? 0, view).toFixed(1));
      drop.classList.toggle('fc', view === 'next' || (isDay && day >= today));
      g.dataset.tip = `${c.c}, ${c.n}|${v == null ? 'no figure from the weather service' : `${fmtNum(v, isDay ? 1 : 0)} mm`}|${span}`;
    }
    for (const li of rows) {
      const v = mm(by.get(li.dataset.c!)!);
      li.querySelector('[data-r-mm]')!.textContent = v == null ? '–' : printed(v, view);
      li.querySelector('[data-r-span]')!.textContent = span;
    }
    list.style.setProperty('--day', isDay ? String((day + 0.5) / dates.length) : '-1');
    list.toggleAttribute('data-day', isDay);
    $$('[data-r-key]').forEach((k, i) => { k.textContent = `${[0.1, 0.5, 1][i] * FULL[view]} mm`; });
    slider.value = String(day);
    slider.style.setProperty('--now', `${(day / (dates.length - 1)) * 100}%`);
    slider.setAttribute('aria-valuetext', `${date(day)}, ${kind(day)}`);
    $('[data-r-date]').textContent = `${date(day)}, ${kind(day)}`;
    // While it plays, the sentence changes too fast to be read aloud.
    $('[data-r-says]').setAttribute('aria-live', quiet ? 'off' : 'polite');
    $('[data-r-says]').textContent = rainSays(state.region ? cities.filter((c) => c.r === state.region) : cities, view, day, today, date(day));
  }

  function stop() { clearInterval(timer); timer = 0; $('[data-r-goword]').textContent = 'Play'; $('[data-r-go] [aria-hidden]').textContent = '▶'; box!.removeAttribute('data-playing'); }
  function play() {
    if (state.day >= dates.length - 1) state.day = 0;
    $('[data-r-goword]').textContent = 'Pause'; $('[data-r-go] [aria-hidden]').textContent = '❚❚'; box!.setAttribute('data-playing', '');
    paint(true);
    timer = window.setInterval(() => { state.day++; if (state.day >= dates.length - 1) { stop(); order(); paint(); } else paint(true); }, 420);
  }

  box.querySelectorAll<HTMLElement>('[data-r-views], [data-r-sort], [data-r-region]').forEach((e) => { e.hidden = false; });
  $('[data-r-views]').addEventListener('click', (e) => {
    const v = (e.target as Element).closest('button')?.dataset.v as RainView | undefined; if (!v) return;
    stop(); state.view = v; press('[data-r-views]', v);
    if (v === 'day') { state.day = 0; play(); } else { order(); paint(); }
  });
  $('[data-r-sort]').addEventListener('click', (e) => { const v = (e.target as Element).closest('button')?.dataset.v; if (!v) return; state.sort = v; press('[data-r-sort]', v); order(); });
  $('[data-r-region]').addEventListener('click', (e) => { const b = (e.target as Element).closest('button'); if (!b) return; state.region = b.dataset.v!; press('[data-r-region]', state.region); order(); paint(); });
  // The list keeps its order while the days run past, and sorts by the day once the reader stops on one.
  $('[data-r-go]').addEventListener('click', () => (timer ? (stop(), order(), paint()) : play()));
  slider.addEventListener('input', () => { stop(); state.day = +slider.value; paint(); });
  slider.addEventListener('change', order);
  more.addEventListener('click', () => { state.all = true; order(); rows[FIRST].querySelector('a')?.focus(); });
  // Point at a day in the small bars to read it.
  list.addEventListener('pointermove', (e) => {
    const svg = (e.target as Element).closest<SVGElement>('[data-bars]'); if (!svg) return;
    const r = svg.getBoundingClientRect(), i = Math.min(dates.length - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * dates.length)));
    const c = by.get((svg.closest('li') as HTMLElement).dataset.c!)!, v = c.v[i];
    svg.dataset.tip = `${c.c}, ${date(i)}|${v == null ? 'no figure from the weather service' : `${fmtNum(v, 1)} mm`}|${kind(i)}`;
  });
  // A row and its circle light up together. The circles are for the pointer only: with a focus listener each would become a stop for the Tab key.
  const light = (s: string | undefined, on: boolean) => { if (s) box.querySelectorAll(`[data-c="${s}"]`).forEach((x) => x.classList.toggle('lit', on)); };
  for (const x of [...rows, ...marks]) { const s = x.dataset.c; x.addEventListener('pointerenter', () => light(s, true)); x.addEventListener('pointerleave', () => light(s, false)); }
  for (const x of rows) { const s = x.dataset.c; x.addEventListener('focusin', () => light(s, true)); x.addEventListener('focusout', () => light(s, false)); }
  /** On the map the reader's own city is drawn last, and its dot on top of its rain, so that no circle hides it. */
  function showOwn() {
    for (const x of [...rows, ...marks]) x.classList.toggle('own', x.dataset.c === own);
    for (const g of [...marks.filter((x) => x.dataset.c !== own), ...marks.filter((x) => x.dataset.c === own)]) {
      const dot = g.querySelector('.rw-dot')!;
      if (g.dataset.c === own) g.append(dot); else g.querySelector('.rw-drop')!.before(dot);
      g.parentNode!.append(g);
    }
  }
  document.addEventListener('country', (e) => { own = (e as CustomEvent<string>).detail; showOwn(); order(); });
  showOwn();
  document.addEventListener('visibilitychange', () => { if (document.hidden && timer) { stop(); paint(); } });
  order();
}
