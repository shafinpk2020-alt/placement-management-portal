'use strict';
const express = require('express');
const fs = require('fs');
const path = require('path');
const db = require('../db');
const { requireAuth, requireRole, requirePermission } = require('../middleware/auth');
const { DEPARTMENTS, PROGRAMMES } = require('../config');
const { cleanName, cleanText, cleanUrl } = require('../utils/validate');
const { logActivity } = require('../utils/activity');
const { notify } = require('../utils/notify');
const { resumeUpload } = require('../middleware/upload');
const { refreshStudentRecommendations } = require('../utils/recommender');

const router = express.Router();

const FIELDS = [
  'roll_no', 'department', 'programme', 'batch_year', 'gender', 'dob',
  'cgpa', 'tenth_pct', 'twelfth_pct', 'backlogs_active', 'backlogs_history',
  'skills', 'about', 'github', 'linkedin', 'certifications', 'interests'
];

/** Fields that decide drive eligibility. Locked for the student once verified. */
const ACADEMIC_FIELDS = [
  'roll_no', 'department', 'programme', 'batch_year',
  'cgpa', 'tenth_pct', 'twelfth_pct', 'backlogs_active', 'backlogs_history'
];
const TEXT_LIMITS = { skills: 1000, interests: 1000, certifications: 1000, about: 2000, github: 200, linkedin: 200 };

/**
 * Checks one profile field. Returns { value } (null clears the field) or
 * { error }. Empty strings and null clear a field, as before.
 */
function checkField(f, raw) {
  if (raw === '' || raw === null) return { value: null };
  const num = (min, max, label, integer = false) => {
    const n = typeof raw === 'number' ? raw : (typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN);
    if (!Number.isFinite(n) || n < min || n > max || (integer && !Number.isInteger(n))) {
      return { error: `${label} must be ${integer ? 'a whole number' : 'a number'} from ${min} to ${max}.` };
    }
    return { value: n };
  };
  switch (f) {
    case 'cgpa': return num(0, 10, 'CGPA');
    case 'tenth_pct': return num(0, 100, 'Class 10 percentage');
    case 'twelfth_pct': return num(0, 100, 'Class 12 percentage');
    case 'backlogs_active': return num(0, 99, 'Active backlogs', true);
    case 'backlogs_history': return num(0, 99, 'Backlog history', true);
    case 'batch_year': {
      const y = new Date().getFullYear();
      return num(y - 10, y + 6, 'Batch year', true);
    }
    case 'department':
      return DEPARTMENTS.includes(raw) ? { value: raw } : { error: 'Choose a department from the list.' };
    case 'programme':
      return PROGRAMMES.includes(raw) ? { value: raw } : { error: 'Choose a programme from the list.' };
    case 'gender':
      return ['Female', 'Male', 'Other'].includes(raw) ? { value: raw } : { error: 'Choose a gender from the list.' };
    case 'dob': {
      if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return { error: 'Enter the date of birth as a date.' };
      const t = new Date(raw + 'T00:00:00Z');
      if (Number.isNaN(t.getTime()) || t.toISOString().slice(0, 10) !== raw) return { error: 'Enter a real date of birth.' };
      const age = (Date.now() - t.getTime()) / (365.25 * 24 * 3600 * 1000);
      if (age < 14 || age > 80) return { error: 'Check the date of birth: the age must be between 14 and 80.' };
      return { value: raw };
    }
    case 'roll_no': {
      const c = cleanText(raw, 'Roll number', 30);
      if (c.error) return c;
      if (c.value && !/^[A-Za-z0-9\/\-_.]+$/.test(c.value)) return { error: 'Roll number can use letters, digits, / - _ and . only.' };
      return { value: c.value || null };
    }
    case 'github': {
      const c = cleanUrl(raw, 'GitHub link', TEXT_LIMITS.github);
      return c.error ? c : { value: c.value || null };
    }
    case 'linkedin': {
      const c = cleanUrl(raw, 'LinkedIn link', TEXT_LIMITS.linkedin);
      return c.error ? c : { value: c.value || null };
    }
    default: {
      const label = { skills: 'Skills', interests: 'Interests', certifications: 'Certifications', about: 'About you', github: 'GitHub link', linkedin: 'LinkedIn link' }[f] || f;
      const c = cleanText(raw, label, TEXT_LIMITS[f] || 1000);
      return c.error ? c : { value: c.value };
    }
  }
}

/** Validates the profile fields present in body. Returns { values } or { error }. */
function checkFields(body, fields) {
  const values = {};
  for (const f of fields) {
    if (!Object.prototype.hasOwnProperty.call(body, f)) continue;
    const r = checkField(f, body[f]);
    if (r.error) return { error: r.error };
    values[f] = r.value;
  }
  return { values };
}

// The form shows 0 as an empty box, so blank and 0 count as the same value.
const normal = (v) => (v === null || v === undefined || v === '' || String(v) === '0' ? null : String(v));
const sameValue = (a, b) => normal(a) === normal(b);

