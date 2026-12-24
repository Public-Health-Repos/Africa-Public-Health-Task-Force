// What the timeline of outbreak notices says about any day of its two years.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { groupNotices } from '../src/lib/events.ts';
import { RECENT, dayNo, dayOf, lanesOf, lastNamed, momentAt, noticeDays, placesOfLane, sayMoment, sayNotice, saySpan } from '../src/lib/replay.ts';

const n = (date, disease, countries, extra = {}) => ({ id: date + disease, title: '', disease, date, url: `https://who.int/${date}`, countries, regional: false, summary: '', ...extra });
// Newest first, as the data file has them.
const made = groupNotices([
  n('2026-11-01', 'Yellow fever', [], { regional: true, named: ['GHA', 'KEN'] }),
  n('2026-10-20', 'Ebola disease', ['COD']),
  n('2026-09-01', 'Ebola disease', ['COD', 'KEN']),
  n('2026-01-05', 'Cholera', ['AGO']),
]);
const lanes = lanesOf(made);
const name = (c) => ({ COD: 'Democratic Republic of the Congo', KEN: 'Kenya', AGO: 'Angola', GHA: 'Ghana' })[c];

const [fever, ebola, cholera] = lanes;

test('one lane for each outbreak, the newest on top, and in it the notices from old to new', () => {
  assert.deepEqual(lanes.map((l) => l.disease), ['Yellow fever', 'Ebola disease', 'Cholera']);
  assert.deepEqual(lanes[1].dots.map((d) => d.d), ['2026-09-01', '2026-10-20']);
  assert.deepEqual(noticeDays(lanes), ['2026-01-05', '2026-09-01', '2026-10-20', '2026-11-01']);
  for (const d of ['2024-02-29', '2025-12-31', '2026-03-29']) assert.equal(dayOf(dayNo(d)), d);
});

test('a notice counts from its own day until 120 days later, and not a day longer', () => {
  assert.deepEqual(momentAt(lanes, '2026-01-04').own, []);
  assert.deepEqual(momentAt(lanes, '2026-01-05').own, ['AGO']);
  assert.deepEqual(momentAt(lanes, dayOf(dayNo('2026-01-05') + RECENT)).own, ['AGO']);
  assert.deepEqual(momentAt(lanes, dayOf(dayNo('2026-01-05') + RECENT + 1)).own, []);
});

test('a country with a notice of its own is not also counted as named in a text', () => {
  const m = momentAt(lanes, '2026-11-01');
  assert.deepEqual(m.own.sort(), ['COD', 'KEN']);
  assert.deepEqual(m.text, ['GHA']);
  assert.equal(m.lanes.length, 2);
  // Kenya's own notice was on 1 September. On 1 January that is 122 days ago, and only the regional text is left.
  assert.deepEqual(momentAt(lanes, '2027-01-01').text.sort(), ['GHA', 'KEN']);
  assert.deepEqual(lastNamed(lanes, 'KEN', '2026-11-01'), { d: '2026-09-01', disease: 'Ebola disease', text: false });
  assert.deepEqual(lastNamed(lanes, 'KEN', '2027-01-01'), { d: '2026-11-01', disease: 'Yellow fever', text: true });
  assert.equal(lastNamed(lanes, 'GHA', '2026-10-31'), undefined);
});

test('the newest notice stays until the next one, and two of one day stand together', () => {
  assert.deepEqual(momentAt(lanes, '2026-10-19').last.map((x) => [x.lane.disease, x.no, x.dot.d]), [['Ebola disease', 1, '2026-09-01']]);
  assert.deepEqual(momentAt(lanes, '2026-10-31').last.map((x) => [x.lane.disease, x.no, x.dot.d]), [['Ebola disease', 2, '2026-10-20']]);
  assert.deepEqual(momentAt(lanes, '2026-08-01').last, []);
  const twins = lanesOf(groupNotices([n('2026-02-01', 'Mpox', ['KEN']), n('2026-02-01', 'Cholera', ['AGO']), n('2026-01-20', 'Mpox', ['GHA'])]));
  assert.deepEqual(momentAt(twins, '2026-02-03').last.map((x) => [x.lane.disease, x.no]).sort(), [['Cholera', 1], ['Mpox', 2]]);
});

