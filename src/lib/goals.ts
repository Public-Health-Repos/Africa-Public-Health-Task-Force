/**
 * The 13 health targets, and the one stated rule for each.
 *
 *   max  met at or below the line; close when no more than half above it
 *   min  met at or above the line; close at nine tenths of it or more
 *   cut  met when the whole cut since a first year has been made. Close when the step that
 *        was set for 2025 has been made, for the two targets that have one (tuberculosis and
 *        malaria), and otherwise when nine tenths of the cut has been made
 *
 * Where WHO publishes a range, a mark that more than 1 in 10 believable values would change
 * says "too close to call". A figure more than three years older than the newest one for its
 * measure is not rated, and neither is one that WHO gives only as a limit ("<0.1"), unless
 * the limit itself meets the goal. No data in here, so the tests can run it (tests/goals.test.mjs); the
 * figures are put in by targets.ts. What the rules assume is in methods.ts, under `targets`.
 */
import { tooClose, type Figure } from './judge.ts';
import { cutInDoubt, exactText, signedText, measuredText, fallOf, reaches } from './places.ts';
import { limitOf, sayLimit } from './atmost.ts';
import { withSign } from './spoken.ts';
import { COUNTS, ORIGIN } from './conditions.ts';

export interface Target {
  id: string;
  /** Indicator key, or 'workforce' for doctors plus nurses and midwives. */
  key: string;
  short: string;
  label: string;
  goal: string;
  source: string;
  sourceUrl: string;
  /** A second page, when one page does not carry the whole target. */
  also?: { text: string; url: string };
  kind: 'max' | 'min' | 'cut';
  threshold?: number;
  baseYear?: number;
  cut?: number;
  /** A smaller cut that the same agreement set for an earlier year. */
  step?: { year: number; cut: number };
  /** The year the target falls due. Left out for a benchmark: a level with no date. */
  due?: number;
  /** The source's own words, when they are short enough to quote. */
  quote?: string;
  /** What a reader has to know before holding one country to it. */
  note?: string;
  /** What the figure counts, where the figure alone could be misread: 0% with two doses is not 0% vaccinated. */
  counts?: string;
  /** What the name stands for, when the name alone does not say it, and where the figure comes from when it is not WHO’s own. */
  means?: string;
  decimals: number;
}

const CHILD = 'https://doi.org/10.1016/S2214-109X(21)00515-5';
const HIV = 'https://www.who.int/docs/default-source/hq-hiv-hepatitis-and-stis-library/hiv-epi-fact-sheet-march-2025.pdf';
const WORLD = 'This goal was set for the world as a whole. We read each country against it.';

