// Every measure on the site has its own sentence, about the right people and with the right unit.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { nameInText, unitInText, words } from '../src/lib/measures.ts';
import { fill } from '../src/lib/say.ts';

const { indicators } = JSON.parse(fs.readFileSync(new URL('../src/data/generated/indicators.json', import.meta.url)));
const all = Object.values(indicators);
const isCount = (m) => /^(reported cases|estimated deaths|people)$/.test(m.unit);

test('every measure has its sentence, and nothing is written for a measure that is gone', () => {
  assert.deepEqual(all.map((m) => m.key).filter((k) => !words[k]), []);
  assert.deepEqual(Object.keys(words).filter((k) => !indicators[k]), []);
  for (const m of all) assert.equal(!!words[m.key].count, isCount(m), m.key);
  for (const m of all) assert.equal(!!words[m.key].says, !isCount(m), m.key);
});
test('the sentence has a figure, a year, and no gap left open', () => {
  for (const m of all) {
    const w = words[m.key];
    const c = w.count;
    const texts = c ? [c.all, c.one, c.none] : [w.says];
    for (const t of texts) {
      assert.match(t, /\{y\}/, m.key);
      if (t !== c?.none) assert.match(t, /\{v\}/, m.key);
      for (const v of ['1', '12'])
        for (const who of w.who ?? ['']) assert.doesNotMatch(fill(t, { v, y: '2025', who, place: 'Kenya', where: 'in Africa', group: '49 countries' }), /[{}|]|undefined| {2}/, m.key);
    }
  }
});
test('the unit in the sentence is the unit of the data', () => {
  const per = (s) => s.match(/1[\d,]*000/)?.[0] ?? '';
  for (const m of all.filter((m) => !isCount(m))) {
    const w = words[m.key];
    assert.equal(w.unit === '%', m.unit.startsWith('%'), `${m.key}: ${m.unit}`);
    assert.equal(w.says.includes('{v}%'), m.unit.startsWith('%'), m.key);
    assert.equal(per(w.unit), per(m.unit), m.key);
    assert.equal(per(w.says), per(m.unit), m.key);
  }
});
test('where WHO gives women and men apart, the sentence says who it is about', () => {
  for (const m of all.filter((m) => m.sex)) {
    const w = words[m.key];
    assert.ok(w.who && w.says.includes('{who}'), m.key);
    assert.equal(new Set(w.who).size, 3, m.key);
  }
});
test('estimates say how their change is given', () => {
  for (const m of all.filter((m) => m.kind === 'estimate')) {
    const by = words[m.key].change?.by;
    assert.ok(by, m.key);
    // A percentage of a percentage misleads: "up 13%" and "up 13 points" are not the same.
    if (m.unit.startsWith('%')) assert.equal(by, 'difference', m.key);
  }
});
test('names and units read well inside a sentence', () => {
  assert.equal(nameInText(indicators.malaria_deaths), 'malaria deaths');
  assert.equal(nameInText(indicators.hiv_prevalence), 'HIV prevalence, ages 15 to 49');
  assert.equal(nameInText(indicators.dtp3), 'DTP3 vaccine coverage');
  assert.equal(unitInText('cases per 1,000 population at risk'), 'Cases per 1,000 people at risk');
  assert.equal(unitInText('per 100,000 population'), 'Number per 100,000 people');
});
