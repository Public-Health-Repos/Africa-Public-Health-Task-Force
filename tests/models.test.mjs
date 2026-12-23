/**
 * The engines of the Model Lab. A slider that gives a wrong answer teaches a wrong lesson,
 * so every engine is held to what must be true whatever the settings: nobody appears or
 * disappears, doing nothing equals a response of zero strength, the size of an outbreak
 * matches the exact equation, and finer steps change nothing.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { models, defaults, fmtParam, isOn, groupSays, groupsOf, runLabel, changed, near, outOf100, seirPath, siwrPath, malariaPath, detect, MALARIA } from '../src/models/registry.ts';
import { finalSusceptible } from '../src/lib/ode.ts';
import { doubtRuns, doubtSummary, evenDraws, fullGrid, classOf, rangeText, EDGES, EDGE_LABELS, RUNS } from '../src/lib/labruns.ts';
import { rng } from '../src/lib/stats.ts';

const { seir, cholera, detection } = models;
const nets = models['malaria-nets'];
const close = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} and ${b} differ by more than ${by}`);

/** Settings drawn at random across the whole length of every slider. The same ones each time. */
function* anywhere(def, n, seed = 1) {
  const luck = rng(seed);
  for (let i = 0; i < n; i++) {
    yield Object.fromEntries(def.params.map((q) => [q.id, Math.min(q.max, +(q.min + Math.round((luck() * (q.max - q.min)) / q.step) * q.step).toFixed(6))]));
  }
}
/** The same setting moved some way towards one end of its slider. */
const moved = (def, p, id, dir, by) => {
  const q = def.params.find((x) => x.id === id);
  return { ...p, [id]: Math.min(q.max, Math.max(q.min, p[id] + dir * by * (q.max - q.min))) };
};

// ------------------------------------------------------------------ The two outbreaks

const OUTBREAKS = [
  ['outbreak', seir, seirPath, { contact: 0, vaccination: 0 }, (p) => p.r0, (p) => 1 - p.immune / 100],
  ['cholera', cholera, siwrPath, { wash: 0, coverage: 0 }, (p) => p.rWater + p.rPerson, () => 1],
];

test('nobody appears or disappears, and no more people are infected than there are', () => {
  for (const [name, def, path] of OUTBREAKS) {
    for (const p of anywhere(def, 250)) {
      const o = path(p);
      const at = JSON.stringify(p);
      const everyone = def === seir ? o.end[0] + o.end[1] + o.end[2] + o.end[3] : (o.end[0] + o.end[1] + o.end[2]) * p.population;
      close(everyone / p.population, 1, 1e-9, `${name} people at the end, ${at}`);
      assert.ok(o.total <= p.population * (1 + 1e-9), `${name}: ${o.total} infected of ${p.population}, ${at}`);
      assert.ok([...o.end].every((v) => v >= -1e-9), `${name}: a negative number of people, ${at}`);
      assert.ok(o.curve.every((v) => v >= -1e-9 && v <= p.population * (1 + 1e-9)), `${name}: the curve leaves the population, ${at}`);
    }
  }
});

test('people newly infected each day add up to the people infected', () => {
  for (const p of anywhere(cholera, 60, 2)) {
    const o = siwrPath(p);
    close(o.curve.reduce((a, b) => a + b, 0) + Math.min(p.seed, p.population), o.total, 1e-6 * p.population, 'sum of the days');
  }
});

test('no response is the same as a response of zero strength', () => {
  for (const [name, def, path, zero] of OUTBREAKS) {
    for (const p of anywhere(def, 60, 3)) {
      const none = path(p, { respond: false });
      const weak = path({ ...p, ...zero });
      assert.equal(weak.total, none.total, name);
      assert.deepEqual(weak.curve, none.curve, name);
    }
  }
  // A vaccine that protects nobody is no vaccine either.
  const p = { ...defaults(cholera), coverage: 80, effectiveness: 0, wash: 0 };
  assert.equal(siwrPath(p).total, siwrPath(p, { respond: false }).total);
});

