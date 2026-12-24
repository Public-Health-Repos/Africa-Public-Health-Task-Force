/**
 * The fault drill: we break the data on purpose and check that it does not get through.
 *
 * Every fault starts from good copies, goes through the same readers (parse.mjs) and the
 * same gate (judge.mjs, gate.mjs) as a real refresh, and must be stopped.
 *
 * It runs twice before every publication. First on a stored copy (tests/drill.test.mjs):
 * that tests our program, and if a fault slips through, nothing is published. Then on the
 * figures that were just read (scripts/run-drill.mjs, and the page "Today's data check"
 * while it is built). A miss there is a hole that only shows with figures of a certain
 * shape: the real figures did pass the gate, so the site is published, the page says how
 * many got through, and the task force is told (scripts/lib/alarm.mjs).
 *
 * To add a fault, add one entry to FAULTS. `all` marks one that hits most countries at once:
 * waiting three days is no answer to those, because a source that is broken stays broken.
 *
 * No files and no network in here. `now` holds our copies:
 *   { countries, areas, indicators, demographics, ihr, rainfall, signals, subnational }
 */
import { INDICATORS, SUBNATIONAL } from './catalogue.mjs';
import { limits, missingNotices, peopleIn, tooFar } from './gate.mjs';
import { judgeIndicator, judgeMeasure, judgeNotices, judgeRain, judgeReadiness, judgeSurveys } from './judge.mjs';
import { indicatorRecord, readCity, readSurveys, readWorldBank } from './parse.mjs';
import { parseText } from './files.mjs';
import { hasSigns } from './signs.mjs';

const DAY = 86_400_000;
const clone = structuredClone;
const mid = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
const last = (s) => s.at(-1);
const sum = (l) => l.reduce((a, b) => a + b, 0);
const newest = (series) => Math.max(...Object.values(series).filter((s) => s.length).map((s) => last(s)[0]));
const each = (series, f) => Object.fromEntries(Object.entries(series).map(([iso, s], i) => [iso, f(s.map((p) => [...p]), iso, i)]));
const pick = (series, keep) => Object.fromEntries(Object.entries(series).filter(([iso], i) => keep(iso, i)));
const plus = (date, days) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);

/** What happened to a fault. Everything except `missed` counts as caught. */
export const OUTCOMES = {
  unreadable: 'It could not be read, so the last good copy stays',
  refused: 'Refused. It is never used',
  person: 'Kept back until a person has looked at it',
  held: 'Kept back, with a warning on this page the same day',
  kept: 'Kept on the site, and marked',
  reported: 'Published with a warning on this page',
  missed: 'It got through',
};
const missed = { how: 'missed', why: '' };
const outcome = (v) => (v.action === 'accept' ? missed : { how: v.action === 'refuse' ? 'refused' : v.held?.person ? 'person' : 'held', why: v.reasons.join('; ') });
const reading = (f) => { try { return f() ?? missed; } catch (err) { return { how: 'unreadable', why: err.message }; } };

/** The things most faults need, worked out once from today's copies. */
function kit(now) {
  const names = new Map(now.countries.map((c) => [c.iso3, c.name]));
  const isos = new Set(names.keys());
  const people = now.demographics.measures.population?.series;
  // The day of the newest rain is the day of the refresh. The drill then gives the same answer whenever it runs.
  const { today } = now.rainfall;
  const c = { today, people, name: (iso) => names.get(iso) ?? iso };
  const year = Number(today.slice(0, 4));

  /** The first of these measures that we have, with room for one more year. */
  const measure = (...keys) => {
    const m = keys.map((k) => now.indicators.indicators[k]).find(Boolean);
    if (!m) throw new Error(`none of these measures is in our copy: ${keys.join(', ')}`);
    if (newest(m.series) < year) return m;
    const cut = (series) => Object.fromEntries(Object.entries(series).map(([iso, s]) => [iso, s.filter(([y]) => y < year)]).filter(([, s]) => s.length));
    return { ...m, series: cut(m.series), ...(m.bySex && { bySex: { F: cut(m.bySex.F), M: cut(m.bySex.M) } }) };
  };
  /** The country whose own past is the calmest, so that a leap in it is a leap by any standard. */
  const steady = (series) => Object.entries(series).filter(([, s]) => s.length >= 8 && last(s)[1] > 0)
    .map(([iso, s]) => [iso, Math.max(...s.slice(-12).slice(1).map((p, i) => (p[1] > 0 && s.slice(-12)[i][1] > 0 ? Math.abs(Math.log(p[1] / s.slice(-12)[i][1])) : 9)))])
    .sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1))[0][0];
  const judge = (m, series, more = {}) => outcome(judgeIndicator(m, { ...m, series, ...more }, c));
  /** WHO's rows as they would come in, made from our copy. Each says in `Value` what WHO prints: "<100 [<100 - 200]". */
  const rows = (m) => [['SEX_BTSX', m.series, m.range, m.signs], ['SEX_FMLE', m.bySex?.F, m.rangeBySex?.F, m.signsBySex?.F], ['SEX_MLE', m.bySex?.M, m.rangeBySex?.M, m.signsBySex?.M]].flatMap(([sex, series, range, signs]) => Object.entries(series ?? {}).flatMap(([iso, s]) => {
    const ends = new Map((range?.[iso] ?? []).map(([y, ...l]) => [y, l])), sign = new Map((hasSigns(m) ? signs?.[iso] ?? [] : []).map(([y, ...l]) => [y, l]));
    return s.map(([y, v]) => {
      const [lo, hi] = ends.get(y) ?? [], [a, b, c] = sign.get(y) ?? ['', '', ''];
      return { SpatialDim: iso, TimeDim: y, NumericValue: v, Low: lo ?? null, High: hi ?? null, Value: `${a}${v}${lo == null ? '' : ` [${b}${lo} - ${c}${hi}]`}`, Dim1: m.bySex ? sex : null, Date: '2026-01-01T00:00:00Z' };
    });
  }));
  /** Reads rows as the refresh does, then lets the gate judge them. */
  const read = (m, list, pin) => reading(() => {
    const ind = INDICATORS.find((x) => x.key === m.key);
    return outcome(judgeIndicator(m, { ...m, bySex: undefined, ...indicatorRecord(list, pin ? { ...ind, pin } : ind, isos) }, c));
  });
  const bank = (key, f) => { const m = { ...now.demographics.measures[key], key }; return outcome(judgeMeasure(m, { ...m, series: f(m.series) }, c)); };
  const units = Object.fromEntries(SUBNATIONAL.map((d) => [d.key, d.unit]));
  const surveys = (f) => {
    const [iso, prev] = Object.entries(now.subnational.countries).sort(([a, x], [b, y]) => (b === 'ZMB') - (a === 'ZMB') || Object.keys(y.measures).length - Object.keys(x.measures).length)[0];
    const next = clone(prev);
    return outcome(judgeSurveys(prev, f(next, iso) ?? next, { ...c, units }));
  };
  // Readiness, too, with room for one more year: a report about this year would leave the next one in the future.
  const { latestYear } = now.ihr;
  const ihr = latestYear < year ? now.ihr : { ...now.ihr, latestYear: latestYear - 1, countries: Object.fromEntries(Object.entries(now.ihr.countries).map(([iso, x]) => [iso, { ...x, total: x.total.filter(([y]) => y < latestYear) }]).filter(([, x]) => x.total.length)) };
  const ready = (f) => { const next = clone(ihr); f(next); return outcome(judgeReadiness(ihr, next, c)); };
  const rain = (f, today = now.rainfall.today) => { const next = clone(now.rainfall); f(next); return outcome(judgeRain(now.rainfall, next, { ...c, today, cities: now.countries.length })); };
  const drops = (f) => { const next = { ...now.signals, items: [...now.signals.items], wider: [...(now.signals.wider ?? [])] }; f(next); return judgeNotices(now.signals, next, c); };
  return { now, c, isos, names, people, year, units, measure, steady, judge, rows, read, bank, surveys, ready, rain, drops };
}

