'use strict';
/* Draws a placement report as an Excel workbook: a Summary sheet, then one
   sheet for each section, with real numbers, dates and percentages. */
const { buildZip, xmlEsc } = require('./export');
const { COLLEGE } = require('../config');
const { NOT_RECORDED } = require('./placementReports');
const { localDay } = require('./academicYear');

/* Styles, in the order of <cellXfs> below. Each data style has a bold twin for totals. */
const FORMATS = { text: 0, int: 3, num: 164, pct: 165, lpa: 166, cgpa: 2, date: 167, month: 168, year: 1, points: 169, none: 0 };
const NAMES = Object.keys(FORMATS);
const FIXED = 6;            // plain, title, heading, muted, warning, bold label
const styleOf = (type, total) => FIXED + NAMES.indexOf(type) * 2 + (total ? 1 : 0);

const clean = (v) => xmlEsc(String(v ?? '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, ''));
const letter = (i) => { let s = ''; for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
/** Days since Excel's day zero. */
const serial = (day) => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 864e5);

class Sheet {
  constructor(widths, { freeze = 0, filter = null } = {}) { this.widths = widths; this.rows = []; this.freeze = freeze; this.filter = filter; this.merges = []; }
  text(ref, v, s) { return v === '' || v === null || v === undefined ? `<c r="${ref}" s="${s}"/>` : `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${clean(v)}</t></is></c>`; }
  row(cells, height) {
    const r = this.rows.length + 1;
    this.rows.push(`<row r="${r}"${height ? ` ht="${height}" customHeight="1"` : ''}>${cells.map((c, i) => (c === undefined ? '' : c(`${letter(i)}${r}`))).join('')}</row>`);
    return r;
  }
  line(text, s, height) { const r = this.row([(ref) => this.text(ref, text, s)], height); this.merges.push(`A${r}:${letter(this.widths.length - 1)}${r}`); }
  cell(v, type, total) {
    return (ref) => {
      if (v === null || v === undefined) return this.text(ref, NOT_RECORDED, 3);
      if (v === '-') return this.text(ref, '\u2014', 3);
      if (type === 'text' || typeof v === 'string' && !['date', 'month'].includes(type)) return this.text(ref, v, total ? 5 : styleOf('text'));
      if (type === 'date' || type === 'month') return /^\d{4}-\d{2}-\d{2}$/.test(v) ? `<c r="${ref}" s="${styleOf(type, total)}"><v>${serial(v)}</v></c>` : this.text(ref, v, total ? 5 : styleOf('text'));
      return `<c r="${ref}" s="${styleOf(type, total)}"><v>${type === 'pct' || type === 'points' ? v / 100 : v}</v></c>`;
    };
  }
  xml() {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" showGridLines="0">${this.freeze ? `<pane ySplit="${this.freeze}" topLeftCell="A${this.freeze + 1}" activePane="bottomLeft" state="frozen"/>` : ''}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${this.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${this.rows.join('')}</sheetData>${this.filter ? `<autoFilter ref="${this.filter}"/>` : ''}${this.merges.length ? `<mergeCells count="${this.merges.length}">${this.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>&amp;LMESKC Placement Portal&amp;RPage &amp;P of &amp;N</oddFooter></headerFooter></worksheet>`;
  }
}

const unitType = (unit) => ({ count: 'int', percent: 'pct', lpa: 'lpa' }[unit]);

function sectionSheet(section, report) {
  const widths = section.columns.map((c, i) => {
    let n = c.label.length + 4;                                     // room for the filter arrow
    for (const r of section.rows.slice(0, 400)) { const v = (r.cells || r)[i]; if (typeof v === 'string' && c.type === 'text') n = Math.max(n, v.length + 2); }
    return Math.min(52, Math.max(n, c.type === 'lpa' || c.type === 'mixed' ? 15 : 12));
  });
  const sheet = new Sheet(widths);
  sheet.line(section.title, 1, 24);
  sheet.line(`${report.title}. ${report.filters.map(([k, v]) => `${k}: ${v}`).join('; ')}`, 3);
  if (report.warnings.length) sheet.line(report.warnings[0], 4);
  const head = sheet.row(section.columns.map(c => (ref) => sheet.text(ref, c.label, 2)), 20);
  sheet.freeze = head;
  for (const r of section.rows) {
    if (section.comparison) {
      const t = unitType(r.unit);
      sheet.row([sheet.cell(r.cells[0], 'text'), sheet.cell(r.cells[1], t), sheet.cell(r.cells[2], t), sheet.cell(r.cells[3] ?? '-', t === 'pct' ? 'points' : t), sheet.cell(r.cells[4] ?? '-', 'points')]);
    } else sheet.row(r.map((v, i) => sheet.cell(v, section.columns[i].type)));
  }
  if (!section.rows.length) sheet.line('No records match the filters.', 3);
  else if (!section.comparison) sheet.filter = `A${head}:${letter(widths.length - 1)}${head + section.rows.length}`;
  if (section.total && section.rows.length) sheet.row(section.total.map((v, i) => sheet.cell(v, section.columns[i].type, true)));
  if (section.note) { sheet.row([]); sheet.line(section.note, 3, Math.max(15, 15 * Math.ceil(section.note.length / Math.max(40, widths.reduce((a, b) => a + b, 0))))); }
  return sheet;
}

function summarySheet(report) {
  const sheet = new Sheet([34, 24, 62]);
  sheet.line(COLLEGE.name, 1, 26);
  sheet.line(COLLEGE.place, 3);
  sheet.line(report.title, 1, 26);
  for (const w of report.warnings) sheet.line(w, 4, 30);
  sheet.row([]);
  const bold = (t) => (ref) => sheet.text(ref, t, 5);
  sheet.row([bold('Generated on'), sheet.cell(localDay(report.generated_at.toISOString()), 'date')]);
  for (const [k, v] of report.filters) sheet.row([bold(k), sheet.cell(v, 'text')]);
  sheet.row([]);
  sheet.row(['Measure', 'Value', 'Note'].map(t => (ref) => sheet.text(ref, t, 2)), 20);
  for (const m of report.metrics) sheet.row([sheet.cell(m.label, 'text'), sheet.cell(m.value, m.type), sheet.cell(m.note, 'text')]);
  sheet.row([]);
  sheet.line('What the figures mean', 5);
  for (const d of report.definitions) sheet.line(d, 3, d.length > 118 ? 30 : 15);
  return sheet;
}

const stylesXml = () => {
  const xf = (num, font, fill, border, align = '') => `<xf numFmtId="${num}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"${align ? ` applyAlignment="1">${align}</xf>` : '/>'}`;
  const wrap = '<alignment vertical="top" wrapText="1"/>';
  const list = [xf(0, 0, 0, 0), xf(0, 1, 0, 0, '<alignment vertical="center"/>'), xf(0, 2, 2, 1, '<alignment vertical="center"/>'), xf(0, 3, 0, 0, wrap), xf(0, 4, 0, 0, wrap), xf(0, 5, 0, 0)];
  for (const n of NAMES) list.push(xf(FORMATS[n], 0, 0, 1, n === 'text' ? '<alignment horizontal="left"/>' : ''), xf(FORMATS[n], 5, 3, 2));
  const font = (size, colour, bold) => `<font>${bold ? '<b/>' : ''}<sz val="${size}"/><color rgb="FF${colour}"/><name val="Calibri"/></font>`;
  const fill = (c) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/></patternFill></fill>`;
  const line = (style, colour) => `<${style} style="thin"><color rgb="FF${colour}"/></${style}>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="6"><numFmt numFmtId="164" formatCode="0.0"/><numFmt numFmtId="165" formatCode="0.0%"/><numFmt numFmtId="166" formatCode="&quot;\u20b9&quot;0.00&quot; LPA&quot;"/><numFmt numFmtId="167" formatCode="dd\\-mmm\\-yyyy"/><numFmt numFmtId="168" formatCode="mmm\\ yyyy"/><numFmt numFmtId="169" formatCode="+0.0%;\\-0.0%;0.0%"/></numFmts>
<fonts count="6">${font(11, '1F2937')}${font(16, '0B1F3A', true)}${font(11, 'FFFFFF', true)}${font(10, '5B6677')}${font(11, '9A5B00', true)}${font(11, '0B1F3A', true)}</fonts>
<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill('0A45AD')}${fill('E8F0FE')}</fills>
<borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/>${line('bottom', 'DCE3EC')}<diagonal/></border><border><left/><right/>${line('top', '0A45AD')}<bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${list.length}">${list.join('')}</cellXfs></styleSheet>`;
};

function buildReportXlsx(report) {
  const sheets = [['Summary', summarySheet(report)], ...report.sections.map(s => [s.name.slice(0, 31), sectionSheet(s, report)])];
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const names = sheets.map(([n, s], i) => (s.filter ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${xmlEsc(n)}'!${s.filter.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')}</definedName>` : '')
    + (s.freeze ? `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${xmlEsc(n)}'!$${s.freeze}:$${s.freeze}</definedName>` : '')).join('');
  return buildZip([
    { name: '[Content_Types].xml', data: `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>` },
    { name: '_rels/.rels', data: `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: 'xl/workbook.xml', data: `${head}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${rel}"><sheets>${sheets.map(([n], i) => `<sheet name="${xmlEsc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${names ? `<definedNames>${names}</definedNames>` : ''}</workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>` },
    { name: 'xl/styles.xml', data: stylesXml() },
    ...sheets.map(([, s], i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: s.xml() }))
  ]);
}

module.exports = { buildReportXlsx };
