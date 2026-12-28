'use strict';
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { requireAuth, requireRole, revokeAllTokens } = require('../middleware/auth');
const { cleanName, passwordError, checkBody } = require('../utils/validate');
const { notify, notifyMany } = require('../utils/notify');
const { notifyMatchingStudentsForDrive } = require('../utils/recommender');
const {
  DEFAULT_OFFICER_PERMISSIONS, NEVER_BY_DEFAULT, logActivity, grantDefaultPermissions, getOfficerPermissions
} = require('../utils/activity');
const { deletePhotoFile } = require('../utils/photos');
const { closeExpiredDrives } = require('../utils/driveLifecycle');
const { readPage, orderBy, paging } = require('../utils/paginate');
const { LIVE_DRIVES, DRIVE_IS_DEMO, APPLICATION_ROWS, activeStudents, countApplications, salaryStats, dataQuality, rate } = require('../utils/placementStats');

const router = express.Router();
router.use(requireAuth, requireRole('admin'));

const one = (sql, ...p) => db.prepare(sql).get(...p).c;

/* ------------------------------------------------------------------ */
/* GET /api/admin/stats — headline numbers for the cell dashboard      */
/* ------------------------------------------------------------------ */
router.get('/stats', (_req, res) => {
  closeExpiredDrives();
  const students = activeStudents();
  const ids = new Set(students.map(s => s.id));
  const placed = students.filter(s => s.placed === 1);
  const apps = db.prepare(APPLICATION_ROWS).all().filter(a => ids.has(a.student_id));
  const n = countApplications(apps);
  const salary = salaryStats(placed.map(s => s.placed_package));

  res.json({
    generated_at: new Date().toISOString(),
    students: students.length,
    placed: placed.length,
    placement_rate: rate(placed.length, students.length),
    recruiters: one("SELECT COUNT(*) c FROM users WHERE role = 'recruiter' AND status = 'active'"),
    pending_recruiters: one("SELECT COUNT(*) c FROM users WHERE role = 'recruiter' AND status = 'pending'"),
    companies: one('SELECT COUNT(*) c FROM companies'),
    open_drives: one("SELECT COUNT(*) c FROM drives WHERE status = 'open'"),
    pending_drives: one("SELECT COUNT(*) c FROM drives WHERE status = 'pending'"),
    applications: n.applications,
    offers: n.offers,
    offers_pending: n.offers_pending,
    hired: n.hired,
    highest_package: salary.highest,
    avg_package: salary.average,
    data_quality: dataQuality({ students, apps, drives: db.prepare(`SELECT ${DRIVE_IS_DEMO} AS is_demo FROM drives d JOIN companies c ON c.id = d.company_id WHERE d.status IN ${LIVE_DRIVES}`).all() })
  });
});

/* ------------------------------------------------------------------ */
/* GET /api/admin/analytics — breakdowns for the charts                */
/* ------------------------------------------------------------------ */
router.get('/analytics', (_req, res) => {
  res.json({
    by_department: db.prepare(`
      SELECT COALESCE(NULLIF(TRIM(s.department), ''), 'Not set') AS label,
             COUNT(*) AS total,
             SUM(s.placed = 1) AS placed
      FROM students s JOIN users u ON u.id = s.user_id AND u.role = 'student' AND u.status = 'active'
      GROUP BY label ORDER BY total DESC`).all(),

    by_status: db.prepare(
      "SELECT a.status AS label, COUNT(*) AS value FROM applications a JOIN users u ON u.id = a.student_id AND u.status = 'active' GROUP BY a.status"
    ).all(),

    top_recruiters: db.prepare(`
      SELECT c.name AS label, COUNT(a.id) AS applications,
             COUNT(DISTINCT CASE WHEN a.status = 'hired' THEN a.student_id END) AS hires
      FROM companies c
      LEFT JOIN drives d ON d.company_id = c.id
      LEFT JOIN applications a ON a.drive_id = d.id AND a.student_id IN (SELECT id FROM users WHERE status = 'active')
      GROUP BY c.id ORDER BY hires DESC, applications DESC LIMIT 10`).all(),

    monthly: db.prepare(`
      SELECT * FROM (
        SELECT substr(a.applied_at, 1, 7) AS label, COUNT(*) AS value
        FROM applications a JOIN users u ON u.id = a.student_id AND u.status = 'active'
        GROUP BY label ORDER BY label DESC LIMIT 24
      ) ORDER BY label ASC`).all()
  });
});

