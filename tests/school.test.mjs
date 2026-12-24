/** The page "Measles in one school": every child is drawn once, every sentence is whole, and the bars add up. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SOURCES, atWho, classroom, doses, middleRun, outbreaks, schoolYears, studyNow, summary, unprotected, yearsAverage } from '../src/lib/measles.ts';
import {
  CAMPAIGN_LINE, FRENCH, SIZES, STATES, about, aboutPct, answerText, at95Text, barsSVG, childText, coverageText, curveNote, curveSpec, curveText, dosesText, facts, fieldSVG, groupCounts, groupName, groups, guestOf, leftOver, markedText, narrowNames, placeWords,
  openIn, overAt, ownValues, pathsOf, pictureText, planOf, presets, roundText, runName, soFar, sourceOf, stateOf, titleOf, underText,
} from '../src/lib/school.ts';

const read = (f) => JSON.parse(readFileSync(new URL(`../src/data/${f}`, import.meta.url)));
const { mcv1, mcv2 } = read('generated/indicators.json').indicators;
const countries = read('countries.json');
const newest = Math.max(...countries.map((c) => mcv1.series[c.iso3]?.at(-1)[0] ?? 0));
const years = { ...schoolYears(newest), latest: newest };
const places = countries.flatMap(({ iso3: iso, name }) => {
  const [a, b] = [mcv1.series[iso] ?? [], mcv2.series[iso] ?? []];
  const [d1, d2] = [yearsAverage(a, years.from, years.to), yearsAverage(b, years.from, years.to)];
  if (d1 == null || d2 == null || !a.length || !b.length) return [];
  const few = d2 === 0 && b.some(([y, v]) => y >= years.from && y <= years.to && v > 0);
  return [{ iso, name, d1, d2: Math.min(d1, d2), l1: Math.round(a.at(-1)[1]), l2: Math.round(b.at(-1)[1]), ...(few ? { few } : {}), runs: [1, 1, 1] }];
});
/** One country by its code. WHO could leave it out one day: then its name stands with the figures of the first country in the list. */
const named = (iso) => places.find((p) => p.iso === iso) ?? { ...places[0], iso, name: countries.find((c) => c.iso3 === iso).name };
const setup = (d1, d2, size = 100, camp = 0) => ({ size, dose1: d1 / 100, dose2: d2 / 100, camp: camp / 100 });
/** A sentence a reader can be shown: no hole in it, one full stop at its end, no figure without its noun. */
const whole = (text, what) => {
  assert.ok(text.length > 0, `${what}: empty`);
  assert.doesNotMatch(text, /undefined|NaN|null|Infinity|\[object|  |\.\.|,\.| \.|\b1 children\b/, `${what}: ${text}`);
};
const sentence = (text, what) => { whole(text, what); assert.match(text, /^[A-Z“][^]*[.?]$/, `${what}: ${text}`); };

test('the page has what it needs, with a country or two that WHO has no recent figure for', () => {
  assert.equal(countries.length, 54);
  // All 54 today. A country without a figure stands in the list as "no recent estimate" and cannot be chosen.
  assert.ok(places.length >= 48, `without: ${countries.filter((c) => !places.some((p) => p.iso === c.iso3)).map((c) => c.name)}`);
  for (const p of places) assert.ok(p.d2 <= p.d1 && p.d1 <= 100 && p.d2 >= 0, p.name);
});

test('every sentence is whole, for every country, at its average and its latest coverage', () => {
  for (const p of places) {
    for (const x of presets(p, years)) {
      const src = sourceOf(p, x.d1, x.d2, years);
      assert.ok(x.d2 <= x.d1, `${p.name} ${x.id}`);
      for (const camp of [0, 50]) {
        const says = coverageText(p, x.d1, x.d2, years, camp);
        sentence(says.main, `${p.name} ${x.id}`);
        sentence(says.note, `${p.name} ${x.id} note`);
        whole(titleOf(p, src, camp), p.name);
        whole(dosesText(x.d1, x.d2, camp), p.name);
        // The coverage in use is always in the sentence, as a number or in words.
        if (src === 'real' || src === 'latest') assert.ok(says.main.includes(String(x.d1)), says.main);
        if (src === 'real') assert.ok(says.note.includes(`${years.from} to ${years.to}`), says.note);
        // The average of six years is ours. The yearly estimates are made by WHO and UNICEF.
        assert.doesNotMatch(says.main + says.note, /WHO’s (average|figures?)/);
        assert.equal(says.note.includes('Added: a campaign for 50%.'), camp === 50, says.note);
        assert.equal(/ \+ campaign$|^Campaign only$/.test(titleOf(p, src, camp)), camp === 50);
        // Over a narrow school there is room for the campaign or for the doses. The name is never longer than without a campaign.
        const slim = narrowNames(p, src, { d1: x.d1, d2: x.d2, camp });
        whole(slim.title, p.name);
        assert.ok(slim.doses.includes(camp ? '50%' : `${x.d1}%`), slim.doses);
        assert.ok(slim.title.length <= Math.max(13, titleOf(p, src).length) && slim.doses.length <= 24, `${slim.title} / ${slim.doses}`);
        // Nor does the note above the schools grow, so nothing under it moves while the reader adds a campaign.
        assert.ok(Math.abs(says.note.length - coverageText(p, x.d1, x.d2, years).note.length) <= 1);
      }
    }
  }
});

test('a country without a second dose is said to have none, and one with a few is not', () => {
  const of = (iso) => { const p = places.find((x) => x.iso === iso); return coverageText(p, p.d1, p.d2, years).main; };
  const none = { iso: 'X', name: 'X', d1: 42, d2: 0, l1: 68, l2: 52, runs: [] };
  assert.equal(coverageText(none, 42, 0, years).main, 'In X, about 42 in 100 children had one measles dose from routine services and none had two.');
  assert.equal(coverageText({ ...none, few: true }, 42, 0, years).main, 'In X, about 42 in 100 children had a first measles dose from routine services and fewer than 1 had both.');
  for (const p of places) if (p.d2 === 0) assert.match(of(p.iso), p.few ? /fewer than 1 had both/ : /had one measles dose from routine services and none had two\.$/);
});

test('campaign doses are said to be left out on the first screen, and their size and source are given', async () => {
  for (const p of places) {
    const says = coverageText(p, p.d1, p.d2, years);
    assert.match(says.main, / from routine services /, p.name);
    assert.match(says.note, /\. Campaigns are not counted, so the real risk can be much lower\. WHO’s 95% counts every dose\.$/, p.name);
    // The reader’s own campaign does not make the real ones count. It takes just as much room, so nothing below it moves.
    const more = coverageText(p, p.d1, p.d2, years, 50).note;
    assert.match(more, /\. Added: a campaign for 50%\. The real ones are still not counted\. WHO’s 95% counts every dose\.$/, p.name);
    assert.ok(Math.abs(more.length - says.note.length) <= 1, p.name);
    // At WHO’s level the note only gives the country’s own average, and says nothing about the risk of this school. A country may be at that level itself.
    const own = ['real', 'latest'].includes(sourceOf(p, 95, 95, years));
    assert.match(coverageText(p, 95, 95, years).note, own ? /WHO’s 95% counts every dose\./ : /\. Campaigns are not counted\.$/, p.name);
  }
  const { methods } = await import('../src/lib/methods.ts');
  const m = methods.find((x) => x.id === 'classroom');
  const size = 'Campaigns reached about 341 million people in WHO’s African Region from 2017 to 2021';
  assert.ok(m.assumes.some((x) => x.includes(size)), 'in the assumptions');
  assert.match(readFileSync(new URL('../src/lib/limits.ts', import.meta.url), 'utf8'), /Campaign doses count only if you add them/, 'in the limits');
  assert.ok(m.refs.some((r) => r.url === 'https://doi.org/10.15585/mmwr.mm7236a3'), 'with the report it comes from');
  // The visible line names the campaign first, and changes once the reader has added one.
  assert.match(m.line, /^Assumes no child had a campaign dose or measles before/);
  assert.match(CAMPAIGN_LINE, /^Assumes that a campaign reached children by chance/);
});

test('every invitation to the page says that it is a simulation', async () => {
  const text = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
  const { launches } = await import('../src/data/launches.ts');
  const { sections } = await import('../src/site.ts');
  const page = text('pages/models/measles-school.astro');
  const said = {
    'the list of new things': launches.find((x) => x.href === '/models/measles-school/').text,
    'the menu': sections.flatMap((s) => s.pages).find((x) => x.href === '/models/measles-school/').hint,
    'the home page': /'\/models\/measles-school\/'\).*?text: '([^']+)'/.exec(text('pages/index.astro'))[1],
    'the description for search engines': /description="([^"]+)"/.exec(page)[1],
    // The line above the title is hidden on a phone, so these words stand before the lede there.
    'the top of the page on a phone': /<PageHero[^>]* said="([^"]+)"/.exec(page)[1],
  };
  for (const [where, words] of Object.entries(said)) assert.match(words, /\bsimulation\b/i, where);
});

