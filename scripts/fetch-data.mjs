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
 * The rules for reading each source are in scripts/lib/parse.mjs and are tested
 * by `npm test`.
 *
 * Sources (all open, no API key):
 *   - WHO Global Health Observatory OData API  (annual indicators)
 *   - WHO Disease Outbreak News API            (outbreak signals)
 *   - Open-Meteo forecast API                  (daily rainfall, CC BY 4.0)
 *   - World Bank Open Data API                 (population and demographics, CC BY 4.0)
 *   - DHS Program API                          (survey results by province or region)
 *
 * Run:  npm run data            (all sources)
 *       npm run data -- signals (one source: indicators | ihr | signals | rainfall | demographics | subnational)
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { dropSurveys, readNotices, readIndicator, readReadiness, readRain, readSurveys } from './lib/parse.mjs';
import { strangeNames } from './lib/doubts.mjs';
import { compareSeries, compareNotices, compareReadiness, checkRain, decide, diffSeries, describe } from './lib/gate.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'src/data/generated');
const countries = JSON.parse(await readFile(path.join(root, 'src/data/countries.json'), 'utf8'));
const ISO = new Set(countries.map((c) => c.iso3));

const GHO = 'https://ghoapi.azureedge.net/api';

/**
 * The indicator catalogue. One line per indicator:
 *   key    our stable name (used in URLs and CSV file names)
 *   code   WHO Global Health Observatory indicator code
 *   group  where it appears in the explorer
 *   dir    'worse' = higher is worse (warm colours), 'better' = higher is better (green)
 *   kind   'estimate' (modelled by WHO and partners) or 'reported' (notified by countries)
 *   sex    true when WHO publishes female / male / both
 *   pin    fixes other disaggregations to their total
 *   maxYear drops projections beyond this year
 */
