/**
 * The outbreak line list as an Excel file, made from the CSV template itself.
 *
 * The CSV file has two rows: the names of the columns, and what to write in each. From the second row this works out
 * which columns hold a date, a number or one of a few fixed words, so that Excel can offer the words, refuse a date
 * in the future or a case number used twice, and show the explanation beside the cell. One source for both files,
 * so they cannot differ.
 * No data in here. Tested in tests/opendata.test.mjs.
 */
import { readCsv } from './csv.ts';
import type { Check, Sheet, Styled } from './xlsx.ts';

export interface FormColumn { name: string; help: string }
/** The columns of a template: its first row, and the explanations in its second. */
export function formColumns(csv: string): FormColumn[] {
  const [names = [], help = []] = readCsv(csv);
  return names.map((name, i) => ({ name, help: help[i] ?? '' }));
}
/** Vaccination needs the number of doses, so its choices are written out. */
const DOSES = ['Unvaccinated', 'Vaccinated (1 dose)', 'Vaccinated (2 doses)', 'Vaccinated (3 or more doses)', 'Vaccinated (doses unknown)', 'Unknown'];

/** What a column accepts. `n` counts from 1, as Excel's columns do. */
export function checkOf({ name, help }: FormColumn, n: number): Check {
  const said = { column: n, title: name, text: help };
  if (/^Unique/.test(help)) return { ...said, once: true, error: 'This number is already used. Give each person a number of their own.' };
  if (help.startsWith('YYYY-MM-DD')) {
    return { ...said, text: /never leave blank/.test(help) ? 'The day the illness began. The most important date in the list: try hard to find it.' : 'A date, such as 2026-12-23.', type: 'date', from: '36526', to: 'TODAY()', error: 'Write a real date that is not in the future, such as 2026-12-23.' };
  }
  if (/^Vaccinated \(doses\)/.test(help)) return { ...said, text: 'Choose from the list.', list: DOSES, error: 'Choose one of the words in the list.' };
  if (/ \/ /.test(help)) return { ...said, text: `Choose ${help.split(' / ').join(', ')}.`.replace(/, ([^,]+)\.$/, ' or $1.'), list: help.split(' / '), error: 'Choose one of the words in the list.' };
  if (/^Whole years/.test(help)) return { ...said, type: 'whole', from: '0', to: '120', error: 'Write the age in whole years, from 0 to 120.' };
  if (help === 'Number') return { ...said, text: 'A whole number.', type: 'whole', from: '0', to: '100000', error: 'Write a whole number.' };
  return said;
}

const WIDE = /facility|village|symptoms|notes|occupation|classification|vaccination|outcome$/;
/** Two sheets: the empty list, and how to fill it in. */
export function formSheets(csv: string, how: string[]): Sheet[] {
  const columns = formColumns(csv);
  const checks = columns.map((c, i) => checkOf(c, i + 1));
  return [
    { name: 'Line list', freeze: 1, checks, columns: columns.map((c, i) => ({ title: c.name, width: Math.max(c.name.length + 3, WIDE.test(c.name) ? 24 : 12), format: checks[i].type === 'date' ? 'date' as const : undefined })), rows: [] },
    {
      name: 'How to fill it in', plain: true, columns: [{ title: '', width: 26 }, { title: '', width: 78, format: 'wrap' }],
      rows: [
        [{ value: 'How to fill it in', format: 'title' }],
        ...how.map((line, i): [Styled, string] => [{ value: `Rule ${i + 1}`, format: 'label' }, line]),
        [],
        [{ value: 'Column', format: 'head' }, { value: 'What to write', format: 'head' }],
        ...columns.map((c, i): [Styled, string] => [{ value: c.name, format: 'label' }, checks[i].list ? `One of: ${checks[i].list!.join(', ')}` : checks[i].type === 'date' ? checks[i].text : c.help]),
      ],
    },
  ];
}