test('the method gives the ranges the simulation draws from, and what it knows about them', async () => {
  const { methods } = await import('../src/lib/methods.ts');
  const m = methods.find((x) => x.id === 'classroom');
  const whole = (v) => Math.round(v * 100);
  const one = `${whole(SOURCES.oneDose.low)} to ${whole(SOURCES.oneDose.high)}`;
  const two = [SOURCES.twoDoses.low, SOURCES.twoDoses.high].map((v) => (v * 100).toFixed(1)).join(' to ');
  assert.ok(m.steps.some((x) => x.includes(`${one} in 100 children and two protect ${two}.`) && x.includes(`infects ${SOURCES.spread.low} to ${SOURCES.spread.high} others`)), 'the steps have the exact ranges');
  // For one dose the page uses the better-checked results only. The range of all results stands beside it.
  assert.ok(m.assumes.some((x) => x.includes(one) && x.includes(`In all results for one dose together it was ${whole(SOURCES.oneDose.all.low)} to ${whole(SOURCES.oneDose.all.high)}.`)));
});

test('the words on the curve stand clear of the lines, of the points and of each other', () => {
  // Two falling lines, as the simulation draws them: without a campaign and, lower, with one.
  const plain = Array.from({ length: 101 }, (_, x) => (x < 90 ? 0.9 - 0.004 * x : 0.54 - 0.045 * (x - 90)));
  const camp = plain.map((v) => v * 0.6);
  const [sx, sy] = [(v) => 40 + v * 4, (v) => 230 - v * 2];
  for (const lines of [[plain], [camp, plain]]) for (let d2 = 0; d2 <= 90; d2 += 5) {
    const points = [{ x: 95, share: plain[95], words: 'At 95%: about 30%' }, { x: d2, share: lines[0][d2], words: 'With the campaign: about 45%' }];
    const spots = placeWords(points, lines, sx, sy);
    const boxes = spots.map((s) => [s.x, s.x + s.w, s.y - 11, s.y + 3]);
    const meet = ([l, r, t, b], [l2, r2, t2, b2]) => l < r2 && r > l2 && t < b2 && b > t2;
    assert.ok(!meet(boxes[0], boxes[1]), `words on words at ${d2}`);
    for (const box of boxes) {
      assert.ok(box[0] >= sx(0) && box[1] <= sx(100) + 0.01 && box[2] >= sy(100) && box[3] <= sy(0), `outside at ${d2}`);
      for (const line of lines) for (let i = 0; i < 100; i++) assert.ok(!meet(box, [sx(i), sx(i + 1), sy(line[i] * 100), sy(line[i + 1] * 100)]), `words on a line at ${d2}, ${i}`);
      for (const p of points) assert.ok(!meet(box, [sx(p.x) - 5, sx(p.x) + 5, sy(p.share * 100) - 5, sy(p.share * 100) + 5]), `words on a point at ${d2}`);
    }
  }
});