export const targets: Target[] = [
  { id: 'mmr', key: 'maternal_mortality', short: 'Maternal deaths', label: 'Maternal mortality', goal: 'No more than 140 deaths per 100,000 live births by 2030', source: 'Sustainable Development Goal 3.1', sourceUrl: 'https://www.who.int/news-room/fact-sheets/detail/maternal-mortality', kind: 'max', threshold: 140, due: 2030, decimals: 0,
    note: 'The goal for the world is below 70, with no country above twice the world average. Twice 70 is 140.' },
  { id: 'u5', key: 'under5_mortality', short: 'Under-five deaths', label: 'Under-five mortality', goal: 'No more than 25 deaths per 1,000 live births by 2030', source: 'Sustainable Development Goal 3.2', sourceUrl: CHILD, kind: 'max', threshold: 25, due: 2030, decimals: 0 },
  { id: 'nmr', key: 'neonatal_mortality', short: 'Newborn deaths', label: 'Newborn mortality', goal: 'No more than 12 deaths per 1,000 live births by 2030', source: 'Sustainable Development Goal 3.2', sourceUrl: CHILD, kind: 'max', threshold: 12, due: 2030, decimals: 0 },
  { id: 'mcv', key: 'mcv2', short: 'Measles vaccine, two doses', counts: 'with two doses', label: 'Measles vaccine, two doses', goal: 'At least 95% of children with two doses', source: 'WHO guidance on measles', sourceUrl: 'https://www.who.int/news/item/28-11-2025-measles-deaths-down-88--since-2000--but-cases-surge', kind: 'min', threshold: 95, decimals: 0,
    quote: 'at least 95% coverage with two measles vaccine doses is required to stop transmission and protect communities from outbreaks',
    note: 'We read it on the second dose, because a child who has had the second dose has had two.' },
  { id: 'dtp', key: 'dtp3', short: 'DTP3 vaccine', counts: 'with three doses', means: 'Three doses of the vaccine against diphtheria, tetanus and whooping cough.', label: 'DTP3 vaccine coverage', goal: 'At least 90% of children by 2030', source: 'Immunization Agenda 2030', sourceUrl: 'https://www.who.int/data/gho/indicator-metadata-registry/imr-details/7791', kind: 'min', threshold: 90, due: 2030, decimals: 0,
    quote: 'Global level: 90% coverage for all (DTP3, MCV2, PCV3, HPVc) by 2030', note: WORLD },
  { id: 'hbv', key: 'hepb_under5', short: 'Hepatitis B in children', label: 'Hepatitis B in children under 5', goal: 'No more than 0.1% of children by 2030', source: 'WHO goal for hepatitis B', sourceUrl: 'https://www.who.int/news-room/fact-sheets/detail/hepatitis-b', kind: 'max', threshold: 0.1, due: 2030, decimals: 1, note: `${ORIGIN.hepb_under5.says} ${WORLD}` },
  { id: 'art', key: 'art_coverage', short: 'HIV treatment', label: 'HIV treatment coverage', goal: 'At least 90% of all people living with HIV on treatment by 2025', source: 'WHO goals for HIV testing and treatment', sourceUrl: HIV, kind: 'min', threshold: 90, due: 2025, decimals: 0,
    note: 'One of three goals set for the world for 2025: 95% know that they have HIV, 90% are on treatment and 86% have the virus under control. We read each country against the second.' },
  { id: 'hiv', key: 'hiv_incidence', short: 'New HIV infections', label: 'New HIV infections', goal: '90% lower than in 2010 by 2030', source: 'United Nations goal to end AIDS as a public health threat', sourceUrl: HIV, kind: 'cut', baseYear: 2010, cut: 0.9, due: 2030, decimals: 2,
    quote: 'the targets are a 90% reduction of the number of people acquiring HIV',
    note: 'The goal was set for the world and counts people. We read each country against it, on the rate per 1,000 people, so that a growing population does not hide progress. The step for 2025 is a single number for the whole world, so it cannot be read for one country.' },
  { id: 'tbt', key: 'tb_treatment', short: 'TB treatment', label: 'Tuberculosis treatment coverage', goal: 'At least 90% of people who fall ill found and treated by 2027', source: 'United Nations meeting on tuberculosis, 2023', sourceUrl: 'https://www.who.int/news/item/22-09-2023-world-leaders-commit-to-new-targets-to-end-tb', kind: 'min', threshold: 90, due: 2027, decimals: 0,
    note: 'World leaders agreed this for the world. WHO “does not recommend that countries set specific targets for TB treatment coverage”, so take a country’s mark as a rough guide. How many people fell ill is an estimate, so the share can pass 100%.' },
  { id: 'tbi', key: 'tb_incidence', short: 'New TB cases', label: 'Tuberculosis incidence', goal: '80% lower than in 2015 by 2030', source: 'WHO End TB Strategy', sourceUrl: 'https://www.who.int/teams/global-programme-on-tuberculosis-and-lung-health/tb-reports/global-tuberculosis-report-2026/tb-disease-burden/1-1-tb-incidence', kind: 'cut', baseYear: 2015, cut: 0.8, step: { year: 2025, cut: 0.5 }, due: 2030, decimals: 0,
    also: { text: 'The 80% for 2030', url: 'https://www.who.int/data/gho/data/themes/topics/sdg-target-3_3-communicable-diseases' },
    note: 'The same strategy set a step on the way: 50% lower by 2025.' },
  { id: 'mal', key: 'malaria_incidence', short: 'Malaria', label: 'Malaria incidence', goal: '90% lower than in 2015 by 2030', source: 'WHO Global technical strategy for malaria', sourceUrl: 'https://www.who.int/docs/default-source/documents/global-technical-strategy-for-malaria-2016-2030.pdf', kind: 'cut', baseYear: 2015, cut: 0.9, step: { year: 2025, cut: 0.75 }, due: 2030, decimals: 0,
    note: 'Set for the world, with a step on the way: at least 75% lower by 2025. Countries can set other targets of their own.' },
  { id: 'ncd', key: 'ncd_premature', short: 'Early chronic-disease death', label: 'Early death from chronic disease', goal: 'One third lower than in 2015 by 2030', source: 'Sustainable Development Goal 3.4', sourceUrl: 'https://www.who.int/news/item/27-05-2021-world-health-assembly-approves-development-of-implementation-roadmap-for-achieving-sdg-target-on-noncommunicable-diseases', kind: 'cut', baseYear: 2015, cut: 1 / 3, due: 2030, decimals: 1 },
  { id: 'hwf', key: 'workforce', short: 'Health workers', means: 'Doctors, nurses and midwives together. This is our own sum of two WHO figures for the same year.', label: 'Doctors, nurses and midwives', goal: 'At least 44.5 per 10,000 people', source: 'WHO benchmark of 2016', sourceUrl: 'https://doi.org/10.1136/bmjgh-2021-008310', kind: 'min', threshold: 44.5, decimals: 1,
    note: 'A guide that WHO worked out in 2016. It has no date. Some sources count everyone who is registered, others only those who are working.' },
];
export const dated = targets.filter((t) => t.due != null);
export const benchmarks = targets.filter((t) => t.due == null);
/** How a target is written in an address: "measles-vaccine". */
export const slugOf = (t: Target): string => t.short.toLowerCase().replace(/,.*$/, '').replace(/ /g, '-');
/** What a target measures, where the name does not say it. The chance of an early death also says what it takes as given. */
export const meansOf = (t: Target): string => t.means ?? ({ ncd: `The chance that a person of 30 would die before 70 from heart disease, cancer, diabetes or lung disease. ${COUNTS.ncd_premature}` })[t.id] ?? '';
/** A name that fits over a narrow column. */
export const colOf = (t: Target): string => ({ mcv: 'Measles vaccine', hbv: 'Hepatitis B', ncd: 'Chronic disease' })[t.id] ?? t.short;

