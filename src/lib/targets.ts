/**
 * The scorecard: published global targets, and a simple, stated rule for
 * reading each country's latest figure against them.
 *
 *   max  met when the value is at or below the threshold; "close" within 1.5 times of it
 *   min  met when the value is at or above the threshold; "close" within 90% of it
 *   cut  met when the value has fallen by the required share since the baseline year;
 *        "close" when at least half of the required fall has been achieved;
 *        met as well when there was none to begin with and there is none now;
 *        not rated when WHO gives only a limit, such as “0.1 or less”, in either year
 *
 * Every figure here is one that a single country can be held to. The maternal goal of
 * 70 is for the world; the matching limit for one country is twice that (WHO).
 */
import { indicators, latest, byIso } from './data';
import { limitOf } from './atmost.ts';

export interface Target {
  id: string;
  /** Indicator key, or 'workforce' for doctors plus nurses and midwives. */
  key: string;
  short: string;
  label: string;
  goal: string;
  source: string;
  kind: 'max' | 'min' | 'cut';
  threshold?: number;
  baseYear?: number;
  cut?: number;
  decimals: number;
}

export const targets: Target[] = [
  { id: 'mmr', key: 'maternal_mortality', short: 'Maternal deaths', label: 'Maternal mortality', goal: 'No more than 140 deaths per 100,000 live births by 2030: twice the global goal of 70, the limit for any one country', source: 'Sustainable Development Goal 3.1', kind: 'max', threshold: 140, decimals: 0 },
  { id: 'u5', key: 'under5_mortality', short: 'Under-five deaths', label: 'Under-five mortality', goal: '25 or fewer deaths per 1,000 live births by 2030', source: 'Sustainable Development Goal 3.2', kind: 'max', threshold: 25, decimals: 0 },
  { id: 'nmr', key: 'neonatal_mortality', short: 'Newborn deaths', label: 'Neonatal mortality', goal: '12 or fewer deaths per 1,000 live births by 2030', source: 'Sustainable Development Goal 3.2', kind: 'max', threshold: 12, decimals: 0 },
  { id: 'mcv', key: 'mcv2', short: 'Measles vaccine', label: 'Measles vaccine, two doses', goal: 'At least 95% of children with two doses, which WHO says is needed to stop measles spreading', source: 'WHO guidance on measles', kind: 'min', threshold: 95, decimals: 0 },
  { id: 'dtp', key: 'dtp3', short: 'DTP3 vaccine', label: 'DTP3 vaccine coverage', goal: 'At least 90% of children by 2030', source: 'Immunization Agenda 2030', kind: 'min', threshold: 90, decimals: 0 },
  { id: 'hbv', key: 'hepb_under5', short: 'Hepatitis B in children', label: 'Hepatitis B in children under 5', goal: '0.1% or less by 2030', source: 'WHO global hepatitis strategy', kind: 'max', threshold: 0.1, decimals: 2 },
  { id: 'art', key: 'art_coverage', short: 'HIV treatment', label: 'Antiretroviral therapy coverage', goal: 'About 90% of people living with HIV on treatment (95% diagnosed, 95% of them treated)', source: 'UNAIDS 95-95-95 targets', kind: 'min', threshold: 90, decimals: 0 },
  { id: 'hiv', key: 'hiv_incidence', short: 'New HIV infections', label: 'New HIV infections', goal: '90% lower than in 2010, by 2030', source: 'UNAIDS and Sustainable Development Goal 3.3', kind: 'cut', baseYear: 2010, cut: 0.9, decimals: 2 },
  { id: 'tbt', key: 'tb_treatment', short: 'TB treatment', label: 'Tuberculosis treatment coverage', goal: 'At least 90% of people with tuberculosis reached with treatment by 2027', source: 'UN high-level meeting on tuberculosis, 2023', kind: 'min', threshold: 90, decimals: 0 },
  { id: 'tbi', key: 'tb_incidence', short: 'TB incidence', label: 'Tuberculosis incidence', goal: '80% lower than in 2015, by 2030', source: 'WHO End TB Strategy', kind: 'cut', baseYear: 2015, cut: 0.8, decimals: 0 },
  { id: 'mal', key: 'malaria_incidence', short: 'Malaria incidence', label: 'Malaria incidence', goal: '90% lower than in 2015, by 2030', source: 'WHO Global Technical Strategy for Malaria', kind: 'cut', baseYear: 2015, cut: 0.9, decimals: 0 },
  { id: 'ncd', key: 'ncd_premature', short: 'Chronic disease deaths', label: 'Premature death from chronic disease', goal: 'One third lower than in 2015, by 2030', source: 'Sustainable Development Goal 3.4', kind: 'cut', baseYear: 2015, cut: 1 / 3, decimals: 1 },
  { id: 'hwf', key: 'workforce', short: 'Health workers', label: 'Doctors, nurses and midwives', goal: 'At least 44.5 per 10,000 people', source: 'WHO health workforce threshold for the Sustainable Development Goals', kind: 'min', threshold: 44.5, decimals: 1 },
];