const I = (key, code, label, unit, group, dir, kind, decimals = 0, extra = {}) => ({ key, code, label, unit, group, dir, kind, decimals, ...extra });
const SEX = { sex: true };
export const INDICATORS = [
  // --- Infectious diseases
  I('malaria_incidence', 'MALARIA_EST_INCIDENCE', 'Malaria incidence', 'cases per 1,000 population at risk', 'Infectious diseases', 'worse', 'estimate'),
  I('malaria_deaths', 'MALARIA_EST_DEATHS', 'Malaria deaths', 'estimated deaths', 'Infectious diseases', 'worse', 'estimate'),
  I('tb_incidence', 'MDG_0000000020', 'Tuberculosis incidence', 'cases per 100,000 population', 'Infectious diseases', 'worse', 'estimate'),
  I('tb_deaths', 'MDG_0000000017', 'Tuberculosis deaths (HIV-negative)', 'deaths per 100,000 population', 'Infectious diseases', 'worse', 'estimate', 1),
  I('tb_treatment', 'TB_1', 'Tuberculosis treatment coverage', '% of estimated cases', 'Infectious diseases', 'better', 'estimate'),
  I('hiv_incidence', 'SDGHIV', 'New HIV infections', 'per 1,000 uninfected population', 'Infectious diseases', 'worse', 'estimate', 2, SEX),
  I('hiv_prevalence', 'MDG_0000000029', 'HIV prevalence, ages 15 to 49', '% of adults', 'Infectious diseases', 'worse', 'estimate', 1),
  I('hiv_deaths', 'HIV_0000000006', 'HIV-related deaths', 'estimated deaths', 'Infectious diseases', 'worse', 'estimate'),
  I('art_coverage', 'HIV_ARTCOVERAGE', 'Antiretroviral therapy coverage', '% of people living with HIV', 'Infectious diseases', 'better', 'estimate'),
  I('hepb_under5', 'SDGHEPHBSAGPRV', 'Hepatitis B in children under 5', '% with surface antigen', 'Infectious diseases', 'worse', 'estimate', 2),
  I('ntd_interventions', 'SDGNTDTREATMENT', 'People needing treatment for neglected tropical diseases', 'people', 'Infectious diseases', 'worse', 'reported'),
  I('leprosy_cases', 'WHS3_45', 'Leprosy, new cases', 'reported cases', 'Infectious diseases', 'worse', 'reported'),
  I('sleeping_sickness', 'NTD_4', 'Sleeping sickness (gambiense), new cases', 'reported cases', 'Infectious diseases', 'worse', 'reported'),
  I('wash_mortality', 'SDGWSHBOD', 'Deaths from unsafe water, sanitation and hygiene', 'deaths per 100,000 population', 'Infectious diseases', 'worse', 'estimate', 1, { ...SEX, pin: { Dim2: 'AGEGROUP_YEARSALL' } }),
  // --- Vaccine-preventable diseases
  I('measles_cases', 'WHS3_62', 'Measles cases', 'reported cases', 'Vaccine-preventable diseases', 'worse', 'reported'),
  I('mcv1', 'WHS8_110', 'Measles vaccine coverage (first dose)', '% of one-year-olds', 'Vaccine-preventable diseases', 'better', 'estimate'),
  I('mcv2', 'MCV2', 'Measles vaccine coverage (second dose)', '% of children by the recommended age', 'Vaccine-preventable diseases', 'better', 'estimate'),
  I('dtp3', 'WHS4_100', 'DTP3 vaccine coverage', '% of one-year-olds', 'Vaccine-preventable diseases', 'better', 'estimate'),
  I('hepb3', 'WHS4_117', 'Hepatitis B vaccine coverage (third dose)', '% of one-year-olds', 'Vaccine-preventable diseases', 'better', 'estimate'),
  I('diphtheria_cases', 'WHS3_41', 'Diphtheria cases', 'reported cases', 'Vaccine-preventable diseases', 'worse', 'reported'),
  I('yellow_fever_cases', 'WHS3_50', 'Yellow fever cases', 'reported cases', 'Vaccine-preventable diseases', 'worse', 'reported'),
  I('rubella_cases', 'WHS3_57', 'Rubella cases', 'reported cases', 'Vaccine-preventable diseases', 'worse', 'reported'),
  I('neonatal_tetanus_cases', 'WHS3_56', 'Neonatal tetanus cases', 'reported cases', 'Vaccine-preventable diseases', 'worse', 'reported'),
  // --- Chronic diseases
  I('ncd_premature', 'NCDMORT3070', 'Premature death from chronic disease', '% chance of dying between 30 and 70 from heart disease, cancer, diabetes or lung disease', 'Chronic diseases', 'worse', 'estimate', 1, { ...SEX, pin: { Dim2: 'AGEGROUP_YEARS30-69' } }),
  I('diabetes', 'NCD_DIABETES_PREVALENCE_AGESTD', 'Diabetes prevalence', '% of adults, age-standardised', 'Chronic diseases', 'worse', 'estimate', 1, { ...SEX, pin: { Dim2: 'AGEGROUP_YEARS18-PLUS' } }),
  I('hypertension', 'NCD_HYP_PREVALENCE_A', 'Hypertension prevalence', '% of adults aged 30 to 79, age-standardised', 'Chronic diseases', 'worse', 'estimate', 1, SEX),
  I('hypertension_diagnosed', 'NCD_HYP_DIAGNOSIS_A', 'Hypertension: diagnosed', '% of adults with hypertension, age-standardised', 'Chronic diseases', 'better', 'estimate', 1, SEX),
  I('hypertension_controlled', 'NCD_HYP_CONTROL_A', 'Hypertension: under control', '% of adults with hypertension, age-standardised', 'Chronic diseases', 'better', 'estimate', 1, SEX),
  I('suicide', 'SDGSUICIDE', 'Suicide rate', 'deaths per 100,000 population', 'Chronic diseases', 'worse', 'estimate', 1, { ...SEX, pin: { Dim2: 'AGEGROUP_YEARSALL' } }),
  // --- Risk factors and environment
  I('obesity', 'NCD_BMI_30A', 'Obesity', '% of adults, age-standardised', 'Risk factors and environment', 'worse', 'estimate', 1, { ...SEX, pin: { Dim2: 'AGEGROUP_YEARS18-PLUS' } }),
  I('tobacco', 'M_Est_tob_curr_std', 'Tobacco use', '% of people aged 15 and over, age-standardised', 'Risk factors and environment', 'worse', 'estimate', 1, { ...SEX, maxYear: 2022 }),
  I('alcohol', 'SA_0000001688', 'Alcohol consumption', 'litres of pure alcohol per adult per year', 'Risk factors and environment', 'worse', 'estimate', 1, { pin: { Dim1: 'SEX_BTSX' } }),
  I('air_pollution_deaths', 'SDGAIRBODA', 'Deaths from air pollution', 'deaths per 100,000 population, age-standardised', 'Risk factors and environment', 'worse', 'estimate', 0, { pin: { Dim1: 'SEX_BTSX', Dim2: 'GHECAUSE_GHE000000' } }),
  I('road_deaths', 'RS_198', 'Road traffic deaths', 'deaths per 100,000 population', 'Risk factors and environment', 'worse', 'estimate', 1, SEX),
  I('water_basic', 'WSH_WATER_BASIC', 'Basic drinking water', '% of population', 'Risk factors and environment', 'better', 'estimate', 0, { pin: { Dim1: 'RESIDENCEAREATYPE_TOTL' } }),
  I('sanitation_basic', 'WSH_SANITATION_BASIC', 'Basic sanitation', '% of population', 'Risk factors and environment', 'better', 'estimate', 0, { pin: { Dim1: 'RESIDENCEAREATYPE_TOTL' } }),
  // --- Mothers, children and nutrition
  I('maternal_mortality', 'MDG_0000000026', 'Maternal mortality', 'deaths per 100,000 live births', 'Mothers, children and nutrition', 'worse', 'estimate'),
  I('under5_mortality', 'MDG_0000000007', 'Under-five mortality', 'deaths per 1,000 live births', 'Mothers, children and nutrition', 'worse', 'estimate', 0, { pin: { Dim1: 'SEX_BTSX', Dim3: 'WEALTHQUINTILE_TOTL' } }),
  I('neonatal_mortality', 'WHOSIS_000003', 'Neonatal mortality', 'deaths per 1,000 live births', 'Mothers, children and nutrition', 'worse', 'estimate', 0, { pin: { Dim1: 'SEX_BTSX' } }),
  I('stunting', 'NUTSTUNTINGPREV', 'Stunting in children under 5', '% of children', 'Mothers, children and nutrition', 'worse', 'estimate', 1, SEX),
  I('anaemia_women', 'NUTRITION_ANAEMIA_REPRODUCTIVEAGE_PREV', 'Anaemia in women aged 15 to 49', '% of women', 'Mothers, children and nutrition', 'worse', 'estimate', 1, { pin: { Dim2: 'PREGNANCYSTATUS_TOTAL' } }),
  // --- Life expectancy and health systems
  I('life_expectancy', 'WHOSIS_000001', 'Life expectancy at birth', 'years', 'Life expectancy and health systems', 'better', 'estimate', 1, SEX),
  I('healthy_life_expectancy', 'WHOSIS_000002', 'Healthy life expectancy at birth', 'years', 'Life expectancy and health systems', 'better', 'estimate', 1, SEX),
  I('uhc_index', 'UHC_INDEX_REPORTED', 'Universal health coverage index', 'index, 0 to 100', 'Life expectancy and health systems', 'better', 'estimate'),
  I('doctors', 'HWF_0001', 'Medical doctors', 'per 10,000 population', 'Life expectancy and health systems', 'better', 'reported', 1),
  I('nurses', 'HWF_0006', 'Nurses and midwives', 'per 10,000 population', 'Life expectancy and health systems', 'better', 'reported', 1),
  I('health_spending', 'GHED_CHEGDP_SHA2011', 'Health spending', '% of GDP', 'Life expectancy and health systems', 'better', 'estimate', 1),
  I('out_of_pocket', 'GHED_OOPSCHE_SHA2011', 'Out-of-pocket health spending', '% of health spending', 'Life expectancy and health systems', 'worse', 'estimate'),
];