/** The target in as few words as it can be said: "Target: 140 or less", "Benchmark: 95% or more", "Target: 90% lower". */
export function aimText(t: Target): string {
  if (t.kind === 'cut') return `Target: ${t.cut === 1 / 3 ? 'one third' : `${Math.round(t.cut! * 100)}%`} lower`;
  return `${t.due ? 'Target' : 'Benchmark'}: ${withSign(t.key, t.threshold!.toLocaleString('en-GB', { maximumFractionDigits: 2 }))} or ${t.kind === 'max' ? 'less' : 'more'}`;
}

/** What stands behind the name of a target in a narrow row, so that nobody reads 85 as 85 deaths. */
const COUNTED: Record<string, string> = { mmr: 'per 100,000 births', u5: 'per 1,000 births', nmr: 'per 1,000 births', hwf: 'per 10,000 people' };
/** The figure for a closed line on a phone: "85 per 1,000 births in 2023". A share says what it is with its own sign. */
export const lineOf = (t: Target, r: Reading): string => (COUNTED[t.id] && r.value != null ? r.brief.replace(/ in (\d{4})$/, ` ${COUNTED[t.id]} in $1`) : r.brief);
/** One country and one target in a row of the printed brief: "Maternal deaths", "per 100,000 births", "85", "in 2023", "140 or less". */
export function rowOf(t: Target, r: Reading): { name: string; per: string; now: string; when: string; goal: string } {
  // The first year of a cut stands behind the name, so it is not said again: "65% lower than in 2010" is "65% lower".
  const said = (r.status === 'none' && t.kind === 'cut') || r.label.startsWith('No second dose') ? r.label : r.brief.replace(/ (?:than|as) in \d{4}$/, '');
  const [, now, when] = /^(.*?)(?: (in \d{4}))?$/.exec(said)!;
  return { name: t.short, per: t.baseYear ? `since ${t.baseYear}` : t.id === 'hwf' ? 'per 10,000, our own sum' : COUNTED[t.id] ?? '', now: now === 'About the same' ? 'No change' : now.replace(' to compare', ''), when: when ?? '', goal: aimText(t).replace(/^\w+: /, '').replace('one third', 'a third') };
}