test('the sentences read well', () => {
  const say = (day) => momentAt(lanes, day).last.map((x) => sayNotice(x, name, '2026-01-05')).join(' ');
  assert.equal(say('2026-01-05'), 'First notice in our record: Cholera, in Angola.');
  assert.equal(say('2026-10-20'), 'Notice 2: Ebola disease, in the Democratic Republic of the Congo.');
  assert.equal(say('2026-11-01'), 'First notice: Yellow fever, in the WHO African Region. Its text names two African countries. A name does not always mean cases.');
  assert.equal(sayMoment(momentAt(lanes, '2026-11-01'), '2026-01-05'), 'In the 120 days up to 1 Nov 2026, WHO’s notices about Africa were about two outbreaks and named three countries.');
  assert.match(sayMoment(momentAt(lanes, '2026-01-20'), '2026-01-05'), /about one outbreak and named one country\. Our record starts on 5 Jan 2026/);
  assert.match(sayMoment(momentAt(lanes, '2026-08-01'), '2026-01-05'), /^In the 120 days up to 1 Aug 2026, WHO wrote no notice about Africa alone\. That is not the same as no outbreaks\.$/);
  // A notice that says the outbreak is over says so in our sentence too.
  const done = lanesOf(groupNotices([n('2026-03-13', 'Marburg virus disease', ['AGO'], { over: ['AGO'] }), n('2026-02-01', 'Marburg virus disease', ['AGO'])]));
  assert.equal(sayNotice(momentAt(done, '2026-03-13').last[0], name, '2024-01-01'), 'Notice 2: Marburg virus disease, in Angola. The outbreak was declared over.');
  assert.deepEqual(lastNamed(done, 'AGO', '2026-03-13'), { d: '2026-03-13', disease: 'Marburg virus disease', text: false, over: '2026-03-13' });
  // One that says it is over in another country names that country, and its own outbreak goes on.
  const half = lanesOf(groupNotices([n('2026-12-18', 'Ebola disease', ['COD'], { over: ['KEN'] }), n('2026-11-20', 'Ebola disease', ['COD', 'KEN'])]));
  assert.equal(sayNotice(momentAt(half, '2026-12-18').last[0], name, '2024-01-01'), 'Notice 2: Ebola disease, in the Democratic Republic of the Congo. In Kenya, it was declared over.');
  assert.deepEqual(lastNamed(half, 'KEN', '2026-12-17'), { d: '2026-11-20', disease: 'Ebola disease', text: false });
  assert.deepEqual(lastNamed(half, 'KEN', '2026-12-18'), { d: '2026-11-20', disease: 'Ebola disease', text: false, over: '2026-12-18' });
  assert.equal(saySpan(ebola), '2 notices, 1 Sep to 20 Oct 2026');
  assert.equal(saySpan(cholera), '1 notice, 5 Jan 2026');
  assert.equal(placesOfLane(ebola, name), 'Democratic Republic of the Congo and Kenya');
  assert.equal(placesOfLane(fever, name), 'WHO African Region, naming two countries');
});

test('on the day of the last refresh the timeline names the same countries as the rest of the site', () => {
  const s = JSON.parse(readFileSync(new URL('../src/data/generated/signals.json', import.meta.url)));
  // As on the page: the day of reading, or the date of the newest notice, should WHO date it a day ahead.
  const day = [s.fetchedAt.slice(0, 10), s.items[0].date].sort()[1], real = lanesOf(groupNotices(s.items));
  const recent = s.items.filter((x) => dayNo(day) - dayNo(x.date) <= RECENT);
  const own = new Set(recent.flatMap((x) => x.countries));
  const m = momentAt(real, day);
  assert.deepEqual(new Set(m.own), own);
  assert.deepEqual(new Set(m.text), new Set(recent.flatMap((x) => x.named ?? []).filter((c) => !own.has(c))));
  assert.equal(real.reduce((t, l) => t + l.dots.length, 0), s.items.length, 'every notice has a dot');
  // Every sentence of the two years, once.
  for (let d = dayNo(noticeDays(real)[0]); d <= dayNo(day); d++) {
    const at = momentAt(real, dayOf(d)), text = `${at.last.map((x) => sayNotice(x, (c) => c, noticeDays(real)[0])).join(' ')} ${sayMoment(at, noticeDays(real)[0])}`;
    assert.doesNotMatch(text, /undefined|NaN|null|\b1 (outbreaks|countries)|one (outbreaks|African countries)/);
  }
});

test('the map shows an outbreak of a country until WHO says that it is over, and then what is left', () => {
  const told = lanesOf(groupNotices([
    n('2026-10-20', 'Ebola disease', ['COD'], { over: ['KEN'] }),
    n('2026-09-20', 'Yellow fever', [], { regional: true, named: ['GHA', 'KEN'] }),
    n('2026-09-01', 'Ebola disease', ['COD', 'KEN', 'UGA'], { over: ['UGA'] }),
  ]));
  assert.deepEqual(momentAt(told, '2026-08-31').shown, {});
  assert.deepEqual(momentAt(told, '2026-09-01').shown, { COD: 'own', KEN: 'own', UGA: 'over' }, 'the notice that names it can say so itself');
  assert.deepEqual(momentAt(told, '2026-10-19').shown, { COD: 'own', KEN: 'own', UGA: 'over', GHA: 'text' });
  assert.deepEqual(momentAt(told, '2026-10-20').shown, { COD: 'own', KEN: 'text', UGA: 'over', GHA: 'text' }, 'Ebola is over in Kenya, the notice about yellow fever still names it');
  assert.deepEqual(momentAt(told, '2026-10-20').own.sort(), ['COD', 'KEN', 'UGA'], 'all three stay among the countries named');
  // Named again after it was declared over: shown again.
  const back = lanesOf(groupNotices([n('2026-10-01', 'Ebola disease', ['KEN']), n('2026-09-10', 'Ebola disease', ['COD'], { over: ['KEN'] }), n('2026-09-01', 'Ebola disease', ['COD', 'KEN'])]));
  assert.deepEqual([momentAt(back, '2026-09-10').shown.KEN, momentAt(back, '2026-10-01').shown.KEN], ['over', 'own']);
  // Whatever the notices of the day say: every country named is shown, and none as over unless WHO said so.
  const real = lanesOf(groupNotices(JSON.parse(readFileSync(new URL('../src/data/generated/signals.json', import.meta.url))).items));
  for (const day of noticeDays(real)) {
    const m = momentAt(real, day);
    assert.deepEqual(Object.keys(m.shown).sort(), [...m.own, ...m.text].sort());
    for (const [c, how] of Object.entries(m.shown)) {
      if (how === 'over') assert.ok(real.some((l) => l.dots.some((x) => x.d <= day && x.over?.includes(c))), `${day} ${c}`);
      if (how === 'own') assert.ok(m.own.includes(c));
    }
  }
});
