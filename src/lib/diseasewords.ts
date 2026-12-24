/**
 * The sentences on the disease pages.
 *
 * Each measure has its own way of saying one figure, so that a reader who does not read charts still
 * learns what the number means. Everything else (ties, countries without a figure, what changed) follows
 * one set of rules. No data and no page code in here: tests/diseasewords.test.mjs checks the rules, and
 * that every measure on a disease page has its own words.
 */
import { alike, asPrinted, exact, inText, percent } from './chartwords.ts';
import { rateText } from './percapita.ts';
import { capital, inWords, theName } from './format.ts';
import { limitOf } from './atmost.ts';

/**
 * One figure in words. `{v}` is the figure, with its percent sign where it has one, and `{year}` the year.
 * Without `{year}` the year is added at the end. A figure that WHO adjusts for age (adjusted.ts) says so in its sentence: it is
 * not a plain share of people.
 */
const FIGURE: Record<string, string> = {
  malaria_incidence: 'there were {v} cases of malaria for every 1,000 people at risk',
  tb_incidence: '{v} people in every 100,000 fell ill with TB',
  tb_deaths: 'TB killed {v} people in every 100,000 in {year}, not counting people with HIV',
  tb_treatment: '{v} of the people who fell ill with TB were found and treated',
  hiv_prevalence: '{v} of adults aged 15 to 49 were living with HIV',
  hiv_incidence: 'there were {v} new HIV infections for every 1,000 people without HIV',
  art_coverage: '{v} of people living with HIV were on treatment',
  hepb_under5: '{v} of children under 5 were infected with hepatitis B',
  hepb3: '{v} of one-year-olds had received three doses of hepatitis B vaccine',
  wash_mortality: 'unsafe water, sanitation and hygiene killed {v} people in every 100,000',
  water_basic: '{v} of people had basic drinking water',
  sanitation_basic: '{v} of people had basic sanitation',
  mcv1: '{v} of one-year-olds had received a first dose of measles vaccine',
  dtp3: '{v} of one-year-olds had received three doses of the vaccine against diphtheria, tetanus and whooping cough',
  ncd_premature: 'a 30-year-old in {year} had a {v} chance of dying before 70 from heart disease, cancer, diabetes or lung disease',
  hypertension: 'the rate of high blood pressure in adults aged 30 to 79, adjusted for age, was {v}',
  hypertension_diagnosed: 'among adults with high blood pressure, {v} had a diagnosis in {year}, adjusted for age',
  hypertension_controlled: 'among adults with high blood pressure, {v} had it under control in {year}, adjusted for age',
  diabetes: 'the rate of diabetes in adults, adjusted for age, was {v}',
  obesity: 'the rate of obesity in adults, adjusted for age, was {v}',
  suicide: '{v} people in every 100,000 died by suicide',
  alcohol: 'adults drank {v} litres of pure alcohol each in {year}, as a three-year average',
  air_pollution_deaths: 'the death rate from air pollution, adjusted for age, was {v} for every 100,000 people',
  tobacco: 'the rate of tobacco use in people aged 15 and over, adjusted for age, was {v}',
  road_deaths: 'road crashes killed {v} people in every 100,000',
  maternal_mortality: '{v} women died of pregnancy or childbirth for every 100,000 live births',
  anaemia_women: '{v} of women aged 15 to 49 had anaemia',
  under5_mortality: '{v} of every 1,000 children born alive died before the age of five',
  neonatal_mortality: '{v} of every 1,000 babies born alive died in their first 28 days',
  stunting: '{v} of children under 5 were too short for their age',
  life_expectancy: 'a baby born in {year} could expect to live {v} years',
  healthy_life_expectancy: 'a baby born in {year} could expect to live {v} years in good health',
  uhc_index: 'the index of essential health services stood at {v} out of 100',
  doctors: 'there were {v} doctors for every 10,000 people',
  nurses: 'there were {v} nurses and midwives for every 10,000 people',
  health_spending: 'spending on health came to {v} of the economy',
  out_of_pocket: 'households paid {v} of all health spending from their own pockets',
};
/**
 * Counts, for Africa as a whole. `{n}` is the number, `{k}` how many countries have a figure, for a measure where
 * a country without one has the disease too. `of` is what is counted, for "of these cases".
 */
