/**
 * Figures that WHO itself calls projections. WHO works out tobacco use for every country and year, but a country's last
 * survey is often older, and then WHO writes beside the figure: "The most recent national survey was conducted in 2018.
 * This is a projection." `lastSurvey` holds those years, { ZMB: 2018, … }. For a few countries WHO has no figure for
 * tobacco of every kind and gives smoking alone. They are listed in `smokingOnly`.
 *
 * Beside the figures of some countries WHO writes a warning: "Most recent input data is before 2000, interpret with
 * caution" stands beside every figure on stunting in Mauritius. `caution` holds its words, { MUS: '…' }. Such a figure
 * gets no place in an order and is never called better or worse than another one.
 *
 * All three come with the figures (scripts/lib/parse.mjs). There is no data in here: the pages, the browser and
 * tests/projected.test.mjs share it.
 */
import { listed } from './format.ts';

export interface Surveyed { lastSurvey?: Record<string, number>; smokingOnly?: string[]; caution?: Record<string, string> }

/** The year of the country's last survey, when the figure is for a later year. Null for every other figure. */
export const projectedFrom = (m: Surveyed, iso: string, year: number): number | null => {
  const survey = m.lastSurvey?.[iso];
  return survey != null && survey < year ? survey : null;
};
/** WHO counts only smoking in this country. With other tobacco the figure would be higher, so it is never called better than another one. */
export const smokingOnly = (m: Surveyed, iso: string): boolean => m.smokingOnly?.includes(iso) ?? false;

/** Beside a year, in small print: "2024, WHO’s projection, last survey 2018". */
export const PROJECTION = 'WHO’s projection';
export const projectedShort = (survey: number): string => `${PROJECTION}, last survey ${survey}`;
/** Behind the name of the measure, where only the place is told: "tobacco use (WHO’s projection, last survey 2018)". */
export const projectedAside = (survey: number | null): string => (survey == null ? '' : ` (${projectedShort(survey)})`);
/** The year of a figure, with what WHO says about it: "2019", "2024, WHO’s projection, last survey 2018". */
export const yearText = (year: number, survey: number | null): string => `${year}${survey == null ? '' : `, ${projectedShort(survey)}`}`;
export const SMOKING_SHORT = 'Smoking only';
/**
 * A figure that is shown, and is not put in an order: WHO counts only smoking there, or asks for caution itself. "8% of
 * children, 3rd of 54" would claim more than WHO does.
 */
export const standsApart = (m: Surveyed, iso: string): boolean => smokingOnly(m, iso) || m.caution?.[iso] != null;
/** Why, in the small print of a table: "Smoking only", "WHO asks for caution". Empty for every other figure. */
export const apartShort = (m: Surveyed, iso: string): string => (smokingOnly(m, iso) ? SMOKING_SHORT : m.caution?.[iso] != null ? CAUTION_SHORT : '');
/** What someone who downloads the figures has to know. WHO's own remark stands beside every one of these figures. */
export const surveyNote = (m: Surveyed, nameOf: (iso: string) => string): string => (m.lastSurvey ? `WHO calls a figure a projection when the country’s last survey is older, and its remark beside the figure says so.${m.smokingOnly?.length ? ` For ${listed(m.smokingOnly.map(nameOf).sort())} WHO counts only smoking, so the full figures could be higher.` : ''}` : '');

/** WHO's own warning about a country's figures, in its words. */
export const cautionFor = (m: Surveyed, iso: string): string | undefined => m.caution?.[iso];
export const CAUTION_SHORT = 'WHO asks for caution';
/** "WHO writes beside this figure: “Most recent input data is before 2000, interpret with caution”." */
export const sayCaution = (m: Surveyed, iso: string, beside = 'this figure'): string => (cautionFor(m, iso) ? `WHO writes beside ${beside}: “${cautionFor(m, iso)}”.` : '');
/** The same for a list or a file: "For Mauritius WHO writes: “…”." `beside`: which figure, where there are several measures. */
export function sayCautions(m: Surveyed, nameOf: (iso: string) => string, isos?: string[], beside = ''): string {
  const by = new Map<string, string[]>();
  for (const [iso, text] of Object.entries(m.caution ?? {})) if (!isos || isos.includes(iso)) by.set(text, [...(by.get(text) ?? []), nameOf(iso)]);
  return [...by].map(([text, names]) => `For ${listed(names.sort())} WHO writes${beside && ` beside ${beside}`}: “${text}”.`).join(' ');
}

/** One country's figure, in whole sentences. Empty for a figure that rests on a survey of its own time. */
export function sayProjected(m: Surveyed, iso: string, year: number): string[] {
  const survey = projectedFrom(m, iso, year);
  return [
    survey ? `This figure is ${PROJECTION}, because the country’s last survey was in ${survey}.` : '',
    smokingOnly(m, iso) ? SMOKING : '',
    sayCaution(m, iso),
  ].filter(Boolean);
}
export const SMOKING = 'WHO counts only smoking here, and not other tobacco, so the full figure could be higher.';

/**
 * The same for a list of countries: how many of the figures are projections, and where only smoking is counted.
 *   listed  the names of the second group, as inside a sentence
 *   thing   what the figures are, on a page with several measures: "the figure on tobacco use"
 */
export function sayListProjected(m: Surveyed, isos: string[], year: number, listed: (isos: string[]) => string, thing = 'the figure'): string[] {
  const n = isos.filter((iso) => projectedFrom(m, iso, year)).length;
  const all = n === isos.length;
  return [
    n === 0 ? '' : isos.length === 1 ? `${thing[0].toUpperCase()}${thing.slice(1)} is ${PROJECTION}, because the last survey was before ${year}.`
    : `For ${all ? 'all' : n === 1 ? 'one of the' : `${n} of the`} ${isos.length} countries ${thing} is ${PROJECTION}, because ${n === 1 ? 'its' : 'their'} last survey was before ${year}.`,
    saySmoking(m, isos, listed),
  ].filter(Boolean);
}
/** "For Chad and Egypt WHO counts only smoking, and not other tobacco." Empty when it does so for none of these countries. */
export function saySmoking(m: Surveyed, isos: string[], listed: (isos: string[]) => string): string {
  const only = isos.filter((iso) => smokingOnly(m, iso)).sort();
  return only.length ? `For ${listed(only)} WHO counts only smoking, and not other tobacco.` : '';
}
