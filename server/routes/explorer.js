'use strict';
const express = require('express');
const db = require('../db');
const { requireAuth, requireRole, requirePermission } = require('../middleware/auth');
const { notify } = require('../utils/notify');
const { logActivity } = require('../utils/activity');
const { hydrateProjects } = require('./projects');
const { readPage, orderBy, paging, slicePage } = require('../utils/paginate');

const router = express.Router();
router.use(requireAuth);

const isStaff = (u) => u && (u.role === 'admin' || u.role === 'officer');

function parseJson(raw, fallback) {
  try { return JSON.parse(raw); } catch { return fallback; }
}

const { verifiedSkills } = require('../utils/events');

function getOrCreateVisibility(studentId) {
  db.prepare('INSERT OR IGNORE INTO student_profile_visibility (student_id, show_to_recruiters, allow_resume_download, allow_contact_enquiry, officer_approved) VALUES (?, 0, 0, 0, 0)').run(studentId); // private by default (BUG-038)
  return db.prepare('SELECT * FROM student_profile_visibility WHERE student_id = ?').get(studentId);
}

// Skill Academy certificates: issued (not revoked) only, with the public
// verification link. Shown under the same "show certifications" setting.
const ACADEMY_CERT_SQL = `
  SELECT c.student_id, c.certificate_code, c.course_title, c.course_level, c.issue_date
  FROM certificates c WHERE c.status = 'issued' AND c.is_demo = 0 AND c.student_id IN (%IDS%)
  ORDER BY c.issue_date DESC`;
function academyCertificatesFor(studentIds) {
  const map = new Map();
  if (!studentIds.length) return map;
  const rows = db.prepare(ACADEMY_CERT_SQL.replace('%IDS%', studentIds.map(() => '?').join(','))).all(...studentIds);
  for (const r of rows) {
    if (!map.has(r.student_id)) map.set(r.student_id, []);
    map.get(r.student_id).push({
      certificate_code: r.certificate_code, course_title: r.course_title, course_level: r.course_level,
      issue_date: r.issue_date, verify_path: `/verify/${r.certificate_code}`
    });
  }
  return map;
}

function collectCertifications(studentId, rawTextCerts) {
  const rec = db.prepare('SELECT certifications_json FROM resume_records WHERE student_id = ?').get(studentId);
  const fromResume = parseJson(rec?.certifications_json || '[]', [])
    .map(c => (typeof c === 'string' ? c : [c?.name, c?.issuer, c?.year].filter(Boolean).join(' · ')))
    .filter(Boolean);
  const fromProfile = String(rawTextCerts || '').split(',').map(s => s.trim()).filter(Boolean);
  return [...new Set([...fromResume, ...fromProfile])];
}

/* ==========================================================================
   Student Privacy & Visibility Controls
   ========================================================================== */
router.get('/visibility/me', requireRole('student'), (req, res) => {
  res.json({ visibility: getOrCreateVisibility(req.user.id) });
});

router.put('/visibility/me', requireRole('student'), (req, res) => {
  getOrCreateVisibility(req.user.id);
  const b = req.body || {};
  const fields = [
    'show_to_recruiters',
    'show_coding_stats',
    'show_projects',
    'allow_resume_download',
    'allow_contact_enquiry',
    'show_certifications'
  ];

  const sets = [];
  const vals = [];
  for (const f of fields) {
    if (Object.prototype.hasOwnProperty.call(b, f)) {
      sets.push(`${f} = ?`);
      vals.push(b[f] ? 1 : 0);
    }
  }
  if (!sets.length) return res.status(400).json({ error: 'No visibility preferences provided.' });

  sets.push('updated_by = ?', "updated_at = datetime('now')");
  vals.push(req.user.id, req.user.id);

  db.prepare(`UPDATE student_profile_visibility SET ${sets.join(', ')} WHERE student_id = ?`).run(...vals);
  res.json({ visibility: getOrCreateVisibility(req.user.id), message: 'Privacy & visibility preferences saved.' });
});

/* ==========================================================================
   Officer / Admin Student Visibility Governance
   ========================================================================== */
