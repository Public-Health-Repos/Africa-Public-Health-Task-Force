// The data explorer: the list, the chosen countries and the table, as the page and the browser both print them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as X from '../src/lib/explore.ts';
import * as H from '../src/lib/explorehtml.ts';
import { allForPages, forPages } from '../src/lib/figures.ts';

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url)));
const indicators = allForPages(read('../src/data/generated/indicators.json').indicators);
const population = read('../src/data/generated/demographics.json').measures.population.series;
const places = read('../src/data/countries.json').map((c) => ({ iso: c.iso3, name: c.name, slug: c.slug, region: c.region })).sort((a, b) => a.name.localeCompare(b.name));
const byIso = new Map(places.map((p) => [p.iso, p]));
const look = (key, c = {}) => X.look(indicators[key], population, places, { sex: 'B', region: '', year: 0, unit: 'rate', ...c });
// Tests that name a figure work on a copy of the figures of 23 December 2026, so a revision by WHO cannot break them.
const kept = read('./fixtures/explore.json');
const then = (key, c = {}) => X.look({ ...indicators[key], range: undefined, bySex: undefined, ...forPages(kept.measures[key]) }, kept.population, places, { sex: 'B', region: '', year: 0, unit: 'rate', ...c });
const surely = (v, from) => { const q = X.placesQuestion(v, from); return q ? X.placesFrom(q, X.simulate(q)) : null; };
const count = (s, what) => s.split(what).length - 1;
/** One row of the list, taken apart. */
const row = (li) => ({
  iso: /data-iso="(\w+)"/.exec(li)[1], place: /class="p">([^<]*)</.exec(li)[1], figure: /class="v">([^<]*)</.exec(li)[1],
  range: /class="r">(?:<span class="sr">[^<]*<\/span>)?([^<]*)</.exec(li)[1], bar: Number(/width:([\d.]+)%/.exec(li)?.[1] ?? 0),
});
/** What someone hears who cannot see the page. */
const heard = (li) => li.replace(/^[^>]*>/, '').replace(/<span aria-hidden="true">[^<]*<\/span>/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const rowsOf = (html) => html.split('<li ').slice(1).map(row);

test('every part is whole on every measure, in every order, for all of Africa and for a region', () => {
  for (const m of Object.values(indicators))
    for (const unit of X.isCount(m.unit) ? ['rate', 'number'] : ['rate'])
      for (const region of ['', 'North'])
        for (const sort of ['high', 'low', 'az']) {
          const v = look(m.key, { unit, region });
          const from = H.fromOf(sort);
          const sure = sort === 'high' ? surely(v, from) : null;
          const list = H.listHtml(v, sort, ['ZMB', null, 'KEN', null], byIso, sure);
          const parts = {
            list, picked: H.pickedHtml(v, ['ZMB', null, 'KEN', null], byIso, from, sure, '/c/'), one: H.pickedHtml(v, [null, 'EGY', null, null], byIso, from, sure, '/c/'),
            table: H.numbersHtml(v, { by: 'name', down: false }, from, sure, '/c/'), key: H.legendHtml(v), tone: H.toneHtml(v),
            titles: [H.listTitle(v, sort), H.listNote(v, sure), H.trendNote(v, 0), H.missingText(v), H.numbersTitle(v)].join(' | '),
          };
          for (const [name, html] of Object.entries(parts)) {
            const where = `${m.key} ${unit} ${region} ${sort} ${name}`;
            assert.doesNotMatch(html, /undefined|NaN|\bnull\b|Infinity|\[object|\*\*|[{}]/, where);
            for (const tag of ['li', 'button', 'span', 'p', 'b', 'table', 'tr', 'td', 'th', 'a', 'i']) assert.equal(html.match(new RegExp(`<${tag}[ >]`, 'g'))?.length ?? 0, count(html, `</${tag}>`), `${where} <${tag}>`);
          }
          const isos = rowsOf(list).map((r) => r.iso);
          assert.deepEqual([...isos].sort(), v.rows.map((r) => r.iso).sort(), `${m.key} ${sort}: every country once`);
          assert.equal(count(list, 'aria-pressed="true"'), ['ZMB', 'KEN'].filter((iso) => isos.includes(iso)).length);
        }
});

test('the list and the chart both begin with the unit', () => {
  for (const m of Object.values(indicators))
    for (const unit of X.isCount(m.unit) ? ['rate', 'number'] : ['rate']) {
      const v = look(m.key, { unit, region: 'West' });
      for (const line of [H.listNote(v, null), H.trendNote(v, 0), H.trendNote(v, 2)]) assert.ok(line.startsWith(`${X.unitLine(v)}.`), `${m.key} ${unit}: ${line}`);
    }
  const line = (v, chosen) => H.trendNote(v, chosen).replace(/ WHO also has .*$/, '');
  assert.equal(line(look('malaria_deaths'), 1), 'Per 100,000 people.');
  assert.equal(line(look('malaria_deaths'), 0), 'Per 100,000 people. The line is Africa as a whole. Choose countries to add their lines.');
  assert.match(H.trendNote(look('malaria_deaths', { unit: 'number' }), 0), / The line is the African total\. /);
  assert.match(H.trendNote(look('dtp3'), 0), / The line is the African median\. /);
  assert.equal(line(look('malaria_deaths', { region: 'West' }), 0), 'Per 100,000 people. Each thin line is a country of West Africa. Choose countries to add their lines.');
});

test('figures from before the first year on offer are not left out in silence', () => {
  for (const m of Object.values(indicators))
    for (const region of ['', 'West']) {
      const v = look(m.key, { region }), isos = new Set(v.scope.map((p) => p.iso));
      const n = [...v.at].filter(([iso]) => isos.has(iso)).flatMap(([, c]) => [...c.keys()]).filter((y) => y < v.years[0]).length;
      const said = / WHO also has (one|\d+) figures? from before (\d{4}), too few for a map\. (It is|They are) in the download below\.$/.exec(H.trendNote(v, 1));
      assert.deepEqual(said && [said[1], said[2]], n ? [n === 1 ? 'one' : String(n), String(v.years[0])] : null, `${m.key} ${region}`);
    }
});

test('countries with the same figure share a place in the list, from either end', () => {
  for (const [key, sort] of [['dtp3', 'high'], ['dtp3', 'low'], ['measles_cases', 'high']]) {
    const v = look(key);
    const value = new Map(v.rows.map((r) => [r.iso, r.v]));
    const rows = rowsOf(H.listHtml(v, sort, [], byIso, null));
    let ties = 0;
    rows.forEach((r, k) => {
      const same = k > 0 && value.get(r.iso) === value.get(rows[k - 1].iso);
      if (same) { ties++; assert.equal(r.place, rows[k - 1].place, `${key} ${r.iso}`); } else assert.equal(r.place, String(k + 1), `${key} ${r.iso}`);
    });
    assert.ok(ties > 2, `${key} has ties to test`);
  }
});

test('a figure that is only a limit has no place, no bar and no range, and says that it is a limit', () => {
  const v = then('hiv_deaths');
  const limits = new Set(v.rows.filter((r) => r.edge).map((r) => r.iso));
  assert.ok(limits.size > 3);
  for (const sort of ['high', 'low']) {
    const rows = rowsOf(H.listHtml(v, sort, [], byIso, surely(v, H.fromOf(sort))));
    for (const r of rows) {
      assert.equal(limits.has(r.iso), r.place === '', r.iso);
      if (limits.has(r.iso)) { assert.equal(r.bar, 0); assert.equal(r.range, ''); assert.match(r.figure, /under|or less|or fewer/); }
    }
    assert.ok(rows.slice(-limits.size).every((r) => limits.has(r.iso)), 'limits stand last, whichever end the list begins with');
  }
});

test('zero has no bar, and the longest bar belongs to the highest figure', () => {
  const v = look('malaria_incidence');
  const rows = rowsOf(H.listHtml(v, 'high', [], byIso, null));
  assert.equal(rows[0].bar, 100);
  for (const r of rows) assert.equal(r.bar === 0, v.rows.find((x) => x.iso === r.iso).v === 0, r.iso);
});

test('the range of places in the list holds the place beside it', () => {
  const v = look('malaria_incidence');
  const sure = surely(v, 'high');
  let n = 0;
  for (const r of rowsOf(H.listHtml(v, 'high', [], byIso, sure))) {
    // WHO gives no range for some countries, so their places stand alone.
    if (!r.range) { assert.ok(!sure.has(r.iso), r.iso); continue; }
    const [lo, hi = lo] = r.range.split(' to ').map(Number);
    assert.ok(lo <= Number(r.place) && Number(r.place) <= hi, `${r.iso}: ${r.place} in ${r.range}`);
    n++;
  }
  assert.equal(n, sure.size);
  assert.ok(n > 30);
});

test('the row of a chosen country says where its answer is, and no other row does', () => {
  const v = look('malaria_deaths');
  const rows = H.listHtml(v, 'high', [v.rows[3].iso, null, v.rows[9].iso, null], byIso, null).split('<li ').slice(1);
  const pressed = (r) => r.includes('aria-pressed="true"');
  assert.equal(rows.filter(pressed).length, 2);
  for (const r of rows) assert.equal(count(r, 'Chosen. Its figures are above this list and its line is below.'), pressed(r) ? 1 : 0, r);
});

test('one chosen country has its sentences, two have their figures side by side', () => {
  const v = then('malaria_deaths');
  const one = H.pickedHtml(v, [null, 'ZMB', null, null], byIso, 'high', null, '/countries/');
  assert.match(one, /class="ex-one s2"/);
  assert.match(one, /malaria killed an estimated/i);
  assert.match(one, /href="\/countries\/zmb\/">Every figure for Zambia</);
  const two = H.pickedHtml(v, ['ZMB', null, 'CAF', null], byIso, 'high', null, '/countries/');
  assert.equal(count(two, '<li '), 2);
  assert.match(two, /class="ex-one s1"[\s\S]*class="ex-one s3"/);
  assert.match(two, /Profile<span class="sr"> of the Central African Republic</);
});

test('a chosen country without a figure for the year is offered its newest one', () => {
  let tried = 0;
  for (const m of Object.values(indicators)) {
    const v = look(m.key);
    for (const p of v.missing) {
      const html = H.pickedHtml(v, [p.iso, null, null, null], byIso, 'high', null, '/c/');
      const newest = Math.max(0, ...[...(v.at.get(p.iso)?.keys() ?? [])].filter((y) => v.years.includes(y)));
      assert.equal(/data-year="(\d+)"/.exec(html)?.[1] ?? '0', String(newest), `${m.key} ${p.iso}`);
      tried++;
    }
  }
  assert.ok(tried > 20);
  // Doctors: the page opens on a year that most countries have, and many have a newer figure. They are offered it too.
  for (const m of Object.values(indicators)) {
    const v = look(m.key);
    if (v.year !== v.full) continue;
    for (const p of places.filter((x) => v.at.get(x.iso)?.has(v.year))) {
      const own = Math.max(...[...v.at.get(p.iso).keys()].filter((y) => v.years.includes(y))), html = H.pickedHtml(v, [p.iso, null, null, null], byIso, 'high', null, '/c/');
      assert.equal(/data-year="(\d+)">Show \1, its newest figure/.exec(html)?.[1] ?? String(v.year), String(own), `${m.key} ${p.iso}`);
    }
  }
});

test('the table is a real table: a caption, headings for columns and rows, and buttons that say how it is sorted', () => {
  for (const [key, unit] of [['malaria_deaths', 'rate'], ['malaria_deaths', 'number'], ['malaria_incidence', 'rate'], ['dtp3', 'rate'], ['hiv_deaths', 'rate']]) {
    const v = look(key, { unit });
    const sure = surely(v, 'high');
    const columns = [...H.numbersHtml(v, { by: 'name', down: false }, 'high', sure, '/c/').matchAll(/data-by="(\w+)"/g)].map((x) => x[1]);
    for (const by of columns) for (const down of [true, false]) {
      const html = H.numbersHtml(v, { by, down }, 'high', sure, '/c/');
      const [, caption] = /<caption>([^<]+)<\/caption>/.exec(html);
      assert.ok(caption.endsWith(`, ${v.year}`), caption);
      const heads = count(html, 'scope="col"');
      const body = html.split('<tbody>')[1].split('<tr>').slice(1);
      assert.equal(body.length, v.rows.length);
      for (const tr of body) assert.equal(count(tr, '<td') + count(tr, 'scope="row"'), heads, `${key}: ${tr}`);
      assert.equal(count(html, 'aria-sort='), 1);
      assert.match(html, new RegExp(`aria-sort="${down ? 'descending' : 'ascending'}"><button type="button" class="th-sort" data-by="${by}"`));
      if (by === 'v') {
        const order = body.map((tr) => v.rows.find((r) => tr.includes(`>${r.name.replaceAll("'", '&#39;')}</a>`) || tr.includes(`>${r.name}</a>`)).v);
        assert.deepEqual(order, [...order].sort((a, b) => (down ? b - a : a - b)), key);
      }
    }
  }
});

test('a row that is heard says the place, the country, the figure with its unit, and how sure the place is', () => {
  const say = (v) => H.listHtml(v, 'high', [], byIso, surely(v, 'high')).split('<li ').slice(1).map(heard);
  const says = (key, c) => say(then(key, c));
  assert.match(says('malaria_incidence')[0], /^1 Burkina Faso \d+ per 1,000 could be 1 to \d+$/);
  assert.match(says('hiv_prevalence')[0], /^1 Eswatini [\d.]+% almost surely 1$/);
  assert.match(says('hiv_deaths').at(-1), /^\D+ under [\d.]+ per 100,000$/);
  assert.match(says('hiv_deaths', { unit: 'number' })[0], /^1 South Africa [\d,]+ deaths$/);
  assert.match(says('ntd_interventions', { year: 2024 })[0], /^1 Central African Republic \(more than its whole population\) [\d,]+ per 100,000$/);
  for (const m of Object.values(indicators)) for (const line of say(look(m.key))) assert.match(line, /^(\d+ )?\p{L}.*\d/u, m.key);
});

test('names with an apostrophe are safe inside the HTML', () => {
  // Côte d'Ivoire has the only such name, and WHO could leave it out one day.
  const m = indicators.malaria_incidence;
  const v = X.look({ ...m, series: { ...m.series, CIV: m.series.CIV ?? Object.values(m.series)[0] } }, population, places, { sex: 'B', region: '', year: 0, unit: 'rate' });
  const li = H.listHtml(v, 'az', [], byIso, null).split('<li ').find((x) => x.includes('data-iso="CIV"'));
  assert.ok(li && !/="[^"]*"[^ >/][^=]*"/.test(li.split('>')[1]), li);
});
