'use strict';
/* Draws a placement report as an A4 PDF: college name, report title, date and
   filters, the main figures, then every table with its headings repeated on
   each page, and "Page 1 of 4" at the foot. */
const { PdfBuilder } = require('./export');
const { toWinAnsi, textWidth } = require('./certificatePdf');
const { COLLEGE } = require('../config');
const { NOT_RECORDED } = require('./placementReports');
const { localDay } = require('./academicYear');

const NAVY = [0.043, 0.122, 0.227];
const BLUE = [0.039, 0.271, 0.678];
const PALE = [0.91, 0.94, 0.996];
const ZEBRA = [0.973, 0.98, 0.99];
const LINE = [0.86, 0.89, 0.93];
const INK = [0.12, 0.16, 0.22];
const GREY = [0.35, 0.4, 0.47];
const AMBER = [0.6, 0.36, 0];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const dayText = (d) => `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
function show(v, type) {
  if (v === null || v === undefined) return NOT_RECORDED;
  if (type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return dayText(v);
  if (type === 'month' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return `${MONTHS[Number(v.slice(5, 7)) - 1]} ${v.slice(0, 4)}`;
  if (typeof v !== 'number') return String(v);
  if (type === 'pct') return `${v.toFixed(1)}%`;
  if (type === 'points') return `${v > 0 ? '+' : ''}${v.toFixed(1)} points`;
  if (type === 'lpa') return `Rs. ${v.toFixed(2)} LPA`;
  if (type === 'cgpa') return v.toFixed(2);
  if (type === 'num') return v.toFixed(1);
  return type === 'year' ? String(v) : v.toLocaleString('en-IN');
}
const signed = (v, type) => (typeof v === 'number' && v > 0 && type !== 'points' ? `+${show(v, type)}` : show(v, type));

class ReportPdf extends PdfBuilder {
  constructor(report) {
    super({ footer: false, winAnsi: true, title: `${report.title} - ${COLLEGE.name}`, author: COLLEGE.name });
    this.report = report;
    if (report.landscape) [this.width, this.height] = [this.height, this.width];
    this.right = this.width - this.margin;
    this.room = this.right - this.margin;
    this.y = this.height;
  }

  encode(text) { return toWinAnsi(text).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)'); }

  /** Breaks words to a width measured from the real letter widths; a word too long for the line is cut. */
  wrap(text, width, font, size) {
    const lines = [];
    let line = '';
    for (let word of String(text ?? '').split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (textWidth(next, font, size) <= width) { line = next; continue; }
      if (line) lines.push(line);
      while (textWidth(word, font, size) > width && word.length > 1) {
        let n = word.length - 1;
        while (n > 1 && textWidth(word.slice(0, n), font, size) > width) n -= 1;
        lines.push(word.slice(0, n)); word = word.slice(n);
      }
      line = word;
    }
    if (line) lines.push(line);
    return lines.length ? lines : [''];
  }

  para(text, { font = 'F1', size = 9, rgb = GREY, leading = 12.5, x = this.margin, width = this.room } = {}) {
    for (const l of this.wrap(text, width, font, size)) { this.need(leading); this.drawText(l, x, this.y, { font, size, rgb }); this.y -= leading; }
  }

  /** A new page, unless this much height is left. */
  need(h) {
    if (this.y - h >= this.margin + 8) return false;
    this.newPage();
    this.drawText(this.report.title, this.margin, this.height - 34, { font: 'F2', size: 8.5, rgb: BLUE });
    const c = COLLEGE.name;
    this.drawText(c, this.right - textWidth(c, 'F1', 8.5), this.height - 34, { size: 8.5, rgb: GREY });
    this.drawLine(this.margin, this.height - 41, this.right, this.height - 41, 0.6, LINE);
    this.y = this.height - 60;
    return true;
  }

  cover() {
    const r = this.report;
    this.fillRect(0, this.height - 92, this.width, 92, NAVY);
    this.fillRect(0, this.height - 96, this.width, 4, [0.031, 0.4, 1]);
    this.drawText(COLLEGE.name, this.margin, this.height - 36, { font: 'F2', size: 16, rgb: [1, 1, 1] });
    this.drawText(`${COLLEGE.place}  |  Placement Cell`, this.margin, this.height - 52, { size: 9, rgb: [0.78, 0.86, 0.97] });
    this.drawText(r.title, this.margin, this.height - 76, { font: 'F2', size: 13, rgb: [0.72, 0.85, 1] });
    this.y = this.height - 118;
    const made = `${dayText(localDay(r.generated_at.toISOString()))}, ${r.generated_at.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' })}`;
    for (const [k, v] of [['Generated on', made], ...r.filters]) {
      const label = `${k}:`;
      this.drawText(label, this.margin, this.y, { font: 'F2', size: 9, rgb: INK });
      this.para(v, { x: this.margin + 82, width: this.room - 82, rgb: INK });
      this.y -= 1;
    }
    for (const w of r.warnings) {
      const lines = this.wrap(w, this.room - 20, 'F2', 9);
      this.need(lines.length * 12 + 16);
      this.fillRect(this.margin, this.y - lines.length * 12 - 4, this.room, lines.length * 12 + 10, [1, 0.957, 0.86]);
      this.y -= 6;
      for (const l of lines) { this.drawText(l, this.margin + 10, this.y, { font: 'F2', size: 9, rgb: AMBER }); this.y -= 12; }
      this.y -= 10;
    }
    this.y -= 4;
    this.cards(r.metrics);
  }

  /** The main figures, in boxes. */
  cards(metrics) {
    const per = this.report.landscape ? 5 : 3;
    const gap = 8;
    const w = (this.room - gap * (per - 1)) / per;
    for (let i = 0; i < metrics.length; i += per) {
      const row = metrics.slice(i, i + per).map(m => ({ ...m, lines: m.note ? this.wrap(m.note, w - 18, 'F1', 7.5) : [] }));
      const h = 42 + Math.max(...row.map(m => m.lines.length)) * 9.5;
      this.need(h + gap);
      row.forEach((m, j) => {
        const x = this.margin + j * (w + gap);
        this.fillRect(x, this.y - h, w, h, PALE);
        this.fillRect(x, this.y - h, 2.5, h, BLUE);
        this.drawText(m.label, x + 10, this.y - 14, { size: 8, rgb: GREY });
        const v = show(m.value, m.type);
        this.drawText(v, x + 10, this.y - 32, { font: 'F2', size: m.value === null ? 11 : 14, rgb: NAVY });
        m.lines.forEach((l, k) => this.drawText(l, x + 10, this.y - 43 - k * 9.5, { size: 7.5, rgb: GREY }));
      });
      this.y -= h + gap;
    }
    this.y -= 8;
  }

  table(section) {
    const size = 8;
    const lead = 10;
    const cols = section.columns;
    const sum = cols.reduce((t, c) => t + (c.w || 1), 0);
    const wanted = cols.map(c => ((c.w || 1) / sum) * this.room);
    // No column is narrower than its longest word; the wide ones give up the room.
    const least = cols.map((c, i) => {
      let w = Math.max(...c.label.split(' ').map(t => textWidth(t, 'F2', size)));
      const cells = section.rows.map(r => (section.comparison ? this.compared(r) : r)[i]);
      if (section.total) cells.push(section.total[i]);
      for (const v of new Set(cells.map(x => show(x, c.type)))) for (const t of v.split(' ')) w = Math.max(w, textWidth(t, 'F2', size));
      return Math.min(w + 9, 150);
    });
    const short = wanted.reduce((t, w, i) => t + Math.max(0, least[i] - w), 0);
    const spare = wanted.reduce((t, w, i) => t + Math.max(0, w - least[i]), 0);
    const widths = wanted.map((w, i) => (w < least[i] ? least[i] : w - (w - least[i]) * Math.min(1, short / (spare || 1))));
    const isText = (c) => ['text', 'month'].includes(c.type);
    const paint = (cells, { font = 'F1', rgb = INK, back = null, rule = LINE } = {}) => {
      const lines = cells.map((t, i) => this.wrap(t, widths[i] - 8, font, size));
      const h = Math.max(...lines.map(l => l.length)) * lead + 6;
      return { h, draw: () => {
        if (back) this.fillRect(this.margin, this.y - h, this.room, h, back);
        let x = this.margin;
        lines.forEach((l, i) => {
          l.forEach((t, k) => this.drawText(t, isText(cols[i]) ? x + 4 : x + widths[i] - 4 - textWidth(t, font, size), this.y - 10.5 - k * lead, { font, size, rgb }));
          x += widths[i];
        });
        this.drawLine(this.margin, this.y - h, this.right, this.y - h, 0.4, rule);
        this.y -= h;
      } };
    };
    const head = paint(cols.map(c => c.label), { font: 'F2', rgb: [1, 1, 1], back: BLUE });

    // The title never stands alone at the foot of a page.
    this.need(24 + head.h + 34);
    this.y -= 6;
    this.drawText(section.title, this.margin, this.y, { font: 'F2', size: 11.5, rgb: NAVY });
    this.y -= 9;
    if (!section.rows.length) { this.y -= 8; this.para('No records match the filters.'); this.y -= 10; return; }
    head.draw();
    section.rows.forEach((r, n) => {
      const cells = section.comparison ? this.compared(r) : r.map((v, i) => show(v, cols[i].type));
      const row = paint(cells, { back: n % 2 ? ZEBRA : null });
      if (this.need(row.h)) head.draw();
      row.draw();
    });
    if (section.total) {
      const row = paint(section.total.map((v, i) => show(v, cols[i].type)), { font: 'F2', rgb: NAVY, back: PALE, rule: BLUE });
      if (this.need(row.h)) head.draw();
      row.draw();
    }
    this.y -= 12;
    if (section.note) this.para(section.note, { size: 8, leading: 10.5 });
    this.y -= 12;
  }

  compared({ unit, cells: [label, before, now, difference, growth] }) {
    const t = { count: 'int', percent: 'pct', lpa: 'lpa' }[unit];
    return [label, show(before, t), show(now, t), difference === null ? '-' : signed(difference, t === 'pct' ? 'points' : t), growth === null ? '-' : signed(growth, 'pct')];
  }

  finish() {
    this.need(24 + this.report.definitions.length * 12);
    this.y -= 6;
    this.drawText('What the figures mean', this.margin, this.y, { font: 'F2', size: 10, rgb: NAVY });
    this.y -= 14;
    for (const d of this.report.definitions) { this.para(d, { size: 8, leading: 10.5 }); this.y -= 2; }
    this.pages.push(this.current.join('\n'));
    const total = this.pages.length;
    this.pages.forEach((_, i) => {
      this.current = [];
      const page = `Page ${i + 1} of ${total}`;
      this.drawLine(this.margin, 34, this.right, 34, 0.6, LINE);
      this.drawText('MESKC Placement Portal', this.margin, 22, { size: 8, rgb: GREY });
      this.drawText(page, this.right - textWidth(page, 'F1', 8), 22, { size: 8, rgb: GREY });
      this.pages[i] += `\n${this.current.join('\n')}`;
    });
    this.current = [];
    return this.build();
  }
}

function buildReportPdf(report) {
  const pdf = new ReportPdf(report);
  pdf.cover();
  for (const s of report.sections) pdf.table(s);
  return pdf.finish();
}

module.exports = { buildReportPdf };
