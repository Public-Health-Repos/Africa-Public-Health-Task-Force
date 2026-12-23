"""Builds the Word version of the situation report template.
   python3 scripts/build-templates.py   (needs python-docx)"""
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

GREEN, GREY = RGBColor(0x0E, 0x5A, 0x48), RGBColor(0x6F, 0x7A, 0x74)
doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Cm(21), Cm(29.7)
sec.left_margin = sec.right_margin = Cm(2); sec.top_margin = sec.bottom_margin = Cm(1.8)
st = doc.styles['Normal']; st.font.name = 'Calibri'; st.font.size = Pt(10.5)
st.paragraph_format.space_after = Pt(4)

def shade(cell, hex_):
    tcPr = cell._tc.get_or_add_tcPr(); shd = OxmlElement('w:shd')
    shd.set(qn('w:val'), 'clear'); shd.set(qn('w:color'), 'auto'); shd.set(qn('w:fill'), hex_); tcPr.append(shd)

def heading(text):
    p = doc.add_paragraph(); p.paragraph_format.space_before = Pt(12); p.paragraph_format.space_after = Pt(4)
    r = p.add_run(text); r.bold = True; r.font.size = Pt(13); r.font.color.rgb = GREEN
    pPr = p._p.get_or_add_pPr(); bdr = OxmlElement('w:pBdr'); b = OxmlElement('w:bottom')
    for k, v in (('val', 'single'), ('sz', '6'), ('space', '2'), ('color', '0E5A48')): b.set(qn('w:' + k), v)
    bdr.append(b); pPr.append(bdr)

def bullet(label='', hint=''):
    p = doc.add_paragraph(style='List Bullet')
    if label: p.add_run(label + ' ').bold = True
    if hint:
        r = p.add_run(hint); r.italic = True; r.font.color.rgb = GREY
    return p

p = doc.add_paragraph(); r = p.add_run('SITUATION REPORT'); r.bold = True; r.font.size = Pt(9); r.font.color.rgb = GREY
p = doc.add_paragraph(); r = p.add_run('[Disease] outbreak, [District / Country]'); r.bold = True; r.font.size = Pt(20)
p.paragraph_format.space_after = Pt(2)
p = doc.add_paragraph(); r = p.add_run('Situation Report No. [n]'); r.font.size = Pt(13); r.font.color.rgb = GREEN

t = doc.add_table(rows=2, cols=3); t.style = 'Table Grid'; t.alignment = WD_TABLE_ALIGNMENT.CENTER
for i, (k, v) in enumerate((('Reporting period', '[date] to [date]'), ('Issued', '[date]'), ('Prepared by', '[team]'))):
    c = t.cell(0, i); c.text = ''; rr = c.paragraphs[0].add_run(k.upper()); rr.bold = True; rr.font.size = Pt(8); rr.font.color.rgb = GREY; shade(c, 'EFEADF')
    t.cell(1, i).text = v

heading('1. Highlights')
for h in ('One sentence: what changed since the last report', 'Cases and deaths this period; cumulative totals', 'Most important response action', 'Most important gap'): bullet(hint='[' + h + ']')

heading('2. Epidemiological summary')
t = doc.add_table(rows=5, cols=3); t.style = 'Table Grid'
for i, h in enumerate(('', 'This period', 'Cumulative')):
    c = t.cell(0, i); c.text = ''; rr = c.paragraphs[0].add_run(h); rr.bold = True; shade(c, 'EFEADF')
for i, row in enumerate(('Suspected cases', 'Confirmed cases', 'Deaths (case fatality)', 'Districts affected'), 1):
    t.cell(i, 0).text = row
for row in t.rows:
    row.cells[0].width = Cm(7); row.cells[1].width = Cm(5); row.cells[2].width = Cm(5)
doc.add_paragraph()
bullet('Time:', 'attach the epidemic curve by date of onset. State the date of onset of the first and the most recent case.')
bullet('Place:', 'list affected areas with attack rates per 10,000. Attach a map if available.')
bullet('Person:', 'age and sex distribution; high-risk groups.')
bullet('Data quality:', 'share of cases with date of onset, laboratory result and outcome recorded.')

heading('3. Response')
for l in ('Coordination:', 'Surveillance and laboratory:', 'Case management and infection prevention:', 'Water, sanitation and hygiene / vector control:', 'Vaccination:', 'Risk communication and community engagement:'): bullet(l)

heading('4. Gaps and constraints')
bullet(); bullet()
heading('5. Next steps')
t = doc.add_table(rows=4, cols=3); t.style = 'Table Grid'
for i, h in enumerate(('Action', 'Who', 'By when')):
    c = t.cell(0, i); c.text = ''; rr = c.paragraphs[0].add_run(h); rr.bold = True; shade(c, 'EFEADF')
for row in t.rows:
    row.cells[0].width = Cm(10); row.cells[1].width = Cm(4); row.cells[2].width = Cm(3)

f = sec.footer.paragraphs[0]; f.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = f.add_run('Template by the Africa Public Health Task Force, CC BY 4.0. Replace the text in [brackets]; delete this line if you wish.'); r.font.size = Pt(8); r.font.color.rgb = GREY
from datetime import datetime
pr = doc.core_properties
pr.title, pr.author, pr.comments, pr.language = 'Situation report template', 'Africa Public Health Task Force', '', 'en-GB'
pr.created = pr.modified = datetime.now()
doc.save('public/uploads/templates/situation-report-template.docx')
print('written')