test('a latest second dose above the first is explained, because in one school it cannot be', () => {
  const p = { iso: 'X', name: 'X', d1: 90, d2: 55, l1: 80, l2: 81, runs: [] };
  const x = presets(p, years).find((c) => c.id === 'latest');
  assert.deepEqual([x.d1, x.d2], [80, 80]);
  assert.match(coverageText(p, 80, 80, years).note, /80 and 81.*different years.*both are 80 here/);
});

test('each ready-made coverage is recognised as itself, and anything else is the reader’s own', () => {
  for (const p of [...places, null]) {
    const all = presets(p, years);
    for (const x of all) {
      const id = sourceOf(p, x.d1, x.d2, years);
      // Two of them can be the same numbers. Then the first one counts.
      assert.deepEqual([x.d1, x.d2], (({ d1, d2 }) => [d1, d2])(all.find((c) => c.id === id)), `${p?.name} ${x.id}`);
    }
    assert.equal(sourceOf(p, 37, 21, years), 'own');
  }
  // One dose and both doses reach the same children, so what differs between the two schools is the second dose alone.
  const [who, one] = ['who', 'one'].map((id) => presets(places[0], years).find((c) => c.id === id));
  assert.deepEqual([who.d1, who.d2, one.d1, one.d2], [95, 95, 95, 0]);
  sentence(coverageText(null, 37, 21, years).main, 'own');
  sentence(coverageText(null, 37, 21, years).note, 'own note');
  assert.equal(titleOf(null, 'own'), 'Your coverage');
});

