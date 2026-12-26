'use strict';
/* ==========================================================================
   Read-only figures behind the dashboard charts.

   Nothing in this file writes to the database. Every number is counted from
   the same tables the rest of the portal uses, at the moment it is asked for,
   and each role only receives what it can already see elsewhere:

     /placement   admin and officers: campus-wide, filterable
     /recruiter   a recruiter's own company only
     /student     the signed-in student only
   ========================================================================== */
const express = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { extractDriveRequirements, canonicalSkill } = require('../utils/recommender');
const { waitingForStudent } = require('../utils/interviewSlots');

const router = express.Router();
router.use(requireAuth);

/* ------------------------------------------------------------- helpers */
const csv = (v) => String(v || '').split(/[,;\n|]+/).map(x => x.trim()).filter(Boolean);
const round1 = (n) => Math.round(n * 10) / 10;

/** The stages an application can climb, in order. */
const STAGES = ['applied', 'shortlisted', 'in_process', 'offered', 'hired'];
const LIVE_DRIVES = "('open','closed','completed')";

function tally(rows, keyOf, by = () => 1) {
  const out = new Map();
  for (const r of rows) {
    const k = keyOf(r);
    out.set(k, (out.get(k) || 0) + by(r));
  }
  return out;
}

const toRows = (map) => [...map].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);

/**
 * How many applications got at least as far as each stage. A rejected or
 * withdrawn application still counts for the stages it had reached, which is
 * recorded in application_events.
 */
function funnel(apps) {
  const ids = new Set(apps.map(a => a.id));
  const furthest = new Map(apps.map(a => [a.id, Math.max(0, STAGES.indexOf(a.status))]));
  for (const e of db.prepare('SELECT application_id, to_status FROM application_events').all()) {
    if (!ids.has(e.application_id)) continue;
    const at = STAGES.indexOf(e.to_status);
    if (at > furthest.get(e.application_id)) furthest.set(e.application_id, at);
  }
  // An offer the student turned down was still an offer.
  for (const a of apps) if (a.status === 'declined') furthest.set(a.id, Math.max(furthest.get(a.id), STAGES.indexOf('offered')));
  return STAGES.map((key, i) => ({ key, count: [...furthest.values()].filter(v => v >= i).length }));
}

/** Applications received, offers made and students hired in each month. */
function monthly(apps) {
  const ids = new Set(apps.map(a => a.id));
  const months = new Map();
  const add = (when, key) => {
    const m = String(when || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(m)) return;
    if (!months.has(m)) months.set(m, { label: m, applications: 0, offers: 0, hires: 0 });
    months.get(m)[key] += 1;
  };
  apps.forEach(a => add(a.applied_at, 'applications'));

  const first = { offered: new Map(), hired: new Map() };
  for (const e of db.prepare(`
    SELECT application_id, to_status, created_at FROM application_events
    WHERE to_status IN ('offered','hired') ORDER BY created_at ASC, id ASC`).all()) {
    if (ids.has(e.application_id) && !first[e.to_status].has(e.application_id)) {
      first[e.to_status].set(e.application_id, e.created_at);
    }
  }
  for (const a of apps) {
    // A hire that skipped the offer step still means an offer was made.
    const offered = first.offered.get(a.id) || first.hired.get(a.id)
      || (['offered', 'hired', 'declined'].includes(a.status) ? a.updated_at : null);
    if (offered) add(offered, 'offers');
    if (a.status === 'hired') add(first.hired.get(a.id) || a.updated_at, 'hires');
  }
  return [...months.values()].sort((x, y) => x.label.localeCompare(y.label));
}

/** Skills students list, beside how often drives ask for the same skill. */
function skills(students, drives) {
  const names = new Map();
  const supply = new Map();
  const demand = new Map();
  const count = (list, target) => {
    for (const raw of new Set(list.map(x => x.trim()).filter(Boolean))) {
      const key = canonicalSkill(raw);
      if (!key) continue;
      if (!names.has(key)) names.set(key, raw);
      target.set(key, (target.get(key) || 0) + 1);
    }
  };
  students.forEach(s => count(csv(s.skills), supply));
  drives.forEach(d => count(extractDriveRequirements(d).required_skills, demand));
  const pct = (n, of) => (of ? Math.round((n / of) * 100) : 0);
  return [...names]
    .map(([key, label]) => ({
      label,
      students: supply.get(key) || 0, students_pct: pct(supply.get(key) || 0, students.length),
      drives: demand.get(key) || 0, drives_pct: pct(demand.get(key) || 0, drives.length)
    }))
    .sort((a, b) => (b.students_pct + b.drives_pct) - (a.students_pct + a.drives_pct))
    .slice(0, 16);
}

