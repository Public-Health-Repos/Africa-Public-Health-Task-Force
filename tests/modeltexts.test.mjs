/**
 * The words about the models quote numbers that the models worked out. If a model changes, a text that still
 * tells the old story fails here, before anybody reads it.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { models, defaults, malariaPath, seirPath, siwrPath } from '../src/models/registry.ts';
import { doubtRuns, doubtSummary } from '../src/lib/labruns.ts';

const text = (id) => readFileSync(new URL(`../src/content/models/${id}.md`, import.meta.url), 'utf8');
const button = (def, label) => {
  const s = def.scenarios.flatMap((g) => g.items).find((i) => i.label === label);
  assert.ok(s, `no button is called "${label}"`);
  return s.values;
};
const run = (def, ...values) => def.run(Object.assign(defaults(def), ...values));
/** The number of people in "20,900 infected". */
const infected = (def, ...values) => run(def, ...values).main.replace(/ infected$/, '');
const has = (page, ...parts) => { for (const p of parts) assert.ok(page.includes(p), `the text no longer says "${p}"`); };

test('when the response starts: the runs the text describes give the numbers it names', () => {
  const page = text('seir-response-timing');
  const { seir } = models;
  has(page, '*Early: day 14*', '*Day 40*', '*Early but weak*');
  has(page, `about ${infected(seir, button(seir, 'Early: day 14'))} people infected, the second with about ${infected(seir, button(seir, 'Day 40'))}.`);
  const weak = button(seir, 'Early but weak');
  assert.equal(weak.start, 14);
  has(page, `about ${infected(seir, weak)} people are infected, then about ${infected(seir, weak, { start: 60 })}.`);
  const p = defaults(seir);
  assert.ok(seirPath({ ...p, ...weak }).total > p.population / 2, 'most people are still infected');
  has(page, `about ${infected(seir, weak, { start: 120 })} people are infected, and the peak is no lower.`);
  const top = (o) => Math.max(...o.curve);
  assert.ok(top(seirPath({ ...p, ...weak, start: 120 })) > 0.99 * top(seirPath({ ...p, ...weak }, { respond: false })), 'the late start leaves the peak as it is');
  for (const l of ['Early: day 14', 'Day 40']) assert.match(run(seir, button(seir, l)).say, /The outbreak is not over by then\.$/, `${l}: the text says that it is not over`);
  // "Each week of waiting costs more than the last", early in an outbreak.
  const totals = [0, 7, 14, 21, 28, 35, 42, 49].map((start) => seirPath({ ...p, start }).total);
  const cost = totals.slice(1).map((t, i) => t - totals[i]);
  cost.slice(1).forEach((c, i) => assert.ok(c > cost[i], `week ${i + 2}: ${c} after ${cost[i]}`));
});

test('cholera and a flood: the same', () => {
  const page = text('cholera-water-and-flood');
  const { cholera } = models;
  const flood = button(cholera, 'Flood on day 40');
  const late = button(cholera, 'Water and vaccine');
  const early = button(cholera, 'The same, from day 20');
  has(page, '*Flood on day 40*', '*Water and vaccine*', '*The same, from day 20*', `on day ${late.start}`);
  assert.deepEqual({ ...early, start: 0 }, { ...late, start: 0 }, 'only the day differs');
  assert.ok(early.start < flood.floodDay && flood.floodDay < late.start, 'one before the flood, one after');
  has(page, `About ${infected(cholera, flood, late)} people are infected in the year.`, `leave about ${infected(cholera, flood, early)} people infected.`);
  // The start and the flood are told apart: the same two starts with no flood, and what the flood adds to each.
  has(page, `about ${infected(cholera, early)} people instead of ${infected(cholera, late)}.`);
  const total = (...values) => siwrPath(Object.assign(defaults(cholera), ...values)).total;
  const adds = (start) => Number((total(flood, start) - total(start)).toPrecision(3)).toLocaleString('en-GB');
  has(page, `The flood adds about ${adds(early)} people when the response starts on day ${early.start}, and about ${adds(late)} when it starts on day ${late.start}.`);
});

test('coverage is not protection: the same', () => {
  const page = text('malaria-effective-coverage');
  const def = models['malaria-nets'];
  const p = defaults(def);
  assert.equal(p.usage, 80);
  has(page, '*People sleeping under a net* at 80%', '*Nets still intact* from 95% down to 50%');
  const at = (intact) => malariaPath(p, (p.usage / 100) * (intact / 100));
  has(page, `leads to ${at(95).Rc.toFixed(2)} others, and then to ${at(50).Rc.toFixed(2)}.`);
  has(page, `After three years ${Math.round(at(50).share.at(-1) * 100)} in 100 people carry the parasite, instead of fewer than 1 in 100.`);
  assert.ok(at(95).share.at(-1) < 0.01);
  has(page, `With 5 in 10, ${Math.round(malariaPath({ ...p, c: 0.5 }, (p.usage / 100) * 0.5).share.at(-1) * 100)} in 100 people would carry the parasite after three years, not ${Math.round(at(50).share.at(-1) * 100)}.`);
});

test('the detection sandbox: the same, with the luck of 200 runs', () => {
  const page = text('outbreak-detection-sandbox');
  const { detection } = models;
  const slow = button(detection, 'Small and slow');
  const [three, two] = ['Standard: 3 SD', 'Sensitive: 2 SD'].map((l) => ({ ...slow, ...button(detection, l) }));
  has(page, '*Small and slow*', '*Standard: 3 SD*', '*Sensitive: 2 SD*');
  const alarms = (values) => run(detection, values).readouts.find((r) => r.label === 'False alarms').value;
  for (const v of [three, two]) assert.match(run(detection, v).say, /in its sixth week/);
  has(page, 'in its sixth week', `raises ${alarms(three)} false alarms, the sensitive rule ${alarms(two)}.`);
  const found = (values) => { const p = { ...defaults(detection), ...values }; return doubtSummary(detection, p, [...doubtRuns(detection, p)]).hits; };
  has(page, `in ${found(three)} of 200 runs, and the sensitive rule in ${found(two)}.`);
  // The same rules in the same weeks when no case is added: what luck alone gives.
  has(page, `in ${found({ ...three, size: 1 })} of 200 runs with the standard rule, and in ${found({ ...two, size: 1 })} with the sensitive rule.`);
});

test('no sentence about the models is longer than 25 words, and every name in italics is on the page', () => {
  for (const [id, engine] of [['seir-response-timing', 'seir'], ['cholera-water-and-flood', 'cholera'], ['malaria-effective-coverage', 'malaria-nets'], ['outbreak-detection-sandbox', 'detection']]) {
    const [, head, body] = text(id).split(/^---$/m);
    const lines = [...head.matchAll(/^\s*(?:- |summary: |question: )"(.*)"$/gm)].map((m) => m[1]).concat(body.split('\n'));
    for (const s of lines.join('\n').replace(/\]\([^)]*\)/g, ']').split(/(?<=[.!?:])\s+|\n/)) {
      const words = s.split(/\s+/).filter((w) => /\w/.test(w)).length;
      assert.ok(words <= 25, `${id}: ${words} words: ${s}`);
    }
    const def = models[engine];
    const names = [...def.params.map((p) => p.label), ...def.scenarios.flatMap((g) => g.items.map((i) => i.label)), 'Keep this run', 'Show the doubt'];
    for (const [, name] of body.replace(/\*\*[^*]+\*\*/g, '').matchAll(/(?<!\*)\*([^*\n]+)\*(?!\*)/g)) if (!name.startsWith('Updated')) assert.ok(names.includes(name), `${id}: nothing on the page is called "${name}"`);
  }
});