/* ------------------------------------------------------------------ */
/* Users                                                               */
/* ------------------------------------------------------------------ */
const USER_SORTS = {
  name: 'u.name COLLATE NOCASE', role: 'u.role', details: "COALESCE(s.roll_no, c.name) COLLATE NOCASE", status: 'u.status', joined: 'u.created_at'
};
router.get('/users', (req, res) => {
  const p = readPage(req.query, USER_SORTS);
  const where = [];
  const params = [];
  if (req.query.role)   { where.push('u.role = ?');   params.push(req.query.role); }
  if (req.query.status) { where.push('u.status = ?'); params.push(req.query.status); }
  if (req.query.q) {
    where.push('(u.name LIKE ? OR u.email LIKE ? OR s.roll_no LIKE ?)');
    const like = `%${req.query.q}%`;
    params.push(like, like, like);
  }

  const from = `FROM users u
    LEFT JOIN students s  ON s.user_id = u.id
    LEFT JOIN companies c ON c.owner_id = u.id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}`;
  const cut = p ? paging(p, one(`SELECT COUNT(*) c ${from}`, ...params)) : { limit: 500, offset: 0 };
  const rows = db.prepare(`
    SELECT u.id, u.name, u.email, u.role, u.status, u.phone, u.created_at, u.is_demo,
           s.roll_no, s.department, s.batch_year, s.cgpa, s.placed, s.placed_company,
           c.id AS company_id, c.name AS company_name, c.logo_url AS company_logo, c.verified
    ${from}
    ORDER BY ${orderBy(p, USER_SORTS, 'u.created_at DESC, u.id DESC', 'u.id')} LIMIT ? OFFSET ?`).all(...params, cut.limit, cut.offset);

  res.json({ users: rows, paging: cut.info });
});

router.patch('/users/:id/status', (req, res) => {
  const { status } = req.body || {};
  if (!['active', 'pending', 'suspended'].includes(status)) {
    return res.status(400).json({ error: 'Unknown status.' });
  }
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!u) return res.status(404).json({ error: 'User not found.' });
  if (u.id === req.user.id) return res.status(400).json({ error: 'You cannot change your own status.' });

  // Taking another placement-cell admin off the portal needs the acting
  // admin's own password, and can never leave the portal without an active
  // admin (BUG-036).
  if (u.role === 'admin' && status !== 'active' && u.status === 'active') {
    const me = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
    const pw = req.body?.confirm_password;
    if (typeof pw !== 'string' || !pw) {
      return res.status(403).json({ error: 'Enter your own password to change another admin\'s access.', needs_password: true });
    }
    if (!me || !bcrypt.compareSync(pw, me.password_hash)) {
      return res.status(403).json({ error: 'That password is incorrect.', needs_password: true });
    }
    const othersActive = db.prepare("SELECT COUNT(*) c FROM users WHERE role = 'admin' AND status = 'active' AND id != ?").get(u.id).c;
    if (!othersActive) return res.status(400).json({ error: 'The portal must keep at least one active admin.' });
  }

  db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, u.id);
  if (status === 'suspended') revokeAllTokens(u.id); // reinstating must not revive old sessions
  if (u.role === 'recruiter') {
    db.prepare('UPDATE companies SET verified = ? WHERE owner_id = ?').run(status === 'active' ? 1 : 0, u.id);
  }

  if (status === 'active') {
    notify(u.id, 'Account approved',
      'The placement cell approved your account. You can sign in and start posting drives.', '#/');
  }
  if (status === 'suspended') {
    notify(u.id, 'Account suspended', 'Contact the placement cell for details.', null);
  }

  res.json({ message: `Account set to ${status}.` });
});

