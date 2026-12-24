/**
 * Stores a copy of our data for the fault drill in tests/drill.test.mjs: tests/fixtures/drill.json.gz.
 *
 *   node scripts/freeze-drill.mjs
 *
 * That drill tests our program, so it must not depend on what a source sent this morning: a test that fails stops
 * the publishing. Run this only when the shape of our files has changed, or when a new fault needs a measure or a
 * country that is not in the lists below, and only on a day when `node scripts/run-drill.mjs` finds nothing wrong.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const MEASURES = ['maternal_mortality', 'under5_mortality', 'neonatal_mortality', 'life_expectancy', 'malaria_incidence', 'malaria_deaths', 'tb_incidence', 'hiv_deaths', 'wash_mortality', 'mcv1', 'dtp3', 'measles_cases', 'ntd_interventions', 'hypertension', 'obesity', 'tobacco', 'suicide', 'anaemia_women', 'uhc_index'];
const BANK = ['population', 'urban', 'gdp_per_head'];
const SURVEYS = ['ZMB', 'KEN'];

const at = (f) => new URL(`../${f}`, import.meta.url);
const read = (f) => JSON.parse(readFileSync(at(`src/data/${f}.json`), 'utf8'));
const only = (o, keys) => Object.fromEntries(keys.map((k) => { if (!o[k]) throw new Error(`${k} is not in our data`); return [k, o[k]]; }));

const [indicators, demographics, subnational] = ['indicators', 'demographics', 'subnational'].map((f) => read(`generated/${f}`));
const copy = {
  countries: read('countries'), areas: only(read('areas'), SURVEYS),
  indicators: { ...indicators, indicators: only(indicators.indicators, MEASURES) },
  demographics: { ...demographics, measures: only(demographics.measures, BANK) },
  subnational: { ...subnational, countries: only(subnational.countries, SURVEYS) },
  ...Object.fromEntries(['ihr', 'rainfall', 'signals'].map((f) => [f, read(`generated/${f}`)])),
};
const gz = gzipSync(JSON.stringify(copy), { level: 9 });
writeFileSync(at('tests/fixtures/drill.json.gz'), gz);
console.log(`tests/fixtures/drill.json.gz: ${Math.round(gz.length / 1024)} KB, our data of ${copy.rainfall.today}`);
