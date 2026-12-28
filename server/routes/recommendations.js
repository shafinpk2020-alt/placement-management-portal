'use strict';
const express = require('express');
const db = require('../db');
const { requireAuth, requireRole, requirePermission } = require('../middleware/auth');
const { logActivity } = require('../utils/activity');
const { readPage, orderBy, paging, slicePage } = require('../utils/paginate');
const {
  getSettings,
  updateSettings,
  buildStudentProfilesMap,
  extractDriveRequirements,
  scoreStudentForDrive,
  refreshStudentRecommendations,
  refreshAllRecommendations,
  ensureRecommendationsPopulated,
  getStudentRecommendations
} = require('../utils/recommender');

const { adviceFor, learningPlan } = require('../utils/matchAdvice');

const router = express.Router();
router.use(requireAuth);

function parseJson(raw, fallback) {
  try {
    const v = JSON.parse(raw || '');
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

function ownsDrive(user, drive) {
  if (user.role === 'admin' || user.role === 'officer') return true;
  const company = db.prepare('SELECT owner_id FROM companies WHERE id = ?').get(drive.company_id);
  return company && company.owner_id === user.id;
}

/* ==========================================================================
   Student Endpoints
   ========================================================================== */
router.get('/', requireRole('student'), (req, res) => {
  const data = getStudentRecommendations(req.user.id, req.query || {});
  if (!data) return res.status(404).json({ error: 'Student profile not found.' });
  res.json(data);
});

/** What would raise this student's match, by the portal's rules. POST adds an explanation from the AI service. */
router.get('/drives/:driveId/advice', requireRole('student'), async (req, res) => {
  const out = await adviceFor(req.user.id, Number(req.params.driveId));
  if (!out) return res.status(404).json({ error: 'This drive is not open.' });
  res.json(out);
});
router.post('/drives/:driveId/advice', requireRole('student'), async (req, res) => {
  const out = await adviceFor(req.user.id, Number(req.params.driveId), { ai: true });
  if (!out) return res.status(404).json({ error: 'This drive is not open.' });
  res.json(out);
});

router.get('/learning-plan', requireRole('student'), (req, res) => {
  const hours = Math.min(40, Math.max(2, Math.round(Number(req.query.hours)) || 8));
  res.json(learningPlan(req.user.id, hours));
});

router.get('/history', requireRole('student'), (req, res) => {
  const limit = Math.min(200, Math.max(10, Number(req.query.limit || 80)));
  const rows = db.prepare(`
    SELECT rh.*, d.title AS drive_title, d.status AS drive_status, c.name AS company_name, c.logo_url AS company_logo
    FROM recommendation_history rh
    JOIN drives d ON d.id = rh.drive_id
    JOIN companies c ON c.id = d.company_id
    WHERE rh.student_id = ?
    ORDER BY rh.created_at DESC, rh.id DESC
    LIMIT ?
  `).all(req.user.id, limit).map(r => ({
    ...r,
    eligible: r.eligible === 1,
    previous_eligible: r.previous_eligible === null ? null : r.previous_eligible === 1,
    matching_skills: parseJson(r.matching_skills_json, []),
    missing_skills: parseJson(r.missing_skills_json, []),
    reasons: parseJson(r.reasons_json, [])
  }));

  res.json({ history: rows });
});

router.post('/refresh', requireRole('student'), (req, res) => {
  refreshStudentRecommendations(req.user.id, 'manual_refresh', 'Manual recommendation refresh requested by student.');
  const data = getStudentRecommendations(req.user.id, req.query || {});
  res.json({ ...data, message: 'Recommendations refreshed from your latest profile.' });
});

/* ==========================================================================
   Recruiter / Admin / Officer: Suitable Candidate Matches for a Drive
   ========================================================================== */
/* Scores of a drive that is not open are worked out here, so this list is sorted here too. */
const CANDIDATE_SORTS = { candidate: c => c.name.toLowerCase(), match: c => c.match_score, eligibility: c => Number(c.eligible), academics: c => Number(c.cgpa || 0) };
router.get('/drives/:driveId/candidates', requireRole('recruiter', 'admin', 'officer'), (req, res) => {
  if (req.user.role === 'recruiter' && req.user.status !== 'active') {
    return res.status(403).json({ error: 'Your recruiter account is awaiting approval from the placement cell.' });
  }

  const drive = db.prepare(`
    SELECT d.*, c.name AS company_name, c.industry AS company_industry, c.owner_id
    FROM drives d
    JOIN companies c ON c.id = d.company_id
    WHERE d.id = ?
  `).get(req.params.driveId);

  if (!drive) return res.status(404).json({ error: 'Drive not found.' });
  if (!ownsDrive(req.user, drive)) {
    return res.status(403).json({ error: 'This drive belongs to another company.' });
  }

  const isRecruiter = req.user.role === 'recruiter';
  const settings = getSettings();
  const reqs = extractDriveRequirements(drive);

  // Applied students for this drive
  const apps = db.prepare('SELECT id, student_id, status, applied_at FROM applications WHERE drive_id = ?').all(drive.id);
  const appByStudent = new Map(apps.map(a => [a.student_id, a]));

  let candidates = [];
  if (drive.status === 'open') {
    ensureRecommendationsPopulated();
    const rows = db.prepare(`
      SELECT jr.*, u.id AS student_id, u.name, u.email, u.phone,
             s.roll_no, s.department, s.programme, s.batch_year, s.cgpa,
             s.tenth_pct, s.twelfth_pct, s.backlogs_active, s.skills, s.certifications, s.interests,
             s.github, s.linkedin, s.resume_name, (s.resume_path IS NOT NULL) AS has_resume, s.placed,
             COALESCE(v.show_to_recruiters, 1) AS show_to_recruiters,
             COALESCE(v.show_coding_stats, 1) AS show_coding_stats,
             COALESCE(v.show_projects, 1) AS show_projects,
             COALESCE(v.allow_resume_download, 1) AS allow_resume_download,
             COALESCE(v.allow_contact_enquiry, 1) AS allow_contact_enquiry,
             COALESCE(v.show_certifications, 1) AS show_certifications,
             COALESCE(v.officer_approved, 1) AS officer_approved,
             lb.total_score AS coding_score, lb.solved_count AS coding_solved,
             rs.status AS shortlist_status
      FROM job_recommendations jr
      JOIN users u ON u.id = jr.student_id
      JOIN students s ON s.user_id = u.id
      LEFT JOIN student_profile_visibility v ON v.student_id = u.id
      LEFT JOIN coding_leaderboard lb ON lb.scope_key = 'global' AND lb.student_id = u.id
      LEFT JOIN recruiter_shortlists rs ON rs.recruiter_id = ? AND rs.student_id = u.id
      WHERE jr.drive_id = ? AND u.status = 'active'
      ORDER BY jr.match_score DESC, jr.eligible DESC, s.cgpa DESC
    `).all(req.user.id, drive.id);

    candidates = rows.map(r => {
      const app = appByStudent.get(r.student_id) || null;
      return {
        student_id: r.student_id,
        name: r.name,
        email: r.email,
        phone: r.phone,
        roll_no: r.roll_no,
        department: r.department,
        programme: r.programme,
        batch_year: r.batch_year,
        cgpa: r.cgpa,
        tenth_pct: r.tenth_pct,
        twelfth_pct: r.twelfth_pct,
        backlogs_active: r.backlogs_active,
        placed: !!r.placed,
        skills: r.skills,
        certifications: r.certifications,
        interests: r.interests,
        github: r.github,
        linkedin: r.linkedin,
        resume_name: r.resume_name,
        has_resume: !!r.has_resume,
        coding_score: r.coding_score || 0,
        coding_solved: r.coding_solved || 0,
        shortlist_status: r.shortlist_status || null,
        application_status: app ? app.status : null,
        application_id: app ? app.id : null,
        match_score: r.match_score,
        eligible: r.eligible === 1,
        hard_fail: r.hard_fail === 1,
        eligibility_checks: parseJson(r.eligibility_checks_json, []),
        score_breakdown: parseJson(r.score_breakdown_json, {}),
        matching_skills: parseJson(r.matching_skills_json, []),
        missing_skills: parseJson(r.missing_skills_json, []),
        reasons: parseJson(r.reasons_json, []),
        visibility: {
          show_to_recruiters: r.show_to_recruiters === 1,
          officer_approved: r.officer_approved === 1,
          show_coding_stats: r.show_coding_stats === 1,
          show_projects: r.show_projects === 1,
          allow_resume_download: r.allow_resume_download === 1,
          allow_contact_enquiry: r.allow_contact_enquiry === 1,
          show_certifications: r.show_certifications === 1
        }
      };
    });
  } else {
    // Dynamic scoring for draft / pending / closed drives
    const profiles = buildStudentProfilesMap();
    const shortlists = db.prepare('SELECT student_id, status FROM recruiter_shortlists WHERE recruiter_id = ?').all(req.user.id);
    const shortlistMap = new Map(shortlists.map(s => [s.student_id, s.status]));

    for (const [sid, p] of profiles.entries()) {
      const scored = scoreStudentForDrive(p, drive, settings);
      const app = appByStudent.get(sid) || null;
      candidates.push({
        student_id: sid,
        name: p.name,
        email: p.email,
        phone: p.phone,
        roll_no: p.roll_no,
        department: p.department,
        programme: p.programme,
        batch_year: p.batch_year,
        cgpa: p.cgpa,
        tenth_pct: p.tenth_pct,
        twelfth_pct: p.twelfth_pct,
        backlogs_active: p.backlogs_active,
        placed: !!p.placed,
        skills: p.skills,
        certifications: p.certifications.join(', '),
        interests: p.interests.join(', '),
        github: p.github,
        linkedin: p.linkedin,
        resume_name: p.resume_name,
        has_resume: !!p.resume_path,
        coding_score: p.coding_score,
        coding_solved: p.coding_solved,
        shortlist_status: shortlistMap.get(sid) || null,
        application_status: app ? app.status : null,
        application_id: app ? app.id : null,
        match_score: scored.match_score,
        eligible: scored.eligible,
        hard_fail: scored.hard_fail,
        eligibility_checks: scored.eligibility_checks,
        score_breakdown: scored.score_breakdown,
        matching_skills: scored.matching_skills,
        missing_skills: scored.missing_skills,
        reasons: scored.reasons,
        visibility: {
          show_to_recruiters: p.show_to_recruiters === 1,
          officer_approved: p.officer_approved === 1,
          show_coding_stats: p.show_coding_stats === 1,
          show_projects: p.show_projects === 1,
          allow_resume_download: p.allow_resume_download === 1,
          allow_contact_enquiry: p.allow_contact_enquiry === 1,
          show_certifications: p.show_certifications === 1
        }
      });
    }
    candidates.sort((a, b) => b.match_score - a.match_score || (Number(b.eligible) - Number(a.eligible)) || Number(b.cgpa || 0) - Number(a.cgpa || 0));
  }

  // Enforce authorized access & visibility consent for recruiters
  if (isRecruiter) {
    candidates = candidates
      .filter(c => c.application_id || (c.visibility.show_to_recruiters && c.visibility.officer_approved))
      .map(c => {
        const applied = !!c.application_id;
        const copy = { ...c };
        if (!applied) {
          if (!c.visibility.allow_contact_enquiry) {
            copy.email = null;
            copy.phone = null;
          }
          if (!c.visibility.allow_resume_download) {
            copy.has_resume = false;
            copy.resume_name = null;
          }
          if (!c.visibility.show_coding_stats) {
            copy.coding_score = null;
            copy.coding_solved = null;
          }
          if (!c.visibility.show_certifications) {
            copy.certifications = '';
          }
        }
        return copy;
      });
  }

  const allAuthorized = candidates;
  const { eligible, min_score, department, q } = req.query;
  let filtered = allAuthorized;
  if (eligible === 'true') filtered = filtered.filter(c => c.eligible);
  else if (eligible === 'false') filtered = filtered.filter(c => !c.eligible);
  if (min_score) filtered = filtered.filter(c => c.match_score >= Number(min_score));
  if (department) filtered = filtered.filter(c => c.department === department);
  if (q) {
    const needle = String(q).trim().toLowerCase();
    filtered = filtered.filter(c =>
      c.name.toLowerCase().includes(needle) ||
      (c.roll_no || '').toLowerCase().includes(needle) ||
      (c.department || '').toLowerCase().includes(needle) ||
      c.matching_skills.some(s => s.toLowerCase().includes(needle))
    );
  }

  const p = readPage(req.query, CANDIDATE_SORTS);
  if (p?.sort) {
    const key = CANDIDATE_SORTS[p.sort];
    const sign = p.dir === 'desc' ? -1 : 1;
    filtered = [...filtered].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0) * sign);
  }
  const cut = p ? slicePage(p, filtered) : { rows: filtered.slice(0, Math.min(250, Math.max(10, Number(req.query.limit || 100)))) };

  res.json({
    drive: {
      id: drive.id,
      title: drive.title,
      company_name: drive.company_name,
      status: drive.status,
      min_cgpa: drive.min_cgpa,
      max_backlogs: drive.max_backlogs,
      required_skills: reqs.required_skills,
      preferred_skills: reqs.preferred_skills,
      required_qualifications: drive.required_qualifications,
      experience_domain: drive.experience_domain
    },
    summary: {
      total_authorized: allAuthorized.length,
      eligible_count: allAuthorized.filter(c => c.eligible).length,
      ineligible_count: allAuthorized.filter(c => !c.eligible).length,
      strong_matches: allAuthorized.filter(c => c.eligible && c.match_score >= settings.min_match_score).length,
      applied_count: allAuthorized.filter(c => !!c.application_id).length
    },
    candidates: cut.rows,
    paging: cut.info
  });
});

