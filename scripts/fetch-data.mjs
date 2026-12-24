#!/usr/bin/env node
/**
 * APHTF data pipeline.
 *
 * Pulls open, machine-readable public health data for African countries and
 * writes compact JSON snapshots into src/data/generated/. The site is built
 * from those snapshots, so a failed fetch never breaks the site: the previous
 * snapshot simply stays in place and the page shows its real "last updated" date.
 *
 * Every download passes a gate (scripts/lib/gate.mjs) before it replaces the copy
 * we have, and every refresh is written to history.json, which the site publishes.
 * A source with many parts (measures, countries) is judged part by part, and each
 * part keeps the date on which it was really read.
 *
 *   scripts/lib/catalogue.mjs  what we ask for
 *   scripts/lib/parse.mjs      how each source is read
 *   scripts/lib/judge.mjs      how a new version is judged
 *   scripts/lib/record.mjs     what our record says about notices and surveys
 *   scripts/lib/drill.mjs      made-up faults that all of this must catch
 *
 * Sources (all open, no API key):
 *   - WHO Global Health Observatory OData API  (annual indicators)
 *   - WHO Disease Outbreak News API            (outbreak signals)
 *   - Open-Meteo forecast API                  (daily rainfall, CC BY 4.0)
 *   - World Bank Open Data API                 (population and demographics, CC BY 4.0)
 *   - DHS Program API                          (survey results by province or region)
 *
 * Run:  npm run data            (all sources)
 *       npm run data -- signals (one source: signals | rainfall | indicators | ihr | demographics | subnational)
 */
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { CITY_APART, INDICATORS, IHR_CAPACITIES, OLD_MAP, SUBNATIONAL, WB } from './lib/catalogue.mjs';
import { dropSurveys, indicatorRecord, readCity, readNotices, readReadiness, readSurveys, readWorldBank } from './lib/parse.mjs';
import { strangeNames } from './lib/doubts.mjs';
import { describe, diffSeries, missingNotices } from './lib/gate.mjs';
import { judgeIndicator, judgeMeasure, judgeNotices, judgeRain, judgeReadiness, judgeSurveys } from './lib/judge.mjs';
import { noticeLines, surveyLines } from './lib/record.mjs';
import { parseText, readCopy, writeCopy } from './lib/files.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'src/data/generated');
const load = async (file, fallback) => (await readCopy(path.join(root, file), fallback)).data;
const countries = await load('src/data/countries.json', []);
const ISO = new Set(countries.map((c) => c.iso3));
const names = new Map(countries.map((c) => [c.iso3, c.name]));
const name = (iso) => names.get(iso) ?? iso;

const GHO = 'https://ghoapi.azureedge.net/api';
const DHS = 'https://api.dhsprogram.com/rest/dhs';
const today = () => new Date().toISOString().slice(0, 10);

// ------------------------------------------------------------------ Asking a source

/** The time we give one source. Without it a source that no longer answers would keep the whole refresh waiting. */
let deadline = Infinity;

async function getJson(url, tries = 3) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    const left = deadline - Date.now();
    if (left < 1000) throw new Error(`${lastErr ? `${lastErr.message}; ` : ''}the time for this source was used up`);
    try {
      const res = await fetch(url, { headers: { accept: 'application/json', 'user-agent': 'open-data-refresh/1.0' }, signal: AbortSignal.timeout(Math.min(60_000, left)) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return parseText(await res.text());
    } catch (err) {
      lastErr = err;
      if (i < tries - 1) await new Promise((r) => setTimeout(r, 2000 * (i + 1)));
    }
  }
  throw new Error(`${url.slice(0, 90)}… failed: ${lastErr?.message}`);
}

/** Fetch every page of a GHO OData query. */
async function gho(code, filter) {
  let url = `${GHO}/${code}?$filter=${encodeURIComponent(filter)}`;
  const rows = [];
  while (url) {
    const page = await getJson(url);
    if (!Array.isArray(page.value)) throw new Error(`${code}: unexpected reply`);
    rows.push(...page.value);
    url = page['@odata.nextLink'] ?? null;
  }
  return rows;
}

