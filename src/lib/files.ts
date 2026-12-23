/**
 * The files at /library/: what each one is, how large it is and how to open it.
 * Used at build time only, because it looks at the files themselves.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { formSheets, formColumns, type FormColumn } from './linelist.ts';
import { xlsx } from './xlsx.ts';
import { site } from '../site';

const LINE_LIST = '/uploads/templates/outbreak-line-list-template.csv';
export const LINE_LIST_XLSX = '/library/outbreak-line-list-template.xlsx';
/** Printed on the second sheet of the Excel file and on the page. */
export const lineListRules = [
  'One row for each ill person. Give each a number of its own, such as DIS-2026-0001.',
  'Write dates as 2026-12-23. The date the illness began matters most, because the outbreak curve is drawn from it.',
  'Leave a cell empty when you do not know. Do not write 0 and do not guess.',
  'There is no column for names, on purpose. If you must keep names, keep them in a separate list with the same case numbers.',
  'The list is about people who are ill. Keep it where only the investigation team can open it, and never send it to us.',
];

const disk = (path: string) => join(process.cwd(), 'public', path);
const text = (path: string) => readFileSync(disk(path), 'utf8');
let made: Buffer | undefined;
/** The line list as an Excel file, with lists to choose from. */
export const lineListXlsx = (): Buffer => (made ??= xlsx(formSheets(text(LINE_LIST), lineListRules), { title: 'Outbreak line list template', author: site.name, when: new Date('2026-12-23T00:00:00Z') }));

const NAMES: Record<string, [name: string, use: string]> = {
  xlsx: ['Excel file', 'Opens in Excel and Google Sheets'], docx: ['Word file', 'To fill in on a computer'], pptx: ['PowerPoint file', 'Slides you can change'],
  pdf: ['PDF', 'To read or print'], csv: ['CSV', 'For R, Epi Info and other programs'], zip: ['ZIP', 'Several files in one'], mp4: ['Video', 'To play without internet'], png: ['Picture', 'PNG'], jpg: ['Picture', 'JPEG'], jpeg: ['Picture', 'JPEG'],
};
export interface Download { href: string; name: string; use: string; bytes: number }
const one = (href: string, bytes: number, use?: string): Download => {
  const [name, usual] = NAMES[href.split('.').pop()!.toLowerCase()] ?? ['File', ''];
  return { href, name, use: use ?? usual, bytes };
};
/** Every form in which an item can be downloaded, the handiest first. A Word file comes with a PDF when there is one beside it. */
export function downloads(file: string | undefined): Download[] {
  if (!file || !existsSync(disk(file))) return [];
  const list = [one(file, statSync(disk(file)).size)];
  if (file === LINE_LIST) list.unshift(one(LINE_LIST_XLSX, lineListXlsx().length, 'With lists to choose from and checks on dates'));
  const pdf = file.replace(/\.docx$/, '.pdf');
  if (pdf !== file && existsSync(disk(pdf))) list.push(one(pdf, statSync(disk(pdf)).size, 'To print and fill in by hand'));
  return list;
}
/** The columns of a CSV template, for the page. */
export const columnsOf = (file: string | undefined): FormColumn[] => (file?.endsWith('.csv') && existsSync(disk(file)) ? formColumns(text(file)).filter((c) => c.help) : []);