/* Create a staff/admin/officer account from inside the portal. */
router.post('/users', (req, res) => {
  const { name, email, password, role, phone, employee_id, designation } = req.body || {};
  if (!name || !email || !password) return res.status(400).json({ error: 'Name, email and password are required.' });
  const nameCheck = cleanName(name);
  if (nameCheck.error) return res.status(400).json({ error: nameCheck.error });
  const pwError = passwordError(password, { email });
  if (pwError) return res.status(400).json({ error: pwError });
  if (!['admin', 'student', 'recruiter', 'officer'].includes(role)) return res.status(400).json({ error: 'Unknown role.' });
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
    return res.status(409).json({ error: 'An account already uses this email.' });
  }

  const info = db.prepare(
    'INSERT INTO users (email, password_hash, role, name, phone, status) VALUES (?,?,?,?,?,?)'
  ).run(String(email).trim(), bcrypt.hashSync(String(password), 10), role, nameCheck.value, phone || null, 'active');

  const id = info.lastInsertRowid;
  if (role === 'student') {
    db.prepare('INSERT INTO students (user_id) VALUES (?)').run(id);
    db.prepare('INSERT OR IGNORE INTO student_profile_visibility (student_id, show_to_recruiters, allow_resume_download, allow_contact_enquiry, officer_approved) VALUES (?, 0, 0, 0, 0)').run(id); // private until opted in and approved (BUG-038)
  }
  if (role === 'recruiter') db.prepare('INSERT INTO companies (owner_id, name, verified) VALUES (?,?,1)')
    .run(id, req.body.company || name);
  if (role === 'officer') {
    db.prepare(`
      INSERT INTO officers (user_id, employee_id, designation, department, is_active, created_by)
      VALUES (?, ?, ?, 'Training & Placement Cell', 1, ?)
    `).run(id, employee_id || `MESKC-CAO-${id}`, designation || 'Career & Assessment Officer', req.user.id);
    grantDefaultPermissions(id, req.user.id);
    logActivity(req.user, 'create_officer', 'officer', id, `Created Career & Assessment Officer ${name.trim()}`);
  }

  res.status(201).json({ id, message: 'Account created.' });
});

/* ------------------------------------------------------------------ */
/* Career & Assessment Officer Management                              */
/* ------------------------------------------------------------------ */
router.get('/officers', (_req, res) => {
  const rows = db.prepare(`
    SELECT u.id, u.name, u.email, u.phone, u.status, u.created_at,
           o.employee_id, o.designation, o.department, o.bio, o.is_active, o.last_login_at,
           (SELECT COUNT(*) FROM officer_activity_logs l WHERE l.actor_id = u.id) AS activity_count
    FROM users u
    LEFT JOIN officers o ON o.user_id = u.id
    WHERE u.role = 'officer'
    ORDER BY u.created_at DESC
  `).all();

  const officers = rows.map(r => ({
    ...r,
    is_active: r.status === 'active' && (r.is_active === null || r.is_active === 1),
    permissions: getOfficerPermissions(r.id)
  }));

  res.json({ officers, available_permissions: DEFAULT_OFFICER_PERMISSIONS });
});

