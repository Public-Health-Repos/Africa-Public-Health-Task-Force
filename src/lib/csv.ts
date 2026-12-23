/**
 * Writing a table as a CSV file that opens correctly in Excel, R, Python and Google Sheets.
 * No data in here, so the rules can be tested on tables made up for the purpose (tests/opendata.test.mjs).
 */
export type Cell = string | number | null | undefined;

/**
 * The mark at the start of a file that tells Excel the text is UTF-8. Without it, Excel shows
 * "Côte d'Ivoire" as "CÃ´te d'Ivoire".
 */
export const BOM = '\uFEFF';

/** One cell. Quoted only where a comma, a quote, a line break or an outer space would be misread. An empty cell means no figure. */
export const field = (v: Cell): string => {
  if (v == null) return '';
  if (typeof v === 'number') return String(v);
  return /[",\r\n]|^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
};

export const toCsv = (head: readonly string[], rows: readonly (readonly Cell[])[]): string => {
  let out = `${BOM}${head.map(field).join(',')}\n`;
  for (const r of rows) out += `${r.map(field).join(',')}\n`;
  return out;
};
