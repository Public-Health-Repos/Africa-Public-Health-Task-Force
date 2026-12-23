import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plainPath } from '../src/lib/match.ts';

test('an address with capitals, accents or spaces is written the way ours are', () => {
  for (const [from, to] of [['TB/', 'tb/'], ['Watch/Countries/ZMB/', 'watch/countries/zmb/'], ['Côte d’Ivoire/', 'cote-divoire/'], ["Côte d'Ivoire/", 'cote-divoire/'], ['São Tomé and Príncipe/', 'sao-tome-and-principe/'], ['data/malaria_deaths.CSV', 'data/malaria_deaths.csv'], ['', '']]) assert.equal(plainPath(from), to);
  for (const same of ['tb/', 'watch/countries/zmb/brief/', '404.html']) assert.equal(plainPath(same), same);
});