router.post('/officers', (req, res) => {
  const { name, email, password, phone, employee_id, designation, department, bio, permissions } = req.body || {};
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email, and password are required.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Enter a valid email address.' });
  }
  const pwError = passwordError(password, { email });
  if (pwError) return res.status(400).json({ error: pwError });
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email.trim())) {
    return res.status(409).json({ error: 'An account already uses this email.' });
  }
  if (employee_id && db.prepare('SELECT user_id FROM officers WHERE employee_id = ?').get(employee_id.trim())) {
    return res.status(409).json({ error: 'That employee ID is already assigned.' });
  }

  const officerId = db.transaction(() => {
    const info = db.prepare(
      'INSERT INTO users (email, password_hash, role, name, phone, status) VALUES (?,?,?,?,?,?)'
    ).run(email.trim(), bcrypt.hashSync(String(password), 10), 'officer', name.trim(), phone || null, 'active');
    const id = info.lastInsertRowid;

    db.prepare(`
      INSERT INTO officers (user_id, employee_id, designation, department, bio, is_active, created_by)
      VALUES (?, ?, ?, ?, ?, 1, ?)
    `).run(
      id,
      employee_id ? employee_id.trim() : `MESKC-CAO-${id}`,
      (designation || 'Career & Assessment Officer').trim(),
      (department || 'Training & Placement Cell').trim(),
      bio || '',
      req.user.id
    );

    if (permissions && typeof permissions === 'object') {
      const stmt = db.prepare(`
        INSERT OR REPLACE INTO officer_permissions (officer_id, permission_key, granted, granted_by, updated_at)
        VALUES (?, ?, ?, ?, datetime('now'))
      `);
      for (const key of DEFAULT_OFFICER_PERMISSIONS) {
        stmt.run(id, key, permissions[key] === true || (permissions[key] !== false && !NEVER_BY_DEFAULT.includes(key)) ? 1 : 0, req.user.id);
      }
    } else {
      grantDefaultPermissions(id, req.user.id);
    }

    return id;
  })();

  logActivity(req.user, 'create_officer', 'officer', officerId,
    `Created Career & Assessment Officer account for ${name.trim()} (${email.trim()})`);
  notify(officerId, 'Officer account created',
    'Your Career & Assessment Officer account is active. Sign in at the Officer Login portal.', '#/officer/login');

  res.status(201).json({ id: officerId, message: 'Career & Assessment Officer created.' });
});

router.put('/officers/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'officer'").get(id);
  if (!existing) return res.status(404).json({ error: 'Officer not found.' });

  const { email, phone, employee_id, designation, department, bio, permissions } = req.body || {};
  let name = null;
  if (req.body?.name !== undefined && req.body.name !== '') {
    const c = cleanName(req.body.name);
    if (c.error) return res.status(400).json({ error: c.error });
    name = c.value;
  }
  if (email && email.trim().toLowerCase() !== existing.email.toLowerCase()) {
    const clash = db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(email.trim(), id);
    if (clash) return res.status(409).json({ error: 'Email is already in use by another account.' });
  }
  if (employee_id) {
    const empClash = db.prepare('SELECT user_id FROM officers WHERE employee_id = ? AND user_id != ?').get(employee_id.trim(), id);
    if (empClash) return res.status(409).json({ error: 'Employee ID is already assigned.' });
  }

  db.transaction(() => {
    db.prepare('UPDATE users SET name = ?, email = ?, phone = ? WHERE id = ?')
      .run((name || existing.name).trim(), (email || existing.email).trim(), phone ?? existing.phone, id);

    db.prepare(`
      INSERT INTO officers (user_id, employee_id, designation, department, bio, is_active, created_by, updated_at)
      VALUES (?, ?, ?, ?, ?, 1, ?, datetime('now'))
      ON CONFLICT(user_id) DO UPDATE SET
        employee_id = COALESCE(excluded.employee_id, officers.employee_id),
        designation = excluded.designation,
        department  = excluded.department,
        bio         = excluded.bio,
        updated_at  = datetime('now')
    `).run(
      id,
      employee_id ? employee_id.trim() : null,
      (designation || 'Career & Assessment Officer').trim(),
      (department || 'Training & Placement Cell').trim(),
      bio ?? '',
      req.user.id
    );

    if (permissions && typeof permissions === 'object') {
      const stmt = db.prepare(`
        INSERT OR REPLACE INTO officer_permissions (officer_id, permission_key, granted, granted_by, updated_at)
        VALUES (?, ?, ?, ?, datetime('now'))
      `);
      for (const key of DEFAULT_OFFICER_PERMISSIONS) {
        stmt.run(id, key, permissions[key] ? 1 : 0, req.user.id);
      }
    }
  })();

  logActivity(req.user, 'update_officer', 'officer', id, `Updated officer profile for ${name || existing.name}`);
  res.json({ message: 'Officer updated.' });
});

