/** The day, the countries and the end of an outbreak, read from WHO's own sentences (Disease Outbreak News, 2025 and 2026). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readNotices } from '../scripts/lib/parse.mjs';
import { endedIn, eventsNaming, groupNotices, isOver } from '../src/lib/events.ts';

const countries = JSON.parse(readFileSync(new URL('../src/data/countries.json', import.meta.url)));
const NOW = Date.parse('2026-12-23T00:00:00Z');
const row = (id, day, Title, Summary, Overview = '', first = day) => ({ DonId: id, UrlName: id, Title, Summary, Overview, PublicationDate: `${day}T14:00:00Z`, ...(first && { PublicationDateAndTime: `${first}T13:00:00Z` }) });
const read = (...rows) => readNotices(rows, countries, NOW).items;
const EBOLA = 'Ebola disease caused by Bundibugyo virus';
const DRC = 'Democratic Republic of the Congo';

test('a notice has the day it came out, not the day it was last uploaded', () => {
  // WHO's page for DON602 says 16 May 2026. The file was uploaded again on the 17th.
  assert.equal(read(row('2026-DON602', '2026-05-17', `${EBOLA}, ${DRC} & Uganda`, 'Cases.', '', '2026-05-16'))[0].date, '2026-05-16');
  // Without the second date, or with an empty one from the machine, the first is used.
  assert.equal(read(row('a', '2026-05-17', 'Cholera - Angola', '', '', null))[0].date, '2026-05-17');
  assert.equal(read(row('a', '2026-05-17', 'Cholera - Angola', '', '', '0001-01-01'))[0].date, '2026-05-17');
  // An old notice that is uploaded again is still an old notice.
  assert.deepEqual(read(row('a', '2026-05-17', 'Cholera - Angola', '', '', '2003-05-17')), []);
});
test('notices stand in the order in which they came out', () => {
  const list = read(row('late', '2026-06-20', 'Cholera - Angola', '', '', '2026-06-01'), row('new', '2026-06-19', 'Cholera - Sudan', ''));
  assert.deepEqual(list.map((x) => x.id), ['new', 'late']);
});

test('a regional notice counts the countries WHO lists, not the neighbours it mentions', () => {
  const summary = 'Yellow fever transmission continues in the WHO African Region. 164 confirmed cases had been recorded since 1 January 2026 across 10 countries: Burkina Faso, Cameroon, the Central African Republic, Côte d’Ivoire, Ghana, Guinea, Liberia, Nigeria, South Sudan and Togo.';
  const text = 'In South Sudan, cases were reported in Yei River county and four in Morobo county, which borders the Democratic Republic of the Congo. Risk is also high in Benin.';
  const [x] = read(row('2026-DON637', '2026-12-18', 'Yellow fever - WHO African Region', summary, text));
  assert.deepEqual(x.countries, []);
  assert.deepEqual(x.named.sort(), ['BFA', 'CAF', 'CIV', 'CMR', 'GHA', 'GIN', 'LBR', 'NGA', 'SSD', 'TGO']);
  // When the summary names no country, the longer text is read, still without the neighbours.
  const [y] = read(row('b', '2026-12-18', 'Yellow fever - WHO African Region', 'Transmission continues.', 'Six districts in Burkina Faso reported cases, four of which border Côte d’Ivoire or Ghana. Morobo county in South Sudan, bordering both Uganda and the Democratic Republic of the Congo, reported four.'));
  assert.deepEqual(y.named.sort(), ['BFA', 'SSD']);
});

const ebola = read(
  row('6', '2026-12-18', `${EBOLA}- ${DRC}`, 'Cases have continued to be reported in the Democratic Republic of the Congo. On 7 December 2026, Nigeria declared the end of its imported BVD outbreak after 42 consecutive days without a new confirmed case. Kenya started its 42 days countdown on 12 November and will be declared free of Ebola on 23 December 2026 if no new case is recorded during that period.'),
  row('5', '2026-11-20', `${EBOLA}- ${DRC}, Kenya and Nigeria`, 'Both countries have started a 42-day countdown to declare the end of their outbreaks.'),
  row('4', '2026-08-01', `${EBOLA} - ${DRC}`, 'The outbreak in the Democratic Republic of the Congo is intensifying. On 28 July, the Ministry of Health of Uganda declared the end of the BVD outbreak in the country, following 42 days without a new confirmed locally transmitted case.'),
  row('3', '2026-07-17', `${EBOLA}, ${DRC} & Uganda`, 'Measures must be maintained until the outbreak is declared over.'),
);
test('an outbreak is over only where WHO says that it was declared over', () => {
  assert.deepEqual(ebola.map((x) => x.over), [['NGA'], undefined, ['UGA'], undefined]);
  const [e] = groupNotices(ebola);
  assert.deepEqual(endedIn(e).map((x) => [x.iso, x.said]), [['NGA', '2026-12-18'], ['UGA', '2026-08-01']]);
  assert.equal(isOver(e), false);
  assert.equal(eventsNaming('NGA', [e])[0].over.said, '2026-12-18');
  assert.equal(eventsNaming('KEN', [e])[0].over, undefined);
  assert.equal(eventsNaming('COD', [e])[0].over, undefined);
});
test('a sentence that names no country is about the country in the title', () => {
  const [x] = read(row('2025-DON589', '2025-12-01', `Ebola virus disease – ${DRC}`, 'On 1 December 2025, the Ministry of Health declared the end of the Ebola virus disease (EVD) outbreak which had been declared on 4 September 2025. Although the outbreak has been declared over, health authorities are maintaining surveillance.'));
  assert.deepEqual(x.over, ['COD']);
  assert.equal(isOver(groupNotices([x])[0]), true);
});
test('where a later notice is about the country again, the outbreak is not over', () => {
  const [e] = groupNotices(read(
    row('2', '2026-09-01', 'Marburg virus disease - Ethiopia', 'New cases were reported.'),
    row('1', '2026-07-01', 'Marburg virus disease - Ethiopia', 'On 1 July 2026, the Ministry of Health of Ethiopia declared the end of the Marburg virus disease (MVD) outbreak.'),
  ));
  assert.deepEqual(endedIn(e), []);
  assert.equal(isOver(e), false);
});
