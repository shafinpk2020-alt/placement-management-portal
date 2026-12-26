'use strict';
/* ==========================================================================
   ATS-friendly resume files: PDF and Word.

   One column, standard headings, real text, standard fonts, no tables, text
   boxes, images, headers or footers. Content and order come from the shared
   buildBlocks(), which the live preview uses too.
   ========================================================================== */
const { PdfBuilder, buildZip, xmlEsc } = require('./export');
const { textWidth, toWinAnsi } = require('./certificatePdf');
const { buildBlocks, templateOf, UNSUPPORTED } = require('../../public/js/shared/resume_ats.js');

const INK = [0.055, 0.11, 0.09];
const BODY = [0.12, 0.16, 0.14];
const SOFT = [0.29, 0.35, 0.32];
const rgbOf = (hex) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
/** The accent at 11% over white, for heading bands. The preview uses the same mix. */
const tintOf = (hex) => rgbOf(hex).map(v => 1 - (1 - v) * 0.11);
const hexOf = (rgb) => rgb.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('').toUpperCase();

const unsupported = new RegExp(UNSUPPORTED.source, 'gu');
const forPdf = (s) => s.replace(/₹\s*/g, 'Rs. ').replace(unsupported, '').replace(/ {2,}/g, ' ').trim();

class ResumePdf extends PdfBuilder {
  /** Width in the font that is really drawn: F1 and F2 are Times in serif templates. */
  measure(text, font, size) {
    return textWidth(text, this.options.serif ? { F1: 'F4', F2: 'F5' }[font] : font, size);
  }

  encode(text) {
    return toWinAnsi(text).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  }

  /** Lines that fit maxWidth; the first may be narrower, to follow a bold label. */
  wrap(text, font, size, maxWidth, firstWidth = maxWidth) {
    const lines = [];
    let line = '';
    const room = () => (lines.length ? maxWidth : firstWidth);
    for (let word of text.split(' ')) {
      if (line && this.measure(`${line} ${word}`, font, size) <= room()) { line += ` ${word}`; continue; }
      if (line) { lines.push(line); line = ''; }
      while (this.measure(word, font, size) > room()) {       // a very long link
        let n = word.length - 1;
        while (n > 1 && this.measure(word.slice(0, n), font, size) > room()) n--;
        if (n < 1) break;
        lines.push(word.slice(0, n));
        word = word.slice(n);
      }
      line = word;
    }
    if (line) lines.push(line);
    return lines;
  }

  write(text, { font = 'F1', size = 10.5, leading = 14, rgb = BODY, indent = 0, hang = 0, centred = false, label = '' } = {}) {
    const x = this.margin + indent;
    const width = this.width - this.margin * 2 - indent;
    const labelW = label ? this.measure(label, 'F2', size) : 0;
    this.wrap(text, font, size, width - hang, width - labelW).forEach((line, i) => {
      this.ensureSpace(leading);
      if (i === 0 && label) this.drawText(label, x, this.y, { font: 'F2', size, rgb });
      const at = centred ? (this.width - this.measure(line, font, size)) / 2 : x + (i === 0 ? labelW : hang);
      this.drawText(line, at, this.y, { font, size, rgb });
      this.y -= leading;
    });
  }
}

const FULL = { margin: 48, top: 56, name: 20, body: 10.5, small: 10, lead: 14, head: 12, before: 9, after: 15 };
const COMPACT = { margin: 42, top: 48, name: 17, body: 10, small: 10, lead: 12.6, head: 11, before: 5, after: 13 };

function buildResumePdf(resume) {
  const t = templateOf(resume.template);
  const z = t.compact ? COMPACT : FULL;
  const accent = rgbOf(t.accent);
  const { centred } = t;
  const blocks = buildBlocks(resume)
    .map(b => ({ ...b, text: forPdf(b.text) }))
    .filter(b => b.text);
  const name = blocks.find(b => b.t === 'name')?.text || 'Resume';
  const pdf = new ResumePdf({ footer: false, winAnsi: true, serif: t.serif, title: `${name} - Resume`, author: name });
  pdf.margin = z.margin;
  pdf.y = pdf.height - z.top;
  const right = pdf.width - pdf.margin;
  const hang = pdf.measure('• ', 'F1', z.body);

  const heading = (raw) => {
    const text = t.caps ? raw.toUpperCase() : raw;
    pdf.ensureSpace(66);                       // never leave a heading alone at the foot of a page
    pdf.y -= z.before;
    if (t.heading === 'band') pdf.fillRect(pdf.margin - 5, pdf.y - 5, right - pdf.margin + 10, z.head + 6, tintOf(t.accent));
    const x = t.heading === 'centred' ? (pdf.width - pdf.measure(text, 'F2', z.head)) / 2 : pdf.margin;
    pdf.drawText(text, x, pdf.y, { font: 'F2', size: z.head, rgb: accent });
    if (t.heading === 'thick') pdf.drawLine(pdf.margin, pdf.y - 6, right, pdf.y - 6, 2, accent);
    if (t.heading === 'line' || t.heading === 'centred') pdf.drawLine(pdf.margin, pdf.y - 5, right, pdf.y - 5, 0.8, accent);
    pdf.y -= z.after + (t.heading === 'plain' ? 1 : 5) + (t.heading === 'thick' ? 1 : 0);
  };

  blocks.forEach((b, i) => {
    const prev = blocks[i - 1]?.t;
    if (b.t === 'name') pdf.write(b.text, { font: 'F2', size: z.name, leading: z.name - 1, rgb: INK, centred });
    else if (b.t === 'headline') pdf.write(b.text, { font: 'F2', size: 11.5, leading: z.lead + 2, rgb: accent, centred });
    else if (b.t === 'contact') pdf.write(b.text, { size: z.small, leading: z.lead, rgb: SOFT, centred });
    else if (b.t === 'head') heading(b.text);
    else if (b.t === 'title') {
      if (prev !== 'head') pdf.y -= t.compact ? 2 : 4;
      pdf.ensureSpace(42);                     // keep it with the lines it introduces
      pdf.write(b.text, { font: 'F2', size: z.body + 0.5, leading: z.lead, rgb: INK });
    } else if (b.t === 'meta') pdf.write(b.text, { size: z.small, leading: z.lead - 0.5, rgb: SOFT });
    else if (b.t === 'bullet') pdf.write(`• ${b.text}`, { size: z.body, leading: z.lead, indent: 6, hang });
    else pdf.write(b.text, { size: z.body, leading: z.lead, label: b.label });
  });
  return pdf.build();
}

