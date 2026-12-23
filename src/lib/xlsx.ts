/**
 * A small writer for Excel files (.xlsx).
 *
 * Why not CSV alone: Excel set to French or Portuguese expects semicolons between columns and a comma
 * in decimals, so a CSV file opens there with everything in one column, and 2.5 is taken for text. An Excel
 * file opens correctly in every language, keeps numbers as numbers and can carry its own source and explanations.
 *
 * Used at build time only. No data in here, so it is tested on its own (tests/opendata.test.mjs).
 */
import { zip } from './zip.ts';
import type { Cell } from './csv.ts';

type Digits = 'whole' | 'one' | 'two';
/**
 * How the cells of a column look. The number underneath always keeps every decimal it has. "after" is text just right
 * of a number, moved in a little. "<whole" shows "<100" in a cell that holds the number 100, for a figure that is only a limit.
 */
export type Format = 'text' | 'wrap' | Digits | `${'<' | '>' | '≤' | '≥'}${Digits}` | 'date' | 'head' | 'headnum' | 'headtall' | 'after' | 'headafter' | 'year' | 'title' | 'label' | 'link';
export interface Link { text: string; href: string }
export interface Styled { value: Cell; format: Format }
export type XCell = Cell | Link | Styled;
export interface Column { title: string; width?: number; format?: Format }
/** What may be typed in one column of a form, and what the reader is told when a cell in it is chosen. */
export interface Check {
  column: number; title: string; text: string; error?: string;
  /** One of these words. */
  list?: string[];
  /** A date or a whole number between two values. */
  type?: 'date' | 'whole'; from?: string; to?: string;
  /** Anything, but the same thing only once in the column. */
  once?: boolean;
}
export interface Sheet {
  /** The name on the tab, at most 31 characters. */
  name: string;
  columns: Column[];
  rows: XCell[][];
  /** How many columns stay in view while the reader scrolls sideways. */
  freeze?: number;
  /** Filter buttons on the first row. */
  filter?: boolean;
  /** Many columns with long titles: the titles wrap, and the sheet prints over several pages at a size people can read. */
  tall?: boolean;
  /** No row of column titles: a page of text. */
  plain?: boolean;
  /** A form to fill in: these hold for the first 2,000 rows, and date columns are ready for dates. */
  checks?: Check[];
  /** Printed at the top and the bottom of every page. */
  print?: { title: string; foot: string };
}

const STYLE = { text: 0, head: 1, whole: 2, one: 3, two: 4, date: 5, link: 6, title: 7, wrap: 8, label: 9, headnum: 10, headtall: 11, after: 12, headafter: 13, year: 14 } as Record<Format, number>;
const NUMBER = /^[<>≤≥]?(whole|one|two)$/;
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

const esc = (s: string) =>
  s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** One more number format for each sign and number of decimals. They take the style numbers after the fifteen above. */
