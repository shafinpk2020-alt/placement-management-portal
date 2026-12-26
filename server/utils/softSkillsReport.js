'use strict';
const { PdfBuilder } = require('./export');
const { COLLEGE } = require('../config');
const S = require('./softSkills');

const NAVY = [0.043, 0.122, 0.227];
const BLUE = [0.031, 0.4, 1];
const GREEN = [0.106, 0.455, 0.212];
const AMBER = [0.72, 0.42, 0];
const days = (n) => `${n} day${n === 1 ? '' : 's'}`;
const pct = (v) => (v === null || v === undefined ? '-' : `${v}%`);

/** A section title that is never left alone at the foot of a page. */
function section(pdf, title) {
  pdf.ensureSpace(84);
  pdf.addSectionTitle(title, BLUE);
}

function header(pdf, title, line) {
  pdf.fillRect(0, pdf.height - 78, pdf.width, 78, NAVY);
  pdf.fillRect(0, pdf.height - 82, pdf.width, 4, BLUE);
  pdf.drawText(title, pdf.margin, pdf.height - 34, { font: 'F2', size: 16, rgb: [1, 1, 1] });
  pdf.drawText(COLLEGE.name, pdf.margin, pdf.height - 51, { size: 9.5, rgb: [0.8, 0.88, 1] });
  pdf.drawText(line, pdf.margin, pdf.height - 65, { size: 8.5, rgb: [0.8, 0.88, 1] });
  pdf.y = pdf.height - 108;
}

function scoreBox(pdf, x, w, label, value, note, rgb) {
  pdf.fillRect(x, pdf.y - 62, w, 74, [0.945, 0.965, 1]);
  pdf.fillRect(x, pdf.y - 62, 4, 74, rgb);
  pdf.drawText(label, x + 14, pdf.y - 4, { font: 'F2', size: 9, rgb: [0.27, 0.33, 0.43] });
  pdf.drawText(value, x + 14, pdf.y - 31, { font: 'F2', size: 23, rgb });
  pdf.drawText(note, x + 14, pdf.y - 50, { size: 8, rgb: [0.35, 0.4, 0.48] });
}

