/**
 * The Model Lab in the browser. Sliders, ready-made settings, kept runs, the doubt and the picture of
 * every choice all change one thing, `v`, and everything on the page is drawn from it. The address
 * always says what is on screen: a slider rewrites it, and a choice adds a step that Back undoes.
 */
import { mountChart } from './charts';
import { shareButton } from './share';
import { sentenceOf } from '../lib/passon';
import { scales, fmtX } from '../lib/linechart';
import { models, defaults, fmtParam, groupsOf, groupSays, isOn } from '../models/registry';
import { fromQuery, toQuery, sameRun, keptRun, fullSpec, keyHTML, strong, readoutsHTML, compareHTML, numbersHTML, inTable, letterSpots, rangesHTML, settingsSay, gridHTML, gridTableHTML, gridSize, dotAt, onSquare, squareSays, inSquare, paramOf, LETTERS, type Kept } from '../lib/labview';
import { RUNS, doubtRuns, doubtSummary, emptyGrid, classOf, type DoubtResult } from '../lib/labruns';

const root = document.getElementById('lab');
if (root) init(root);

/** Works through a long job a few milliseconds at a time, so the page keeps answering. Returns a way to stop it. */
function slowly<T>(work: Generator<T>, each: (x: T) => void, done: () => void, wait = 0): () => void {
  let timer = window.setTimeout(function go() {
    const t = performance.now();
    do {
      const next = work.next();
      if (next.done) return done();
      each(next.value);
    } while (performance.now() - t < 8);
    timer = window.setTimeout(go, 0);
  }, wait);
  return () => clearTimeout(timer);
}