const WHO = 'WHO’s yearly figures', SHAPE = 'Broken answers and files', BANK = 'Population and GDP', SURVEY = 'Survey results by province', READY = 'Emergency readiness', NOTICE = 'Outbreak notices', RAIN = 'Rain in the 54 cities';

/** One value of every country moved to the wrong scale, in the newest year only. */
const EASTERN = ['DJI', 'EGY', 'LBY', 'MAR', 'SOM', 'SDN', 'TUN'];
const rewriteNewest = (series, f) => each(series, (s) => [...s.slice(0, -1), [last(s)[0], f(last(s)[1])]]);
const addYear = (series, f) => { const y = newest(series) + 1; return each(series, (s) => [...s, [y, f(last(s)[1])]]); };
const timesTen = (s) => s.map(([y, v]) => [y, v * 10]);
const two = (v) => Math.round(v * 100) / 100;
/** The figure of `by` years earlier under every date, and nothing missing. */
const older = (s, by) => { const m = new Map(s); return s.map(([y, v]) => [y, m.get(y - by) ?? v]); };
/** A refresh on `days` days in a row, each with the answer that `answer` gives for that day. Gives the last list we would show. */
function daysOn(days, first, prev, answer, judge) {
  let shown = prev, held, v;
  for (let i = 0; i < days; i++) {
    const today = plus(first, i);
    v = judge(shown, answer(today, i), { today, held });
    if (v.action === 'accept') shown = v.list ?? answer(today, i);
    else if (v.list) shown = v.list;
    held = v.held;
  }
  return { shown, last: v };
}
/** All the notices of one list that are not about to leave because of their age are in the other. */
const allThere = (ours, shown, today) => [...ours.items, ...(ours.wider ?? [])].filter((s) => s.date >= plus(today, -725)).every((s) => [...(shown?.items ?? []), ...(shown?.wider ?? [])].some((x) => x.url === s.url && x.date === s.date));

/**
 * The newest survey in which every district says how many people were asked, turned back into the rows that the survey
 * programme sends: the districts of each measure, and the whole country as their average.
 */
function asSent(k) {
  const lists = Object.entries(k.now.subnational.countries).flatMap(([iso, c]) => Object.keys(c.surveys).map((id) => ({ iso, c, id, tables: Object.entries(c.measures).flatMap(([key, l]) => l.filter((s) => s.survey === id && s.asked && s.rows.length >= 12 && s.rows.every((r) => r[5] > 0)).map((s) => ({ key, ...s }))) })))
    .filter((x) => x.tables.length >= 3 && !x.c.inside?.[x.id] && !x.c.odd?.[x.id]);
  const { iso, c, id, tables } = lists.sort((a, b) => b.tables[0].rows.length - a.tables[0].rows.length || (a.id < b.id ? 1 : -1))[0];
  const idOf = (key) => SUBNATIONAL.find((d) => d.key === key).id;
  const base = { SurveyId: id, SurveyYear: c.surveys[id].year, SurveyYearLabel: String(c.surveys[id].year), SurveyType: 'DHS', LevelRank: 1, IsPreferred: 1 };
  return {
    iso, id, tables,
    sent: (key, r, order) => ({ ...base, IndicatorId: idOf(key), CharacteristicLabel: r[0], CharacteristicOrder: order, Value: r[1], CILow: r[3] ?? '', CIHigh: r[4] ?? '', DenominatorUnweighted: r[5] }),
    whole: tables.map((t) => ({ SurveyId: id, IndicatorId: idOf(t.key), Value: two(sum(t.rows.map((r) => r[1] * r[5])) / sum(t.rows.map((r) => r[5]))), DenominatorUnweighted: t.asked, IsPreferred: 1 })),
  };
}