function salaryStats(values) {
  if (!values.length) return { count: 0, highest: 0, average: 0, median: 0, lowest: 0, values: [] };
  const v = [...values].sort((a, b) => a - b);
  const mid = Math.floor(v.length / 2);
  return {
    count: v.length,
    highest: v[v.length - 1],
    lowest: v[0],
    average: Math.round((v.reduce((x, y) => x + y, 0) / v.length) * 100) / 100,
    median: v.length % 2 ? v[mid] : Math.round(((v[mid - 1] + v[mid]) / 2) * 100) / 100,
    values: v
  };
}

/** Pipeline movements, with same-day moves on one drive rolled into one line. */
function activity(apps, limit = 10) {
  const byId = new Map(apps.map(a => [a.id, a]));
  const groups = new Map();
  for (const e of db.prepare(`
    SELECT id, application_id, from_status, to_status, created_at FROM application_events
    ORDER BY created_at DESC, id DESC LIMIT 4000`).all()) {
    const a = byId.get(e.application_id);
    if (!a || !e.to_status || e.from_status === e.to_status) continue;
    const key = `${e.created_at.slice(0, 10)}|${e.to_status}|${a.drive_id}`;
    if (!groups.has(key)) {
      if (groups.size >= limit) continue;
      groups.set(key, { status: e.to_status, count: 0, drive_id: a.drive_id, title: a.title, company: a.company_name, at: e.created_at });
    }
    groups.get(key).count += 1;
  }
  return [...groups.values()];
}

const APPLICATION_ROWS = `
  SELECT a.id, a.drive_id, a.student_id, a.status, a.applied_at, a.updated_at,
         d.title, d.company_id, d.openings, c.name AS company_name, c.logo_url AS company_logo
  FROM applications a
  JOIN drives d ON d.id = a.drive_id
  JOIN companies c ON c.id = d.company_id`;