function init(root: HTMLElement) {
  const def = models[root.dataset.engine!];
  const $ = <T extends HTMLElement = HTMLElement>(n: string) => document.querySelector<T>(`[data-l="${n}"]`)!;
  const form = root.querySelector('form')!;
  const groups = groupsOf(def);
  const sliders = def.params.map((d) => ({ d, input: form.querySelector<HTMLInputElement>(`#p-${d.id}`)!, out: form.querySelector<HTMLOutputElement>(`output[for="p-${d.id}"]`)! }));
  const lc = root.querySelector<HTMLElement>('.lc')!;
  const plot = lc.querySelector<HTMLElement>('.lc-plot')!;

  let v = fromQuery(def, location.search);
  let kept: Kept[] = v.kept.map((p) => keptRun(def, p));
  let res = def.run(v.p);
  let band: DoubtResult | undefined;

  // ---------------------------------------------------------------- The chart

  /** The height comes from the style sheet, so the page keeps its shape while the script loads. */
  const spec = () => {
    const s = fullSpec(def, res, kept, band);
    const height = plot.clientHeight || 300;
    return { ...s, height, xLabel: height < 200 ? undefined : s.xLabel };
  };
  const chart = mountChart(lc, spec(), (svg, width) => {
    if (!kept.length) return;
    const lines = svg.querySelectorAll('.lc-line');
    letterSpots(spec(), kept.length, width).forEach(({ x, y }, i) => {
      lines[i]?.classList.add('lab-old');
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('class', 'lab-spot');
      g.innerHTML = `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9"/><text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle">${LETTERS[i]}</text>`;
      svg.insertBefore(g, svg.querySelector('.lc-cross'));
    });
  });

  // The arrow keys read the chart, as a pointer does. A chart that already takes the keyboard needs no help.
  if (plot.tabIndex < 0) keys();
  function keys() {
    let read = -1;
    plot.tabIndex = 0;
    plot.setAttribute('role', 'group');
    plot.setAttribute('aria-label', `Chart: ${def.chartTitle}. The left and right arrow keys read it.`);
    plot.addEventListener('keydown', (ev) => {
      const s = spec();
      const last = s.x.length - 1;
      const by = last > 150 ? 5 : 1;
      const to = { ArrowRight: read + by, ArrowLeft: read < 0 ? last : read - by, Home: 0, End: last }[ev.key];
      if (to == null) return;
      ev.preventDefault();
      read = Math.max(0, Math.min(last, to));
      const box = plot.querySelector('svg')!.getBoundingClientRect();
      const { sx, L } = scales(s, box.width);
      plot.dispatchEvent(new PointerEvent('pointermove', { clientX: box.left + (sx(s.x[read]) / L.w) * box.width, clientY: box.top }));
      say(`${s.xFmt === 'num' ? `Month ${s.x[read]}` : fmtX(s.x[read], s.xFmt)}: ${s.series.map((l) => `${l.name} ${l.values[read] == null ? 'none yet' : inTable(l.values[read]!, s.decimals)}`).join(', ')}`, 150);
    });
    plot.addEventListener('blur', () => { read = -1; plot.dispatchEvent(new PointerEvent('pointerleave')); });
  }

  // ---------------------------------------------------------------- Drawing everything

  let telling = 0;
  /** Tells a screen reader the result once the reader has stopped moving things. */
  function say(text: string, wait = 700) {
    clearTimeout(telling);
    telling = window.setTimeout(() => { $('live').textContent = text; }, wait);
  }

  /** While a slider moves, the words above it may take another line but never give one back, so the slider stays under the finger. */
  function settle(el: HTMLElement) {
    const tall = parseFloat(el.style.minHeight) || 0;
    if (el.offsetHeight > tall) el.style.minHeight = `${el.offsetHeight}px`;
  }

  function draw() {
    // The shading belongs to the settings before. doubt() draws it again where it is wanted.
    band = undefined;
    res = def.run(v.p);
    $('says').innerHTML = strong(res.say);
    settle($('says'));
    $('readouts').innerHTML = readoutsHTML(res.readouts);
    $('print').textContent = settingsSay(def, v.p);
    picture();
    for (const { d, input, out } of sliders) {
      const words = fmtParam(d, v.p[d.id]);
      input.value = String(v.p[d.id]);
      input.setAttribute('aria-valuetext', words);
      out.textContent = words;
    }
    for (const b of form.querySelectorAll<HTMLElement>('[data-set]')) b.setAttribute('aria-pressed', String(isOn(scenario(b), v.p)));
    for (const el of form.querySelectorAll<HTMLElement>('[data-says]')) {
      const words = groupSays(def, groups[Number(el.dataset.says)].group, v.p);
      el.textContent = `${words.charAt(0).toUpperCase()}${words.slice(1)}.`;
    }
    keeping();
    say(res.short);
  }
  function picture() {
    const s = spec();
    chart.update(s);
    $('key').innerHTML = keyHTML(res, kept, s.bands);
    if ($<HTMLDetailsElement>('numbers').open) numbers();
  }
  function numbers() {
    $('numbers').querySelector('.table-wrap')!.innerHTML = numbersHTML(spec());
  }
  $('numbers').addEventListener('toggle', numbers);

  const scenario = (b: HTMLElement) => {
    const [i, k] = b.dataset.set!.split('.').map(Number);
    return groups[i].items[k];
  };

  // ---------------------------------------------------------------- The address

  let writing = 0;
  const here = () => `${location.pathname}${toQuery(def, { ...v, kept: kept.map((k) => k.p) })}${location.hash}`;
  function flush() {
    if (writing) history.replaceState(null, '', here());
    clearTimeout(writing);
    writing = 0;
  }
  /** A real choice: a ready-made setting, a square, a kept run. Back undoes it. */
  function choose(change: () => void) {
    flush();
    change();
    if (here() !== location.pathname + location.search + location.hash) history.pushState(null, '', here());
    draw();
    follow();
  }
  /** What takes longer than a slider's next move: the 200 runs and the picture of every choice. */
  function follow() {
    doubt();
    grid?.follow();
  }
  addEventListener('popstate', () => {
    clearTimeout(writing);
    writing = 0;
    v = fromQuery(def, location.search);
    kept = v.kept.map((p) => keptRun(def, p));
    draw();
    follow();
  });

  // ---------------------------------------------------------------- Sliders and ready-made settings

  let frame = 0;
  function moved(id: string, value: number) {
    if (v.p[id] === value) return;
    v.p[id] = value;
    band = undefined;
    clearTimeout(writing);
    writing = window.setTimeout(flush, 300);
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      draw();
      follow();
    });
  }
  form.addEventListener('submit', (ev) => ev.preventDefault());
  form.addEventListener('input', (ev) => {
    const el = ev.target as HTMLInputElement;
    if (el.type === 'range') moved(el.name, Number(el.value));
  });
  form.addEventListener('click', (ev) => {
    const b = (ev.target as Element).closest<HTMLElement>('[data-set]');
    if (b) choose(() => Object.assign(v.p, scenario(b).values));
  });
  $('reset').addEventListener('click', () => choose(() => { v.p = defaults(def); }));

  // The − and + beside a slider on a touch screen. Holding one keeps going.
  let holding = 0;
  let held = false;
  const step = (b: HTMLElement) => {
    const d = paramOf(def, b.dataset.of!);
    const next = v.p[d.id] + Number(b.dataset.step) * d.step;
    moved(d.id, Math.min(d.max, Math.max(d.min, +next.toFixed(4))));
  };
  const letGo = () => { clearTimeout(holding); holding = 0; };
  for (const b of form.querySelectorAll<HTMLElement>('.ctl-step')) {
    b.addEventListener('pointerdown', () => {
      held = false;
      letGo();
      holding = window.setTimeout(function again() { held = true; step(b); holding = window.setTimeout(again, 70); }, 450);
    });
    for (const off of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(off, letGo);
    b.addEventListener('contextmenu', (ev) => ev.preventDefault());
    b.addEventListener('click', () => { if (!held) step(b); held = false; });
  }

  // ---------------------------------------------------------------- Keep this run

  const keepBtn = $<HTMLButtonElement>('keep');
  function keeping() {
    const same = kept.findIndex((k) => sameRun(def, k.p, v.p));
    const full = kept.length === LETTERS.length;
    keepBtn.textContent = same >= 0 ? `Kept as ${LETTERS[same]}` : full ? 'Three are kept' : 'Keep this run';
    keepBtn.setAttribute('aria-disabled', String(same >= 0 || full));
    $('clear').hidden = !kept.length;
    const box = $('compare');
    box.hidden = !kept.length;
    if (kept.length) box.innerHTML = compareHTML(def, v.p, res, kept);
  }
  keepBtn.addEventListener('click', () => {
    if (keepBtn.getAttribute('aria-disabled') === 'true') return;
    choose(() => { kept = [...kept, keptRun(def, v.p)]; });
    say(`Kept as ${LETTERS[kept.length - 1]}. Change a setting to compare.`, 50);
  });
  $('clear').addEventListener('click', () => {
    choose(() => { kept = []; });
    keepBtn.focus();
    say('The kept runs are cleared.', 50);
  });
  $('compare').addEventListener('click', (ev) => {
    const b = (ev.target as Element).closest<HTMLElement>('[data-drop]');
    if (!b) return;
    const i = Number(b.dataset.drop);
    choose(() => { kept = kept.filter((_, k) => k !== i); });
    ($('compare').querySelector<HTMLElement>(`[data-drop="${Math.min(i, kept.length - 1)}"]`) ?? keepBtn).focus();
    say(`Run ${LETTERS[i]} is removed.`, 50);
  });

  // ---------------------------------------------------------------- Show the doubt

  const doubtBox = $<HTMLInputElement>('doubt');
  let stopDoubt = () => {};
  function doubt() {
    stopDoubt();
    band = undefined;
    doubtBox.checked = v.doubt;
    const line = $('range');
    line.hidden = $('ranges').hidden = !v.doubt;
    if (!v.doubt) return void (line.style.minHeight = '');
    line.textContent = `Running it ${RUNS} times…`;
    $('ranges').querySelector('div')!.innerHTML = rangesHTML(def, v.p);
    const p = { ...v.p };
    const draws: Parameters<typeof doubtSummary>[2] = [];
    stopDoubt = slowly(doubtRuns(def, p), (d) => draws.push(d), () => {
      band = doubtSummary(def, p, draws);
      line.innerHTML = strong(band.says);
      settle(line);
      picture();
      say(`${res.short}. ${band.says}`);
    }, 120);
  }
  doubtBox.addEventListener('change', () => choose(() => { v.doubt = doubtBox.checked; }));

  // ---------------------------------------------------------------- Passing a run on

  shareButton($<HTMLButtonElement>('share'), () => sentenceOf($('says').textContent, 'A simulation with example settings by the Africa Public Health Task Force, not a forecast'), flush);

  // ---------------------------------------------------------------- When and how strong: the picture of every choice

  const grid = def.grid && $('grid-fig') ? gridOf() : undefined;
  function gridOf() {
    const g = def.grid!;
    const fig = $('grid-fig');
    const pic = $('grid');
    const line = $('square');
    const y = () => g.ys[v.axis];
    let at = emptyGrid(g, v.axis);
    /** The settings this picture was made with. Its own two sliders move the mark, not the picture. */
    let made = '';
    let seen = false;
    let stop = () => {};
    const want = () => [v.axis, ...def.params.filter((d) => d.id !== g.x.id && d.id !== y().id).map((d) => v.p[d.id])].join();
    const cell = (r: number, c: number) => pic.querySelector<HTMLElement>(`[data-r="${r}"][data-c="${c}"]`);
    const shown = (r: number, c: number) => (cell(r, c)?.offsetParent ? cell(r, c) : null);
    const place = (el: Element | null): [number, number] | null => {
      const c = el?.closest<HTMLElement>('[data-r]');
      return c ? [Number(c.dataset.r), Number(c.dataset.c)] : null;
    };

    function paint(r: number, c: number, share: number) {
      at[r][c] = share;
      const el = cell(r, c)!;
      el.className = `lg-c b${classOf(share)}`;
      el.textContent = inSquare(share);
      el.setAttribute('aria-label', squareSays(def, v.p, g.x.values[c], y().values[r], v.axis, share));
    }
    function make() {
      stop();
      made = want();
      const p = { ...v.p };
      fig.setAttribute('aria-busy', 'true');
      stop = slowly(g.fill(p, v.axis), ({ row, col, share }) => paint(row, col, share), () => {
        fig.removeAttribute('aria-busy');
        $('reads').innerHTML = g.reads(at, p, v.axis).map((t) => `<li>${t}</li>`).join('');
        table();
        mark();
      }, 60);
    }
    function table() {
      const box = $<HTMLDetailsElement>('grid-numbers');
      if (box.open) box.querySelector('.table-wrap')!.innerHTML = gridTableHTML(def, at, v.axis);
    }
    /** Shows where the sliders stand, and what they give. */
    function mark() {
      const at = dotAt(g, v.p, v.axis);
      $('dot').style.cssText = at || 'display:none';
      $('dot').dataset.on = onSquare(at);
      // A phone shows every second square only.
      const by = shown(0, 1) ? 1 : 2;
      const [c, r] = [near(g.x.values, v.p[g.x.id]), near(y().values, v.p[y().id])];
      if (!pic.contains(document.activeElement)) roam(c - (c % by), r - (r % by));
      if (!pic.matches(':hover') && !pic.contains(document.activeElement)) rest();
    }
    const near = (xs: number[], x: number) => xs.reduce((best, w, i) => (Math.abs(w - x) < Math.abs(xs[best] - x) ? i : best), 0);
    const rest = () => { line.innerHTML = `<b>Your settings:</b> ${strong(res.main)}`; };
    /** One square can be reached with Tab; the arrow keys go to the others. */
    function roam(c: number, r: number) {
      pic.querySelector('[tabindex="0"]')?.setAttribute('tabindex', '-1');
      cell(r, c)?.setAttribute('tabindex', '0');
    }
    function look(at2: [number, number] | null) {
      if (!at2) return rest();
      const [r, c] = at2;
      line.innerHTML = Number.isFinite(at[r][c]) ? strong(squareSays(def, v.p, g.x.values[c], y().values[r], v.axis, at[r][c])) : 'Running it…';
    }
    function take(at2: [number, number] | null) {
      if (!at2) return;
      const [r, c] = at2;
      choose(() => { v.p[g.x.id] = g.x.values[c]; v.p[y().id] = y().values[r]; });
      roam(c, r);
      look(at2);
    }

    pic.addEventListener('pointerover', (ev) => look(place(ev.target as Element)));
    pic.addEventListener('pointerleave', () => { if (!pic.contains(document.activeElement)) rest(); });
    pic.addEventListener('focusin', (ev) => look(place(ev.target as Element)));
    pic.addEventListener('focusout', rest);
    pic.addEventListener('click', (ev) => take(place(ev.target as Element)));
    pic.addEventListener('keydown', (ev) => {
      const now = place(document.activeElement);
      if (!now) return;
      const [r, c] = now;
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); return take(now); }
      const way = ({ ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1], Home: [0, -c], End: [0, g.x.values.length - 1 - c] } as Record<string, [number, number]>)[ev.key];
      if (!way) return;
      ev.preventDefault();
      let to: [number, number] = [r + way[0], c + way[1]];
      while (cell(...to) && !shown(...to)) to = [to[0] + way[0], to[1] + way[1]];
      const next = shown(...to);
      if (!next) return;
      roam(to[1], to[0]);
      next.focus();
    });
    fig.addEventListener('click', (ev) => {
      const b = (ev.target as Element).closest<HTMLElement>('[data-by]');
      if (b && Number(b.dataset.by) !== v.axis) choose(() => { v.axis = Number(b.dataset.by); });
    });
    $('grid-numbers').addEventListener('toggle', table);
    new IntersectionObserver((es) => {
      seen = es.some((e) => e.isIntersecting);
      if (seen && made !== want()) make();
    }, { rootMargin: '200px' }).observe(fig);

    // Paper cannot scroll: a picture that is not made yet is made at once before printing.
    addEventListener('beforeprint', () => {
      if (made === want() && !fig.hasAttribute('aria-busy')) return;
      stop();
      made = want();
      const p = { ...v.p };
      for (const { row, col, share } of g.fill(p, v.axis)) paint(row, col, share);
      fig.removeAttribute('aria-busy');
      $('reads').innerHTML = g.reads(at, p, v.axis).map((t) => `<li>${t}</li>`).join('');
      table();
      mark();
    });
    let axis = 0;
    return {
      follow() {
        if (axis !== v.axis) {
          axis = v.axis;
          stop();
          at = emptyGrid(g, axis);
          pic.innerHTML = gridHTML(def, at, axis);
          $('grid-wrap').style.cssText = gridSize(g, axis);
          $('ylab').textContent = y().label;
          for (const b of fig.querySelectorAll('[data-by]')) b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-by')) === axis));
        }
        mark();
        if (made !== want()) {
          made = '';
          if (seen) make();
        }
      },
    };
  }

  // ---------------------------------------------------------------- Keeping the curve in view

  /** The real height of the bars above and of the stage itself, for the style sheet. */
  function measure() {
    const header = document.querySelector<HTMLElement>('.site-header');
    const tabs = document.querySelector<HTMLElement>('.subnav');
    const fixed = (el: HTMLElement | null) => (el && getComputedStyle(el).position === 'sticky' ? el.offsetHeight : 0);
    root.style.setProperty('--head', `${fixed(header) + fixed(tabs)}px`);
    root.style.setProperty('--stage', `${fixed($('stage'))}px`);
  }
  let width = root.clientWidth;
  new ResizeObserver(() => {
    if (root.clientWidth !== width) {
      width = root.clientWidth;
      for (const n of ['says', 'range']) $(n).style.minHeight = '';
      settle($('says'));
      grid?.follow();
    }
    measure();
  }).observe(root);
  new ResizeObserver(measure).observe($('stage'));
  let height = plot.clientHeight;
  new ResizeObserver(() => {
    if (plot.clientHeight === height) return;
    height = plot.clientHeight;
    chart.update(spec());
  }).observe(plot);

  measure();
  draw();
  clearTimeout(telling);
  follow();
}