/**
 * Goes through the parts of one source (a measure, a country). Each part stands on its own:
 * one that cannot be read, or that the gate holds back, keeps its last good copy with the
 * date on which that copy was read, and a note of why.
 *
 *   parts    [{ key, label, get, judge, line }]
 *   old      the copies we have, by key
 *   giveUp   stop asking after this many failures in a row, and keep the old copies
 */
async function byPart(parts, { old, readOn, held = {}, approved = [], workers = 1, giveUp = 5 }) {
  const out = {};
  const report = { carried: {}, held: {}, changes: [] };
  let silent = 0, inARow = 0;
  const keep = (p, kind, why) => {
    if (!old[p.key]) return;
    out[p.key] = { ...old[p.key], fetchedAt: old[p.key].fetchedAt ?? readOn };
    report.carried[p.key] = { since: (out[p.key].fetchedAt ?? '').slice(0, 10), tried: today(), kind, why: String(why).slice(0, 220) };
  };
  const queue = [...parts];
  await Promise.all(
    Array.from({ length: workers }, async () => {
      for (let p; (p = queue.shift()); ) {
        try {
          if (inARow >= giveUp) throw new Error(`not asked: the source had not answered ${giveUp} times in a row`);
          const next = await p.get();
          inARow = 0;
          if (!next) continue;
          const v = p.judge(old[p.key], next, { held: held[p.key], today: today(), name, approved: approved.filter((a) => a.part === p.key) });
          if (v.action === 'accept') {
            out[p.key] = next;
            const after = v.approved ? ' (a person looked at it and accepted it)' : v.afterHold ? ` (accepted after the source repeated it on ${v.afterHold} days)` : '';
            for (const line of [p.line?.(old[p.key], next)].flat().filter(Boolean)) report.changes.push(line + after);
          } else {
            if (v.held) report.held[p.key] = v.held;
            keep(p, v.action === 'hold' ? 'held' : 'refused', v.reasons.join('; '));
            console.error(`  ! ${p.key} ${v.action === 'hold' ? 'held back' : 'refused'}: ${v.reasons.join('; ')}`);
          }
        } catch (err) {
          silent++;
          inARow++;
          // A day without an answer says nothing about the version we are holding: its days stay as they were.
          if (held[p.key]) report.held[p.key] = held[p.key];
          keep(p, 'no-answer', err.message);
          console.error(`  ✗ ${p.key}: ${err.message}`);
        }
      }
    }),
  );
  const fresh = Object.keys(out).filter((k) => !report.carried[k]).length;
  if (!fresh && silent) throw Object.assign(new Error(`nothing could be read: ${Object.values(report.carried)[0]?.why ?? 'no answer'}`), { report });
  // Keep the order in which we asked.
  return { data: Object.fromEntries(parts.filter((p) => out[p.key]).map((p) => [p.key, out[p.key]])), fresh, ...report };
}

// ------------------------------------------------------------------ The sources

async function fetchIndicators(prev, { held, approved }) {
  const people = (await load('src/data/generated/demographics.json', null))?.measures?.population?.series;
  const { data, ...report } = await byPart(
    INDICATORS.map((ind) => ({
      key: ind.key,
      get: async () => {
        let filter = `SpatialDimType eq 'COUNTRY' and TimeDim ge 2000`;
        for (const [dim, value] of Object.entries(ind.pin ?? {})) filter += ` and ${dim} eq '${value}'`;
        const record = indicatorRecord(await gho(ind.code, filter), ind, ISO);
        const { pin, maxYear, lastSurvey, ...meta } = ind;
        console.log(`  ${ind.key}: ${Object.keys(record.series).length} countries`);
        return { ...meta, sex: Boolean(ind.sex), fetchedAt: new Date().toISOString(), source: 'WHO Global Health Observatory', sourceUrl: 'https://www.who.int/data/gho/data/indicators', api: `${GHO}/${ind.code}`, ...record };
      },
      judge: (a, b, c) => judgeIndicator(a, b, { ...c, people }),
      line: (a, b) => describe(ind.label, diffSeries(a?.series, b.series)),
    })),
    // A few requests at a time: quick, without leaning on the WHO service.
    { old: prev?.indicators ?? {}, readOn: prev?.fetchedAt, held, approved, workers: 5, giveUp: 6 },
  );
  return { data: { indicators: data }, ...report };
}

