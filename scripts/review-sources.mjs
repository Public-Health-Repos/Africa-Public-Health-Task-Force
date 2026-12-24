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
 *   --own <outcome>       how the step that reads the task force's own figures ended: success, failure or skipped
 *
 * It never changes a figure. Figures refresh themselves (scripts/fetch-data.mjs);
 * this script only reports, so that a person decides what to do about a flag.
 *
 * Levels:  flag = a person should look.  note = known and worth watching.  ok = passed.
 * What it says about the sources themselves is in scripts/lib/review.mjs.
 */
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { INDICATORS } from './lib/catalogue.mjs';
import { readCopy, writeCopy } from './lib/files.mjs';
import { sharedJumps } from './lib/jumps.mjs';
import { hasSigns } from './lib/signs.mjs';
import { rounded } from '../src/lib/figures.ts';
import { asker, date, limitChecks, noticeChecks, peopleChecks, sourceChecks, sourceStates, summary, surveyChecks } from './lib/review.mjs';
import { places } from '../src/lib/signs.ts';
import { bankPage, whoPage } from '../src/lib/dictionary.ts';
import { RULES as SECOND, compare, keepGaps } from '../src/lib/secondview.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const gen = path.join(root, 'src/data/generated');
const args = process.argv.slice(2);
const FULL = args.includes('--full');
const ACCEPT = args.includes('--accept-boundaries');
const valueOf = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : null);
const summaryPath = valueOf('--summary');

