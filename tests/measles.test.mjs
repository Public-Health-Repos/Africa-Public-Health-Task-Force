/** The measles school: the simulation against exact answers, against a second simulation written another way, and against itself. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { rng } from '../src/lib/stats.ts';
import { RUNS, SOURCES, atWho, classroom, doses, exactFinalSize, exactSchool, largeFrom, middleRun, outbreaks, reached, schoolYears, study, studyNow, summary, unprotected, upTo, yearsAverage } from '../src/lib/measles.ts';

const near = (a, b, tol, what = '') => assert.ok(Math.abs(a - b) <= tol, `${what} got ${a}, wanted ${b}`);
const meanOf = (p) => p.reduce((a, q, k) => a + q * k, 0);
const around = (p, n) => { const m = meanOf(p); return p.reduce((a, q, k) => a + q * (k - m) ** n, 0); };
const sdOf = (p) => Math.sqrt(around(p, 2));
const shares = (o) => o.counts.map((c) => c / o.runs);
const ZAMBIA = { size: 100, dose1: 0.94, dose2: 0.66 };
const CHAD = { size: 100, dose1: 0.42, dose2: 0 };
const ETHIOPIA = { size: 100, dose1: 0.63, dose2: 0.25 };
const CAMPAIGNS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];

test('exact chances: two children can be worked out by hand', () => {
  const p = 0.3;
  // Nobody; one, who then spares the other; both at once, or one after the other.
  const want = [0.7 ** 2, 2 * 0.3 * 0.7 * 0.7, 0.3 ** 2 + 2 * 0.3 * 0.7 * 0.3];
  exactFinalSize(2, p).forEach((q, k) => near(q, want[k], 1e-12, `${k} of 2`));
  for (const n of [0, 1, 7, 60]) near(exactFinalSize(n, 0.05).reduce((a, b) => a + b, 0), 1, 1e-9, `sum for ${n}`);
});

test('the simulation has the exact mean, spread and shares, in schools of 12, 40 and 100', () => {
  const runs = 40000;
  for (const [setup, name] of [
    [{ size: 12, dose1: 0.5, dose2: 0.25, spread: 4, works1: 0.7, works2: 0.9 }, '12'],
    [{ size: 40, dose1: 0.8, dose2: 0.5, spread: 15, works1: 0.84, works2: 0.941 }, '40'],
    [{ ...ZAMBIA, spread: 15, works1: 0.84, works2: 0.941 }, '100, Zambia'],
    [{ ...CHAD, spread: 12, works1: 0.72, works2: 0.883 }, '100, Chad'],
  ]) {
    const exact = exactSchool(setup);
    near(exact.reduce((a, b) => a + b, 0), 1, 1e-8, `${name}: sum`);
    const o = outbreaks(setup, runs);
    const sd = sdOf(exact);
    near(o.mean, meanOf(exact), 4 * sd / Math.sqrt(runs), `${name}: mean`);
    // A rare run that ends at once lies far from the rest, so the error of the spread has to come from the fourth power.
    near(sdOf(shares(o)), sd, 4 * Math.sqrt((around(exact, 4) - sd ** 4) / runs) / (2 * sd), `${name}: spread`);
    shares(o).forEach((s, k) => near(s, exact[k], 4.5 * Math.sqrt(exact[k] * (1 - exact[k]) / runs) + 1e-4, `${name}: ${k} children`));
  }
});

/** The textbook way: new random numbers in every round, everything drawn from the ranges, nothing shared with the engine. */
function textbook({ size, dose1, dose2 }, runs, seed) {
  const r = rng(seed);
  return Array.from({ length: runs }, () => {
    const where = r();
    const one = 0.72 + 0.23 * where;
    const two = 0.883 + 0.1 * where;
    const p = (12 + 6 * r()) / size;
    let open = 0;
    for (let i = 0; i < size; i++) { const has = i < Math.round(size * dose2) ? two : i < Math.round(size * dose1) ? one : 0; if (r() >= has) open++; }
    let ill = 1;
    let total = 0;
    while (ill) { let fresh = 0; for (let i = 0; i < open; i++) { let safe = true; for (let k = 0; k < ill; k++) if (r() < p) safe = false; if (!safe) fresh++; } open -= fresh; total += fresh; ill = fresh; }
    return total;
  });
}
test('drawing all the luck first gives the same outbreaks as drawing it round by round', () => {
  const runs = 20000;
  for (const setup of [ZAMBIA, CHAD, { size: 40, dose1: 0.95, dose2: 0.95 }]) {
    const a = outbreaks(setup, runs);
    const b = summary(textbook(setup, runs, 99), setup.size);
    const sd = sdOf(shares(b));
    near(a.mean, b.mean, 5 * sd / Math.sqrt(runs), 'mean');
    near(a.none, b.none, 0.015, 'nobody else');
    near(a.large, b.large, 0.02, 'large');
    for (const q of [0.05, 0.25, 0.5, 0.75, 0.95]) near(upTo(a.counts, q), upTo(b.counts, q), 1, `share ${q}`);
  }
});