async function fetchDemographics(prev, { held, approved }) {
  const { data, ...report } = await byPart(
    WB.map((m) => ({
      key: m.key,
      get: async () => {
        const { series, updated } = readWorldBank(await getJson(`https://api.worldbank.org/v2/country/all/indicator/${m.code}?format=json&per_page=20000&date=2000:2030`), m, ISO);
        console.log(`  ${m.key}: ${Object.keys(series).length} countries`);
        const { key, ...meta } = m;
        return { ...meta, fetchedAt: new Date().toISOString(), sourceUpdated: updated, series };
      },
      judge: (a, b, c) => judgeMeasure(a, { ...b, key: m.key }, c),
      line: (a, b) => describe(`${m.label} (World Bank)`, diffSeries(a?.series, b.series)),
    })),
    { old: prev?.measures ?? {}, readOn: prev?.fetchedAt, held, approved, giveUp: 3 },
  );
  const sourceUpdated = Object.values(data).map((m) => m.sourceUpdated ?? '').sort().at(-1) || prev?.sourceUpdated || '';
  return { data: { source: 'World Bank, World Development Indicators (CC BY 4.0)', sourceUrl: 'https://data.worldbank.org/', sourceUpdated, measures: data }, ...report };
}

/** Our rules for reading the surveys. A new number means that regions may come and go because we read them in a new way. */
const SURVEY_RULES = 2;
async function fetchSubnational(prev, { held, approved }) {
  const areas = await load('src/data/areas.json', {});
  const list = new Map((await getJson(`${DHS}/countries?f=json&perpage=300`)).Data.filter((c) => ISO.has(c.ISO3_CountryCode)).map((c) => [c.ISO3_CountryCode, c.DHS_CountryCode]));
  // Surveys that a person has looked at, with the reason: left out, or right although the test of the names doubts them.
  const looked = await load('src/data/surveys-checked.json');
  if (!looked) throw new Error('our own list of surveys to leave out cannot be read (src/data/surveys-checked.json)');
  const leaveOut = new Set(looked.filter((s) => !s.keep).map((s) => s.survey));
  const fine = new Set(looked.filter((s) => s.keep).map((s) => s.survey));
  // The months in which people were visited. Fever, malaria and thinness follow the seasons.
  const field = new Map((await getJson(`${DHS}/surveys?f=json&perpage=2000&countryIds=${[...list.values()].join(',')}&returnFields=SurveyId,FieldworkStart,FieldworkEnd`)).Data.map((s) => [s.SurveyId, [s.FieldworkStart, s.FieldworkEnd].map((d) => (/^\d{4}-\d\d/.test(d ?? '') ? d.slice(0, 7) : null))]));
  const ids = SUBNATIONAL.map((d) => d.id);
  const ask = async (query, fields) => {
    const rows = [];
    for (let page = 1; page < 30; page++) {
      const res = await getJson(`${DHS}/data?${query}&f=json&perpage=5000&page=${page}&returnFields=${fields}`);
      rows.push(...res.Data);
      if (page >= res.TotalPages) break;
    }
    return rows;
  };
  // How many people each survey asked in the whole country, and what it found, for all countries at once: the regions must add up to it.
  const whole = [];
  for (let i = 0; i < ids.length; i += 9) whole.push(...await ask(`countryIds=${[...list.values()].join(',')}&indicatorIds=${ids.slice(i, i + 9).join(',')}&breakdown=national`, 'SurveyId,IndicatorId,Value,DenominatorUnweighted,IsPreferred'));
  const units = Object.fromEntries(SUBNATIONAL.map((d) => [d.key, d.unit]));
  const { data, ...report } = await byPart(
    [...new Set([...list.keys(), ...Object.keys(prev?.countries ?? {})])].map((iso) => ({
      key: iso,
      get: async () => {
        const code = list.get(iso);
        if (!code) throw new Error('the survey programme no longer lists this country');
        const rows = await ask(`countryIds=${code}&indicatorIds=${ids.join(',')}&breakdown=subnational`, 'IndicatorId,Value,SurveyId,SurveyYear,SurveyYearLabel,SurveyType,CharacteristicLabel,CharacteristicOrder,CILow,CIHigh,LevelRank,IsPreferred,DenominatorUnweighted');
        const { left, added, ...record } = readSurveys(rows, { whole: whole.filter((r) => r.SurveyId.startsWith(code)), measures: SUBNATIONAL, areas: areas[iso]?.areas, oldMap: OLD_MAP[iso], apart: CITY_APART[iso], leaveOut });
        for (const [id, s] of Object.entries(record.surveys)) { const [from, to] = field.get(id) ?? []; if (from && to && from <= to) Object.assign(s, { from, to }); }
        for (const [survey, l] of Object.entries(left)) console.log(`  ${iso} ${survey}: left out ${l.join(', ')}, whose people are also in smaller regions of the list`);
        for (const [survey, l] of Object.entries(added)) console.log(`  ${iso} ${survey}: added ${l.join(', ')}, listed elsewhere in the survey`);
        // A country that has had no survey is not a fault.
        return Object.keys(record.measures).length || prev?.countries?.[iso] ? { fetchedAt: new Date().toISOString(), ...record } : null;
      },
      judge: (a, b, c) => {
        // A survey whose regions no longer look like themselves has its names mixed up, or needs a person to say that it has not.
        const [odd] = strangeNames(b.measures, b.surveys).filter((s) => !fine.has(s.survey));
        const mixed = odd && `the regions of its ${b.surveys[odd.survey].label} survey do not look like the same regions in the ${b.surveys[odd.beside].label} survey, so their names may be mixed up`;
        return judgeSurveys(a, b, { ...c, units, rules: prev?.rules === SURVEY_RULES, mixed });
      },
      line: (a, b) => surveyLines(a, b, name(iso)),
    })),
    // A survey that a person has taken out leaves the old copy too.
    { old: Object.fromEntries(Object.entries(prev?.countries ?? {}).map(([iso, c]) => [iso, dropSurveys(c, leaveOut)])), readOn: prev?.fetchedAt, held, approved, giveUp: 3 },
  );
  console.log(`  subnational: ${Object.keys(data).length} countries (${Object.keys(report.carried).length} kept from before)`);
  return {
    data: {
      rules: SURVEY_RULES,
      source: 'The DHS Program (Demographic and Health Surveys), ICF',
      sourceUrl: 'https://www.dhsprogram.com/',
      api: 'https://api.dhsprogram.com/',
      catalogue: SUBNATIONAL.map(({ id, ...d }) => ({ ...d, code: id })),
      countries: data,
    },
    ...report,
  };
}