test('with nothing done, the size of the outbreak matches the exact final-size equation', () => {
  for (const [name, def, path, , r0, share] of OUTBREAKS) {
    let checked = 0;
    for (const drawn of anywhere(def, 80, 4)) {
      const p = { ...drawn, floodDay: 0 };
      if (r0(p) * share(p) < 1.15) continue; // Near the threshold an outbreak needs decades to finish.
      const i0 = Math.min(p.seed / p.population, share(p));
      const s0 = share(p) - i0;
      const never = finalSusceptible(r0(p), s0, i0);
      const o = path(p, { respond: false, days: 9000 });
      const model = def === seir ? o.end[0] / p.population : o.end[0];
      close(model, never, 0.0005, `${name}, people never infected, ${JSON.stringify(p)}`);
      close(o.total / p.population, s0 - never + i0, 0.0005, `${name}, people infected`);
      checked++;
    }
    assert.ok(checked > 40, `${name}: only ${checked} checked`);
  }
});

test('the exact equation itself gives the known answers', () => {
  // R0 of 2 with nobody immune: 79.68% are infected. R0 of 2.5: 89.26%.
  close(1 - finalSusceptible(2, 1 - 1e-9, 1e-9), 0.7968, 0.0001, 'R0 2');
  close(1 - finalSusceptible(2.5, 1 - 1e-9, 1e-9), 0.8926, 0.0001, 'R0 2.5');
});

test('finer steps in time change nothing a reader could see', () => {
  for (const [name, def, path] of OUTBREAKS) {
    for (const p of [defaults(def), ...anywhere(def, 200, 5)]) {
      const a = path(p);
      const b = path(p, { fine: 2 });
      close(a.total / p.population, b.total / p.population, 2e-5, `${name} total, ${JSON.stringify(p)}`);
      const top = Math.max(...b.curve);
      const gap = Math.max(...a.curve.map((v, i) => Math.abs(v - b.curve[i])));
      assert.ok(gap <= Math.max(0.5, top * 0.001), `${name} curve moves by ${gap} of ${top}, ${JSON.stringify(p)}`);
    }
    // For every scenario, not one printed number changes.
    for (const s of def.scenarios.flatMap((g) => g.items)) {
      const p = { ...defaults(def), ...s.values };
      assert.equal(near(path(p).total), near(path(p, { fine: 4 }).total), `${name}, ${s.label}`);
    }
  }
});

test('a separate, simpler solver gives the same outbreaks', () => {
  const N = 2000; // steps in a day, straight lines
  const p = { ...defaults(seir), contact: 30, vaccination: 0.5, start: 60, immune: 10 };
  let [s, e, i, r] = [p.population * 0.9 - p.seed, 0, p.seed, p.population * 0.1];
  for (let k = 0; k < 150 * N; k++) {
    const on = k >= p.start * N;
    const inf = (((p.r0 / p.infectious) * (on ? 0.7 : 1)) * s * i) / p.population;
    const vax = on ? 0.005 * s : 0;
    [s, e, i, r] = [s - (inf + vax) / N, e + (inf - e / p.latent) / N, i + (e / p.latent - i / p.infectious) / N, r + (i / p.infectious + vax) / N];
  }
  const o = seirPath(p, { days: 150 });
  for (const [a, b] of [[o.end[0], s], [o.end[1], e], [o.end[2], i], [o.end[3], r]]) close(a / p.population, b / p.population, 5e-4, 'outbreak on day 150');

  const c = { ...defaults(cholera), coverage: 60, floodDay: 40, start: 60 };
  let [S, I, W] = [1 - c.seed / c.population, c.seed / c.population, 0];
  for (let k = 0; k < 150 * N; k++) {
    const d = k / N;
    const bw = (c.rWater / c.infectious) * (d >= 40 && d < 70 ? c.floodBoost : 1) * (d >= 60 ? 0.5 : 1);
    const inf = S * ((c.rPerson / c.infectious) * I + bw * W);
    const vax = d >= 60 && d < 74 ? (-Math.log(1 - 0.6 * 0.6) / 14) * S : 0;
    [S, I, W] = [S - (inf + vax) / N, I + (inf - I / c.infectious) / N, W + (I - W) / c.decay / N];
  }
  const q = siwrPath(c, { days: 150 });
  for (const [a, b] of [[q.end[0], S], [q.end[1], I], [q.end[3], W]]) close(a, b, 5e-4, 'cholera on day 150');
});