test('one run at two levels of coverage: the same children, the same luck, never a worse end', () => {
  const steps = [[0, 0], [0.42, 0], [0.54, 0.08], [0.94, 0.66], [0.95, 0.95], [1, 1]];
  for (const size of [40, 100, 400]) for (let run = 1; run <= (size === 400 ? 60 : 300); run++) {
    const seen = steps.map(([dose1, dose2]) => classroom({ size, dose1, dose2 }, run));
    for (let k = 1; k < seen.length; k++) {
      const [less, more] = [seen[k - 1], seen[k]];
      assert.deepEqual([less.works1, less.works2, less.spread], [more.works1, more.works2, more.spread]);
      assert.ok(more.total <= less.total, `run ${run}: ${more.total} after ${less.total}`);
      more.children.forEach((c, seat) => {
        const before = less.children[seat];
        assert.ok(c.doses >= before.doses, `run ${run}: seat ${seat} lost a dose`);
        assert.ok(!c.open || before.open, `run ${run}: seat ${seat} lost protection`);
        assert.ok(c.caught < 0 || before.caught >= 0, `run ${run}: seat ${seat} fell ill only with more vaccine`);
      });
    }
  }
});

test('a campaign that reaches nobody changes nothing, and the school at 95% never has one', () => {
  for (const s of [ZAMBIA, CHAD, { size: 40, dose1: 0.63, dose2: 0.25 }]) {
    const all = { who: true, curve: true };
    const [without, zero, half] = [studyNow(s, all), studyNow({ ...s, camp: 0 }, { ...all, plain: true }), studyNow({ ...s, camp: 0.5 }, { ...all, plain: true })];
    assert.deepEqual({ ...zero, plain: [] }, without);
    assert.deepEqual(zero.plain, zero.curve);
    assert.deepEqual([half.who, half.plain], [without.who, without.curve]);
    for (let run = 1; run <= 100; run++) assert.deepEqual(classroom({ ...s, camp: 0 }, run), classroom(s, run));
  }
  // What the page has shown since its first day.
  assert.equal(outbreaks(ETHIOPIA).middle, 44);
  assert.equal(outbreaks({ size: 100, dose1: 0.54, dose2: 0.08 }).middle, 54);
  assert.equal(outbreaks(atWho({ ...ETHIOPIA, camp: 0.9 })).middle, 6);
});