const VISIBILITY_SORTS = {
  student: 'u.name COLLATE NOCASE', department: 's.department COLLATE NOCASE', coding: 'COALESCE(lb.total_score, 0)',
  projects: "(SELECT COUNT(*) FROM student_projects sp WHERE sp.student_id = u.id AND sp.verification_status = 'Approved')",
  consent: 'COALESCE(v.show_to_recruiters, 0)', approval: 'COALESCE(v.officer_approved, 0)'
};
router.get('/visibility/students', requirePermission('manage_student_visibility'), (req, res) => {
  const p = readPage(req.query, VISIBILITY_SORTS);
  const where = ["u.role = 'student'"];
  const params = [];
  if (req.query.department) { where.push('s.department = ?'); params.push(req.query.department); }
  if (req.query.q) {
    where.push('(u.name LIKE ? OR u.email LIKE ? OR s.roll_no LIKE ?)');
    const like = `%${req.query.q}%`;
    params.push(like, like, like);
  }

  const cut = p
    ? paging(p, db.prepare(`SELECT COUNT(*) c FROM users u JOIN students s ON s.user_id = u.id WHERE ${where.join(' AND ')}`).get(...params).c)
    : { limit: 250, offset: 0 };
  const rows = db.prepare(`
    SELECT u.id AS student_id, u.name, u.email, u.status,
           s.roll_no, s.department, s.programme, s.batch_year, s.cgpa,
           COALESCE(v.show_to_recruiters, 0) AS show_to_recruiters,
           COALESCE(v.show_coding_stats, 1) AS show_coding_stats,
           COALESCE(v.show_projects, 1) AS show_projects,
           COALESCE(v.allow_resume_download, 0) AS allow_resume_download,
           COALESCE(v.allow_contact_enquiry, 0) AS allow_contact_enquiry,
           COALESCE(v.show_certifications, 1) AS show_certifications,
           COALESCE(v.officer_approved, 0) AS officer_approved,
           COALESCE(v.officer_note, '') AS officer_note,
           COALESCE(lb.total_score, 0) AS coding_score,
           COALESCE(lb.solved_count, 0) AS solved_count,
           (SELECT COUNT(*) FROM student_projects sp WHERE sp.student_id = u.id AND sp.verification_status = 'Approved') AS approved_projects,
           (SELECT COUNT(*) FROM student_projects sp WHERE sp.student_id = u.id) AS total_projects
    FROM users u
    JOIN students s ON s.user_id = u.id
    LEFT JOIN student_profile_visibility v ON v.student_id = u.id
    LEFT JOIN coding_leaderboard lb ON lb.scope_key = 'global' AND lb.student_id = u.id
    WHERE ${where.join(' AND ')}
    ORDER BY ${orderBy(p, VISIBILITY_SORTS, 'u.name ASC, u.id', 'u.name, u.id')}
    LIMIT ? OFFSET ?
  `).all(...params, cut.limit, cut.offset);

  res.json({ students: rows, paging: cut.info });
});

router.patch('/visibility/students/:studentId', requirePermission('manage_student_visibility'), (req, res) => {
  const studentId = Number(req.params.studentId);
  const stu = db.prepare("SELECT id, name FROM users WHERE id = ? AND role = 'student'").get(studentId);
  if (!stu) return res.status(404).json({ error: 'Student not found.' });

  const prev = getOrCreateVisibility(studentId);
  const b = req.body || {};
  const boolFields = [
    'show_to_recruiters', 'show_coding_stats', 'show_projects',
    'allow_resume_download', 'allow_contact_enquiry', 'show_certifications', 'officer_approved'
  ];

  const sets = [];
  const vals = [];
  for (const f of boolFields) {
    if (Object.prototype.hasOwnProperty.call(b, f)) {
      sets.push(`${f} = ?`);
      vals.push(b[f] ? 1 : 0);
    }
  }
  if (Object.prototype.hasOwnProperty.call(b, 'officer_note')) {
    sets.push('officer_note = ?');
    vals.push(String(b.officer_note || '').trim());
  }
  if (!sets.length) return res.status(400).json({ error: 'Nothing to update.' });

  sets.push('updated_by = ?', "updated_at = datetime('now')");
  vals.push(req.user.id, studentId);

  db.prepare(`UPDATE student_profile_visibility SET ${sets.join(', ')} WHERE student_id = ?`).run(...vals);
  const next = getOrCreateVisibility(studentId);

  logActivity(req.user, 'update_student_visibility', 'student', studentId,
    `Updated recruiter visibility settings for ${stu.name} (officer_approved=${next.officer_approved})`);

  if (prev.officer_approved !== next.officer_approved) {
    notify(
      studentId,
      next.officer_approved ? 'Recruiter profile visibility enabled' : 'Recruiter profile visibility paused',
      next.officer_note || (next.officer_approved
        ? 'Your technical profile is authorized for recruiter discovery.'
        : 'Placement cell paused recruiter visibility for your profile.'),
      '#/profile'
    );
  }

  res.json({ visibility: next, message: 'Student visibility updated.' });
});