export type Status = 'met' | 'near' | 'far' | 'none';
export interface Reading {
  /** 'none' means not rated, for the reason in `label`. It never counts as rated, met or missed. */
  status: Status;
  /** The status in words. More exact than statusLabel: "Too close to call", "No malaria", "Behind the 2025 step". */
  label: string;
  value?: number;
  year?: number;
  /** WHO's range for the figure. */
  lo?: number | null;
  hi?: number | null;
  /** The figure in the first year of a cut. */
  base?: number;
  /** The figure the country has to reach. */
  need?: number;
  /** The share by which the figure has fallen since the first year: 0.31 is 31% lower, -0.12 is 12% higher. */
  fall?: number;
  /** The figure and the target, in words. */
  note: string;
  /** How the status follows from them. */
  why: string;
  /** The figure alone, for small spaces: "346 in 2023", "31% lower than in 2015". */
  brief: string;
  /** WHO's range leaves the answer open. */
  tooClose?: boolean;
  /** The figure is too old to say anything about today. */
  old?: boolean;
  /** WHO gives only a limit, such as "<0.1", and the limit does not settle it. */
  limit?: boolean;
}

export const statusLabel: Record<Status, string> = { met: 'Target met', near: 'Close', far: 'Far from target', none: 'Not rated' };
export const statusMark: Record<Status, string> = { met: '●', near: '◐', far: '○', none: '·' };

/** How a reading is drawn. "Too close to call" counts as close, and gets a mark of its own, because it says something else. */
export type Kind = 'met' | 'near' | 'open' | 'far' | 'none';
export const kinds: Kind[] = ['met', 'near', 'open', 'far', 'none'];
export const kindOf = (r: Reading): Kind => (r.status === 'near' && r.tooClose ? 'open' : r.status);
export const kindLabel: Record<Kind, string> = { met: 'Target met', near: 'Close', open: 'Too close to call', far: 'Far from target', none: 'Not rated' };
export const kindMark: Record<Kind, string> = { met: '●', near: '◐', open: '?', far: '○', none: '·' };

/** A figure is not rated when it is more than this many years older than the newest one for its measure. */
export const MAX_AGE = 3;
/** The share of a limit, or of a minimum, that counts as close. Our own choice. */
export const NEAR = { max: 1.5, min: 0.9, cut: 0.9 };

/** What "Close" means for one target, for the key beside its marks: "up to 210", "81% or more", "at least 50% lower, the step set for 2025". */
export function closeMeans(t: Target): string {
  const x = (v: number) => withSign(t.key, v.toLocaleString('en-GB', { maximumFractionDigits: 2 }));
  if (t.kind === 'max') return `up to ${x(t.threshold! * NEAR.max)}`;
  // Rounded up to the digits that the figures are shown with: 40.05 health workers is read as 40.1.
  const digits = withSign(t.key, '1') === '1%' ? 1 : 10;
  if (t.kind === 'min') return `${x(Math.ceil(t.threshold! * NEAR.min * digits - 1e-9) / digits)} or more`;
  return t.step ? `at least ${pct(t.step.cut)} lower, the step set for ${t.step.year}` : `at least ${pct(t.cut! * NEAR.cut)} lower`;
}