test('a larger campaign never makes anyone ill who was well before, and gives each child one more dose at most', () => {
  for (const size of [40, 100, 400]) for (const [dose1, dose2] of [[0.63, 0.25], [0.94, 0.66], [0, 0], [0.99, 0.97]]) for (let run = 1; run <= (size === 400 ? 25 : 120); run++) {
    const seen = CAMPAIGNS.map((camp) => classroom({ size, dose1, dose2, camp }, run));
    seen.forEach((now, k) => {
      const [first, less] = [seen[0], seen[Math.max(0, k - 1)]];
      assert.deepEqual([now.works1, now.works2, now.spread], [first.works1, first.works2, first.spread]);
      assert.ok(now.total <= less.total, `run ${run}, ${CAMPAIGNS[k]}: ${now.total} after ${less.total}`);
      now.children.forEach((c, seat) => {
        const [was, before] = [first.children[seat], less.children[seat]];
        assert.equal(c.doses, was.doses + (c.camp ? 1 : 0));
        assert.ok(c.camp || !before.camp, `run ${run}: a larger campaign missed seat ${seat}`);
        assert.ok(!c.open || before.open, `run ${run}: seat ${seat} lost protection`);
        assert.ok(c.caught < 0 || before.caught >= 0, `run ${run}: seat ${seat} fell ill only with a larger campaign`);
      });
      // Where nobody had a dose, everybody it reached shows.
      if (!dose1) assert.equal(now.children.filter((c) => c.camp).length, reached({ size, dose1, dose2, camp: CAMPAIGNS[k] }));
    });
  }
  assert.deepEqual([0, 0.1, 0.5, 0.9].map((camp) => reached({ size: 40, dose1: 0, dose2: 0, camp })), [0, 4, 20, 36]);
});

test('a campaign reaches children by chance: the simulation has the exact mean, spread and shares', () => {
  const c = (n, k) => { let v = 1; for (let i = 0; i < k; i++) v = (v * (n - i)) / (i + 1); return v; };
  const [size, runs] = [12, 40000];
  const fixed = { spread: 5, works1: 0.7, works2: 0.9 };
  for (const camp of [0.25, 0.5]) {
    const s = { size, dose1: 0.5, dose2: 0.25, camp, ...fixed };
    const [has, more] = [doses(s), reached(s)];
    // Every way in which a campaign can fall on children with no dose, one and two.
    const exact = new Array(size + 1).fill(0);
    for (let a = 0; a <= Math.min(has.none, more); a++) for (let b = 0; b <= Math.min(has.one, more - a); b++) {
      if (more - a - b > has.both) continue;
      const chance = (c(has.none, a) * c(has.one, b) * c(has.both, more - a - b)) / c(size, more);
      exactSchool({ size, dose1: (size - has.none + a) / size, dose2: (has.both + b) / size, ...fixed }).forEach((q, k) => { exact[k] += chance * q; });
    }
    near(exact.reduce((a, b) => a + b, 0), 1, 1e-8, 'sum');
    const o = outbreaks(s, runs);
    const sd = sdOf(exact);
    near(o.mean, meanOf(exact), 4 * sd / Math.sqrt(runs), 'mean');
    near(sdOf(shares(o)), sd, 4 * Math.sqrt((around(exact, 4) - sd ** 4) / runs) / (2 * sd), 'spread');
    shares(o).forEach((q, k) => near(q, exact[k], 4.5 * Math.sqrt(exact[k] * (1 - exact[k]) / runs) + 1e-4, `${k} children`));
  }
  // The share left without protection, as the page works it out, is the average of the schools it draws.
  const s = { ...ETHIOPIA, camp: 0.5, works1: 0.84, works2: 0.941 };
  let open = 0;
  for (let run = 1; run <= 4000; run++) open += classroom(s, run).children.filter((x) => x.open).length / 4000;
  near(open / 100, unprotected(s), 0.003, 'open');
});