export const FAULTS = [
  // ---------------------------------------------------------------- The wrong scale
  { id: 'rate-hundred', group: WHO, all: true, name: 'A rate a hundred times too high', run: (k) => { const m = k.measure('maternal_mortality'); return k.judge(m, each(m.series, (s) => s.map(([y, v]) => [y, v * 100]))); } },
  { id: 'year-ten', group: WHO, all: true, name: 'A new year ten times too high in every country', run: (k) => { const m = k.measure('malaria_deaths'); return k.judge(m, addYear(m.series, (v) => v * 10)); } },
  { id: 'three-times', group: WHO, all: true, name: 'Every country about three times too high, as really happened in December 2026', run: (k) => { const m = k.measure('wash_mortality'); return k.judge(m, addYear(each(m.series, (s) => s.map(([y, v], i) => [y, two(v * (2.7 + (i % 5) / 7))])), (v) => two(v))); } },
  { id: 'share-year', group: WHO, all: true, name: 'A new year with 0.85 where 85 per cent is meant', run: (k) => { const m = k.measure('dtp3', 'mcv1'); return k.judge(m, addYear(m.series, (v) => two(v / 100))); } },
  { id: 'share-newest', group: WHO, all: true, name: 'The newest year changed from per cent to a share of one', run: (k) => { const m = k.measure('dtp3', 'mcv1'); return k.judge(m, rewriteNewest(m.series, (v) => two(v / 100))); } },
  { id: 'over-hundred', group: WHO, all: true, name: 'Vaccine coverage above 100 per cent', run: (k) => { const m = k.measure('mcv1', 'dtp3'); return k.judge(m, rewriteNewest(m.series, (v) => v + 60)); } },
  { id: 'below-nought', group: WHO, all: true, name: 'Women at 430 per cent and men below nought', run: (k) => { const m = k.measure('hypertension', 'diabetes'); return k.read(m, k.rows(m).map((r) => ({ ...r, NumericValue: r.Dim1 === 'SEX_FMLE' ? 430 : r.Dim1 === 'SEX_MLE' ? -5 : r.NumericValue }))); } },
  { id: 'all-nought', group: WHO, all: true, name: 'A new year with 0 in every country', run: (k) => { const m = k.measure('maternal_mortality'); return k.judge(m, addYear(m.series, () => 0)); } },
  { id: 'half-ten', group: WHO, all: true, name: 'Nearly half of the countries ten times too high, in every year', run: (k) => { const m = k.measure('tb_incidence'); const n = Object.keys(m.series).length; return k.judge(m, each(m.series, (s, _, i) => (i < Math.floor(n * 0.48) ? timesTen(s) : s))); } },
  { id: 'one-ten', group: WHO, name: 'One country’s newest figure ten times too high', run: (k) => { const m = k.measure('malaria_deaths'); const iso = k.steady(m.series); return k.judge(m, each(m.series, (s, i) => (i === iso ? [...s.slice(0, -1), [last(s)[0], last(s)[1] * 10]] : s))); } },
  { id: 'one-tenth', group: WHO, name: 'One country’s newest figure ten times too low', run: (k) => { const m = k.measure('under5_mortality'); const iso = k.steady(m.series); return k.judge(m, each(m.series, (s, i) => (i === iso ? [...s.slice(0, -1), [last(s)[0], two(last(s)[1] / 10)]] : s))); } },
  { id: 'one-half', group: WHO, name: 'Half of the real figure for newborn deaths, in one country', run: (k) => { const m = k.measure('neonatal_mortality'); const iso = k.steady(m.series); return k.judge(m, each(m.series, (s, i) => (i === iso ? [...s.slice(0, -1), [last(s)[0], two(last(s)[1] / 2)]] : s))); } },
  { id: 'decimal-point', group: WHO, name: 'A decimal point lost, for one country only', run: (k) => { const m = k.measure('neonatal_mortality'); const iso = k.steady(m.series); return k.judge(m, each(m.series, (s, i) => (i === iso ? s.map(([y, v]) => [y, Math.round(v * 10)]) : s))); } },
  { id: 'eastern', group: WHO, name: 'Seven neighbouring countries three times too high in the newest year', run: (k) => { const m = k.measure('tb_incidence'); return k.judge(m, each(m.series, (s, i) => (EASTERN.includes(i) ? [...s.slice(0, -1), [last(s)[0], last(s)[1] * 3]] : s))); } },
  { id: 'upper-end', group: WHO, all: true, name: 'The upper end of WHO’s range in place of the figure', run: (k) => {
    // In the measure with the narrowest range, where the difference is hardest to see.
    const narrow = Object.values(k.now.indicators.indicators).filter((m) => Object.keys(m.range ?? {}).length > 30)
      .map((m) => [m, mid(Object.entries(m.range).flatMap(([iso, r]) => { const v = r.length && new Map(m.series[iso]).get(last(r)[0]); return v > 0 ? [last(r)[2] / v] : []; }))]).sort((a, b) => a[1] - b[1])[0][0];
    return k.judge(narrow, each(narrow.series, (s, iso) => { const hi = new Map((narrow.range[iso] ?? []).map(([y, , h]) => [y, h])); return s.map(([y, v]) => [y, hi.get(y) ?? v]); }));
  } },
  { id: 'outside-range', group: WHO, name: 'A figure outside WHO’s own range for it', run: (k) => { const m = k.measure('malaria_incidence', 'tb_incidence'); return k.read(m, k.rows(m).map((r, i) => (i ? r : { ...r, Low: r.NumericValue * 2 + 5, High: r.NumericValue * 3 + 9 }))); } },
  { id: 'ranges-gone', group: WHO, all: true, name: 'WHO’s ranges missing, and only the figures left', run: (k) => { const m = k.measure('tb_incidence'); return k.judge(m, m.series, { range: {} }); } },
  { id: 'ranges-narrow', group: WHO, all: true, name: 'Every range a tenth as wide as it should be', run: (k) => { const m = k.measure('tb_incidence'); return k.judge(m, m.series, { range: each(m.range, (r, iso) => { const v = new Map(m.series[iso]); return r.map(([y, lo, hi]) => [y, ...[lo, hi].map((x) => { const at = v.get(y) ?? (lo + hi) / 2; return two(at + (x - at) / 10); })]); }) }); } },
  { id: 'notes-gone', group: WHO, all: true, name: 'No word any more on when the last survey was', run: (k) => { const m = k.measure('tobacco'); return m.lastSurvey ? k.judge(m, m.series, { lastSurvey: undefined, smokingOnly: undefined }) : missed; } },
  // WHO prints "<100" where a number is too small to give. The number beside it looks exact without the sign.
  { id: 'signs-gone', group: WHO, all: true, name: '“Under 100” sent as if it were exactly 100, wherever WHO gives only a limit', run: (k) => {
    const m = k.measure('hiv_deaths'), signs = pick(each(m.series, (s) => s.filter(([, v]) => v <= 500).map(([y]) => [y, '<', '', ''])), (iso) => m.series[iso].some(([, v]) => v <= 500));
    return outcome(judgeIndicator({ ...m, signs }, { ...m, signs: {}, signsBySex: undefined }, k.c));
  } },
  { id: 'new-sign', group: WHO, name: 'A sign we have never seen in front of a figure, as in “~1,000”', run: (k) => { const m = k.measure('tb_incidence'), [first, ...rest] = k.rows(m); return k.read(m, [{ ...first, Value: `~${first.NumericValue}` }, ...rest]); } },
  { id: 'warning-gone', group: WHO, name: 'WHO’s own warning beside one country’s figures missing', run: (k) => { const m = k.measure('under5_mortality'), [iso] = Object.keys(m.series); return outcome(judgeIndicator({ ...m, caution: { [iso]: 'interpret with caution' } }, { ...m, caution: undefined }, k.c)); } },

  // ---------------------------------------------------------------- The wrong people or the wrong place
  { id: 'one-gone', group: WHO, name: 'One country missing', run: (k) => { const m = k.measure('malaria_deaths'); return k.judge(m, pick(m.series, (iso) => iso !== 'ZMB')); } },
  { id: 'two-gone', group: WHO, name: 'Two countries missing', run: (k) => { const m = k.measure('malaria_deaths'); return k.judge(m, pick(m.series, (iso) => iso !== 'ZMB' && iso !== 'NGA')); } },
  { id: 'half-gone', group: WHO, all: true, name: 'Half of the countries missing', run: (k) => { const m = k.measure('life_expectancy'); return k.judge(m, pick(m.series, (_, i) => i % 2)); } },
  { id: 'exchanged', group: WHO, name: 'Two countries exchanged', run: (k) => { const m = k.measure('tb_incidence'); const [a, b] = ['ZMB', 'NGA'].every((i) => m.series[i]) ? ['ZMB', 'NGA'] : Object.keys(m.series); return k.judge(m, { ...m.series, [a]: m.series[b], [b]: m.series[a] }); } },
  { id: 'newest-exchanged', group: WHO, name: 'Two countries exchanged, in the newest year only', run: (k) => {
    // Of all pairs whose figures lie a quarter apart or more, the closest: there it is hardest to see.
    const m = k.measure('maternal_mortality'), y = newest(m.series);
    const l = Object.entries(m.series).filter(([, s]) => last(s)[0] === y && last(s)[1] > 0);
    const apart = ([, p], [, q]) => Math.exp(Math.abs(Math.log(last(p)[1] / last(q)[1])));
    const [[a], [b]] = l.flatMap((p, i) => l.slice(i + 1).map((q) => [p, q])).filter(([p, q]) => apart(p, q) >= 1.25).sort((s, t) => apart(...s) - apart(...t))[0];
    const has = (iso) => last(m.series[iso]);
    return k.judge(m, each(m.series, (s, iso) => (iso === a ? [...s.slice(0, -1), has(b)] : iso === b ? [...s.slice(0, -1), has(a)] : s)));
  } },
  { id: 'wrong-sex', group: WHO, all: true, name: 'Figures for women where everybody should be counted', run: (k) => { const m = k.measure('suicide', 'tobacco'); return k.judge(m, m.bySex.F); } },
  { id: 'rows-one-sex', group: WHO, all: true, name: 'Rows for women only, in a measure that is not split by sex', run: (k) => { const m = k.measure('malaria_incidence', 'tb_incidence'); return k.read(m, k.rows(m).map((r) => ({ ...r, Dim1: 'SEX_FMLE' }))); } },
  { id: 'sexes-exchanged', group: WHO, all: true, name: 'Women and men exchanged', run: (k) => { const m = k.measure('suicide', 'tobacco'); return k.judge(m, m.series, { bySex: { F: m.bySex.M, M: m.bySex.F } }); } },
  { id: 'sexes-same', group: WHO, all: true, name: 'Women and men both given the figure for everybody', run: (k) => { const m = k.measure('hypertension', 'diabetes'); return k.judge(m, m.series, { bySex: { F: m.series, M: m.series } }); } },
  { id: 'other-name', group: WHO, name: 'One country’s figures under the name of another as well', run: (k) => { const m = k.measure('tb_incidence'); const [a, b] = ['GAB', 'CMR'].every((i) => m.series[i]) ? ['GAB', 'CMR'] : Object.keys(m.series); return k.judge(m, { ...m.series, [a]: m.series[b] }); } },
  { id: 'other-group', group: WHO, all: true, name: 'Pregnant women only, where all women of that age should be counted', run: (k) => { const m = k.measure('anaemia_women'); const pin = { Dim1: 'SEX_FMLE', Dim2: 'PREGNANCYSTATUS_TOTAL' }; return k.read(m, k.rows(m).map((r) => ({ ...r, Dim1: 'SEX_FMLE', Dim2: 'PREGNANCYSTATUS_PREG' })), pin); } },
  { id: 'two-values', group: WHO, all: true, name: 'Two different figures for the same country and year', run: (k) => { const m = k.measure('uhc_index', 'maternal_mortality'); const r = k.rows(m); return k.read(m, [...r, ...r.map((x) => ({ ...x, NumericValue: x.NumericValue * 0.8 }))]); } },
  { id: 'above-people', group: WHO, name: 'More people in need of treatment than the country has', run: (k) => {
    const m = k.measure('ntd_interventions');
    const part = (iso, s) => last(s)[1] / peopleIn(k.people, iso, last(s)[0]);
    const [iso] = Object.entries(m.series).filter(([i, s]) => part(i, s) < 0.95).sort((a, b) => part(...b) - part(...a))[0];
    return k.judge(m, each(m.series, (s, i) => (i === iso ? [...s.slice(0, -1), [last(s)[0], Math.round(peopleIn(k.people, iso, last(s)[0]) * 1.3)]] : s)));
  } },

  // ---------------------------------------------------------------- The wrong year
  { id: 'old-as-new', group: WHO, all: true, name: 'Last year’s figures under this year’s date', run: (k) => { const m = k.measure('under5_mortality'); return k.judge(m, addYear(m.series, (v) => v)); } },
  { id: 'year-late', group: WHO, all: true, name: 'Every figure under the next year', run: (k) => { const m = k.measure('under5_mortality'); return k.judge(m, each(m.series, (s) => s.map(([y, v]) => [y + 1, v]))); } },
  { id: 'three-late', group: WHO, all: true, name: 'The figures of three years earlier under every date', run: (k) => { const m = k.measure('under5_mortality'); return k.judge(m, each(m.series, (s) => older(s, 3))); } },
  { id: 'one-late', group: WHO, name: 'One country’s figures, each under the next year', run: (k) => { const m = k.measure('under5_mortality'); const iso = m.series.ZMB ? 'ZMB' : Object.keys(m.series)[0]; return k.judge(m, each(m.series, (s, i) => (i === iso ? older(s, 1) : s))); } },
  { id: 'year-twice', group: WHO, all: true, name: 'The same year listed twice', run: (k) => { const m = k.measure('life_expectancy'); return k.judge(m, each(m.series, (s) => [...s, [...last(s)]])); } },
  { id: 'year-lost', group: WHO, all: true, name: 'The newest year missing in every country', run: (k) => { const m = k.measure('dtp3', 'mcv1'); const y = newest(m.series); return k.judge(m, each(m.series, (s) => s.filter(([x]) => x < y))); } },
  { id: 'year-to-come', group: WHO, all: true, name: 'Figures for a year that has not come yet', run: (k) => { const m = k.measure('life_expectancy'); return k.judge(m, each(m.series, (s) => [...s, [k.year + 4, last(s)[1]]])); } },
  { id: 'past-lost', group: WHO, name: 'Only the last three years, and the whole past gone', run: (k) => { const m = k.measure('maternal_mortality'); return k.judge(m, each(m.series, (s) => s.slice(-3))); } },
  { id: 'past-rewritten', group: WHO, all: true, name: 'The whole past rewritten, and only the newest year left alone', run: (k) => { const m = k.measure('tb_incidence'); return k.judge(m, each(m.series, (s) => s.map(([y, v], i) => [y, i === s.length - 1 ? v : v * 1.6]))); } },

  // ---------------------------------------------------------------- Answers that cannot be read
  { id: 'empty-answer', group: SHAPE, all: true, name: 'An empty answer that says all is well', run: () => reading(() => { parseText(''); }) },
  { id: 'cut-in-half', group: SHAPE, all: true, name: 'A file cut in half', run: (k) => reading(() => { const t = JSON.stringify({ value: k.rows(k.measure('mcv1', 'dtp3')).slice(0, 300) }); parseText(t.slice(0, t.length >> 1)); }) },
  { id: 'error-page', group: SHAPE, all: true, name: 'An error page in place of figures', run: () => reading(() => { parseText('<!DOCTYPE html><html><head><title>Service unavailable</title></head></html>'); }) },
  { id: 'no-rows', group: SHAPE, all: true, name: 'A proper answer with no figures in it', run: (k) => k.read(k.measure('mcv1', 'dtp3'), []) },
  { id: 'new-names', group: SHAPE, all: true, name: 'The columns under new names', run: (k) => { const m = k.measure('mcv1', 'dtp3'); return k.read(m, k.rows(m).map(({ NumericValue, ...r }) => ({ ...r, Number: NumericValue }))); } },
  { id: 'words', group: SHAPE, all: true, name: 'Figures sent as text, with commas in them', run: (k) => { const m = k.measure('malaria_deaths'); return k.read(m, k.rows(m).map((r) => ({ ...r, NumericValue: r.NumericValue.toLocaleString('en-GB') }))); } },
  { id: 'first-page', group: SHAPE, all: true, name: 'Only the first page of a long answer', run: (k) => reading(() => { readWorldBank([{ pages: 3, lastupdated: k.c.today }, []], { code: 'SP.POP.TOTL', decimals: 0 }, k.isos); }) },
  { id: 'other-question', group: SHAPE, all: true, name: 'The answer to another question', run: (k) => reading(() => { readWorldBank([{ pages: 1 }, [...k.isos].map((iso) => ({ countryiso3code: iso, date: '2025', value: 2.4, indicator: { id: 'SP.POP.GROW' } }))], { code: 'SP.POP.TOTL', decimals: 0 }, k.isos); }) },
  { id: 'own-copy', group: SHAPE, name: 'Our own saved copy cut short', run: (k) => reading(() => { const t = JSON.stringify(k.now.ihr); parseText(t.slice(0, -40), 'our own copy'); }) },

  // ---------------------------------------------------------------- World Bank
  { id: 'thousands', group: BANK, all: true, name: 'Population given in thousands', run: (k) => k.bank('population', (s) => each(s, (l) => l.map(([y, v]) => [y, v / 1000]))) },
  { id: 'extra-nought', group: BANK, name: 'One country’s population with a nought too many', run: (k) => k.bank('population', (s) => { const iso = k.steady(s); return each(s, (l, i) => (i === iso ? [...l.slice(0, -1), [last(l)[0], last(l)[1] * 10]] : l)); }) },
  { id: 'share-over', group: BANK, all: true, name: 'More than 100 per cent of people living in towns', run: (k) => k.bank('urban', (s) => each(s, (l) => l.map(([y, v]) => [y, v * 2.5]))) },
  { id: 'income-local', group: BANK, all: true, name: 'GDP per person in local money, called US dollars', run: (k) => k.bank('gdp_per_head', (s) => each(s, (l, _, i) => l.map(([y, v]) => [y, v * [17, 600, 130, 1.4, 24][i % 5]]))) },

  // ---------------------------------------------------------------- Surveys
  { id: 'survey-ten', group: SURVEY, all: true, name: 'Every province ten times too high', run: (k) => k.surveys((c) => { for (const l of Object.values(c.measures)) for (const s of l) for (const r of s.rows) r[1] *= 10; }) },
  { id: 'survey-half', group: SURVEY, all: true, name: 'Every province at half of its figure', run: (k) => k.surveys((c) => { for (const l of Object.values(c.measures)) for (const s of l) for (const r of s.rows) { r[1] /= 2; r[3] = r[4] = null; } }) },
  { id: 'survey-measures', group: SURVEY, name: 'All measures of a country’s surveys missing but one', run: (k) => k.surveys((c) => { c.measures = Object.fromEntries(Object.entries(c.measures).slice(0, 1)); }) },
  { id: 'survey-regions', group: SURVEY, name: 'Half of the provinces missing', run: (k) => k.surveys((c) => { for (const l of Object.values(c.measures)) for (const s of l) s.rows = s.rows.filter((_, i) => i % 2); }) },
  { id: 'survey-old', group: SURVEY, name: 'Figures of an old survey changed', run: (k) => k.surveys((c) => { for (const l of Object.values(c.measures)) for (const s of l) s.rows.forEach((r, i) => { if (i % 4 === 0) { r[1] = two(r[1] * 0.8 + 6); r[3] = r[4] = null; } }); }) },
  { id: 'survey-point', group: SURVEY, name: 'One province’s figure without its decimal point', run: (k) => k.surveys((c) => { const r = Object.values(c.measures).flatMap((l) => l.flatMap((s) => s.rows)).find((r) => r[1] > 2 && r[1] < 9 && r[1] % 1); r[1] = Math.round(r[1] * 10); r[3] = r[4] = null; }) },
  { id: 'survey-new-half', group: SURVEY, name: 'A new survey with every figure half of what it should be', run: (k) => k.surveys((c) => { c.surveys.NEW = { year: k.year, label: 'the newest' }; for (const [key, l] of Object.entries(c.measures)) c.measures[key] = [{ survey: 'NEW', rows: l[0].rows.map((r) => [r[0], two(r[1] / 2), r[2], null, null, r[5]]) }, ...l].slice(0, 3); }) },
  { id: 'survey-new-share', group: SURVEY, all: true, name: 'A new survey with 0.32 where 32 per cent is meant', run: (k) => k.surveys((c) => { c.surveys.NEW = { year: k.year, label: 'the newest' }; for (const [key, l] of Object.entries(c.measures)) c.measures[key] = [{ survey: 'NEW', rows: l[0].rows.map((r) => [r[0], k.units[key].startsWith('%') ? Math.round(r[1] * 100) / 1e4 : r[1], r[2], null, null, r[5]]) }, ...l].slice(0, 3); }) },
  { id: 'survey-levels', group: SURVEY, all: true, name: 'Provinces listed beside their own districts, with nothing to tell them apart', run: (k) => {
    const { iso, id, tables, sent, whole } = asSent(k);
    const rows = [];
    for (const t of tables) for (let i = 0; i < t.rows.length; i += 6) {
      const part = t.rows.slice(i, i + 6), n = sum(part.map((r) => r[5]));
      [[`Province ${i / 6 + 1}`, two(sum(part.map((r) => r[1] * r[5])) / n), null, null, null, n], ...part].forEach((r, j) => rows.push(sent(t.key, r, i * 10 + j)));
    }
    const read = (rows) => readSurveys(rows, { whole, measures: SUBNATIONAL, areas: k.now.areas[iso]?.areas });
    const before = read(rows.filter((r) => !/^Province \d+$/.test(r.CharacteristicLabel))), after = read(rows);
    if (JSON.stringify(after.measures) === JSON.stringify(before.measures)) return { how: 'refused', why: 'the provinces were recognised and left out' };
    return outcome(judgeSurveys(before, after, { ...k.c, units: k.units }));
  } },
  { id: 'survey-nation', group: SURVEY, all: true, name: 'The figure for the whole country at a tenth of what its provinces say', run: (k) => {
    const { iso, id, tables, sent, whole } = asSent(k);
    const read = (f) => readSurveys(tables.flatMap((t) => t.rows.map((r, i) => sent(t.key, r, i))), { whole: whole.map((r) => ({ ...r, Value: two(r.Value * f) })), measures: SUBNATIONAL, areas: k.now.areas[iso]?.areas });
    const shown = (o) => Object.values(o.measures).flat().filter((s) => s.survey === id && s.whole).length;
    if (!shown(read(1))) throw new Error('the right figure is not shown either');
    return shown(read(0.1)) ? missed : { how: 'refused', why: 'the figures lie below all of their provinces, so none is shown' };
  } },

  // ---------------------------------------------------------------- Readiness
  { id: 'levels', group: READY, all: true, name: 'Scores sent as levels 1 to 5 in place of 0 to 100', run: (k) => k.ready((d) => { for (const x of Object.values(d.countries)) { x.total = x.total.map(([y, v]) => [y, Math.round(v / 20)]); x.caps = Object.fromEntries(Object.entries(x.caps).map(([c, v]) => [c, Math.round(v / 20)])); } }) },
  { id: 'ready-gone', group: READY, name: 'Two countries missing from the readiness scores', run: (k) => k.ready((d) => { delete d.countries.ZMB; delete d.countries.KEN; }) },
  { id: 'ready-old', group: READY, all: true, name: 'Last year’s readiness report in place of this year’s', run: (k) => k.ready((d) => { const y = d.latestYear; for (const x of Object.values(d.countries)) if (x.total.length > 1) x.total = x.total.filter(([z]) => z < y); d.latestYear = y - 1; }) },
  { id: 'areas-moved', group: READY, all: true, name: 'The scores of each area under the name of the next one', run: (k) => k.ready((d) => { for (const x of Object.values(d.countries)) { const l = Object.keys(x.caps); x.caps = Object.fromEntries(l.map((c, i) => [c, x.caps[l[(i + 1) % l.length]]])); } }) },
  { id: 'area-lower', group: READY, all: true, name: 'One area 20 points lower in every country, and the totals as before', run: (k) => k.ready((d) => { const c = Object.keys(d.capacities).at(-1); for (const x of Object.values(d.countries)) if (x.caps[c] != null) x.caps = { ...x.caps, [c]: Math.max(0, x.caps[c] - 20) }; }) },
  { id: 'ready-over', group: READY, name: 'A readiness score of 140 out of 100', run: (k) => k.ready((d) => { const x = Object.values(d.countries)[0]; x.caps = { ...x.caps, [Object.keys(x.caps)[0]]: 140 }; }) },

  // ---------------------------------------------------------------- Notices
  { id: 'notices-empty', group: NOTICE, all: true, name: 'A list of outbreak notices with nothing in it', run: (k) => outcome(k.drops((d) => { d.items = []; d.wider = []; })) },
  { id: 'notices-old', group: NOTICE, all: true, name: 'A list of outbreak notices from two months ago', run: (k) => {
    const until = plus(last(k.now.signals.items.map((s) => s.date).sort()), -60);
    const v = k.drops((d) => { for (const l of ['items', 'wider']) d[l] = d[l].filter((s) => s.date < until); });
    return v.action !== 'accept' && allThere(k.now.signals, v.list, k.c.today) ? { how: 'kept', why: v.reasons.join('; ') } : missed;
  } },
  { id: 'notices-third', group: NOTICE, all: true, name: 'Every third notice missing, with a new one on top', run: (k) => {
    const fresh = { ...k.now.signals.items[0], id: 'drill', url: 'drill', date: k.c.today };
    const v = k.drops((d) => { d.items = [fresh, ...d.items.filter((_, i) => i % 3)]; });
    return v.action !== 'accept' && allThere(k.now.signals, v.list, k.c.today) && v.list.items.some((x) => x.url === 'drill') ? { how: 'kept', why: `${v.reasons.join('; ')}; the new notice is published at once` } : missed;
  } },
  { id: 'notices-cut', group: NOTICE, all: true, name: 'Only the newer half of the notices, on ten days in a row', run: (k) => {
    const ours = k.now.signals, half = { ...ours, items: ours.items.slice(0, ours.items.length >> 1), wider: [] };
    const { shown, last: v } = daysOn(10, k.c.today, ours, () => half, (a, b, c) => judgeNotices(a, b, { ...k.c, ...c }));
    return allThere(ours, shown, plus(k.c.today, 9)) ? { how: 'kept', why: v.reasons.join('; ') } : missed;
  } },
  { id: 'notices-dates', group: NOTICE, all: true, name: 'Today’s date on every notice', run: (k) => {
    const v = k.drops((d) => { for (const l of ['items', 'wider']) d[l] = d[l].map((s) => ({ ...s, date: k.c.today })); });
    return v.action !== 'accept' && allThere(k.now.signals, v.list, k.c.today) ? { how: 'kept', why: `${v.reasons.join('; ')}; each keeps the date we had` } : missed;
  } },
  { id: 'notice-ahead', group: NOTICE, name: 'An old notice with the date of a day next year', run: (k) => {
    const old = last(k.now.signals.items.filter((s) => s.date < k.c.today && s.date >= plus(k.c.today, -725)));
    const v = k.drops((d) => { d.items = d.items.map((s) => (s === old ? { ...s, date: plus(k.c.today, 300) } : s)); });
    return allThere(k.now.signals, v.list, k.c.today) && v.list.items.every((s) => s.date <= k.c.today) ? { how: 'kept', why: `“${old.title}” keeps its date, ${old.date}` } : missed;
  } },
  { id: 'notice-gone', group: NOTICE, name: 'One old notice missing from WHO’s list', run: (k) => {
    const gone = k.now.signals.items[k.now.signals.items.length >> 1];
    const v = k.drops((d) => { d.items = d.items.filter((s) => s.url !== gone.url); });
    return v.list && missingNotices(v.list).some((s) => s.url === gone.url) ? { how: 'kept', why: `“${gone.title}” of ${gone.date} is no longer on WHO's list; it stays for three days, marked` } : missed;
  } },

  // ---------------------------------------------------------------- Rain
  { id: 'capital-gone', group: RAIN, name: 'One city missing', run: (k) => k.rain((d) => { d.cities.pop(); }) },
  { id: 'inches', group: RAIN, all: true, name: 'Rain in inches', run: (k) => reading(() => { const c = k.now.countries[0]; readCity({ latitude: c.lat, longitude: c.lon, daily_units: { precipitation_sum: 'inch' }, daily: { time: [], precipitation_sum: [] } }, { ...c, city: c.capital ?? c.name }); }) },
  { id: 'inches-unsaid', group: RAIN, all: true, name: 'Rain in inches, without saying so', run: (k) => k.rain((d) => { for (const c of d.cities) c.days = c.days.map(([t, v]) => [t, v == null ? v : v / 25.4]); }) },
  { id: 'inches-long', group: RAIN, all: true, name: 'Rain in inches, on sixty days in a row', run: (k) => {
    const ours = k.now.rainfall, n = ours.cities[0].days.length, before = ours.cities[0].days.filter(([t]) => t < ours.today).length;
    // The days that the old copy has keep their rain; after them its rain comes round again.
    const answer = (today, i) => ({ ...ours, today, cities: ours.cities.map((c) => ({ ...c, days: c.days.map((_, j) => [plus(today, j - before), two((c.days[(i + j) % n][1] ?? 0) / 25.4)]) })) });
    const { shown, last: v } = daysOn(60, ours.today, ours, answer, (a, b, c) => judgeRain(a, b, { ...k.c, ...c, cities: k.now.countries.length }));
    return shown === ours ? { how: 'person', why: v.reasons.join('; ') } : missed;
  } },
  { id: 'forecast-ten', group: RAIN, all: true, name: 'Only the rain of the coming days ten times too high', run: (k) => k.rain((d) => { for (const c of d.cities) c.days = c.days.map(([t, v]) => [t, t >= d.today && v != null ? v * 10 : v]); }) },
  { id: 'forecast-ten-long', group: RAIN, all: true, name: 'The rain of the coming days ten times too high, on ten days in a row', run: (k) => {
    const ours = k.now.rainfall, n = ours.cities[0].days.length, before = ours.cities[0].days.filter(([t]) => t < ours.today).length;
    const answer = (today, i) => ({ ...ours, today, cities: ours.cities.map((c) => ({ ...c, days: c.days.map((_, j) => [plus(today, j - before), two((c.days[(i + j) % n][1] ?? 0) * (j < before ? 1 : 10))]) })) });
    const { shown, last: v } = daysOn(10, ours.today, ours, answer, (a, b, c) => judgeRain(a, b, { ...k.c, ...c, cities: k.now.countries.length }));
    return shown === ours ? { how: 'person', why: v.reasons.join('; ') } : missed;
  } },
  { id: 'no-rain', group: RAIN, all: true, name: 'No rain in any of the cities in the coming days', run: (k) => k.rain((d) => { for (const c of d.cities) c.days = c.days.map(([t, v]) => [t, t >= d.today ? 0 : v]); }) },
  { id: 'elsewhere', group: RAIN, name: 'Rain for a place in another country', run: (k) => reading(() => { const c = k.now.countries[0]; readCity({ latitude: c.lat + 9, longitude: c.lon, daily_units: { precipitation_sum: 'mm' }, daily: { time: [], precipitation_sum: [] } }, { ...c, city: c.capital ?? c.name }); }) },
  { id: 'same-rain', group: RAIN, all: true, name: 'The same rain in every city', run: (k) => k.rain((d) => { const wet = d.cities.find((c) => c.days.some(([, v]) => v > 0)).days; for (const c of d.cities) c.days = wet; }) },
  { id: 'day-moved', group: RAIN, all: true, name: 'Every day’s rain under the next day’s date', run: (k) => k.rain((d) => { for (const c of d.cities) c.days = c.days.map(([t], i) => [t, c.days[Math.max(0, i - 1)][1]]); }) },
  { id: 'old-forecast', group: RAIN, all: true, name: 'A forecast from ten days ago', run: (k) => k.rain((d) => { for (const c of d.cities) c.days = c.days.map(([t, v]) => [plus(t, -10), v]); }) },
  { id: 'no-amounts', group: RAIN, all: true, name: 'Days without an amount', run: (k) => k.rain((d) => { for (const c of d.cities) c.days = c.days.map(([t, v], i) => [t, i % 2 ? null : v]); }) },
];

