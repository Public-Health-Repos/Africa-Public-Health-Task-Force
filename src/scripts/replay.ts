/** Two years of outbreak notices: play them back, drag the day, or go from notice to notice. */
import { dayNo, dayOf, lastNamed, momentAt, noticeDays, sayMoment, sayNotice, type Lane } from '../lib/replay.ts';
import { fmtDate } from '../lib/format';
import { mine } from './mine';

const box = document.querySelector<HTMLElement>('[data-replay]');
if (box) {
  const $ = <T extends Element = HTMLElement>(s: string) => box.querySelector<T>(`[data-p="${s}"]`)!;
  const { start, end, lanes, names } = JSON.parse($('data').textContent!) as { start: string; end: string; lanes: Lane[]; names: Record<string, string> };
  const zero = dayNo(start), LAST = dayNo(end) - zero;
  /** Where the two arrows stop: every day with a notice, and today. */
  const stops = [...new Set([...noticeDays(lanes).map((d) => dayNo(d) - zero), LAST])];
  const firsts = new Set(lanes.map((l) => dayNo(l.dots[0].d) - zero));
  const marks = [...box.querySelectorAll<HTMLAnchorElement>('#replay-map a[data-iso]')].map((a) => ({ a, shape: a.querySelector('path, circle')!, iso: a.dataset.iso!, name: a.dataset.tip!.split('|')[0] }));
  const dots = [...box.querySelectorAll<HTMLElement>('.rp-track .rp-dot')], rows = [...box.querySelectorAll<HTMLButtonElement>('[data-lane]')];
  const slider = $<HTMLInputElement>('slider'), time = box.querySelector<HTMLElement>('.rp-time')!;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const PLAY = 'M7.5 4.6v14.8L19.4 12z', PAUSE = 'M7 5h3.6v14H7zM13.4 5H17v14h-3.6z';
  /** Milliseconds a day takes, and how long the first notice about an outbreak stays on the screen. */
  const PACE = 22, HOLD = 1100;
  let at = LAST, playing = false, frame = 0, shown = '';

  function paint() {
    const day = dayOf(zero + at), m = momentAt(lanes, day), fresh = m.last[0]?.dot.d === day;
    const now = new Set(fresh ? m.last.flatMap((n) => [...n.dot.to, ...n.dot.text]) : []);
    $('day').textContent = fmtDate(day);
    for (const { a, shape, iso, name } of marks) {
      const own = m.own.includes(iso), text = m.text.includes(iso), last = own || text ? lastNamed(lanes, iso, day) : undefined;
      shape.setAttribute('class', own ? 'hl' : text ? 'hm' : 'ctx');
      a.classList.toggle('now', now.has(iso));
      a.dataset.tip = `${name}|${last ? `${last.text ? 'Named in the text of a regional notice' : 'Named in a notice'} on ${fmtDate(last.d)}` : 'No notice in the 120 days before'}`;
      a.setAttribute('aria-label', a.dataset.tip.replace('|', ', '));
    }
    dots.forEach((d) => d.classList.toggle('off', +d.dataset.d! > at));
    rows.forEach((r, i) => { r.classList.toggle('off', dayNo(lanes[i].dots[0].d) - zero > at); r.classList.toggle('on', m.last.some((n) => n.lane === lanes[i])); });
    time.style.setProperty('--now', `${(at / LAST) * 100}%`);
    slider.value = String(at); slider.setAttribute('aria-valuetext', fmtDate(day));
    // While it plays, the sentences change too fast to be read aloud.
    $('says').setAttribute('aria-live', playing ? 'off' : 'polite');
    const key = m.last.map((n) => n.dot.url).join();
    if (key !== shown) {
      shown = key;
      $('last').replaceChildren(...m.last.map((n) => {
        const p = document.createElement('p'), when = document.createElement('time'), b = document.createElement('strong'), a = document.createElement('a');
        when.dateTime = n.dot.d; when.textContent = fmtDate(n.dot.d);
        b.textContent = sayNotice(n, (c) => names[c] ?? c);
        a.href = n.dot.url; a.rel = 'noopener'; a.textContent = 'Read it';
        p.append(when, ' ', b, ' ', a);
        return p;
      }));
    }
    $('state').textContent = sayMoment(m, start);
    $('back').toggleAttribute('aria-disabled', at <= stops[0]); $('next').toggleAttribute('aria-disabled', at >= LAST);
  }
  function keep() {
    const q = new URLSearchParams(location.search);
    if (at === LAST) q.delete('on'); else q.set('on', dayOf(zero + at));
    history.replaceState(null, '', `${location.pathname}${q.size ? `?${q}` : ''}${location.hash}`);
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
      const step = () => { at = stops.find((s) => s > at) ?? LAST; if (at === LAST) return stop(); paint(); frame = window.setTimeout(step, 1600); };
      frame = window.setTimeout(step, 1600);
      return;
    }
    let from = 0, wait = at === 0 ? HOLD : 0, seen = at;
    const tick = (t: number) => {
      if (!playing) return;
      from ||= t;
      if (wait) { if (t - from < wait) return void (frame = requestAnimationFrame(tick)); from = t; wait = 0; seen = at; }
      let to = Math.min(LAST, seen + Math.floor((t - from) / PACE));
      // Stop on the way at the first notice about an outbreak, so that its name can be read.
      for (let d = at + 1; d <= to; d++) if (firsts.has(d)) { to = d; wait = HOLD; from = t; break; }
      if (to !== at) { at = to; paint(); }
      if (at >= LAST) return stop();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }
  const go = (n: number) => { stop(true); at = Math.max(0, Math.min(LAST, n)); paint(); keep(); };

  $('go').addEventListener('click', () => (playing ? stop() : play()));
  $('back').addEventListener('click', () => { const s = stops.filter((x) => x < at).at(-1); if (s != null) go(s); });
  $('next').addEventListener('click', () => { const s = stops.find((x) => x > at); if (s != null) go(s); });
  slider.addEventListener('input', () => { stop(true); at = +slider.value; paint(); });
  slider.addEventListener('change', keep);
  rows.forEach((r, i) => r.addEventListener('click', () => go(dayNo(lanes[i].dots.at(-1)!.d) - zero)));
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });

  const own = (slug: string) => marks.forEach((m) => m.a.classList.toggle('sel', !!slug && m.iso.toLowerCase() === slug));
  document.addEventListener('country', (e) => own((e as CustomEvent<string>).detail));
  own(mine());
  const asked = new URLSearchParams(location.search).get('on');
  if (asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) && !Number.isNaN(Date.parse(asked))) { at = Math.max(0, Math.min(LAST, dayNo(asked) - zero)); paint(); }
}
