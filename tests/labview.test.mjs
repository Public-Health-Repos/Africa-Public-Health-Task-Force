/**
 * What the Model Lab prints and what its address says. The build and the browser share these
 * functions, so a fault here would stand on the page before and after its script runs.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { models, defaults, infects, near, outOf100, seirPath } from '../src/models/registry.ts';
import { LETTERS, dotAt, fromQuery, fullSpec, gridHTML, gridSize, gridTableHTML, inSquare, inTable, keptRun, letterSpots, numbersHTML, onSquare, paramOf, readoutsHTML, compareHTML, sameRun, snap, strong, toQuery } from '../src/lib/labview.ts';
import { emptyGrid, fullGrid } from '../src/lib/labruns.ts';
import { scales, niceTicks, renderLineChart } from '../src/lib/linechart.ts';
import { rng } from '../src/lib/stats.ts';

const all = Object.values(models);
const nets = models['malaria-nets'];
function* anywhere(def, n, seed = 5) {
  const luck = rng(seed);
  for (let i = 0; i < n; i++) yield Object.fromEntries(def.params.map((q) => [q.id, snap(q, String(q.min + luck() * (q.max - q.min)))]));
}
const cells = (html) => [...html.matchAll(/<td class="num">([^<]*)<\/td>/g)].map((m) => m[1]);

// ------------------------------------------------------------------ The address

test('an address gives back exactly what was on the screen', () => {
  for (const def of all) {
    const own = [...anywhere(def, 40)];
    own.forEach((p, i) => {
      const view = { p, kept: own.slice(i, i + (i % 4)).slice(0, 3), doubt: i % 2 === 1, axis: def.grid ? i % def.grid.ys.length : 0 };
      assert.deepEqual(fromQuery(def, toQuery(def, view)), view);
    });
    assert.equal(toQuery(def, { p: defaults(def), kept: [], doubt: false, axis: 0 }), '', 'the first settings need no address');
    assert.deepEqual(fromQuery(def, ''), { p: defaults(def), kept: [], doubt: false, axis: 0 });
    // The first settings can be kept too.
    assert.deepEqual(fromQuery(def, toQuery(def, { p: own[0], kept: [defaults(def)], doubt: false, axis: 0 })).kept, [defaults(def)]);
  }
});

test('a wrong address never breaks the page: every slider stands somewhere it can stand', () => {
  const bad = ['', ' ', 'abc', '-5', '1e9', '-1e9', 'NaN', 'Infinity', '12.3456', '0x10', '<b>'];
  for (const def of all) {
    for (const d of def.params) for (const raw of [null, ...bad]) {
      const v = snap(d, raw);
      assert.ok(v >= d.min && v <= d.max, `${def.id} ${d.id}=${raw} gives ${v}`);
      assert.ok(Math.abs((v - d.min) / d.step - Math.round((v - d.min) / d.step)) < 1e-6 || v === d.max, `${d.id}=${raw} stands between two steps`);
    }
    const q = `?${def.params.map((d, i) => `${d.id}=${encodeURIComponent(bad[i % bad.length])}`).join('&')}&keep=nonsense&keep=&keep=a-b_c&keep=x-1&keep=y-2&doubt=yes&grid=nowhere`;
    const v = fromQuery(def, q);
    assert.equal(v.kept.length, LETTERS.length, 'never more than three kept runs');
    assert.equal(v.axis, 0);
    assert.equal(v.doubt, false);
    assert.ok(sameRun(def, v.kept[0], defaults(def)));
    assert.doesNotMatch(def.run(v.p).say, /NaN|undefined/);
  }
});

// ------------------------------------------------------------------ Numbers

test('something above nothing is never printed as 0', () => {
  assert.equal(near(0.3), 'under 1');
  assert.equal(near(-0.3), '0');
  assert.equal(near(0), '0');
  assert.equal(near(446123), '446,000');
  assert.equal(inTable(0.2), 'under 1');
  assert.equal(inTable(0), '0');
  assert.equal(inTable(60967.4), '60,967');
  assert.deepEqual([0, 0.002, 0.04, 0.996, 5.64, 61.2].map((v) => inTable(v, 1)), ['0.0', 'under 0.01', '0.04', '1.0', '5.6', '61.2']);
  assert.deepEqual([0, 0.002, 0.01, 0.5, 0.992, 1].map(inSquare), ['0', '<1', '1', '50', '>99', '100']);
  for (const share of [0, 1e-6, 0.0099, 0.01, 0.4, 0.985, 0.9901, 0.9999, 1]) {
    const [square, words] = [inSquare(share), outOf100(share)];
    assert.equal(square.replace('<', 'fewer than ').replace('>', 'more than ') + ' in 100', words, 'the square and the words agree');
  }
  for (const def of all) for (const p of [defaults(def), ...anywhere(def, 25)]) {
    const s = def.run(p).spec;
    const every = s.x.length > 150 ? 10 : 1;
    const shown = cells(numbersHTML(s));
    const real = s.x.flatMap((_, k) => (k % every ? [] : s.series.map((l) => l.values[k])));
    assert.equal(shown.length, real.length);
    real.forEach((v, i) => {
      if (v == null) assert.equal(shown[i], 'none yet');
      else assert.equal(Number(shown[i].replace(/,/g, '')) === 0, v === 0, `${def.id}: ${v} is printed as ${shown[i]}`);
    });
    if (def.grid) for (const axis of def.grid.ys.keys()) {
      const at = fullGrid(def.grid, p, axis);
      const flat = [...at].reverse().flat();
      cells(gridTableHTML(def, at, axis)).forEach((t, i) => {
        assert.equal(Number(t) === 0, flat[i] === 0, `${def.id}: ${flat[i]} is printed as ${t}`);
        assert.equal(Number(t) === 100, flat[i] === 1, `${def.id}: ${flat[i]} is printed as ${t}`);
      });
    }
  }
});

test('how many one case infects: the number stays on its side of 1', () => {
  assert.deepEqual([0, 0.001, 0.04, 0.96, 0.996, 1, 1 - 2e-16, 1.02, 1.3, 2.5, 17.96].map((r) => infects(r)), ['0', 'under 0.01', '0.04', '0.96', '0.996', '1', '1', '1.02', '1.3', '2.5', '18']);
  assert.equal(infects(1.324, 2), '1.32');
  const luck = rng(3);
  for (let i = 0; i < 4000; i++) {
    const r = luck() * 2;
    const n = Number(infects(r));
    if (Math.abs(r - 1) > 1e-4 && Number.isFinite(n)) assert.equal(Math.sign(n - 1), Math.sign(r - 1), `${r} is printed as ${n}`);
  }
});

test('one person is one person, and there is no minus zero', () => {
  const p = { ...defaults(models.seir), start: 0, contact: 90, seed: 1 };
  assert.equal(Math.round(seirPath(p).total), 1, 'an outbreak of one person');
  assert.match(models.seir.run(p).say, /about 1 person is infected in a year/);
  for (const def of all) for (const q of [...anywhere(def, 400), ...(def === models.seir ? [p, { ...p, vaccination: 1.35 }] : [])]) {
    const r = def.run(q);
    for (const t of [r.say, r.short, r.main, ...r.readouts.map((o) => `${o.value} ${o.note ?? ''}`)]) assert.doesNotMatch(t, /(^|[^\d,.])1 people|-0\b|NaN|undefined|Infinity/, `${def.id}: ${t} ${JSON.stringify(q)}`);
  }
});

test('the figures of a sentence stand out, and nothing else does', () => {
  assert.equal(strong('About 20,900 people, instead of 446,000.'), 'About <b>20,900</b> people, instead of <b>446,000</b>.');
  assert.equal(strong('After three years fewer than 1 in 100 people'), 'After three years <b>fewer than 1 in 100</b> people');
  assert.equal(strong('9 in 10 runs give between 146 and 240,000 people'), '9 in 10 runs give between <b>146</b> and <b>240,000</b> people');
  assert.equal(strong('between fewer than 1 and 64 in 100 people'), 'between <b>fewer than 1</b> and <b>64 in 100</b> people');
  assert.equal(strong('a < b & c'), 'a &lt; b &amp; c');
  for (const def of all) for (const p of anywhere(def, 60)) {
    const html = strong(def.run(p).say);
    assert.equal(html.replace(/<\/?b>/g, ''), def.run(p).say.replace(/&/g, '&amp;').replace(/</g, '&lt;'));
    assert.doesNotMatch(html, /<b><b>|<\/b><\/b>/);
  }
});

// ------------------------------------------------------------------ The chart

test('the axis has room for every line and never repeats a number', () => {
  for (const def of all) for (const p of [defaults(def), ...anywhere(def, 80)]) {
    const s = fullSpec(def, def.run(p), [keptRun(def, defaults(def))]);
    const top = Math.max(...s.series.flatMap((l) => l.values).filter((v) => v != null));
    const { L } = scales(s, 390);
    assert.ok(L.yTop >= top - 1e-9, `${def.id}: a line leaves the chart`);
    const printed = niceTicks(0, s.yMax ?? top, 4).map((t) => (s.decimals ? t.toFixed(s.decimals) : Math.round(t).toLocaleString('en-GB')));
    assert.equal(new Set(printed).size, printed.length, `${def.id}: the axis repeats a number: ${printed}`);
  }
});

test('the letters of the kept runs stand inside the chart and apart', () => {
  for (const def of all) for (const width of [300, 390, 760]) {
    const [a, b, c, now] = [...anywhere(def, 4, width)];
    const s = { ...fullSpec(def, def.run(now), [a, b, c].map((p) => keptRun(def, p))), height: 220 };
    const { L } = scales(s, width);
    const spots = letterSpots(s, 3, width);
    assert.equal(spots.length, 3);
    spots.forEach(({ x, y }, i) => {
      assert.ok(x >= L.l && x <= width - L.r && y >= L.t && y <= L.h - L.b, `${def.id} at ${width}: a letter is outside`);
      for (const o of spots.slice(0, i)) assert.ok(Math.hypot(o.x - x, o.y - y) >= 14, `${def.id} at ${width}: two letters cover each other`);
    });
  }
});

test('a run kept twice is found, and the table names every kept run', () => {
  for (const def of all) {
    const p = [...anywhere(def, 2)];
    assert.ok(sameRun(def, p[0], { ...p[0] }) && !sameRun(def, p[0], p[1]));
    const kept = p.map((q) => keptRun(def, q));
    const html = compareHTML(def, defaults(def), def.run(defaults(def)), kept);
    for (const k of ['Now', 'Remove run A', 'Remove run B']) assert.ok(html.includes(k));
    assert.doesNotMatch(html + readoutsHTML(kept[0].readouts), /NaN|undefined/);
  }
});

// ------------------------------------------------------------------ The picture of every choice

test('the mark stands on the square of the present settings', () => {
  for (const def of all.filter((d) => d.grid)) def.grid.ys.forEach((y, axis) => {
    const g = def.grid;
    const p = defaults(def);
    const [across, up] = [g.x.values.length, y.values.length];
    assert.equal(gridSize(g, axis), `--nx:${across};--hx:${Math.ceil(across / 2)};--ny:${up};--hy:${Math.ceil(up / 2)}`);
    g.x.values.forEach((x, c) => y.values.forEach((v, r) => assert.equal(dotAt(g, { ...p, [g.x.id]: x, [y.id]: v }, axis), `--sx:${c};--sy:${r}`)));
    assert.equal(dotAt(g, { ...p, [g.x.id]: (g.x.values[0] + g.x.values[1]) / 2, [y.id]: y.values[1] }, axis), '--sx:0.5;--sy:1');
    assert.deepEqual(['--sx:2;--sy:4', '--sx:1;--sy:4', '--sx:0;--sy:0', '--sx:0.5;--sy:1', ''].map(onSquare), ['phone', 'whole', 'phone', '', '']);
    const beyond = paramOf(def, g.x.id).max;
    if (beyond > g.x.values.at(-1)) assert.equal(dotAt(g, { ...p, [g.x.id]: beyond }, axis), '', 'a setting outside the picture gets no mark');
  });
});

test('every square is in the picture once, and a phone has every second one', () => {
  for (const def of all.filter((d) => d.grid)) def.grid.ys.forEach((y, axis) => {
    const at = fullGrid(def.grid, defaults(def), axis);
    const html = gridHTML(def, at, axis);
    const squares = [...html.matchAll(/data-r="(\d+)" data-c="(\d+)"/g)].map((m) => `${m[1]}.${m[2]}`);
    assert.equal(squares.length, def.grid.x.values.length * y.values.length);
    assert.equal(new Set(squares).size, squares.length);
    assert.equal((html.match(/class="lg-odd"/g) ?? []).length, Math.floor(y.values.length / 2));
    assert.doesNotMatch(html, /NaN|undefined/);
  });
  // Before a picture has been worked out: empty squares, and dots in the table.
  for (const def of all.filter((d) => d.grid)) def.grid.ys.forEach((y, axis) => {
    const none = emptyGrid(def.grid, axis);
    assert.doesNotMatch(gridHTML(def, none, axis), /NaN|undefined/);
    assert.deepEqual([...new Set(cells(gridTableHTML(def, none, axis)))], ['…']);
    assert.ok(cells(gridTableHTML(def, fullGrid(def.grid, defaults(def), axis), axis)).every((t) => /^(under 0\.01|0\.\d\d|\d+\.\d|over 99\.9)$/.test(t)));
  });
  // Half the nets torn, as on the page.
  assert.match(gridHTML(nets, fullGrid(nets.grid, defaults(nets), 0), 0), /data-r="5" data-c="8"[^>]*>19</);
});

test('the words at an upright line stay inside the picture, at every width and wherever the line stands', () => {
  for (const width of [260, 288, 320, 360, 480, 760]) for (const label of ['Flood', 'Response starts', 'Outbreak starts']) for (let at = 1; at <= 104; at += 3) {
    const svg = renderLineChart({ x: Array.from({ length: 104 }, (_, i) => i + 1), xFmt: 'week', marks: [{ x: at, label }], series: [{ name: 'Cases', values: Array(104).fill(80) }] }, width);
    const [, x, anchor] = /class="lc-marklabel" x="([\d.]+)" y="[\d.]+" text-anchor="(\w+)"/.exec(svg);
    const long = label.length * 6.9;
    const [from, to] = anchor === 'end' ? [x - long, +x] : [+x, +x + long];
    assert.ok(from >= 0 && to <= width, `${label} at week ${at}, ${width} wide: ${from.toFixed(0)} to ${to.toFixed(0)}`);
  }
});

// ------------------------------------------------------------------ The curve that stands still

test('the curve that stands still has a frame that ends before the results, so it covers nothing', () => {
  const page = readFileSync(new URL('../src/components/ModelLab.astro', import.meta.url), 'utf8');
  const start = page.indexOf('<div class="lab-work">');
  let depth = 0;
  let end = start;
  for (const m of page.slice(start).matchAll(/<div\b(?![^>]*\/>)|<\/div>/g)) {
    depth += m[0] === '</div>' ? -1 : 1;
    end = start + m.index;
    if (!depth) break;
  }
  const inside = (mark) => {
    const at = page.indexOf(mark);
    assert.ok(at > 0, `${mark} is on the page`);
    return at > start && at < end;
  };
  for (const mark of ['class="lab-top"', 'class="lab-stage"', 'class="controls"', 'class="readouts"']) assert.ok(inside(mark), `${mark} moves beside the curve`);
  for (const mark of ['class="lab-results"', 'class="lab-compare', 'data-l="numbers"']) assert.ok(!inside(mark), `${mark} comes after the frame`);
  const css = readFileSync(new URL('../src/styles/lab.css', import.meta.url), 'utf8');
  assert.deepEqual([...css.matchAll(/(\.lab[\w-]*) \{ position: sticky/g)].map((m) => m[1]).sort(), ['.lab-stage', '.lab-top'], 'nothing else in the lab stands still');
});