// A copy that cannot be read is a finding of its own. It must never look like a copy in which nothing is wrong.
const FILES = { 'indicators.json': 'Health indicators', 'ihr.json': 'Emergency readiness scores', 'signals.json': 'Outbreak notices', 'rainfall.json': 'Rainfall', 'demographics.json': 'Population', 'subnational.json': 'Survey results', 'status.json': 'The record of when each source was read', 'review.json': 'The result of the last review' };
const broken = [];
const load = async (p, fallback) => {
  const file = path.basename(p);
  const copy = await readCopy(p, fallback);
  if (copy.broken) broken.push({ file, what: FILES[file] ?? file, why: copy.broken });
  return copy.data;
};
const [indicatorsRaw, ihr, signals, rainfall, demographics, subnational, status, previous, countries, areas] = await Promise.all([
  load(path.join(gen, 'indicators.json'), { indicators: {} }), load(path.join(gen, 'ihr.json'), {}), load(path.join(gen, 'signals.json'), { items: [] }),
  load(path.join(gen, 'rainfall.json'), { cities: [] }), load(path.join(gen, 'demographics.json'), { measures: {} }), load(path.join(gen, 'subnational.json'), { countries: {}, catalogue: [] }),
  load(path.join(gen, 'status.json'), {}), load(path.join(gen, 'review.json'), null), load(path.join(root, 'src/data/countries.json'), []), load(path.join(root, 'src/data/areas.json'), {}),
]);
// Flags a person has already looked at, with the reason. They are reported as notes.
const acknowledged = await load(path.join(root, 'src/data/review-acknowledged.json'), []);
const looked = (item) => acknowledged.find((a) => a.starts && item.startsWith(a.starts));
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
// `more` holds what readers do not need at once: tech = what the program wrote down, todo = what a person can do (see scripts/lib/review.mjs).
const curly = (s) => s.replace(/'/g, '’');
const add = (group, level, title, detail, items = [], more = {}) => checks.push({ id: `${group}-${checks.length + 1}`, group, level, title: curly(title), detail: curly(detail), items: items.slice(0, 2000), more: Math.max(0, items.length - 2000), ...Object.fromEntries(Object.entries(more).filter(([, v]) => v?.length)) });
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
/** As the country's page prints it, so that a reader finds the same figure there. */
const fig = (v, decimals) => { const d = places(v, decimals); return v.toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d }); };
const getJson = asker(async (url) => {
  const r = await fetch(url, { headers: { 'user-agent': 'open-data-check/1.0' }, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
});

const put = (list) => { for (const c of list) add(c.group, c.level, c.title, c.detail, c.items, { tech: c.tech, todo: c.todo }); };

// ---------------------------------------------------------------- 1. Sources
const sources = sourceStates(status, now.getTime());
const label = (key, part) => (key === 'indicators' ? indicators[part]?.label : key === 'demographics' ? demographics.measures?.[part]?.label : name[part] && `Surveys of ${name[part]}`) ?? part;
// Where a person can see a measure at its publisher, and the address we read it from.
const look = (key, part) => (key === 'indicators' ? [whoPage(part), indicators[part]?.api] : key === 'demographics' && demographics.measures?.[part]?.code ? [bankPage(demographics.measures[part].code)] : []).filter(Boolean);
put(sourceChecks({ status, broken, label, look, own: valueOf('--own') ?? 'skipped', now: now.getTime() }));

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
      if (v < 0 || (isPct && v > 100.5) || (k === 'life_expectancy' && (v < 30 || v > 90))) odd.push(`${ind.label}, ${name[iso]}, ${y}: ${fig(v, ind.decimals)}`);
    }
    // A sudden move between the last two published years, however far apart, is usually a revision or a real shock; either way worth a look.
    const s = series[iso];
    if (ind.kind === 'estimate' && s.length >= 2) {
      const [y1, a] = s.at(-2), [y2, b] = s.at(-1);
      if (a > 0 && Math.abs(b - a) / a > 0.5 && Math.abs(b - a) > (isPct ? 5 : 0)) jumps.push(`${ind.label}, ${name[iso]}: ${fig(a, ind.decimals)} in ${y1} to ${fig(b, ind.decimals)} in ${y2}`);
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
if (!keys.length) add('Health indicators', 'flag', 'There are no health indicators in our copy', 'The file is empty or damaged. No other check of the measures means anything until it is repaired.');
else if (odd.length) add('Health indicators', 'flag', `${odd.length} ${odd.length === 1 ? 'value is' : 'values are'} outside the possible range`, 'A percentage above 100, a negative number or an impossible life expectancy. These are almost always errors at the source or in our reading of it.', odd);
else add('Health indicators', 'ok', `${oddSeen.length ? 'All other values' : 'All values'} in ${keys.length} measures are within their possible range`, 'No negative numbers, no percentages above 100, no impossible life expectancies.');
if (dropped.length) add('Health indicators', 'flag', `${dropped.length} ${dropped.length === 1 ? 'measure has' : 'measures have'} lost countries since the last review`, 'WHO may have withdrawn figures, or our program may have missed part of the data.', dropped);
if (lagging.length) add('Health indicators', 'note', `${lagging.length} of ${keys.length} measures have no figure newer than five years`, 'WHO has not published a newer year. Pages that use these say which year they show.', lagging);
if (thin.length) add('Health indicators', 'note', `${thin.length} estimated ${thin.length === 1 ? 'measure covers' : 'measures cover'} fewer than 40 countries`, 'The African median for these leaves the other countries out.', thin);
if (everywhere.length) add('Health indicators', 'flag', `${everywhere.length} ${everywhere.length === 1 ? 'estimate' : 'estimates'} jumped in most countries at once`, 'Health does not change that fast everywhere. A new method is far more likely, and then the years on either side should not be compared. A person looks this up before we say so on the pages.', everywhere, { todo: ['Look up whether WHO changed its method. If so, add the measure to src/data/method-changes.json, and the site stops comparing the years on either side.'] });
if (knownChange.length) add('Health indicators', 'note', `${knownChange.length} ${knownChange.length === 1 ? 'estimate has' : 'estimates have'} changed method, and the site does not compare the years on either side`, 'Pages that show the measure say so.', knownChange);
if (settled.length) add('Health indicators', 'flag', `${settled.length} ${settled.length === 1 ? 'measure is' : 'measures are'} listed as having changed method, but no jump is left in the figures`, 'WHO has probably recalculated the earlier years, and they can be compared again. A person looks this up first.', settled, { todo: ['If WHO recalculated the earlier years, take the measure off src/data/method-changes.json, so that the site compares its years again.'] });
if (jumps.length) add('Health indicators', 'note', `${jumps.length} ${jumps.length === 1 ? 'figure' : 'figures'} moved by more than half between the last two published years`, 'Often a revision of the method rather than a change on the ground. Check before quoting.', jumps);
put(limitChecks(indicators, (iso) => name[iso] ?? iso));
put(peopleChecks(indicators, demographics.measures?.population?.series, (iso) => name[iso] ?? iso));

// ----------------------------------------------------------- 3. Demographics
const pop = demographics.measures?.population?.series ?? {};
const popTotal = Object.values(pop).reduce((t, s) => t + (s.at(-1)?.[1] ?? 0), 0);
const popYear = Math.max(0, ...Object.values(pop).map((s) => s.at(-1)?.[0] ?? 0));
if (Object.keys(pop).length < N) add('Demographics', 'flag', `Population is missing for ${N - Object.keys(pop).length} ${N - Object.keys(pop).length === 1 ? 'country' : 'countries'}`, 'Every country should have a population figure.', countries.filter((c) => !pop[c.iso3]).map((c) => c.name));
if (memory.popTotal && Math.abs(popTotal - memory.popTotal) / memory.popTotal > 0.03) add('Demographics', 'flag', 'Africa\'s total population moved by more than 3% since the last review', `From ${Math.round(memory.popTotal / 1e6)} million to ${Math.round(popTotal / 1e6)} million. A change this size in a week points to a revision, or to a fault in what we read.`);
else add('Demographics', YEAR - popYear >= 3 ? 'note' : 'ok', `Population figures are for ${popYear}`, `${Object.keys(pop).length} of ${N} countries, about ${(popTotal / 1e9).toFixed(2)} billion people in total.`);

// --------------------------------------------------------------- 4. Readiness
const ihrMissing = countries.filter((c) => !ihr.countries?.[c.iso3] || ihr.countries[c.iso3].total.at(-1)?.[0] !== ihr.latestYear).map((c) => c.name);
add('Readiness', YEAR - (ihr.latestYear ?? 0) >= 2 ? 'note' : 'ok', `Readiness scores are for ${ihr.latestYear}`, ihrMissing.length ? `${ihrMissing.length} ${ihrMissing.length === 1 ? 'country has' : 'countries have'} not reported for that year and ${ihrMissing.length === 1 ? 'shows' : 'show'} an earlier score.` : 'Every country has reported for that year.', ihrMissing);

// The fifteen capacities must add up to WHO's own total.
const mismatch = Object.values(ihr.corrected ?? {}).reduce((t, n) => t + n, 0);
if (ihr.offTotal?.length) add('Readiness', 'flag', `The fifteen capacities do not add up to the published score in ${ihr.offTotal.length} ${ihr.offTotal.length === 1 ? 'country' : 'countries'}`, 'WHO publishes a total and its parts. When they disagree, one of them is wrong.', ihr.offTotal.map((i) => name[i] ?? i));
else if (ihr.offTotal) add('Readiness', 'ok', 'The fifteen capacities add up to WHO\'s published score in every country', 'Checked for each country\'s latest year.');
if (mismatch) add('Readiness', 'note', `WHO\'s ready-made score for one capacity disagrees with its own questions, or is missing, in ${mismatch} ${mismatch === 1 ? 'country' : 'countries'}`, 'We work the score out from the questions, which add up to WHO\'s total. The ready-made score does not.', Object.entries(ihr.corrected).map(([c, n]) => `${ihr.capacities?.[c] ?? c}: ${n} ${n === 1 ? 'country' : 'countries'}`));

// ------------------------------------------------------------ 5. Outbreak feed
const newestNotice = signals.items?.[0]?.date;
if (!newestNotice || days(newestNotice) > 45) add('Outbreak notices', 'flag', newestNotice ? `No new WHO notice about Africa for ${days(newestNotice)} days` : 'No outbreak notices found', 'WHO rarely goes this long without a notice naming an African country. The feed address or format may have changed.');
else add('Outbreak notices', 'ok', `Newest notice is ${days(newestNotice)} ${days(newestNotice) === 1 ? 'day' : 'days'} old`, `${signals.items.length} notices naming African countries are on the board, out of ${signals.scanned} read.`);
const unplaced = (signals.items ?? []).filter((s) => !s.countries?.length && !s.regional).map((s) => `${date(s.date)}: ${s.title}`);
if (unplaced.length) add('Outbreak notices', 'flag', `${unplaced.length} ${unplaced.length === 1 ? 'notice names' : 'notices name'} no country we could recognise`, 'The software that reads notices could not place these. They need a person to read them.', unplaced);
put(noticeChecks(signals, now.getTime()));

// ----------------------------------------------------------------- 6. Rainfall
const noRain = countries.filter((c) => !(rainfall.cities ?? []).some((x) => x.iso3 === c.iso3 && x.days?.length >= 30)).map((c) => c.name);
const dry = (rainfall.cities ?? []).flatMap((c) => { const n = c.days.filter(([, v]) => v == null).length; return n ? [`${c.city}: ${n} ${n === 1 ? 'day' : 'days'}`] : []; });
if (dry.length) add('Rainfall', 'note', `The weather service sent no figure for some days in ${dry.length} ${dry.length === 1 ? 'city' : 'cities'}`, 'These days are shown as missing. They are never counted as dry days.', dry);
if (noRain.length) add('Rainfall', 'flag', `Rainfall is missing or short for ${noRain.length} ${noRain.length === 1 ? 'city' : 'cities'}`, 'Each city should have 30 days behind and a forecast ahead.', noRain);
else add('Rainfall', 'ok', `All ${N} cities have rainfall for the last 30 days and a forecast`, `Read on ${date(rainfall.today)}.`);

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
if (worse.length) add('Surveys and maps', 'flag', `The map fits the newest survey less well in ${worse.length} ${worse.length === 1 ? 'country' : 'countries'}`, 'A country has probably redrawn its provinces. Our map of it has to be brought up to date by a person.', worse, { todo: ['Bring the boundaries up to date with scripts/build-geo.mjs.'] });
if (poorFit.length) add('Surveys and maps', 'note', `In ${poorFit.length} ${poorFit.length === 1 ? 'country' : 'countries'} fewer than 7 in 10 survey regions match the map`, 'Usually because the survey reports by broad zones rather than provinces. Unmatched figures are listed without shading, never drawn on the wrong area.', poorFit);
if (oldSurvey.length) add('Surveys and maps', 'note', `The newest survey is more than six years old in ${oldSurvey.length} ${oldSurvey.length === 1 ? 'country' : 'countries'}`, 'The atlas marks these as old. Only a new survey can fix this.', oldSurvey);
if (none.length) add('Surveys and maps', 'note', `${none.length} countries have no survey results below national level`, 'Their provinces are drawn without figures.', none);
const setAside = surveysLooked.filter((s) => !s.keep);
if (setAside.length) add('Surveys and maps', 'note', `${setAside.length} ${setAside.length === 1 ? 'survey is' : 'surveys are'} left out, because a person found that the figures cannot be right`, 'The page of the country says so too.', setAside.map((s) => `${name[s.iso]}: survey of ${s.year} (${s.survey}). ${s.why}`));
put(surveyChecks(subnational, (iso) => name[iso] ?? iso));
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
    if (point[1] < lo - slack || point[1] > hi + slack) apart.push(`${ind.label}, ${c.name}, ${yr}: national figure ${rounded(point[1], 1)}, but provinces range from ${lo} to ${hi}`);
  }
}
if (apart.length) add('Cross-checks', 'note', `${apart.length} national ${apart.length === 1 ? 'figure sits' : 'figures sit'} outside the range of that country's own provinces`, 'The national figure is a WHO estimate and the province figures are from a household survey in the same year. They measure slightly different things, but a wide gap deserves a look before either is quoted.', apart);
else add('Cross-checks', 'ok', 'National figures sit within the range of each country\'s provinces', `Checked for ${PAIRS.length} measures where a survey and a WHO estimate exist for the same year.`);

