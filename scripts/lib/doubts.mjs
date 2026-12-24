/** Two tests that show a survey to doubt. Neither can be made from the survey alone: each holds it against the other surveys of its country. */

/**
 * What a whole country changes only slowly. Vaccination is not in the list: coverage can really fall in a crisis and
 * recover. Fever, malaria and the like follow the seasons and have a rule of their own (src/lib/survey.ts).
 */
export const SLOW = new Set(['overweight_women', 'obese_women', 'smoking_men', 'anaemia_women', 'stunting', 'skilled_birth', 'anc4', 'contraception', 'water', 'no_toilet', 'electricity', 'literacy_women']);
/**
 * Surveys whose figure for the whole country lies `limit` points or more to the same side of the survey before and of
 * the survey after. In Mali 51 in 100 people had electricity in 2018, 30 in 2021 and 50 in 2023. Such a survey says
 * something about the way it was done, and a region must not be compared with it.
 *
 *   list  [{ survey, year, value }], one measure in one country
 *
 * The survey that is furthest out goes first. Without it, its neighbours are often in line again.
 */
export function outOfLine(list, limit = 10) {
  const rest = [...list].sort((a, b) => a.year - b.year);
  const out = [];
  for (;;) {
    let [at, most] = [-1, 0];
    for (let i = 1; i + 1 < rest.length; i++) {
      const [a, b] = [rest[i].value - rest[i - 1].value, rest[i].value - rest[i + 1].value];
      const off = a * b > 0 ? Math.min(Math.abs(a), Math.abs(b)) : 0;
      if (off >= limit && off > most) [at, most] = [i, off];
    }
    if (at < 0) return out;
    out.push(rest.splice(at, 1)[0].survey);
  }
}

/** What says something lasting about a place. The far north keeps its large families, the capital its electricity. */
export const LASTING = ['fertility', 'no_toilet', 'sanitation', 'water', 'electricity', 'literacy_women', 'skilled_birth', 'contraception', 'anc4', 'stunting', 'overweight_women', 'obese_women'];
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;

/** Every region's figures as distances from the middle of its survey, so that a measure in per cent and one in births count the same. */
function shape(tables, keys, names) {
  const out = names.map(() => []);
  for (const k of keys) {
    const v = names.map((n) => tables[k].get(n));
    const m = mean(v);
    const sd = Math.sqrt(mean(v.map((x) => (x - m) ** 2))) || 1;
    v.forEach((x, i) => out[i].push((x - m) / sd));
  }
  return out;
}

/** The smallest total when every row gets a column of its own (the Hungarian method, with rows added one at a time). */
export function bestTotal(cost) {
  const n = cost.length;
  const [row, col, held, from] = [0, 0, 0, 0].map(() => Array(n + 1).fill(0));
  for (let i = 1; i <= n; i++) {
    held[0] = i;
    const least = Array(n + 1).fill(Infinity);
    const done = Array(n + 1).fill(false);
    let at = 0;
    while (held[at]) {
      done[at] = true;
      const r = held[at];
      let [step, next] = [Infinity, 0];
      for (let j = 1; j <= n; j++) {
        if (done[j]) continue;
        const c = cost[r - 1][j - 1] - row[r] - col[j];
        if (c < least[j]) [least[j], from[j]] = [c, at];
        if (least[j] < step) [step, next] = [least[j], j];
      }
      for (let j = 0; j <= n; j++) {
        if (done[j]) { row[held[j]] += step; col[j] -= step; } else least[j] -= step;
      }
      at = next;
    }
    while (at) { held[at] = held[from[at]]; at = from[at]; }
  }
  return held.slice(1).reduce((t, r, j) => t + cost[r - 1][j], 0);
}

/**
 * Do the names of the regions fit their figures?
 *
 * In Sierra Leone's 2013 survey the survey programme's data service has the right figures under the wrong names: the
 * homes with electricity and the women who can read are in "Bonthe", a rural island district, and the capital is
 * missing. Nothing in a single row shows that. The country's other surveys show it, because a region stays much like
 * itself.
 *
 * So each survey is held against the nearest other survey of its country, and we ask: would the figures fit much better
 * if the regions exchanged their names? We look for the way of giving out the names that fits best, and take the
 * difference between that and the names as they are, as an average squared distance for each region and measure.
 *
 * On 23 December 2026, 92 surveys could be tested. The difference was 0.90 in that one and at most 0.45 in all others.
 * How often it notices names that were mixed up on purpose, of 100 tries: all of them, 96. Half of them, each with the
 * name of another, 76. About half shuffled, so that some keep their own, 57. Only two exchanged, 19.
 * 33 of the 118 surveys that the site shows or compares with cannot be tested: too few regions, or no other survey near
 * enough with the same ones.
 *
 *   measures  { key: [{ survey, rows: [[name, figure, …]] }] }, as readSurveys gives them
 *   surveys   { id: { year } }
 *
 * Returns [{ survey, beside, gain }]. A survey is tested only when another one within `years` shares at least `regions`
 * regions and `least` measures with it.
 */
export function strangeNames(measures, surveys, { years = 12, regions = 6, least = 4, limit = 0.6 } = {}) {
  const by = {}; // survey → { key: Map(region → figure) }
  for (const key of LASTING) for (const s of measures[key] ?? []) (by[s.survey] ??= {})[key] = new Map(s.rows.map((r) => [r[0], r[1]]));
  const apart = (a, b) => Math.abs(surveys[a].year - surveys[b].year);
  const out = [];
  for (const a of Object.keys(by)) {
    for (const b of Object.keys(by).filter((x) => x !== a && apart(a, x) <= years).sort((x, y) => apart(a, x) - apart(a, y))) {
      let keys = Object.keys(by[a]).filter((k) => by[b][k]);
      // The regions that nearly every shared measure has, and then the measures that have them all.
      const count = new Map();
      for (const k of keys) for (const n of by[a][k].keys()) if (by[b][k].has(n)) count.set(n, (count.get(n) ?? 0) + 1);
      const names = [...count].filter(([, c]) => c >= 0.8 * keys.length).map(([n]) => n);
      keys = keys.filter((k) => names.every((n) => by[a][k].has(n) && by[b][k].has(n)));
      if (names.length < regions || keys.length < least) continue;
      const [now, then] = [shape(by[a], keys, names), shape(by[b], keys, names)];
      const far = now.map((x) => then.map((y) => mean(x.map((v, k) => (v - y[k]) ** 2))));
      const gain = mean(far.map((r, i) => r[i])) - bestTotal(far) / names.length;
      if (gain > limit) out.push({ survey: a, beside: b, gain });
      break; // only the nearest survey that can be compared
    }
  }
  return out;
}
