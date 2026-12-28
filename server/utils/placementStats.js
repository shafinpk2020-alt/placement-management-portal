'use strict';
/* ==========================================================================
   What each placement figure means, in one place.

   The dashboards, the analytics page, the charts and the older /admin/stats
   endpoint all count with the functions below, so a card and the chart beside
   it can never disagree.

     Students         active student accounts
     Placed           active students whose placement is on record. One person
                      counts once, however many drives hired them
     Placement rate   placed / students, to one decimal
     Applications     applications sent by active students
     Applicants       the different students behind those applications
     Shortlisted      applications now shortlisted or in the rounds
     Offers made      applications that ever got an offer: waiting, accepted,
                      declined, or closed after the offer
     Offers pending   offers waiting for the student's reply
     Hired            different students with an accepted offer
     Packages         active placed students with a package above zero on record

   Periods, the interview funnel, its rates and the year comparison are described
   in placementAnalytics.js, which builds on this file.

   Records made by server/seed.js or the demo scripts carry is_demo = 1. They
   are counted like any other record, but every answer says how many there are.
   ========================================================================== */
const db = require('../db');
const { localDay } = require('./academicYear');

const STAGES = ['applied', 'shortlisted', 'in_process', 'offered', 'hired'];
const LIVE_DRIVES = "('open','closed','completed')";
const RECORDS = ['all', 'real', 'demo'];

const round1 = (n) => Math.round(n * 10) / 10;
const rate = (part, whole) => (whole ? round1((part / whole) * 100) : 0);

/** A drive is a demonstration if it is marked as one or its company is. Needs drives d joined to companies c. */
const DRIVE_IS_DEMO = 'MAX(d.is_demo, COALESCE((SELECT o.is_demo FROM users o WHERE o.id = c.owner_id), 0))';

/** An application is a demonstration if the student or the drive is one. */
const APPLICATION_ROWS = `
  SELECT a.id, a.drive_id, a.student_id, a.status, a.applied_at, a.updated_at,
         d.title, d.company_id, d.openings, c.name AS company_name, c.logo_url AS company_logo,
         MAX(u.is_demo, ${DRIVE_IS_DEMO}) AS is_demo
  FROM applications a
  JOIN drives d ON d.id = a.drive_id
  JOIN companies c ON c.id = d.company_id
  JOIN users u ON u.id = a.student_id`;

/** Every active student with what the figures need. */
const activeStudents = () => db.prepare(`
  SELECT s.user_id AS id, NULLIF(TRIM(s.department), '') AS department, s.batch_year, s.cgpa, s.skills,
         s.placed, s.placed_company, s.placed_package, s.academic_verified, u.is_demo
  FROM students s JOIN users u ON u.id = s.user_id
  WHERE u.role = 'student' AND u.status = 'active'`).all();

/**
 * How far each application really got, and when it was offered and hired:
 * Map of id -> { reached, offered_at, hired_at }.
 *
 * Rejected and withdrawn applications keep the stage they had reached. When
 * the placement cell undoes a hire, the application counts from where it was
 * put back to. "Hired" always means hired now.
 */
function progressOf(apps) {
  const out = new Map(apps.map(a => [a.id, { reached: Math.max(0, STAGES.indexOf(a.status)), offered_at: null, hired_at: null }]));
  const OFFERED = STAGES.indexOf('offered');
  const HIRED = STAGES.indexOf('hired');
  const events = apps.length === 1
    ? db.prepare('SELECT application_id, from_status, to_status, created_at FROM application_events WHERE application_id = ? ORDER BY created_at, id').all(apps[0].id)
    : db.prepare('SELECT application_id, from_status, to_status, created_at FROM application_events ORDER BY created_at, id').all();
  const walked = new Map();
  for (const e of events) {
    const p = out.get(e.application_id);
    if (!p) continue;
    const at = STAGES.indexOf(e.to_status);
    if (at < 0) continue;
    const undone = e.from_status === 'hired' && at < HIRED;
    const furthest = undone ? at : Math.max(walked.get(e.application_id) || 0, at);
    walked.set(e.application_id, furthest);
    if (undone && at < OFFERED) p.offered_at = null;
    if (undone) p.hired_at = null;
    if (at >= OFFERED && !p.offered_at) p.offered_at = e.created_at;
    if (at === HIRED && !p.hired_at) p.hired_at = e.created_at;
  }
  for (const a of apps) {
    const p = out.get(a.id);
    p.reached = Math.max(p.reached, walked.get(a.id) || 0);
    if (a.status === 'declined') p.reached = Math.max(p.reached, OFFERED);   // an offer turned down was still an offer
    if (a.status !== 'hired') { p.reached = Math.min(p.reached, OFFERED); p.hired_at = null; }
    if (p.reached >= OFFERED) p.offered_at = p.offered_at || a.updated_at;   // older rows have no log entry
    else p.offered_at = null;
    if (a.status === 'hired') p.hired_at = p.hired_at || a.updated_at;
  }
  return out;
}