const IHR_CAPACITIES = {
  C01: 'Policy, legal and normative instruments',
  C02: 'IHR coordination and focal point',
  C03: 'Financing',
  C04: 'Laboratory',
  C05: 'Surveillance',
  C06: 'Human resources',
  C07: 'Health emergency management',
  C08: 'Health services provision',
  C09: 'Infection prevention and control',
  C10: 'Risk communication and community engagement',
  C11: 'Points of entry and border health',
  C12: 'Zoonotic diseases',
  C13: 'Food safety',
  C14: 'Chemical events',
  C15: 'Radiation emergencies',
};

async function getJson(url, tries = 3) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(120_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 2000 * (i + 1)));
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
    rows.push(...page.value);
    url = page['@odata.nextLink'] ?? null;
  }
  return rows;
}

const today = () => new Date().toISOString().slice(0, 10);

async function fetchIndicator(ind) {
  let filter = `SpatialDimType eq 'COUNTRY' and TimeDim ge 2000`;
  for (const [dim, value] of Object.entries(ind.pin ?? {})) filter += ` and ${dim} eq '${value}'`;
  const { series, F, M, range, sourceUpdated } = readIndicator(await gho(ind.code, filter), ind, ISO);
  if (Object.keys(series).length < 10) throw new Error(`${ind.code}: only ${Object.keys(series).length} countries returned`);
  const { pin, maxYear, ...meta } = ind;
  const result = { ...meta, sex: Boolean(ind.sex), fetchedAt: new Date().toISOString(), sourceUpdated, source: 'WHO Global Health Observatory', sourceUrl: 'https://www.who.int/data/gho/data/indicators', api: `${GHO}/${ind.code}`, series };
  if (ind.sex) result.bySex = { F, M };
  // WHO's own lower and upper bounds, for the measures that have them.
  if (Object.keys(range).length) result.range = range;
  return result;
}