/* ==========================================================================
   Admin & Placement Officer Monitoring & Settings
   ========================================================================== */
router.get('/admin/overview', requirePermission('manage_recommendations'), (_req, res) => {
  ensureRecommendationsPopulated();
  const settings = getSettings();

  const agg = db.prepare(`
    SELECT COUNT(*) AS total_pairs,
           SUM(CASE WHEN jr.eligible = 1 THEN 1 ELSE 0 END) AS eligible_pairs,
           SUM(CASE WHEN jr.eligible = 0 THEN 1 ELSE 0 END) AS ineligible_pairs,
           SUM(CASE WHEN jr.eligible = 1 AND jr.match_score >= ? THEN 1 ELSE 0 END) AS strong_matches,
           ROUND(COALESCE(AVG(jr.match_score), 0), 1) AS avg_score,
           ROUND(COALESCE(AVG(CASE WHEN jr.eligible = 1 THEN jr.match_score END), 0), 1) AS avg_eligible_score
    FROM job_recommendations jr
    JOIN drives d ON d.id = jr.drive_id
    WHERE d.status = 'open'
  `).get(settings.min_match_score);

  const byDrive = db.prepare(`
    SELECT d.id AS drive_id, d.title, d.min_cgpa, d.max_backlogs, d.required_skills,
           c.name AS company_name, c.logo_url AS company_logo,
           COUNT(jr.id) AS total_evaluated,
           SUM(CASE WHEN jr.eligible = 1 THEN 1 ELSE 0 END) AS eligible_count,
           SUM(CASE WHEN jr.eligible = 0 THEN 1 ELSE 0 END) AS ineligible_count,
           SUM(CASE WHEN jr.eligible = 1 AND jr.match_score >= ? THEN 1 ELSE 0 END) AS strong_matches,
           ROUND(COALESCE(AVG(jr.match_score), 0), 1) AS avg_score,
           ROUND(COALESCE(MAX(jr.match_score), 0), 1) AS top_score,
           (SELECT COUNT(*) FROM applications a WHERE a.drive_id = d.id) AS applicant_count
    FROM drives d
    JOIN companies c ON c.id = d.company_id
    LEFT JOIN job_recommendations jr ON jr.drive_id = d.id
    WHERE d.status = 'open'
    GROUP BY d.id
    ORDER BY strong_matches DESC, avg_score DESC
  `).all(settings.min_match_score);

  const byDepartment = db.prepare(`
    SELECT COALESCE(s.department, 'Not set') AS department,
           COUNT(DISTINCT s.user_id) AS students,
           COUNT(jr.id) AS evaluated_pairs,
           SUM(CASE WHEN jr.eligible = 1 THEN 1 ELSE 0 END) AS eligible_pairs,
           ROUND(COALESCE(AVG(jr.match_score), 0), 1) AS avg_score
    FROM students s
    JOIN users u ON u.id = s.user_id AND u.role = 'student' AND u.status = 'active'
    LEFT JOIN job_recommendations jr ON jr.student_id = s.user_id
    LEFT JOIN drives d ON d.id = jr.drive_id AND d.status = 'open'
    GROUP BY s.department
    ORDER BY avg_score DESC, students DESC
  `).all();

  const missingRows = db.prepare(`
    SELECT jr.missing_skills_json
    FROM job_recommendations jr
    JOIN drives d ON d.id = jr.drive_id
    WHERE d.status = 'open'
  `).all();
  const missingFreq = new Map();
  for (const r of missingRows) {
    for (const sk of parseJson(r.missing_skills_json, [])) {
      const key = String(sk).trim();
      if (!key) continue;
      missingFreq.set(key, (missingFreq.get(key) || 0) + 1);
    }
  }
  const topMissingSkills = [...missingFreq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([skill, count]) => ({ skill, count }));

  const historyCount = db.prepare('SELECT COUNT(*) c FROM recommendation_history').get().c;

  res.json({
    stats: {
      total_pairs: agg.total_pairs || 0,
      eligible_pairs: agg.eligible_pairs || 0,
      ineligible_pairs: agg.ineligible_pairs || 0,
      strong_matches: agg.strong_matches || 0,
      avg_score: agg.avg_score || 0,
      avg_eligible_score: agg.avg_eligible_score || 0,
      open_drives: byDrive.length,
      history_events: historyCount
    },
    by_drive: byDrive,
    by_department: byDepartment,
    top_missing_skills: topMissingSkills,
    settings
  });
});