test('the answer reads well for nobody, one, many and the same number', () => {
  const p = named('ZMB');
  const o = summary([0, 1, 1, 5, 9], 100);
  const say = (here, there, out = o, d = { d1: 94, d2: 66 }, src = 'real', who = p, bare = null) => { const a = answerText(here, there, out, 100, d, who, src, bare); return [a.run, a.half, a.other].filter(Boolean).join(' '); };
  assert.equal(say(12, 6), 'In this run, 12 of 100 children caught measles. In half of all runs, 1 or fewer did. With both doses for 95 in 100 and the same luck, 6 would have.');
  assert.match(say(0, 0), /^In this run, nobody else caught measles\..*just as many would have\.$/);
  assert.match(say(1, 0), /^In this run, 1 of 100 children caught measles\..*nobody else would have\.$/);
  assert.match(say(3, 4, o, { d1: 99, d2: 99 }), /95 in 100 instead of 99 and the same luck, 4 would have\.$/);
  assert.match(say(6, 6, o, { d1: 95, d2: 95 }), /Zambia is at WHO’s 95%, so the two schools are the same\.$/);
  assert.match(say(6, 6, o, { d1: 95, d2: 95 }, 'who'), /This school is at WHO’s 95%, so the two schools are the same\.$/);
  assert.match(say(0, 0, summary([0, 0, 0, 4], 100)), /In at least half of all runs, nobody else did\./);
  // With a campaign, the same run without it comes first.
  const with50 = (d1, d2, bare, there = 6, src = 'real') => say(5, there, o, { d1, d2, camp: 50 }, src, p, bare);
  assert.match(with50(94, 66, 12), /did\. The same run without the campaign: 12\. At WHO’s 95%: 6\.$/);
  assert.match(with50(99, 99, 12, 0), /At WHO’s 99%: 0\.$|At WHO’s 95%: 0\.$/);
  assert.match(with50(95, 95, 6, 6, 'who'), /did\. The same run without the campaign: 6\.$/);
  // Before the 2,000 schools have been counted, nothing is said about them.
  assert.doesNotMatch(say(12, 6, null), /half/);
});

test('a chance is given to the nearest 5 in 100, and never called none or certain unless it is', () => {
  assert.equal(about(0), 'none of them');
  assert.equal(about(0.0004), 'fewer than 5 in 100');
  assert.equal(about(0.0249), 'fewer than 5 in 100');
  assert.equal(about(0.026), 'about 5 in 100');
  assert.equal(about(0.341), 'about 35 in 100');
  assert.equal(about(0.974), 'about 95 in 100');
  assert.equal(about(0.9996), 'more than 95 in 100');
  assert.equal(about(1), 'all of them');
  assert.deepEqual([0, 0.01, 0.341, 0.99, 1].map(aboutPct), ['0%', 'under 5%', 'about 35%', 'over 95%', '100%']);
});