type Dated = Figure & { year: number };
export interface Facts {
  now?: Dated;
  /** The figure for the first year of a cut. */
  first?: Dated;
  /** The newest year that any country has for this measure. */
  newest: number;
  /** The level of WHO's range: 80, 90 or 95. */
  level: number;
  /** Every figure is 0: from the first year of a cut to the latest, or in the whole series. */
  allZero?: boolean;
}

type Lines = Record<string, [number, number][]>;
/**
 * Doctors, nurses and midwives together. WHO gives two figures and no total, so the total is ours. It is made for the newest
 * year that has both. The newest figure for doctors and the newest for nurses can be from two different years (for Liberia, in
 * December 2026, 2022 and 2024), and their sum would be the figure of no year at all.
 */
export function workforceOf(iso: string, doctors: Lines, nurses: Lines): Facts {
  const both = (id: string): Dated | undefined => {
    const other = new Map(nurses[id]);
    const [year, value] = (doctors[id] ?? []).filter(([y]) => other.has(y)).at(-1) ?? [];
    return year == null ? undefined : { year, value: Number((value! + other.get(year)!).toPrecision(12)) };
  };
  return { now: both(iso), newest: Math.max(0, ...Object.keys(doctors).map((id) => both(id)?.year ?? 0)), level: 95 };
}