/**
 * Each indicator stands on its own: one that fails, or that the gate holds back,
 * keeps its last good copy with its real date and a note of why.
 */
async function fetchIndicators(prev, status) {
  const old = prev?.indicators ?? {};
  const held = status.held ?? {};
  const out = {};
  const queue = [...INDICATORS];
  const report = { carried: {}, held: {}, changes: [] };
  let failed = 0;
  const keep = (ind, why) => {
    if (!old[ind.key]) return;
    out[ind.key] = { ...old[ind.key], fetchedAt: old[ind.key].fetchedAt ?? prev.fetchedAt };
    report.carried[ind.key] = { since: (out[ind.key].fetchedAt ?? '').slice(0, 10), why: String(why).slice(0, 220) };
  };
  // A few requests at a time: quick, without leaning on the WHO service.
  await Promise.all(
    Array.from({ length: 5 }, async () => {
      for (let ind; (ind = queue.shift()); ) {
        try {
          const next = await fetchIndicator(ind);
          const verdict = decide(compareSeries(old[ind.key]?.series, next.series, { unit: ind.unit, key: ind.key }), next.series, held[ind.key], today());
          if (verdict.action === 'accept') {
            out[ind.key] = next;
            const line = describe(ind.label, diffSeries(old[ind.key]?.series, next.series));
            if (line) report.changes.push(verdict.afterHold ? `${line} (accepted after WHO repeated it on ${verdict.afterHold} days)` : line);
            console.log(`  ${ind.key}: ${Object.keys(next.series).length} countries`);
          } else {
            if (verdict.held) report.held[ind.key] = verdict.held;
            failed++;
            keep(ind, `new version ${verdict.action === 'hold' ? 'held back' : 'refused'}: ${verdict.reasons.join('; ')}`);
            console.error(`  ! ${ind.key} ${verdict.action === 'hold' ? 'held back' : 'refused'}: ${verdict.reasons.join('; ')}`);
          }
        } catch (err) {
          failed++;
          keep(ind, err.message);
          console.error(`  ✗ ${ind.key}: ${err.message}`);
        }
      }
    }),
  );
  if (failed > INDICATORS.length / 2) throw new Error(`${failed} of ${INDICATORS.length} indicators failed`);
  // Keep the catalogue order.
  return { data: { indicators: Object.fromEntries(INDICATORS.filter((i) => out[i.key]).map((i) => [i.key, out[i.key]])) }, ...report };
}

async function fetchIhr() {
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
}

async function fetchSignals() {
  const select = 'Title,PublicationDate,PublicationDateAndTime,UrlName,Summary,Overview,DonId';
  // The API caps $top at 100, so page through the most recent 300 notices.
  const rows = [];
  for (let skip = 0; skip < 300; skip += 100) {
    const url = `https://www.who.int/api/news/diseaseoutbreaknews?$orderby=PublicationDate%20desc&$top=100&$skip=${skip}&$select=${select}`;
    const res = await getJson(url);
    rows.push(...res.value);
    if (res.value.length < 100) break;
  }
  const { items, wider, inWindow } = readNotices(rows, countries);
  console.log(`  signals: ${items.length} notices about Africa and ${wider.length} wider ones naming it, of ${inWindow} in two years; newest ${items[0]?.date}`);
  return {
    source: 'WHO Disease Outbreak News',
    sourceUrl: 'https://www.who.int/emergencies/disease-outbreak-news',
    scanned: rows.length,
    inWindow,
    items: items.slice(0, 160),
    wider: wider.slice(0, 40),
  };
}

