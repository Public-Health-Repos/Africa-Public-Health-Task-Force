/**
 * What the country atlas says about survey results: the sentence under the map, the words in the list, and the
 * names of provinces, counties and districts.
 *
 * Every sentence is worked out from the same result as the map and the bars (survey.ts), so they cannot disagree.
 * No data and no page code in here. Tested in tests/surveywords.test.mjs.
 */
import { exact } from './chartwords.ts';
import { capital, inWords, listed, ordinal } from './format.ts';
import { FALSE_ALARMS, OLDEST, SEASONAL, TEN_YEARS, byChance, closeTo, commonKind, goodEnd, placeOf, placeSpan, ranked, told, type Fieldwork, type Found, type Nation, type Region, type Result, type Told, type Why } from './survey.ts';

export interface Measure { key: string; label: string; unit: string; dir: string; decimals: number; group?: string }

// ------------------------------------------------------------------ Provinces, counties, districts

/** Where the map file has the word for an older division, or none: Cameroon has had regions since 2008, not provinces. */
const TODAY: Record<string, string> = { CMR: 'Region', NER: 'Region', COG: 'Department', ETH: 'Region', TCD: 'Province', COM: 'Island' };
/** What one area is called: "Province", "County". A label that is not a word, or two words in one, becomes "Area". */
export function kindOf(iso: string, type: string | undefined): string {
  const t = TODAY[iso] ?? type ?? 'Area';
  return /^\p{Lu}[\p{L} -]+$/u.test(t) ? t : 'Area';
}
/** The word over the list of a country's areas: the kind that most of them are. */
export const mainKind = (iso: string, types: string[]): string => commonKind(types.map((t) => kindOf(iso, t))) ?? 'Area';

export interface Kind { one: string; many: string; note?: string }
/** "Counties", "Provinces". */
export const many = (s: string): string => (/[^aeiou]y$/.test(s) ? `${s.slice(0, -1)}ies` : `${s}s`);
/**
 * What to call the regions of a survey when they are counted. `types` has one entry for each region, null when the
 * region is not on our map. Two countries have a capital that is not one of their states or provinces, so a plain
 * "37 states" would be wrong there.
 */
export function kindWords(iso: string, types: (string | null)[]): Kind {
  if (!types.length || types.some((t) => t == null)) return { one: 'survey region', many: 'survey regions' };
  if (iso === 'NGA' && types.length === 37) return { one: 'area', many: 'areas', note: '36 states and the Federal Capital Territory' };
  if (iso === 'RWA' && types.length === 5) return { one: 'area', many: 'areas', note: 'four provinces and the City of Kigali' };
  const kinds = [...new Set(types.map((t) => kindOf(iso, t!)))];
  // Harare and Bulawayo are cities with the rank of a province.
  const kind = iso === 'ZWE' ? 'Province' : kinds.length === 1 && iso !== 'ETH' ? kinds[0] : 'Area';
  const one = kind.toLowerCase();
  return { one, many: many(one) };
}
/** One area of the map has the name of a landscape instead of its region. */
const ON_THE_MAP: Record<string, string> = { Wassoulou: 'Sikasso' };
export const areaName = (name: string): string => ON_THE_MAP[name] ?? name;
/**
 * The name of a region that is not on our map. The survey file marks some names for its own use, "Brazzaville 2009" or
 * "Volta (pre 2022)", which would confuse a reader.
 */
export function regionName(raw: string): string {
  return raw
    .replace(/ \(AIS\/MIS\)$/, '')
    .replace(/\(pre (\d{4})\)/, '(before $1)')
    .replace(/ (19|20)\d\d$/, '')
    .replace(/^Antananarivo capital$/, 'Antananarivo')
    .replace(/ excluding capital$/, ' without the capital')
    .replace(/ sans /, ' without ')
    .replace(/ et /, ' and ')
    .replace(/\bexcluding\b/, 'without')
    .replace(' Governorates', ' governorates')
    .replace(/\s+/g, ' ');
}
/**
 * A region in a sentence, after "in". "Northern" alone is hard to read there, "Northern Province" is not. Kenya's
 * malaria surveys report by zone, "Lake endemic".
 */
