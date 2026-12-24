/** Figures that WHO calls projections, and countries where WHO counts only smoking (src/lib/projected.ts). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectedAside, projectedFrom, projectedShort, sayListProjected, sayProjected, smokingOnly, surveyNote, yearText } from '../src/lib/projected.ts';
import { aboutCountry, answer, look, tipOf, trend } from '../src/lib/explore.ts';
import { legendHTML, renderLineChart } from '../src/lib/linechart.ts';
import { chartLabel } from '../src/lib/chartwords.ts';

// WHO's own comments of December 2026: Zambia surveyed in 2018, Benin in 2023–24, Chad in 2015 and for smoking only.
const m = { lastSurvey: { ZMB: 2018, BEN: 2024, TCD: 2015 }, smokingOnly: ['TCD'] };
const names = { ZMB: 'Zambia', BEN: 'Benin', TCD: 'Chad' };
const listed = (isos) => isos.map((i) => names[i]).join(' and ');
const nameOf = (iso) => names[iso];
const words = (s) => s.split(/\s+/).length;

test('a figure is a projection only when it is for a year after the last survey', () => {
  assert.equal(projectedFrom(m, 'ZMB', 2024), 2018);
  assert.equal(projectedFrom(m, 'ZMB', 2018), null);
  assert.equal(projectedFrom(m, 'ZMB', 2015), null);
  assert.equal(projectedFrom(m, 'BEN', 2024), null);
  assert.equal(projectedFrom(m, 'KEN', 2024), null);
  assert.equal(projectedFrom({}, 'ZMB', 2024), null);
  assert.deepEqual([projectedAside(2018), projectedAside(null)], [' (WHO’s projection, last survey 2018)', '']);
  assert.deepEqual([smokingOnly(m, 'TCD'), smokingOnly(m, 'ZMB'), smokingOnly({}, 'TCD')], [true, false, false]);
  assert.equal(projectedShort(2018), 'WHO’s projection, last survey 2018');
  assert.deepEqual([yearText(2019, null), yearText(2024, 2018)], ['2019', '2024, WHO’s projection, last survey 2018']);
});

test('one country and a list of countries, in words', () => {
  assert.deepEqual(sayProjected(m, 'ZMB', 2024), ['This figure is WHO’s projection, because the country’s last survey was in 2018.']);
  assert.deepEqual(sayProjected(m, 'BEN', 2024), []);
  assert.equal(sayProjected(m, 'TCD', 2024).length, 2);
  const say = (isos, year = 2024) => sayListProjected(m, isos, year, listed);
  assert.deepEqual(say(['ZMB', 'BEN', 'TCD']), ['For 2 of the 3 countries the figure is WHO’s projection, because their last survey was before 2024.', 'For Chad WHO counts only smoking, and not other tobacco.']);
  assert.deepEqual(say(['ZMB', 'BEN']), ['For one of the 2 countries the figure is WHO’s projection, because its last survey was before 2024.']);
  assert.deepEqual(say(['BEN']), []);
  assert.deepEqual(say(['ZMB']), ['The figure is WHO’s projection, because the last survey was before 2024.']);
  assert.deepEqual(say(['ZMB', 'TCD'], 2030)[0], 'For all 2 countries the figure is WHO’s projection, because their last survey was before 2030.');
  assert.deepEqual(sayListProjected({}, ['ZMB'], 2024, listed), []);
  assert.match(sayListProjected(m, ['ZMB', 'BEN', 'TCD'], 2024, listed, 'the figure on tobacco use')[0], /countries the figure on tobacco use is/);
  for (const s of [...sayProjected(m, 'TCD', 2024), ...say(['ZMB', 'BEN', 'TCD']), surveyNote(m, nameOf)].flatMap((t) => t.split(/(?<=\.) /))) assert.ok(words(s) <= 25, s);
  assert.equal(surveyNote({}, nameOf), '');
  assert.match(surveyNote(m, nameOf), /Chad/);
});

test('the explorer says it for the list, for one country and in the read-out, and never calls smoking alone lower', () => {
  // Six countries, so that Chad (4.8 to 6) lies wholly below the middle one.
  const isos = ['ZMB', 'BEN', 'TCD', 'KEN', 'MWI', 'GHA'], v = [14, 13, 5, 12, 12, 12];
  const places = isos.map((iso, i) => ({ iso, name: names[iso] ?? ['', '', '', 'Kenya', 'Malawi', 'Ghana'][i], slug: iso.toLowerCase(), region: 'Southern' }));
  const ind = {
    key: 'tobacco', label: 'Tobacco use', unit: '% of people aged 15 and over, age-standardised', group: 'Risk factors and environment', dir: 'worse', kind: 'estimate', decimals: 1, sex: false, code: 'X',
    series: Object.fromEntries(isos.map((iso, i) => [iso, [[2015, v[i] + 2], [2024, v[i]]]])), range: Object.fromEntries(isos.map((iso, i) => [iso, [[2015, v[i] + 1, v[i] + 3], [2024, v[i] - 0.2, v[i] + 1]]])),
  };
  const view = (extra, year = 2024) => look({ ...ind, ...extra }, null, places, { sex: 'B', region: '', year, unit: 'number' });
  const at = (iso) => places.find((p) => p.iso === iso);
  const now = view(m);
  assert.ok(answer(now).notes.includes('For 2 of the 6 countries the figure is WHO’s projection, because their last survey was before 2024.'));
  assert.ok(answer(now).notes.includes('For Chad WHO counts only smoking, and not other tobacco.'));
  assert.ok(aboutCountry(now, at('ZMB'), 'high').some((s) => /projection.*2018/.test(s)));
  assert.match(tipOf(now, at('ZMB'), 'high'), /\|WHO’s projection, last survey 2018\|/);
  assert.match(tipOf(now, at('TCD'), 'high'), /\|Smoking only, without other tobacco$/);
  const chad = aboutCountry(now, at('TCD'), 'high').join(' ');
  assert.doesNotMatch(chad, /lower than in/);
  assert.match(chad, /full figure could be higher/);
  // Nor does it get a place among countries that count tobacco of every kind.
  const placed = /lowest|highest|\d(st|nd|rd|th) of/;
  assert.doesNotMatch(`${chad} ${tipOf(now, at('TCD'), 'high')}`, placed);
  const flagless = view({ lastSurvey: m.lastSurvey });
  for (const says of [aboutCountry(flagless, at('TCD'), 'high').join(' '), tipOf(flagless, at('TCD'), 'high')]) assert.match(says, placed);
  // The same figures without that flag are lower, and are called so.
  assert.match(aboutCountry(view({ lastSurvey: m.lastSurvey }), at('TCD'), 'high').join(' '), /lower than in/);
  // In 2015 Zambia's survey of 2018 was still to come: nothing is a projection there.
  assert.ok(!answer(view({ lastSurvey: m.lastSurvey }, 2015)).notes.some((s) => /projection/.test(s)));
  // One country: the chart shades the years after its survey, and says so in its key and to a screen reader.
  const one = trend(now, ['ZMB', null, null, null], places);
  assert.deepEqual(one.projected, { after: 2018, name: 'WHO’s projection, after the last survey (2018)' });
  assert.match(renderLineChart(one, 640), /<rect class="lc-ahead"/);
  assert.match(legendHTML(one), /lc-sw-ahead"><\/i>WHO’s projection, after the last survey \(2018\)/);
  assert.match(chartLabel(one), /Shaded: WHO’s projection, after the last survey \(2018\)\./);
  // Benin's survey is as new as its figure, and two countries have two surveys: nothing is shaded.
  for (const chosen of [['BEN', null, null, null], ['ZMB', 'TCD', null, null], [null, null, null, null]]) {
    const t = trend(now, chosen, places);
    assert.equal(t.projected, undefined, String(chosen));
    assert.doesNotMatch(renderLineChart(t, 640), /lc-ahead/);
  }
  // A measure without these fields says nothing of the kind.
  assert.ok(!answer(view({})).notes.some((s) => /projection|smoking/i.test(s)));
});