test('every child has a seat of its own, inside the walls, clear of the door and the hall', () => {
  for (const size of SIZES) for (const wide of [false, true]) {
    const p = planOf(size, wide);
    assert.equal(p.seats.length, size);
    const far = ([a, b], [c, d]) => Math.hypot(a - c, b - d);
    p.seats.forEach((s, i) => {
      assert.ok(s[0] > 12 && s[0] < p.w - 12 && s[1] > 12 && s[1] < p.h - 24, `${size}: seat ${i} at ${s}`);
      assert.ok(far(s, p.hall) >= 16 && far(s, p.door) >= 18, `${size}: seat ${i} too near the first child`);
      for (let j = i + 1; j < size; j++) assert.ok(far(s, p.seats[j]) >= 19.99, `${size}: seats ${i} and ${j}`);
    });
  }
});

/** How many shapes a path holds: every shape starts with one outer move. */
const shapes = { two: 3, one: 1, open: 2, ill: 2, been: 1 };
test('every child is drawn once in every round, and the counts under the picture are those of the picture', () => {
  for (const [size, d1, d2] of [[40, 63, 25], [100, 94, 66], [100, 0, 0], [400, 54, 8]]) {
    const s = setup(d1, d2, size);
    const plan = planOf(size);
    for (const run of [1, 17, 305]) {
      const p = classroom(s, run);
      for (let r = -1; r <= overAt(p); r++) {
        const paths = pathsOf(p, r, plan);
        const drawn = Object.fromEntries(STATES.map(({ id }) => [id, (paths[id].match(/M/g) ?? []).length / shapes[id]]));
        assert.equal(Object.values(drawn).reduce((a, b) => a + b, 0), size, `${size} children, run ${run}, round ${r}`);
        assert.equal(drawn.ill + drawn.been, soFar(p, r));
        assert.equal(drawn.ill, r < 1 ? 0 : p.generations[r] ?? 0);
        assert.equal(drawn.open, openIn(p) - soFar(p, r));
        for (const { id } of STATES) assert.equal(drawn[id], p.children.filter((c) => stateOf(c, r) === id).length);
      }
      assert.equal(soFar(p, overAt(p)), p.total);
      assert.equal(guestOf(-1, plan).state, 'ill');
      assert.equal(guestOf(1, plan).state, 'been');
      const svg = fieldSVG(p, 2, plan, 'x');
      assert.doesNotMatch(svg, /NaN|undefined/);
    }
  }
});

test('the words of a run tell the same story as its picture', () => {
  for (const [d1, d2] of [[94, 66], [42, 0], [95, 95], [0, 0]]) for (let run = 1; run <= 60; run++) {
    const s = setup(d1, d2);
    const [a, b] = [classroom(s, run), classroom(atWho(s), run)];
    for (let r = -1; r <= Math.max(overAt(a), overAt(b)); r++) sentence(roundText(r, a, b, 'Zambia'), `run ${run}, round ${r}`);
    sentence(`${underText(a)[0].toUpperCase()}${underText(a).slice(1)}.`, 'under');
    // Adding up what every child passed on gives everybody who caught it, less those the first child reached.
    let passed = 0;
    a.children.forEach((c, i) => {
      const t = childText(a, i, overAt(a));
      sentence(t, `child ${i}`);
      if (c.caught > 0) assert.match(t, new RegExp(`Fell ill on day ${c.caught * 12}\\. Passed it to`));
      else assert.match(t, c.open ? /Could have caught measles, and did not\.$/ : /doses?: protected\.$/);
      // A screen reader hears the number of the child at the other end of the line.
      const heard = childText(a, i, overAt(a), true);
      sentence(heard, `child ${i}, aloud`);
      if (c.caught > 0) assert.ok(heard.includes(`day ${c.caught * 12}, infected by ${c.by === -1 ? 'the child who walked in' : `child ${c.by + 1}`}.`), heard);
      else assert.equal(heard, t);
      passed += Number(/to (\d+) others/.exec(t)?.[1] ?? (/to one other/.test(t) ? 1 : 0));
    });
    assert.equal(passed, a.total - a.children.filter((c) => c.by === -1).length);
  }
});