export function inPlace(name: string, kind?: string | null): string {
  if (/(endemic|epidemic|seasonal|risk)$/.test(name)) return `the ${name.toLowerCase()} zone`;
  if (/^(Urban|Frontier) governorates/i.test(name)) return `the ${name[0].toLowerCase()}${name.slice(1)}`;
  const compass = /^(north|south|east|west|cent|upper|lower|middle|far |nord|sud|est$|ouest|haut|bas|plateau)/i.test(name);
  return compass && kind && /^(Province|Region|District|County|State|Department|Governorate)$/.test(kind) && !/(province|region|district|county|state|city|area|urban|rural)$/i.test(name) ? `${name} ${kind}` : name;
}

// ------------------------------------------------------------------ Figures

/** "65.8%", or "96" where the unit is not a share. */
export const fig = (m: Measure, v: number): string => `${exact(v, m.decimals)}${m.unit.startsWith('%') ? '%' : ''}`;
/** What the colours of the map count. Births per woman is known by its name, not by the name of its unit. */
export const unitOf = (m: Measure): string => (m.unit === 'total fertility rate' ? m.label : m.unit);
/** A share as people say it: "about 1 in 12", "about 4 in 10". Empty at 0, where the figure says enough. */
export function oneIn(percent: number): string {
  if (percent <= 0 || percent >= 100) return '';
  if (percent >= 95) return 'almost all';
  if (percent >= 15) return `about ${Math.min(9, Math.round(percent / 10))} in 10`;
  return percent < 0.1 ? 'fewer than 1 in 1,000' : `about 1 in ${exact(Math.round(100 / percent))}`;
}

const women = 'of women aged 15 to 49';
const small = 'of children aged 12 to 23 months';
/** What the figure says about the people who live there. */
const SAY: Record<string, (x: string) => string> = {
  hiv: (x) => `${x} of the adults who were tested had HIV`,
  malaria_children: (x) => `${x} of children aged 6 to 59 months had malaria in a rapid test`,
  itn_children: (x) => `${x} of children under 5 slept under a treated net`,
  diarrhoea: (x) => `${x} of young children had diarrhoea in the two weeks before the survey`,
  ari: (x) => `${x} of young children had signs of a chest infection in the two weeks before the survey`,
  fever: (x) => `${x} of young children had a fever in the two weeks before the survey`,
  vacc_basic: (x) => `${x} ${small} had all basic vaccinations`,
  vacc_measles: (x) => `${x} ${small} were vaccinated against measles`,
  vacc_dtp3: (x) => `${x} ${small} had three doses of the DTP vaccine`,
  vacc_none: (x) => `${x} ${small} had no vaccinations`,
  overweight_women: (x) => `${x} ${women} were overweight or had obesity`,
  obese_women: (x) => `${x} ${women} had obesity`,
  smoking_men: (x) => `${x} of men aged 15 to 49 smoked`,
  anaemia_women: (x) => `${x} ${women} had anaemia`,
  under5: (x) => `${x} of every 1,000 children born alive died before the age of five, on average over the ten years before the survey`,
  stunting: (x) => `${x} of children under 5 were too short for their age`,
  wasting: (x) => `${x} of children under 5 were too thin for their height`,
  skilled_birth: (x) => `${x} of births had a skilled attendant`,
  anc4: (x) => `${x} of women with a recent birth had four or more antenatal visits`,
  contraception: (x) => `${x} of married women aged 15 to 49 used modern contraception`,
  fertility: (x) => `a woman would give birth ${x} times in her life, at the rates of the three years before the survey`,
  water: (x) => `${x} of people had an improved water source`,
  sanitation: (x) => `${x} of people had improved sanitation`,
  no_toilet: (x) => `${x} of people had no toilet at home`,
  electricity: (x) => `${x} of people lived in a home with electricity`,
  literacy_women: (x) => `${x} ${women} could read`,
};
/** Every survey measure on the site has a sentence of its own. The test holds the list against the data. */
export const hasSentence = (key: string): boolean => key in SAY;
const says = (m: Measure, v: number) => SAY[m.key]?.(fig(m, v)) ?? `the figure for ${m.label} was ${fig(m, v)}`;

// ------------------------------------------------------------------ The newest survey

