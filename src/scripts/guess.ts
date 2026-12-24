/** Draw your guess: drawing on the chart, marking the drawing, and moving between questions. */
import { mountChart } from './charts';
import { scales, type ChartSpec } from '../lib/linechart';
import { questions, blank, put, straight, finished, mark, figure, official, explain, challenge, score as tally, type Round, type Mark } from '../lib/guess';
import { capital } from '../lib/format';
import { keepMine, mine } from './mine';
import { shareButton } from './share';
import { asksFor } from '../lib/match';

const NS = 'http://www.w3.org/2000/svg';
const still = matchMedia('(prefers-reduced-motion: reduce)');

function start(root: HTMLElement) {
  const $ = <T extends Element = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const chartEl = $('[data-g-chart]');
  const plot = chartEl.querySelector<HTMLElement>('.lc-plot')!;
  const say = $('[data-g-say]'), ask = $('[data-g-ask]');
  const slider = $<HTMLInputElement>('[data-g-end]');
  const [show, again, more] = [$<HTMLButtonElement>('[data-g-show]'), $<HTMLButtonElement>('[data-g-again]'), $<HTMLAnchorElement>('[data-g-more]')];
  const next = root.querySelector<HTMLButtonElement>('[data-g-next]'), friend = root.querySelector<HTMLButtonElement>('[data-g-friend]');
  const single = root.dataset.single != null;
  let rounds: Round[] = JSON.parse($('[data-g-data]').textContent!);
  let who = root.dataset.who!;
  /** At first it is about the middle African country. Its line is a median that we work out, not a figure of WHO's. */
  const first = who, isMiddle = () => who === first, whose = () => (isMiddle() ? 'African median' : 'WHO');
  let at = 0;
  let drawn = blank(rounds[0]);
  let width = 0;
  let wide: ReturnType<typeof scales>;
  const marks = new Map<number, Mark>();
  const grab = $('[data-g-grab]');
  let pen = false;

  const r = () => rounds[at];
  const q = () => questions.find((x) => x.key === r().key)!;
  const fmt = (v: number) => figure(q(), v, r().d);
  const shown = () => root.dataset.phase === 'shown';

  const spec = (): ChartSpec => {
    const x = r();
    const base: ChartSpec = { x: x.years, series: [], xFmt: 'year', yMax: x.top, decimals: x.d, height: [250, single ? 350 : 320], yLabel: q().ask };
    // Both lines are named from the start, so that nothing moves when the answer appears.
    if (!shown()) return { ...base, series: [{ name: whose(), values: x.values.map((v, i) => (i < x.known ? v : null)), slot: 1 }, { name: 'Your guess', values: x.years.map(() => null), slot: 2, dashed: true }], ahead: { x: x.years[x.known - 1], label: 'Draw here' } };
    return {
      ...base,
      bands: x.lo ? [{ name: `WHO’s ${x.level}% range`, lo: x.lo, hi: x.hi!, slot: 1 }] : undefined,
      series: [
        { name: whose(), values: x.values, slot: 1, endLabel: official(q(), x.values.at(-1)!, x.d) },
        { name: 'Your guess', values: drawn, slot: 2, dashed: true, endLabel: fmt(drawn.at(-1)!) },
      ],
    };
  };
  const chart = mountChart(chartEl, spec(), (svg, w) => { width = w; decorate(svg); });

  /** The reader's line and its handle, on top of the chart. */
  function decorate(svg: SVGSVGElement) {
    if (shown()) return;
    wide = scales(spec(), width);
    const g = document.createElementNS(NS, 'g');
    g.innerHTML = '<path class="g-line"/><circle class="g-ring" r="9"/><circle class="g-hand" r="7"/><text class="g-tag"></text>';
    svg.append(g);
    line(svg);
  }
  function line(svg = plot.querySelector('svg')!) {
    const pts = drawn.flatMap((v, i) => (v == null ? [] : [[wide.sx(r().years[i]), wide.sy(v)] as const]));
    const [x, y] = pts.at(-1)!;
    svg.querySelector('.g-line')!.setAttribute('d', pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(''));
    for (const c of svg.querySelectorAll('.g-hand, .g-ring')) { c.setAttribute('cx', String(x)); c.setAttribute('cy', String(y)); }
    if (!pen) { grab.style.left = `${plot.offsetLeft + x}px`; grab.style.top = `${plot.offsetTop + y}px`; }
    const begun = pts.length > 1;
    svg.querySelector<SVGElement>('.g-ring')!.style.display = begun ? 'none' : '';
    const tag = svg.querySelector('.g-tag')!;
    const left = x > width * 0.75;
    tag.setAttribute('x', String(x + (left ? -12 : 12)));
    tag.setAttribute('y', String(Math.max(22, y - 12)));
    tag.setAttribute('text-anchor', left ? 'end' : 'start');
    tag.textContent = begun ? fmt(drawn.findLast((v) => v != null)!) : 'Start here';
    show.setAttribute('aria-disabled', String(!finished(drawn)));
  }

  // ---- Drawing. On a phone, sideways movement draws and up and down still scrolls the page,
  // except from the handle at the end of the line: from there every direction draws.
  const point = (e: PointerEvent) => {
    const box = plot.querySelector('svg')!.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * width;
    const py = ((e.clientY - box.top) / box.height) * wide.L.h;
    const n = r().years.length;
    const i = Math.round(wide.ix(px) - r().years[0]);
    if (i < r().known) return;
    drawn = put(drawn, Math.min(n - 1, i), wide.iy(py));
    line();
    if (finished(drawn)) { slider.value = String(drawn.at(-1)); ready(); }
  };
  const area = $('[data-g-area]');
  area.addEventListener('pointerdown', (e) => { if (shown() || e.button) return; pen = true; area.setPointerCapture(e.pointerId); point(e); });
  area.addEventListener('pointermove', (e) => { if (pen) point(e); });
  /** Has the reader drawn anything yet? Part of a line is not a guess: it has to reach the last year. */
  const begun = () => drawn.some((v, i) => i >= r().known && v != null);
  const goOn = () => { say.innerHTML = `Keep going: <b>draw as far as ${r().years.at(-1)}</b>.`; };
  for (const t of ['pointerup', 'pointercancel']) area.addEventListener(t, () => {
    if (!pen) return;
    pen = false;
    line();
    if (!finished(drawn) && begun()) goOn();
  });
  slider.addEventListener('input', () => { say.ariaLive = 'off'; drawn = straight(r(), Number(slider.value)); slider.setAttribute('aria-valuetext', fmt(Number(slider.value))); line(); ready(); });
  const ready = () => { const t = `Your guess for ${r().years.at(-1)}: ${fmt(drawn.at(-1)!)}. Change it, or see what happened.`; if (say.textContent !== t) say.textContent = t; };

  // ---- The answer
  function reveal() {
    say.ariaLive = 'polite';
    const m = mark(q(), r(), drawn);
    marks.set(at, m);
    root.dataset.phase = 'shown';
    chart.update(spec());
    const path = plot.querySelector<SVGPathElement>('.lc-line.lc-s1');
    if (path && !still.matches) {
      const len = path.getTotalLength();
      path.style.strokeDasharray = String(len);
      path.animate([{ strokeDashoffset: len * (1 - r().known / r().years.length) }, { strokeDashoffset: 0 }], { duration: 1300, easing: 'ease-out' }).onfinish = () => { path.style.strokeDasharray = ''; };
    }
    const x = r();
    const head = m.inRange ? 'Inside WHO’s own range.' : m.close ? 'Very close.' : `Things went ${m.went} than you drew.`;
    say.innerHTML = `<b class="g-big"></b><span></span>`;
    say.querySelector('b')!.textContent = head;
    // The score stands above the chart. After the last question it is in the answer too, where the reader is looking.
    const end = !single && (at === rounds.length - 1 || marks.size === rounds.length);
    say.querySelector('span')!.textContent = explain(q(), x, m, !single, isMiddle()) + (end ? ` ${tally([...marks.values()])}` : '');
    dare = challenge(q(), m, who, end ? [...marks.values()] : undefined);
    // One answer: the link leads to that question. The whole score: it leads to the first one. The country is always in the
    // link, because the friend's browser may remember another one.
    if (friend) { friend.hidden = false; friend.dataset.to = `?c=${now || MIDDLE}${end && marks.size > 2 ? '' : `&q=${x.key}`}`; }
    show.hidden = true;
    again.hidden = false;
    more.hidden = false;
    if (next) { next.hidden = false; next.textContent = at < rounds.length - 1 ? 'Next question' : 'Start again'; more.href = `${root.dataset.base}watch/explorer/?i=${x.key}`; }
    paintDots();
    (next ?? more).focus({ preventScroll: true });
  }
  // Before anything is drawn the button looks unready, but it still answers.
  show.addEventListener('click', () => {
    if (finished(drawn)) return reveal();
    say.ariaLive = 'polite';
    if (begun()) goOn(); else say.textContent = 'Draw your line first, or use the slider.';
  });

  function load(i: number) {
    at = i;
    drawn = blank(r());
    root.dataset.phase = 'draw';
    show.hidden = false;
    again.hidden = true;
    more.hidden = true;
    if (next) next.hidden = true;
    if (friend) friend.hidden = true;
    const x = r();
    ask.textContent = q().ask;
    $('[data-g-of]').textContent = `${capital(q().of)}, in ${who}`;
    $('[data-g-last]').textContent = String(x.years.at(-1));
    const step = root.querySelector('[data-g-step]');
    if (step) step.textContent = `Question ${at + 1} of ${rounds.length}`;
    slider.max = String(x.top);
    slider.step = String(x.top / 200);
    slider.value = String(x.values[x.known - 1]);
    slider.setAttribute('aria-valuetext', fmt(x.values[x.known - 1]!));
    say.ariaLive = 'polite';
    say.innerHTML = `The line stops in ${x.years[x.known - 1]}. <b>Start at its end and draw</b> what you think came next.`;
    chart.update(spec());
    paintDots();
    address();
  }
  /** Go to a question: it stands clear below the bars at the top, and the reader's place, on screen and by ear, is on it. */
  const go = (i: number) => { load(i); root.scrollIntoView({ block: 'start' }); ask.focus({ preventScroll: true }); };
  again.addEventListener('click', () => go(at));
  /** The words for a friend. The link leads to the question before its answer. */
  let dare = '';
  if (friend) { friend.hidden = false; shareButton(friend, () => dare); friend.hidden = true; }
  next?.addEventListener('click', () => { if (at === rounds.length - 1) marks.clear(); go((at + 1) % rounds.length); });

  // ---- The page around it: which country, which question, how many won
  const page = root.closest<HTMLElement>('[data-guess-page]');
  const dots = page?.querySelector<HTMLElement>('[data-g-dots]');
  const score = page?.querySelector<HTMLElement>('[data-g-score]');
  const place = page?.querySelector<HTMLSelectElement>('[data-g-place]');
  /** How the address writes the middle African country, so that a shared view is never swapped for the reader's own country. */
  const MIDDLE = 'middle';
  const middle = { who, rounds };
  /** The country on the page, and the one chosen last: an answer that comes too late is dropped. */
  let now = '', want = '';
  function paintDots() {
    if (!dots) return;
    const told = (m?: Mark) => (!m ? ['', '', ''] : m.better ? [' class="won"', ' You beat a flat line.', '✓'] : m.same ? [' class="same"', ' About the same as a flat line.', '='] : [' class="lost"', ' A flat line was closer.', '']);
    dots.innerHTML = rounds.map((x, i) => { const [cls, words, sign] = told(marks.get(i)); return `<li><button type="button" data-i="${i}"${i === at ? ' aria-current="step"' : ''}${cls} aria-label="Question ${i + 1}: ${questions.find((k) => k.key === x.key)!.ask}${words}">${sign || i + 1}</button></li>`; }).join('');
    if (score) score.textContent = tally([...marks.values()]);
  }
  function address() {
    if (!page) return;
    const url = new URL(location.href);
    url.searchParams.set('c', now || MIDDLE);
    url.searchParams.set('q', r().key);
    history.replaceState(null, '', url);
  }
  dots?.addEventListener('click', (e) => { const b = (e.target as Element).closest<HTMLElement>('[data-i]'); if (b) go(Number(b.dataset.i)); });
  async function choose(slug: string, key?: string) {
    want = slug;
    let to = middle;
    if (slug) {
      say.ariaLive = 'polite';
      say.textContent = 'Loading…';
      try {
        const res = await fetch(`${root.dataset.base}data/guess/${slug}.json`);
        if (!res.ok) throw new Error(String(res.status));
        const d = await res.json();
        to = { who: d.name, rounds: d.rounds };
      } catch {
        if (want !== slug) return;
        // The figures on the page are still those of the country before.
        want = now;
        if (place) place.value = now;
        say.textContent = 'That country’s figures did not load. Check your connection and choose it again.';
        return;
      }
      if (want !== slug) return;
    }
    now = slug;
    ({ who, rounds } = to);
    marks.clear();
    load(Math.max(0, rounds.findIndex((x) => x.key === key)));
  }
  place?.addEventListener('change', () => { keepMine(place.value); void choose(place.value, r().key); });
  if (page) {
    const p = new URLSearchParams(location.search);
    const listed = [...(place?.options ?? [])].filter((o) => o.value).map((o) => [o.value, o.text] as const);
    const slug = p.get('c')?.toLowerCase() === MIDDLE ? '' : asksFor(p, listed)[0] || (listed.find(([s]) => s === mine())?.[0] ?? '');
    const key = p.get('q') ?? undefined;
    if (slug && place) { place.value = slug; void choose(slug, key); }
    else if (key) load(Math.max(0, rounds.findIndex((x) => x.key === key)));
    else paintDots();
  }
}
document.querySelectorAll<HTMLElement>('[data-guess]:not([data-live])').forEach((el) => { el.dataset.live = '1'; start(el); });