test('the text for a screen reader counts every child', () => {
  const s = setup(94, 66);
  const p = classroom(s, 116);
  for (let r = -1; r <= overAt(p); r++) {
    const t = pictureText(p, r, 'Zambia', s);
    whole(t, 'picture');
    const [, both, one, none] = /(\d+) had both doses, (\d+) had one and (\d+) had none/.exec(t).map(Number);
    assert.deepEqual([both, one, none], [66, 28, 6]);
    const [, safe, open] = /(\d+) are protected and (\d+) are not/.exec(t).map(Number);
    const ill = Number(/(\d+) (?:is|are) ill now/.exec(t)?.[1] ?? 0) + Number(/(\d+) (?:has|have) been ill/.exec(t)?.[1] ?? 0);
    assert.equal(safe + open + ill, 100, t);
  }
  // With a campaign, the doses are those the children have after it, and it says how many it reached.
  const more = setup(94, 66, 100, 50);
  const q = classroom(more, 116);
  const t = pictureText(q, -1, 'Zambia + campaign', more);
  whole(t, 'picture with a campaign');
  assert.match(t, /children, one dot each\. A campaign reached 50 of them, and then \d+ had both doses/);
  const after = /then (\d+) had both doses, (\d+) had one and (\d+) had none/.exec(t).slice(1).map(Number);
  assert.deepEqual(after, [2, 1, 0].map((n) => q.children.filter((c) => c.doses === n).length));
  assert.equal(after.reduce((a, b) => a + b, 0), 100);
  for (const [i, c] of q.children.entries()) assert.equal(/the campaign/.test(childText(q, i, 0)), c.camp, childText(q, i, 0));
});

test('the groups cover every result once, and the bars add up to all the runs', () => {
  for (const size of SIZES) {
    const g = groups(size);
    assert.equal(g.length, 21);
    const seen = g.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i));
    assert.deepEqual(seen, Array.from({ length: size + 1 }, (_, i) => i));
    g.forEach((x) => whole(groupName(x), 'group'));
    const o = studyNow(setup(94, 66, size)).here;
    assert.equal(groupCounts(o, size).reduce((a, b) => a + b, 0), o.runs);
  }
});

test('the bars are drawn to one scale, stay inside the drawing, and mark the run on screen', () => {
  const num = (s) => Number(s);
  for (const [d1, d2] of [[94, 66], [0, 0], [99, 99], [42, 0]]) for (const width of [262, 720]) {
    const o = studyNow(setup(d1, d2)).here;
    const counts = groupCounts(o, 100);
    const top = Math.max(...counts) / o.runs;
    const svg = barsSVG(o, 100, width, top, o.middle, 'Simulated');
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
    assert.equal((svg.match(/class="ms-hit"/g) ?? []).length, 21);
    assert.equal((svg.match(/tabindex="0"/g) ?? []).length, 1, 'one bar takes the focus');
    assert.equal((svg.match(/class="ms-bar on"/g) ?? []).length, 1);
    assert.match(svg, new RegExp(`this run ${o.middle}<`));
    assert.match(svg, new RegExp(`middle ${o.middle}<`));
    const highs = [...svg.matchAll(/class="ms-bar[^"]*" data-b="\d+" d="M[\d.]+ [\d.]+v(-?[\d.]+)q0 (-?[\d.]+)/g)].map((m) => -num(m[1]) - num(m[2]));
    const some = counts.filter((n) => n > 0);
    assert.equal(highs.length, some.length);
    some.forEach((n, i) => { const want = Math.max(1.5, (n / o.runs / top) * 104); assert.ok(Math.abs(highs[i] - want) < 0.21, `${highs[i]} for ${want}`); });
    for (const m of svg.matchAll(/ x="([\d.-]+)"[^>]* width="([\d.]+)"/g)) assert.ok(num(m[1]) >= 0 && num(m[1]) + num(m[2]) <= width + 0.5, m[0]);
  }
  assert.doesNotMatch(barsSVG(studyNow(setup(94, 66)).here, 100, 720, 0.3, null, 'x'), /this run/);
});