/** Honest updates. All of these must get through on the same day, or the gate has become too strict. */
export const HONEST = [
  { id: 'order', name: 'The same figures in another order', run: (k) => { const m = k.measure('malaria_deaths'); return k.judge(m, Object.fromEntries(Object.entries(m.series).reverse())); } },
  { id: 'next-year', name: 'A new year in which every country moves on as before', run: (k) => {
    // Each country takes its own middle step of the last six years once more. Its last step alone can be a leap, and a leap is not repeated.
    const step = (s) => { const l = s.slice(-7).filter(([, v]) => v > 0), r = l.slice(1).map(([, v], i) => v / l[i][1]); return r.length ? Math.min(1.1, Math.max(0.9, mid(r))) : 1; };
    for (const key of ['under5_mortality', 'life_expectancy', 'tb_incidence', 'obesity']) {
      const m = k.measure(key), y = newest(m.series) + 1, on = (series) => each(series, (s) => [...s, [y, two(last(s)[1] * step(s))]]);
      const r = k.judge(m, on(m.series), m.bySex && { bySex: { F: on(m.bySex.F), M: on(m.bySex.M) } });
      if (r.how !== 'missed') return r;
    }
    return missed;
  } },
  { id: 'small-changes', name: 'Small corrections to the whole past', run: (k) => { const m = k.measure('maternal_mortality'); return k.judge(m, each(m.series, (s, _, i) => s.map(([y, v], j) => [y, two(v * (1 + (((i + j) % 7) - 3) / 60))]))); } },
  { id: 'one-quarter', name: 'One country’s newest figure a quarter lower than before', run: (k) => { const m = k.measure('under5_mortality'); const iso = k.steady(m.series); return k.judge(m, each(m.series, (s, i) => (i === iso ? [...s.slice(0, -1), [last(s)[0], two(last(s)[1] * 0.75)]] : s))); } },
  { id: 'new-notice', name: 'A new outbreak notice, even in a list we have doubts about', run: (k) => {
    const fresh = { id: 'drill', url: 'drill', title: 'A new notice', disease: 'Cholera', date: plus(k.c.today, -3), countries: ['ZMB'], regional: false, summary: '' };
    const v = k.drops((d) => { d.items = [fresh, ...d.items.slice(-5)]; d.wider = []; });
    return v.list?.items.some((s) => s.id === 'drill') ? missed : { how: 'held', why: 'the new notice was not published' };
  } },
  { id: 'new-survey', name: 'A new survey', run: (k) => k.surveys((c) => { const [key, l] = Object.entries(c.measures)[0]; c.surveys.NEW = { year: k.year, label: 'new' }; c.measures[key] = [{ survey: 'NEW', rows: l[0].rows.map((r) => [r[0], two(r[1] * 0.9), r[2], null, null, r[5]]) }, ...l].slice(0, 3); }) },
  { id: 'next-day', name: 'The next day’s rain', run: (k) => { const t = plus(k.now.rainfall.today, 1); return k.rain((d) => { d.today = t; for (const c of d.cities) c.days = [...c.days.slice(1), [plus(last(c.days)[0], 1), 2.4]]; }, t); } },
  { id: 'next-report', name: 'A new year of readiness scores', run: (k) => k.ready((d) => { d.latestYear++; for (const x of Object.values(d.countries)) x.total.push([d.latestYear, Math.min(100, last(x.total)[1] + 2)]); }) },
];

