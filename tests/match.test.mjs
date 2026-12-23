import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plainPath, searchedFor, asksFor } from '../src/lib/match.ts';

test('an address with capitals, accents or spaces is written the way ours are', () => {
  for (const [from, to] of [['TB/', 'tb/'], ['Watch/Countries/ZMB/', 'watch/countries/zmb/'], ['Côte d’Ivoire/', 'cote-divoire/'], ["Côte d'Ivoire/", 'cote-divoire/'], ['São Tomé and Príncipe/', 'sao-tome-and-principe/'], ['data/malaria_deaths.CSV', 'data/malaria_deaths.csv'], ['', '']]) assert.equal(plainPath(from), to);
  for (const same of ['tb/', 'watch/countries/zmb/brief/', '404.html']) assert.equal(plainPath(same), same);
});

test('a wrong address is read from its end, and the folder the site stands in is not part of the question', () => {
  const root = '/Africa-Public-Health-Task-Force/';
  for (const at of ['/', root]) {
    assert.deepEqual(searchedFor(`${at}zambai/`, at), ['zambai', 'zambai'], at);
    assert.equal(searchedFor(`${at}watch/countries/zambai/brief/`, at)[0], 'zambai', at);
    assert.equal(searchedFor(`${at}maleria.html`, at)[0], 'maleria', at);
    assert.deepEqual(searchedFor(at, at), [], at);
  }
  assert.ok(!searchedFor(`${root}zambai/`, root).some((t) => /task|force|public/.test(t)));
  assert.equal(searchedFor('/sierra-leon/')[0], 'sierra leon');
});

test('an address may name its countries by code or by name, in one list or one by one', () => {
  const places = [['ZMB', 'Zambia'], ['NGA', 'Nigeria'], ['NER', 'Niger'], ['CIV', 'Côte d’Ivoire'], ['GNB', 'Guinea-Bissau'], ['STP', 'São Tomé and Príncipe']];
  const asked = (q) => asksFor(new URLSearchParams(q), places);
  assert.deepEqual(asked('c=ZMB,NGA'), ['ZMB', 'NGA']);
  assert.deepEqual(asked('c=nga&c=zmb&c=NGA'), ['NGA', 'ZMB'], 'in the order of the address, each once');
  assert.deepEqual(asked('c=zambia'), ['ZMB']);
  assert.deepEqual(asked('c=niger'), ['NER'], 'Niger is not Nigeria');
  for (const form of ['Côte d’Ivoire', "cote d'ivoire", 'cote-divoire', 'cote-d-ivoire', 'COTE+DIVOIRE']) assert.deepEqual(asked(new URLSearchParams({ c: form }).toString()), ['CIV'], form);
  assert.deepEqual(asked('c=guinea-bissau,sao-tome-and-principe'), ['GNB', 'STP']);
  assert.deepEqual(asked('c=atlantis,,&x=ZMB'), []);
  assert.deepEqual(asked(''), []);
  // Where a page names countries by a code in small letters, that is what comes back.
  assert.deepEqual(asksFor(new URLSearchParams('c=ZMB'), [['zmb', 'Zambia']]), ['zmb']);
});