/** A source that is judged as a whole. When the new version is not used, the old copy stays with its own date. */
const whole = (get, judge, line) => async (prev, { held, approved }) => {
  const next = await get(prev);
  const v = judge(prev, next, { held: held?.all, today: today(), name, approved });
  const why = v.reasons.join('; ');
  if (v.action === 'accept') {
    const after = v.approved ? ' (a person looked at it and accepted it)' : v.afterHold ? ` (accepted after the source repeated it on ${v.afterHold} days)` : '';
    return { data: v.next ?? next, changes: [line?.(prev, v.next ?? next)].flat().filter(Boolean).map((l) => l + after) };
  }
  console.error(`  ! ${v.action === 'hold' ? 'held back' : 'refused'}: ${why}`);
  return { stopped: v.action, why, held: v.held ? { all: v.held } : undefined, data: v.next, changes: v.next ? [line?.(prev, v.next)].flat().filter(Boolean) : [] };
};

const fetchIhr = whole(
  async () => {
    const { countries: list, latestYear, corrected, offTotal } = readReadiness(await gho('SDGIHR2021', `SpatialDimType eq 'COUNTRY' and (ParentLocationCode eq 'AFR' or ParentLocationCode eq 'EMR')`), ISO);
    console.log(`  ihr: ${Object.keys(list).length} countries, latest year ${latestYear}, corrected ${JSON.stringify(corrected)}`);
    if (offTotal.length) console.warn(`  ihr: capacity scores do not add up to the total for ${offTotal.join(', ')}`);
    return {
      label: 'IHR core capacity score (SPAR)',
      unit: 'average of 15 capacities, 0 to 100',
      source: 'WHO Global Health Observatory, State Party Self-Assessment Annual Report',
      sourceUrl: 'https://extranet.who.int/e-spar',
      latestYear,
      capacities: IHR_CAPACITIES,
      // Countries whose ready-made score at WHO differs from its own indicators, by capacity.
      corrected,
      offTotal,
      countries: list,
    };
  },
  judgeReadiness,
  (a, b) => { const totals = (d) => Object.fromEntries(Object.entries(d?.countries ?? {}).map(([k, c]) => [k, c.total])); return describe('Readiness scores', diffSeries(totals(a), totals(b))); },
);