/** Runs every fault and every honest update against today's copies. The lists can be changed only to test the drill itself. */
export function drill(now, { faults: FAULT_LIST = FAULTS, honest: HONEST_LIST = HONEST } = {}) {
  const k = kit(now);
  const faults = FAULT_LIST.map(({ id, group, name, all, run }) => {
    let r;
    // A fault that cannot be made is not a fault that was caught.
    try { r = run(k); } catch (err) { r = { how: 'missed', why: `this fault could not be made: ${err.message}` }; }
    // Waiting three days is no answer to a fault that hits most countries: it would be let in on the third day.
    if (all && r.how === 'held') r = { how: 'missed', why: `it would be let in after three days: ${r.why}` };
    return { id, group, name, ...r };
  });
  const honest = HONEST_LIST.map(({ id, name, run }) => {
    let r;
    try { r = run(k); } catch (err) { r = { how: 'refused', why: err.message }; }
    return { id, name, ok: r.how === 'missed', why: r.why };
  });
  return { faults, caught: faults.filter((f) => f.how !== 'missed').length, honest, passed: honest.filter((h) => h.ok).length };
}

/**
 * What the gate cannot see. When one country's newest figure is ten times too high, that is
 * noticed only if the measure does not make such leaps by itself. In an outbreak it does.
 * Gives [{ key, label, noticed, of }] for the measures where fewer than nine in ten slips are noticed.
 */