/* ------------------------------------------------------------------ Word */
const xmlText = (s) => xmlEsc(s.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, ''));
const run = (text, bold) => `<w:r>${bold ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t xml:space="preserve">${xmlText(text)}</w:t></w:r>`;
const W_NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const STYLE_OF = { name: 'Title', headline: 'Subtitle', contact: 'Contact', head: 'Heading1', title: 'Heading2', meta: 'Details', bullet: 'ListBullet', text: 'Normal' };

function buildResumeDocx(resume) {
  const t = templateOf(resume.template);
  const hex = t.accent.slice(1).toUpperCase();
  const { centred } = t;
  const font = t.serif ? 'Times New Roman' : 'Arial';
  const sz = (full, compact) => `<w:sz w:val="${t.compact ? compact : full}"/>`;
  const border = { line: 6, centred: 6, thick: 18 }[t.heading];
  const headLook = (border ? `<w:pBdr><w:bottom w:val="single" w:sz="${border}" w:space="2" w:color="${hex}"/></w:pBdr>` : '')
    + (t.heading === 'band' ? `<w:shd w:val="clear" w:color="auto" w:fill="${hexOf(tintOf(t.accent))}"/>` : '');
  const page = t.compact ? 840 : 964;
  const blocks = buildBlocks(resume);
  const jc = centred ? '<w:jc w:val="center"/>' : '';
  const body = blocks.map(b =>
    `<w:p><w:pPr><w:pStyle w:val="${STYLE_OF[b.t]}"/></w:pPr>${b.label ? run(b.label, true) : ''}${run(b.text)}</w:p>`).join('');

  const style = (id, name, pPr, rPr, extra = '') =>
    `<w:style w:type="paragraph" ${extra}w:styleId="${id}"><w:name w:val="${name}"/>${id === 'Normal' ? '' : '<w:basedOn w:val="Normal"/>'}<w:qFormat/><w:pPr>${pPr}</w:pPr><w:rPr>${rPr}</w:rPr></w:style>`;
  const styles = `${XML}<w:styles ${W_NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:eastAsia="${font}" w:cs="${font}"/>${sz(21, 20)}<w:lang w:val="en-IN"/></w:rPr></w:rPrDefault></w:docDefaults>`
    + style('Normal', 'Normal', `<w:spacing w:after="${t.compact ? 0 : 20}" w:line="${t.compact ? 245 : 264}" w:lineRule="auto"/>`, '', 'w:default="1" ')
    + style('Title', 'Title', `<w:spacing w:after="40"/>${jc}`, `<w:b/>${sz(40, 34)}`)
    + style('Subtitle', 'Subtitle', `<w:spacing w:after="40"/>${jc}`, `<w:b/><w:color w:val="${hex}"/><w:sz w:val="23"/>`)
    + style('Contact', 'Contact', `<w:spacing w:after="20"/>${jc}`, '<w:color w:val="4A5952"/><w:sz w:val="20"/>')
    + style('Heading1', 'heading 1', `<w:keepNext/>${headLook}<w:spacing w:before="${t.compact ? 120 : 200}" w:after="${t.compact ? 40 : 80}"/>${t.heading === 'centred' ? '<w:jc w:val="center"/>' : ''}<w:outlineLvl w:val="0"/>`, `<w:b/>${t.caps ? '<w:caps/>' : ''}<w:color w:val="${hex}"/>${sz(24, 22)}`)
    + style('Heading2', 'heading 2', `<w:keepNext/><w:spacing w:before="${t.compact ? 40 : 80}" w:after="0"/><w:outlineLvl w:val="1"/>`, `<w:b/>${sz(22, 21)}`)
    + style('Details', 'Details', '<w:spacing w:after="20"/>', '<w:color w:val="4A5952"/><w:sz w:val="20"/>')
    + style('ListBullet', 'List Bullet', '<w:numPr><w:numId w:val="1"/></w:numPr>', '')
    + '</w:styles>';

  const name = blocks[0].text;
  return buildZip([
    { name: '[Content_Types].xml', data: `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>` },
    { name: '_rels/.rels', data: `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>` },
    { name: 'docProps/core.xml', data: `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${xmlText(name)} - Resume</dc:title><dc:creator>${xmlText(name)}</dc:creator></cp:coreProperties>` },
    { name: 'word/_rels/document.xml.rels', data: `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/></Relationships>` },
    { name: 'word/styles.xml', data: styles },
    { name: 'word/numbering.xml', data: `${XML}<w:numbering ${W_NS}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="340" w:hanging="227"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>` },
    { name: 'word/document.xml', data: `${XML}<w:document ${W_NS}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="${page}" w:right="${page}" w:bottom="${page}" w:left="${page}" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>` }
  ]);
}

module.exports = { buildResumePdf, buildResumeDocx };