test('the picture and the count agree, run by run', () => {
  for (const [setup, runs] of [[ZAMBIA, 500], [CHAD, 200], [{ ...ETHIOPIA, camp: 0.5 }, 300], [{ size: 400, dose1: 0.94, dose2: 0.66, camp: 0.3 }, 60], [{ size: 400, dose1: 0.54, dose2: 0.08 }, 60], [{ size: 40, dose1: 0.9, dose2: 0.9, spread: 30, works1: 0.8, works2: 0.99 }, 200]]) {
    const o = outbreaks(setup, runs);
    o.totals.forEach((t, i) => {
      const pic = classroom(setup, i + 1);
      assert.equal(pic.total, t, `run ${i + 1}`);
      assert.equal(pic.children.filter((c) => c.caught > 0).length, t);
      assert.equal(pic.generations.slice(1).reduce((a, b) => a + b, 0), t);
    });
  }
});

test('the school holds the doses it was given, and only open children fall ill', () => {
  assert.deepEqual(doses(ZAMBIA), { both: 66, one: 28, none: 6 });
  assert.deepEqual(doses({ size: 40, dose1: 0.94, dose2: 0.66 }), { both: 26, one: 12, none: 2 });
  assert.deepEqual(doses({ size: 100, dose1: 0.8, dose2: 0.81 }), { both: 80, one: 0, none: 20 }); // never more second doses than first
  const pic = classroom(ZAMBIA, 7);
  assert.equal(pic.children.length, 100);
  assert.deepEqual([2, 1, 0].map((n) => pic.children.filter((c) => c.doses === n).length), [66, 28, 6]);
  assert.ok(pic.children.every((c) => c.doses > 0 || c.open));
  assert.ok(pic.children.every((c) => c.caught < 0 || c.open));
  assert.deepEqual(classroom(ZAMBIA, 7), pic);
});

test('every infection comes from a child who was ill in the round before, each as likely as the next', () => {
  const first = [];
  for (let run = 1; run <= 400; run++) {
    const { children, generations } = classroom(CHAD, run);
    const ill = generations.map((_, g) => children.flatMap((c, seat) => (c.caught === g ? [seat] : [])));
    for (const c of children) {
      if (c.caught < 0) { assert.equal(c.by, -2); continue; }
      if (c.caught === 1) { assert.equal(c.by, -1); continue; }
      const place = ill[c.caught - 1].indexOf(c.by);
      assert.ok(place >= 0, `run ${run}: infected by a child who was not ill`);
      if (ill[c.caught - 1].length > 1) first.push(place === 0 ? 1 - 1 / ill[c.caught - 1].length : -1 / ill[c.caught - 1].length);
    }
  }
  near(first.reduce((a, b) => a + b, 0) / first.length, 0, 3.5 * 0.5 / Math.sqrt(first.length), 'first in line picked too often or too seldom');
});

test('seats are dealt at random, so no corner of the picture is safer than another', () => {
  const ill = new Array(100).fill(0);
  const runs = 3000;
  for (let run = 1; run <= runs; run++) classroom(ZAMBIA, run).children.forEach((c, seat) => { if (c.caught > 0) ill[seat]++; });
  const p = ill.reduce((a, b) => a + b, 0) / (100 * runs);
  const chi = ill.reduce((a, n) => a + (n - runs * p) ** 2 / (runs * p * (1 - p)), 0);
  assert.ok(chi > 55 && chi < 160, `chi-square ${chi} with 99 degrees of freedom`);
});

test('the chance of a large outbreak falls with coverage and agrees with a direct count', () => {
  for (const setup of [ZAMBIA, CHAD, { size: 400, dose1: 0.94, dose2: 0.66 }, { ...ETHIOPIA, camp: 0.5 }]) {
    const { curve, here, who, plain } = studyNow(setup, { who: true, curve: true, plain: true });
    assert.equal(curve.length, 101);
    curve.forEach((v, x) => assert.ok(v <= plain[x], `${x}%: more large outbreaks with a campaign`));
    for (let x = 1; x <= 100; x++) assert.ok(curve[x] <= curve[x - 1]);
    for (const x of [0, 30, 66, 95, 100]) near(curve[x], outbreaks({ ...setup, dose1: Math.max(setup.dose1, x / 100), dose2: x / 100 }).large, 1e-12, `${x}%`);
    assert.equal(curve[Math.round(setup.dose2 * 100)], here.large);
    assert.deepEqual(who, outbreaks(atWho(setup)));
    assert.equal(here.large, here.totals.filter((t) => t >= largeFrom(setup.size)).length / RUNS);
  }
});