const COUNT: Record<string, { say: string; of: string }> = {
  malaria_deaths: { say: 'Malaria killed {n} people in Africa', of: 'deaths' },
  hiv_deaths: { say: 'Illness caused by HIV killed {n} people in the {k} African countries with a figure', of: 'deaths' },
  ntd_interventions: { say: '{n} people in Africa needed treatment for at least one neglected tropical disease', of: 'people needing treatment' },
  leprosy_cases: { say: 'African countries reported {n} new cases of leprosy', of: 'cases' },
  sleeping_sickness: { say: 'African countries reported {n} new cases of the gambiense form of sleeping sickness', of: 'cases' },
  measles_cases: { say: 'African countries reported {n} cases of measles', of: 'cases' },
  rubella_cases: { say: 'African countries reported {n} cases of rubella', of: 'cases' },
  diphtheria_cases: { say: 'African countries reported {n} cases of diphtheria', of: 'cases' },
  neonatal_tetanus_cases: { say: 'African countries reported {n} cases of tetanus in newborn babies', of: 'cases' },
  yellow_fever_cases: { say: 'African countries reported {n} cases of yellow fever', of: 'cases' },
};
/** For the test: has this measure words of its own? */
export const hasWords = (key: string): boolean => key in FIGURE || key in COUNT;
/** What a count counts: "cases", "deaths" or "people needing treatment". */
export const counted = (key: string): string => COUNT[key]?.of ?? 'cases';

export const list = (xs: string[]): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
/** "579,000", "529 million": three figures are enough for an estimate. Reported numbers are written in full up to a million. */
export const bigSay = (n: number, estimate = false): string => inText(estimate && n >= 1000 ? Number(n.toPrecision(3)) : Math.round(n));

/** What a figure is measured in, as far as words need it. */
export interface Unit { decimals: number; unit: string }
export const isPercent = (u: Unit): boolean => u.unit.startsWith('%');
/** A figure as it stands in a sentence: "1.3%", "under 0.1%", "192". */
export const figure = (v: number, u: Unit): string => `${exact(v, u.decimals)}${isPercent(u) ? '%' : ''}`;

/** The name of a measure with its unit, without the same word twice: "Road traffic deaths per 100,000 people". */
export function named(label: string, unit: string): string {
  const word = /^(deaths|cases) per /.exec(unit)?.[1];
  if (word && label.toLowerCase().endsWith(word)) return `${label}${unit.slice(word.length)}`;
  return `${label}, ${word && new RegExp(`\\b${word}\\b`, 'i').test(label) ? unit.slice(word.length + 1) : unit}`;
}

/** The unit for the heading of a column, which stands alone: "% of GDP", where "%" would leave the reader to guess. A very long one keeps its short form. */
export const columnUnit = (full: string, short: string): string => {
  const first = full.replace(/, .*$/, '');
  return full.startsWith('%') && first.length <= 36 ? first : short;
};

/** The name of a count with its unit, without the same word twice: "HIV-related deaths, estimated". */
export function countName(label: string, unit: string): string {
  const word = unit.split(' ').at(-1)!;
  const rest = new RegExp(`\\b${word}\\b`, 'i').test(label) ? unit.slice(0, -word.length).trim() : unit;
  return rest ? `${label}, ${rest}` : label;
}

/** The first and the last year of one line, when they may be compared. */
export interface Move { from: number; was: number; now: number }
/** "down from 2.1% in 2000", "up from 53.1 in 2000", "about the same as in 2000 (37.7%)". One rule with the sentence under the chart. */
export function moved(m: Move, u: Unit): string {
  const was = figure(m.was, u);
  if (was === figure(m.now, u)) return `the same as in ${m.from}`;
  if (alike(m.was, m.now, u.decimals)) return `about the same as in ${m.from} (${was})`;
  return `${m.now < m.was ? 'down' : 'up'} from ${was} in ${m.from}`;
}

/** "In the middle African country, 1.3% of adults aged 15 to 49 were living with HIV in 2025, down from 2.1% in 2000." */
export function sayMiddle(key: string, label: string, u: Unit, year: number, v: number, move: Move | null): string {
  const own = FIGURE[key];
  const text = own ? own.replace('{v}', figure(v, u)).replace('{year}', String(year)) : `the figure for ${label} was ${figure(v, u)}${isPercent(u) ? '' : ` ${u.unit}`}`;
  const first = `In the middle African country, ${text}${own?.includes('{year}') ? '' : ` in ${year}`}`;
  if (!move) return `${first}.`;
  const change = moved(move, u);
  // A long sentence is told in two.
  if (`${first} ${change}`.split(' ').length <= 25) return `${first}, ${change}.`;
  return `${first}. ${/same/.test(change) ? `That is ${change}` : `In ${move.from} it was ${figure(move.was, u)}`}.`;
}