test('the three facts, the curve and the marker say what was counted', () => {
  const p = named('ZMB');
  const { here, who, curve } = studyNow(setup(p.d1, p.d2), { who: true, curve: true });
  const src = sourceOf(p, p.d1, p.d2, years);
  assert.deepEqual(facts(here).map((f) => f.value), [`${about(here.none)} runs`, `${here.middle} children`, `${here.low} to ${here.high}`]);
  const t = curveText(here, who, 100, p, p, src);
  sentence(t, 'curve');
  assert.ok(t.includes(`10 children or more caught measles in ${about(here.large)} simulated schools`), t);
  assert.ok(t.includes(`that happened in ${about(who.large)}.`), t);
  assert.equal(curveText(who, who, 100, { d1: 95, d2: 95 }, p, 'who').match(/ in 100/g).length, 1, 'at 95% it is not compared with itself');
  // A share of all or none of the runs is a statement about simulated schools too.
  assert.match(curveText({ ...here, large: 1 }, who, 100, p, p, src), /in every simulated school\. /);
  assert.match(curveText({ ...here, large: 0 }, who, 100, p, p, src), /in none of the simulated schools\. /);
  const spec = curveSpec(curve, 100);
  assert.equal(spec.x.length, 101);
  assert.ok(Math.abs(spec.series[0].values[p.d2] / 100 - here.large) < 0.00051, 'the point of the country lies on the curve');
  for (const d of [0, 42, 94, 100]) for (const camp of [0, 50]) sentence(curveNote(d, camp), 'curve note');
  assert.match(leftOver(), /about 94 in 100 .* In the school at 95%, 5 in 100 had none\. So about 11 in 100 can still catch/);
  assert.match(leftOver(63, { v1: null, v2: FRENCH }), /about 83 in 100 .* So about 21 in 100 can still catch/);
  sentence(markedText(116, 12, 6, p, p, src), 'marked');
  assert.match(markedText(17, 6, 6, { d1: 95, d2: 95 }, p, 'real'), /6 children in both schools\.$/);
  for (const how of ['middle', 'drawn', 'picked', 'given']) assert.match(runName(1234, how), /^Run 1,234 of 2,000/);
});

test('why outbreaks still grow at 95% follows the first dose of the school, also where it is above 95%', () => {
  for (const p of places) {
    const t = leftOver(p.d1);
    for (const s of t.split(/(?<=\.) /)) sentence(s, p.name);
    // The school at 95% on the page: how many had one dose or none, and how many can still catch measles with the vaccine of the middle study.
    const s = atWho(setup(p.d1, p.d2));
    const { one, none } = doses(s);
    assert.equal(Number(/(\d+) in 100 had only one dose/.exec(t)?.[1] ?? 0), one, `${p.name}: ${t}`);
    assert.equal(Number(/(\d+)(?: in 100)? had none/.exec(t)?.[1] ?? 0), none, `${p.name}: ${t}`);
    assert.ok(t.includes(`So about ${Math.round(100 * unprotected(s))} in 100`), t);
  }
  assert.match(leftOver(99), /In the school at 95%, 4 in 100 had only one dose and 1 had none\. So about 7 in 100/);
  assert.match(leftOver(100), /In the school at 95%, 5 in 100 had only one dose\. So about/);
});

test('a share too small to be one child in 100 is never called none, and none is never called 0', () => {
  // The last one is made up: a year may come in which no country is in this position.
  for (const p of [...places, { ...places[0], d1: 69, d2: 0, l1: 69, l2: 1, few: true }]) for (const x of presets(p, years)) for (const camp of [0, 50]) {
    const says = coverageText(p, x.d1, x.d2, years, camp);
    assert.doesNotMatch(says.main + says.note, /\b0 (with|had) both/, says.note);
    if (p.few) assert.doesNotMatch(says.note, /none with both/, says.note);
  }
  assert.equal(dosesText(69, 0, 0, 'under 1'), 'First dose 69%, both under 1%');
  assert.equal(dosesText(42, 0), 'First dose 42%, both 0%');
});

test('with a campaign, the curve has two lines and the sentences say what it changed', () => {
  const p = named('ETH');
  const d = { d1: p.d1, d2: p.d2, camp: 80 };
  const { here, who, curve, plain } = studyNow(setup(d.d1, d.d2, 100, d.camp), { who: true, curve: true, plain: true });
  const spec = curveSpec(curve, 100, undefined, plain);
  assert.deepEqual(spec.series.map((x) => [x.name, !!x.dashed]), [['Without a campaign (%)', false], ['With the campaign (%)', true]]);
  assert.ok(Math.abs(spec.series[1].values[p.d2] / 100 - here.large) < 0.00051);
  const t = curveText(here, who, 100, d, p, 'real', plain[p.d2]);
  sentence(t, 'curve');
  assert.equal(t, `With Ethiopia’s coverage and the campaign, 10 children or more caught measles in ${about(here.large)} simulated schools. Without the campaign it was ${about(plain[p.d2])}, and with both doses for 95 in 100 it was ${about(who.large)}.`);
  sentence(curveText(here, who, 100, { d1: 95, d2: 95, camp: 80 }, p, 'who', 0.341), 'at 95% with a campaign');
  sentence(markedText(3, 5, 5, { d1: 95, d2: 95, camp: 80 }, p, 'who'), 'marked, at 95% with a campaign');
  assert.match(markedText(3, 5, 6, { d1: 0, d2: 0, camp: 80 }, p, 'none'), /5 children with only the campaign, 6 with 95%\.$/);
});