const fetchSignals = whole(
  async () => {
    const select = 'Title,PublicationDate,PublicationDateAndTime,UrlName,Summary,Overview,DonId';
    // The API caps $top at 100, so page through the most recent 300 notices.
    const rows = [];
    for (let skip = 0; skip < 300; skip += 100) {
      const res = await getJson(`https://www.who.int/api/news/diseaseoutbreaknews?$orderby=PublicationDate%20desc&$top=100&$skip=${skip}&$select=${select}`);
      if (!Array.isArray(res.value)) throw new Error('WHO outbreak news: unexpected reply');
      rows.push(...res.value);
      if (res.value.length < 100) break;
    }
    const { items, wider, inWindow } = readNotices(rows, countries);
    console.log(`  signals: ${items.length} notices about Africa and ${wider.length} wider ones naming it, of ${inWindow} in two years; newest ${items[0]?.date}`);
    return { source: 'WHO Disease Outbreak News', sourceUrl: 'https://www.who.int/emergencies/disease-outbreak-news', scanned: rows.length, inWindow, items, wider };
  },
  (prev, next, c) => {
    // New notices are always published, even when we have doubts about the list they came in.
    const { list, ...v } = judgeNotices(prev, next, c);
    if (!list) return v;
    const merged = { ...next, items: list.items.slice(0, 160), wider: list.wider.slice(0, 40) };
    const missing = missingNotices(merged);
    if (missing.length) console.warn(`  signals: ${missing.length} no longer on WHO's list and still shown: ${missing.map((s) => `${s.title} (since ${s.missing})`).join('; ')}`);
    return { ...v, next: merged };
  },
  (a, b) => noticeLines(a, b, name),
);

const fetchRainfall = whole(
  async () => {
    const out = [];
    // Open-Meteo accepts comma-separated coordinates; chunk to keep URLs short.
    for (let i = 0; i < countries.length; i += 27) {
      const chunk = countries.slice(i, i + 27);
      const res = await getJson(
        `https://api.open-meteo.com/v1/forecast?latitude=${chunk.map((c) => c.lat).join(',')}` +
        `&longitude=${chunk.map((c) => c.lon).join(',')}` +
        `&daily=precipitation_sum&past_days=30&forecast_days=7&timezone=UTC`,
      );
      const list = Array.isArray(res) ? res : [res];
      if (list.length !== chunk.length) throw new Error(`rain for ${list.length} of ${chunk.length} capitals`);
      list.forEach((loc, j) => out.push(readCity(loc, chunk[j])));
    }
    console.log(`  rainfall: ${out.length} cities`);
    return { source: 'Open-Meteo weather API (CC BY 4.0)', sourceUrl: 'https://open-meteo.com/', today: today(), unit: 'mm per day', cities: out };
  },
  (a, b, c) => judgeRain(a, b, { ...c, cities: countries.length }),
);

/**
 * The outbreak notices come first: they matter most when time runs out. `minutes` is the longest we wait for a source.
 * Together they stay below the time that .github/workflows/deploy.yml gives to the whole step.
 */
const SOURCES = {
  signals: { fetch: fetchSignals, minutes: 2 },
  rainfall: { fetch: fetchRainfall, minutes: 1 },
  indicators: { fetch: fetchIndicators, minutes: 4 },
  ihr: { fetch: fetchIhr, minutes: 1 },
  demographics: { fetch: fetchDemographics, minutes: 2 },
  subnational: { fetch: fetchSubnational, minutes: 3 },
};

