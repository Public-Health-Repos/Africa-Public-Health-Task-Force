/** Two years of outbreak notices: play them back, drag the day, or go from notice to notice. */
import { RECENT, dayNo, dayOf, lastNamed, momentAt, noticeDays, sayMoment, sayNotice, type Lane, type Moment } from '../lib/replay.ts';
import { fmtDate } from '../lib/format';
import { mine } from './mine';

const box = document.querySelector<HTMLElement>('[data-replay]');
if (box) {
  const $ = <T extends Element = HTMLElement>(s: string) => box.querySelector<T>(`[data-p="${s}"]`)!;
  const { start, end, lanes, names, wider } = JSON.parse($('data').textContent!) as { start: string; end: string; lanes: Lane[]; names: Record<string, string>; wider: { d: string; named: string[] }[] };
  const zero = dayNo(start), LAST = dayNo(end) - zero;
  /** Where the two arrows stop: every day with a notice, and today. */
  const stops = [...new Set([...noticeDays(lanes).map((d) => dayNo(d) - zero), LAST])];
  const firsts = new Set(lanes.map((l) => dayNo(l.dots[0].d) - zero));
  const marks = [...box.querySelectorAll<HTMLAnchorElement>('#replay-map a[data-iso]')].map((a) => ({ a, shape: a.querySelector('path, circle')!, iso: a.dataset.iso!, name: a.dataset.tip!.split('|')[0] }));
  const dots = [...box.querySelectorAll<HTMLElement>('.rp-track .rp-dot')], rows = [...box.querySelectorAll<HTMLButtonElement>('[data-lane]')];
  const slider = $<HTMLInputElement>('slider'), time = box.querySelector<HTMLElement>('.rp-time')!;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const PLAY = 'M7.5 4.6v14.8L19.4 12z', PAUSE = 'M7 5h3.6v14H7zM13.4 5H17v14h-3.6z';
  /** Milliseconds a day takes. */
  const PACE = 22;
  const say = (n: Moment['last'][number]) => sayNotice(n, (c) => names[c] ?? c, start), keyOf = (m: Moment) => m.last.map((n) => n.dot.url).join();
  const LOOK = { own: 'hl', text: 'hm', over: 'ho', none: 'ctx' };
  /** How long the notices of a day stay on the screen: a quarter of a second for each word, and never less than a second and a half. */
  const hold = (d: number) => Math.max(1500, 250 * momentAt(lanes, dayOf(zero + d)).last.reduce((t, n) => t + say(n).split(' ').length, 0));
  /** The last wider notice (several parts of the world) that named a country in the 120 days before. */
  const wide = (iso: string, day: string) => wider.filter((w) => w.named.includes(iso) && w.d <= day && dayNo(day) - dayNo(w.d) <= RECENT).map((w) => w.d).sort().at(-1);
  let at = LAST, playing = false, frame = 0, shown = keyOf(momentAt(lanes, end));
  /** Where the arrow back goes: the last day with a notice before the notice shown. */
  const before = () => { const d = dayNo(momentAt(lanes, dayOf(zero + at)).last[0]?.dot.d ?? start) - zero; return stops.filter((s) => s < Math.min(at, d)).at(-1); };

  function paint() {
    const day = dayOf(zero + at), m = momentAt(lanes, day), fresh = m.last[0]?.dot.d === day;
    const now = new Set(fresh ? m.last.flatMap((n) => [...n.dot.to, ...n.dot.text]) : []);
    $('day').textContent = fmtDate(day);
    for (const { a, shape, iso, name } of marks) {
      const own = m.own.includes(iso), text = m.text.includes(iso), last = own || text ? lastNamed(lanes, iso, day) : undefined, w = last ? undefined : wide(iso, day);
      shape.setAttribute('class', LOOK[m.shown[iso] ?? 'none']);
      a.classList.toggle('now', now.has(iso));
      a.dataset.tip = `${name}|${last ? `${last.disease}|${last.text ? 'Named in the text of a regional notice' : 'Named in a notice'} on ${fmtDate(last.d)}${last.over ? `|Declared over${last.over > last.d ? ' since' : ''}` : ''}${own && m.shown[iso] === 'text' ? '|Also named in a regional notice' : ''}` : w ? `Named only in a wider notice, on ${fmtDate(w)}` : 'No notice in the 120 days before'}`;
      a.setAttribute('aria-label', a.dataset.tip.replaceAll('|', ', '));
    }
    dots.forEach((d) => d.classList.toggle('off', +d.dataset.d! > at));
    rows.forEach((r, i) => { r.classList.toggle('off', dayNo(lanes[i].dots[0].d) - zero > at); r.classList.toggle('on', m.last.some((n) => n.lane === lanes[i])); });
    time.style.setProperty('--now', `${(at / LAST) * 100}%`);
    slider.value = String(at); slider.setAttribute('aria-valuetext', fmtDate(day));
    // While it plays, the sentences change too fast to be read aloud.
    $('says').setAttribute('aria-live', playing ? 'off' : 'polite');
    const key = keyOf(m), told = sayMoment(m, start);
    if (key !== shown) {
      shown = key;
      $('last').replaceChildren(...m.last.map((n) => {
        const p = document.createElement('p'), when = document.createElement('time'), b = document.createElement('strong'), a = document.createElement('a');
        when.dateTime = n.dot.d; when.textContent = fmtDate(n.dot.d);
        b.textContent = say(n);
        a.href = n.dot.url; a.rel = 'noopener'; a.textContent = 'Read it';
        p.append(when, ' ', b, ' ', a);
        return p;
      }));
    }
    if ($('state').textContent !== told) $('state').textContent = told;
    if (playing) document.getElementById('tip')?.setAttribute('hidden', '');
    $('back').setAttribute('aria-disabled', String(before() == null)); $('next').setAttribute('aria-disabled', String(at >= LAST));
  }
  function keep() {
    const q = new URLSearchParams(location.search);
    if (at === LAST) q.delete('on'); else q.set('on', dayOf(zero + at));
    history.replaceState(null, '', `${location.pathname}${q.size ? `?${q}` : ''}${location.hash || '#replay'}`);
  }
  function face() {
    $('go').querySelector('path')!.setAttribute('d', playing ? PAUSE : PLAY);
    $('go').querySelector('span')!.textContent = playing ? 'Pause' : 'Play';
  }
  function stop(quiet = false) { if (!playing) return; playing = false; cancelAnimationFrame(frame); clearTimeout(frame); face(); if (!quiet) { paint(); keep(); } }
  function play() {
    if (at >= LAST) at = 0;
    playing = true; face(); paint();
    // Readers who ask for less motion see one notice after another, each long enough to read.
    if (still.matches) {
      const step = () => { at = stops.find((s) => s > at) ?? LAST; if (at === LAST) return stop(); paint(); frame = window.setTimeout(step, hold(at)); };
      frame = window.setTimeout(step, hold(at));
      return;
    }
    let from = 0, wait = at === 0 ? hold(0) : 0, seen = at;
    const tick = (t: number) => {
      if (!playing) return;
      from ||= t;
      if (wait) { if (t - from < wait) return void (frame = requestAnimationFrame(tick)); from = t; wait = 0; seen = at; }
      let to = Math.min(LAST, seen + Math.floor((t - from) / PACE));
      // Stop on the way at the first notice about an outbreak, so that its name can be read.
      for (let d = at + 1; d <= to; d++) if (firsts.has(d)) { to = d; wait = hold(d); from = t; break; }
      if (to !== at) { at = to; paint(); }
      if (at >= LAST) return stop();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }
  const go = (n: number) => { stop(true); at = Math.max(0, Math.min(LAST, n)); paint(); keep(); };

  $('go').addEventListener('click', () => (playing ? stop() : play()));
  $('back').addEventListener('click', () => { const s = before(); if (s != null) go(s); });
  $('next').addEventListener('click', () => { const s = stops.find((x) => x > at); if (s != null) go(s); });
  slider.addEventListener('input', () => { stop(true); at = +slider.value; paint(); });
  slider.addEventListener('change', keep);
  rows.forEach((r, i) => r.addEventListener('click', () => {
    go(dayNo(lanes[i].dots.at(-1)!.d) - zero);
    // The answer stands above the lines. Bring it back if it is out of sight.
    const goal = matchMedia('(min-width: 900px)').matches ? $('says') : box.querySelector('.rp-cap')!, q = $('last').getBoundingClientRect();
    if (q.top < parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || q.bottom > innerHeight) goal.scrollIntoView({ block: 'start', behavior: still.matches ? 'auto' : 'smooth' });
  }));
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });

  const own = (slug: string) => marks.forEach((m) => m.a.classList.toggle('sel', !!slug && m.iso.toLowerCase() === slug));
  document.addEventListener('country', (e) => own((e as CustomEvent<string>).detail));
  own(mine());
  const asked = new URLSearchParams(location.search).get('on');
  if (asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) && !Number.isNaN(Date.parse(asked)) && dayOf(dayNo(asked)) === asked) at = Math.max(0, Math.min(LAST, dayNo(asked) - zero));
  paint();
}
