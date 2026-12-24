import { mountChart } from './charts';
import { keepMine, mine } from './mine';
import { shareButton } from './share';
import { asksFor } from '../lib/match';
import { esc, scales } from '../lib/linechart';
import { RUNS, SOURCES, atWho, classroom, dayOf, outbreaks, study, type Outcomes, type Picture, type Setup, type Study } from '../lib/measles';
import {
  CAMPAIGN_LINE, FRENCH, ILL_REACH, SIZES, aboutPct, answerText, at95Text, barsSVG, childText, coverageText, curveNote, curveSpec, curveText, dosesText, facts, fieldSVG, groupCounts, groupName, groupOf, groups, guestOf,
  leftOver, markSVG, markedText, narrowNames, overAt, ownValues, pathsOf, pictureText, placeName, placeOwn, placeWords, planOf, presets, roundText, runName, soFar, sourceOf, tallest, titleOf, underText, type Place, type Plan, type Size, type State, type Years,
} from '../lib/school';

/**
 * Measles in one school (/models/measles-school/).
 *
 * The state is the setting and the number of the run, and both are in the address: the same address shows the same outbreak.
 * What stands still is SVG, one path for each kind of child. What moves is drawn on a clear canvas over it, so 400 children
 * stay smooth on a cheap phone. The 2,000 schools are counted a few milliseconds at a time, between the reader's touches.
 */

interface Cfg { places: Place[]; years: Years; start: { iso: string; size: Size }; explorer: string; outlook: string; profiles: string }
type How = 'middle' | 'drawn' | 'picked' | 'given';
interface Setting { iso: string; d1: number; d2: number; camp: number; size: Size; run: number; how: How; r0: number | null; v1: number | null; v2: number | null }
const SIDES = ['here', 'there'] as const;
type Side = (typeof SIDES)[number];

/** Milliseconds: a line crossing to a child, the child falling ill, the pause after a round, the first child walking in. */
const LINK = 440;
const POP = 260;
const REST = 420;
const WALK = 700;
/** The longest the page works without looking up. */
const SLICE = 8;
const ICON = {
  play: 'M7.5 4.6v14.8L19.4 12z',
  pause: 'M7 5h3.6v14H7zM13.4 5H17v14h-3.6z',
  again: 'M12 5a7 7 0 1 1-6.6 4.7l1.9.7A5 5 0 1 0 12 7v3.2L7.2 6.6 12 3z',
  next: 'M7.5 5v14l10-7z',
};

const root = document.getElementById('school');
if (root) init(root);