// ---------------------------------------- 9. A second publisher (daily, --full)
let fullCheckedAt = previous?.fullCheckedAt ?? null;
let boundaries = previous?.boundaries ?? {};
const beforeFull = checks.length;
// A quick review keeps the last full review's findings on the page, marked with their date.
if (!FULL) for (const c of previous?.checks ?? []) if (c.fullAt) checks.push({ ...c, ...(memory.todo?.[c.title] && { todo: memory.todo[c.title] }) });
if (FULL) {
  fullCheckedAt = now.toISOString();

  // Read a share of our figures again, straight from WHO, with separate code from the
  // refresh. A different share each night, so every indicator is checked every six days.
  const night = Math.floor(now.getTime() / 864e5);
  const tonight = INDICATORS.filter((_, i) => i % 6 === night % 6);
  const wrong = [], unread = [];
  let same = 0, signs = 0;
  /** The signs in "<0.1 [<0.1 - 0.2]", read in another way than the refresh does. */
  const signsOf = (text) => String(text ?? '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').split(/\[|(?<=\d)\s*[-–]/).map((part) => /[<>]/.exec(part)?.[0] ?? '');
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
          (seen.get(id) ?? seen.set(id, new Map()).get(id)).set(Number(r.NumericValue), r.Value);
        }
        url = page['@odata.nextLink'] ?? null;
      }
      const label = indicators[ind.key]?.label ?? ind.key, kept = hasSigns(indicators[ind.key]) && indicators[ind.key].signs;
      for (const [iso, s] of Object.entries(indicators[ind.key]?.series ?? {})) for (const [y, v] of s) {
        const texts = seen.get(`${iso}|${y}`), theirs = [...(texts?.keys() ?? [])];
        // The number may be right and its sign missing: "<100" is not 100.
        const has = (kept?.[iso]?.find((r) => r[0] === y) ?? []).slice(1), says = kept && signsOf(texts?.get(v));
        // To the last digit. With any slack here, a figure that we had rounded ourselves would pass.
        if (theirs.length && theirs.every((t) => t === v)) {
          if (kept && [0, 1, 2].some((i) => (has[i] ?? '') !== (says[i] ?? ''))) wrong.push(`${label}, ${name[iso]}, ${y}: WHO prints ${texts.get(v)}, and we have ${has.some(Boolean) ? `the signs ${has.map((x) => x || 'none').join(', ')}` : 'no sign'}`);
          else { same++; if (has.some(Boolean)) signs++; }
        } else wrong.push(`${label}, ${name[iso]}, ${y}: we show ${v}, WHO gives ${theirs.length ? theirs.slice(0, 4).join(' and ') : 'nothing'}`);
      }
    } catch (err) { unread.push([ind.label, err.message]); }
  }
  const n = (v) => v.toLocaleString('en-GB');
  if (wrong.length) add('Cross-checks', 'flag', `${n(wrong.length)} of ${n(same + wrong.length)} figures read again tonight do not match WHO`, 'Tonight\'s share of our figures was read again from WHO with separate code. A difference means WHO changed the figure in the last few hours, or that we are reading it wrongly.', wrong);
  else if (same) add('Cross-checks', 'ok', `${n(same)} figures read again from WHO, and all match to the last digit`, `Tonight’s share is ${tonight.length} of ${INDICATORS.length} measures, read by a separate program.${signs ? ` In ${n(signs)} rows WHO prints a sign for a limit, such as “<100”, and we have the same.` : ''} Every measure has its turn every six days.`);
  if (unread.length) add('Cross-checks', 'note', `${unread.length} ${unread.length === 1 ? 'measure' : 'measures'} could not be read again tonight`, 'WHO did not answer our second program. It tries again in six days.', unread.map(([what]) => what), { tech: unread.map((x) => x.join(': ')) });

  // Where the World Bank gives a very different figure for the same country and year, our pages name both (src/lib/secondview.ts).
  const gaps = [], silent = [];
  let compared = 0;
  for (const rule of SECOND) {
    const ind = indicators[rule.key];
    if (!ind) continue;
    try {
      const rows = (await getJson(`https://api.worldbank.org/v2/country/all/indicator/${rule.code}?format=json&per_page=20000&date=${YEAR - 8}:${YEAR}`))[1] ?? [];
      const wb = {};
      for (const r of rows) if (r.value != null && name[r.countryiso3code]) (wb[r.countryiso3code] ??= {})[Number(r.date)] = r.value;
      const found = compare(rule, Object.fromEntries(countries.map((c) => [c.iso3, ind.series?.[c.iso3] ?? []])), wb);
      compared += found.compared;
      gaps.push(...found.gaps);
    } catch (err) { silent.push(rule.key); console.warn(`  World Bank ${rule.code}: ${err.message}`); }
  }
  const both = (g) => `${indicators[g.key]?.label ?? g.key}, ${name[g.iso]}, ${g.year}: WHO ${rounded(g.who, 1)}, World Bank ${rounded(g.bank, 1)}`;
  const disagree = gaps.map(both);
  if (silent.length) {
    const old = keepGaps((previous?.checks ?? []).flatMap((c) => c.gaps ?? []), silent), all = silent.length === SECOND.length;
    add('Cross-checks', 'note', all ? 'The second publisher could not be reached today' : `The second publisher did not answer for ${silent.map((k) => (indicators[k]?.label ?? k).toLowerCase()).join(' and ')} today`, `The comparison with the World Bank will run again tomorrow.${old.length ? ' Until then our pages keep these pairs, which were found before.' : ''}`, old.map(both), old.length ? { gaps: old } : {});
  }
  if (disagree.length) add('Cross-checks', 'note', `WHO and the World Bank disagree on ${disagree.length} of ${compared} figures`, 'Same country, same year, two publishers. For life expectancy each has its own method. For the other three the World Bank names the same estimate as its source that we read from WHO, so one of the two may hold another edition. The country’s profile and the page about the disease name both.', disagree, { gaps });
  else if (compared) add('Cross-checks', 'ok', `WHO and the World Bank agree on all ${compared} figures compared`, 'Life expectancy, under-five deaths, maternal deaths and tuberculosis, same country and year.');

  // Newer boundary files. geoBoundaries keeps each file's fingerprint in a small pointer.
  const changed = [], unreachable = [];
  const seenNow = {};
  await Promise.all(countries.map(async (c) => {
    const level = ['UGA', 'SLE'].includes(c.iso3) ? 'ADM2' : 'ADM1';
    try {
      const r = await fetch(`https://raw.githubusercontent.com/wmgeolab/geoBoundaries/main/releaseData/gbOpen/${c.iso3}/${level}/geoBoundaries-${c.iso3}-${level}_simplified.geojson`, { headers: { 'user-agent': 'open-data-check/1.0' }, signal: AbortSignal.timeout(30000) });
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
  if (changed.length) add('Surveys and maps', 'flag', `Newer boundary files are available for ${changed.length} ${changed.length === 1 ? 'country' : 'countries'}`, 'A person compares the new file with our map before anything is redrawn.', changed, { todo: ['Compare the new file with the map. If it is better, rebuild with scripts/build-geo.mjs, then run scripts/review-sources.mjs with --accept-boundaries.'] });
  else if (unreachable.length < N) add('Surveys and maps', 'ok', 'No newer boundary files have been published', `Checked ${N - unreachable.length} countries against geoBoundaries.`);
  if (unreachable.length) add('Surveys and maps', 'note', `Boundary files could not be checked for ${unreachable.length} ${unreachable.length === 1 ? 'country' : 'countries'}`, 'They will be checked again tomorrow.', unreachable);
  for (const c of checks.slice(beforeFull)) c.fullAt = fullCheckedAt;
}

// ------------------------------------------------------------------- Output
const order = { flag: 0, note: 1, ok: 2 };
checks.sort((a, b) => order[a.level] - order[b.level]);
const totals = { flag: checks.filter((c) => c.level === 'flag').length, note: checks.filter((c) => c.level === 'note').length, ok: checks.filter((c) => c.level === 'ok').length };
const review = {
  checkedAt: now.toISOString(), fullCheckedAt, totals, sources, checks: checks.map(({ todo: _, ...c }) => c), boundaries,
  // What the next review compares with. A copy that could not be read, or is empty, leaves the memory as it was.
  memory: {
    coverage: keys.length ? coverage : memory.coverage ?? {},
    popTotal: popTotal || memory.popTotal || 0,
    surveyIds: Object.keys(surveyIds).length ? surveyIds : memory.surveyIds ?? {},
    matchRate: Object.keys(matchRate).length ? matchRate : memory.matchRate ?? {},
    // What a person can do about a finding of the full review. For the issue, which the midday review writes again.
    todo: Object.fromEntries(checks.filter((c) => c.fullAt && c.todo).map((c) => [c.title, c.todo])),
  },
};
await writeCopy(path.join(gen, 'review.json'), review, 1);
console.log(`Source review: ${totals.flag} ${totals.flag === 1 ? 'flag' : 'flags'}, ${totals.note} ${totals.note === 1 ? 'note' : 'notes'}, ${totals.ok} passed${FULL ? ' (full)' : ''}.`);
for (const c of checks.filter((x) => x.level === 'flag')) console.log(`  FLAG  ${c.title}`);

if (summaryPath) await writeFile(summaryPath, summary(checks, now.toISOString().slice(0, 10)));