const pct = (share: number) => `${Math.round(Math.abs(share) * 100)}%`;
/** "31% lower than in 2015", "12% higher than in 2015", "2.4 times as high as in 2015". */
export function changeText(first: number, now: number, year: number): string {
  const fall = (first - now) / first;
  if (now / first >= 2) return `${(now / first).toLocaleString('en-GB', { maximumFractionDigits: now / first < 10 ? 1 : 0 })} times as high as in ${year}`;
  if (Math.round(Math.abs(fall) * 100) === 0) return `about the same as in ${year}`;
  return `${pct(fall)} ${fall > 0 ? 'lower' : 'higher'} than in ${year}`;
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The decimals a figure needs so that it does not read as a line it has just missed. Where "close" ends at 18, 18.07 is "18.1" and not "18". */
export function digitsFor(t: Target, v: number): number {
  const lines = t.kind === 'max' ? [t.threshold!, t.threshold! * NEAR.max] : t.kind === 'min' ? [t.threshold!] : [];
  const missed = (l: number) => (t.kind === 'max' ? v > l : v < l) && exactText(v, t.decimals) === exactText(l, t.decimals);
  return t.decimals + Number(lines.some(missed));
}

/** One country read against one target. */
export function judge(t: Target, f: Facts, seed = 1): Reading {
  const { now, first, newest, level } = f;
  const digits = now ? digitsFor(t, now.value) : t.decimals;
  // The line itself is a round number, and keeps the decimals it was set with.
  const x = (v: number) => exactText(v, v === now?.value ? digits : t.decimals);
  const signed = (v: number) => signedText(t.key, v, v === now?.value ? digits : t.decimals);
  const measured = (v: number) => measuredText(t.key, v, v === now?.value ? digits : t.decimals);
  const by = t.due ? ` by ${t.due}` : '';
  const none = (label: string, note: string, brief: string, more: Partial<Reading> = {}): Reading => ({ status: 'none', label, note, why: 'Not rated.', brief, value: now?.value, year: now?.year, lo: now?.lo, hi: now?.hi, ...more });
  if (!now) return none('No figure', t.key === 'malaria_incidence' ? 'WHO publishes no estimate. For malaria this usually means that it is not passed on in the country.' : t.key === 'workforce' ? 'WHO gives no year that has both figures, one for doctors and one for nurses and midwives.' : 'WHO publishes no figure for this country.', 'No figure');
  const said = cap(`${measured(now.value)}${t.counts ? ` ${t.counts}` : ''} in ${now.year}`);
  const inShort = cap(`${signed(now.value)} in ${now.year}`);
  if (newest - now.year > MAX_AGE) return none('Old figure', `${said}. That is too old to say whether the target is met today.`, inShort, { old: true });
  // What WHO says when a figure is too small, or too close to 100%, to be given: "under 0.1", "over 98%".
  const edge = limitOf(now.value);
  const only = (note: string, more: Partial<Reading> = {}) => none('Only a limit is known', `${note}. That is too rough to say how far there is to go.`, inShort, { limit: true, ...more });
  const range = now.lo != null && now.hi != null ? `WHO’s range, ${sayLimit(now.lo, withSign(t.key, x(now.lo)))} to ${sayLimit(now.hi, withSign(t.key, x(now.hi)))}, leaves more than 1 chance in 10 that the answer is the other way round.${t.key === 'tb_treatment' && now.hi > 100 ? ' Above 100% means that more people were treated than WHO thinks fell ill.' : ''}` : '';

  if (t.kind !== 'cut') {
    const line = t.threshold!;
    const what = t.due ? 'the target' : 'the benchmark';
    const max = t.kind === 'max';
    const met = max ? reaches(line, now.value) : reaches(now.value, line);
    const near = max ? reaches(line * NEAR.max, now.value) : reaches(now.value, line * NEAR.min);
    if (edge && !(met && (edge === 'over') === !max)) return only(said);
    const doubt = tooClose(now, line, level);
    const base = { value: now.value, year: now.year, lo: now.lo, hi: now.hi, need: line, brief: inShort, note: `${said}. ${t.due ? 'Target' : 'Benchmark'}: ${withSign(t.key, x(line))} or ${max ? 'less' : 'more'}${by}.` };
    // WHO gives 0% in every year for a country that has not added the second dose to its programme (see `targets` in methods.ts). The zeros are all we hold, so the words say no more than they do.
    if (t.key === 'mcv2' && f.allZero) return { ...base, status: 'far', label: 'No second dose yet', why: 'WHO gives 0% in every year, so the second dose does not seem to be offered there yet.' };
    if (doubt) return { ...base, status: 'near', label: 'Too close to call', why: range, tooClose: true };
    if (met) return { ...base, status: 'met', label: statusLabel.met, why: `At or ${max ? 'below' : 'above'} ${what}.` };
    if (near) return { ...base, status: 'near', label: statusLabel.near, why: max ? `Above ${what}, by no more than half of it.` : `Below ${what}, but at nine tenths of it or more.` };
    return { ...base, status: 'far', label: statusLabel.far, why: max ? `More than one and a half times ${what}.` : `Less than nine tenths of ${what}.` };
  }

  const cut = t.cut!, from = t.baseYear!;
  const goal = `Target: ${t.cut! === 1 / 3 ? 'one third' : `${Math.round(cut * 100)}%`} lower${by}.`;
  if (f.allZero) return none(t.key === 'malaria_incidence' ? 'No malaria' : 'None to cut', `WHO’s figure is 0 in every year from ${from} to ${now.year}. There is nothing to cut.`, `0 in ${from} and 0 in ${now.year}`, { base: 0, need: 0 });
  if (!first) return none('No first figure', `${said}. There is no figure for ${from} to compare it with.`, `No figure for ${from}`);
  const both = cap(`${signed(first.value)} in ${from} and ${measured(now.value)} in ${now.year}`);
  const fall = fallOf(first.value, now.value);
  const start = limitOf(first.value);
  // From "under 0.1" to a plain 0.1 or more: nobody knows by how much it rose, but it has not fallen.
  if (start === 'under' && !edge && now.value >= first.value) return { status: 'far', label: statusLabel.far, why: 'Nothing has been cut yet.', value: now.value, year: now.year, lo: now.lo, hi: now.hi, base: first.value, brief: `Not lower than in ${from}`, note: `Not lower than in ${from}: from ${signed(first.value)} to ${measured(now.value)} in ${now.year}. ${goal}` };
  if (start || (edge && !reaches(fall, cut))) return only(both, { base: first.value });
  if (first.value === 0 || Number(first.value.toFixed(t.decimals)) === 0) return none('Too few cases to compare', `${both}. The number at the start is so small that a percentage would mislead.`, inShort, { base: first.value });
  const change = edge ? `at least ${pct(fall)} lower than in ${from}` : changeText(first.value, now.value, from);
  const [a, b] = [signed(first.value), signed(now.value)];
  // The unit is said once, after the second number. A percentage needs its sign on both.
  const last = withSign(t.key, '1') === '1' ? measured(now.value) : b;
  const path = a === b ? `${last} in ${now.year}` : `from ${a} to ${last} in ${now.year}`;
  const base = { value: now.value, year: now.year, lo: now.lo, hi: now.hi, base: first.value, need: first.value * (1 - cut), fall, brief: cap(change), note: `${cap(change)}: ${path}. ${goal}` };
  const open = (what: string, label = 'Too close to call'): Reading => ({ ...base, status: 'near', label, tooClose: true, why: `WHO’s ranges for ${from} and ${now.year} leave more than 1 chance in 10 that ${what}.` });
  const met = reaches(fall, cut);
  if (!edge && cutInDoubt(first, now, cut, level, seed)) return open(met ? 'the cut is not complete' : 'the whole cut has been made');
  if (met) return { ...base, status: 'met', label: statusLabel.met, why: 'The whole cut has been made.' };
  if (t.step) {
    const step = `${Math.round(t.step.cut * 100)}% lower`;
    const made = reaches(fall, t.step.cut);
    if (!edge && cutInDoubt(first, now, t.step.cut, level, seed)) return open(`the ${t.step.year} step (${step}) was ${made ? 'missed' : 'reached'}`, `${t.step.year} step: too close to call`);
    return made
      ? { ...base, status: 'near', label: `Past the ${t.step.year} step`, why: `The step set for ${t.step.year}, ${step}, has been made.` }
      : { ...base, status: 'far', label: `Behind the ${t.step.year} step`, why: `The step set for ${t.step.year} was ${step}.` };
  }
  return reaches(fall, cut * NEAR.cut)
    ? { ...base, status: 'near', label: statusLabel.near, why: 'Nine tenths of the cut or more has been made.' }
    : { ...base, status: 'far', label: statusLabel.far, why: fall > 0.005 ? 'Less than nine tenths of the cut has been made.' : 'Nothing has been cut yet.' };
}

/** A reading as places on a line that runs from 0 to `max`, all of them shares of its length. */
export interface Strip {
  now: number;
  lo?: number;
  hi?: number;
  /** The target or the benchmark. */
  line: number;
  /** The figure in the first year of a cut. */
  start?: number;
  /** The side of the line on which the target is met. */
  good: 'below' | 'above';
  max: number;
}
/** Nothing to draw when there is no figure, no line to hold it against, or nothing to cut. */
export function stripOf(t: Target, r: Reading): Strip | null {
  if (r.value == null || !r.need) return null;
  const all = [r.value, r.hi ?? 0, r.need, r.base ?? 0];
  // A percentage runs to 100 when it is a share of people reached. Everything else runs to a little past its largest value.
  const max = t.kind === 'min' && withSign(t.key, '1') === '1%' ? 100 : Math.max(...all) * 1.04;
  const at = (v: number) => Math.min(1, Math.max(0, v / max));
  return { now: at(r.value), ...(r.lo != null && r.hi != null ? { lo: at(r.lo), hi: at(r.hi) } : {}), line: at(r.need), ...(r.base != null ? { start: at(r.base) } : {}), good: t.kind === 'min' ? 'above' : 'below', max };
}