/** Percentage of the profile that is filled in — drives the completeness meter. */
function completeness(s) {
  const weighted = [
    ['roll_no', 1], ['department', 1], ['programme', 1], ['batch_year', 1],
    ['cgpa', 1], ['tenth_pct', 1], ['twelfth_pct', 1], ['skills', 1],
    ['about', 1], ['resume_path', 3]
  ];
  const total = weighted.reduce((a, [, w]) => a + w, 0);
  const got = weighted.reduce((a, [k, w]) => {
    const v = s?.[k];
    const filled = v !== null && v !== undefined && String(v).trim() !== '' && String(v) !== '0';
    return a + (filled ? w : 0);
  }, 0);
  return Math.round((got / total) * 100);
}

/* GET /api/students/me ------------------------------------------------ */
router.get('/me', requireAuth, requireRole('student'), (req, res) => {
  const s = db.prepare('SELECT * FROM students WHERE user_id = ?').get(req.user.id);
  res.json({ student: s, completeness: completeness(s) });
});

/* PUT /api/students/me ------------------------------------------------ */
router.put('/me', requireAuth, requireRole('student'), (req, res) => {
  const body = req.body || {};
  const current = db.prepare('SELECT * FROM students WHERE user_id = ?').get(req.user.id) || {};

  const checked = checkFields(body, FIELDS);
  if (checked.error) return res.status(400).json({ error: checked.error });
  const values = checked.values;

  // A verified academic record is the placement cell's: the form may send the
  // same values back, but not different ones.
  if (current.academic_verified) {
    const changed = ACADEMIC_FIELDS.filter(f => f in values && !sameValue(values[f], current[f]));
    if (changed.length) {
      return res.status(403).json({
        error: 'Your academic details were verified by the placement cell and can no longer be changed here. Ask the placement cell to correct them.'
      });
    }
    for (const f of ACADEMIC_FIELDS) delete values[f];
  }

  let name = null;
  if (body.name !== undefined && body.name !== '') {
    const n = cleanName(body.name);
    if (n.error) return res.status(400).json({ error: n.error });
    name = n.value;
  }
  let phone = null;
  if (body.phone !== undefined && body.phone !== '') {
    const p = cleanText(body.phone, 'Phone', 20);
    if (p.error) return res.status(400).json({ error: p.error });
    phone = p.value || null;
  }

  const keys = Object.keys(values);
  if (!keys.length && !name && !phone) return res.status(400).json({ error: 'Nothing to save.' });

  if (values.roll_no) {
    const clash = db.prepare('SELECT user_id FROM students WHERE roll_no = ? AND user_id <> ?')
      .get(values.roll_no, req.user.id);
    if (clash) return res.status(409).json({ error: 'That roll number is already registered.' });
  }

  if (keys.length) {
    const sets = keys.map(k => `${k} = ?`);
    sets.push("updated_at = datetime('now')");
    db.prepare(`UPDATE students SET ${sets.join(', ')} WHERE user_id = ?`).run(...keys.map(k => values[k]), req.user.id);
  }

  if (name || phone) {
    db.prepare('UPDATE users SET name = COALESCE(?, name), phone = COALESCE(?, phone) WHERE id = ?')
      .run(name, phone, req.user.id);
  }

  const s = db.prepare('SELECT * FROM students WHERE user_id = ?').get(req.user.id);
  try {
    refreshStudentRecommendations(req.user.id, 'profile_updated', 'Student profile details updated.');
  } catch (e) { console.error('Recommendation refresh failed:', e); }
  res.json({ student: s, completeness: completeness(s), message: 'Profile saved.' });
});

/* POST /api/students/me/resume ---------------------------------------- */
router.post('/me/resume', requireAuth, requireRole('student'), (req, res) => {
  resumeUpload(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.file) return res.status(400).json({ error: 'Choose a file to upload.' });

    const prev = db.prepare('SELECT resume_path FROM students WHERE user_id = ?').get(req.user.id);
    if (prev?.resume_path) {
      fs.promises.unlink(prev.resume_path).catch(() => {});
    }
    db.prepare("UPDATE students SET resume_path = ?, resume_name = ?, updated_at = datetime('now') WHERE user_id = ?")
      .run(req.file.path, req.file.originalname, req.user.id);

    try {
      refreshStudentRecommendations(req.user.id, 'profile_updated', 'Resume uploaded.');
    } catch (e) { console.error('Recommendation refresh failed:', e); }

    res.json({ message: 'Resume uploaded.', resume_name: req.file.originalname });
  });
});

/* GET /api/students/:id/resume — student themself, recruiters, admin, officer --- */
router.get('/:id/resume', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const allowed = req.user.role === 'admin' || req.user.role === 'officer' || req.user.id === id || req.user.role === 'recruiter';
  if (!allowed) return res.status(403).json({ error: 'Not available for your account type.' });

  // A recruiter may open a resume if the student applied to their drive OR consented via Talent Explorer visibility.
  if (req.user.role === 'recruiter') {
    const link = db.prepare(`
      SELECT a.id FROM applications a
      JOIN drives d   ON d.id = a.drive_id
      JOIN companies c ON c.id = d.company_id
      WHERE a.student_id = ? AND c.owner_id = ?`).get(id, req.user.id);
    if (!link) {
      const vis = db.prepare('SELECT * FROM student_profile_visibility WHERE student_id = ?').get(id);
      const consented = !vis || (vis.show_to_recruiters === 1 && vis.officer_approved === 1 && vis.allow_resume_download === 1);
      if (!consented) {
        return res.status(403).json({ error: 'This student has not consented to resume download.' });
      }
    }
  }

  const s = db.prepare('SELECT resume_path, resume_name FROM students WHERE user_id = ?').get(id);
  if (!s?.resume_path || !fs.existsSync(s.resume_path)) {
    return res.status(404).json({ error: 'No resume on file for this student.' });
  }
  res.download(s.resume_path, s.resume_name || path.basename(s.resume_path));
});