async function fetchRainfall() {
  const out = [];
  // Open-Meteo accepts comma-separated coordinates; chunk to keep URLs short.
  for (let i = 0; i < countries.length; i += 27) {
    const chunk = countries.slice(i, i + 27);
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${chunk.map((c) => c.lat).join(',')}` +
      `&longitude=${chunk.map((c) => c.lon).join(',')}` +
      `&daily=precipitation_sum&past_days=30&forecast_days=7&timezone=UTC`;
    const res = await getJson(url);
    const list = Array.isArray(res) ? res : [res];
    list.forEach((loc, j) => out.push({ iso3: chunk[j].iso3, city: chunk[j].city, days: readRain(loc.daily) }));
  }
  console.log(`  rainfall: ${out.length} cities`);
  return {
    source: 'Open-Meteo weather API (CC BY 4.0)',
    sourceUrl: 'https://open-meteo.com/',
    today: today(),
    unit: 'mm per day',
    cities: out,
  };
}

/** Population and demographics, from the World Bank's World Development Indicators. */
const WB = [
  ['population', 'SP.POP.TOTL', 'Population', 'people', 0],
  ['pop_growth', 'SP.POP.GROW', 'Population growth', '% a year', 1],
  ['urban', 'SP.URB.TOTL.IN.ZS', 'Living in towns and cities', '% of population', 0],
  ['under15', 'SP.POP.0014.TO.ZS', 'Aged under 15', '% of population', 0],
  ['working_age', 'SP.POP.1564.TO.ZS', 'Aged 15 to 64', '% of population', 0],
  ['over65', 'SP.POP.65UP.TO.ZS', 'Aged 65 and over', '% of population', 1],
  ['fertility', 'SP.DYN.TFRT.IN', 'Births per woman', 'total fertility rate', 1],
  ['birth_rate', 'SP.DYN.CBRT.IN', 'Births', 'per 1,000 people a year', 0],
  ['death_rate', 'SP.DYN.CDRT.IN', 'Deaths', 'per 1,000 people a year', 1],
  ['density', 'EN.POP.DNST', 'Population density', 'people per sq km', 0],
  ['gdp_per_head', 'NY.GDP.PCAP.CD', 'Income per person', 'US$ a year (GDP per head)', 0],
];
async function fetchDemographics() {
  const measures = {};
  let updated = '';
  for (const [key, code, label, unit, decimals] of WB) {
    const res = await getJson(`https://api.worldbank.org/v2/country/all/indicator/${code}?format=json&per_page=20000&date=2000:2030`);
    if (!Array.isArray(res) || !Array.isArray(res[1])) throw new Error(`World Bank ${code}: unexpected reply`);
    updated = res[0].lastupdated > updated ? res[0].lastupdated : updated;
    const series = {};
    for (const r of res[1]) {
      if (!ISO.has(r.countryiso3code) || r.value == null) continue;
      (series[r.countryiso3code] ??= []).push([Number(r.date), Number(Number(r.value).toFixed(decimals + 1))]);
    }
    for (const k of Object.keys(series)) series[k].sort((a, b) => a[0] - b[0]);
    measures[key] = { code, label, unit, decimals, series };
    console.log(`  ${key}: ${Object.keys(series).length} countries`);
  }
  if (Object.keys(measures.population.series).length < 45) throw new Error('population series too thin');
  return { source: 'World Bank, World Development Indicators (CC BY 4.0)', sourceUrl: 'https://data.worldbank.org/', sourceUpdated: updated, measures };
}

/**
 * Survey results by province or region, from the Demographic and Health Surveys
 * (DHS) Program. Each figure is a survey estimate with a margin of error, for the
 * year the survey was done; countries are surveyed every few years, not annually.
 */