router.patch('/officers/:id/status', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'officer'").get(id);
  if (!existing) return res.status(404).json({ error: 'Officer not found.' });

  const active = req.body?.is_active !== undefined ? Boolean(req.body.is_active) : req.body?.status === 'active';
  const nextStatus = active ? 'active' : 'suspended';

  db.transaction(() => {
    db.prepare('UPDATE users SET status = ? WHERE id = ?').run(nextStatus, id);
    if (!active) revokeAllTokens(id);
    db.prepare("UPDATE officers SET is_active = ?, updated_at = datetime('now') WHERE user_id = ?").run(active ? 1 : 0, id);
  })();

  logActivity(req.user, active ? 'activate_officer' : 'deactivate_officer', 'officer', id,
    `${active ? 'Activated' : 'Deactivated'} officer ${existing.name}`);

  res.json({ message: `Officer ${active ? 'activated' : 'deactivated'}.` });
});

router.post('/officers/:id/reset-password', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'officer'").get(id);
  if (!existing) return res.status(404).json({ error: 'Officer not found.' });

  const { password } = req.body || {};
  const pwError = passwordError(password, { email: existing.email });
  if (pwError) return res.status(400).json({ error: pwError.replace(/^Password/, 'New password') });

  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(String(password), 10), id);
  revokeAllTokens(id); // the old password's sessions end
  logActivity(req.user, 'reset_officer_password', 'officer', id, `Reset password for officer ${existing.name}`);
  notify(id, 'Password reset by Administrator', 'Your Career & Assessment Officer password was reset by an administrator.', null);

  res.json({ message: 'Officer password reset successfully.' });
});

router.delete('/officers/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'officer'").get(id);
  if (!existing) return res.status(404).json({ error: 'Officer not found.' });

  // Drives must keep their creator, so an officer who created one is
  // deactivated instead (BUG-021).
  const drivesMade = db.prepare('SELECT COUNT(*) c FROM drives WHERE created_by = ?').get(id).c;
  if (drivesMade) {
    return res.status(409).json({ error: `${existing.name} created ${drivesMade} drive(s), so the account cannot be deleted. Deactivate it instead.` });
  }
  // Announcements and application history stay, shown without an author.
  db.transaction(() => {
    db.prepare('UPDATE announcements SET author_id = NULL WHERE author_id = ?').run(id);
    db.prepare('UPDATE application_events SET actor_id = NULL WHERE actor_id = ?').run(id);
    db.prepare('DELETE FROM users WHERE id = ?').run(id);
  })();
  deletePhotoFile(existing.photo_path);
  logActivity(req.user, 'delete_officer', 'officer', id, `Deleted officer account ${existing.name} (${existing.email})`);

  res.json({ message: 'Officer account deleted.' });
});

const LOG_SORTS = { actor: 'u.name COLLATE NOCASE', action: 'l.action', summary: 'l.summary COLLATE NOCASE', when: 'l.created_at' };
router.get('/officer-activities', (req, res) => {
  const p = readPage(req.query, LOG_SORTS);
  const where = [];
  const params = [];
  if (req.query.actor_id) { where.push('l.actor_id = ?'); params.push(Number(req.query.actor_id)); }
  if (req.query.action)   { where.push('l.action = ?');   params.push(req.query.action); }
  const from = `FROM officer_activity_logs l LEFT JOIN users u ON u.id = l.actor_id ${where.length ? 'WHERE ' + where.join(' AND ') : ''}`;
  const cut = p ? paging(p, one(`SELECT COUNT(*) c ${from}`, ...params))
    : { limit: Math.min(200, Math.max(10, Number(req.query.limit) || 80)), offset: 0 };

  const logs = db.prepare(`
    SELECT l.*, u.name AS actor_name, u.email AS actor_email
    ${from}
    ORDER BY ${orderBy(p, LOG_SORTS, 'l.created_at DESC, l.id DESC')}
    LIMIT ? OFFSET ?
  `).all(...params, cut.limit, cut.offset);

  res.json({ activities: logs, paging: cut.info });
});