const MATCH_SORTS = {
  student: 'u.name COLLATE NOCASE', drive: 'd.title COLLATE NOCASE', match: 'jr.match_score', eligibility: 'jr.eligible', applied: 'a.status'
};
router.get('/admin/matches', requirePermission('manage_recommendations'), (req, res) => {
  ensureRecommendationsPopulated();
  const { drive_id, eligible, department, min_score, q } = req.query;
  const p = readPage(req.query, MATCH_SORTS);
  const where = ["d.status = 'open'", "u.status = 'active'"];
  const params = [];

  if (drive_id) { where.push('jr.drive_id = ?'); params.push(Number(drive_id)); }
  if (eligible === 'true' || eligible === '1') { where.push('jr.eligible = 1'); }
  if (eligible === 'false' || eligible === '0') { where.push('jr.eligible = 0'); }
  if (department) { where.push('s.department = ?'); params.push(department); }
  if (min_score) { where.push('jr.match_score >= ?'); params.push(Number(min_score)); }
  if (q) {
    where.push('(u.name LIKE ? OR s.roll_no LIKE ? OR d.title LIKE ? OR c.name LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }

  const cut = p
    ? paging(p, db.prepare(`SELECT COUNT(*) FROM job_recommendations jr JOIN users u ON u.id = jr.student_id JOIN students s ON s.user_id = u.id
        JOIN drives d ON d.id = jr.drive_id JOIN companies c ON c.id = d.company_id WHERE ${where.join(' AND ')}`).pluck().get(...params))
    : { limit: Math.min(400, Math.max(10, Number(req.query.limit || 150))), offset: 0 };
  const rows = db.prepare(`
    SELECT jr.*,
           u.name AS student_name, u.email AS student_email,
           s.roll_no, s.department, s.programme, s.batch_year, s.cgpa, s.backlogs_active, s.placed,
           d.title AS drive_title, d.min_cgpa, d.max_backlogs,
           c.name AS company_name,
           a.status AS application_status
    FROM job_recommendations jr
    JOIN users u ON u.id = jr.student_id
    JOIN students s ON s.user_id = u.id
    JOIN drives d ON d.id = jr.drive_id
    JOIN companies c ON c.id = d.company_id
    LEFT JOIN applications a ON a.drive_id = d.id AND a.student_id = u.id
    WHERE ${where.join(' AND ')}
    ORDER BY ${orderBy(p, MATCH_SORTS, 'jr.match_score DESC, jr.eligible DESC, s.cgpa DESC, jr.id DESC')}
    LIMIT ? OFFSET ?
  `).all(...params, cut.limit, cut.offset).map(r => ({
    ...r,
    eligible: r.eligible === 1,
    hard_fail: r.hard_fail === 1,
    eligibility_checks: parseJson(r.eligibility_checks_json, []),
    score_breakdown: parseJson(r.score_breakdown_json, {}),
    matching_skills: parseJson(r.matching_skills_json, []),
    missing_skills: parseJson(r.missing_skills_json, []),
    reasons: parseJson(r.reasons_json, [])
  }));

  res.json({ matches: rows, paging: cut.info });
});

const HISTORY_SORTS = {
  student: 'u.name COLLATE NOCASE', drive: 'd.title COLLATE NOCASE', event: 'rh.event_type', score: 'rh.match_score', eligibility: 'rh.eligible', when: 'rh.created_at'
};
router.get('/admin/history', requirePermission('manage_recommendations'), (req, res) => {
  const p = readPage(req.query, HISTORY_SORTS);
  const where = [];
  const params = [];
  if (req.query.drive_id) { where.push('rh.drive_id = ?'); params.push(Number(req.query.drive_id)); }
  if (req.query.student_id) { where.push('rh.student_id = ?'); params.push(Number(req.query.student_id)); }
  if (req.query.event_type) { where.push('rh.event_type = ?'); params.push(req.query.event_type); }
  const filter = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const cut = p
    ? paging(p, db.prepare(`SELECT COUNT(*) FROM recommendation_history rh JOIN users u ON u.id = rh.student_id JOIN drives d ON d.id = rh.drive_id JOIN companies c ON c.id = d.company_id ${filter}`).pluck().get(...params))
    : { limit: Math.min(200, Math.max(10, Number(req.query.limit || 80))), offset: 0 };

  const rows = db.prepare(`
    SELECT rh.*, u.name AS student_name, s.roll_no, d.title AS drive_title, c.name AS company_name
    FROM recommendation_history rh
    JOIN users u ON u.id = rh.student_id
    LEFT JOIN students s ON s.user_id = rh.student_id
    JOIN drives d ON d.id = rh.drive_id
    JOIN companies c ON c.id = d.company_id
    ${filter}
    ORDER BY ${orderBy(p, HISTORY_SORTS, 'rh.created_at DESC, rh.id DESC')}
    LIMIT ? OFFSET ?
  `).all(...params, cut.limit, cut.offset);

  res.json({ history: rows, paging: cut.info });
});

router.get('/settings', requirePermission('manage_recommendations'), (_req, res) => {
  res.json({ settings: getSettings() });
});

router.put('/settings', requirePermission('manage_recommendations'), (req, res) => {
  const settings = updateSettings(req.body || {}, req.user.id);
  const refreshed = refreshAllRecommendations('settings_updated', 'Recalculated after recommendation settings change.');
  logActivity(
    req.user,
    'update_recommendation_settings',
    'recommendation_settings',
    1,
    `Updated recommendation weights (Skills ${settings.weight_skills}%, Academics ${settings.weight_academics}%, Projects ${settings.weight_projects}%, Certs ${settings.weight_certifications}%, Interests ${settings.weight_interests}%) and recalculated ${refreshed.pairs} pairs`
  );
  res.json({ settings, refreshed, message: 'Recommendation settings updated and matches recalculated.' });
});

router.post('/admin/recalculate', requirePermission('manage_recommendations'), (req, res) => {
  const refreshed = refreshAllRecommendations('manual_refresh', 'Full recalculation requested by placement cell.');
  logActivity(req.user, 'recalculate_recommendations', 'recommendation_settings', 1,
    `Recalculated ${refreshed.pairs} student-job matches across ${refreshed.drives} open drives`);
  res.json({ refreshed, message: `Recalculated ${refreshed.pairs} student-job matches.` });
});

module.exports = router;