/* ==========================================================================
   Recruiter Talent & Project Explorer — Students List
   ========================================================================== */
router.get('/students', requireRole('recruiter', 'admin', 'officer'), (req, res) => {
  const {
    q, department, skill, language, project_category, tech_stack,
    coding_perf, project_status, certification, shortlisted_only
  } = req.query;
  const p = readPage(req.query);
  // These filters need the projects and certificates of every match, so the
  // page is cut out afterwards. Without them the database does it.
  const filtersLater = Boolean(language || project_category || tech_stack || coding_perf || certification || project_status === 'has_approved');

  const isRec = req.user.role === 'recruiter';
  const where = ["u.role = 'student'", "u.status = 'active'"];
  const params = [];

  if (isRec) {
    where.push('COALESCE(v.show_to_recruiters, 1) = 1');
    where.push('COALESCE(v.officer_approved, 1) = 1');
  }
  if (department) {
    where.push('s.department = ?');
    params.push(department);
  }
  if (skill) {
    where.push('s.skills LIKE ?');
    params.push(`%${skill}%`);
  }
  if (q) {
    where.push(`(u.name LIKE ? OR s.roll_no LIKE ? OR s.skills LIKE ? OR s.about LIKE ?
      OR EXISTS (SELECT 1 FROM student_projects sp WHERE sp.student_id = u.id AND sp.verification_status = 'Approved' AND sp.title LIKE ?))`);
    const like = `%${q}%`;
    params.push(like, like, like, like, like);
  }
  if (shortlisted_only === '1' || shortlisted_only === 'true') {
    where.push('EXISTS (SELECT 1 FROM recruiter_shortlists rs WHERE rs.recruiter_id = ? AND rs.student_id = u.id)');
    params.push(req.user.id);
  }

  let cut = p
    ? filtersLater ? { limit: -1, offset: 0 }
      : paging(p, db.prepare(`SELECT COUNT(*) c FROM users u JOIN students s ON s.user_id = u.id
          LEFT JOIN student_profile_visibility v ON v.student_id = u.id WHERE ${where.join(' AND ')}`).get(...params).c)
    : { limit: 250, offset: 0 };
  const rows = db.prepare(`
    SELECT u.id, u.name, u.email, u.phone,
           s.roll_no, s.department, s.programme, s.batch_year, s.cgpa,
           s.backlogs_active, s.skills, s.about, s.github, s.linkedin,
           s.resume_path, s.resume_name, s.certifications, s.placed,
           COALESCE(v.show_to_recruiters, 1) AS show_to_recruiters,
           COALESCE(v.show_coding_stats, 1) AS show_coding_stats,
           COALESCE(v.show_projects, 1) AS show_projects,
           COALESCE(v.allow_resume_download, 1) AS allow_resume_download,
           COALESCE(v.allow_contact_enquiry, 1) AS allow_contact_enquiry,
           COALESCE(v.show_certifications, 1) AS show_certifications,
           COALESCE(v.officer_approved, 1) AS officer_approved,
           lb.total_score, lb.solved_count, lb.easy_solved, lb.medium_solved, lb.hard_solved,
           lb.rank_position AS global_rank, lb.languages_used,
           rs.status AS shortlist_status, rs.note AS shortlist_note
    FROM users u
    JOIN students s ON s.user_id = u.id
    LEFT JOIN student_profile_visibility v ON v.student_id = u.id
    LEFT JOIN coding_leaderboard lb ON lb.scope_key = 'global' AND lb.student_id = u.id
    LEFT JOIN recruiter_shortlists rs ON rs.recruiter_id = ? AND rs.student_id = u.id
    WHERE ${where.join(' AND ')}
    ORDER BY COALESCE(lb.total_score, 0) DESC, s.cgpa DESC, u.name ASC, u.id
    LIMIT ? OFFSET ?
  `).all(req.user.id, ...params, cut.limit, cut.offset);

  const studentIds = rows.map(r => r.id);
  let projectsByStudent = new Map();
  let compRanksByStudent = new Map();
  const academyByStudent = academyCertificatesFor(studentIds);

  if (studentIds.length) {
    const ph = studentIds.map(() => '?').join(',');
    const targetStatus = (!isRec && project_status && project_status !== 'Approved') ? project_status : 'Approved';
    const projRows = db.prepare(`
      SELECT * FROM student_projects
      WHERE student_id IN (${ph}) AND verification_status = ?
      ORDER BY is_featured DESC, updated_at DESC
    `).all(...studentIds, targetStatus);
    const hydrated = hydrateProjects(projRows);
    for (const p of hydrated) {
      if (!projectsByStudent.has(p.student_id)) projectsByStudent.set(p.student_id, []);
      projectsByStudent.get(p.student_id).push(p);
    }

    const compRows = db.prepare(`
      SELECT cl.student_id, c.id AS competition_id, c.title, cl.rank_position, cl.total_score, cl.solved_count
      FROM coding_leaderboard cl
      JOIN coding_competitions c ON c.id = cl.competition_id
      WHERE cl.student_id IN (${ph}) AND cl.competition_id IS NOT NULL AND c.results_published = 1
      ORDER BY cl.rank_position ASC
    `).all(...studentIds);
    for (const cr of compRows) {
      if (!compRanksByStudent.has(cr.student_id)) compRanksByStudent.set(cr.student_id, []);
      compRanksByStudent.get(cr.student_id).push(cr);
    }
  }

  let profiles = rows.map(r => {
    const canCoding = !isRec || r.show_coding_stats === 1;
    const canProjects = !isRec || r.show_projects === 1;
    const canCerts = !isRec || r.show_certifications === 1;
    const canContact = !isRec || r.allow_contact_enquiry === 1;
    const canResume = (!isRec || r.allow_resume_download === 1) && !!r.resume_path;

    const projects = canProjects ? (projectsByStudent.get(r.id) || []) : [];
    const codingLangs = canCoding ? parseJson(r.languages_used || '[]', []) : [];
    const projLangs = projects.flatMap(p => p.languages || []);
    const allLanguages = [...new Set([...codingLangs, ...projLangs])];
    const certifications = canCerts ? collectCertifications(r.id, r.certifications) : [];
    const academyCertificates = canCerts ? (academyByStudent.get(r.id) || []) : [];
    const compAchievements = canCoding ? (compRanksByStudent.get(r.id) || []) : [];

    return {
      id: r.id,
      name: r.name,
      roll_no: r.roll_no,
      department: r.department,
      programme: r.programme,
      batch_year: r.batch_year,
      cgpa: r.cgpa,
      backlogs_active: r.backlogs_active,
      skills: String(r.skills || '').split(',').map(x => x.trim()).filter(Boolean),
      about: r.about,
      github: r.github,
      linkedin: r.linkedin,
      placed: !!r.placed,
      email: canContact ? r.email : null,
      phone: canContact ? r.phone : null,
      resume_name: canResume ? r.resume_name : null,
      permissions: {
        show_coding_stats: !!r.show_coding_stats,
        show_projects: !!r.show_projects,
        allow_resume_download: canResume,
        allow_contact_enquiry: canContact,
        show_certifications: !!r.show_certifications
      },
      coding: canCoding ? {
        total_score: Number(r.total_score || 0),
        solved_count: Number(r.solved_count || 0),
        easy_solved: Number(r.easy_solved || 0),
        medium_solved: Number(r.medium_solved || 0),
        hard_solved: Number(r.hard_solved || 0),
        global_rank: r.global_rank || null,
        languages_used: codingLangs,
        competition_achievements: compAchievements
      } : null,
      languages: allLanguages,
      projects,
      certifications,
      academy_certificates: academyCertificates,
      shortlist_status: r.shortlist_status || null,
      shortlist_note: r.shortlist_note || ''
    };
  });

  // Apply post-hydration filters cleanly
  if (language) {
    const lq = language.toLowerCase();
    profiles = profiles.filter(p => p.languages.some(l => l.toLowerCase() === lq));
  }
  if (project_category) {
    profiles = profiles.filter(p => p.projects.some(pr => pr.category === project_category));
  }
  if (tech_stack) {
    const tq = tech_stack.toLowerCase();
    profiles = profiles.filter(p =>
      p.projects.some(pr => pr.all_tech.some(t => t.toLowerCase().includes(tq))) ||
      p.skills.some(s => s.toLowerCase().includes(tq))
    );
  }
  if (coding_perf) {
    profiles = profiles.filter(p => {
      if (!p.coding) return false;
      if (coding_perf === 'active') return p.coding.total_score > 0 || p.coding.solved_count > 0;
      if (coding_perf === 'intermediate') return p.coding.total_score >= 30 || p.coding.solved_count >= 2;
      if (coding_perf === 'top') return p.coding.total_score >= 60 || p.coding.solved_count >= 4;
      if (coding_perf === 'competition_ranked') return p.coding.competition_achievements.length > 0;
      return true;
    });
  }
  if (certification) {
    const cq = certification.toLowerCase();
    profiles = profiles.filter(p => p.certifications.some(c => c.toLowerCase().includes(cq))
      || p.academy_certificates.some(c => c.course_title.toLowerCase().includes(cq)));
  }
  if (project_status === 'has_approved') {
    profiles = profiles.filter(p => p.projects.length > 0);
  }
  if (p && filtersLater) {
    const page = slicePage(p, profiles);
    profiles = page.rows;
    cut = { info: page.info };
  }

  res.json({ students: profiles, paging: cut.info });
});