test('a stronger response never makes an outbreak worse, and neither does an earlier one without a flood', () => {
  const luck = rng(6);
  for (const [name, def, path, zero] of OUTBREAKS) {
    for (const p of anywhere(def, 220, 7)) {
      const total = path(p).total;
      const stronger = [...Object.keys(zero), ...(def === cholera ? ['effectiveness'] : [])];
      for (const id of stronger) {
        const better = path(moved(def, p, id, 1, luck())).total;
        assert.ok(better <= total + 1e-6 * p.population, `${name}: more ${id} gives ${better} instead of ${total}, ${JSON.stringify(p)}`);
      }
      const dry = def === cholera ? { ...p, floodDay: 0 } : p;
      const sooner = moved(def, dry, 'start', -1, luck());
      const [a, b] = [path({ ...sooner, start: Math.floor(sooner.start) }).total, path(dry).total];
      assert.ok(a <= b + 1e-6 * p.population, `${name}: an earlier start gives ${a} instead of ${b}, ${JSON.stringify(p)}`);
    }
  }
});

test('with a flood an earlier start can end worse, and then the picture says so', () => {
  // The early response slows the outbreak, so more people are still at risk when the flood comes. A true feature of the model.
  const p = { ...defaults(cholera), wash: 30, floodDay: 120 };
  assert.ok(siwrPath({ ...p, start: 0 }).total > siwrPath({ ...p, start: 80 }).total);
  const says = (q) => cholera.grid.reads(fullGrid(cholera.grid, q, 1), q, 1).join(' ');
  assert.match(says({ ...p, coverage: 0 }), /not always better/);
  assert.doesNotMatch(says(defaults(cholera)), /not always better/);
});

test('the cholera vaccine builds up over its two weeks, and only for people still at risk', () => {
  const D = defaults(cholera);
  // With no disease at all, the campaign leaves exactly the share it should: 60% given, 60% of them protected.
  const calm = { ...D, rWater: 0, rPerson: 0, coverage: 60, effectiveness: 60, start: 10 };
  const day = (days) => siwrPath(calm, { days }).end[0] / (1 - calm.seed / calm.population);
  close(day(10), 1, 1e-9, 'before the campaign');
  close(day(17), Math.sqrt(1 - 0.36), 1e-6, 'halfway through');
  close(day(24), 1 - 0.36, 1e-6, 'after the campaign');
  close(day(200), 1 - 0.36, 1e-6, 'long after');
  // The error this replaced: a late campaign was credited with people who had already been infected.
  const late = (coverage) => siwrPath({ ...D, start: 100, coverage, wash: 50 }).total;
  close(late(0), 152_397, 60, 'late, no vaccine');
  close(late(60), 138_660, 60, 'late, with vaccine');
});

// ------------------------------------------------------------------ Malaria

test('malaria: shares stay between 0 and 1, and finer steps change nothing', () => {
  for (const p of anywhere(nets, 60, 8)) {
    for (const coverage of [0, p.usage / 100]) {
      const a = malariaPath(p, coverage);
      const b = malariaPath(p, coverage, { fine: 2 });
      assert.ok(a.share.every((v) => v >= 0 && v <= 1), JSON.stringify(p));
      close(Math.max(...a.share.map((v, i) => Math.abs(v - b.share[i]))), 0, 1e-4, `steps, ${JSON.stringify(p)}`);
    }
  }
});