export interface Setting {
  kind: Kind;
  /** The kind of one area, for its name in a sentence: "Province". Null when it is not on our map. */
  type: (r: Region) => string | null;
  /** The year of the survey, and of the earlier one. */
  year: number;
  then?: number | null;
  /** The survey's own figure for the whole country. */
  whole?: Nation | null;
}
const count = (n: number, k: Kind) => `${inWords(n)} ${n === 1 ? k.one : k.many}`;
const the = (k: Kind, n: number) => `the ${inWords(n)} ${k.many}`;
/** A few names in a row: "Luapula and Northern", "the lake endemic zone and the low risk zone". */
const names = (rs: Region[]) => listed(rs.map((r) => inPlace(r.name)));
/** "Too close to Eastern to call: Luapula and Northern." A region that shares the figure is named beside it already. */
function sayClose(regions: Region[], r: Region, k: Kind): string {
  const others = closeTo(regions, r)?.filter((x) => x.value !== r.value) ?? [];
  if (!others.length) return '';
  const all = others.length === ranked(regions).length - 1;
  return `Too close to ${inPlace(r.name)} to call: ${all && others.length > 1 ? `all other ${k.many}` : others.length > 3 ? `${inWords(others.length)} other ${k.many}` : names(others)}.`;
}

/** "The 2021 survey reached only a part of Sahel: 28 of the 41 places chosen there were left out." */
export const sayPart = (name: string, left: string, year: number): string => `The ${year} survey reached only a part of ${name}: ${left}.`;
/** Beside a figure in a list or on the map. */
export const PARTLY = 'Only partly visited';

/** "88.2% of children … (about 9 in 10)". */
const share = (m: Measure, v: number): string => { const x = m.unit.startsWith('%') ? oneIn(v) : ''; return `${says(m, v)}${x ? ` (${x})` : ''}`; };
/** What the figure for the country stands for. A survey that left places out speaks only for the rest. */
const everywhere = (regions: Region[]): string => (regions.some((r) => r.part) ? 'the parts of the country that were visited' : 'the whole country');
/** The whole country, and the highest and the lowest region of a survey, as two or three short sentences. */
export function sayWhole(m: Measure, regions: Region[], s: Setting): string {
  const all = ranked(regions);
  if (!all.length) return '';
  const values = all.map((r) => r.value);
  const high = all.filter((r) => r.value === Math.max(...values));
  const low = all.filter((r) => r.value === Math.min(...values));
  const at = (r: Region) => inPlace(r.name, s.type(r));
  if (all.length === 1) return `In ${at(all[0])}, ${says(m, all[0].value)}. It is the only region with a figure in the ${s.year} survey.`;
  if (high.length === all.length) return `In every one of ${the(s.kind, all.length)}, ${says(m, all[0].value)}.`;
  const where = (rs: Region[]) => (rs.length > 3 ? count(rs.length, s.kind) : listed(rs.map(at)));
  const cut = [high, low].flatMap((rs) => (rs.length > 3 ? [] : rs)).filter((r) => r.part);
  const has = (rs: Region[]) => (rs.length > 1 ? 'have' : 'has');
  return [
    ...(s.whole
      ? [`In ${everywhere(regions)}, ${share(m, s.whole.value)}.`, `Of ${the(s.kind, all.length)} in the ${s.year} survey, ${where(high)} ${has(high)} the highest figure, ${fig(m, high[0].value)}. ${capital(where(low))} ${has(low)} the lowest, ${fig(m, low[0].value)}.`]
      : [`In ${where(high)}, ${says(m, high[0].value)}.`, `That is the highest of ${the(s.kind, all.length)} in the ${s.year} survey. The lowest is ${fig(m, low[0].value)}, in ${where(low)}.`]),
    cut.length ? `The survey reached only a part of ${names(cut)}.` : '',
    high.length === 1 ? sayClose(regions, high[0], s.kind) : '',
  ].filter(Boolean).join(' ');
}

const end = (k: number, word: string) => `${k === 1 ? '' : `${ordinal(k)} `}${word}`;
/** "highest", "3rd lowest": counted from the nearer end. */
export const sayPlace = (p: { high: number; low: number }): string => (p.high <= p.low ? end(p.high, 'highest') : end(p.low, 'lowest'));
/** One region: what the survey found there, its place among all regions, and how sure both are. */
export function sayRegion(m: Measure, regions: Region[], r: Region, s: Setting): string {
  const out = [`In ${inPlace(r.name, s.type(r))}, ${share(m, r.value)}.`];
  const p = placeOf(regions, r);
  const word = p && p.high <= p.low ? 'highest' : 'lowest';
  const span = placeSpan(regions, r, m.key);
  if (r.inside) out.push(`${r.name} is counted in ${r.inside} too, so it has no place of its own.`);
  else if (p && p.n > 1 && p.ties === p.n - 1) out.push(`${capital(the(s.kind, p.n))} have the same figure.`);
  else if (p && p.n > 1) {
    const mates = ranked(regions).filter((x) => x.value === r.value && x.name !== r.name);
    out.push(`That is the ${sayPlace(p)} of ${the(s.kind, p.n)} in the ${s.year} survey${mates.length ? `, shared with ${mates.length > 2 ? `${inWords(mates.length)} others` : names(mates)}` : ''}.`);
  }
  if (r.lo != null && r.hi != null) out.push(`With its margin of error the figure is between ${fig(m, r.lo)} and ${fig(m, r.hi)}${p && span && span[0] !== span[1] && p.ties < p.n - 1 ? `, and its place between the ${end(span[0], word)} and the ${end(span[1], word)}` : ''}.`);
  if (r.part) out.push(sayPart(r.name, r.part, s.year));
  if (s.whole && ranked(regions).length > 1) {
    const chance = byChance(s.whole, r);
    out.push(`The figure for ${everywhere(regions)} is ${fig(m, s.whole.value)}${s.whole.value !== r.value && chance != null && chance > FALSE_ALARMS ? '. The two are too close to call' : ''}.`);
  }
  return out.join(' ');
}

