'use strict';
const { PdfBuilder } = require('./export');
const { COLLEGE } = require('../config');

const NAVY = [0.043, 0.122, 0.227];
const BLUE = [0.031, 0.4, 1];
const GREY = [0.35, 0.4, 0.48];
const INK = [0.12, 0.15, 0.2];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const longDate = (iso) => {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
};
const ROLE = { fulltime: 'Full time', internship: 'Internship', 'intern+ppo': 'Internship with pre-placement offer' };

/** What the letter says about pay, in words shared by the PDF and the portal. */
function payText(l) {
  return [
    l.package_lpa ? `Rs. ${l.package_lpa} lakh per annum (CTC)` : null,
    l.stipend_month ? `Stipend of Rs. ${Number(l.stipend_month).toLocaleString('en-IN')} per month` : null
  ].filter(Boolean).join('; ');
}

/** letter: a row of offer_letters. outcome: { status, on } of the application. */
function buildOfferLetterPdf(letter, company, outcome) {
  const pdf = new PdfBuilder();
  const x = pdf.margin + 6;
  const right = pdf.width - x;
  const para = (text, opts = {}) => {
    pdf.addParagraph(text, { x, maxWidth: right - x, size: 10.5, leading: 16, rgb: INK, ...opts });
    pdf.y -= 7;
  };

  pdf.fillRect(0, pdf.height - 8, pdf.width, 8, BLUE);
  pdf.y = pdf.height - 56;
  pdf.addParagraph(letter.company_name, { x, maxWidth: right - x, font: 'F2', size: 18, leading: 22, rgb: NAVY });
  const contact = [company.hq, company.website].filter(Boolean).join('  |  ');
  if (contact) pdf.addParagraph(contact, { x, maxWidth: right - x, size: 9, leading: 13, rgb: GREY });
  pdf.drawLine(x, pdf.y, right, pdf.y, 1, BLUE);
  pdf.y -= 24;

  if (!letter.sent_at) {
    pdf.drawText('DRAFT - not yet sent to the candidate', x, pdf.y, { font: 'F2', size: 10, rgb: [0.75, 0.15, 0.15] });
    pdf.y -= 20;
  }

  pdf.drawText(`Reference: ${letter.ref_no}${letter.revision > 1 ? ` (revision ${letter.revision})` : ''}`, x, pdf.y, { size: 9.5, rgb: GREY });
  pdf.drawText(`Date: ${longDate(letter.letter_date)}`, right - 125, pdf.y, { size: 9.5, rgb: GREY });
  pdf.y -= 26;

  pdf.addParagraph(letter.student_name, { x, maxWidth: right - x, font: 'F2', size: 10.5, leading: 15, rgb: INK });
  pdf.addParagraph([letter.student_roll_no, letter.student_department].filter(Boolean).join(', '), { x, size: 10, leading: 14, rgb: INK });
  pdf.addParagraph(COLLEGE.name, { x, size: 10, leading: 14, rgb: INK });
  pdf.y -= 12;

  const intern = letter.role_type === 'internship';
  para(`Subject: Offer of ${intern ? 'internship' : 'employment'} - ${letter.designation}`, { font: 'F2' });
  para(`Dear ${letter.student_name},`);
  para(`Following the campus recruitment process at ${COLLEGE.name}, we are pleased to offer you the position of ${letter.designation} at ${letter.company_name}, on the terms below.`);

  const rows = [
    ['Position', letter.designation],
    ['Type', ROLE[letter.role_type] || letter.role_type],
    ['Location', letter.location],
    [intern ? 'Stipend' : 'Compensation', payText(letter)],
    ['Joining date', letter.joining_date && longDate(letter.joining_date)],
    ['Service agreement', letter.bond_months ? `${letter.bond_months} months` : null],
    ['Please reply by', letter.respond_by && longDate(letter.respond_by)]
  ].filter(([, v]) => v);
  for (const [k, v] of rows) {
    pdf.ensureSpace(34);
    const top = pdf.y;
    pdf.drawText(k, x + 4, top, { size: 10, rgb: GREY });
    pdf.addParagraph(v, { x: x + 135, maxWidth: right - x - 140, font: 'F2', size: 10, leading: 14, rgb: INK });
    pdf.drawLine(x, pdf.y + 5, right, pdf.y + 5, 0.5, [0.85, 0.88, 0.93]);
    pdf.y -= 9;
  }
  pdf.y -= 8;

  if (letter.terms) {
    pdf.ensureSpace(40);
    para('Terms and conditions', { font: 'F2' });
    para(letter.terms, { size: 10, leading: 15 });
  }
  para('Please accept or decline this offer from your application page on the placement portal. We look forward to welcoming you.');

  pdf.ensureSpace(110);
  pdf.y -= 6;
  para(`For ${letter.company_name},`);
  pdf.y -= 4;
  pdf.addParagraph(letter.signatory_name || '(signatory not entered)', { x, font: 'F2', size: 11, leading: 15, rgb: INK });
  pdf.addParagraph(letter.signatory_title, { x, size: 10, leading: 14, rgb: INK });
  pdf.y -= 12;

  const closing = {
    hired: outcome.accepted_on ? `Accepted by ${letter.student_name} on the placement portal on ${longDate(outcome.accepted_on)}.` : null,
    declined: 'This offer was declined by the candidate.',
    withdrawn: 'This offer is no longer open: the application was withdrawn.',
    rejected: 'This offer is no longer open: the application was closed by the company.'
  }[outcome.status];
  if (closing) para(closing, { font: 'F2', rgb: outcome.status === 'hired' ? [0.1, 0.45, 0.21] : [0.75, 0.15, 0.15] });
  if (letter.sent_at) para('Issued electronically by the company through the MESKC Placement Portal. It carries no handwritten signature.', { size: 8.5, leading: 12, rgb: GREY });
  return pdf.build();
}

module.exports = { buildOfferLetterPdf, payText };
