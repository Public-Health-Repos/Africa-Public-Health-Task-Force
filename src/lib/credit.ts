/**
 * The credit line to print beside the figures of one measure, without the last part: the day the reader took them.
 * WHO asks for its name, the title, the year, the day of access and thanks to the countries. The page at /data/, the
 * Excel file and the JSON file of a measure all take it from here.
 */
import { fmtDate } from './format.ts';

export interface Cited {
  source: 'who' | 'bank';
  /** The publisher's own name for the measure. */
  official: string;
  /** Who works out the figures together with WHO: "UNAIDS". */
  partner?: string;
  /** The day the publisher last changed a figure, where it says so, and the day we read them. */
  updated?: string;
  retrieved: string;
  /** Who made the file, and its address. */
  by: string;
  page: string;
}
export function citeMeasure(x: Cited): string {
  const read = `accessed ${fmtDate(x.retrieved)}`, ours = `Table: ${x.by}, ${x.page}`;
  return x.source === 'who'
    ? `WHO${x.partner ? `, with ${x.partner}` : ''}, ${x.official}, ${(x.updated ?? x.retrieved).slice(0, 4)}, ${read}. Underlying data provided by the countries shown. ${ours}`
    : `World Bank, World Development Indicators, ${x.official}, CC BY 4.0, ${read}. ${ours}`;
}
