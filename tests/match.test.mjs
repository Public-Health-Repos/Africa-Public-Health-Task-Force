import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plainPath, searchedFor } from '../src/lib/match.ts';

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