// ------------------------------------------------------------------ Since an earlier survey

/** Beside a region, in the key and in the sentence: the same words for the same thing. */
export function changeWord(m: Measure, c: Told): string {
  if (c === 'apart') return 'Not compared';
  if (c === 'unknown') return 'Cannot say';
  if (c === 'none') return 'No clear change';
  const good = goodEnd(m);
  return !good ? (c === 'rise' ? 'Clear rise' : 'Clear fall') : (c === 'rise') === (good === 'high') ? 'Clearly better' : 'Clearly worse';
}

/** "The whole country went from 86.1% in 2018 to 88.2% in 2024: no clear change." Empty when the two cannot be compared. */
export function sayNation(m: Measure, s: Setting): string {
  const w = s.whole;
  if (!w?.was || !s.then) return '';
  if (w.value === w.was.value) return `In the whole country the figure is the same in both surveys, ${fig(m, w.value)}.`;
  const is = told(w);
  const move = `The whole country went from ${fig(m, w.was.value)} in ${s.then} to ${fig(m, w.value)} in ${s.year}`;
  return is === 'unknown' ? `${move}. Without a margin of error we cannot say whether that is more than chance.` : `${move}: ${changeWord(m, is).toLowerCase().replace(/^clear /, 'a clear ')}.`;
}
/** How many regions have clearly changed since the earlier survey, and which. */
export function sayChanges(m: Measure, regions: Found[], s: Setting): string {
  const all = ranked(regions);
  const both = all.filter((r) => told(r) !== 'apart');
  const pairs = both.filter((r) => told(r) !== 'unknown');
  const [lost, unsure] = [all.length - both.length, both.length - pairs.length];
  const good = goodEnd(m);
  const out: string[] = [];
  const of = `the ${count(pairs.length, s.kind)}${lost || unsure ? ' that can be compared' : ''}`;
  const group = (c: Told, word: string) => {
    const rs = pairs.filter((r) => told(r) === c);
    return { n: rs.length, word, names: rs.length > 4 ? '' : ` (${names(rs)})` };
  };
  const groups = (good === 'low' ? [group('fall', 'better'), group('rise', 'worse')] : good === 'high' ? [group('rise', 'better'), group('fall', 'worse')] : [group('rise', 'higher'), group('fall', 'lower')]).filter((g) => g.n);
  const none = pairs.length - groups.reduce((n, g) => n + g.n, 0);
  if (!pairs.length) return `The surveys give no margin of error for this figure, so we cannot tell which changes since ${s.then} are real.`;
  if (!groups.length) out.push(`Since ${s.then} there is no clear change in any of ${of}. The differences can be chance.`);
  else {
    out.push(`Since ${s.then} the figure is ${groups.map((g, i) => `clearly ${g.word} in ${i ? inWords(g.n) : g.n === pairs.length ? `all of ${of}` : `${inWords(g.n)} of ${of}`}${g.n === pairs.length ? '' : g.names}`).join(' and ')}.`);
    if (none) out.push(`In the other ${none === 1 ? 'one' : inWords(none)} there is no clear change: the difference can be chance.`);
  }
  if (unsure) out.push(`For ${count(unsure, s.kind)} the surveys give no margin of error, so we cannot say.`);
  const cut = all.filter((r) => told(r) === 'apart' && (r.part || r.partThen));
  if (cut.length) out.push(`${capital(count(cut.length, s.kind))}${cut.length > 4 ? '' : ` (${names(cut)})`} cannot be compared: a survey reached only a part of ${cut.length === 1 ? 'it' : 'them'}.`);
  if (lost > cut.length) out.push(`${capital(count(lost - cut.length, s.kind))} cannot be compared: the borders changed, or one of the surveys has no figure.`);
  return out.join(' ');
}
/** One region: before, now, and whether the difference is more than chance. */
export function sayRegionChange(m: Measure, r: Found, s: Setting): string {
  const at = inPlace(r.name, s.type(r));
  const left = r.part ? sayPart(r.name, r.part, s.year) : r.partThen && s.then ? sayPart(r.name, r.partThen, s.then) : '';
  if (left && !r.was) return `In ${at}, ${says(m, r.value)}. ${left} So we do not compare the two surveys there.`;
  if (!r.was || !r.change) return `In ${at}, ${says(m, r.value)}. There is nothing to compare it with: the borders changed, or the earlier survey has no figure.`;
  const move = `In ${at}, the figure was ${fig(m, r.was.value)} in the ${s.then} survey and is ${fig(m, r.value)} in the ${s.year} survey.`;
  if (told(r) === 'unknown') return `${move} The surveys give no margin of error for it, so we cannot tell whether the change is real.`;
  if (r.change === 'none') return r.value === r.was.value ? `In ${at}, the figure is the same in both surveys, ${fig(m, r.value)}.` : `${move} That is no clear change: the difference can be chance.`;
  return `${move} That is ${changeWord(m, r.change).replace(/^Clear /, 'a clear ').replace(/^Clearly/, 'clearly')}.`;
}