test('malaria: with no nets it stays where it is, and with nets it settles where the exact formula says', () => {
  let checked = 0;
  for (const p of anywhere(nets, 60, 9)) {
    const none = malariaPath(p, 0);
    if (none.R0 > 1) close(Math.max(...none.share) - Math.min(...none.share), 0, 1e-6, `no nets, ${JSON.stringify(p)}`);
    const c = p.usage / 100;
    const long = malariaPath(p, c, { months: 1200 });
    if (long.Rc < 1.15) continue;
    const a = p.biting * (1 - (p.indoor / 100) * c);
    const mu = (1 / p.lifespan) * (1 + (p.kill / 100) * c);
    close(long.share.at(-1), (long.Rc - 1) / (long.Rc + (a * MALARIA.c) / mu), 1e-4, `settles, ${JSON.stringify(p)}`);
    checked++;
  }
  assert.ok(checked > 15, `only ${checked} checked`);
});

test('malaria: a net nobody uses is no net, and more or better nets never make it worse', () => {
  const luck = rng(10);
  for (const p of anywhere(nets, 60, 11)) {
    const end = (q) => malariaPath(q, (q.usage * q.intact) / 10_000).share.at(-1);
    assert.equal(end({ ...p, usage: 0 }), malariaPath(p, 0).share.at(-1));
    assert.equal(end({ ...p, intact: 0 }), malariaPath(p, 0).share.at(-1));
    for (const id of ['usage', 'intact', 'indoor', 'kill']) assert.ok(end(moved(nets, p, id, 1, luck())) <= end(p) + 1e-9, `more ${id}, ${JSON.stringify(p)}`);
  }
});

// ------------------------------------------------------------------ The detection sandbox

test('detection: the weeks are counted exactly', () => {
  const D = defaults(detection);
  const d = detect(D, D.seed * 7919);
  assert.equal(d.counts.length, 104);
  assert.equal(d.outbreak.filter(Boolean).length, 8, 'an outbreak of 8 weeks covers 8 weeks');
  assert.equal(d.outbreak.indexOf(true) + 1, 70, 'and starts in the week the slider names');
  // 104 weeks, less 9 with too little history for a line, less 8 of the outbreak.
  assert.equal(d.ordinary, 87);
  for (const p of anywhere(detection, 200, 12)) {
    const q = detect(p, 7);
    const lined = q.threshold.filter((t) => t != null).length;
    assert.equal(lined, 104 - p.window - 2);
    assert.equal(q.outbreak.filter(Boolean).length, Math.min(p.duration, 104 - p.onset + 1));
    assert.equal(q.ordinary + q.outbreak.filter((o, i) => o && q.threshold[i] != null).length, lined);
    assert.equal(q.hits.length + q.falseAlarms, q.flags.length);
    assert.ok(q.falseAlarms <= q.ordinary);
    assert.ok(q.counts.every((c) => Number.isInteger(c) && c >= 0));
  }
});

test('detection: an outbreak of no size changes nothing, and a lower line never misses what a higher one finds', () => {
  for (const p of anywhere(detection, 150, 13)) {
    const flat = detect({ ...p, size: 1 }, 5);
    assert.deepEqual(flat.counts, detect({ ...p, size: 1, onset: 20, duration: 2 }, 5).counts);
    const bigger = detect(p, 5);
    assert.ok(bigger.counts.every((c, i) => c >= flat.counts[i]), 'an outbreak never takes cases away');
    if (p.k > 1) {
      const lower = new Set(detect({ ...p, k: p.k - 0.25 }, 5).flags);
      assert.ok(bigger.flags.every((i) => lower.has(i)));
    }
  }
});

test('detection: the counts really are Poisson draws around the level set', () => {
  const p = { ...defaults(detection), size: 1, season: 0, baseline: 20 };
  const all = Array.from({ length: 200 }, (_, i) => detect(p, i + 1).counts).flat();
  const mean = all.reduce((a, b) => a + b, 0) / all.length;
  const variance = all.reduce((a, b) => a + (b - mean) ** 2, 0) / all.length;
  close(mean, 20, 0.15, 'mean');
  close(variance, 20, 0.7, 'variance');
});

// ------------------------------------------------------------------ Doubt