const DIGITS: Record<Digits, string> = { whole: '#,##0', one: '#,##0.0', two: '#,##0.00' };
const SIGNED = (['<', '>', '≤', '≥'] as const).flatMap((sign) => (['whole', 'one', 'two'] as const).map((d) => ({ name: `${sign}${d}` as Format, code: esc(`"${sign}"${DIGITS[d]}`) })));
SIGNED.forEach((f, i) => { STYLE[f.name] = 15 + i; });
/** 1 → A, 27 → AA. */
export const letters = (n: number): string => (n > 26 ? letters(Math.floor((n - 1) / 26)) : '') + String.fromCharCode(65 + ((n - 1) % 26));
/** Excel counts days from the end of 1899. */
const serial = (iso: string) => Math.round((Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86_400_000);
const CHECKED_ROWS = 2001;
/** Excel allows 32 characters in the title of such a message, 255 in its text and 255 in a list. */
const checked = (c: Check): string => {
  const at = `${letters(c.column)}2:${letters(c.column)}${CHECKED_ROWS}`;
  const say = `showInputMessage="1" promptTitle="${esc(c.title.slice(0, 32))}" prompt="${esc(c.text.slice(0, 255))}"`;
  const stop = c.error ? ` showErrorMessage="1" errorTitle="${esc(c.title.slice(0, 32))}" error="${esc(c.error.slice(0, 225))}"` : '';
  if (c.list) return `<dataValidation type="list" allowBlank="1" ${say}${stop} sqref="${at}"><formula1>"${esc(c.list.join(','))}"</formula1></dataValidation>`;
  const col = letters(c.column);
  if (c.once) return `<dataValidation type="custom" allowBlank="1" ${say}${stop} sqref="${at}"><formula1>COUNTIF($${col}$2:$${col}$${CHECKED_ROWS},${col}2)=1</formula1></dataValidation>`;
  if (c.type) return `<dataValidation type="${c.type}" operator="between" allowBlank="1" ${say}${stop} sqref="${at}"><formula1>${c.from}</formula1><formula2>${c.to}</formula2></dataValidation>`;
  return `<dataValidation allowBlank="1" ${say} sqref="${at}"/>`;
};
/** In a printed header "&" starts a command, so a real one is written twice. */
const printed = (s: string) => esc(s.replace(/&/g, '&&').slice(0, 230));

const STYLES = `${XML}<styleSheet xmlns="${NS}">
<numFmts count="${2 + SIGNED.length}"><numFmt numFmtId="164" formatCode="#,##0.0"/><numFmt numFmtId="165" formatCode="yyyy\\-mm\\-dd"/>${SIGNED.map((f, i) => `<numFmt numFmtId="${166 + i}" formatCode="${f.code}"/>`).join('')}</numFmts>
<fonts count="4"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><u/><sz val="11"/><color rgb="FF0E5A48"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="15"/><name val="Calibri"/><family val="2"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEDE9DF"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FF8A8F8B"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="${15 + SIGNED.length}">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left"/></xf>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="left" indent="1"/></xf>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" indent="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="left"/></xf>
${SIGNED.map((_, i) => `<xf numFmtId="${166 + i}" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>`).join('\n')}
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

/** `when` comes from the data, not from the clock, so the same data always give the same file. */
export function xlsx(sheets: Sheet[], about: { title: string; author: string; when: Date }): Buffer {
  const strings = new Map<string, number>();
  let uses = 0;
  const shared = (s: string) => {
    uses++;
    let i = strings.get(s);
    if (i == null) strings.set(s, (i = strings.size));
    return i;
  };
  const names: string[] = [];
  const parts: { name: string; data: string }[] = [];

  sheets.forEach((sheet, n) => {
    const cols = sheet.columns.map((_, i) => letters(i + 1));
    const links: { ref: string; href: string }[] = [];
    const cell = (ref: string, x: XCell, format: Format): string => {
      let v: Cell;
      if (x != null && typeof x === 'object') {
        if ('href' in x) {
          links.push({ ref, href: x.href });
          v = x.text;
          format = 'link';
        } else {
          v = x.value;
          format = x.format;
        }
      } else v = x;
      if (v == null || v === '') return '';
      const s = STYLE[format] ? ` s="${STYLE[format]}"` : '';
      if (typeof v === 'number') return `<c r="${ref}"${s}><v>${v}</v></c>`;
      if (format === 'date' && /^\d{4}-\d\d-\d\d/.test(v)) return `<c r="${ref}"${s}><v>${serial(v)}</v></c>`;
      // Text in a column of numbers keeps the plain look.
      return `<c r="${ref}"${NUMBER.test(format) || format === 'date' ? '' : s} t="s"><v>${shared(v)}</v></c>`;
    };
    const isNumber = sheet.columns.map((c) => NUMBER.test(c.format ?? ''));
    const looks = sheet.columns.map((c, i): Format => (!c.format && isNumber[i - 1] ? 'after' : c.format ?? 'text'));
    const heads = sheet.columns.map((_, i): Format => (sheet.tall ? 'headtall' : isNumber[i] ? 'headnum' : isNumber[i - 1] ? 'headafter' : 'head'));
    const body: string[] = [];
    let row = 0;
    if (!sheet.plain) {
      row = 1;
      body.push(`<row r="1" ht="${sheet.tall ? 92 : 20}" customHeight="1">${sheet.columns.map((c, i) => cell(`${cols[i]}1`, c.title, heads[i])).join('')}</row>`);
    }
    for (const r of sheet.rows) {
      row++;
      let line = '';
      for (let i = 0; i < r.length; i++) line += cell(cols[i] + row, r[i], looks[i]);
      body.push(`<row r="${row}">${line}</row>`);
    }
    const last = `${cols.at(-1)}${Math.max(1, row)}`;
    const quoted = `'${sheet.name.replace(/'/g, "''")}'`;
    const freeze = sheet.freeze ?? 0;
    const corner = `${letters(freeze + 1)}2`;
    const pane = sheet.plain ? '' : `<pane${freeze ? ` xSplit="${freeze}"` : ''} ySplit="1" topLeftCell="${corner}" activePane="${freeze ? 'bottomRight' : 'bottomLeft'}" state="frozen"/><selection pane="${freeze ? 'bottomRight' : 'bottomLeft'}" activeCell="${corner}" sqref="${corner}"/>`;
    if (sheet.filter && row > 1) names.push(`<definedName name="_xlnm._FilterDatabase" localSheetId="${n}" hidden="1">${esc(quoted)}!$A$1:$${cols.at(-1)}$${row}</definedName>`);
    if (!sheet.plain) names.push(`<definedName name="_xlnm.Print_Titles" localSheetId="${n}">${freeze ? `${esc(quoted)}!$A:$${letters(freeze)},` : ''}${esc(quoted)}!$1:$1</definedName>`);
    // Column titles such as "2024" are words here. Without this, Excel marks each with a green corner.
    const years = sheet.columns.map((c, i) => (/^\d+$/.test(c.title) ? i + 1 : 0)).filter(Boolean);
    parts.push({
      name: `xl/worksheets/sheet${n + 1}.xml`,
      data: `${XML}<worksheet xmlns="${NS}" xmlns:r="${REL}">${sheet.tall ? '' : '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>'}<dimension ref="A1:${last}"/><sheetViews><sheetView${n ? '' : ' tabSelected="1"'}${sheet.plain ? ' showGridLines="0"' : ''} workbookViewId="0">${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${sheet.columns.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width ?? 12}"${sheet.checks && c.format === 'date' ? ` style="${STYLE.date}"` : ''} customWidth="1"/>`).join('')}</cols><sheetData>${body.join('')}</sheetData>${sheet.filter && row > 1 ? `<autoFilter ref="A1:${last}"/>` : ''}${sheet.checks?.length ? `<dataValidations count="${sheet.checks.length}">${sheet.checks.map(checked).join('')}</dataValidations>` : ''}${links.length ? `<hyperlinks>${links.map((l, i) => `<hyperlink ref="${l.ref}" r:id="rId${i + 1}"/>`).join('')}</hyperlinks>` : ''}<pageMargins left="0.5" right="0.5" top="0.75" bottom="0.75" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${sheet.plain ? 'portrait' : 'landscape'}" ${sheet.tall ? 'scale="62"' : 'fitToHeight="0"'}/>${sheet.print ? `<headerFooter><oddHeader>&amp;L&amp;"-,Bold"${printed(sheet.print.title)}</oddHeader><oddFooter>&amp;L${printed(sheet.print.foot)}&amp;R&amp;P / &amp;N</oddFooter></headerFooter>` : ''}${years.length ? `<ignoredErrors><ignoredError sqref="${letters(years[0])}1:${letters(years.at(-1)!)}1" numberStoredAsText="1"/></ignoredErrors>` : ''}</worksheet>`,
    });
    if (links.length) {
      parts.push({
        name: `xl/worksheets/_rels/sheet${n + 1}.xml.rels`,
        data: `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${links.map((l, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/hyperlink" Target="${esc(l.href)}" TargetMode="External"/>`).join('')}</Relationships>`,
      });
    }
  });

  const type = (part: string, kind: string) => `<Override PartName="/${part}" ContentType="application/vnd.openxmlformats-${kind}+xml"/>`;
  const book = 'officedocument.spreadsheetml';
  return zip([
    {
      name: '[Content_Types].xml',
      data: `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${type('xl/workbook.xml', `${book}.sheet.main`)}${sheets.map((_, i) => type(`xl/worksheets/sheet${i + 1}.xml`, `${book}.worksheet`)).join('')}${type('xl/styles.xml', `${book}.styles`)}${type('xl/sharedStrings.xml', `${book}.sharedStrings`)}${type('docProps/core.xml', 'package.core-properties')}${type('docProps/app.xml', 'officedocument.extended-properties')}</Types>`,
    },
    { name: '_rels/.rels', data: `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="${REL}/extended-properties" Target="docProps/app.xml"/></Relationships>` },
    { name: 'docProps/core.xml', data: `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(about.title)}</dc:title><dc:creator>${esc(about.author)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${about.when.toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>` },
    { name: 'docProps/app.xml', data: `${XML}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Company>${esc(about.author)}</Company></Properties>` },
    { name: 'xl/workbook.xml', data: `${XML}<workbook xmlns="${NS}" xmlns:r="${REL}"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${names.length ? `<definedNames>${names.join('')}</definedNames>` : ''}</workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rId${sheets.length + 2}" Type="${REL}/sharedStrings" Target="sharedStrings.xml"/></Relationships>` },
    { name: 'xl/styles.xml', data: STYLES },
    { name: 'xl/sharedStrings.xml', data: `${XML}<sst xmlns="${NS}" count="${uses}" uniqueCount="${strings.size}">${[...strings.keys()].map((s) => `<si><t xml:space="preserve">${esc(s)}</t></si>`).join('')}</sst>` },
    ...parts,
  ], about.when);
}
