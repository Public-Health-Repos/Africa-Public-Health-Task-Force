import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { capitalOf, areaWords, hasSurvey } from '../src/lib/gazetteer.ts';

const countries = JSON.parse(fs.readFileSync(new URL('../src/data/countries.json', import.meta.url), 'utf8'));
const areas = JSON.parse(fs.readFileSync(new URL('../src/data/areas.json', import.meta.url), 'utf8'));
const by = (iso) => countries.find((c) => c.iso3 === iso);

test('the city in our data is not called the capital where it is not one', () => {
  assert.equal(capitalOf(by('CIV')).name, 'Yamoussoukro');
  assert.equal(capitalOf(by('BDI')).name, 'Gitega');
  assert.equal(capitalOf(by('GNQ')).name, 'Ciudad de la Paz');
  assert.deepEqual(capitalOf(by('ZMB')), { name: 'Lusaka' });
  // When countries.json itself moves to the capital, the note about the other city has to go.
  for (const iso of ['CIV', 'BDI', 'GNQ']) assert.notEqual(by(iso).city, capitalOf(by(iso)).name, iso);
});

test('areas are called what most of them are', () => {
  // Lists of our own: the names in areas.json follow each country's newest map and can change.
  const words = (...kinds) => areaWords(kinds.flatMap(([n, type]) => Array(n).fill(type)));
  assert.deepEqual(words([10, 'Province']), { one: 'province', all: '10 provinces' });
  assert.deepEqual(words([47, 'County']), { one: 'county', all: '47 counties' });
  assert.deepEqual(words([2, 'City'], [8, 'Province']), { one: 'province', all: '10 areas' });
  assert.deepEqual(words([1, 'District'], [8, 'Region']), { one: 'region', all: '9 areas' });
  assert.deepEqual(words([22, 'Municipality']), { one: 'municipality', all: '22 municipalities' });
  for (const c of countries) assert.match(areaWords((areas[c.iso3]?.areas ?? []).map((a) => a.type)).all, /^\d+ [a-z- ]+s$/, c.iso3);
});

test('survey results are promised only when a survey is from 2010 or later', () => {
  assert.equal(hasSurvey(undefined), false);
  assert.equal(hasSurvey({ a: { year: 2006 } }), false);
  assert.equal(hasSurvey({ a: { year: 2006 }, b: { year: 2014 } }), true);
});