test('values fixed by the reader are named beside the run, and compared with the published ranges at 95%', () => {
  const none = { r0: null, v1: null, v2: null };
  assert.equal(ownValues(none), '');
  assert.equal(ownValues({ ...none, v2: FRENCH }), 'With the vaccine of one French school.');
  assert.equal(ownValues({ ...none, v2: 90, r0: 30 }), 'With your own values for the vaccine and your own value for the spread.');
  assert.equal(FRENCH, 83);
  const at95 = setup(95, 95);
  const [usual, french] = [outbreaks(at95), outbreaks({ ...at95, works2: FRENCH / 100 })];
  assert.equal(at95Text(french, usual, 100), 'At 95%, the middle run now ends with 20 children ill instead of 6. Outbreaks of 10 or more come in about 95 in 100 simulated schools instead of about 35 in 100.');
  sentence(at95Text(usual, usual, 100), 'no change');
  for (const works2 of [0.5, 0.96, 1]) sentence(at95Text(outbreaks({ ...at95, works2 }), usual, 100), `two doses ${works2}`);
});

test('the page gives the French and the Ugandan outbreak as their reports do', () => {
  const page = readFileSync(new URL('../src/pages/models/measles-school.astro', import.meta.url), 'utf8');
  const { size, two, one, none, unknown, ill } = Function(`return ${/const REAL = (\{[^}]*\})/.exec(page)[1]}`)();
  assert.equal(two + one + none + unknown, size);
  assert.deepEqual([size, two, one, none, unknown, ill], [643, 601, 7, 14, 21, 49]);
  assert.deepEqual(SOURCES.french.early, { middle: 0.83, low: 0.74, high: 0.89 });
  // One outbreak must not stand alone: the studies that found better protection are named beside it, on the page and in the method.
  assert.ok(page.includes('SOURCES.earlyDose.middle'));
  assert.match(readFileSync(new URL('../src/lib/methods.ts', import.meta.url), 'utf8'), /Two other studies found about 95 in 100, even after a first dose before 9 months\. .*very low in quality/);
});

test('the middle run the page opens with is a middle one in both schools', () => {
  for (const p of places.filter((x) => ['ZMB', 'NGA', 'RWA', 'TCD', 'ETH'].includes(x.iso))) {
    const s = setup(p.d1, p.d2);
    const { here, who } = studyNow(s, { who: true });
    const run = middleRun(here, who);
    assert.equal(classroom(s, run).total, here.middle, p.name);
    assert.equal(classroom(atWho(s), run).total, who.middle, p.name);
  }
});

test('the picture that goes with a shared link shows what the model still says', () => {
  // public/og-measles-school.png shows run 305 for 100 children, a first dose of 54% and both doses of 8%, next to 95%. If this fails, draw it again.
  const s = setup(54, 8);
  assert.deepEqual([classroom(s, 305).total, classroom(atWho(s), 305).total], [54, 6]);
  const png = readFileSync(new URL('../public/og-measles-school.png', import.meta.url));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
  assert.ok(png.length < 100_000, 'small enough for a phone on a slow line');
  const page = readFileSync(new URL('../src/pages/models/measles-school.astro', import.meta.url), 'utf8');
  assert.match(page, /image=\{\{ file: '\/og-measles-school\.png', alt: SHARED, card: true \}\}/);
  assert.match(page, /const SHARED = '[^']*first dose of 54% and both doses of 8%, 54 children catch it\. With both doses at 95%, 6 do\.'/);
});