router.get('/career-assessment-stats', (_req, res) => {
  const perf = db.prepare(`
    SELECT COUNT(*) AS total_attempts,
           COALESCE(AVG(percentage), 0) AS avg_percentage,
           COALESCE(MAX(percentage), 0) AS highest_percentage,
           SUM(CASE WHEN passed = 1 THEN 1 ELSE 0 END) AS passed_count
    FROM assessment_results
  `).get();

  res.json({
    officers_total: one("SELECT COUNT(*) c FROM users WHERE role = 'officer'"),
    officers_active: one("SELECT COUNT(*) c FROM users WHERE role = 'officer' AND status = 'active'"),
    career_resources_total: one('SELECT COUNT(*) c FROM career_resources'),
    career_resources_published: one("SELECT COUNT(*) c FROM career_resources WHERE status = 'published' AND is_visible = 1"),
    learning_links_total: one('SELECT COUNT(*) c FROM learning_links'),
    learning_links_published: one("SELECT COUNT(*) c FROM learning_links WHERE status = 'published' AND is_visible = 1"),
    interview_guides_total: one('SELECT COUNT(*) c FROM interview_guides'),
    roadmaps_total: one('SELECT COUNT(*) c FROM career_roadmaps'),
    resource_views: db.prepare('SELECT COALESCE(SUM(views_count), 0) c FROM career_resources').get().c,
    link_clicks: db.prepare('SELECT COALESCE(SUM(clicks_count), 0) c FROM learning_links').get().c,
    resumes_built: one('SELECT COUNT(*) c FROM resume_records'),
    assessment_categories: one('SELECT COUNT(*) c FROM assessment_categories WHERE is_active = 1'),
    assessments_total: one('SELECT COUNT(*) c FROM assessments'),
    assessments_published: one("SELECT COUNT(*) c FROM assessments WHERE status = 'published' AND is_available = 1"),
    questions_total: one('SELECT COUNT(*) c FROM questions WHERE is_active = 1'),
    total_attempts: perf.total_attempts || 0,
    avg_percentage: Number((perf.avg_percentage || 0).toFixed(1)),
    highest_percentage: Number((perf.highest_percentage || 0).toFixed(1)),
    pass_rate: perf.total_attempts ? Math.round((perf.passed_count / perf.total_attempts) * 100) : 0,
    coding_questions_total: one('SELECT COUNT(*) c FROM coding_questions WHERE is_active = 1'),
    coding_competitions_total: one('SELECT COUNT(*) c FROM coding_competitions WHERE is_active = 1'),
    coding_submissions_total: one('SELECT COUNT(*) c FROM coding_submissions WHERE is_run_only = 0'),
    projects_total: one('SELECT COUNT(*) c FROM student_projects'),
    projects_approved: one("SELECT COUNT(*) c FROM student_projects WHERE verification_status = 'Approved'"),
    projects_pending: one("SELECT COUNT(*) c FROM student_projects WHERE verification_status IN ('Pending Review','Under Review')")
  });
});

/* ------------------------------------------------------------------ */
/* Drive approvals                                                     */
/* ------------------------------------------------------------------ */
router.get('/drives', (req, res) => {
  const status = req.query.status || 'pending';
  const p = readPage(req.query);
  const cut = p ? paging(p, status === 'all' ? one('SELECT COUNT(*) c FROM drives') : one('SELECT COUNT(*) c FROM drives WHERE status = ?', status)) : { limit: -1, offset: 0 };
  const rows = db.prepare(`
    SELECT d.*, c.name AS company_name, c.logo_url AS company_logo, c.verified,
           (SELECT COUNT(*) FROM applications a WHERE a.drive_id = d.id) AS applicant_count
    FROM drives d JOIN companies c ON c.id = d.company_id
    ${status === 'all' ? '' : 'WHERE d.status = ?'}
    ORDER BY d.created_at DESC, d.id DESC LIMIT ? OFFSET ?`).all(...(status === 'all' ? [] : [status]), cut.limit, cut.offset);
  res.json({ drives: rows, paging: cut.info });
});