const D = (id, key, label, unit, group, dir, decimals = 1) => ({ id, key, label, unit, group, dir, decimals });
export const SUBNATIONAL = [
  D('HA_HIVP_B_HIV', 'hiv', 'HIV prevalence', '% of adults tested', 'Infectious diseases', 'worse'),
  D('ML_PMAL_C_RDT', 'malaria_children', 'Malaria in young children', '% of children 6 to 59 months positive on a rapid test', 'Infectious diseases', 'worse'),
  D('ML_NETC_C_ITN', 'itn_children', 'Children sleeping under a treated net', '% of children under 5', 'Infectious diseases', 'better'),
  D('CH_DIAR_C_DIA', 'diarrhoea', 'Children with recent diarrhoea', '% of young children, last two weeks', 'Infectious diseases', 'worse'),
  D('CH_ARIS_C_ARI', 'ari', 'Children with signs of chest infection', '% of young children, last two weeks', 'Infectious diseases', 'worse'),
  D('CH_FEVR_C_FEV', 'fever', 'Children with recent fever', '% of young children, last two weeks', 'Infectious diseases', 'worse'),
  D('CH_VACC_C_BAS', 'vacc_basic', 'Children with all basic vaccinations', '% of children 12 to 23 months', 'Vaccination', 'better'),
  D('CH_VACC_C_MSL', 'vacc_measles', 'Measles vaccination', '% of children 12 to 23 months', 'Vaccination', 'better'),
  D('CH_VACC_C_DP3', 'vacc_dtp3', 'DTP3 vaccination', '% of children 12 to 23 months', 'Vaccination', 'better'),
  D('CH_VACC_C_NON', 'vacc_none', 'Children with no vaccinations', '% of children 12 to 23 months', 'Vaccination', 'worse'),
  D('AN_NUTS_W_OWT', 'overweight_women', 'Women overweight or obese', '% of women 15 to 49', 'Chronic disease risks', 'worse'),
  D('AN_NUTS_W_OBS', 'obese_women', 'Women with obesity', '% of women 15 to 49', 'Chronic disease risks', 'worse'),
  D('AH_TOBC_M_ANY', 'smoking_men', 'Men who smoke', '% of men 15 to 49', 'Chronic disease risks', 'worse'),
  D('AN_ANEM_W_ANY', 'anaemia_women', 'Women with anaemia', '% of women 15 to 49', 'Chronic disease risks', 'worse'),
  D('CM_ECMR_C_U5M', 'under5', 'Under-five mortality', 'deaths per 1,000 live births', 'Mothers and children', 'worse', 0),
  D('CN_NUTS_C_HA2', 'stunting', 'Children stunted', '% of children under 5', 'Mothers and children', 'worse'),
  D('CN_NUTS_C_WH2', 'wasting', 'Children wasted', '% of children under 5', 'Mothers and children', 'worse'),
  D('RH_DELA_C_SKP', 'skilled_birth', 'Births with a skilled attendant', '% of births', 'Mothers and children', 'better'),
  D('RH_ANCN_W_N4P', 'anc4', 'Four or more antenatal visits', '% of women with a recent birth', 'Mothers and children', 'better'),
  D('FP_CUSM_W_MOD', 'contraception', 'Modern contraceptive use', '% of married women 15 to 49', 'Mothers and children', 'better'),
  D('FE_FRTR_W_TFR', 'fertility', 'Births per woman', 'total fertility rate', 'Mothers and children', 'neutral'),
  D('WS_SRCE_P_IMP', 'water', 'Improved water source', '% of population', 'Living conditions', 'better'),
  D('WS_TLET_P_IMP', 'sanitation', 'Improved sanitation', '% of population', 'Living conditions', 'better'),
  D('WS_TLET_P_NFC', 'no_toilet', 'No toilet at home', '% of population', 'Living conditions', 'worse'),
  D('HC_ELEC_P_ELC', 'electricity', 'Homes with electricity', '% of population', 'Living conditions', 'better'),
  D('ED_LITR_W_LIT', 'literacy_women', 'Women who can read', '% of women 15 to 49', 'Living conditions', 'better'),
];
// Countries whose map shows the borders from before a reform in the given year.
export const OLD_MAP = { COG: 2024, SLE: 2017, TZA: 2016 };
// Regions that the surveys report without a city, which has a line of its own. On our map the city lies inside the region.
export const CITY_APART = { CMR: { Centre: 'Yaoundé', Littoral: 'Douala' }, MWI: { Mzimba: 'Mzuzu City' }, TGO: { Maritime: 'Lomé' } };
const DHS = 'https://api.dhsprogram.com/rest/dhs';
async function fetchSubnational(prev) {
  const areas = JSON.parse(await readFile(path.join(root, 'src/data/areas.json'), 'utf8'));
  const list = (await getJson(`${DHS}/countries?f=json&perpage=300`)).Data.filter((c) => ISO.has(c.ISO3_CountryCode));
  // Surveys that a person has looked at, with the reason: left out, or right although the test of the names doubts them.
  const looked = JSON.parse(await readFile(path.join(root, 'src/data/surveys-checked.json'), 'utf8'));
  const leaveOut = new Set(looked.filter((s) => !s.keep).map((s) => s.survey));
  const fine = new Set(looked.filter((s) => s.keep).map((s) => s.survey));
  // The months in which people were visited. Fever, malaria and thinness follow the seasons.
  const field = new Map((await getJson(`${DHS}/surveys?f=json&perpage=2000&countryIds=${list.map((c) => c.DHS_CountryCode).join(',')}&returnFields=SurveyId,FieldworkStart,FieldworkEnd`)).Data.map((s) => [s.SurveyId, [s.FieldworkStart, s.FieldworkEnd].map((d) => (/^\d{4}-\d\d/.test(d ?? '') ? d.slice(0, 7) : null))]));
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
  for (let i = 0; i < ids.length; i += 9) whole.push(...await ask(`countryIds=${list.map((c) => c.DHS_CountryCode).join(',')}&indicatorIds=${ids.slice(i, i + 9).join(',')}&breakdown=national`, 'SurveyId,IndicatorId,Value,DenominatorUnweighted,IsPreferred'));
  const out = {};
  const carried = {};
  for (const c of list) {
    const iso = c.ISO3_CountryCode;
    const code = c.DHS_CountryCode;
    try {
      const rows = await ask(`countryIds=${code}&indicatorIds=${ids.join(',')}&breakdown=subnational`, 'IndicatorId,Value,SurveyId,SurveyYear,SurveyYearLabel,SurveyType,CharacteristicLabel,CharacteristicOrder,CILow,CIHigh,LevelRank,IsPreferred,DenominatorUnweighted');
      const { left, added, ...record } = readSurveys(rows, { whole: whole.filter((r) => r.SurveyId.startsWith(code)), measures: SUBNATIONAL, areas: areas[iso]?.areas, oldMap: OLD_MAP[iso], apart: CITY_APART[iso], leaveOut });
      for (const [id, s] of Object.entries(record.surveys)) { const [from, to] = field.get(id) ?? []; if (from && to && from <= to) Object.assign(s, { from, to }); }
      // A survey whose regions no longer look like themselves has its names mixed up, or needs a person to say that it has not.
      const [odd] = strangeNames(record.measures, record.surveys).filter((s) => !fine.has(s.survey));
      if (odd) throw new Error(`the regions of its ${record.surveys[odd.survey].label} survey do not look like the same regions in the ${record.surveys[odd.beside].label} survey. Their names may be mixed up. A person has to look (src/data/surveys-checked.json)`);
      for (const [survey, l] of Object.entries(left)) console.log(`  ${iso} ${survey}: left out ${l.join(', ')}, whose people are also in smaller regions of the list`);
      for (const [survey, l] of Object.entries(added)) console.log(`  ${iso} ${survey}: added ${l.join(', ')}, listed elsewhere in the survey`);
      if (Object.keys(record.measures).length) out[iso] = record;
      else if (prev?.countries?.[iso]) throw new Error('its surveys came back empty');
    } catch (err) {
      console.warn(`  ${iso}: ${err.message}`);
      // One country's failure must not remove it from the maps.
      if (prev?.countries?.[iso]) {
        out[iso] = dropSurveys(prev.countries[iso], leaveOut);
        carried[iso] = { since: prev.carried?.[iso]?.since ?? (prev.fetchedAt ?? '').slice(0, 10), why: String(err.message).slice(0, 220) };
      }
    }
  }
  const n = Object.keys(out).length;
  console.log(`  subnational: ${n} countries (${Object.keys(carried).length} carried forward)`);
  if (n - Object.keys(carried).length < 25) throw new Error('too few countries returned');
  return {
    carried,
    source: 'The DHS Program (Demographic and Health Surveys), ICF',
    sourceUrl: 'https://www.dhsprogram.com/',
    api: 'https://api.dhsprogram.com/',
    catalogue: SUBNATIONAL.map(({ id, ...d }) => ({ ...d, code: id })),
    countries: out,
  };
}

