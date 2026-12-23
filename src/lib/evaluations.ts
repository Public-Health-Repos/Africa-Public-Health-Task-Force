/**
 * Joint External Evaluations: a country and experts from outside work through its readiness together.
 * WHO publishes the reports. The file lists the newest one of each country, with the year of the visit
 * and the language of the report. Every address was opened on the day in `checked`.
 */
import file from '../data/external-evaluations.json';

export interface Evaluation { url: string; year: number; lang?: 'fr' | 'pt' }
export const evaluations = file.reports as Record<string, Evaluation | undefined>;
export const evaluationsPage = file.source;
/** " (in French)" when the report is not in English. */
export const inLanguage = (e: Evaluation): string => (e.lang ? ` (in ${{ fr: 'French', pt: 'Portuguese' }[e.lang]})` : '');