/** The application figures for any list of rows from APPLICATION_ROWS. */
function countApplications(apps, progress = progressOf(apps)) {
  const OFFERED = STAGES.indexOf('offered');
  const by = (...statuses) => apps.filter(a => statuses.includes(a.status));
  return {
    applications: apps.length,
    applicants: new Set(apps.map(a => a.student_id)).size,
    shortlisted: by('shortlisted', 'in_process').length,
    offers: apps.filter(a => progress.get(a.id).reached >= OFFERED).length,
    offers_pending: by('offered').length,
    hired_applications: by('hired').length,
    hired: new Set(by('hired').map(a => a.student_id)).size
  };
}

function funnel(apps, progress = progressOf(apps)) {
  return STAGES.map((key, i) => ({ key, count: apps.filter(a => progress.get(a.id).reached >= i).length }));
}

/** Applications, offers and students hired in each month. A student hired twice counts in the first month. */
function monthly(apps, progress = progressOf(apps)) {
  const months = new Map();
  const add = (when, key) => {
    const m = String(localDay(when) || '').slice(0, 7);   // the month in Indian time, like every other date here
    if (!/^\d{4}-\d{2}$/.test(m)) return;
    if (!months.has(m)) months.set(m, { label: m, applications: 0, offers: 0, hires: 0 });
    months.get(m)[key] += 1;
  };
  const firstHire = new Map();
  for (const a of apps) {
    const p = progress.get(a.id);
    add(a.applied_at, 'applications');
    if (p.offered_at) add(p.offered_at, 'offers');
    if (p.hired_at && !(firstHire.get(a.student_id) <= p.hired_at)) firstHire.set(a.student_id, p.hired_at);
  }
  for (const at of firstHire.values()) add(at, 'hires');
  return [...months.values()].sort((x, y) => x.label.localeCompare(y.label));
}

function salaryStats(values) {
  const v = values.map(Number).filter(n => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
  if (!v.length) return { count: 0, highest: 0, average: 0, median: 0, lowest: 0, values: [] };
  const mid = Math.floor(v.length / 2);
  const cents = (n) => Math.round(n * 100) / 100;
  return {
    count: v.length, highest: v[v.length - 1], lowest: v[0],
    average: cents(v.reduce((x, y) => x + y, 0) / v.length),
    median: v.length % 2 ? v[mid] : cents((v[mid - 1] + v[mid]) / 2),
    values: v
  };
}

/** How many of the records behind an answer are demonstrations. */
function dataQuality({ students = [], apps = [], drives = [] }) {
  const split = (rows) => { const demo = rows.filter(r => r.is_demo).length; return { total: rows.length, demo, real: rows.length - demo }; };
  const out = { students: split(students), applications: split(apps), drives: split(drives) };
  out.students.academic_verified = students.filter(s => s.academic_verified === 1).length;
  out.has_demo = [out.students, out.applications, out.drives].some(x => x.demo > 0);
  return out;
}
const keepRecords = (rows, which) => (which === 'real' ? rows.filter(r => !r.is_demo) : which === 'demo' ? rows.filter(r => r.is_demo) : rows);

module.exports = {
  STAGES, LIVE_DRIVES, RECORDS, DRIVE_IS_DEMO, APPLICATION_ROWS, activeStudents, progressOf, countApplications, funnel, monthly,
  salaryStats, dataQuality, keepRecords, rate, round1
};
