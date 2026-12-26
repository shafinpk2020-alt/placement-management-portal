'use strict';
const zlib = require('zlib');

/* ==========================================================================
   Pure-Node PDF 1.4 Generator (A4, multi-page, Helvetica/Courier)
   ========================================================================== */
function cleanPdfText(str) {
  return String(str ?? '')
    .replace(/\r?\n/g, ' ')
    .replace(/[•●▪]/g, '-')
    .replace(/[–—]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/₹/g, 'Rs. ')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapText(text, maxChars) {
  const words = String(text ?? '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let line = '';
  for (const w of words) {
    if (!line) {
      line = w;
    } else if (line.length + 1 + w.length <= maxChars) {
      line += ' ' + w;
    } else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

class PdfBuilder {
  /** options: footer (false for none), serif (Times for F1 and F2), winAnsi (accents, dashes, bullets), title, author */
  constructor(options = {}) {
    this.options = options;
    this.width = 595.28;
    this.height = 841.89;
    this.margin = 44;
    this.pages = [];
    this.current = [];
    this.y = this.height - this.margin;
    this.newPage();
  }

  newPage() {
    if (this.current.length) this.pages.push(this.current.join('\n'));
    this.current = [];
    this.y = this.height - this.margin;
  }

  ensureSpace(needed) {
    if (this.y - needed < this.margin + 18) {
      this.newPage();
    }
  }

  setFill(r, g, b) {
    this.current.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`);
  }

  setStroke(r, g, b) {
    this.current.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG`);
  }

  fillRect(x, yBottom, w, h, rgb) {
    this.current.push('q');
    this.setFill(rgb[0], rgb[1], rgb[2]);
    this.current.push(`${x.toFixed(2)} ${yBottom.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
    this.current.push('Q');
  }

  drawLine(x1, y1, x2, y2, width = 0.75, rgb = [0.82, 0.84, 0.82]) {
    this.current.push('q');
    this.setStroke(rgb[0], rgb[1], rgb[2]);
    this.current.push(`${width.toFixed(2)} w`);
    this.current.push(`${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`);
    this.current.push('Q');
  }

  encode(text) { return cleanPdfText(text); }

  drawText(text, x, y, { font = 'F1', size = 10, rgb = [0.09, 0.14, 0.11] } = {}) {
    this.current.push('BT');
    this.current.push(`/${font} ${size} Tf`);
    this.setFill(rgb[0], rgb[1], rgb[2]);
    this.current.push(`1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm`);
    this.current.push(`(${this.encode(text)}) Tj`);
    this.current.push('ET');
  }

  addParagraph(text, { font = 'F1', size = 10, leading = 14, x = this.margin, maxWidth = 507, rgb = [0.18, 0.22, 0.20] } = {}) {
    if (!text) return;
    const paras = String(text).split(/\r?\n/);
    const approxChars = Math.max(20, Math.floor(maxWidth / (size * 0.52)));
    for (const p of paras) {
      const lines = wrapText(p, approxChars);
      if (!lines.length) {
        this.y -= leading * 0.6;
        continue;
      }
      for (const l of lines) {
        this.ensureSpace(leading);
        this.drawText(l, x, this.y, { font, size, rgb });
        this.y -= leading;
      }
    }
  }

  addSectionTitle(title, accentRgb = [0.106, 0.420, 0.329]) {
    this.ensureSpace(26);
    this.y -= 6;
    this.drawText(title.toUpperCase(), this.margin, this.y, { font: 'F2', size: 9.5, rgb: accentRgb });
    this.y -= 5;
    this.drawLine(this.margin, this.y, this.width - this.margin, this.y, 1, accentRgb);
    this.y -= 13;
  }

  addTable(headers, rows, colWidths) {
    const rowH = 18;
    const startX = this.margin;
    const totalW = colWidths.reduce((a, b) => a + b, 0);

    const drawHeader = () => {
      this.ensureSpace(rowH * 2);
      this.fillRect(startX, this.y - rowH + 4, totalW, rowH, [0.91, 0.94, 0.92]);
      let cx = startX + 4;
      headers.forEach((h, i) => {
        const maxCh = Math.max(4, Math.floor((colWidths[i] - 8) / 4.8));
        this.drawText(String(h).slice(0, maxCh), cx, this.y - 9, { font: 'F2', size: 8.2, rgb: [0.1, 0.2, 0.16] });
        cx += colWidths[i];
      });
      this.y -= rowH;
    };

    drawHeader();

    rows.forEach((row, idx) => {
      if (this.y - rowH < this.margin + 18) {
        this.newPage();
        drawHeader();
      }
      if (idx % 2 === 1) {
        this.fillRect(startX, this.y - rowH + 4, totalW, rowH, [0.97, 0.97, 0.96]);
      }
      let cx = startX + 4;
      row.forEach((cell, i) => {
        const maxCh = Math.max(4, Math.floor((colWidths[i] - 8) / 4.6));
        const str = String(cell ?? '').replace(/\s+/g, ' ');
        const clipped = str.length > maxCh ? str.slice(0, maxCh - 2) + '..' : str;
        this.drawText(clipped, cx, this.y - 9, { font: 'F1', size: 8.2, rgb: [0.14, 0.18, 0.16] });
        cx += colWidths[i];
      });
      this.drawLine(startX, this.y - rowH + 4, startX + totalW, this.y - rowH + 4, 0.4, [0.88, 0.89, 0.88]);
      this.y -= rowH;
    });
    this.y -= 8;
  }

  build() {
    if (this.current.length) {
      this.pages.push(this.current.join('\n'));
      this.current = [];
    }

    const objects = [];
    const addObj = (body) => {
      objects.push(body);
      return objects.length;
    };

    const { footer: withFooter = true, serif, winAnsi, title, author } = this.options;
    const enc = winAnsi ? ' /Encoding /WinAnsiEncoding' : '';
    const f1 = addObj(`<< /Type /Font /Subtype /Type1 /BaseFont /${serif ? 'Times-Roman' : 'Helvetica'}${enc} >>`);
    const f2 = addObj(`<< /Type /Font /Subtype /Type1 /BaseFont /${serif ? 'Times-Bold' : 'Helvetica-Bold'}${enc} >>`);
    const f3 = addObj(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique${enc} >>`);
    const f4 = addObj(`<< /Type /Font /Subtype /Type1 /BaseFont /Courier${enc} >>`);

    const pagesObjId = addObj(''); // placeholder
    const pageIds = [];

    for (let i = 0; i < this.pages.length; i++) {
      const footer = !withFooter ? '' : `\nBT /F1 8 Tf 0.45 0.48 0.46 rg 1 0 0 1 ${this.margin} 24 Tm (MESKC Placement & Career Portal - Page ${i + 1} of ${this.pages.length}) Tj ET`;
      const stream = this.pages[i] + footer;
      const contentId = addObj(`<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`);
      const pageId = addObj(
        `<< /Type /Page /Parent ${pagesObjId} 0 R /MediaBox [0 0 ${this.width} ${this.height}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R /F3 ${f3} 0 R /F4 ${f4} 0 R >> >> /Contents ${contentId} 0 R >>`
      );
      pageIds.push(pageId);
    }

    objects[pagesObjId - 1] = `<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
    const catalogId = addObj(`<< /Type /Catalog /Pages ${pagesObjId} 0 R >>`);
    const infoId = title ? addObj(`<< /Title (${this.encode(title)}) /Author (${this.encode(author)}) >>`) : 0;

    const chunks = ['%PDF-1.4\n'];
    const offsets = [0];
    let pos = Buffer.byteLength(chunks[0], 'latin1');

    for (let i = 0; i < objects.length; i++) {
      offsets.push(pos);
      const entry = `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
      chunks.push(entry);
      pos += Buffer.byteLength(entry, 'latin1');
    }

    const xrefStart = pos;
    chunks.push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
    for (let i = 1; i <= objects.length; i++) {
      chunks.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
    }
    chunks.push(`trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R${infoId ? ` /Info ${infoId} 0 R` : ''} >>\nstartxref\n${xrefStart}\n%%EOF`);
    return Buffer.from(chunks.join(''), 'latin1');
  }
}

/* ==========================================================================
   Assessment Report PDF Builder
   ========================================================================== */
function buildAssessmentReportPdf({ assessment, summary, results, subjectBreakdown }) {
  const pdf = new PdfBuilder();
  pdf.fillRect(0, pdf.height - 82, pdf.width, 82, [0.055, 0.11, 0.09]);
  pdf.drawText('M.E.S Kalladi College (Autonomous) - Assessment Report', pdf.margin, pdf.height - 32, { font: 'F2', size: 14, rgb: [1, 1, 1] });
  pdf.drawText(assessment.title, pdf.margin, pdf.height - 52, { font: 'F2', size: 11.5, rgb: [0.88, 0.58, 0.06] });
  pdf.drawText(`Category: ${assessment.category_name}  |  Total Marks: ${assessment.total_marks}  |  Pass Marks: ${assessment.passing_marks}`, pdf.margin, pdf.height - 68, { font: 'F1', size: 8.5, rgb: [0.84, 0.90, 0.88] });
  pdf.y = pdf.height - 102;

  pdf.addSectionTitle('Performance Summary');
  pdf.addParagraph(
    `Total Attempts: ${summary.total_attempts}   |   Passed: ${summary.passed_count} (${summary.pass_percentage}%)   |   Highest Score: ${summary.highest_marks} / ${assessment.total_marks}   |   Average Score: ${summary.average_marks}`,
    { font: 'F2', size: 9.5, leading: 15 }
  );

  if (subjectBreakdown && subjectBreakdown.length) {
    pdf.addSectionTitle('Subject-wise Accuracy');
    pdf.addTable(
      ['Subject', 'Responses', 'Correct', 'Accuracy %'],
      subjectBreakdown.map(s => [s.subject, s.total_answers, s.correct_answers, `${s.accuracy_pct}%`]),
      [237, 90, 90, 90]
    );
  }

  pdf.addSectionTitle('Student-wise Results');
  if (results.length) {
    pdf.addTable(
      ['Student Name', 'Roll No', 'Department', 'Marks', '%', 'Status', 'Submitted'],
      results.map(r => [
        r.student_name,
        r.roll_no || '-',
        r.department || '-',
        `${r.obtained_marks}/${r.total_marks}`,
        `${r.percentage}%`,
        r.passed ? 'PASS' : 'FAIL',
        String(r.evaluated_at || '').slice(0, 10)
      ]),
      [125, 72, 110, 56, 40, 44, 60]
    );
  } else {
    pdf.addParagraph('No student attempts recorded yet.');
  }

  return pdf.build();
}

/* ==========================================================================
   Pure-Node Genuine .xlsx Generator (OpenXML + ZIP Store/Deflate)
   ========================================================================== */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const raw = Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'utf8');
    const compressed = zlib.deflateRawSync(raw);
    const crc = crc32(raw);

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);

    localParts.push(local, compressed);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);
    centralParts.push(central);

    offset += local.length + compressed.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