/* ==========================================================================
   GET /api/explorer/students/:studentId — Full Technical Profile
   ========================================================================== */
router.get('/students/:studentId', requireRole('recruiter', 'admin', 'officer'), (req, res) => {
  const sid = Number(req.params.studentId);
  const isRec = req.user.role === 'recruiter';

  const r = db.prepare(`
    SELECT u.id, u.name, u.email, u.phone, u.status,
           s.roll_no, s.department, s.programme, s.batch_year, s.cgpa, s.tenth_pct, s.twelfth_pct,
           s.backlogs_active, s.skills, s.about, s.github, s.linkedin,
           s.resume_path, s.resume_name, s.certifications, s.placed, s.placed_company,
           s.academic_verified, s.academic_verified_at
    FROM users u
    JOIN students s ON s.user_id = u.id
    WHERE u.id = ? AND u.role = 'student'
  `).get(sid);

  if (!r || (isRec && r.status !== 'active')) {
    return res.status(404).json({ error: 'Student profile not found.' });
  }

  const vis = getOrCreateVisibility(sid);
  if (isRec && (!vis.show_to_recruiters || !vis.officer_approved)) {
    return res.status(403).json({ error: 'This student profile is not currently shared with recruiters.' });
  }

  const canCoding = !isRec || vis.show_coding_stats === 1;
  const canProjects = !isRec || vis.show_projects === 1;
  const canCerts = !isRec || vis.show_certifications === 1;
  const canContact = !isRec || vis.allow_contact_enquiry === 1;
  const canResume = (!isRec || vis.allow_resume_download === 1) && !!r.resume_path;

  const projRows = canProjects
    ? db.prepare(`
        SELECT * FROM student_projects
        WHERE student_id = ? ${isRec ? "AND verification_status = 'Approved'" : ''}
        ORDER BY is_featured DESC, updated_at DESC
      `).all(sid)
    : [];
  const projects = hydrateProjects(projRows);

  let coding = null;
  if (canCoding) {
    const lb = db.prepare("SELECT * FROM coding_leaderboard WHERE scope_key = 'global' AND student_id = ?").get(sid);
    const solvedChallenges = db.prepare(`
      SELECT q.id, q.title, q.difficulty, q.marks, MAX(s.score) AS best_score,
             GROUP_CONCAT(DISTINCT s.language) AS languages, MAX(s.submitted_at) AS solved_at
      FROM coding_submissions s
      JOIN coding_questions q ON q.id = s.question_id
      WHERE s.student_id = ? AND s.status = 'accepted' AND s.is_run_only = 0
      GROUP BY q.id
      ORDER BY solved_at DESC
    `).all(sid).map(c => ({ ...c, languages: String(c.languages || '').split(',').filter(Boolean) }));

    const compAchievements = db.prepare(`
      SELECT c.id AS competition_id, c.title, c.start_at, cl.rank_position, cl.total_score, cl.solved_count
      FROM coding_leaderboard cl
      JOIN coding_competitions c ON c.id = cl.competition_id
      WHERE cl.student_id = ? AND cl.competition_id IS NOT NULL AND c.results_published = 1
      ORDER BY cl.rank_position ASC
    `).all(sid);

    coding = {
      total_score: Number(lb?.total_score || 0),
      solved_count: Number(lb?.solved_count || 0),
      easy_solved: Number(lb?.easy_solved || 0),
      medium_solved: Number(lb?.medium_solved || 0),
      hard_solved: Number(lb?.hard_solved || 0),
      global_rank: lb?.rank_position || null,
      languages_used: parseJson(lb?.languages_used || '[]', []),
      solved_challenges: solvedChallenges,
      competition_achievements: compAchievements
    };
  }

  const certifications = canCerts ? collectCertifications(sid, r.certifications) : [];
  const academyCertificates = canCerts ? (academyCertificatesFor([sid]).get(sid) || []) : [];
  // What Events Center attendance confirmed, under the same "show certifications" setting.
  const eventCertificates = canCerts ? db.prepare("SELECT certificate_code, event_title, category_name, issue_date FROM event_certificates WHERE student_id = ? AND status = 'issued' ORDER BY issue_date DESC, id DESC").all(sid)
    .map(c => ({ ...c, verify_path: `/verify/${c.certificate_code}` })) : [];
  const eventSkills = canCerts ? verifiedSkills(sid).map(k => k.skill) : [];
  const allLanguages = [...new Set([
    ...(coding?.languages_used || []),
    ...projects.flatMap(p => p.languages || [])
  ])];

  const shortlist = isRec
    ? db.prepare('SELECT * FROM recruiter_shortlists WHERE recruiter_id = ? AND student_id = ?').get(req.user.id, sid) || null
    : null;

  res.json({
    student: {
      id: r.id,
      name: r.name,
      roll_no: r.roll_no,
      department: r.department,
      programme: r.programme,
      batch_year: r.batch_year,
      cgpa: r.cgpa,
      tenth_pct: r.tenth_pct,
      twelfth_pct: r.twelfth_pct,
      backlogs_active: r.backlogs_active,
      academic_verified: !!r.academic_verified,
      academic_verified_at: r.academic_verified_at,
      skills: String(r.skills || '').split(',').map(x => x.trim()).filter(Boolean),
      about: r.about,
      github: r.github,
      linkedin: r.linkedin,
      placed: !!r.placed,
      placed_company: r.placed_company,
      email: canContact ? r.email : null,
      phone: canContact ? r.phone : null,
      resume_name: canResume ? r.resume_name : null,
      permissions: {
        show_coding_stats: !!vis.show_coding_stats,
        show_projects: !!vis.show_projects,
        allow_resume_download: canResume,
        allow_contact_enquiry: canContact,
        show_certifications: !!vis.show_certifications
      },
      languages: allLanguages,
      coding,
      projects,
      certifications,
      academy_certificates: academyCertificates,
      event_certificates: eventCertificates,
      verified_skills: eventSkills,
      shortlist
    }
  });
});

