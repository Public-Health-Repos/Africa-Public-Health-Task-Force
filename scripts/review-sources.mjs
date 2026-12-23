/**
 * The source review: checks every data snapshot the site is built from and
 * writes what it finds to src/data/generated/review.json, which the site
 * publishes at /sources/.
 *
 *   node scripts/review-sources.mjs            quick review of the stored snapshots
 *   node scripts/review-sources.mjs --full     also reads a share of the figures again
 *                                              from WHO, asks a second publisher and
 *                                              looks for newer boundary files
 *   --accept-boundaries   record today's boundary files as the ones on the map
 *                         (run after scripts/build-geo.mjs)
 *   --summary <file>      also write a short Markdown summary (used for the standing issue)
 *
 * It never changes a figure. Figures refresh themselves (scripts/fetch-data.mjs);
 * this script only reports, so that a person decides what to do about a flag.
 *
 * Levels:  flag = a person should look.  note = known and worth watching.  ok = passed.
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sharedJumps } from './lib/jumps.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const gen = path.join(root, 'src/data/generated');
const args = process.argv.slice(2);
const FULL = args.includes('--full');
const ACCEPT = args.includes('--accept-boundaries');
const summaryPath = args.includes('--summary') ? args[args.indexOf('--summary') + 1] : null;

const load = async (p, fallback) => { try { return JSON.parse(await readFile(p, 'utf8')); } catch { return fallback; } };
const [indicatorsRaw, ihr, signals, rainfall, demographics, subnational, status, previous, countries, areas] = await Promise.all([
  load(path.join(gen, 'indicators.json'), { indicators: {} }), load(path.join(gen, 'ihr.json'), {}), load(path.join(gen, 'signals.json'), { items: [] }),
  load(path.join(gen, 'rainfall.json'), { cities: [] }), load(path.join(gen, 'demographics.json'), { measures: {} }), load(path.join(gen, 'subnational.json'), { countries: {}, catalogue: [] }),
  load(path.join(gen, 'status.json'), {}), load(path.join(gen, 'review.json'), null), load(path.join(root, 'src/data/countries.json'), []), load(path.join(root, 'src/data/areas.json'), {}),
]);
// Flags a person has already looked at, with the reason. They are reported as notes.
const acknowledged = await load(path.join(root, 'src/data/review-acknowledged.json'), []);
const looked = (item) => acknowledged.find((a) => item.startsWith(a.starts));
const methodChanges = await load(path.join(root, 'src/data/method-changes.json'), {});
// Surveys that a person has taken out of the site, or has found right although a test doubted them.
const surveysLooked = await load(path.join(root, 'src/data/surveys-checked.json'), []);
const indicators = indicatorsRaw.indicators;
const name = Object.fromEntries(countries.map((c) => [c.iso3, c.name]));
const N = countries.length;
const now = new Date();
const YEAR = now.getUTCFullYear();
const days = (iso) => Math.floor((now - new Date(iso)) / 864e5);
const memory = previous?.memory ?? {};
const checks = [];
const add = (group, level, title, detail, items = []) => checks.push({ id: `${group}-${checks.length + 1}`, group, level, title, detail, items: items.slice(0, 2000), more: Math.max(0, items.length - 2000) });
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const getJson = async (url) => { const r = await fetch(url, { signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error(`${r.status} ${url}`); return r.json(); };

// ---------------------------------------------------------------- 1. Sources
const SOURCES = {
  indicators: ['WHO Global Health Observatory', 'Health indicators for every country'],
  ihr: ['WHO e-SPAR', 'Emergency readiness scores'],
  signals: ['WHO Disease Outbreak News', 'Outbreak notices'],
  rainfall: ['Open-Meteo', 'Rainfall for each capital'],
  demographics: ['World Bank World Development Indicators', 'Population and age structure'],
  subnational: ['The DHS Program', 'Survey results by province and county'],
};
const sources = Object.entries(SOURCES).map(([key, [publisher, what]]) => {
  const s = status[key] ?? {};
  const age = s.lastSuccess ? days(s.lastSuccess) : null;
  return { key, publisher, what, lastSuccess: s.lastSuccess ?? null, ok: s.ok !== false && age != null, ageDays: age, error: s.error ?? null };
});
const stale = sources.filter((s) => s.ageDays == null || s.ageDays > 8);
const failing = sources.filter((s) => status[s.key]?.ok === false);
// One missed answer is ordinary, and the next refresh is hours away. It needs a person only when it lasts.
if (failing.length) add('Sources', failing.some((s) => s.ageDays == null || s.ageDays > 2) ? 'flag' : 'note', `${failing.length} ${failing.length === 1 ? 'source' : 'sources'} did not answer on the last attempt`, 'The site is still showing the last good copy, with its date. This becomes a flag if it lasts more than two days: the source may have moved or changed format.', failing.map((s) => `${s.publisher}: ${s.error ?? 'no detail'}`));
if (stale.length) add('Sources', 'flag', `${stale.length} ${stale.length === 1 ? 'source has' : 'sources have'} not refreshed for more than eight days`, 'Sources are fetched every day. A gap this long means the fetch is failing quietly.', stale.map((s) => `${s.publisher}: ${s.ageDays == null ? 'never fetched' : `${s.ageDays} days ago`}`));
// Parts that failed on their own, or that the gate held back, keep an older copy. Say which, and for how long.
const partName = (k, part) => (k === 'indicators' ? indicators[part]?.label : name[part]) ?? part;
const carried = Object.entries(status).flatMap(([k, s]) => Object.entries(s?.carried ?? {}).map(([part, c]) => ({ line: `${SOURCES[k]?.[0] ?? k}, ${partName(k, part)}: copy from ${c.since || 'an earlier day'} (${c.why})`, age: c.since ? days(c.since) : 99 })));
const heldNow = Object.entries(status).filter(([, s]) => s?.held && Object.keys(s.held).length);
if (carried.length) add('Sources', carried.some((c) => c.age > 8) ? 'flag' : 'note', `${carried.length} ${carried.length === 1 ? 'part of a source is' : 'parts of our sources are'} older than the rest`, 'A new version failed to arrive or did not pass our checks, so the last good copy is still shown with its date. A person should look if this lasts more than eight days.', carried.map((c) => c.line));
if (heldNow.length) add('Sources', 'note', `A new version is being held back for ${heldNow.length} ${heldNow.length === 1 ? 'source' : 'sources'}`, 'It changed more than we expect. It will be accepted if the source repeats it on three different days.', heldNow.map(([k]) => SOURCES[k]?.[0] ?? k));
if (!failing.length && !stale.length) add('Sources', 'ok', `All ${sources.length} sources refreshed within the last eight days`, 'Every source answered and returned data in the expected shape.');

// ------------------------------------------------------------- 2. Indicators
const keys = Object.keys(indicators);
const coverage = {};
const lagging = [], thin = [], dropped = [], odd = [], jumps = [], everywhere = [], knownChange = [];
for (const k of keys) {
  const ind = indicators[k];
  const series = ind.series ?? {};
  const isos = Object.keys(series).filter((i) => series[i]?.length);
  coverage[k] = isos.length;
  const newest = Math.max(0, ...isos.map((i) => series[i].at(-1)[0]));
  if (newest && YEAR - newest >= 5) lagging.push(`${ind.label}: newest figure is for ${newest}`);
  if (ind.kind === 'estimate' && isos.length < 40) thin.push(`${ind.label}: ${isos.length} of ${N} countries`);
  if (memory.coverage?.[k] != null && memory.coverage[k] - isos.length >= 3) dropped.push(`${ind.label}: ${memory.coverage[k]} countries last time, ${isos.length} now`);
  const isPct = /^%/.test(ind.unit);
  for (const iso of isos) {
    for (const [y, v] of series[iso]) {
      if (v < 0 || (isPct && v > 100.5) || (k === 'life_expectancy' && (v < 30 || v > 90))) odd.push(`${ind.label}, ${name[iso]}, ${y}: ${v}`);
    }
    // A sudden move between the last two published years, however far apart, is usually a revision or a real shock; either way worth a look.
    const s = series[iso];
    if (ind.kind === 'estimate' && s.length >= 2) {
      const [y1, a] = s.at(-2), [y2, b] = s.at(-1);
      if (a > 0 && Math.abs(b - a) / a > 0.5 && Math.abs(b - a) > (isPct ? 5 : 0)) jumps.push(`${ind.label}, ${name[iso]}: ${a} in ${y1} to ${b} in ${y2}`);
    }
  }
  for (const j of sharedJumps(ind)) {
    const line = `${ind.label}: ${j.share}% of ${j.n} countries ${j.up ? 'rose' : 'fell'} by more than 40% between ${j.from} and ${j.to}`;
    if (methodChanges[k]?.from === j.to) knownChange.push(line);
    else everywhere.push(line);
  }
}
// The other way round: a listed measure whose jump is gone has probably been revised by WHO, and its years may be comparable again.
const settled = Object.entries(methodChanges).filter(([k, m]) => indicators[k] && !sharedJumps(indicators[k]).some((j) => j.to === m.from)).map(([k, m]) => `${indicators[k].label}: listed from ${m.from}`);
const oddSeen = odd.filter(looked);
const oddOpen = odd.filter((o) => !looked(o));
if (oddSeen.length) add('Health indicators', 'note', `${oddSeen.length} out-of-range ${oddSeen.length === 1 ? 'value has' : 'values have'} been looked at and explained`, [...new Set(oddSeen.map((o) => looked(o).why))].join(' '), oddSeen);
odd.length = 0; odd.push(...oddOpen);
if (odd.length) add('Health indicators', 'flag', `${odd.length} ${odd.length === 1 ? 'value is' : 'values are'} outside the possible range`, 'A percentage above 100, a negative number or an impossible life expectancy. These are almost always errors at the source or in our reading of it.', odd);
else add('Health indicators', 'ok', `${oddSeen.length ? 'All other values' : 'All values'} in ${keys.length} indicators are within their possible range`, 'No negative numbers, no percentages above 100, no impossible life expectancies.');
if (dropped.length) add('Health indicators', 'flag', `${dropped.length} ${dropped.length === 1 ? 'indicator has' : 'indicators have'} lost countries since the last review`, 'WHO may have withdrawn figures, or our fetch may be missing part of the data.', dropped);
if (lagging.length) add('Health indicators', 'note', `${lagging.length} of ${keys.length} indicators have no figure newer than five years`, 'WHO has not published a newer year. Pages that use these say which year they show.', lagging);
if (thin.length) add('Health indicators', 'note', `${thin.length} estimated ${thin.length === 1 ? 'indicator covers' : 'indicators cover'} fewer than 40 countries`, 'Continental medians for these rest on a subset of countries.', thin);
if (everywhere.length) add('Health indicators', 'flag', `${everywhere.length} ${everywhere.length === 1 ? 'estimate' : 'estimates'} jumped in most countries at once`, 'Health does not change that fast everywhere. A new method is far more likely, so the years on either side should not be compared. If so, add the measure to src/data/method-changes.json.', everywhere);
if (knownChange.length) add('Health indicators', 'note', `${knownChange.length} ${knownChange.length === 1 ? 'estimate has' : 'estimates have'} changed method, and the site does not compare the years on either side`, 'Pages that show the measure say so.', knownChange);
if (settled.length) add('Health indicators', 'flag', `${settled.length} ${settled.length === 1 ? 'measure is' : 'measures are'} listed as having changed method, but no jump is left in the figures`, 'WHO has probably recalculated the earlier years. If so, take the measure off src/data/method-changes.json, so that the site compares its years again.', settled);
if (jumps.length) add('Health indicators', 'note', `${jumps.length} ${jumps.length === 1 ? 'figure' : 'figures'} moved by more than half between the last two published years`, 'Often a revision of the method rather than a change on the ground. Check before quoting.', jumps);

// ----------------------------------------------------------- 3. Demographics
const pop = demographics.measures?.population?.series ?? {};
const popTotal = Object.values(pop).reduce((t, s) => t + (s.at(-1)?.[1] ?? 0), 0);
const popYear = Math.max(0, ...Object.values(pop).map((s) => s.at(-1)?.[0] ?? 0));
if (Object.keys(pop).length < N) add('Demographics', 'flag', `Population is missing for ${N - Object.keys(pop).length} ${N - Object.keys(pop).length === 1 ? 'country' : 'countries'}`, 'Every country should have a population figure.', countries.filter((c) => !pop[c.iso3]).map((c) => c.name));
if (memory.popTotal && Math.abs(popTotal - memory.popTotal) / memory.popTotal > 0.03) add('Demographics', 'flag', 'Africa\'s total population moved by more than 3% since the last review', `From ${Math.round(memory.popTotal / 1e6)} million to ${Math.round(popTotal / 1e6)} million. A change this size in a week points to a revision or a fetch problem.`);
else add('Demographics', YEAR - popYear >= 3 ? 'note' : 'ok', `Population figures are for ${popYear}`, `${Object.keys(pop).length} of ${N} countries, about ${(popTotal / 1e9).toFixed(2)} billion people in total.`);

// --------------------------------------------------------------- 4. Readiness
const ihrMissing = countries.filter((c) => !ihr.countries?.[c.iso3] || ihr.countries[c.iso3].total.at(-1)?.[0] !== ihr.latestYear).map((c) => c.name);
add('Readiness', YEAR - (ihr.latestYear ?? 0) >= 2 ? 'note' : 'ok', `Readiness scores are for ${ihr.latestYear}`, ihrMissing.length ? `${ihrMissing.length} ${ihrMissing.length === 1 ? 'country has' : 'countries have'} not reported for that year and ${ihrMissing.length === 1 ? 'shows' : 'show'} an earlier score.` : 'Every country has reported for that year.', ihrMissing);

// The fifteen capacities must add up to WHO's own total.
const mismatch = Object.values(ihr.corrected ?? {}).reduce((t, n) => t + n, 0);
if (ihr.offTotal?.length) add('Readiness', 'flag', `The fifteen capacities do not add up to the published score in ${ihr.offTotal.length} ${ihr.offTotal.length === 1 ? 'country' : 'countries'}`, 'WHO publishes a total and its parts. When they disagree, one of them is wrong.', ihr.offTotal.map((i) => name[i] ?? i));
else if (ihr.offTotal) add('Readiness', 'ok', 'The fifteen capacities add up to WHO\'s published score in every country', 'Checked for each country\'s latest year.');
if (mismatch) add('Readiness', 'note', `WHO\'s ready-made score for one capacity disagrees with its own questions in ${mismatch} ${mismatch === 1 ? 'country' : 'countries'}`, 'We work the score out from the questions, which add up to WHO\'s total. The ready-made score does not.', Object.entries(ihr.corrected).map(([c, n]) => `${ihr.capacities?.[c] ?? c}: ${n} ${n === 1 ? 'country' : 'countries'}`));

// ------------------------------------------------------------ 5. Outbreak feed
const newestNotice = signals.items?.[0]?.date;
if (!newestNotice || days(newestNotice) > 45) add('Outbreak notices', 'flag', newestNotice ? `No new WHO notice about Africa for ${days(newestNotice)} days` : 'No outbreak notices found', 'WHO rarely goes this long without a notice naming an African country. The feed address or format may have changed.');
else add('Outbreak notices', 'ok', `Newest notice is ${days(newestNotice)} ${days(newestNotice) === 1 ? 'day' : 'days'} old`, `${signals.items.length} notices naming African countries are on the board, out of ${signals.scanned} read.`);
const unplaced = (signals.items ?? []).filter((s) => !s.countries?.length && !s.regional).map((s) => `${s.date}: ${s.title}`);
if (unplaced.length) add('Outbreak notices', 'flag', `${unplaced.length} ${unplaced.length === 1 ? 'notice names' : 'notices name'} no country we could recognise`, 'The software that reads notices could not place these. They need a person to read them.', unplaced);

// ----------------------------------------------------------------- 6. Rainfall
const noRain = countries.filter((c) => !(rainfall.cities ?? []).some((x) => x.iso3 === c.iso3 && x.days?.length >= 30)).map((c) => c.name);
const dry = (rainfall.cities ?? []).flatMap((c) => { const n = c.days.filter(([, v]) => v == null).length; return n ? [`${c.city}: ${n} ${n === 1 ? 'day' : 'days'}`] : []; });
if (dry.length) add('Rainfall', 'note', `The weather service sent no figure for some days in ${dry.length} ${dry.length === 1 ? 'capital' : 'capitals'}`, 'These days are shown as missing. They are never counted as dry days.', dry);
if (noRain.length) add('Rainfall', 'flag', `Rainfall is missing or short for ${noRain.length} ${noRain.length === 1 ? 'capital' : 'capitals'}`, 'Each capital should have 30 days behind and a forecast ahead.', noRain);
else add('Rainfall', 'ok', `All ${N} capitals have rainfall for the last 30 days and a forecast`, `Read on ${rainfall.today}.`);

// --------------------------------------------------- 7. Surveys and the map
const surveyIds = {};
const matchRate = {};
const oldSurvey = [], poorFit = [], fresh = [], worse = [];
for (const c of countries) {
  const src = subnational.countries?.[c.iso3];
  if (!src) continue;
  surveyIds[c.iso3] = Object.keys(src.surveys).sort();
  const newest = Object.entries(src.surveys).sort((a, b) => b[1].year - a[1].year)[0];
  if (YEAR - newest[1].year > 6) oldSurvey.push(`${c.name}: ${newest[1].label} (${YEAR - newest[1].year} years old)`);
  let rows = 0, hit = 0;
  const seen = new Set();
  for (const runs of Object.values(src.measures)) {
    const run = runs[0];
    for (const r of run.rows) { const k = `${run.survey}|${r[0]}`; if (seen.has(k)) continue; seen.add(k); rows++; if (r[2]) hit++; }
  }
  matchRate[c.iso3] = pct(hit, rows);
  if (rows && hit / rows < 0.7) poorFit.push(`${c.name}: ${hit} of ${rows} survey regions match the map`);
  const before = memory.surveyIds?.[c.iso3];
  if (before) for (const id of surveyIds[c.iso3]) if (!before.includes(id)) fresh.push(`${c.name}: ${src.surveys[id].label} (${id})`);
  if (memory.matchRate?.[c.iso3] != null && memory.matchRate[c.iso3] - matchRate[c.iso3] >= 20) worse.push(`${c.name}: ${memory.matchRate[c.iso3]}% of survey regions matched the map last time, ${matchRate[c.iso3]}% now`);
}
const none = countries.filter((c) => !subnational.countries?.[c.iso3]).map((c) => c.name);
if (fresh.length) add('Surveys and maps', 'flag', `${fresh.length} new ${fresh.length === 1 ? 'survey has' : 'surveys have'} been published since the last review`, 'The figures are already on the site. Check that the survey\'s regions still line up with the map for that country.', fresh);
if (worse.length) add('Surveys and maps', 'flag', `The map fits the newest survey less well in ${worse.length} ${worse.length === 1 ? 'country' : 'countries'}`, 'A country has probably redrawn its provinces. Its boundaries need updating (scripts/build-geo.mjs).', worse);
if (poorFit.length) add('Surveys and maps', 'note', `In ${poorFit.length} ${poorFit.length === 1 ? 'country' : 'countries'} fewer than 7 in 10 survey regions match the map`, 'Usually because the survey reports by broad zones rather than provinces. Unmatched figures are listed without shading, never drawn on the wrong area.', poorFit);
if (oldSurvey.length) add('Surveys and maps', 'note', `The newest survey is more than six years old in ${oldSurvey.length} ${oldSurvey.length === 1 ? 'country' : 'countries'}`, 'The atlas marks these as old. Only a new survey can fix this.', oldSurvey);
if (none.length) add('Surveys and maps', 'note', `${none.length} countries have no survey results below national level`, 'Their provinces are drawn without figures.', none);
const setAside = surveysLooked.filter((s) => !s.keep);
if (setAside.length) add('Surveys and maps', 'note', `${setAside.length} ${setAside.length === 1 ? 'survey is' : 'surveys are'} left out, because a person found that the figures cannot be right`, 'The page of the country says so too.', setAside.map((s) => `${name[s.iso]}: survey of ${s.year} (${s.survey}). ${s.why}`));
if (!fresh.length && !worse.length) add('Surveys and maps', 'ok', `Survey regions and map areas are in step for ${Object.keys(surveyIds).length} countries`, 'No new survey and no drop in how well regions match the map since the last review.');

// -------------------------------- 8. Province figures against national figures
const PAIRS = [['stunting', 'stunting'], ['vacc_dtp3', 'dtp3'], ['vacc_measles', 'mcv1'], ['under5', 'under5_mortality'], ['hiv', 'hiv_prevalence']];
const apart = [];
for (const [sub, nat] of PAIRS) {
  const ind = indicators[nat];
  if (!ind) continue;
  for (const c of countries) {
    const run = subnational.countries?.[c.iso3]?.measures?.[sub]?.[0];
    const yr = run && subnational.countries[c.iso3].surveys[run.survey]?.year;
    const point = yr && (ind.series?.[c.iso3] ?? []).find(([y]) => Math.abs(y - yr) <= 1);
    if (!run || !point || run.rows.length < 3) continue;
    const vals = run.rows.map((r) => r[1]);
    const lo = Math.min(...vals), hi = Math.max(...vals), slack = Math.max((hi - lo) * 0.25, hi * 0.1);
    if (point[1] < lo - slack || point[1] > hi + slack) apart.push(`${ind.label}, ${c.name}, ${yr}: national figure ${point[1]}, but provinces range from ${lo} to ${hi}`);
  }
}
if (apart.length) add('Cross-checks', 'note', `${apart.length} national ${apart.length === 1 ? 'figure sits' : 'figures sit'} outside the range of that country's own provinces`, 'The national figure is a WHO estimate and the province figures are from a household survey in the same year. They measure slightly different things, but a wide gap deserves a look before either is quoted.', apart);
else add('Cross-checks', 'ok', 'National figures sit within the range of each country\'s provinces', `Checked for ${PAIRS.length} measures where a survey and a WHO estimate exist for the same year.`);

// ---------------------------------------- 9. A second publisher (daily, --full)
let fullCheckedAt = previous?.fullCheckedAt ?? null;
let boundaries = previous?.boundaries ?? {};
const beforeFull = checks.length;
// A quick review keeps the last full review's findings on the page, marked with their date.
if (!FULL) for (const c of previous?.checks ?? []) if (c.fullAt) checks.push(c);
if (FULL) {
  fullCheckedAt = now.toISOString();

  // Read a share of our figures again, straight from WHO, with separate code from the
  // refresh. A different share each night, so every indicator is checked every six days.
  const { INDICATORS } = await import('./fetch-data.mjs');
  const night = Math.floor(now.getTime() / 864e5);
  const tonight = INDICATORS.filter((_, i) => i % 6 === night % 6);
  const wrong = [], unread = [];
  let same = 0;
  for (const ind of tonight) {
    try {
      let url = `https://ghoapi.azureedge.net/api/${ind.code}`;
      const seen = new Map();
      while (url) {
        const page = await getJson(url);
        for (const r of page.value) {
          if (r.SpatialDimType !== 'COUNTRY' || !name[r.SpatialDim] || r.NumericValue == null || r.TimeDim < 2000 || r.TimeDim > (ind.maxYear ?? 9999)) continue;
          if (ind.sex && r.Dim1 && r.Dim1 !== 'SEX_BTSX') continue;
          if (Object.entries(ind.pin ?? {}).some(([d, v]) => r[d] !== v)) continue;
          const id = `${r.SpatialDim}|${r.TimeDim}`;
          (seen.get(id) ?? seen.set(id, new Set()).get(id)).add(Number(r.NumericValue));
        }
        url = page['@odata.nextLink'] ?? null;
      }
      const label = indicators[ind.key]?.label ?? ind.key;
      for (const [iso, s] of Object.entries(indicators[ind.key]?.series ?? {})) for (const [y, v] of s) {
        const theirs = [...(seen.get(`${iso}|${y}`) ?? [])];
        const slack = Math.max(0.5 * 10 ** -(ind.decimals ?? 0), 0.005) + 1e-9;
        if (theirs.length && theirs.every((t) => Math.abs(t - v) <= slack)) same++;
        else wrong.push(`${label}, ${name[iso]}, ${y}: we show ${v}, WHO gives ${theirs.length ? theirs.slice(0, 4).join(' and ') : 'nothing'}`);
      }
    } catch (err) { unread.push(`${ind.label}: ${err.message}`); }
  }
  const n = (v) => v.toLocaleString('en-GB');
  if (wrong.length) add('Cross-checks', 'flag', `${n(wrong.length)} of ${n(same + wrong.length)} figures read again tonight do not match WHO`, 'Tonight\'s share of our figures was read again from WHO with separate code. A difference means WHO changed the figure in the last few hours, or that we are reading it wrongly.', wrong);
  else if (same) add('Cross-checks', 'ok', `${n(same)} figures read again from WHO, and all match`, `Tonight's share: ${tonight.length} of ${INDICATORS.length} indicators, read with separate code from the daily refresh. Every indicator is checked this way every six days.`);
  if (unread.length) add('Cross-checks', 'note', `${unread.length} ${unread.length === 1 ? 'indicator' : 'indicators'} could not be read again tonight`, 'They will be tried again in six days.', unread);

  const WB = [['life_expectancy', 'SP.DYN.LE00.IN', 4, 'years'], ['under5_mortality', 'SH.DYN.MORT', 0.2, 'ratio'], ['maternal_mortality', 'SH.STA.MMRT', 0.3, 'ratio'], ['tb_incidence', 'SH.TBS.INCD', 0.2, 'ratio']];
  const disagree = [];
  let compared = 0, wbFailed = 0;
  for (const [key, code, limit, how] of WB) {
    const ind = indicators[key];
    if (!ind) continue;
    try {
      const rows = (await getJson(`https://api.worldbank.org/v2/country/all/indicator/${code}?format=json&per_page=20000&date=${YEAR - 8}:${YEAR}`))[1] ?? [];
      const wb = {};
      for (const r of rows) if (r.value != null && name[r.countryiso3code]) (wb[r.countryiso3code] ??= {})[Number(r.date)] = r.value;
      for (const c of countries) {
        const mine = (ind.series?.[c.iso3] ?? []).slice().reverse().find(([y]) => wb[c.iso3]?.[y] != null);
        if (!mine) continue;
        compared++;
        const other = wb[c.iso3][mine[0]];
        const gap = how === 'years' ? Math.abs(mine[1] - other) : Math.abs(mine[1] - other) / Math.max(other, 1e-9);
        if (gap > limit) disagree.push(`${ind.label}, ${c.name}, ${mine[0]}: WHO ${mine[1]}, World Bank ${Math.round(other * 10) / 10}`);
      }
    } catch (err) { wbFailed++; console.warn(`  World Bank ${code}: ${err.message}`); }
  }
  if (wbFailed === WB.length) add('Cross-checks', 'note', 'The second publisher could not be reached today', 'The comparison with the World Bank will run again tomorrow.');
  else if (disagree.length) add('Cross-checks', 'note', `WHO and the World Bank disagree on ${disagree.length} of ${compared} figures`, 'Same country, same year, two publishers. They use different methods, so some gap is normal; these are the widest. Quote either with care.', disagree);
  else add('Cross-checks', 'ok', `WHO and the World Bank agree on all ${compared} figures compared`, 'Life expectancy, under-five deaths, maternal deaths and tuberculosis, same country and year.');

  // Newer boundary files. geoBoundaries keeps each file's fingerprint in a small pointer.
  const changed = [], unreachable = [];
  const seenNow = {};
  await Promise.all(countries.map(async (c) => {
    const level = ['UGA', 'SLE'].includes(c.iso3) ? 'ADM2' : 'ADM1';
    try {
      const r = await fetch(`https://raw.githubusercontent.com/wmgeolab/geoBoundaries/main/releaseData/gbOpen/${c.iso3}/${level}/geoBoundaries-${c.iso3}-${level}_simplified.geojson`, { signal: AbortSignal.timeout(30000) });
      const oid = (await r.text()).match(/oid sha256:([0-9a-f]{12})/)?.[1];
      if (!r.ok || !oid) throw new Error(String(r.status));
      seenNow[c.iso3] = oid;
    } catch { unreachable.push(c.name); }
  }));
  for (const c of countries) {
    const oid = seenNow[c.iso3];
    if (!oid) continue;
    const base = boundaries[c.iso3];
    if (!base || ACCEPT) boundaries[c.iso3] = oid;
    else if (base !== oid) changed.push(`${c.name}: a newer boundary file has been published${/^Natural Earth/.test(areas[c.iso3]?.credit ?? 'Natural Earth') ? ' (this country is still drawn from Natural Earth)' : ''}`);
  }
  if (changed.length) add('Surveys and maps', 'flag', `Newer boundary files are available for ${changed.length} ${changed.length === 1 ? 'country' : 'countries'}`, 'Compare the new file with the map, rebuild with scripts/build-geo.mjs if it is better, then run this review with --accept-boundaries.', changed);
  else if (unreachable.length < N) add('Surveys and maps', 'ok', 'No newer boundary files have been published', `Checked ${N - unreachable.length} countries against geoBoundaries.`);
  if (unreachable.length) add('Surveys and maps', 'note', `Boundary files could not be checked for ${unreachable.length} ${unreachable.length === 1 ? 'country' : 'countries'}`, 'They will be checked again tomorrow.', unreachable);
  for (const c of checks.slice(beforeFull)) c.fullAt = fullCheckedAt;
}

// ------------------------------------------------------------------- Output
const order = { flag: 0, note: 1, ok: 2 };
checks.sort((a, b) => order[a.level] - order[b.level]);
const totals = { flag: checks.filter((c) => c.level === 'flag').length, note: checks.filter((c) => c.level === 'note').length, ok: checks.filter((c) => c.level === 'ok').length };
const review = {
  checkedAt: now.toISOString(), fullCheckedAt, totals, sources, checks, boundaries,
  memory: { coverage, popTotal, surveyIds, matchRate },
};
await writeFile(path.join(gen, 'review.json'), JSON.stringify(review, null, 1) + '\n');
console.log(`Source review: ${totals.flag} ${totals.flag === 1 ? 'flag' : 'flags'}, ${totals.note} ${totals.note === 1 ? 'note' : 'notes'}, ${totals.ok} passed${FULL ? ' (full)' : ''}.`);
for (const c of checks.filter((x) => x.level === 'flag')) console.log(`  FLAG  ${c.title}`);

if (summaryPath) {
  const block = (level, heading) => {
    const list = checks.filter((c) => c.level === level);
    if (!list.length) return '';
    return `## ${heading}\n\n${list.map((c) => `**${c.title}** (${c.group})\n${c.detail}\n${c.items.map((i) => `- ${i}`).join('\n')}${c.more ? `\n- and ${c.more} more` : ''}`).join('\n\n')}\n\n`;
  };
  await writeFile(summaryPath, `Source review, ${now.toISOString().slice(0, 10)}: ${totals.flag} ${totals.flag === 1 ? 'flag' : 'flags'}, ${totals.note} ${totals.note === 1 ? 'note' : 'notes'}, ${totals.ok} passed.\n\n${block('flag', 'Flags: a person should look')}${block('note', 'Notes: known, worth watching')}The full review is on the site at /sources/.\n`);
}