/** Why no change is shown. */
export function sayWhy(why: Why, year: number): string {
  if (why === 'periods') return 'No change is shown: each survey gives the average of the ten years before it, and those periods overlap.';
  if (why === 'test') return 'No change is shown: these surveys changed their HIV test around 2015, so older and newer figures cannot be compared.';
  if (why === 'regions') return 'No change is shown: the earlier surveys divided the country into other regions.';
  if (why === 'gaps') return 'No change is shown: too few of today’s regions have a figure in an earlier survey that can be compared.';
  if (why === 'season') return 'No change is shown: this figure follows the seasons, and the earlier surveys were done in other months.';
  if (why === 'kinds') return 'No change is shown: surveys differ in which latrines they count as improved. “No toilet at home” can be compared.';
  if (why === 'alone') return 'No change is shown: the earlier survey is far out of line with the surveys before and after it.';
  return `No change is shown: the ${year} survey is the first in our sources with this figure for each region.`;
}

/** The survey has no figure for this area: it did not go there, or it drew other borders and its own regions are in the list. */
export const sayMissing = (name: string, year: number, others: boolean): string => (others
  ? `The ${year} survey has no figure for ${name} with the borders on this map. The survey’s own regions are in the list.`
  : `The ${year} survey gives no figure for ${name}.`);
/** No survey at all, or only old ones. `country` comes with its article: "the Gambia". */
export const sayNoSurvey = (country: string): string => `Our sources have no survey from ${OLDEST} or later that shows what differs inside ${country}.`;

/** What people get wrong about a figure, said after the sentence about it. */
export function caution(key: string, change: boolean): string {
  if (TEN_YEARS.has(key)) return change ? 'Each survey gives the average of the ten years before it.' : 'An average over ten years says little about last year.';
  if (key === 'fertility' && change) return 'Each survey counts the births of the three years before it.';
  if (SEASONAL.has(key) && change) return 'This figure follows the seasons. Both surveys were done at about the same time of year.';
  return '';
}

const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** When people were visited: "from May to September", "from November 2023 to February 2024". Empty when the source does not say. */
export function sayMonths(s: Fieldwork): string {
  if (!s.from || !s.to) return '';
  const [[a, m], [b, n]] = [s.from, s.to].map((x) => x.split('-').map(Number));
  const last = `${MONTH[n - 1]}${b === s.year && a === b ? '' : ` ${b}`}`;
  return a === b && m === n ? `in ${last}` : `from ${MONTH[m - 1]}${a === b ? '' : ` ${a}`} to ${last}`;
}

/** All sentences about one result, for the list that we read before publishing. */
export const sayAll = (m: Measure, res: Result, s: Setting): string[] => [sayWhole(m, res.regions, { ...s, whole: res.whole }), caution(m.key, false), ...(res.before ? [sayNation(m, { ...s, whole: res.whole }), sayChanges(m, res.regions, s), caution(m.key, true)] : [sayWhy(res.why ?? 'first', s.year)])].filter(Boolean);