/** Africa taken together, for a count. `was` only for estimates: reported numbers jump from year to year, and so does the list of countries that report. */
export interface Total { year: number; n: number; rate: number | null; countries: number; was?: { year: number; n: number; rate: number | null } | null }
export function sayTotal(key: string, label: string, estimate: boolean, t: Total): string {
  const n = `${estimate ? 'about ' : ''}${bigSay(t.n, estimate)}`;
  const say = COUNT[key]?.say ?? `${label}: {n}`;
  // From 1 in 100 people up, "35 in every 100" says more than "34,984 for every 100,000".
  const rate = (r: number | null) => (r == null ? '' : r >= 1000 ? `, which is ${Math.round(r / 1000)} in every 100 people` : `, which is ${rateText(r)} for every 100,000 people`);
  const first = `${capital(say.replace('{n}', n).replace('{k}', String(t.countries)))} in ${t.year}${rate(t.rate)}.`;
  if (!t.was) return first;
  return `${first} In ${t.was.year} it was about ${bigSay(t.was.n, true)}${t.was.rate == null ? '' : `, or ${rateText(t.was.rate)} for every 100,000`}.`;
}

export interface Place {
  name: string;
  value: number;
  /** WHO gives only an upper limit here: the true figure is somewhere below `value` (see atmost.ts). */
  under?: boolean;
  /** The same where `say` writes the limit itself, as in "under 0.1". */
  said?: boolean;
  /** Why the figure cannot simply be set beside the others: "Smoking only" (projected.ts). */
  apart?: string;
}
/** A figure as it is printed: "under 100" where only a limit is known. */
export const printed = (p: Pick<Place, 'value' | 'under'>, say: (v: number) => string): string => `${p.under ? 'under ' : ''}${say(p.value)}`;
/** Everyone who shares an end of the list, judged by what is printed: two countries that both read 0.1% are level. An upper limit is never the highest. */
export function ends(items: Place[], say: (v: number) => string): { high: Place[]; low: Place[] } {
  const s = items.slice().sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
  const text = (x: Place) => printed(x, say);
  const top = s.find((x) => !x.under) ?? s[0];
  return top ? { high: s.filter((x) => text(x) === text(top)), low: s.filter((x) => text(x) === text(s.at(-1)!)) } : { high: [], low: [] };
}
/**
 * The countries with only an upper limit, when they hide who is lowest: a country at "under 500" can lie below one at "under 100".
 * Empty when the lowest is known, also when all of them share the smallest limit.
 */
export function hiding(items: Place[], say: (v: number) => string): Place[] {
  const { low } = ends(items, say);
  const limited = items.filter((x) => x.under || x.said);
  return limited.some((x) => !low.includes(x)) ? limited : [];
}
const names = (xs: Place[]) => list(xs.map((x) => theName(x.name)));
const many = (n: number) => (n <= 12 ? inWords(n) : String(n));
const at = (xs: Place[]) => `in ${xs.length <= 3 ? names(xs) : `${many(xs.length)} countries`}`;
/**
 * "The highest is 353 cases per 1,000 people at risk, in Burkina Faso, and the lowest is 0, in Algeria, Egypt and Morocco."
 * `open`: an example of a limit and the word for the figure, for when nobody can say who is lowest.
 */
