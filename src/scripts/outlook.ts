import { mountChart } from './charts';
import { legendHTML, renderLineChart, scales, esc } from '../lib/linechart';
import { sampleFutures, reached, type Future } from '../lib/forecast';
import { chanceText, cellColour, cellText, futuresText, gapShort, gapText, goalInText, type Gap } from '../lib/aims';
import { viewOf, chartOf, smallChart, goalText, needText, mixText, paceNote, paceFacts, jumpText, suddenText, precedentText, chanceLine, careText, fanText, PLAY_HINT, playedText, trackText, betterText, pc, fmtV, type Goal, type Data, type Place, type View } from '../lib/outlookview';
import { theName, soften } from '../lib/format';
import { keepMine, mine } from './mine';
import { sentenceOf } from '../lib/passon';
import { shareButton } from './share';
import { asksFor } from '../lib/match';

interface Cfg { goals: (Goal & { key: string })[]; places: (Place & { slug: string })[]; matrix: Record<string, ([number, number] | Gap)[]>; start: { iso: string; key: string }; data: string }
type Loaded = Data & { key: string };

const root = document.getElementById('outlook');
if (root) init(root);

function init(root: HTMLElement) {
  const cfg: Cfg = JSON.parse(document.getElementById('outlook-data')!.textContent!);
  const $ = <T extends HTMLElement>(n: string) => root.querySelector<T>(`[data-o="${n}"]`)!;
  const place = new Map(cfg.places.map((p) => [p.iso, p]));
  const goal = new Map(cfg.goals.map((g) => [g.key, g]));
  const cache = new Map<string, Promise<Loaded>>();
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  // The reader's country: from the link, else the one this browser remembers, else the example.
  const q = new URLSearchParams(location.search);
  const known = (s: string) => (place.has(s.toUpperCase()) ? s.toUpperCase() : '');
  const asked = Number.parseFloat(q.get('p') ?? '');
  const st = { iso: asksFor(q, cfg.places.map((p) => [p.iso, p.name]))[0] || known(mine()) || cfg.start.iso, key: goal.has(q.get('m') ?? '') ? q.get('m')! : cfg.start.key, pace: Number.isFinite(asked) ? asked / 100 : (null as number | null) };

  let v: View;
  let d: Loaded;
  /** The 100 futures in the order they are played, and where each one's dot sits. */
  let futures: (Future & { yes: boolean; slot: number })[] = [];
  let shown = 0;
  let full = false;
  const look = () => ({ pace: st.pace, full, playing: shown > 0 || frame > 0 });
  let on = -1;
  let frame = 0;

  const els = { select: $<HTMLSelectElement>('country'), goals: $('goals'), play: $<HTMLButtonElement>('play'), dots: $('dots'), tally: $('tally'), pace: $<HTMLInputElement>('pace'), steps: $('steps') };
  const dots = [...els.dots.querySelectorAll('i')];
  const lc = root.querySelector<HTMLElement>('.lc')!;
  lc.dataset.live = '1';

  // ---- Futures drawn over the chart
  let paths: SVGPathElement[] = [];
  const NS = 'http://www.w3.org/2000/svg';
  const chart = mountChart(lc, JSON.parse(lc.dataset.spec!), (svg, width) => {
    paths = [];
    if (!shown || !v) return;
    const { sx, sy } = scales(chartOf(v, d, look()), width);
    const g = svg.querySelector('.lc-ghosts')!;
    futures.slice(0, shown).forEach((f, i) => {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('class', `ol-f${f.yes ? ' yes' : ''}${i === on ? ' on' : ''}`);
      p.setAttribute('d', [v.o.base.value, ...f.values].map((val, k) => `${k ? 'L' : 'M'}${sx(v.o.base.year + k).toFixed(1)},${sy(val).toFixed(1)}`).join(''));
      g.appendChild(p);
      paths.push(p);
    });
    if (on >= 0 && paths[on]) g.appendChild(paths[on]);
  });

  /** What a reader who listens is told: the answer after a choice, and what a button did. The rest of the page changes in silence. */
  const speak = (text: string) => { $('spoken').textContent = text; };
  let later = 0;

  const setDots = (upTo: number) => {
    const live = new Map(futures.slice(0, upTo).map((f, i) => [f.slot, i]));
    dots.forEach((el, s) => {
      const i = live.get(s);
      el.className = i == null ? 'wait' : `${futures[i].yes ? 'yes' : 'no'}${i === on ? ' on' : ''}`;
    });
  };

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
  }
  function reset() {
    stop();
    shown = 0;
    on = -1;
    let a = 0;
    let b = 99;
    futures = sampleFutures(v.o, v.aim).map((f) => {
      const yes = reached(v.aim, f.values.at(-1)!);
      return { ...f, yes, slot: yes ? a++ : b-- };
    });
    dots.forEach((el, s) => { el.className = s < a ? 'yes' : 'no'; });
    els.dots.setAttribute('aria-label', `${futuresText(v.p).replace(/^./, (s) => s.toUpperCase())} reach the goal`);
    els.play.querySelector('span')!.textContent = 'Play 100 futures';
    els.steps.hidden = true;
    els.steps.querySelector('span')!.textContent = 'Follow one future';
    els.tally.textContent = `${fanText(v)} ${PLAY_HINT}`;
  }
  const done = () => {
    stop();
    shown = 100;
    chart.update(chartOf(v, d, look()));
    setDots(100);
    els.play.querySelector('span')!.textContent = 'Play again';
    els.steps.hidden = false;
    const { yTop } = scales(chartOf(v, d, look()), lc.clientWidth || 720).L;
    const over = futures.filter((f) => Math.max(...f.values) > yTop).length;
    els.tally.innerHTML = `<b>${playedText(v.p)}</b> simulated futures reach the goal.${over ? ` ${over} of the 100 ${over === 1 ? 'rises' : 'rise'} above the top of this chart.` : ''} Tap a dot to follow one of them.`;
    speak(`${playedText(v.p)} simulated futures reach the goal.`);
  };

  function play() {
    stop();
    on = -1;
    shown = 0;
    frame = 1; // the chart is labelled as simulated from the first line on
    chart.update(chartOf(v, d, look()));
    if (still.matches) return done();
    els.play.querySelector('span')!.textContent = 'Skip to the end';
    setDots(0);
    const svg = lc.querySelector('svg')!;
    const g = svg.querySelector('.lc-ghosts')!;
    const { sx, sy } = scales(chartOf(v, d, look()), Number(svg.getAttribute('width')));
    const pts = futures.map((f) => [v.o.base.value, ...f.values].map((val, k) => [sx(v.o.base.year + k), sy(val)] as const));
    const steps = pts[0].length - 1;
    // The first few are slow enough to follow, the rest come faster and faster.
    const start = futures.map((_, i) => 3200 * (1 - Math.exp(-i / 22)) + i * 24);
    const DRAW = 700;
    const els2: (SVGPathElement | null)[] = futures.map(() => null);
    const t0 = performance.now();
    let landed = 0;
    const tick = (now: number) => {
      const t = now - t0;
      let busy = false;
      futures.forEach((f, i) => {
        const s = t - start[i];
        if (s < 0) return void (busy = true);
        let p = els2[i];
        if (!p) {
          p = els2[i] = document.createElementNS(NS, 'path');
          p.setAttribute('class', 'ol-f on');
          g.appendChild(p);
        }
        if (p.dataset.done) return;
        const w = Math.min(1, s / DRAW) * steps;
        const k = Math.floor(w);
        const path = pts[i].slice(0, k + 1).map(([x, y], n) => `${n ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`);
        if (k < steps) {
          const [a, b] = [pts[i][k], pts[i][k + 1]];
          path.push(`L${(a[0] + (b[0] - a[0]) * (w - k)).toFixed(1)},${(a[1] + (b[1] - a[1]) * (w - k)).toFixed(1)}`);
          busy = true;
        }
        p.setAttribute('d', path.join(''));
        if (w >= steps) {
          p.dataset.done = '1';
          p.setAttribute('class', `ol-f${f.yes ? ' yes' : ''}`);
          dots[f.slot].className = f.yes ? 'yes' : 'no';
          landed++;
        }
      });
      els.tally.innerHTML = `<b>${landed}</b> ${landed === 1 ? 'future' : 'futures'} played, <b>${futures.filter((f, i) => f.yes && els2[i]?.dataset.done).length}</b> reached the goal. These are simulated, not predictions.`;
      if (busy) frame = requestAnimationFrame(tick);
      else done();
    };
    frame = requestAnimationFrame(tick);
  }

  /** Follow one future: which country's past surprise it replays, and where it ends. */
  function follow(i: number) {
    if (frame) return;
    if (shown < 100) shown = 100;
    on = (i + 100) % 100;
    chart.update(chartOf(v, d, look()));
    setDots(100);
    els.steps.hidden = false;
    els.steps.querySelector('span')!.textContent = 'Next future';
    const f = futures[on];
    const from = place.get(f.iso)?.name ?? f.iso;
    const last = f.values.at(-1)!, sudden = suddenText(f.values, from), top = scales(chartOf(v, d, look()), lc.clientWidth || 720).L.yTop;
    els.tally.innerHTML = `This one gives ${esc(v.who)} the kind of surprise ${esc(from)} had from ${f.from} to ${f.from + v.years}. ${sudden && `${esc(sudden)} `}It ends at <b>${fmtV(v.goal, last)}</b>${last > top ? ', above the top of this chart' : ''}: ${f.yes ? 'goal reached' : 'goal missed'}.`;
    speak(els.tally.textContent!);
  }

  // ---- Words, pace and precedent
  const paces = () => ({ own: v.own, africa: v.africa, fast: v.fast, need: v.needPace });
  function showPace() {
    const p = st.pace ?? (Number.isFinite(v.own) ? v.own : v.africa);
    els.pace.min = String(v.paceMin);
    els.pace.max = String(v.paceMax);
    els.pace.value = (p * 100).toFixed(1);
    const said = p < -0.0005 ? `+${pc(p)} a year` : `${pc(p)} a year`;
    $('pace-out').textContent = said;
    els.pace.setAttribute('aria-valuetext', p < 0 ? `getting worse by ${pc(p)} a year` : `improving by ${pc(p)} a year`);
    $('pace-says').innerHTML = paceFacts(v, p).map((r) => `<div class="readout"><div class="label">${r.label}</div><div class="value">${r.value}</div><div class="note">${esc(r.note)}</div></div>`).join('');
    $('pace-hint').hidden = st.pace != null;
    const mini = $('mini'), wide = mini.clientWidth;
    if (wide) {
      const small = smallChart(v, d, p);
      mini.innerHTML = renderLineChart(small, wide);
      $('mini-key').innerHTML = legendHTML(small);
    }
    root.querySelectorAll<HTMLButtonElement>('[data-pace]').forEach((b) => {
      const val = paces()[b.dataset.pace as keyof ReturnType<typeof paces>];
      b.hidden = !Number.isFinite(val) || (b.dataset.pace === 'need' && v.met);
      b.querySelector('small')!.textContent = `${val < -0.0005 ? '+' : ''}${pc(val)}`;
      b.setAttribute('aria-pressed', String(st.pace != null && Math.abs(st.pace - val) < 0.0006));
    });
  }
  function setPace(p: number | null) {
    st.pace = p;
    chart.update(chartOf(v, d, look()));
    showPace();
    save();
    cite();
    // Wait until the slider rests, or every step on the way would be read aloud.
    clearTimeout(later);
    later = window.setTimeout(() => speak(p == null ? '' : paceFacts(v, p).map((r) => `${r.label}: ${r.value}. ${r.note}.`).join(' ')), 600);
  }
  function showBest() {
    const top = v.best.slice(0, 5);
    const own = v.best.find((b) => b.iso === st.iso);
    const bars = own && !top.includes(own) ? [...top, own] : top;
    const widest = Math.max(v.met ? 0 : v.need, ...bars.map((b) => b.cut)) * 1.04;
    $('best-says').textContent = precedentText(v);
    $('best').innerHTML = bars.map((b) => `<li class="${b.cut >= v.need && !v.met ? 'did ' : ''}${b.iso === st.iso ? 'me' : ''}"><span>${esc(place.get(b.iso)?.name ?? b.iso)}<small>${b.from} to ${b.to}</small></span><b>${b.cut > 0 ? pc(b.cut) : 'none'}</b><span class="br"><i style="width:${Math.max(0, (b.cut / widest) * 100)}%"></i>${v.met ? '' : `<u style="left:${(v.need / widest) * 100}%"></u>`}</span></li>`).join('');
    const key = $('best-key');
    key.hidden = v.met;
    key.textContent = `The fall ${v.who} needs`;
  }
  function showGoals() {
    const row = cfg.matrix[st.iso];
    const chosen = els.goals.querySelector<HTMLElement>(`[data-key="${st.key}"]`)!;
    els.goals.scrollTo({ left: chosen.offsetLeft - els.goals.offsetLeft - (els.goals.clientWidth - chosen.offsetWidth) / 2, behavior: still.matches ? 'auto' : 'smooth' });
    els.goals.querySelectorAll<HTMLButtonElement>('button').forEach((b, i) => {
      const c = row[i];
      b.setAttribute('aria-pressed', String(b.dataset.key === st.key));
      const s = b.querySelector('small')!;
      s.textContent = typeof c === 'string' ? gapShort[c] : cellText(c[0], c[1]);
      s.style.setProperty('--cell', typeof c === 'string' ? 'transparent' : cellColour(c[0]));
    });
  }

  // ---- State
  function address() {
    const url = new URL(location.href);
    url.searchParams.set('c', st.iso.toLowerCase());
    url.searchParams.set('m', st.key);
    if (st.pace == null) url.searchParams.delete('p');
    else url.searchParams.set('p', (st.pace * 100).toFixed(1));
    return url;
  }
  const save = () => history.replaceState(null, '', address());
  function cite() {
    const today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    // With the reader's own pace, the address opens a what-if. Whoever quotes it has to know.
    const what = st.pace == null ? '' : ` With a what-if chosen by the reader: ${st.pace < 0 ? `getting worse by ${pc(st.pace)}` : `improving by ${pc(st.pace)}`} a year.`;
    $('cite').textContent = `Africa Public Health Task Force. Road to 2030: ${$('title').textContent}. Our own projection from WHO’s figures up to ${v.o.base.year}.${what} Accessed ${today}. ${address().href}`;
  }
  const load = (key: string): Promise<Loaded> => {
    if (!cache.has(key)) {
      const get = fetch(`${cfg.data}${key}.json`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<Loaded>; });
      get.catch(() => cache.delete(key));
      cache.set(key, get);
    }
    return cache.get(key)!;
  };

  async function show(first = false) {
    const { iso, key } = st;
    showGoals();
    els.select.value = iso;
    root.setAttribute('aria-busy', 'true');
    const g = goal.get(key)!;
    const p = place.get(iso)!;
    let data: Loaded;
    let next: View | null;
    try {
      data = await load(key);
      next = viewOf(g, p, data);
    } catch {
      if (iso !== st.iso || key !== st.key) return;
      // Whatever went wrong, the last country's or goal's answer must not stay on the screen under this one's name.
      stop();
      root.removeAttribute('aria-busy');
      root.classList.add('ol-none');
      $('title').textContent = `${p.name}: ${soften(g.short)}`;
      $('sub').textContent = '';
      $('empty').hidden = false;
      $('empty').textContent = 'This goal could not be loaded. Check your connection, then pick it again.';
      speak($('empty').textContent!);
      return;
    }
    if (iso !== st.iso || key !== st.key) return; // the reader has moved on
    root.removeAttribute('aria-busy');
    $('title').textContent = `${p.name}: ${soften(g.short)}`;
    $('sub').textContent = g.unit.charAt(0).toUpperCase() + g.unit.slice(1);
    root.classList.toggle('ol-none', !next);
    $('empty').hidden = !!next;
    if (!next) {
      // Nothing to draw: take the last country's picture away, so it is never read as this one's.
      stop();
      const others = cfg.goals.filter((_, i) => typeof cfg.matrix[iso][i] !== 'string').slice(0, 2).map(goalInText);
      $('empty').textContent = `${gapText(g, theName(p.name), g.unit, data.limits?.[iso] ? [data.limits[iso]] : data.series[iso], iso)} Pick another goal above, such as ${others.join(' or ')}.`;
      if (!first) { save(); speak(`${$('title').textContent}. ${$('empty').textContent}`); }
      return;
    }
    v = next;
    d = data;
    // A pace from an address can be anything. The page offers only what its slider does.
    if (st.pace != null) st.pace = Math.max(v.paceMin, Math.min(v.paceMax, st.pace * 100)) / 100;
    clearTimeout(later);
    reset();
    chart.update(chartOf(v, d, look()));
    $('goal').textContent = goalText(v);
    const link = $<HTMLAnchorElement>('goal-source');
    link.textContent = g.source;
    link.href = g.sourceUrl;
    $('need').textContent = needText(v);
    $('pace-note').textContent = paceNote(v);
    $('care').textContent = careText(v, d.track);
    const c = chanceLine(v);
    const odds = chanceText(v.p);
    $('odds').textContent = odds.charAt(0).toUpperCase() + odds.slice(1);
    $('word').textContent = c.head;
    $('says').textContent = c.text;
    $('track').textContent = trackText(g, d.track, v.years);
    $('better').textContent = betterText(d.track);
    $('meter').querySelector('i')!.style.width = `${d.track.caught * 100}%`;
    $('meter').setAttribute('aria-label', `The range held ${Math.round(d.track.caught * 100)} times in 100. The aim is 80.`);
    document.getElementById('ol-assume')!.textContent = jumpText(v) ?? mixText(v);
    $<HTMLAnchorElement>('source').href = g.whoPage ?? 'https://www.who.int/data/gho';
    cite();
    showPace();
    showBest();
    if (!first) { save(); speak(`${$('title').textContent}. ${c.text}`); }
  }

  els.select.addEventListener('change', () => {
    st.iso = els.select.value;
    st.pace = null;
    keepMine(st.iso);
    void show();
  });
  els.goals.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-key]');
    if (!b) return;
    st.key = b.dataset.key!;
    st.pace = null;
    void show();
  });
  els.play.addEventListener('click', () => (frame ? done() : play()));
  $('zoom').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-full]');
    if (!b || !v) return;
    if (frame) done();
    full = b.dataset.full === '1';
    $('zoom').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    chart.update(chartOf(v, d, look()));
  });
  els.dots.addEventListener('click', (e) => {
    const s = dots.indexOf(e.target as HTMLElement);
    if (s < 0 || frame) return;
    follow(futures.findIndex((f) => f.slot === s));
  });
  els.steps.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-step]');
    if (b) follow(on < 0 ? 0 : on + Number(b.dataset.step));
  });
  els.pace.addEventListener('input', () => setPace(Number(els.pace.value) / 100));
  $('paces').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-pace]');
    if (!b) return;
    const val = paces()[b.dataset.pace as keyof ReturnType<typeof paces>];
    setPace(b.getAttribute('aria-pressed') === 'true' ? null : val);
  });
  // The small chart is drawn for the width it has.
  addEventListener('resize', () => { if (v) showPace(); });
  $('cite-copy').addEventListener('click', async () => {
    const b = $('cite-copy');
    try { await navigator.clipboard.writeText($('cite').textContent ?? ''); b.textContent = 'Copied'; } catch { b.textContent = 'Select the text to copy it'; }
    setTimeout(() => (b.textContent = 'Copy citation'), 1800);
  });
  shareButton($('share') as HTMLButtonElement, () => sentenceOf($('title').textContent, $('says').textContent, 'A projection by the Africa Public Health Task Force, not by WHO'), save);

  void show(true);
}