export type Status = 'met' | 'near' | 'far' | 'none';
export interface Reading { status: Status; value?: number; year?: number; base?: number; need?: number; note: string }

export function read(t: Target, iso: string): Reading {
  let value: number | undefined;
  let year: number | undefined;
  if (t.key === 'workforce') {
    const d = latest('doctors', iso);
    const n = latest('nurses', iso);
    if (d && n) ((value = Math.round((d.value + n.value) * 10) / 10), (year = Math.min(d.year, n.year)));
  } else {
    const l = latest(t.key, iso);
    if (l) ((value = l.value), (year = l.year));
  }
  if (value == null) return { status: 'none', note: t.key === 'malaria_incidence' ? 'No malaria transmission reported, or no estimate' : 'No data' };
  // A small figure keeps enough decimals to be told apart from nought: 0.12, not 0.
  const f = (v: number) => {
    const d = v === 0 ? 0 : Math.max(t.decimals, v < 1 ? 2 : v < 10 ? 1 : 0);
    return v.toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d });
  };
  if (t.kind === 'max') {
    const status = value <= t.threshold! ? 'met' : value <= t.threshold! * 1.5 ? 'near' : 'far';
    return { status, value, year, need: t.threshold, note: `${f(value)} in ${year}; target ${f(t.threshold!)} or less` };
  }
  if (t.kind === 'min') {
    const status = value >= t.threshold! ? 'met' : value >= t.threshold! * 0.9 ? 'near' : 'far';
    return { status, value, year, need: t.threshold, note: `${f(value)} in ${year}; target ${f(t.threshold!)} or more` };
  }
  const base = indicators[t.key].series[iso]?.find(([y]) => y === t.baseYear)?.[1];
  if (limitOf(t.key, value) || (base != null && limitOf(t.key, base))) return { status: 'none', note: 'WHO gives only a limit, “0.1 or less”, so the fall cannot be worked out' };
  if (base === 0 && value === 0) return { status: 'met', value, year, base, need: 0, note: `0 in ${t.baseYear} and 0 in ${year}: there was none to reduce` };
  if (base == null || base === 0) return { status: 'none', note: `No ${t.baseYear} figure to compare with` };
  const fall = (base - value) / base;
  const status = fall >= t.cut! ? 'met' : fall >= t.cut! / 2 ? 'near' : 'far';
  const pct = Math.round(Math.abs(fall) * 100);
  return { status, value, year, base, need: base * (1 - t.cut!), note: `${f(value)} in ${year}, ${fall < -1 ? `${(value / base).toLocaleString('en-GB', { maximumFractionDigits: 0 })} times the` : `${pct}% ${fall >= 0 ? 'lower' : 'higher'} than`} ${f(base)} in ${t.baseYear}; target ${Math.round(t.cut! * 100)}% lower` };
}

export const statusLabel: Record<Status, string> = { met: 'Target met', near: 'Close', far: 'Off track', none: 'Not rated' };
export const statusMark: Record<Status, string> = { met: '●', near: '◐', far: '○', none: '·' };

/** Every country read against every target. */
export function scorecard(isos: string[]) {
  return isos.map((iso) => {
    const cells = targets.map((t) => ({ t, r: read(t, iso) }));
    const rated = cells.filter((c) => c.r.status !== 'none');
    return { iso, country: byIso.get(iso)!, cells, met: cells.filter((c) => c.r.status === 'met').length, near: cells.filter((c) => c.r.status === 'near').length, rated: rated.length };
  });
}