// ------------------------------------------------------------------ One refresh

async function main() {
  await mkdir(outDir, { recursive: true });
  const file = (n) => path.join(outDir, `${n}.json`);
  const only = process.argv.slice(2).filter((a) => a in SOURCES);
  const todo = only.length ? only : Object.keys(SOURCES);
  const run = { at: new Date().toISOString(), sources: {}, changes: [] };
  const [status, history] = [await readCopy(file('status'), {}), await readCopy(file('history'), { runs: [] })];
  for (const [n, c] of Object.entries({ status, history })) if (c.broken) { console.error(`  ! ${n}.json: ${c.broken}; starting a new one`); run.changes.push(`Our own file ${n}.json was damaged and has been started again`); }
  const past = history.data.runs ?? [];
  // Versions that a person has looked at: { "accept" or "refuse": "indicators.wash_mortality", "version": "…", "why": "…" }.
  const judged = (await load('src/data/review-acknowledged.json', [])).filter((a) => (a.accept || a.refuse) && a.version);
  const save = async () => {
    await writeCopy(file('history'), { ...history.data, runs: [{ ...run, changes: run.changes.slice(0, 80) }, ...past].slice(0, 200) }, 1);
    await writeCopy(file('status'), status.data, 2);
  };
  let ok = 0;
  for (const n of todo) {
    console.log(`→ ${n}`);
    const before = status.data[n] ?? {};
    const attempt = new Date().toISOString();
    deadline = Date.now() + SOURCES[n].minutes * 60_000;
    const copy = await readCopy(file(n));
    // A damaged file of our own is read again from the source. There is nothing to compare it with, so only the rules for impossible figures apply.
    if (copy.broken) { console.error(`  ! ${n}.json: ${copy.broken}`); run.changes.push(`Our own copy of ${n} was damaged; it is read again from the source`); }
    const mine = judged.map((a) => { const [source, part] = (a.accept ?? a.refuse).split('.'); return { source, part, version: a.version, why: a.why, ...(a.refuse && { no: true }) }; }).filter((a) => a.source === n);
    try {
      const { data, stopped, why, changes = [], carried = {}, held, fresh = 1 } = await SOURCES[n].fetch(copy.data, { held: before.held, approved: mine });
      const now = new Date().toISOString();
      run.changes.push(...changes);
      const kept = Object.keys(carried).length;
      const some = (o) => (o && Object.keys(o).length ? o : undefined);
      if (stopped || !fresh) {
        // Nothing of the new version is used, except notices: the new ones are in `data` although the list is in doubt.
        if (data && copy.data) await writeCopy(file(n), { fetchedAt: copy.data.fetchedAt, ...data });
        const how = stopped ?? (Object.values(carried).some((c) => c.kind === 'held') ? 'hold' : 'refuse');
        const text = why ?? Object.values(carried).map((c) => c.why)[0];
        status.data[n] = { ...before, lastAttempt: attempt, ok: false, kind: how === 'hold' ? 'held' : 'refused', error: `New version ${how === 'hold' ? 'held back' : 'refused'}: ${text}`.slice(0, 300), carried: some(carried), held: some(held) };
        run.sources[n] = how;
      } else {
        await writeCopy(file(n), { fetchedAt: now, ...data });
        status.data[n] = { lastSuccess: now, lastAttempt: attempt, ok: true, carried: some(carried), held: some(held) };
        run.sources[n] = kept ? `ok, ${kept} kept from before` : 'ok';
        ok++;
      }
    } catch (err) {
      console.error(`  ✗ ${n} failed, keeping previous snapshot: ${err.message}`);
      status.data[n] = { ...before, lastAttempt: attempt, ok: false, kind: 'no-answer', error: String(err.message).slice(0, 300), ...(err.report && { carried: err.report.carried }) };
      run.sources[n] = 'failed';
    }
    // After every source, so that a refresh that is stopped half-way still leaves a true record.
    await save();
  }
  deadline = Infinity;
  console.log(`Done: ${ok}/${todo.length} sources refreshed, ${run.changes.length} ${run.changes.length === 1 ? 'change' : 'changes'}.`);
  if (ok === 0) process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