test('the draws cover every range evenly, and are the same every time', () => {
  const a = evenDraws(200, 3);
  assert.deepEqual(a, evenDraws(200, 3));
  for (let j = 0; j < 3; j++) {
    const slices = new Set(a.map((r) => Math.floor(r[j] * 200)));
    assert.equal(slices.size, 200, 'one draw in each slice');
  }
});

test('doubt: 200 runs, inside the stated ranges, the same every time, around the plain answer', () => {
  for (const def of Object.values(models)) {
    const p = defaults(def);
    const inputs = def.doubt.inputs(p);
    for (const u of inputs) assert.ok(u.lo < u.hi && u.lo >= 0, `${def.id} ${u.id}`);
    const runs = [...doubtRuns(def, p)];
    assert.equal(runs.length, RUNS);
    const r = doubtSummary(def, p, runs);
    assert.deepEqual(r, doubtSummary(def, p, [...doubtRuns(def, p)]));
    assert.equal(r.lo.length, def.run(p).spec.x.length, `${def.id}: the band is as long as the chart`);
    assert.ok(r.lo.every((v, i) => v <= r.hi[i]));
    assert.ok(r.low <= r.high);
  }
  const main = seirPath(defaults(seir)).total;
  const r = doubtSummary(seir, defaults(seir), [...doubtRuns(seir, defaults(seir))]);
  assert.ok(r.low < main && main < r.high);
});

test('a published range is claimed only while the sliders still hold that disease', () => {
  const diseases = seir.scenarios.find((g) => g.group === 'The disease').items;
  const measles = diseases.find((s) => s.label === 'Measles-like');
  const p = { ...defaults(seir), ...measles.values };
  const basis = (q) => seir.doubt.inputs(q).filter((u) => u.basis === 'published').map((u) => u.id);
  assert.deepEqual(basis(p), ['r0', 'cycle']);
  assert.deepEqual(basis({ ...p, start: 5, contact: 10 }), ['r0', 'cycle'], 'the response may move');
  assert.deepEqual(basis({ ...p, r0: 14 }), [], 'the disease may not');
  assert.deepEqual(basis(defaults(seir)), []);
  // Every published range has the scenario's own value inside it, and a source to read.
  for (const s of diseases.filter((x) => x.published)) {
    for (const [id, [lo, hi]] of Object.entries(s.published.ranges)) {
      const v = id === 'cycle' ? s.values.latent + s.values.infectious : s.values[id];
      assert.ok(lo <= v && v <= hi, `${s.label} ${id} ${v}`);
    }
    assert.ok(s.published.sources.every((x) => x.url.startsWith('https://doi.org/')));
  }
});

test('the published ranges are the figures in the papers, with what the papers say about them', () => {
  // Read in the abstracts of the papers on PubMed, 23 December 2026. A range changes only together with its paper.
  const disease = (label) => seir.scenarios.find((g) => g.group === 'The disease').items.find((s) => s.label === label);
  assert.deepEqual(disease('Measles-like').published.ranges, { r0: [12, 18], cycle: [11, 12] });
  // Guinea 1.44 to 2.01, Liberia 1.72 to 1.94, Sierra Leone 1.79 to 2.26: the outer edges of three ranges.
  assert.deepEqual(disease('Ebola-like').published.ranges, { r0: [1.44, 2.26], latent: [7.7, 9.2], cycle: [13.2, 17.5] });
  const vaccine = cholera.doubt.inputs({ ...defaults(cholera), coverage: 50, effectiveness: 60 }).find((u) => u.id === 'effectiveness');
  assert.deepEqual([vaccine.lo, vaccine.hi, vaccine.basis], [42, 69, 'published']);
  // The review of measles found that estimates vary more than the range everybody quotes.
  assert.match(seir.doubt.why({ ...defaults(seir), ...disease('Measles-like').values }), /most often quoted\. The 2017 review also found estimates outside it/);
  // The review of Ebola gives the days to the first symptoms. The slider is about the days before a person can infect others.
  assert.match(seir.doubt.why({ ...defaults(seir), ...disease('Ebola-like').values }), new RegExp(`already ill\\. So “${seir.params.find((d) => d.id === 'latent').label}” uses the days to the first symptoms`));
  for (const def of Object.values(models)) {
    for (const values of [{}, ...def.scenarios.flatMap((g) => g.items).map((s) => s.values)]) {
      const p = { ...defaults(def), ...values };
      const why = def.doubt.why(p);
      const sources = def.doubt.sources(p);
      assert.equal(new Set(sources.map((x) => x.url)).size, sources.length, `${def.id}: a paper is named once`);
      if (why.includes('Ebola estimates')) assert.ok(sources.some((x) => x.text.startsWith('WHO Ebola')), `${def.id}: the paper on Ebola is quoted, so it is named`);
      for (const s of why.split(/(?<=[.!?:])\s+/)) assert.ok(s.split(/\s+/).filter((w) => /\w/.test(w)).length <= 25, `${def.id}: ${s}`);
    }
  }
});

