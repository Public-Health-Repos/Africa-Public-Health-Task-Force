/**
 * What we ask the sources for. Used by the refresh (scripts/fetch-data.mjs), the nightly
 * second look (scripts/review-sources.mjs) and the fault drill (scripts/lib/drill.mjs).
 */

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
 *   lastSurvey  true when WHO's comment on a figure gives the year of the country's last survey. Figures for later
 *          years are projections in WHO's own words. The years are kept as { ZMB: 2018, … }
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
  I('hepb_under5', 'SDGHEPHBSAGPRV', 'Hepatitis B in children under 5', '% with surface antigen', 'Infectious diseases', 'worse', 'estimate', 1),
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
  // WHO's report of October 2025 has estimates to 2024 and projections for 2025 to 2030: https://www.who.int/publications/i/item/9789240116276
  I('tobacco', 'M_Est_tob_curr_std', 'Tobacco use', '% of people aged 15 and over, age-standardised', 'Risk factors and environment', 'worse', 'estimate', 1, { ...SEX, maxYear: 2024, lastSurvey: true }),
  I('alcohol', 'SA_0000001688', 'Alcohol consumption', 'litres of pure alcohol per adult per year, three-year average', 'Risk factors and environment', 'worse', 'estimate', 1, { pin: { Dim1: 'SEX_BTSX' } }),
  I('air_pollution_deaths', 'SDGAIRBODA', 'Deaths from air pollution', 'deaths per 100,000 population, age-standardised', 'Risk factors and environment', 'worse', 'estimate', 0, { pin: { Dim1: 'SEX_BTSX', Dim2: 'GHECAUSE_GHE000000' } }),
  I('road_deaths', 'RS_198', 'Road traffic deaths', 'deaths per 100,000 population', 'Risk factors and environment', 'worse', 'estimate', 1, SEX),
  I('water_basic', 'WSH_WATER_BASIC', 'Basic drinking water', '% of population', 'Risk factors and environment', 'better', 'estimate', 0, { pin: { Dim1: 'RESIDENCEAREATYPE_TOTL' } }),
  I('sanitation_basic', 'WSH_SANITATION_BASIC', 'Basic sanitation', '% of population', 'Risk factors and environment', 'better', 'estimate', 0, { pin: { Dim1: 'RESIDENCEAREATYPE_TOTL' } }),
  // --- Mothers, children and nutrition
  I('maternal_mortality', 'MDG_0000000026', 'Maternal mortality', 'deaths per 100,000 live births', 'Mothers, children and nutrition', 'worse', 'estimate'),
  I('under5_mortality', 'MDG_0000000007', 'Under-five mortality', 'deaths per 1,000 live births', 'Mothers, children and nutrition', 'worse', 'estimate', 0, { pin: { Dim1: 'SEX_BTSX', Dim3: 'WEALTHQUINTILE_TOTL' } }),
  I('neonatal_mortality', 'WHOSIS_000003', 'Neonatal mortality', 'deaths per 1,000 live births', 'Mothers, children and nutrition', 'worse', 'estimate', 0, { pin: { Dim1: 'SEX_BTSX' } }),
  I('stunting', 'NUTSTUNTINGPREV', 'Stunting in children under 5', '% of children', 'Mothers, children and nutrition', 'worse', 'estimate', 1, SEX),
  I('anaemia_women', 'NUTRITION_ANAEMIA_REPRODUCTIVEAGE_PREV', 'Anaemia in women aged 15 to 49', '% of women', 'Mothers, children and nutrition', 'worse', 'estimate', 1, { pin: { Dim1: 'SEX_FMLE', Dim2: 'PREGNANCYSTATUS_TOTAL' } }),
  // --- Life expectancy and health systems
  I('life_expectancy', 'WHOSIS_000001', 'Life expectancy at birth', 'years', 'Life expectancy and health systems', 'better', 'estimate', 1, SEX),
  I('healthy_life_expectancy', 'WHOSIS_000002', 'Healthy life expectancy at birth', 'years', 'Life expectancy and health systems', 'better', 'estimate', 1, SEX),
  I('uhc_index', 'UHC_INDEX_REPORTED', 'Universal health coverage index', 'index, 0 to 100', 'Life expectancy and health systems', 'better', 'estimate'),
  I('doctors', 'HWF_0001', 'Medical doctors', 'per 10,000 population', 'Life expectancy and health systems', 'better', 'reported', 1),
  I('nurses', 'HWF_0006', 'Nurses and midwives', 'per 10,000 population', 'Life expectancy and health systems', 'better', 'reported', 1),
  I('health_spending', 'GHED_CHEGDP_SHA2011', 'Health spending', '% of GDP', 'Life expectancy and health systems', 'better', 'estimate', 1),
  I('out_of_pocket', 'GHED_OOPSCHE_SHA2011', 'Out-of-pocket health spending', '% of health spending', 'Life expectancy and health systems', 'worse', 'estimate'),
];

/** The 15 capacities of the emergency readiness score. */
export const IHR_CAPACITIES = {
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

/** Population and demographics, from the World Bank's World Development Indicators. */
export const WB = [
  { key: 'population', code: 'SP.POP.TOTL', label: 'Population', unit: 'people', decimals: 0 },
  { key: 'pop_growth', code: 'SP.POP.GROW', label: 'Population growth', unit: '% a year', decimals: 1 },
  { key: 'urban', code: 'SP.URB.TOTL.IN.ZS', label: 'Living in towns and cities', unit: '% of population', decimals: 0 },
  { key: 'under15', code: 'SP.POP.0014.TO.ZS', label: 'Aged under 15', unit: '% of population', decimals: 0 },
  { key: 'working_age', code: 'SP.POP.1564.TO.ZS', label: 'Aged 15 to 64', unit: '% of population', decimals: 0 },
  { key: 'over65', code: 'SP.POP.65UP.TO.ZS', label: 'Aged 65 and over', unit: '% of population', decimals: 1 },
  { key: 'fertility', code: 'SP.DYN.TFRT.IN', label: 'Births per woman', unit: 'total fertility rate', decimals: 1 },
  { key: 'birth_rate', code: 'SP.DYN.CBRT.IN', label: 'Births', unit: 'per 1,000 people a year', decimals: 0 },
  { key: 'death_rate', code: 'SP.DYN.CDRT.IN', label: 'Deaths', unit: 'per 1,000 people a year', decimals: 1 },
  { key: 'density', code: 'EN.POP.DNST', label: 'Population density', unit: 'people per sq km', decimals: 0 },
  { key: 'gdp_per_head', code: 'NY.GDP.PCAP.CD', label: 'GDP per person', unit: 'US$ a year', decimals: 0 },
];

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
/** Countries whose map shows the borders from before a reform in the given year. */
export const OLD_MAP = { COG: 2024, SLE: 2017, TZA: 2016 };
/** Regions that the surveys report without a city, which has a line of its own. On our map the city lies inside the region. */
export const CITY_APART = { CMR: { Centre: 'Yaoundé', Littoral: 'Douala' }, MWI: { Mzimba: 'Mzuzu City' }, TGO: { Maritime: 'Lomé' } };
