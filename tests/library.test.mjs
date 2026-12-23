/**
 * The page "Templates and files" (/library/): the line list as an Excel form, and the entries behind the page.
 * Run with: npm test
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { readCsv, toCsv } from '../src/lib/csv.ts';
import { xlsx } from '../src/lib/xlsx.ts';
import { checkOf, formColumns, formSheets } from '../src/lib/linelist.ts';

const root = new URL('../', import.meta.url);
const csv = readFileSync(new URL('public/uploads/templates/outbreak-line-list-template.csv', root), 'utf8');
const columns = formColumns(csv);

/** One file out of an Excel workbook. */
function part(book, name) {
  const at = book.indexOf(Buffer.from(name)) - 30;
  const from = at + 30 + book.readUInt16LE(at + 26) + book.readUInt16LE(at + 28);
  const raw = book.subarray(from, from + book.readUInt32LE(at + 18));
  return (book.readUInt16LE(at + 8) === 8 ? inflateRawSync(raw) : raw).toString();
}

test('a CSV file is read back as it was written', () => {
  const rows = [['x, y', 'say "hi"', ''], ['two\nlines', "Côte d'Ivoire", '7']];
  assert.deepEqual(readCsv(toCsv(['a', 'b', 'c'], rows)), [['a', 'b', 'c'], ...rows]);
  assert.deepEqual(readCsv('a,b\r\n1,2'), [['a', 'b'], ['1', '2']]);
});

test('every column of the line list says what to write in it, and none asks for the name of an ill person', () => {
  assert.equal(columns.length, 25);
  for (const c of columns) {
    assert.match(c.name, /^[a-z][a-z_]*$/);
    assert.ok(c.help, c.name);
    assert.doesNotMatch(c.name, /^(patient_|first_|last_|full_)?name$|phone|address|national_id/);
  }
});

test('Excel offers the words of the template, and refuses what cannot be right', () => {
  const of = (name) => checkOf(columns.find((c) => c.name === name), 1);
  assert.deepEqual(of('sex').list, ['F', 'M']);
  assert.equal(of('sex').text, 'Choose F or M.');
  assert.deepEqual(of('case_classification').list, ['Suspected', 'Probable', 'Confirmed', 'Not a case']);
  assert.equal(of('lab_result').text, 'Choose Positive, Negative, Pending or Not tested.');
  assert.ok(of('case_id').once);
  assert.deepEqual([of('age_years').type, of('age_years').to], ['whole', '120']);
  for (const c of columns.filter((x) => x.name.startsWith('date_'))) assert.deepEqual([of(c.name).type, of(c.name).to], ['date', 'TODAY()'], c.name);
  assert.equal(of('notes').list ?? of('notes').type ?? of('notes').once, undefined, 'free text stays free');
});

test('the form is a sound Excel file: every column has its message, in the place Excel expects it', () => {
  const book = xlsx(formSheets(csv, ['One.', 'Two.']), { title: 'T', author: 'A', when: new Date('2026-12-23T00:00:00Z') });
  const sheet = part(book, 'xl/worksheets/sheet1.xml');
  assert.equal(sheet.match(/<dataValidation /g).length, 25);
  assert.match(sheet, /<dataValidations count="25">/);
  assert.ok(sheet.indexOf('</sheetData>') < sheet.indexOf('<dataValidations') && sheet.indexOf('</dataValidations>') < sheet.indexOf('<pageMargins'));
  assert.ok(sheet.includes('COUNTIF($A$2:$A$2001,A2)=1'));
  for (const [, list] of sheet.matchAll(/<formula1>"([^"]*)"<\/formula1>/g)) assert.ok(list.length <= 255, list);
  assert.doesNotMatch(sheet, /undefined|NaN/);
  assert.equal(sheet.match(/<row /g).length, 1, 'the list itself is empty, ready to fill in');
  assert.ok(part(book, 'xl/sharedStrings.xml').includes('How to fill it in'));
});

test('every library entry opens a file that is there, or a page of this site', () => {
  const dir = new URL('src/content/library/', root);
  for (const name of readdirSync(dir).filter((f) => f.endsWith('.md'))) {
    const head = readFileSync(new URL(name, dir), 'utf8').split('---')[1];
    const field = (k) => head.match(new RegExp(`^${k}: *"?(.+?)"? *$`, 'm'))?.[1];
    const [file, url, page] = ['file', 'url', 'page'].map(field);
    assert.ok(file || url || page, name);
    if (file) assert.ok(existsSync(new URL(`public${file}`, root)), `${name}: ${file}`);
    if (page) assert.match(page, /^\/[a-z]/, name);
    assert.doesNotMatch(`${field('licence') ?? ''}`, /NC-SA/, 'WHO’s data have WHO’s own terms');
  }
});