/* ------------------------------------------------------------------ */
/* GET /api/insights/placement                                         */
/*   ?year=2026&department=Physics&company=3&status=placed|not_placed  */
/* ------------------------------------------------------------------ */
router.get('/placement', requireRole('admin', 'officer'), (req, res) => {
  const f = {
    year: /^\d{4}$/.test(req.query.year || '') ? Number(req.query.year) : null,
    department: String(req.query.department || '').trim() || null,
    company: Number(req.query.company) || null,
    status: ['placed', 'not_placed'].includes(req.query.status) ? req.query.status : null
  };

  const everyone = db.prepare(`
    SELECT s.user_id AS id, s.department, s.batch_year, s.cgpa, s.skills,
           s.placed, s.placed_company, s.placed_package
    FROM students s JOIN users u ON u.id = s.user_id
    WHERE u.role = 'student' AND u.status = 'active'`).all();
  const companies = db.prepare('SELECT id, name, industry FROM companies ORDER BY name').all();
  const company = f.company ? companies.find(c => c.id === f.company) : null;
  if (f.company && !company) return res.status(404).json({ error: 'That company is not registered.' });

  let apps = db.prepare(APPLICATION_ROWS).all();
  if (company) apps = apps.filter(a => a.company_id === company.id);

  // With a company chosen, "students" means the people who applied to it or
  // were placed there, and "placed" means placed at that company.
  const isPlaced = (s) => s.placed === 1 && (!company || s.placed_company === company.name);
  const applicants = new Set(apps.map(a => a.student_id));
  const students = everyone.filter(s =>
    (!f.year || s.batch_year === f.year)
    && (!f.department || s.department === f.department)
    && (!company || applicants.has(s.id) || isPlaced(s))
    && (!f.status || (f.status === 'placed') === isPlaced(s)));
  const ids = new Set(students.map(s => s.id));
  const narrowed = Boolean(f.year || f.department || f.status);
  apps = apps.filter(a => ids.has(a.student_id));

  const allows = (list, value) => !value || !csv(list).length || csv(list).map(x => x.toLowerCase()).includes(String(value).toLowerCase());
  const drives = db.prepare(`
    SELECT d.*, c.name AS company_name, c.industry AS company_industry
    FROM drives d JOIN companies c ON c.id = d.company_id
    WHERE d.status IN ${LIVE_DRIVES} ORDER BY d.created_at DESC, d.id DESC`).all()
    .filter(d => (!company || d.company_id === company.id)
      && allows(d.allowed_batches, f.year) && allows(d.allowed_departments, f.department));

  const placed = students.filter(isPlaced);
  const group = (keyOf) => {
    const out = new Map();
    for (const s of students) {
      const k = keyOf(s);
      if (!out.has(k)) out.set(k, { label: k, total: 0, placed: 0 });
      out.get(k).total += 1;
      if (isPlaced(s)) out.get(k).placed += 1;
    }
    return [...out.values()].map(r => ({ ...r, rate: Math.round((r.placed / r.total) * 100) }));
  };

  const perCompany = new Map();
  for (const a of apps) {
    if (!perCompany.has(a.company_id)) perCompany.set(a.company_id, { id: a.company_id, label: a.company_name, logo: a.company_logo, applications: 0, offered: 0, hired: 0 });
    const row = perCompany.get(a.company_id);
    row.applications += 1;
    if (a.status === 'offered') row.offered += 1;
    if (a.status === 'hired') row.hired += 1;
  }
  const perDrive = new Map();
  for (const a of apps) {
    if (!perDrive.has(a.drive_id)) perDrive.set(a.drive_id, { applications: 0, in_play: 0, offered: 0, hired: 0 });
    const row = perDrive.get(a.drive_id);
    row.applications += 1;
    if (['shortlisted', 'in_process'].includes(a.status)) row.in_play += 1;
    if (a.status === 'offered') row.offered += 1;
    if (a.status === 'hired') row.hired += 1;
  }

  res.json({
    generated_at: new Date().toISOString(),
    filters: f,
    options: {
      years: [...new Set(everyone.map(s => s.batch_year).filter(Boolean))].sort(),
      departments: [...new Set(everyone.map(s => s.department).filter(Boolean))].sort(),
      companies: companies.map(c => ({ id: c.id, name: c.name }))
    },
    kpis: {
      students: students.length,
      placed: placed.length,
      rate: students.length ? round1((placed.length / students.length) * 100) : 0,
      companies: company ? 1 : companies.length,
      open_drives: drives.filter(d => d.status === 'open').length,
      applications: apps.length,
      applicants: new Set(apps.map(a => a.student_id)).size,
      offers: apps.filter(a => ['offered', 'hired'].includes(a.status)).length
    },
    salary: salaryStats(placed.map(s => Number(s.placed_package)).filter(n => n > 0)),
    by_department: group(s => s.department || 'Not set').sort((a, b) => b.placed - a.placed || b.rate - a.rate || b.total - a.total),
    by_year: group(s => (s.batch_year ? String(s.batch_year) : 'Not set')).sort((a, b) => a.label.localeCompare(b.label)),
    monthly: monthly(apps),
    by_company: [...perCompany.values()].sort((a, b) => (b.offered + b.hired) - (a.offered + a.hired) || b.applications - a.applications),
    funnel: funnel(apps),
    by_status: toRows(tally(apps, a => a.status)),
    skills: skills(students, drives),
    academic: students.filter(s => Number(s.cgpa) > 0).map(s => ({
      cgpa: s.cgpa, placed: isPlaced(s),
      package: isPlaced(s) && Number(s.placed_package) > 0 ? s.placed_package : null,
      department: s.department || 'Not set'
    })),
    job_categories: toRows(tally(drives, d => d.company_industry || 'Not stated', d => Number(d.openings) || 0)),
    job_types: toRows(tally(drives, d => d.role_type)),
    drives: drives.map(d => ({
      id: d.id, title: d.title, company: d.company_name, status: d.status, openings: Number(d.openings) || 0,
      ...(perDrive.get(d.id) || { applications: 0, in_play: 0, offered: 0, hired: 0 })
    })).sort((a, b) => b.hired - a.hired || b.offered - a.offered || b.applications - a.applications),
    activity: activity(apps),
    narrowed
  });
});