/** Each source: how to fetch it, how to judge the new version, and what to say about a change. */
const names = new Map(countries.map((c) => [c.iso3, c.name]));
const SOURCES = {
  indicators: { fetch: fetchIndicators },
  ihr: {
    fetch: fetchIhr,
    judge: compareReadiness,
    changes: (a, b) => [describe('Readiness scores', diffSeries(Object.fromEntries(Object.entries(a?.countries ?? {}).map(([k, c]) => [k, c.total])), Object.fromEntries(Object.entries(b.countries).map(([k, c]) => [k, c.total]))))],
  },
  signals: {
    fetch: fetchSignals,
    judge: compareNotices,
    changes: (a, b) => {
      const seen = new Set((a?.items ?? []).map((s) => s.url));
      const fresh = b.items.filter((s) => !seen.has(s.url));
      return fresh.length && a ? [`${fresh.length} new outbreak ${fresh.length === 1 ? 'notice' : 'notices'}: ${fresh.slice(0, 5).map((s) => `${s.disease} (${s.countries.map((i) => names.get(i)).join(', ') || 'African Region'}, ${s.date})`).join('; ')}${fresh.length > 5 ? '; and more' : ''}`] : [];
    },
  },
  rainfall: { fetch: fetchRainfall, judge: (a, b) => checkRain(b, countries.length) },
  demographics: {
    fetch: fetchDemographics,
    judge: (a, b) => {
      const all = { refuse: [], hold: [] };
      for (const [k, m] of Object.entries(b.measures)) {
        const v = compareSeries(a?.measures?.[k]?.series, m.series, { key: k });
        // Growth can be negative, so "impossible" there only means not a number.
        if (k !== 'pop_growth') all.refuse.push(...v.refuse.map((r) => `${m.label}: ${r}`));
        all.hold.push(...v.hold.map((r) => `${m.label}: ${r}`));
      }
      return all;
    },
    changes: (a, b) => Object.entries(b.measures).map(([k, m]) => describe(`${m.label} (World Bank)`, diffSeries(a?.measures?.[k]?.series, m.series))),
  },
  subnational: {
    fetch: fetchSubnational,
    judge: (a, b) => {
      const lost = Object.keys(a?.countries ?? {}).filter((i) => !b.countries[i]);
      return { refuse: [], hold: lost.length ? [`survey results disappeared for ${lost.map((i) => names.get(i)).join(', ')}`] : [] };
    },
    changes: (a, b) => {
      const had = (i) => new Set(Object.keys(a?.countries?.[i]?.surveys ?? {}));
      return a ? Object.entries(b.countries).flatMap(([i, c]) => Object.entries(c.surveys).filter(([id]) => !had(i).has(id)).map(([, v]) => `New survey for ${names.get(i)}: ${v.label}`)) : [];
    },
  },
};