router.patch('/drives/:id/approve', (req, res) => {
  const d = db.prepare('SELECT d.*, c.name AS company_name, c.owner_id FROM drives d JOIN companies c ON c.id = d.company_id WHERE d.id = ?')
    .get(req.params.id);
  if (!d) return res.status(404).json({ error: 'Drive not found.' });
  // Approving a drive whose deadline has passed would notify students about
  // something they can no longer apply to (BUG-014).
  if (d.apply_deadline && db.prepare("SELECT date(?) < date('now','localtime') AS past").get(d.apply_deadline).past) {
    return res.status(400).json({ error: 'The application deadline has already passed. Ask the recruiter to set a new deadline before approving.' });
  }

  db.prepare("UPDATE drives SET status = 'open', reject_reason = NULL, updated_at = datetime('now') WHERE id = ?").run(d.id);
  notify(d.owner_id, 'Drive approved', `"${d.title}" is now live for students.`, `#/drives/${d.id}`);

  // Recalculate recommendations and notify matching eligible students + eligible dept students
  const notifResult = notifyMatchingStudentsForDrive(d.id, { notifyFallbackDept: true });

  res.json({
    message: 'Drive approved and published.',
    notified: notifResult.totalNotified,
    matched_notified: notifResult.matchedNotified
  });
});

router.patch('/drives/:id/reject', checkBody({ text: ['reason'] }), (req, res) => {
  const d = db.prepare('SELECT d.*, c.owner_id FROM drives d JOIN companies c ON c.id = d.company_id WHERE d.id = ?')
    .get(req.params.id);
  if (!d) return res.status(404).json({ error: 'Drive not found.' });

  const reason = req.body?.reason || 'The placement cell asked for changes.';
  db.prepare("UPDATE drives SET status = 'rejected', reject_reason = ? WHERE id = ?").run(reason, d.id);
  notify(d.owner_id, 'Drive sent back', `"${d.title}": ${reason}`, `#/recruiter/drives/${d.id}`);

  res.json({ message: 'Drive sent back to the recruiter.' });
});

/* ------------------------------------------------------------------ */
/* GET /api/admin/report.csv — placement report export                 */
/* ------------------------------------------------------------------ */
router.get('/report.csv', (_req, res) => {
  const rows = db.prepare(`
    SELECT u.name, s.roll_no, s.department, s.programme, s.batch_year, s.cgpa,
           s.backlogs_active, u.email, u.phone,
           CASE WHEN s.placed = 1 THEN 'Placed' ELSE 'Not placed' END AS status,
           COALESCE(s.placed_company,'') AS company,
           COALESCE(s.placed_package,'') AS package,
           (SELECT COUNT(*) FROM applications a WHERE a.student_id = u.id) AS applications,
           CASE WHEN u.is_demo = 1 THEN 'Demo' ELSE 'Real' END AS record
    FROM users u JOIN students s ON s.user_id = u.id
    WHERE u.role = 'student'
    ORDER BY s.department, u.name`).all();

  const head = ['Name', 'Roll No', 'Department', 'Programme', 'Batch', 'CGPA',
    'Active Backlogs', 'Email', 'Phone', 'Status', 'Company', 'Package (LPA)', 'Applications', 'Record type'];

  const esc = require('../utils/csvCell').csvCell; // formula-safe (BUG-023)
  const csv = [head.join(',')]
    .concat(rows.map(r => Object.values(r).map(esc).join(',')))
    .join('\n');

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition',
    `attachment; filename="meskc-placement-report-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send('\uFEFF' + csv);
});

module.exports = router;