export function sayEnds(items: Place[], say: (v: number) => string, unit = '', open?: { such: string; what: string }): string {
  if (!items.length) return '';
  const { high, low } = ends(items, say);
  const first = `${printed(high[0], say)}${unit && ` ${unit}`}`;
  if (high.length === items.length) return `Every country has the same figure, ${first}.`;
  const limited = hiding(items, say);
  if (!limited.length) return `The highest is ${first}, ${at(high)}, and the lowest is ${printed(low[0], say)}, ${at(low)}.`;
  const such = open?.such ?? printed(limited.reduce((a, b) => (b.value > a.value ? b : a)), say);
  return `The highest is ${first}, ${at(high)}. For ${many(limited.length)} ${limited.length === 1 ? 'country' : 'countries'} WHO gives only an upper limit, such as “${such}”, so the lowest ${open?.what ?? 'figure'} is not known.`;
}
/** Who has no figure: by name when there are few. */
export function sayMissing(missing: string[], all: number, year: number): string {
  if (!missing.length) return `All ${all} countries have a figure for ${year}.`;
  if (missing.length <= 6) return `${capital(list(missing.map(theName)))} ${missing.length === 1 ? 'has' : 'have'} no figure for ${year}.`;
  return `${missing.length} of ${all} countries have no figure for ${year}.`;
}
/** "2000 to 2003, 2005, 2023 and 2024". */
export function yearRuns(years: number[]): string {
  const runs: number[][] = [];
  for (const y of years) (runs.at(-1)?.at(-1) === y - 1 ? runs.at(-1)! : (runs.push([]), runs.at(-1)!)).push(y);
  return list(runs.flatMap((r) => (r.length > 2 ? [`${r[0]} to ${r.at(-1)}`] : r.map(String))));
}
/** Why the line for Africa has no point in some years, although some countries have a figure then. */
export const sayLeftOut = (years: number[]): string => (years.length ? `The line for Africa leaves out ${yearRuns(years)}. Too few countries have a figure for ${years.length === 1 ? 'that year' : 'those years'}.` : '');
/** The page takes the last year that most countries have. Some have a newer figure, and nobody should have to guess that. */
export const sayNewer = (n: number, year: number): string => (n ? `${n === 1 ? 'One country has' : `${capital(n < 10 ? inWords(n) : String(n))} countries have`} a newer figure than ${year}. It is on the country’s own page, and in the line over time when you choose the country.` : '');

/**
 * "In the ten years before, the number of cases in a year was between 29,104 (2021) and 333,021 (2019)." A total needs most
 * countries. `left`: the years of those ten that have too few, because the total of 2021 may well be the lowest of all.
 */
export const saySwing = (lo: [number, number], hi: [number, number], of: string, left: number[] = []): string =>
  `In the ten years before, the number of ${of} in a year was between ${bigSay(lo[1])} (${lo[0]}) and ${bigSay(hi[1])} (${hi[0]}).${left.length ? ` That leaves out ${yearRuns(left)}, when too few countries have a figure.` : ''}`;

/**
 * A change between two figures as people say it: points for a percentage, a percentage for everything else.
 * Points are the difference between the two figures as they are printed, so a reader who subtracts gets the same answer.
 */
export function change(was: number, now: number, u: Unit): string {
  const signed = (d: number, end: string) => {
    const size = Math.abs(d);
    const n = exact(size, size < 10 ? 1 : 0);
    return size < 0.05 ? 'No change' : `${d > 0 ? '+' : '−'}${n}${end === ' points' && n === '1' ? ' point' : end}`;
  };
  if (isPercent(u)) return signed(asPrinted(now, u.decimals) - asPrinted(was, u.decimals), ' points');
  return was ? signed(((now - was) / was) * 100, '%') : '';
}

/**
 * The reader's own country beside the others, without a judgement: "Zambia: 38.5 deaths per 100,000 people in 2025.
 * 20 of the 49 countries with a figure have a higher one." `apart`: why WHO's figure for this country stands apart, such as
 * its own warning. Whether a figure is only a limit is asked of the figure, and never of our words for it.
 */
export function sayOwn(own: { value: number; text: string } | null, unit: string, year: number, others: number[], apart = ''): string {
  if (!own) return `no figure for ${year}.`;
  const first = `${unit === '%' ? percent(own.text) : `${own.text} ${unit}`} in ${year}.`;
  if (apart) return `${first} ${apart} So it gets no place among the others.`;
  // "Under 500" can lie above another country's 120, and above its "under 200". "Under 0.1" is below every figure of 0.1 or more.
  const mine = limitOf(own.value), hidden = others.some((v) => (limitOf(v) ? v !== own.value : v < own.value));
  if (mine === 'under' && hidden) return `${first} WHO gives only an upper limit, so its place among the other countries is not known.`;
  const all = others.length + 1;
  const more = others.filter((v) => v > own.value).length;
  if (!more) return `${first} No other country has a higher figure.`;
  if (more === others.length) return `${first} Every other country with a figure has a higher one.`;
  return `${first} ${more} of the ${all} countries with a figure ${more === 1 ? 'has' : 'have'} a higher one.`;
}
