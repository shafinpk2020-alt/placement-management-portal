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
const { closeExpiredDrives } = require('../utils/driveLifecycle');
const {
  DRIVE_IS_DEMO, APPLICATION_ROWS, progressOf, countApplications, funnel, monthly,
  salaryStats, dataQuality, rate
} = require('../utils/placementStats'); // what every figure means
const { FilterError, parseFilters, select, conversion, compareYears, yearsOnRecord } = require('../utils/placementAnalytics');

const router = express.Router();
router.use(requireAuth);

/* ------------------------------------------------------------- helpers */
const csv = (v) => String(v || '').split(/[,;\n|]+/).map(x => x.trim()).filter(Boolean);

function tally(rows, keyOf, by = () => 1) {
  const out = new Map();
  for (const r of rows) {
    const k = keyOf(r);
    out.set(k, (out.get(k) || 0) + by(r));
  }
  return out;
}

const toRows = (map) => [...map].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);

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

/* ------------------------------------------------------------------ */
/* GET /api/insights/placement                                         */
/*   ?year=2026&department=Physics&company=3&status=placed|not_placed  */
/*   &academic_year=2026-27, or &from=2026-06-01&to=2026-12-31        */
/*   &job=12 one drive                                               */
/*   &records=real|demo leaves demonstration records out, or shows them alone */
/* ------------------------------------------------------------------ */
router.get('/placement', requireRole('admin', 'officer'), (req, res) => {
  closeExpiredDrives(); // so no drive past its deadline is counted as open
  let sel;
  try { sel = select(parseFilters(req.query)); } catch (e) {
    if (e instanceof FilterError) return res.status(e.status).json({ error: e.message });
    throw e;
  }
  const { filters: f, company, everyone, students, apps, drives, isPlaced, placed, progress } = sel;
  const { companies } = sel.data;
  const narrowed = Boolean(f.year || f.department || f.status || f.records || sel.dated || f.job);

  const counts = countApplications(apps, progress);
  const group = (keyOf) => {
    const out = new Map();
    for (const s of students) {
      const k = keyOf(s);
      if (!out.has(k)) out.set(k, { label: k, total: 0, placed: 0 });
      out.get(k).total += 1;
      if (isPlaced(s)) out.get(k).placed += 1;
    }
    return [...out.values()].map(r => ({ ...r, rate: rate(r.placed, r.total) }));
  };

  const byCompany = new Map();
  for (const a of apps) {
    if (!byCompany.has(a.company_id)) byCompany.set(a.company_id, []);
    byCompany.get(a.company_id).push(a);
  }
  const perCompany = [...byCompany].map(([id, own]) => {
    const n = countApplications(own, progress);
    return { id, label: own[0].company_name, logo: own[0].company_logo, applications: n.applications, offers: n.offers, offered: n.offers_pending, hired: n.hired_applications, hired_students: n.hired };
  });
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
      companies: companies.map(c => ({ id: c.id, name: c.name })),
      academic_years: yearsOnRecord(sel.data, f.records),
      jobs: sel.data.drives.filter(d => !company || d.company_id === company.id).map(d => ({ id: d.id, title: d.title, company: d.company_name }))
    },
    undated_placed: sel.undated,
    conversion: conversion(apps, progress),
    kpis: {
      students: students.length,
      placed: placed.length,
      rate: rate(placed.length, students.length),
      companies: company ? 1 : companies.length,
      open_drives: drives.filter(d => d.status === 'open').length,
      ...counts
    },
    data_quality: dataQuality({ students, apps, drives }),
    salary: salaryStats(placed.map(s => s.placed_package)),
    by_department: group(s => s.department || 'Not set').sort((a, b) => b.placed - a.placed || b.rate - a.rate || b.total - a.total),
    by_year: group(s => (s.batch_year ? String(s.batch_year) : 'Not set')).sort((a, b) => a.label.localeCompare(b.label)),
    monthly: monthly(apps, progress),
    by_company: perCompany.sort((a, b) => b.offers - a.offers || b.applications - a.applications),
    funnel: funnel(apps, progress),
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
/* GET /api/insights/compare  ?academic_year=2026-27, and the filters  */
/*   above except dates and placement status                           */
/* ------------------------------------------------------------------ */
router.get('/compare', requireRole('admin', 'officer'), (req, res) => {
  try {
    const f = parseFilters(req.query);
    if (f.from || f.to) throw new FilterError('The comparison takes an academic year, not dates.');
    res.json({ generated_at: new Date().toISOString(), ...compareYears(f) });
  } catch (e) {
    if (e instanceof FilterError) return res.status(e.status).json({ error: e.message });
    throw e;
  }
});

/* ------------------------------------------------------------------ */
/* GET /api/insights/recruiter  ?drive=12                              */
/* ------------------------------------------------------------------ */
router.get('/recruiter', requireRole('recruiter'), (req, res) => {
  closeExpiredDrives();
  const company = db.prepare('SELECT id, name FROM companies WHERE owner_id = ?').get(req.user.id);
  if (!company) return res.status(404).json({ error: 'No company profile is linked to this account.' });

  const drives = db.prepare(`SELECT d.id, d.title, d.status, d.openings, ${DRIVE_IS_DEMO} AS is_demo FROM drives d JOIN companies c ON c.id = d.company_id WHERE d.company_id = ? ORDER BY d.created_at DESC, d.id DESC`).all(company.id);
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
  const progress = progressOf(apps);
  const counts = countApplications(apps, progress);
  res.json({
    generated_at: new Date().toISOString(),
    filters: { drive: driveId },
    data_quality: dataQuality({ apps, drives: driveId ? drives.filter(d => d.id === driveId) : drives }),
    drives: drives.map(d => {
      const own = apps.filter(a => a.drive_id === d.id);
      const n = (...s) => own.filter(a => s.includes(a.status)).length;
      return { id: d.id, title: d.title, status: d.status, openings: Number(d.openings) || 0,
        applications: own.length, in_play: n('shortlisted', 'in_process'), offered: n('offered'), hired: n('hired') };
    }),
    kpis: {
      drives: drives.length,
      open_drives: drives.filter(d => d.status === 'open').length,
      ...counts,
      offered: counts.offers_pending
    },
    funnel: funnel(apps, progress),
    by_status: toRows(status),
    monthly: monthly(apps, progress),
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
  closeExpiredDrives();
  const me = req.user.id;
  const apps = db.prepare(`${APPLICATION_ROWS} WHERE a.student_id = ?`).all(me);
  const mine = new Set(csv(db.prepare('SELECT skills FROM students WHERE user_id = ?').get(me)?.skills).map(canonicalSkill));

  const open = db.prepare(`
    SELECT d.*, c.industry AS company_industry, ${DRIVE_IS_DEMO} AS is_demo FROM drives d JOIN companies c ON c.id = d.company_id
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
    generated_at: new Date().toISOString(),
    data_quality: dataQuality({ apps, drives: open }),
    kpis: { ...countApplications(apps), open_drives: open.length },
    by_status: toRows(tally(apps, a => a.status)),
    funnel: funnel(apps),
    skill_demand: demand,
    interviews,
    slot_invites: waitingForStudent(me),
    recent
  });
});

module.exports = router;