function init(root: HTMLElement) {
  const cfg: Cfg = JSON.parse(document.getElementById('school-data')!.textContent!);
  const $ = <T extends Element = HTMLElement>(n: string) => root.querySelector<T>(`[data-s="${n}"]`)!;
  const both = <T>(make: (id: Side) => T) => ({ here: make('here'), there: make('there') });
  const places = new Map(cfg.places.map((p) => [p.iso, p]));
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  /** One column, as on a phone held upright. The stylesheet asks the same question. */
  const narrow = matchMedia('(max-width: 559px), (max-width: 899px) and (min-height: 481px)');
  const els = {
    country: $<HTMLSelectElement>('country'), main: $('main'), note: $('note'), stage: $('stage'), schools: $('schools'), tip: $('tip'),
    first: $<HTMLButtonElement>('first'), prev: $<HTMLButtonElement>('prev'), play: $<HTMLButtonElement>('play'), next: $<HTMLButtonElement>('next'), last: $<HTMLButtonElement>('last'),
    answer: $('answer'), day: $('day'), story: $('story'), run: $('run'), share: $<HTMLButtonElement>('share'), live: $('live'),
    d1: $<HTMLInputElement>('d1'), d2: $<HTMLInputElement>('d2'), camp: $<HTMLInputElement>('camp'), ready: $('ready'), size: $('size'),
    fixed: $('fixed'), free: $<HTMLButtonElement>('free'), french: $<HTMLButtonElement>('french'), effect: $('effect'), more: document.getElementById('more-settings') as HTMLDetailsElement,
    axis: $('axis'), picked: $('picked'), curveSays: $('curve-says'), curveNote: $('curve-note'), left: $('left'), assume: document.getElementById('ms-assume')!,
  };
  /** The visible assumption for a school without a campaign, as the page was built with it. */
  const usualLine = els.assume.textContent!;

  /** Writes only what has changed, so the browser has nothing to lay out again. */
  const put = (el: Element, text: string) => { if (el.textContent !== text) el.textContent = text; };

  // ------------------------------------------------------------------ The setting, and the address that holds it

  const whole = (s: string | null, lo: number, hi: number) => (s && /^\d+$/.test(s) ? Math.min(hi, Math.max(lo, Number(s))) : null);
  const known = (s: string) => (places.has(s.toUpperCase()) ? s.toUpperCase() : '');
  const usualRun = (iso: string, size: Size) => (places.get(iso) ?? places.get(cfg.start.iso)!).runs[SIZES.indexOf(size)];
  function read(): Setting {
    const q = new URLSearchParams(location.search);
    const pair = /^(\d{1,3})-(\d{1,3})$/.exec(q.get('d') ?? '');
    const iso = asksFor(q, [...places].map(([code, p]) => [code, p.name]))[0] || (pair ? '' : known(mine()) || cfg.start.iso);
    const size = SIZES.find((n) => String(n) === q.get('n')) ?? cfg.start.size;
    const d1 = Math.min(100, pair ? Number(pair[1]) : places.get(iso)!.d1);
    const run = whole(q.get('run'), 1, RUNS);
    const v1 = whole(q.get('v1'), 50, 100);
    const v2 = whole(q.get('v2'), 50, 100);
    return {
      iso, d1, d2: Math.min(d1, pair ? Number(pair[2]) : places.get(iso)!.d2), camp: Math.round((whole(q.get('camp'), 0, 90) ?? 0) / 10) * 10,
      size, run: run ?? usualRun(iso, size), how: run ? 'given' : 'middle',
      r0: whole(q.get('r0'), 5, 40), v1, v2: v1 != null && v2 != null ? Math.max(v1, v2) : v2,
    };
  }
  function address(): URL {
    const url = new URL(location.href);
    const q = new URLSearchParams();
    if (st.iso) q.set('c', st.iso.toLowerCase());
    q.set('d', `${st.d1}-${st.d2}`);
    if (st.camp) q.set('camp', String(st.camp));
    q.set('n', String(st.size));
    q.set('run', String(st.run));
    for (const k of ['r0', 'v1', 'v2'] as const) if (st[k] != null) q.set(k, String(st[k]));
    url.search = q.toString();
    // A link to a part of this page is no part of the setting. Shared, it would open the page past the schools.
    url.hash = '';
    return url;
  }
  let later = 0;
  /** The next step is being made. What settles until it has an address of its own does not belong to the step before. */
  let making = false;
  /** What Back needs beyond the address: whether this run was over. */
  const memo = () => ({ ms: { how: st.how, over: round >= last } });
  /** Writes down where the reader is, with the new address if a slider has moved since. */
  function mark() {
    history.replaceState(memo(), '', later ? address() : undefined);
    clearTimeout(later);
    later = 0;
    if (round >= last) note();
  }
  /** A moving slider only corrects the address, once it rests. */
  function keep() {
    clearTimeout(later);
    later = window.setTimeout(mark, 250);
  }
  /** A real choice becomes a step for the Back button. The step before is written down first, as the reader leaves it. */
  function step(make: () => void) {
    mark();
    making = true;
    try { make(); } finally { making = false; }
    history.pushState(memo(), '', address());
    if (round >= last) note();
  }

  let st = read();
  const place = () => places.get(st.iso) ?? null;
  const source = () => sourceOf(place(), st.d1, st.d2, cfg.years);
  const title = () => titleOf(place(), source(), st.camp);
  /** The doses over the first school, for a setting on screen. */
  const dosesOf = (s: Setting, p: Place | null) => dosesText(s.d1, s.d2, s.camp, sourceOf(p, s.d1, s.d2, cfg.years) === 'real' && p?.few ? 'under 1' : null);
  const setupOf = (s: Setting): Setup => ({ size: s.size, dose1: s.d1 / 100, dose2: s.d2 / 100, camp: s.camp / 100, spread: s.r0, works1: s.v1 == null ? null : s.v1 / 100, works2: s.v2 == null ? null : s.v2 / 100 });

  // ------------------------------------------------------------------ The two schools

  let sets: Record<Side, Setup>;
  let pics: Record<Side, Picture>;
  /** How many catch measles in the same run without the campaign, or null when there is none. */
  let bare: number | null = null;
  /** -1: at the door. 0: inside. Then one number for every 12 days. */
  let round = -1;
  /** The first round in which nobody new falls ill in either school. */
  let last = 0;
  /** The reader has seen how this run ends, so the bars may mark it. */
  let watched = false;
  let plan: Plan;
  function seat() {
    const s = setupOf(st);
    sets = { here: s, there: atWho(s) };
    pics = both((id) => classroom(sets[id], st.run));
    bare = st.camp ? outbreaks({ ...s, camp: 0 }, 1, st.run).totals[0] : null;
    last = Math.max(overAt(pics.here), overAt(pics.there));
  }

  const fields = both((id) => {
    const el = $(`field-${id}`);
    const canvas = el.querySelector('canvas')!;
    return { el, draw: el.querySelector<HTMLElement>('.ms-draw')!, canvas, ctx: canvas.getContext('2d')!, scale: 1, count: $(`n-${id}`), of: $(`of-${id}`), title: $(`title-${id}`), doses: $(`doses-${id}`) };
  });
  let ink = { ill: '', floor: '', line: '' };
  const colours = () => { const c = getComputedStyle(els.schools); ink = { ill: c.getPropertyValue('--alert'), floor: c.getPropertyValue('--ms-floor'), line: c.getPropertyValue('--ink') }; };

  /** Everything that stands still in one round. */
  function paint(id: Side, r: number) {
    const f = fields[id];
    const label = pictureText(pics[id], r, id === 'here' ? title() : 'WHO’s 95%', sets[id]);
    const svg = f.draw.querySelector('svg')!;
    if (svg.getAttribute('viewBox') !== `0 0 ${plan.w} ${plan.h}`) f.draw.innerHTML = fieldSVG(pics[id], r, plan, esc(label));
    else {
      const d = pathsOf(pics[id], r, plan);
      const guest = guestOf(r, plan);
      for (const s of Object.keys(d) as State[]) svg.querySelector(`[data-s="${s}"]`)!.setAttribute('d', d[s]);
      const g = svg.querySelector('[data-s="guest"]')!;
      g.setAttribute('d', guest.d);
      g.setAttribute('class', `k-${guest.state}`);
      svg.setAttribute('aria-label', label);
    }
    count(id, soFar(pics[id], r));
    // Another run has other children without protection, so this number belongs to the drawing and is written with it.
    put(f.of, underText(pics[id]));
  }
  const count = (id: Side, n: number) => put(fields[id].count, String(n));
  const guestShown = (yes: boolean) => SIDES.forEach((id) => fields[id].draw.querySelector('[data-s="guest"]')!.toggleAttribute('hidden', !yes));

  function fit() {
    plan = planOf(st.size, narrow.matches);
    els.schools.dataset.size = String(st.size);
    for (const id of SIDES) {
      const f = fields[id];
      const width = f.draw.clientWidth;
      const dots = Math.min(3, window.devicePixelRatio || 1);
      const [w, h] = [Math.round(width * dots), Math.round((width * plan.h) / plan.w * dots)];
      if (f.canvas.width !== w || f.canvas.height !== h) { f.canvas.width = w; f.canvas.height = h; }
      f.scale = w / plan.w;
    }
  }

  type Link = { from: [number, number]; to: [number, number]; bend: number };
  /** The children who fell ill in a round, and the line to each of them. */
  function cases(id: Side, r: number): Link[] {
    if (r < 1) return [];
    return pics[id].children.flatMap((c, i) => (c.caught === r ? [link(id, i)] : []));
  }
  const link = (id: Side, i: number): Link => { const by = pics[id].children[i].by; return { from: by < 0 ? plan.hall : plan.seats[by], to: plan.seats[i], bend: i % 2 ? 0.16 : -0.16 }; };
  /** A curve from the edge of one child to the edge of the next, as far as it has come (0 to 1). Returns where its tip is. */
  function curve(ctx: CanvasRenderingContext2D, l: Link, e: number): [number, number] {
    const [[x0, y0], [x1, y1]] = [l.from, l.to];
    const [cx, cy] = [(x0 + x1) / 2 - (y1 - y0) * l.bend, (y0 + y1) / 2 + (x1 - x0) * l.bend];
    /** The point that belongs to two places along the curve: its own points when they are equal, else the handle of the piece between them. */
    const at = (a: number, b: number): [number, number] => {
      const [p, q, r] = [(1 - a) * (1 - b), (1 - a) * b + a * (1 - b), a * b];
      return [p * x0 + q * cx + r * x1, p * y0 + q * cy + r * y1];
    };
    const gap = Math.min(0.4, 10 / Math.hypot(x1 - x0, y1 - y0));
    const to = gap + (1 - 2 * gap) * e;
    const tip = at(to, to);
    ctx.moveTo(...at(gap, gap));
    ctx.quadraticCurveTo(...at(gap, to), ...tip);
    return tip;
  }
  const ease = (x: number) => 1 - (1 - x) ** 3;
  function clear(id: Side) {
    const { ctx, canvas, scale } = fields[id];
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.lineCap = 'round';
    return ctx;
  }
  /** One child, larger or smaller than usual while it falls ill. */
  const gem = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number) => {
    ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath();
    ctx.moveTo(x + 2.6 * (r / ILL_REACH), y); ctx.arc(x, y, 2.6 * (r / ILL_REACH), 0, 7);
  };

  /** The lines of the round on screen, and the child the reader is looking at. */
  function rest(id: Side) {
    const ctx = clear(id);
    const now = cases(id, round);
    if (now.length) {
      ctx.strokeStyle = ink.ill; ctx.globalAlpha = 0.45; ctx.lineWidth = 1.3;
      ctx.beginPath(); now.forEach((l) => curve(ctx, l, 1)); ctx.stroke();
      // Lines on their way to other children pass behind those who have just fallen ill.
      ctx.globalAlpha = 1; ctx.fillStyle = ink.floor;
      ctx.beginPath(); now.forEach(({ to: [x, y] }) => { ctx.moveTo(x + 8, y); ctx.arc(x, y, 8, 0, 7); }); ctx.fill();
      ctx.fillStyle = ink.ill;
      ctx.beginPath(); now.forEach(({ to: [x, y] }) => gem(ctx, x, y, ILL_REACH)); ctx.fill('evenodd');
    }
    ctx.globalAlpha = 1;
    if (on < 0) return;
    const kids = pics[id].children;
    const c = kids[on];
    ctx.strokeStyle = ink.line;
    if (c.caught > 0 && round >= c.caught) {
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      curve(ctx, link(id, on), 1);
      kids.forEach((k, i) => { if (k.by === on && k.caught <= round) curve(ctx, link(id, i), 1); });
      ctx.stroke();
    }
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(plan.seats[on][0], plan.seats[on][1], 13, 0, 7); ctx.stroke();
  }

  // ------------------------------------------------------------------ Playing a round

  let frame = 0;
  let playing = false;
  /** How a round is spread over time: many children fall ill one after another, not all at once. */
  const spreadOf = (n: number) => (n < 2 ? 0 : Math.min(460, 60 + 16 * n));
  function move(r: number) {
    // The words of a round come with it, so there is time to read them. The answer waits for the end.
    if (r < last) {
      els.day.textContent = `Day ${dayOf(r)}`;
      els.story.textContent = roundText(r, pics.here, pics.there, title());
    }
    if (r === 0) guestShown(false);
    const now = both((id) => cases(id, r));
    const wait = both((id) => spreadOf(now[id].length));
    const most = Math.max(now.here.length, now.there.length);
    // Later rounds go a little faster: by then the reader knows what is happening.
    const pace = Math.max(0.55, 1 - 0.07 * Math.max(0, r - 3));
    const long = (r === 0 ? WALK + 200 : most ? Math.max(wait.here, wait.there) + LINK + POP + REST : 500) * pace;
    const before = both((id) => soFar(pics[id], r - 1));
    const begin = performance.now();
    const tick = (time: number) => {
      const t = Math.max(0, time - begin) / pace;
      for (const id of SIDES) {
        if (r === 0) walk(id, t);
        else if (now[id].length) count(id, before[id] + fall(id, now[id], wait[id], t));
        else clear(id);
      }
      if (time - begin < long) frame = requestAnimationFrame(tick);
      else { frame = 0; settle(r); if (playing) { if (round < last) move(round + 1); else { playing = false; keys(); } } }
    };
    frame = requestAnimationFrame(tick);
  }
  /** The first child walks from the door to the middle of the school. */
  function walk(id: Side, t: number) {
    const ctx = clear(id);
    const e = Math.min(1, Math.max(0, t / WALK));
    const s = e * e * (3 - 2 * e);
    ctx.fillStyle = ink.ill;
    ctx.beginPath();
    gem(ctx, plan.door[0] + (plan.hall[0] - plan.door[0]) * s, plan.door[1] + (plan.hall[1] - plan.door[1]) * s - Math.abs(Math.sin(e * Math.PI * 4)) * 2, ILL_REACH);
    ctx.fill('evenodd');
  }
  /** Lines run out from the children who are ill, and each child they reach falls ill. Returns how many have fallen ill so far. */
  function fall(id: Side, now: Link[], wait: number, t: number): number {
    const ctx = clear(id);
    const at = (i: number) => t - (now.length > 1 ? (i / (now.length - 1)) * wait : 0);
    let ill = 0;
    const tips: [number, number][] = [];
    ctx.strokeStyle = ink.ill; ctx.lineWidth = 1.7; ctx.globalAlpha = 0.7;
    ctx.beginPath();
    now.forEach((l, i) => { const s = at(i); if (s <= 0) return; const tip = curve(ctx, l, ease(Math.min(1, s / LINK))); if (s < LINK) tips.push(tip); else ill++; });
    ctx.stroke();
    ctx.globalAlpha = 1; ctx.fillStyle = ink.floor;
    ctx.beginPath();
    now.forEach(({ to: [x, y] }, i) => { if (at(i) >= LINK) { ctx.moveTo(x + 9.6, y); ctx.arc(x, y, 9.6, 0, 7); } });
    ctx.fill();
    ctx.fillStyle = ink.ill;
    ctx.beginPath();
    tips.forEach(([x, y]) => { ctx.moveTo(x + 2.4, y); ctx.arc(x, y, 2.4, 0, 7); });
    ctx.fill();
    ctx.beginPath();
    now.forEach(({ to: [x, y] }, i) => { const p = Math.min(1, (at(i) - LINK) / POP); if (p >= 0) gem(ctx, x, y, ILL_REACH * (p < 1 ? ease(p) * (1 + 0.45 * Math.sin(p * Math.PI)) : 1)); });
    ctx.fill('evenodd');
    if (now.length <= 60) now.forEach(({ to: [x, y] }, i) => {
      const p = (at(i) - LINK) / 520;
      if (p <= 0 || p >= 1) return;
      ctx.globalAlpha = 0.55 * (1 - p); ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(x, y, 10 + 13 * ease(p), 0, 7); ctx.stroke();
    });
    ctx.globalAlpha = 1;
    return ill;
  }

  /** Shows a round at rest, with its words. The bars follow, unless the schools are about to be counted anew. */
  function settle(r: number, aloud = true, counted = true) {
    round = Math.max(-1, Math.min(last, r));
    guestShown(true);
    for (const id of SIDES) { paint(id, round); rest(id); }
    words();
    keys();
    if (tipOpen()) say(false);
    if (round >= last) {
      watched = true;
      // A slider on the move writes the address itself, once it rests. Browsers allow only so many changes.
      if (!later && !making) mark();
      if (counted) soon();
    }
    if (aloud) els.live.textContent = `${els.day.textContent}. ${els.story.textContent}`;
  }
  function halt() {
    cancelAnimationFrame(frame);
    const was = frame > 0;
    frame = 0;
    playing = false;
    return was;
  }
  /** The big button, and which of the small ones can do something. */
  function keys() {
    const over = round >= last;
    const [name, icon] = playing ? ['Pause', ICON.pause] : over ? ['Run again', ICON.again] : still.matches && round >= 0 ? ['Next round', ICON.next] : ['Play', ICON.play];
    const label = els.play.querySelector('span')!;
    if (label.textContent !== name) { label.textContent = name; els.play.querySelector('path')!.setAttribute('d', icon); }
    const off = (b: HTMLButtonElement, no: boolean) => (no ? b.setAttribute('aria-disabled', 'true') : b.removeAttribute('aria-disabled'));
    off(els.first, round < 0 && !playing); off(els.prev, round < 0 && !playing); off(els.next, over); off(els.last, over);
  }

  /** Brings the schools and the words under them into view, if the reader has scrolled past them. */
  function bring(always = false) {
    const box = (narrow.matches ? els.stage : els.schools).getBoundingClientRect();
    const bar = document.querySelector<HTMLElement>('.subnav');
    const css = bar && getComputedStyle(bar);
    // Where the tabs will be once they have stuck to the top, not where they are now.
    const edge = bar && css?.position === 'sticky' ? parseFloat(css.top) + bar.offsetHeight : 0;
    if (!always && box.top >= edge - 2 && els.answer.getBoundingClientRect().bottom <= innerHeight) return;
    if (!always && box.top >= edge - 2 && box.top <= edge + 24) return;
    scrollBy({ top: box.top - edge - 10, behavior: still.matches ? 'auto' : 'smooth' });
  }
  function play() {
    bring();
    if (still.matches) return settle(round + 1);
    playing = true;
    keys();
    move(round + 1);
  }
  function draw(run: number, how: How, from: number) {
    halt();
    step(() => {
      st.run = run;
      st.how = how;
      watched = false;
      seat();
      settle(from, false);
      if (roundsBox.open) roundsTable();
    });
    if (from < 0) soon();
  }

  els.play.addEventListener('click', () => {
    if (playing) { halt(); return settle(round + 1); }
    if (round < last) return play();
    let run = st.run;
    while (run === st.run) run = 1 + Math.floor(Math.random() * RUNS);
    draw(run, 'drawn', -1);
    if (still.matches) settle(0); else play();
  });
  els.first.addEventListener('click', () => { halt(); settle(-1); });
  els.prev.addEventListener('click', () => settle(halt() ? round : round - 1));
  els.next.addEventListener('click', () => {
    if (halt()) return settle(round + 1);
    if (round >= last) return;
    bring();
    if (still.matches) settle(round + 1); else move(round + 1);
  });
  els.last.addEventListener('click', () => { if (round >= last) return; halt(); bring(); settle(last); });

  // ------------------------------------------------------------------ Words and controls

  /** The words that change with every round, and the answer at the end. */
  function words() {
    const over = round >= last;
    els.day.textContent = `Day ${dayOf(Math.max(0, round))}${over ? ': over' : ''}`;
    els.answer.classList.toggle('over', over);
    if (!over) { els.story.textContent = roundText(round, pics.here, pics.there, title()); return runLine(); }
    const o = have(st);
    const a = answerText(pics.here.total, pics.there.total, o?.here ?? null, st.size, st, place(), source(), bare);
    els.story.innerHTML = `<b>${esc(a.run)}</b> ${esc(a.half)} ${esc(a.other)}`;
    runLine();
  }
  function runLine() {
    const o = have(st);
    els.run.textContent = `Simulated. ${runName(st.run, st.how === 'middle' && o && o.here.middle !== pics.here.total ? 'given' : st.how)}. ${ownValues(st)}`.trim();
  }
  const press = (size: Size) => els.size.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.size === String(size))));
  /** The name and the doses over the first school. A narrow school has shorter ones. */
  function names() {
    const p = place();
    const slim = narrowNames(p, source(), st);
    put(fields.here.title, narrow.matches ? slim.title : title());
    put(fields.here.doses, narrow.matches ? slim.doses : dosesOf(st, p));
  }
  /** Names, sentences and sliders: everything that follows from the setting and not from the round. */
  function settings() {
    const p = place();
    const src = source();
    const says = coverageText(p, st.d1, st.d2, cfg.years, st.camp);
    put(els.main, says.main);
    put(els.note, says.note);
    if (els.country.value !== st.iso) els.country.value = st.iso;
    names();
    put(fields.there.doses, dosesText(Math.max(95, st.d1), 95));
    for (const id of SIDES) {
      fields[id].el.setAttribute('aria-label', `${id === 'here' ? title() : 'WHO’s 95%'}: look at one child at a time with the arrow keys`);
    }
    for (const k of ['d1', 'd2'] as const) { els[k].value = String(st[k]); els[k].setAttribute('aria-valuetext', `${st[k]}%`); put($(`out-${k}`), `${st[k]}%`); }
    els.camp.value = String(st.camp);
    els.camp.setAttribute('aria-valuetext', st.camp ? `${st.camp} in 100 children` : 'no campaign');
    put($('out-camp'), `${st.camp}%`);
    put(els.assume, st.camp ? CAMPAIGN_LINE : usualLine);
    put(els.left, leftOver(st.d1, st));
    const chips = presets(p, cfg.years);
    const want = chips.map((c) => `${c.id}:${c.label}`).join();
    if (els.ready.dataset.want !== want) {
      els.ready.dataset.want = want;
      els.ready.innerHTML = chips.map((c) => `<button type="button" data-ready="${c.id}">${esc(c.label)}</button>`).join('');
    }
    els.ready.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.ready === src)));
    press(st.size);
    const range = { r0: SOURCES.spread, v1: SOURCES.oneDose, v2: SOURCES.twoDoses };
    for (const k of ['r0', 'v1', 'v2'] as const) {
      const by = k === 'r0' ? 1 : 100;
      const v = st[k];
      $<HTMLInputElement>(k).value = String(v ?? Math.round(range[k].middle * by));
      const said = v == null ? `${Math.round(range[k].low * by)} to ${Math.round(range[k].high * by)}` : String(v);
      $(k).setAttribute('aria-valuetext', said);
      put($(`out-${k}`), said);
      $(k).closest('.ms-slide')!.classList.toggle('fixed', v != null);
    }
    const n = [st.r0, st.v1, st.v2].filter((v) => v != null).length;
    els.free.hidden = !n;
    els.french.setAttribute('aria-pressed', String(st.v2 === FRENCH && st.v1 == null));
    if (!n) put(els.effect, '');
    put(els.fixed, n ? `${n === 3 ? 'All three are' : n === 2 ? 'Two of the three are' : 'One of the three is'} fixed by you for every run.` : 'Each run draws its own value from these published ranges. Move a slider to fix one for every run.');
    const own = p ? { fig: `?i=mcv1&c=${st.iso}`, goal: `?c=${st.iso.toLowerCase()}&m=mcv1`, figText: `Measles vaccine coverage in ${placeName(p)}, year by year`, goalText: `Where measles vaccination in ${placeName(p)} is heading by 2030` }
      : { fig: '?i=mcv1', goal: '?m=mcv1', figText: 'Measles vaccine coverage by country, year by year', goalText: 'Where measles vaccination is heading by 2030, by country' };
    // These links stand near the foot of the page, outside the simulation. The reader's own coverage has no profile to show.
    const links = [['to-figures', cfg.explorer + own.fig, own.figText], ['to-goal', cfg.outlook + own.goal, own.goalText], ['to-country', p ? `${cfg.profiles}${st.iso.toLowerCase()}/` : '', p ? `The public health profile of ${placeName(p)}` : '']];
    for (const [n, href, text] of links) {
      const a = document.querySelector<HTMLAnchorElement>(`[data-s="${n}"]`)!;
      a.parentElement!.hidden = !href;
      if (href && a.getAttribute('href') !== href) a.href = href;
      if (href) put(a, text);
    }
  }
  /**
   * After any change of the setting. The run on screen keeps its number, so the same children meet the new coverage with
   * the same luck, and a run that was over stays over. Two new schools are drawn in a task of their own (gently), because
   * 400 children take a slow phone a moment.
   */
  function change(to: Partial<Setting>, from?: number, gently = false) {
    const over = round >= last;
    halt();
    if (from === -1) watched = false;
    st = { ...st, ...to };
    seat();
    if (!plan || to.size) fit();
    settings();
    const show = () => {
      settle(from ?? (over ? last : Math.min(round, last)), false, false);
      if (roundsBox.open) roundsTable();
      tally();
    };
    if (gently) setTimeout(show);
    else show();
  }

  els.country.addEventListener('change', () => {
    const iso = els.country.value;
    const p = places.get(iso);
    if (p) keepMine(iso);
    step(() => change(p ? { iso, d1: p.d1, d2: p.d2, run: usualRun(iso, st.size), how: 'middle' } : { iso: '' }, -1));
    if (!p) {
      // The sliders are what comes next, so they should be on the screen.
      const below = els.d2.getBoundingClientRect().bottom + 16 - innerHeight;
      if (below > 0) scrollBy({ top: below, behavior: still.matches ? 'auto' : 'smooth' });
    }
    els.live.textContent = `${els.main.textContent} ${els.note.textContent}`;
  });
  els.size.addEventListener('click', (e) => {
    const size = Number((e.target as Element).closest<HTMLElement>('[data-size]')?.dataset.size) as Size;
    if (!size || size === st.size) return;
    // The button answers at once. Two new schools of 400 children take a slow phone a moment longer.
    press(size);
    setTimeout(() => {
      step(() => change({ size, ...(source() === 'real' ? { run: usualRun(st.iso, size), how: 'middle' as How } : {}) }, -1));
      els.live.textContent = `A school of ${size} children.`;
    });
  });
  els.ready.addEventListener('click', (e) => {
    const id = (e.target as Element).closest<HTMLElement>('[data-ready]')?.dataset.ready;
    const to = presets(place(), cfg.years).find((c) => c.id === id);
    if (!to) return;
    step(() => change({ d1: to.d1, d2: to.d2 }));
    els.live.textContent = `${els.main.textContent}${round >= last ? ` ${els.story.textContent}` : ''}`;
  });
  /** A pair of sliders in which the second can never fall below, or rise above, the first. */
  const slide = (k: keyof Setting, pull: (v: number) => Partial<Setting>) => {
    const el = $<HTMLInputElement>(k);
    el.addEventListener('input', () => { change(pull(Number(el.value))); keep(); });
    // The number is read out by the slider itself; the result follows once the slider rests.
    el.addEventListener('change', () => { els.live.textContent = round >= last ? els.story.textContent : els.main.textContent; });
  };
  slide('d1', (v) => ({ d1: v, d2: Math.min(st.d2, v) }));
  slide('d2', (v) => ({ d2: v, d1: Math.max(st.d1, v) }));
  slide('camp', (v) => ({ camp: v }));
  slide('r0', (v) => ({ r0: v }));
  slide('v1', (v) => ({ v1: v, v2: st.v2 == null ? null : Math.max(st.v2, v) }));
  slide('v2', (v) => ({ v2: v, v1: st.v1 == null ? null : Math.min(st.v1, v) }));
  els.free.addEventListener('click', () => { step(() => change({ r0: null, v1: null, v2: null })); $<HTMLInputElement>('r0').focus(); els.live.textContent = els.fixed.textContent; });
  /** The French vaccine is a value for two doses. One dose keeps its published range, and never protects more children than two. */
  els.french.addEventListener('click', () => {
    const off = els.french.getAttribute('aria-pressed') === 'true';
    step(() => change({ v1: null, v2: off ? null : FRENCH }));
    // What it does to a school at 95% is said once the schools have been counted.
    tell = !off;
    if (off) els.live.textContent = els.fixed.textContent;
  });
  let tell = false;
  // From the words beside the figures to the settings they speak of, with the settings open.
  document.querySelectorAll<HTMLAnchorElement>('a[href="#more-settings"]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    els.more.open = true;
    els.french.scrollIntoView({ block: 'center', behavior: still.matches ? 'auto' : 'smooth' });
    els.french.focus({ preventScroll: true });
  }));

  // ------------------------------------------------------------------ Looking at one child

  let on = -1;
  let pinned = false;
  const tipOpen = () => on >= 0 && !els.tip.hidden;
  function look(i: number, pin: boolean) {
    on = i;
    pinned = pin;
    if (!frame) SIDES.forEach(rest);
    say(pin);
  }
  function drop() {
    if (on < 0) return;
    on = -1;
    pinned = false;
    els.tip.hidden = true;
    if (!frame) SIDES.forEach(rest);
  }
  /** The story of the same child in both schools, each under its own school, where it hides no child and no line. */
  function say(aloud: boolean) {
    const line = (id: Side, loud = false) => childText(pics[id], on, round, loud);
    els.tip.innerHTML = `<p><b>${esc(title())}</b> ${esc(line('here'))}</p><p><b>WHO’s 95%</b> ${esc(line('there'))}</p>`;
    els.tip.hidden = false;
    if (aloud) els.live.textContent = `Child ${on + 1}. ${title()}: ${line('here', true)} With 95%: ${line('there', true)}`;
  }
  function childAt(id: Side, e: MouseEvent): number {
    const r = fields[id].draw.getBoundingClientRect();
    const k = r.width / plan.w;
    const [x, y] = [(e.clientX - r.left) / k, (e.clientY - r.top) / k];
    let best = -1;
    // A finger may miss by a little more on a small drawing.
    let far = Math.max(15, 15 / k) ** 2;
    plan.seats.forEach(([sx, sy], i) => { const d = (sx - x) ** 2 + (sy - y) ** 2; if (d < far) { far = d; best = i; } });
    return best;
  }
  for (const id of SIDES) {
    const { el } = fields[id];
    // A pointer that only passes over the schools leaves the counts alone while they are running.
    el.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch' || pinned || frame) return; const i = childAt(id, e); if (i < 0) drop(); else if (i !== on) look(i, false); });
    el.addEventListener('pointerleave', () => { if (!pinned) drop(); });
    el.addEventListener('click', (e) => { const i = childAt(id, e); if (i < 0 || (pinned && i === on)) drop(); else look(i, true); });
    el.addEventListener('keydown', (e) => {
      const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -plan.cols, ArrowDown: plan.cols }[e.key];
      if (!by && e.key !== 'Home' && e.key !== 'End') return;
      e.preventDefault();
      const n = plan.seats.length;
      const to = e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : on < 0 ? 0 : on + by!;
      if (to >= 0 && to < n) look(to, true);
    });
    // Stepping through the rounds keeps the child in sight. Going anywhere else lets go of it.
    el.addEventListener('blur', (e) => { if (!(e.relatedTarget as Element | null)?.closest('.ms-drive')) drop(); });
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') drop(); });
  document.addEventListener('pointerdown', (e) => { if (pinned && !(e.target as Element).closest('.ms-field, .ms-drive')) drop(); });

  // ------------------------------------------------------------------ 2,000 schools

  const kept = { here: new Map<string, Outcomes>(), who: new Map<string, Outcomes>(), curve: new Map<string, number[]>() };
  /** `plain`: the curve without the campaign. `usual`: the school at 95% with the published ranges, to compare the reader's own values with. */
  const keysOf = (s: Setting) => {
    const base = `${s.size} ${s.r0} ${s.v1} ${s.v2} `;
    const first = Math.max(95, s.d1);
    return { here: `${base}${s.d1} ${s.d2} ${s.camp}`, who: base + first, usual: `${s.size} null null null ${first}`, curve: `${base}${s.d1} ${s.camp}`, plain: `${base}${s.d1} 0` };
  };
  /** Keeps the newest 60 of each. One that is used again counts as new, so nothing a setting needs is thrown away while it is being counted. */
  const hold = <T,>(m: Map<string, T>, k: string, v: T) => { m.delete(k); m.set(k, v); if (m.size > 60) m.delete(m.keys().next().value!); };
  interface Counted extends Study { usual: Outcomes }
  function have(s: Setting): Counted | null {
    const k = keysOf(s);
    const [here, who, usual, line, plain] = [kept.here.get(k.here), kept.who.get(k.who), kept.who.get(k.usual), kept.curve.get(k.curve), kept.curve.get(k.plain)];
    return here && who && usual && line && plain ? { here, who, usual, curve: line, plain } : null;
  }
  /** Counts what is still missing for a setting, and stops after every school. */
  function* count2000(s: Setting): Generator<number, void> {
    const k = keysOf(s);
    const setup = setupOf(s);
    const o = yield* study(setup, { who: !kept.who.has(k.who), curve: !kept.curve.has(k.curve), plain: s.camp > 0 && !kept.curve.has(k.plain) });
    const usual = kept.who.get(k.usual) ?? (k.usual === k.who ? null : (yield* study({ ...atWho(setup), spread: null, works1: null, works2: null })).here);
    const line = kept.curve.get(k.curve) ?? o.curve;
    hold(kept.here, k.here, o.here);
    hold(kept.who, k.who, kept.who.get(k.who) ?? o.who);
    if (usual) hold(kept.who, k.usual, usual);
    hold(kept.curve, k.plain, kept.curve.get(k.plain) ?? (s.camp ? o.plain : line));
    hold(kept.curve, k.curve, line);
  }
  /** What the bars and the curve show now, which is a moment behind a fast finger. */
  let shown: { s: Setting; o: Counted; title: string } | null = null;
  let busy = false;
  /** Counts the schools for the setting on screen, a few milliseconds at a time. A newer setting waits for the count in hand. */
  function tally() {
    if (busy) return;
    const s = { ...st };
    const o = have(s);
    if (o) return report(s, o, true);
    busy = true;
    const work = count2000(s);
    const slice = () => {
      const until = performance.now() + SLICE;
      do {
        if (!work.next().done) continue;
        busy = false;
        report(s, have(s)!);
        if (keysOf(st).here !== keysOf(s).here) setTimeout(tally);
        return;
      } while (performance.now() < until);
      setTimeout(slice);
    };
    setTimeout(slice);
  }
  /** The bars first, then the curve and the tables, with room for a touch between the two. A setting counted before (`known`)
   *  is reported within the tap itself, where the schools are drawn as well: its bars wait for a turn of their own. */
  function report(s: Setting, o: Counted, known = false) {
    const p = places.get(s.iso) ?? null;
    const src = sourceOf(p, s.d1, s.d2, cfg.years);
    shown = { s, o, title: titleOf(p, src, s.camp) };
    if (keysOf(st).here === keysOf(s).here) { if (round >= last) words(); else runLine(); }
    if (known) soon(); else runs();
    clearTimeout(then);
    then = window.setTimeout(() => {
      chart.update(specOf(o, s));
      put(els.curveSays, curveText(o.here, o.who, s.size, s, p, src, s.camp ? o.plain[s.d2] : null));
      put(els.curveNote, curveNote(s.d1, s.camp));
      if (ownValues(st)) put(els.effect, at95Text(o.who, o.usual, s.size));
      if (tell && keysOf(st).here === keysOf(s).here) { tell = false; els.live.textContent = els.effect.textContent; }
      tables();
    });
  }
  let then = 0;

  const bars = both((id) => $(`bars-${id}`));
  let wide = Math.round(bars.here.clientWidth);
  /** The counts, the names and the width the bars were last drawn for. */
  let drawn = '';
  let due = 0;
  const soon = () => { due ||= window.setTimeout(runs); };
  /** Both rows of bars, on one scale. The run on screen is marked once it is over. */
  function runs() {
    clearTimeout(due);
    due = 0;
    if (!shown || !wide) return;
    const { s, o } = shown;
    const width = Math.max(260, wide);
    const seen = watched && s.size === st.size;
    const total = both((id) => (seen ? pics[id].total : null));
    const now = `${keysOf(s).here} ${shown.title} ${width}`;
    if (now !== drawn) {
      drawn = now;
      const pair = { here: o.here, there: o.who };
      const top = Math.max(tallest(o.here, s.size), tallest(o.who, s.size));
      for (const id of SIDES) {
        const focus = bars[id].contains(document.activeElement) ? (document.activeElement as SVGElement).dataset.k : undefined;
        const name = id === 'here' ? shown.title : 'WHO’s 95%';
        bars[id].innerHTML = barsSVG(pair[id], s.size, width, top, total[id], `Simulated: children who caught measles, ${esc(name)}`);
        if (focus != null) bars[id].querySelector<SVGElement>(`[data-k="${focus}"]`)?.focus({ preventScroll: true });
        const values = $(`facts-${id}`).querySelectorAll('dd');
        facts(pair[id]).forEach((x, i) => put(values[i], x.value));
        put($(`row-${id}`), name);
        put($(`rowdoses-${id}`), id === 'here' ? dosesOf(s, places.get(s.iso) ?? null) : dosesText(Math.max(95, s.d1), 95));
      }
      put(els.axis, `Children who caught measles, of ${s.size}`);
    } else for (const id of SIDES) {
      const n = total[id];
      bars[id].querySelector('[data-s="marks"]')!.innerHTML = markSVG(n, s.size, width);
      const k = n == null ? '' : String(groupOf(n, s.size));
      bars[id].querySelectorAll<SVGElement>('.ms-bar').forEach((b) => b.classList.toggle('on', b.dataset.b === k));
    }
    if (!seen) put(els.picked, 'Play a run above and it is marked here.');
    else els.picked.innerHTML = `${esc(markedText(st.run, pics.here.total, pics.there.total, st, place(), source()))} <button type="button" class="linkish">Watch this run</button>`;
  }
  els.picked.addEventListener('click', (e) => {
    if (!(e.target as Element).closest('button')) return;
    halt();
    settle(-1, false);
    bring(true);
    els.play.focus({ preventScroll: true });
    if (!still.matches) play();
  });
  /** Shows one of the runs behind a bar. Pressing the bar again shows another of them. */
  function pickFrom(id: Side, k: number) {
    if (!shown) return;
    const [a, b] = groups(shown.s.size)[k];
    const totals = (id === 'here' ? shown.o.here : shown.o.who).totals;
    const those = totals.flatMap((t, i) => (t >= a && t <= b ? [i + 1] : []));
    const others = those.filter((r) => r !== st.run);
    if (!those.length) return;
    const run = (others.length ? others : those)[Math.floor(Math.random() * (others.length || those.length))];
    // Drawing both schools is a task of its own, so the tap itself never waits on a slow phone.
    setTimeout(() => {
      draw(run, 'picked', Infinity);
      els.live.textContent = `${runName(st.run, 'picked')}. ${els.story.textContent}`;
    });
  }
  for (const id of SIDES) {
    bars[id].addEventListener('click', (e) => { const k = (e.target as Element).closest<SVGElement>('[data-k]')?.dataset.k; if (k) pickFrom(id, Number(k)); });
    bars[id].addEventListener('keydown', (e) => {
      const at = (e.target as Element).closest<SVGElement>('[data-k]');
      if (!at) return;
      const k = Number(at.dataset.k);
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); return pickFrom(id, k); }
      const to = { ArrowLeft: k - 1, ArrowRight: k + 1, Home: 0, End: 20 }[e.key];
      if (to == null) return;
      e.preventDefault();
      const next = bars[id].querySelector<SVGElement>(`[data-k="${Math.min(20, Math.max(0, to))}"]`)!;
      at.setAttribute('tabindex', '-1');
      next.setAttribute('tabindex', '0');
      next.focus();
    });
  }

  // The curve: this coverage and WHO's 95% are two points on it.
  const beside = matchMedia('(min-width: 1100px)');
  const specOf = (o: Study, s: Setting) => curveSpec(o.curve, s.size, beside.matches ? [330, 330] : undefined, s.camp ? o.plain : undefined);
  const lc = $('curve').querySelector<HTMLElement>('.lc')!;
  lc.dataset.live = '1';
  const chart = mountChart(lc, JSON.parse(lc.dataset.spec!), (svg, width) => {
    if (!shown) return;
    const { s, o } = shown;
    const { sx, sy } = scales(specOf(o, s), width);
    // The two points are the same one at WHO's 95% without a campaign.
    const same = s.d2 === 95 && s.d1 >= 95 && !s.camp;
    const points = [{ x: 95, share: o.who.large, words: `At 95%: ${aboutPct(o.who.large)}` }, ...(same ? [] : [{ x: s.d2, share: o.here.large, words: `${s.camp ? 'With the campaign' : shown.title}: ${aboutPct(o.here.large)}` }])];
    const spots = placeWords(points, s.camp ? [o.curve, o.plain] : [o.curve], sx, sy);
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.innerHTML = points.map((p, i) => `<circle class="lc-dot lc-f1" cx="${sx(p.x).toFixed(1)}" cy="${sy(p.share * 100).toFixed(1)}" r="5.5"/><text class="lc-endlabel" x="${spots[i].x.toFixed(1)}" y="${spots[i].y.toFixed(1)}">${esc(p.words)}</text>`).join('');
    svg.appendChild(g);
  });

  // ------------------------------------------------------------------ The runs of this visit

  /** The last twelve finished runs, the newest first, so that a class can compare its own. They live in this page and are never stored. */
  const tried: { key: string; row: string }[] = [];
  function note() {
    const key = address().search;
    if (tried[0]?.key === key) return;
    const at = tried.findIndex((x) => x.key === key);
    if (at > 0) tried.splice(at, 1);
    const p = place();
    tried.unshift({ key, row: cells([[`${titleOf(p, source())}. ${dosesOf(st, p)}.`, ownValues(st)].join(' ').trim(), st.run, `${pics.here.total} of ${st.size}`]) });
    tried.length = Math.min(tried.length, 12);
    $('tried').hidden = tried.length < 2;
    $('tried-n').textContent = String(tried.length);
    $('tried-rows').innerHTML = tried.map((x) => x.row).join('');
  }

  // ------------------------------------------------------------------ The same numbers in tables

  const boxOf = (n: string) => $(n).closest('details')!;
  const [runsBox, curveBox, roundsBox] = [boxOf('runs-table'), boxOf('curve-table'), boxOf('rounds-table')];
  const cells = (v: (string | number)[]) => `<tr><th scope="row">${esc(String(v[0]))}</th>${v.slice(1).map((x) => `<td class="num">${x}</td>`).join('')}</tr>`;
  function tables() {
    if (!shown) return;
    const { s, o } = shown;
    if (runsBox.open) {
      const [a, b] = [groupCounts(o.here, s.size), groupCounts(o.who, s.size)];
      $('runs-table').querySelectorAll('th')[1].textContent = shown.title;
      $('runs-table').querySelector('tbody')!.innerHTML = groups(s.size).map((g, k) => cells([groupName(g), a[k], b[k]])).join('');
    }
    if (curveBox.open) {
      $('curve-table').querySelectorAll('th')[1].textContent = s.camp ? 'Large outbreaks in 100 runs, without a campaign' : 'Large outbreaks in 100 runs';
      $('curve-table').querySelectorAll('th')[2].hidden = !s.camp;
      $('curve-table').querySelector('tbody')!.innerHTML = o.plain.flatMap((v, x) => (x % 5 ? [] : [cells([`${x}%`, Math.round(v * 100), ...(s.camp ? [Math.round(o.curve[x] * 100)] : [])])])).join('');
    }
  }
  function roundsTable() {
    const t = $('rounds-table');
    t.querySelectorAll('th')[1].textContent = `${title()}: new`;
    const n = (id: Side, r: number) => (r ? pics[id].generations[r] ?? 0 : 0);
    t.querySelector('tbody')!.innerHTML = Array.from({ length: last + 1 }, (_, r) => cells([dayOf(r), n('here', r), soFar(pics.here, r), n('there', r), soFar(pics.there, r)])).join('');
  }
  for (const b of [runsBox, curveBox]) b.addEventListener('toggle', tables);
  roundsBox.addEventListener('toggle', () => { if (roundsBox.open) roundsTable(); });

  // ------------------------------------------------------------------ Sharing

  shareButton(els.share, () => {
    const p = place();
    const like = `${p && source() === 'real' ? `with ${placeOwn(p)} vaccine coverage` : 'with this vaccine coverage'}${st.camp ? ' and a campaign' : ''}`;
    return `One child with measles walks into a school of ${st.size}, ${like}. How many others catch it? A simulation by the Africa Public Health Task Force.`;
  }, () => { clearTimeout(later); history.replaceState(memo(), '', address().href); });

  // ------------------------------------------------------------------ Start

  // On a phone the schools stay under the header while the sliders move below them. Only then do they lie over the buttons.
  let pin = 0;
  addEventListener('scroll', () => {
    pin ||= requestAnimationFrame(() => {
      pin = 0;
      const c = getComputedStyle(els.schools);
      els.schools.classList.toggle('stuck', c.position === 'sticky' && els.schools.getBoundingClientRect().top <= parseFloat(c.top) + 1);
    });
  }, { passive: true });
  addEventListener('popstate', (e) => {
    const m = (e.state as { ms?: { how: How; over: boolean } } | null)?.ms;
    const next = read();
    // A link to another part of this page comes past here too. It changes no setting, so the run stays as it is.
    if (!m && (['iso', 'd1', 'd2', 'camp', 'size', 'run', 'r0', 'v1', 'v2'] as const).every((k) => next[k] === st[k])) return mark();
    if (m) next.how = m.how;
    change(next, m?.over ? Infinity : -1);
    els.live.textContent = `${title()}, ${st.size} children. ${dosesOf(st, place())}. ${els.day.textContent}. ${els.story.textContent}`;
  });
  still.addEventListener('change', keys);
  let broad = 0;
  new ResizeObserver(() => {
    const w = els.schools.clientWidth;
    if (w === broad) return;
    broad = w;
    fit();
    names();
    if (!frame) for (const id of SIDES) { paint(id, round); rest(id); }
  }).observe(els.schools);
  new ResizeObserver(() => { const w = Math.round(bars.here.clientWidth); if (w && Math.abs(w - wide) > 4) { wide = w; soon(); } }).observe(bars.here);
  new MutationObserver(() => { colours(); if (!frame) SIDES.forEach(rest); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  colours();
  const before = (history.state as { ms?: { how: How; over: boolean } } | null)?.ms;
  change(before ? { how: before.how } : {}, before?.over ? Infinity : -1, true);
  // The page takes its buttons away if this line is never reached.
  root.dataset.on = '1';
}