/* GET /api/students/me/applications ----------------------------------- */
router.get('/me/applications', requireAuth, requireRole('student'), (req, res) => {
  const rows = db.prepare(`
    SELECT a.*, d.title, d.location, d.role_type, d.drive_date, d.rounds,
           d.ctc_min, d.ctc_max, c.name AS company_name, c.logo_url AS company_logo
    FROM applications a
    JOIN drives d    ON d.id = a.drive_id
    JOIN companies c ON c.id = d.company_id
    WHERE a.student_id = ?
    ORDER BY a.updated_at DESC`).all(req.user.id);

  res.json({ applications: rows });
});

/* GET /api/students/me/stats ------------------------------------------ */
router.get('/me/stats', requireAuth, requireRole('student'), (req, res) => {
  const q = (sql, ...p) => db.prepare(sql).get(...p).c;

  res.json({
    applied:     q('SELECT COUNT(*) c FROM applications WHERE student_id = ?', req.user.id),
    shortlisted: q("SELECT COUNT(*) c FROM applications WHERE student_id = ? AND status IN ('shortlisted','in_process')", req.user.id),
    offers:      q("SELECT COUNT(*) c FROM applications WHERE student_id = ? AND status IN ('offered','hired')", req.user.id),
    open_drives: q("SELECT COUNT(*) c FROM drives WHERE status = 'open'")
  });
});

/* PATCH /api/students/:id/academic -------------------------------------
   The placement cell corrects and/or verifies a student's academic record.
   Body: any academic fields to correct, plus verified: true | false. */
router.patch('/:id/academic', requireAuth, requirePermission('manage_student_visibility'), (req, res) => {
  const id = Number(req.params.id);
  const student = db.prepare(`
    SELECT s.*, u.name FROM students s JOIN users u ON u.id = s.user_id
    WHERE s.user_id = ? AND u.role = 'student'
  `).get(id);
  if (!student) return res.status(404).json({ error: 'Student not found.' });

  const body = req.body || {};
  const checked = checkFields(body, ACADEMIC_FIELDS);
  if (checked.error) return res.status(400).json({ error: checked.error });
  const values = checked.values;
  if (values.roll_no) {
    const clash = db.prepare('SELECT user_id FROM students WHERE roll_no = ? AND user_id <> ?').get(values.roll_no, id);
    if (clash) return res.status(409).json({ error: 'That roll number is already registered.' });
  }
  const hasVerified = typeof body.verified === 'boolean';
  if (!Object.keys(values).length && !hasVerified) {
    return res.status(400).json({ error: 'Nothing to save.' });
  }

  db.transaction(() => {
    const keys = Object.keys(values);
    if (keys.length) {
      db.prepare(`UPDATE students SET ${keys.map(k => `${k} = ?`).join(', ')}, updated_at = datetime('now') WHERE user_id = ?`)
        .run(...keys.map(k => values[k]), id);
    }
    if (hasVerified) {
      db.prepare(`UPDATE students SET academic_verified = ?, academic_verified_by = ?,
                  academic_verified_at = CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END WHERE user_id = ?`)
        .run(body.verified ? 1 : 0, body.verified ? req.user.id : null, body.verified ? 1 : 0, id);
    }
  })();

  const changes = Object.keys(values);
  logActivity(req.user, hasVerified ? (body.verified ? 'verify_academics' : 'unverify_academics') : 'edit_academics',
    'student', id,
    `${hasVerified ? (body.verified ? 'Verified' : 'Removed verification of') : 'Corrected'} the academic record of ${student.name}${changes.length ? ` (${changes.join(', ')})` : ''}`);
  if (hasVerified && body.verified) {
    notify(id, 'Academic record verified', 'The placement cell verified your academic details. Contact them if anything needs correcting.', '#/profile');
  } else if (hasVerified) {
    notify(id, 'Academic record unlocked', 'The placement cell unlocked your academic details so you can update them.', '#/profile');
  }
  try {
    refreshStudentRecommendations(id, 'profile_updated', 'Academic record updated by the placement cell.');
  } catch (e) { console.error('Recommendation refresh failed:', e); }

  const out = db.prepare('SELECT * FROM students WHERE user_id = ?').get(id);
  res.json({ student: out, message: hasVerified ? (body.verified ? 'Academic record verified.' : 'Verification removed.') : 'Academic record updated.' });
});

module.exports = router;
module.exports.completeness = completeness;