test('middle and range say what the page says about them', () => {
  for (const [dose1, dose2] of [[0, 0], [0.42, 0], [0.94, 0.66], [0.95, 0.95], [0.99, 0.99], [1, 1]]) for (const size of [40, 100, 400]) {
    const o = outbreaks({ size, dose1, dose2 });
    const share = (f) => o.totals.filter(f).length / o.runs;
    assert.equal(o.runs, RUNS);
    assert.ok(share((t) => t <= o.middle) >= 0.5 && share((t) => t < o.middle) < 0.5, 'half of the runs ended with the middle or fewer');
    assert.ok(share((t) => t >= o.low && t <= o.high) >= 0.9, 'the range holds 9 in 10');
    assert.ok(o.counts[o.middle] > 0, 'some run ended exactly in the middle');
  }
});

test('working in slices gives the same answer as working in one go', () => {
  const g = study(ZAMBIA, { who: true, curve: true }, 300);
  let steps = 0;
  let last = g.next();
  while (!last.done) { steps++; last = g.next(); }
  assert.equal(steps, 300);
  assert.deepEqual(last.value, studyNow(ZAMBIA, { who: true, curve: true }, 300));
  const all = outbreaks(ZAMBIA, 300).totals;
  assert.deepEqual(outbreaks(ZAMBIA, 100, 201).totals, all.slice(200));
});

test('values fixed by a reader are used, and two doses never protect less than one', () => {
  const pic = classroom({ ...ZAMBIA, spread: 20, works1: 0.9, works2: 0.97 }, 5);
  assert.deepEqual([pic.works1, pic.works2, pic.spread], [0.9, 0.97, 20]);
  for (let run = 1; run <= 200; run++) {
    const free = classroom(ZAMBIA, run);
    assert.ok(free.works1 >= SOURCES.oneDose.low && free.works1 <= SOURCES.oneDose.high && free.works2 >= SOURCES.twoDoses.low && free.works2 <= SOURCES.twoDoses.high);
    assert.ok(free.spread >= 12 && free.spread <= 18);
    for (const fixed of [{}, { works1: 0.98 }, { works2: 0.7 }, { works1: 0.95, works2: 0.6 }]) { const p = classroom({ ...ZAMBIA, ...fixed }, run); assert.ok(p.works2 >= p.works1); }
  }
});

test('a school of children aged 6 to 11 takes the coverage of the years in which they were one', () => {
  assert.deepEqual(schoolYears(2025), { in: 2026, from: 2016, to: 2021 });
  const series = [[2015, 0], [2016, 90], [2017, 91], [2018, 92], [2019, 93], [2020, 94], [2021, 95], [2022, 10]];
  assert.equal(yearsAverage(series, 2016, 2021), 93); // 92.5, rounded
  assert.equal(yearsAverage(series.filter(([y]) => y !== 2019), 2016, 2021), null);
});

test('a real outbreak, France 2023, falls inside what the model expects', () => {
  // 643 students: 601 with two doses, 7 with one, 14 with none, and 21 with no record. None of those 21 fell ill, so they are
  // counted with the vaccinated. 49 students caught measles (Benet and others, 2025, doi 10.2807/1560-7917.ES.2025.30.46.2500130).
  const school = { size: 643, dose1: 629 / 643, dose2: 622 / 643 };
  const o = outbreaks(school);
  assert.ok(o.low <= 49 && o.high >= 49, `9 in 10 runs: ${o.low} to ${o.high}`);
  // The page and the method say how often a run gets that far: about 1 in 5, and about half with the spread of the German school.
  const share = (x, runs = 10000) => outbreaks(x, runs).totals.filter((t) => t >= 49).length / runs;
  near(share(school), 0.2, 0.025, 'runs that reach 49');
  near(share({ ...school, spread: SOURCES.inSchool.middle }), 0.5, 0.05, 'with the spread of the German school');
  // Had the 21 had no dose, it would be a little under half.
  near(share({ ...school, dose1: 608 / 643, dose2: 601 / 643 }), 0.45, 0.025, 'with the 21 without a dose');
});