// ------------------------------------------------------------------ The picture of every choice

test('every square of a picture is the model itself with those settings', () => {
  const luck = rng(14);
  for (const def of [seir, cholera, nets]) {
    const g = def.grid;
    const settings = [defaults(def), ...anywhere(def, 6, 15)];
    for (const p of settings) for (let axis = 0; axis < g.ys.length; axis++) {
      const at = fullGrid(g, p, axis);
      assert.equal(at.length, g.ys[axis].values.length);
      assert.ok(at.every((r) => r.length === g.x.values.length && r.every((v) => v >= 0 && v <= 1 + 1e-9)));
      for (let k = 0; k < 6; k++) {
        const [r, c] = [Math.floor(luck() * at.length), Math.floor(luck() * at[0].length)];
        const q = { ...p, [g.x.id]: g.x.values[c], [g.ys[axis].id]: g.ys[axis].values[r] };
        const share = def === nets ? malariaPath(q, (q.usage * q.intact) / 10_000).share.at(-1) : (def === seir ? seirPath : siwrPath)(q).total / q.population;
        close(at[r][c], share, 1e-9, `${def.id} square ${r},${c}`);
      }
    }
  }
});

test('five colours, with edges that match their words', () => {
  assert.deepEqual([0, 0.0099, 0.01, 0.099, 0.1, 0.249, 0.25, 0.499, 0.5, 1].map(classOf), [1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  assert.equal(EDGE_LABELS.length, EDGES.length + 1);
});

// ------------------------------------------------------------------ Words, sliders and links

test('no setting anywhere gives a broken sentence', () => {
  const broken = /NaN|undefined|Infinity|null|(?<![\d.,])1 (people|deaths|days|weeks|cases|infections|mosquitoes)\b|(?<![\d.])0% of|in 100 in 100|—| {2}|\.\.| ,|-\d/;
  for (const def of Object.values(models)) {
    for (const p of [defaults(def), ...anywhere(def, 250, 16)]) {
      const r = def.run(p);
      const words = [r.say, r.short, r.main, ...r.readouts.flatMap((x) => [x.label, x.value, x.note ?? '']), runLabel(def, p), ...groupsOf(def).map((g) => groupSays(def, g.group, p))];
      for (const w of words) assert.doesNotMatch(w, broken, `${def.id}: “${w}” ${JSON.stringify(p)}`);
      assert.match(r.say, /^[A-Z0-9].*\.$/);
      assert.ok(r.short.length <= 70, r.short);
      for (const s of r.spec.series) assert.equal(s.values.length, r.spec.x.length);
    }
  }
});

test('nobody counted is never shown as nobody', () => {
  assert.equal(outOf100(0), '0 in 100');
  assert.equal(outOf100(1789 / 500_000), 'fewer than 1 in 100');
  assert.equal(outOf100(0.9999), 'more than 99 in 100');
  assert.equal(outOf100(0.41), '41 in 100');
  assert.equal(near(11_950.4), '12,000');
  assert.equal(near(463.2), '463');
  assert.equal(near(20_865), '20,900');
});

test('old links keep their meaning: every setting keeps its name, its default and its reach', () => {
  // A link stores only what differs from the defaults. Change one of these and every link already shared changes with it.
  assert.deepEqual(defaults(seir), { start: 40, contact: 60, vaccination: 0, r0: 2.5, latent: 5, infectious: 6, ifr: 1, population: 500_000, immune: 0, seed: 10 });
  assert.deepEqual(defaults(cholera), { start: 60, wash: 50, coverage: 0, effectiveness: 60, floodDay: 0, floodBoost: 1.8, rWater: 2, rPerson: 0.5, infectious: 5, decay: 10, population: 200_000, seed: 10 });
  assert.deepEqual(defaults(nets), { usage: 80, intact: 50, indoor: 80, kill: 30, density: 2, biting: 0.3, lifespan: 8, recovery: 100 });
  assert.deepEqual(defaults(detection), { k: 3, window: 7, size: 2.2, duration: 8, onset: 70, baseline: 20, season: 30, seed: 7 });
});

test('a ready-made setting moves only sliders of its own group, all of them alike, to where a slider can stand', () => {
  for (const def of Object.values(models)) {
    for (const g of def.scenarios) {
      const first = Object.keys(g.items[0].values).sort();
      for (const s of g.items) {
        assert.deepEqual(Object.keys(s.values).sort(), first, `${def.id}, ${s.label}`);
        assert.ok(first.every((id) => def.params.find((q) => q.id === id).group === g.group), `${def.id}, ${s.label} reaches outside ${g.group}`);
        for (const [id, v] of Object.entries(s.values)) {
          const q = def.params.find((x) => x.id === id);
          const step = (v - q.min) / q.step;
          assert.ok(v >= q.min && v <= q.max && Math.abs(step - Math.round(step)) < 1e-6, `${def.id}, ${s.label}: ${id} ${v}`);
        }
        const p = { ...defaults(def), ...s.values };
        assert.ok(isOn(s, p));
        assert.equal(g.items.filter((x) => isOn(x, p)).length, 1, `${def.id}: two scenarios look the same`);
      }
    }
    for (const q of def.params) for (const v of [q.min, q.value, q.max]) {
      assert.ok(q.tag(v).length > 3 && !/undefined|NaN/.test(q.tag(v)), `${def.id} ${q.id}`);
      assert.ok(fmtParam(q, v).length > 0);
    }
    assert.deepEqual(changed(def, defaults(def)), []);
    // The page opens on a ready-made setting in every group that has them, and the first group holds sliders a reader can decide.
    for (const g of def.scenarios) assert.equal(g.items.filter((x) => isOn(x, defaults(def))).length, 1, `${def.id}: ${g.group} opens on none`);
    assert.deepEqual(groupsOf(def).flatMap((g) => g.params.map((q) => q.id)), def.params.map((q) => q.id), 'groups are not split up');
    for (const g of groupsOf(def)) assert.ok(groupSays(def, g.group, defaults(def)).length > 5);
  }
  // A vaccine nobody is given, or a flood that does not come, is not worth a word.
  assert.doesNotMatch(runLabel(cholera, defaults(cholera)), /vaccine|flood/);
  assert.match(runLabel(cholera, { ...defaults(cholera), coverage: 60 }), /60% given the vaccine, vaccine protects 60%/);
  assert.equal(fmtParam(cholera.params.find((q) => q.id === 'floodDay'), 0), 'no flood');
  assert.equal(fmtParam(seir.params.find((q) => q.id === 'infectious'), 1), '1 day');
  assert.equal(rangeText({ id: 'x', label: '', lo: 48, hi: 72, unit: '%', basis: 'example' }), '48% to 72%');
});

test('the home page and its example still agree with the model', () => {
  // The home page runs this engine at build time and prints the second read-out, to the nearest thousand.
  const infected = (start) => {
    const r = seir.run({ ...defaults(seir), contact: 30, vaccination: 0.5, start });
    assert.equal(r.readouts[1].label, 'People infected');
    assert.equal(r.spec.series.length, 2);
    return Math.round(Number(r.readouts[1].value.replace(/,/g, '')) / 1000);
  };
  assert.equal(infected(14), 12);
  assert.equal(infected(60), 201);
});