/** The student's own report: every figure is labelled estimated or verified. */
function buildReportPdf({ student, profile: p, summary, courses }) {
  const pdf = new PdfBuilder();
  header(pdf, 'Soft Skills Performance Report', `Prepared on ${S.today()}`);
  pdf.addParagraph(student.name, { font: 'F2', size: 14, leading: 17, rgb: NAVY });
  pdf.addParagraph([student.roll_no, student.programme, student.department, student.batch_year ? `Batch ${student.batch_year}` : null].filter(Boolean).join('  |  '), { size: 9.5 });
  pdf.y -= 12;
  const w = (pdf.width - pdf.margin * 2 - 14) / 2;
  scoreBox(pdf, pdf.margin, w, 'PRACTICE SCORE (ESTIMATED)', p.overall === null ? 'Not yet' : pct(p.overall), p.overall === null ? `${p.scored_count} of ${p.scored_needed} scored practices done` : `From ${p.scored_count} scored practices`, AMBER);
  scoreBox(pdf, pdf.margin + w + 14, w, 'TEST SCORE (VERIFIED)', p.verified.score === null ? 'Not yet' : pct(p.verified.score), p.verified.tests ? `Latest ${Math.min(5, p.verified.tests)} of ${p.verified.tests} marked tests` : 'No marked test taken', GREEN);
  pdf.y -= 82;
  pdf.addParagraph('Estimated scores come from the portal\'s automatic evaluation of spoken and written practice. They guide learning and are not official marks. Verified scores come from timed tests marked against an answer key.', { size: 8.5, leading: 11.5, rgb: [0.35, 0.4, 0.48] });

  section(pdf, 'Summary');
  pdf.addParagraph(summary);

  const dims = p.dimensions.filter(d => d.score !== null);
  if (dims.length) {
    section(pdf, 'Communication skills (estimated)');
    pdf.addTable(['Skill', 'Latest five', 'Before that', 'Change', 'Practices'], dims.map(d => [d.label, pct(d.score), d.change === null ? '-' : pct(d.score - d.change), d.change === null ? 'Not enough practice yet' : `${d.change > 0 ? '+' : ''}${d.change} points`, d.count]), [140, 90, 90, 125, 62]);
  }
  if (p.topics.length) {
    section(pdf, 'Test topics (verified)');
    pdf.addTable(['Area', 'Topic', 'Correct', 'Score'], p.topics.map(t => [t.area_label, t.topic, `${t.correct} of ${t.total}`, pct(t.pct)]), [130, 210, 90, 77]);
  }
  if (p.readiness) {
    section(pdf, 'Interview readiness assessment');
    pdf.addParagraph(`${p.readiness.band?.label || 'Taken'} on ${p.readiness.on}. Marked test: ${pct(p.readiness.verified)} (verified). Answers: ${pct(p.readiness.est)} (estimated).`);
  }
  if (p.interview.averages || p.interview.question_count) {
    section(pdf, 'Interview practice (estimated)');
    if (p.interview.averages) pdf.addParagraph(`Full mock interviews: ${p.interview.mock_count}. Recent average ${pct(p.interview.averages.overall)}, communication ${pct(p.interview.averages.communication)}.`);
    if (p.interview.question_count) pdf.addParagraph(`Single questions: ${p.interview.question_count}. Recent average ${pct(p.interview.question_average)}.`);
  }
  if (p.weaknesses.areas.length) {
    section(pdf, 'What to work on');
    pdf.addTable(['Area', 'Score', 'Type', 'Next step'], p.weaknesses.areas.map(a => [a.label, pct(a.score), a.source, a.action]), [130, 40, 57, 280]);
  }
  section(pdf, 'Activity');
  pdf.addParagraph(`${p.total.sessions} activities finished, ${p.total.minutes} minutes of practice, ${days(p.streak.days_active)} active. Current streak ${days(p.streak.current)}, best streak ${days(p.streak.best)}.`);
  const finished = courses.filter(c => c.completed);
  if (finished.length) pdf.addParagraph(`Courses finished: ${finished.map(c => c.title).join(', ')}.`);
  if (p.recent.length) pdf.addTable(['Date', 'Activity', 'Topic', 'Estimated', 'Verified'], p.recent.map(s => [S.localDay(s.completed_at), s.kind_label, s.title, pct(s.est_score), pct(s.verified_score)]), [62, 165, 166, 58, 56]);
  return pdf.build();
}

/** Department report for staff. */
function buildDepartmentPdf({ rows, departments, dimensions, filter }) {
  const pdf = new PdfBuilder();
  header(pdf, 'Soft Skills: Department Report', `${filter}  |  Prepared on ${S.today()}`);
  pdf.addParagraph(`${rows.length} students, ${rows.filter(r => r.sessions).length} have practised. Estimated scores need at least ${S.MIN_SCORED} scored practices. Verified scores come from marked tests.`);
  section(pdf, 'Departments');
  pdf.addTable(['Department', 'Students', 'Practised', 'Activities', 'Estimated', 'Verified'], departments.map(d => [d.department, d.students, d.active, d.sessions, pct(d.estimated), pct(d.verified)]), [187, 60, 62, 62, 68, 68]);
  if (dimensions.some(d => d.students)) {
    section(pdf, 'Skills (estimated average)');
    pdf.addTable(['Skill', 'Average', 'Students'], dimensions.filter(d => d.students).map(d => [d.label, pct(d.score), d.students]), [250, 130, 127]);
  }
  const active = rows.filter(r => r.sessions);
  if (active.length) {
    section(pdf, 'Students who have practised');
    pdf.addTable(['Name', 'Roll no', 'Department', 'Activities', 'Est.', 'Verified'], active.map(r => [r.name, r.roll_no || '-', r.department || '-', r.sessions, pct(r.estimated), pct(r.verified)]), [132, 82, 128, 62, 45, 58]);
  }
  return pdf.build();
}

module.exports = { buildReportPdf, buildDepartmentPdf };