/* ==========================================================================
   GET /api/explorer/projects — Verified Project Showcase (Recruiter & Staff)
   ========================================================================== */
router.get('/projects', requireRole('recruiter', 'admin', 'officer'), (req, res) => {
  const { q, category, tech_stack, language, department } = req.query;
  const p = readPage(req.query);
  const isRec = req.user.role === 'recruiter';

  const where = ["u.status = 'active'"];
  const params = [];

  if (isRec) {
    where.push("p.verification_status = 'Approved'");
    where.push('COALESCE(v.show_to_recruiters, 1) = 1');
    where.push('COALESCE(v.show_projects, 1) = 1');
    where.push('COALESCE(v.officer_approved, 1) = 1');
  } else if (req.query.verification_status) {
    where.push('p.verification_status = ?');
    params.push(req.query.verification_status);
  } else {
    where.push("p.verification_status = 'Approved'");
  }

  if (category) { where.push('p.category = ?'); params.push(category); }
  if (department) { where.push('s.department = ?'); params.push(department); }
  if (q) {
    where.push('(p.title LIKE ? OR p.description LIKE ? OR u.name LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }
  if (language) {
    where.push('EXISTS (SELECT 1 FROM project_technologies pt WHERE pt.project_id = p.id AND LOWER(pt.name) = LOWER(?))');
    params.push(language);
  }
  if (tech_stack) {
    where.push('EXISTS (SELECT 1 FROM project_technologies pt WHERE pt.project_id = p.id AND LOWER(pt.name) LIKE LOWER(?))');
    params.push(`%${tech_stack}%`);
  }

  const cut = p
    ? paging(p, db.prepare(`SELECT COUNT(*) c FROM student_projects p JOIN users u ON u.id = p.student_id JOIN students s ON s.user_id = p.student_id
        LEFT JOIN student_profile_visibility v ON v.student_id = p.student_id WHERE ${where.join(' AND ')}`).get(...params).c)
    : { limit: 200, offset: 0 };
  const rows = db.prepare(`
    SELECT p.*, u.name AS student_name, s.roll_no, s.department, s.programme, s.batch_year, s.cgpa
    FROM student_projects p
    JOIN users u ON u.id = p.student_id
    JOIN students s ON s.user_id = p.student_id
    LEFT JOIN student_profile_visibility v ON v.student_id = p.student_id
    WHERE ${where.join(' AND ')}
    ORDER BY p.is_featured DESC, p.verified_at DESC, p.updated_at DESC, p.id
    LIMIT ? OFFSET ?
  `).all(...params, cut.limit, cut.offset);

  res.json({ projects: hydrateProjects(rows), paging: cut.info });
});

/* ==========================================================================
   GET /api/explorer/coding-performance — Dedicated Recruiter Coding Section
   ========================================================================== */
const CODING_SORTS = {
  rank: '-cl.total_score', student: 'u.name COLLATE NOCASE', department: 's.department COLLATE NOCASE', score: 'cl.total_score', solved: 'cl.solved_count'
};
router.get('/coding-performance', requireRole('recruiter', 'admin', 'officer'), (req, res) => {
  const p = readPage(req.query, CODING_SORTS);
  const isRec = req.user.role === 'recruiter';
  const { language, department, min_score, difficulty } = req.query;

  const where = ["cl.scope_key = 'global'", "u.status = 'active'"];
  const params = [];

  if (isRec) {
    where.push('COALESCE(v.show_to_recruiters, 1) = 1');
    where.push('COALESCE(v.show_coding_stats, 1) = 1');
    where.push('COALESCE(v.officer_approved, 1) = 1');
  }
  if (department) { where.push('s.department = ?'); params.push(department); }
  if (language) { where.push('cl.languages_used LIKE ?'); params.push(`%"${language}"%`); }
  if (min_score) { where.push('cl.total_score >= ?'); params.push(Number(min_score)); }
  if (difficulty === 'Easy') where.push('cl.easy_solved > 0');
  if (difficulty === 'Medium') where.push('cl.medium_solved > 0');
  if (difficulty === 'Hard') where.push('cl.hard_solved > 0');

  const from = `FROM coding_leaderboard cl
    JOIN users u ON u.id = cl.student_id
    JOIN students s ON s.user_id = cl.student_id
    LEFT JOIN student_profile_visibility v ON v.student_id = cl.student_id`;
  const cut = p
    ? paging(p, db.prepare(`SELECT COUNT(*) c ${from} WHERE ${where.join(' AND ')}`).get(...params).c)
    : { limit: 100, offset: 0 };
  const usual = 'cl.total_score DESC, cl.solved_count DESC, cl.student_id';
  const candidates = db.prepare(`
    SELECT ROW_NUMBER() OVER (ORDER BY ${usual}) AS display_rank, cl.*, u.name AS student_name, s.roll_no, s.department, s.programme, s.batch_year, s.cgpa,
           rs.status AS shortlist_status
    ${from}
    LEFT JOIN recruiter_shortlists rs ON rs.recruiter_id = ? AND rs.student_id = cl.student_id
    WHERE ${where.join(' AND ')}
    ORDER BY ${orderBy(p, CODING_SORTS, usual)}
    LIMIT ? OFFSET ?
  `).all(req.user.id, ...params, cut.limit, cut.offset).map(r => ({
    ...r,
    languages_used: parseJson(r.languages_used, [])
  }));

  const studentIds = candidates.map(c => c.student_id);
  const compMap = new Map();
  const solvedMap = new Map();

  if (studentIds.length) {
    const ph = studentIds.map(() => '?').join(',');
    const compRows = db.prepare(`
      SELECT cl.student_id, c.title, cl.rank_position, cl.total_score
      FROM coding_leaderboard cl
      JOIN coding_competitions c ON c.id = cl.competition_id
      WHERE cl.student_id IN (${ph}) AND cl.competition_id IS NOT NULL AND c.results_published = 1
      ORDER BY cl.rank_position ASC
    `).all(...studentIds);
    for (const cr of compRows) {
      if (!compMap.has(cr.student_id)) compMap.set(cr.student_id, []);
      compMap.get(cr.student_id).push(cr);
    }

    const solvedRows = db.prepare(`
      SELECT cs.student_id, q.id AS question_id, q.title, q.difficulty
      FROM coding_submissions cs
      JOIN coding_questions q ON q.id = cs.question_id
      WHERE cs.student_id IN (${ph}) AND cs.status = 'accepted' AND cs.is_run_only = 0
      GROUP BY cs.student_id, q.id
    `).all(...studentIds);
    for (const sr of solvedRows) {
      if (!solvedMap.has(sr.student_id)) solvedMap.set(sr.student_id, []);
      solvedMap.get(sr.student_id).push(sr);
    }
  }

  const enriched = candidates.map(c => ({
    ...c,
    competitions: compMap.get(c.student_id) || [],
    completed_challenges: solvedMap.get(c.student_id) || []
  }));

  res.json({ candidates: enriched, paging: cut.info });
});

/* ==========================================================================
   Recruiter Shortlists & Contact Enquiries
   ========================================================================== */
router.get('/shortlists', requireRole('recruiter', 'admin', 'officer'), (req, res) => {
  const rows = db.prepare(`
    SELECT rs.*, u.name AS student_name, s.roll_no, s.department, s.batch_year, s.cgpa,
           sp.title AS project_title,
           COALESCE(lb.total_score, 0) AS coding_score,
           COALESCE(lb.solved_count, 0) AS solved_count
    FROM recruiter_shortlists rs
    JOIN users u ON u.id = rs.student_id
    JOIN students s ON s.user_id = rs.student_id
    LEFT JOIN student_projects sp ON sp.id = rs.project_id
    LEFT JOIN coding_leaderboard lb ON lb.scope_key = 'global' AND lb.student_id = rs.student_id
    WHERE rs.recruiter_id = ?
    ORDER BY rs.updated_at DESC
  `).all(req.user.id);

  res.json({ shortlists: rows });
});

router.post('/shortlists', requireRole('recruiter'), (req, res) => {
  const { student_id, project_id, status, note } = req.body || {};
  const sid = Number(student_id);
  const stu = db.prepare("SELECT id, name FROM users WHERE id = ? AND role = 'student' AND status = 'active'").get(sid);
  if (!stu) return res.status(404).json({ error: 'Student not found.' });

  const vis = getOrCreateVisibility(sid);
  if (!vis.show_to_recruiters || !vis.officer_approved) {
    return res.status(403).json({ error: 'This student is not available for recruiter shortlisting.' });
  }

  const nextStatus = ['shortlisted', 'contacted', 'interviewing', 'archived'].includes(status) ? status : 'shortlisted';
  db.prepare(`
    INSERT INTO recruiter_shortlists (recruiter_id, student_id, project_id, status, note, updated_at)
    VALUES (?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(recruiter_id, student_id) DO UPDATE SET
      project_id = COALESCE(excluded.project_id, recruiter_shortlists.project_id),
      status     = excluded.status,
      note       = COALESCE(excluded.note, recruiter_shortlists.note),
      updated_at = datetime('now')
  `).run(req.user.id, sid, project_id ? Number(project_id) : null, nextStatus, note ?? '');

  res.json({ message: `${stu.name} added to your shortlist.` });
});

router.delete('/shortlists/:studentId', requireRole('recruiter'), (req, res) => {
  db.prepare('DELETE FROM recruiter_shortlists WHERE recruiter_id = ? AND student_id = ?')
    .run(req.user.id, Number(req.params.studentId));
  res.json({ message: 'Removed from shortlist.' });
});

router.post('/enquiries', requireRole('recruiter'), (req, res) => {
  const { student_id, project_id, message } = req.body || {};
  const sid = Number(student_id);
  if (!String(message || '').trim()) {
    return res.status(400).json({ error: 'Enter a recruitment enquiry message.' });
  }

  const stu = db.prepare("SELECT id, name FROM users WHERE id = ? AND role = 'student' AND status = 'active'").get(sid);
  if (!stu) return res.status(404).json({ error: 'Student not found.' });

  const vis = getOrCreateVisibility(sid);
  if (!vis.show_to_recruiters || !vis.officer_approved || !vis.allow_contact_enquiry) {
    return res.status(403).json({ error: 'This student has disabled direct recruitment enquiries.' });
  }

  const comp = db.prepare('SELECT name FROM companies WHERE owner_id = ?').get(req.user.id);
  const senderLabel = comp?.name ? `${comp.name} (${req.user.name})` : req.user.name;

  db.prepare(`
    INSERT INTO recruiter_shortlists (recruiter_id, student_id, project_id, status, enquiry_message, updated_at)
    VALUES (?, ?, ?, 'contacted', ?, datetime('now'))
    ON CONFLICT(recruiter_id, student_id) DO UPDATE SET
      project_id      = COALESCE(excluded.project_id, recruiter_shortlists.project_id),
      status          = 'contacted',
      enquiry_message = excluded.enquiry_message,
      updated_at      = datetime('now')
  `).run(req.user.id, sid, project_id ? Number(project_id) : null, message.trim());

  notify(
    sid,
    `Recruitment Enquiry from ${comp?.name || req.user.name}`,
    `${senderLabel}: ${message.trim()}`,
    '#/notifications'
  );

  res.status(201).json({ message: `Recruitment enquiry sent to ${stu.name}.` });
});

module.exports = router;