function xmlEsc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function colRef(idx) {
  let s = '';
  let n = idx + 1;
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function buildWorksheetXml(rows) {
  const lines = rows.map((row, rIdx) => {
    const cells = row.map((val, cIdx) => {
      const ref = `${colRef(cIdx)}${rIdx + 1}`;
      const style = rIdx === 0 ? ' s="1"' : '';
      if (typeof val === 'number' && Number.isFinite(val)) {
        return `<c r="${ref}"${style}><v>${val}</v></c>`;
      }
      return `<c r="${ref}" t="inlineStr"${style}><is><t>${xmlEsc(val)}</t></is></c>`;
    }).join('');
    return `<row r="${rIdx + 1}">${cells}</row>`;
  }).join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${lines}</sheetData>
</worksheet>`;
}

function buildXlsx(sheets) {
  const entries = [
    {
      name: '[Content_Types].xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('\n  ')}
</Types>`
    },
    {
      name: '_rels/.rels',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
    },
    {
      name: 'xl/workbook.xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${sheets.map((s, i) => `<sheet name="${xmlEsc(String(s.name).slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('\n    ')}
  </sheets>
</workbook>`
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('\n  ')}
  <Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`
    },
    {
      name: 'xl/styles.xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FF0E1C17"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE6EFEA"/></patternFill></fill>
  </fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
  </cellXfs>
</styleSheet>`
    }
  ];

  sheets.forEach((s, i) => {
    entries.push({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      data: buildWorksheetXml(s.rows)
    });
  });

  return buildZip(entries);
}

module.exports = { PdfBuilder, buildAssessmentReportPdf, buildXlsx, buildZip, xmlEsc };