async function main() {
  await mkdir(outDir, { recursive: true });
  const only = process.argv.slice(2).filter((a) => a in SOURCES);
  const todo = only.length ? only : Object.keys(SOURCES);
  const load = async (name, fallback) => JSON.parse(await readFile(path.join(outDir, `${name}.json`), 'utf8').catch(() => JSON.stringify(fallback)));
  const status = await load('status', {});
  const history = await load('history', { runs: [] });
  const run = { at: new Date().toISOString(), sources: {}, changes: [] };
  let ok = 0;
  for (const name of todo) {
    console.log(`→ ${name}`);
    const src = SOURCES[name];
    const before = status[name] ?? {};
    const prev = await load(name, null);
    const attempt = new Date().toISOString();
    try {
      let data = await src.fetch(prev, before);
      let extra = {};
      let changes = [];
      if (data.data) {
        // Indicators judge themselves one by one.
        const { data: inner, changes: c, ...rest } = data;
        data = inner; changes = c; extra = rest;
      } else {
        const verdict = decide(src.judge(prev, data), data, before.held?.all, today());
        if (verdict.action !== 'accept') {
          const why = verdict.reasons.join('; ');
          console.error(`  ! ${name} ${verdict.action === 'hold' ? 'held back' : 'refused'}: ${why}`);
          status[name] = { ...before, lastAttempt: attempt, ok: false, error: `New version ${verdict.action === 'hold' ? 'held back' : 'refused'}: ${why}`.slice(0, 300), held: verdict.held ? { all: verdict.held } : undefined };
          run.sources[name] = verdict.action;
          continue;
        }
        changes = (src.changes?.(prev, data) ?? []).filter(Boolean);
        if (data.carried && Object.keys(data.carried).length) extra = { carried: data.carried };
      }
      const now = new Date().toISOString();
      await writeFile(path.join(outDir, `${name}.json`), JSON.stringify({ fetchedAt: now, ...data }));
      status[name] = { lastSuccess: now, lastAttempt: attempt, ok: true };
      for (const k of ['carried', 'held']) if (extra[k] && Object.keys(extra[k]).length) status[name][k] = extra[k];
      const kept = Object.keys(extra.carried ?? {}).length;
      run.sources[name] = kept ? `ok, ${kept} kept from before` : 'ok';
      run.changes.push(...changes);
      ok++;
    } catch (err) {
      console.error(`  ✗ ${name} failed, keeping previous snapshot: ${err.message}`);
      status[name] = { ...before, lastAttempt: attempt, ok: false, error: String(err.message).slice(0, 300) };
      run.sources[name] = 'failed';
    }
  }
  run.changes = run.changes.slice(0, 80);
  history.runs = [run, ...history.runs].slice(0, 200);
  await writeFile(path.join(outDir, 'history.json'), JSON.stringify(history, null, 1) + '\n');
  await writeFile(path.join(outDir, 'status.json'), JSON.stringify(status, null, 2) + '\n');
  console.log(`Done: ${ok}/${todo.length} sources refreshed, ${run.changes.length} ${run.changes.length === 1 ? 'change' : 'changes'}.`);
  if (ok === 0) process.exit(1);
}

// Only when run directly: the nightly review imports the indicator list from this file.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