test('at 95%, a vaccine that protects as in one French school makes a large outbreak the rule', () => {
  const at95 = { size: 100, dose1: 0.95, dose2: 0.95 };
  const [usual, french, faster] = [outbreaks(at95), outbreaks({ ...at95, works2: SOURCES.french.early.middle }), outbreaks({ ...at95, spread: SOURCES.inSchool.middle })];
  near(usual.large, 0.35, 0.025, 'published ranges');
  near(french.large, 0.95, 0.025, 'French school');
  assert.deepEqual([usual.middle, french.middle], [6, 20]);
  assert.ok(faster.large > usual.large, 'and so does faster spread');
});

test('with children who pass measles on unevenly, more outbreaks end at once and fewer become large, as the method says', async () => {
  // A simulation of its own. How easily a child passes measles on is drawn from an exponential distribution with the same average.
  const r = rng(20261223);
  const along = (o, at) => o.low + (o.high - o.low) * at;
  const runs = 40000;
  const at95 = (uneven) => {
    let [large, none] = [0, 0];
    for (let k = 0; k < runs; k++) {
      const works = along(SOURCES.twoDoses, r());
      const spread = along(SOURCES.spread, r());
      let open = 5;
      for (let i = 0; i < 95; i++) if (r() >= works) open++;
      let [ill, total] = [1, 0];
      while (ill && open) {
        let escape = 1;
        for (let j = 0; j < ill; j++) escape *= 1 - Math.min(1, (spread * (uneven ? -Math.log(1 - r()) : 1)) / 100);
        let fresh = 0;
        for (let i = 0; i < open; i++) if (r() >= escape) fresh++;
        open -= fresh;
        total += fresh;
        ill = fresh;
      }
      if (total >= 10) large++;
      if (!total) none++;
    }
    return { large: large / runs, none: none / runs };
  };
  const [even, uneven] = [at95(false), at95(true)];
  near(even.large, outbreaks({ size: 100, dose1: 0.95, dose2: 0.95 }).large, 0.03, 'the same model as the page');
  assert.ok(uneven.none > even.none + 0.1, 'more outbreaks end at once');
  // In this distribution the most infectious fifth causes 0.2 · (1 + ln 5) = 52% of all infections.
  near(0.2 * (1 + Math.log(5)), 0.5, 0.03, 'half of all infections');
  const { methods } = await import('../src/lib/methods.ts');
  const says = methods.find((m) => m.id === 'classroom').assumes.find((x) => x.startsWith('Every ill child passes measles on equally easily.'));
  const [, few, usual] = /large outbreak in about (\d+) in 100 runs instead of about (\d+)\.$/.exec(says);
  near(uneven.large, few / 100, 0.025, 'uneven');
  near(even.large, usual / 100, 0.025, 'even');
});

test('the page opens with a run that ended in the middle', () => {
  for (const setup of [ZAMBIA, CHAD, { size: 400, dose1: 0.63, dose2: 0.25 }, { size: 40, dose1: 0.99, dose2: 0.99 }]) {
    const { here, who } = studyNow(setup, { who: true });
    const run = middleRun(here, who);
    assert.equal(classroom(setup, run).total, here.middle);
    assert.ok(Math.abs(classroom(atWho(setup), run).total - who.middle) <= Math.max(3, setup.size / 40));
  }
});