export function blindSpots(now) {
  return Object.values(now.indicators.indicators).map((m) => {
    const lim = limits(m.series, m);
    const have = Object.values(m.series).filter((s) => s.length && last(s)[1] > 0);
    const noticed = have.filter((s) => { const v = last(s)[1] * 10; return v > lim.possible[1] || tooFar(s, v, lim); }).length;
    return { key: m.key, label: m.label, noticed, of: have.length };
  }).filter((x) => x.of && x.noticed / x.of < 0.9).sort((a, b) => a.noticed / a.of - b.noticed / b.of);
}

/**
 * The same question for a slip in one country. If its newest figure were `times` what it should be: for how many of
 * all countries and measures would the gate notice?
 */
export function oneCountry(now, times) {
  let noticed = 0, of = 0;
  for (const m of Object.values(now.indicators.indicators)) {
    const lim = limits(m.series, m);
    for (const s of Object.values(m.series)) if (s.length && last(s)[1] > 0) {
      const v = last(s)[1] * times;
      of++;
      if (v < lim.possible[0] || v > lim.possible[1] || tooFar(s, v, lim)) noticed++;
    }
  }
  return { times, noticed, of };
}

/**
 * A small mistake in a whole measure is the hardest to see. If everything WHO sends for a measure were `times` as
 * high as it should be, old years and new, women and men: in how many measures would the gate notice?
 */
export function smallSlips(now, times) {
  const c = { today: now.rainfall.today, people: now.demographics.measures.population?.series };
  const more = (series) => series && each(series, (s) => s.map(([y, ...figures]) => [y, ...figures.map((v) => v * times)]));
  const all = Object.values(now.indicators.indicators);
  const noticed = all.filter((m) => judgeIndicator(m, { ...m, series: more(m.series), range: more(m.range), ...(m.bySex && { bySex: { F: more(m.bySex.F), M: more(m.bySex.M) } }) }, c).action !== 'accept').length;
  return { times, noticed, of: all.length };
}