/* ------------------------------------------------------------------ */
/* GET /api/insights/recruiter  ?drive=12                              */
/* ------------------------------------------------------------------ */
router.get('/recruiter', requireRole('recruiter'), (req, res) => {
  const company = db.prepare('SELECT id, name FROM companies WHERE owner_id = ?').get(req.user.id);
  if (!company) return res.status(404).json({ error: 'No company profile is linked to this account.' });

  const drives = db.prepare('SELECT id, title, status, openings FROM drives WHERE company_id = ? ORDER BY created_at DESC, id DESC').all(company.id);
  const driveId = Number(req.query.drive) || null;
  if (driveId && !drives.some(d => d.id === driveId)) return res.status(403).json({ error: 'This drive belongs to another company.' });

  let apps = db.prepare(`${APPLICATION_ROWS} WHERE d.company_id = ?`).all(company.id);
  if (driveId) apps = apps.filter(a => a.drive_id === driveId);

  const person = db.prepare('SELECT department, cgpa, skills FROM students WHERE user_id = ?');
  const people = [...new Set(apps.map(a => a.student_id))].map(id => person.get(id)).filter(Boolean);

  const interviews = db.prepare(`
    SELECT i.id, i.application_id, i.round_name, i.scheduled_at, i.mode, i.venue,
           u.id AS student_id, u.name AS student_name, d.title, d.id AS drive_id
    FROM interviews i
    JOIN applications a ON a.id = i.application_id
    JOIN drives d ON d.id = a.drive_id
    JOIN users u ON u.id = a.student_id
    WHERE d.company_id = ? AND a.status NOT IN ('rejected','withdrawn','declined')
    ORDER BY i.scheduled_at ASC`).all(company.id).filter(i => !driveId || i.drive_id === driveId);

  const status = tally(apps, a => a.status);
  res.json({
    filters: { drive: driveId },
    drives: drives.map(d => {
      const own = apps.filter(a => a.drive_id === d.id);
      const n = (...s) => own.filter(a => s.includes(a.status)).length;
      return { id: d.id, title: d.title, status: d.status, openings: Number(d.openings) || 0,
        applications: own.length, in_play: n('shortlisted', 'in_process'), offered: n('offered'), hired: n('hired') };
    }),
    kpis: {
      applicants: people.length,
      applications: apps.length,
      shortlisted: (status.get('shortlisted') || 0) + (status.get('in_process') || 0),
      offered: status.get('offered') || 0,
      hired: status.get('hired') || 0
    },
    funnel: funnel(apps),
    by_status: toRows(status),
    monthly: monthly(apps),
    by_department: toRows(tally(people, p => p.department || 'Not set')),
    cgpa: people.map(p => Number(p.cgpa)).filter(n => n > 0),
    skills: skills(people, []).filter(s => s.students).map(s => ({ label: s.label, value: s.students })),
    interviews,
    activity: activity(apps, 6)
  });
});

/* ------------------------------------------------------------------ */
/* GET /api/insights/student                                           */
/* ------------------------------------------------------------------ */
router.get('/student', requireRole('student'), (req, res) => {
  const me = req.user.id;
  const apps = db.prepare(`${APPLICATION_ROWS} WHERE a.student_id = ?`).all(me);
  const mine = new Set(csv(db.prepare('SELECT skills FROM students WHERE user_id = ?').get(me)?.skills).map(canonicalSkill));

  const open = db.prepare(`
    SELECT d.*, c.industry AS company_industry FROM drives d JOIN companies c ON c.id = d.company_id
    WHERE d.status = 'open'`).all();
  const demand = skills([], open).filter(s => s.drives)
    .map(s => ({ label: s.label, drives: s.drives, pct: s.drives_pct, have: mine.has(canonicalSkill(s.label)) }));

  const interviews = db.prepare(`
    SELECT i.id, i.application_id, i.round_name, i.scheduled_at, i.mode, i.venue, d.title, c.name AS company_name
    FROM interviews i
    JOIN applications a ON a.id = i.application_id
    JOIN drives d ON d.id = a.drive_id
    JOIN companies c ON c.id = d.company_id
    WHERE a.student_id = ? AND a.status NOT IN ('rejected','withdrawn','declined')
    ORDER BY i.scheduled_at ASC`).all(me);

  const recent = [
    ...db.prepare(`
      SELECT 'application' AS kind, e.to_status AS status, e.created_at AS at, d.title, c.name AS detail, a.id AS ref
      FROM application_events e JOIN applications a ON a.id = e.application_id
      JOIN drives d ON d.id = a.drive_id JOIN companies c ON c.id = d.company_id
      WHERE a.student_id = ? ORDER BY e.created_at DESC, e.id DESC LIMIT 10`).all(me),
    ...db.prepare(`
      SELECT 'assessment' AS kind, CASE WHEN r.passed = 1 THEN 'passed' ELSE 'not_passed' END AS status,
             r.evaluated_at AS at, a.title, r.percentage || '%' AS detail, r.attempt_id AS ref
      FROM assessment_results r JOIN assessments a ON a.id = r.assessment_id
      WHERE r.student_id = ? ORDER BY r.evaluated_at DESC LIMIT 10`).all(me),
    ...db.prepare(`
      SELECT 'coding' AS kind, s.status, s.submitted_at AS at, q.title,
             s.passed_cases || ' of ' || s.total_cases || ' tests passed' AS detail, q.id AS ref
      FROM coding_submissions s JOIN coding_questions q ON q.id = s.question_id
      WHERE s.student_id = ? AND s.is_run_only = 0 ORDER BY s.submitted_at DESC LIMIT 10`).all(me),
    ...db.prepare(`
      SELECT 'interview' AS kind, 'completed' AS status, recorded_at AS at, category_name AS title,
             ROUND(overall_score) || '%' AS detail, interview_id AS ref
      FROM interview_history WHERE student_id = ? ORDER BY recorded_at DESC LIMIT 10`).all(me)
  ].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 8);

  res.json({
    by_status: toRows(tally(apps, a => a.status)),
    funnel: funnel(apps),
    skill_demand: demand,
    interviews,
    slot_invites: waitingForStudent(me),
    recent
  });
});

module.exports = router;
