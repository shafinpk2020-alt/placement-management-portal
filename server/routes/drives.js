'use strict';
const express = require('express');
const db = require('../db');
const { requireAuth, requireRole, requireApprovedRecruiter } = require('../middleware/auth');
const { sendCalendar } = require('../utils/calendar');
const { evaluate, driveOpen, csv } = require('../utils/eligibility');
const { notifyRole, notifyMany } = require('../utils/notify');
const { refreshDriveRecommendations } = require('../utils/recommender');
const { closeExpiredDrives } = require('../utils/driveLifecycle');
const { readPage, paging, slicePage } = require('../utils/paginate');

const router = express.Router();

const SELECT_DRIVE = `
  SELECT d.*, c.name AS company_name, c.website AS company_website,
         c.industry AS company_industry, c.hq AS company_hq, c.about AS company_about,
         c.verified AS company_verified, c.logo_url AS company_logo, c.cover_url AS company_cover,
         (SELECT COUNT(*) FROM applications a WHERE a.drive_id = d.id) AS applicant_count
  FROM drives d JOIN companies c ON c.id = d.company_id`;

const EDITABLE = [
  'title', 'role_type', 'description', 'responsibilities', 'location',
  'ctc_min', 'ctc_max', 'stipend', 'bond_months', 'openings',
  'min_cgpa', 'max_backlogs', 'min_tenth', 'min_twelfth',
  'allowed_departments', 'allowed_batches', 'rounds', 'apply_deadline', 'drive_date',
  'required_skills', 'preferred_skills', 'required_qualifications',
  'required_certifications', 'experience_domain', 'min_projects', 'other_eligibility'
];


function normalise(body) {
  const out = {};
  for (const k of EDITABLE) {
    if (!Object.prototype.hasOwnProperty.call(body, k)) continue;
    let v = body[k];
    if (Array.isArray(v)) v = v.join(',');
    out[k] = v === '' ? null : v;
  }
  return out;
}

/** Text limits for drive fields (BUG-017). Returns an error message or null. */
function driveTextError(body, creating) {
  if (creating || Object.prototype.hasOwnProperty.call(body, 'title')) {
    const t = typeof body.title === 'string' ? body.title.trim() : '';
    if (t.length < 2) return 'Give the role a title.';
    if (t.length > 150) return 'Keep the title to 150 characters or fewer.';
  }
  for (const k of EDITABLE) {
    const v = body[k];
    if (v === undefined || v === null || typeof v === 'number' || typeof v === 'boolean') continue;
    const text = Array.isArray(v) ? v.join(',') : v;
    if (typeof text !== 'string') return `${k.replace(/_/g, ' ')} must be text.`;
    if (text.length > 5000) return `Keep ${k.replace(/_/g, ' ')} to 5000 characters or fewer.`;
  }
  return null;
}

/**
 * Checks the drive's numbers and dates as they will be after this save
 * (existing values merged with the change). Returns an error message or null
 * (BUG-014).
 */
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
function realDate(s) {
  if (typeof s !== 'string' || !ISO_DATE.test(s)) return false;
  const t = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === s;
}
function todayLocal() {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
}
function driveRuleError(change, existing = {}) {
  const merged = { ...existing, ...change };
  const num = (k) => (merged[k] === null || merged[k] === undefined || merged[k] === '' ? null : Number(merged[k]));
  const ranges = [
    ['min_cgpa', 0, 10, 'Minimum CGPA'], ['min_tenth', 0, 100, 'Minimum Class 10 percentage'],
    ['min_twelfth', 0, 100, 'Minimum Class 12 percentage'], ['max_backlogs', 0, 99, 'Maximum active backlogs'],
    ['openings', 1, 10000, 'Openings'], ['ctc_min', 0, 1000, 'Minimum package'], ['ctc_max', 0, 1000, 'Maximum package'],
    ['stipend', 0, 10000000, 'Stipend'], ['bond_months', 0, 120, 'Bond period'], ['min_projects', 0, 50, 'Minimum projects']
  ];
  for (const [k, min, max, label] of ranges) {
    if (!Object.prototype.hasOwnProperty.call(change, k)) continue;
    const v = num(k);
    if (v === null) continue;
    if (!Number.isFinite(v) || v < min || v > max) return `${label} must be between ${min} and ${max}.`;
    if (['max_backlogs', 'openings', 'bond_months', 'min_projects'].includes(k) && !Number.isInteger(v)) return `${label} must be a whole number.`;
  }
  const lo = num('ctc_min'), hi = num('ctc_max');
  if (lo !== null && hi !== null && hi > 0 && lo > hi) return 'The minimum package cannot be more than the maximum.';
  const changed = (k) => Object.prototype.hasOwnProperty.call(change, k) && change[k] !== existing[k];
  for (const [k, label] of [['apply_deadline', 'Application deadline'], ['drive_date', 'Drive date']]) {
    if (changed(k) && change[k] && !realDate(change[k])) return `${label} must be a date (YYYY-MM-DD).`;
  }
  // A new or changed deadline must not be in the past.
  if (Object.prototype.hasOwnProperty.call(change, 'apply_deadline') && change.apply_deadline &&
      change.apply_deadline !== existing.apply_deadline && change.apply_deadline < todayLocal()) {
    return 'The application deadline cannot be in the past.';
  }
  if ((changed('apply_deadline') || changed('drive_date')) &&
      merged.apply_deadline && merged.drive_date && merged.drive_date < merged.apply_deadline) {
    return 'The drive date cannot be before the application deadline.';
  }
  return null;
}

function ownsDrive(user, drive) {
  if (user.role === 'admin') return true;
  const company = db.prepare('SELECT owner_id FROM companies WHERE id = ?').get(drive.company_id);
  return company && company.owner_id === user.id;
}

/* ------------------------------------------------------------------ */
/* GET /api/drives — role-aware listing with filters                   */
/* ------------------------------------------------------------------ */
router.get('/', requireAuth, (req, res) => {
  closeExpiredDrives(); // so no drive past its deadline is listed as open (BUG-020)
  const { q, status, department, role_type, sort } = req.query;
  const p = readPage({ page: req.query.page, page_size: req.query.page_size }); // `sort` keeps its own names here
  const where = [];
  const params = [];

  if (req.user.role === 'student') {
    where.push("d.status IN ('open','closed','completed')");
  } else if (req.user.role === 'recruiter') {
    where.push('c.owner_id = ?');
    params.push(req.user.id);
    if (status) { where.push('d.status = ?'); params.push(status); }
  } else if (status) {
    where.push('d.status = ?'); params.push(status);
  }

  if (q) {
    where.push('(d.title LIKE ? OR c.name LIKE ? OR d.location LIKE ? OR d.description LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  if (department) { where.push("(d.allowed_departments = '' OR d.allowed_departments IS NULL OR d.allowed_departments LIKE ?)"); params.push(`%${department}%`); }
  if (role_type)  { where.push('d.role_type = ?'); params.push(role_type); }

  // Pages list open drives first, as the drives page shows them.
  const orderBy = `${p ? "d.status != 'open', " : ''}${sort === 'deadline'
    ? 'd.apply_deadline IS NULL, d.apply_deadline ASC'
    : sort === 'ctc' ? 'd.ctc_max DESC' : 'd.created_at DESC'}, d.id DESC`;

  const sql = `${SELECT_DRIVE} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${orderBy} LIMIT ? OFFSET ?`;
  // A student's list is filtered by eligibility below, so its page is cut out afterwards.
  let cut = !p ? { limit: 200, offset: 0 } : req.user.role === 'student' ? { limit: -1, offset: 0 }
    : paging(p, db.prepare(`SELECT COUNT(*) c FROM drives d JOIN companies c ON c.id = d.company_id ${where.length ? 'WHERE ' + where.join(' AND ') : ''}`).get(...params).c);
  let drives = db.prepare(sql).all(...params, cut.limit, cut.offset);

  // Students get an eligibility verdict + their own application state per drive.
  if (req.user.role === 'student') {
    const student = db.prepare(`
      SELECT s.*, (SELECT COUNT(*) FROM student_projects sp WHERE sp.student_id = s.user_id AND sp.verification_status != 'Rejected') AS project_count
      FROM students s WHERE s.user_id = ?
    `).get(req.user.id);
    const mine = db.prepare('SELECT drive_id, status FROM applications WHERE student_id = ?').all(req.user.id);
    const byDrive = Object.fromEntries(mine.map(m => [m.drive_id, m.status]));

    drives = drives.map(d => ({
      ...d,
      eligibility: evaluate(d, student),
      my_status: byDrive[d.id] || null,
      window: driveOpen(d)
    }));

    // Hide drives the student can never qualify for — wrong department,
    // wrong batch, or already placed. Those are permanent mismatches, so
    // listing them is pure noise (a Commerce student cannot become a CS
    // student to meet a CS-only drive).
    //
    // Drives they fail on a FIXABLE criterion (CGPA, backlogs, marks, a
    // missing resume) deliberately stay visible — "needs 6.50, you have
    // 6.20" is motivating feedback, and a blank department field showing
    // as a soft miss is a signal to go fix their profile.
    //
    // Two deliberate exceptions keep this from hiding things that matter:
    //   - a drive they have ALREADY applied to always stays listed, so an
    //     in-flight application never vanishes from their view;
    //   - `?show=all` opts back into the unfiltered list.
    if (req.query.show !== 'all') {
      drives = drives.filter(d => !d.eligibility.hardFail || d.my_status);
    }

    if (req.query.eligible === 'true') drives = drives.filter(d => d.eligibility.eligible);
    if (p) {
      const page = slicePage(p, drives);
      drives = page.rows;
      cut = { info: page.info };
    }
  }

  res.json({ drives, paging: cut.info });
});

/* ------------------------------------------------------------------ */
/* GET /api/drives/:id                                                 */
/* ------------------------------------------------------------------ */
router.get('/:id', requireAuth, (req, res) => {
  closeExpiredDrives();
  const d = db.prepare(`${SELECT_DRIVE} WHERE d.id = ?`).get(req.params.id);
  if (!d) return res.status(404).json({ error: 'Drive not found.' });

  if (req.user.role === 'student' && !['open', 'closed', 'completed'].includes(d.status)) {
    return res.status(404).json({ error: 'Drive not found.' });
  }
  if (req.user.role === 'recruiter' && !ownsDrive(req.user, d)) {
    return res.status(403).json({ error: 'This drive belongs to another company.' });
  }

  const out = { drive: d };

  if (req.user.role === 'student') {
    const student = db.prepare(`
      SELECT s.*, (SELECT COUNT(*) FROM student_projects sp WHERE sp.student_id = s.user_id AND sp.verification_status != 'Rejected') AS project_count
      FROM students s WHERE s.user_id = ?
    `).get(req.user.id);
    out.eligibility = evaluate(d, student);
    out.window = driveOpen(d);
    out.my_application = db.prepare(
      'SELECT * FROM applications WHERE drive_id = ? AND student_id = ?'
    ).get(d.id, req.user.id) || null;
  } else {
    out.funnel = db.prepare(
      'SELECT status, COUNT(*) c FROM applications WHERE drive_id = ? GROUP BY status'
    ).all(d.id);
  }

  res.json(out);
});

/* GET /api/drives/:id/calendar — the application deadline as a calendar file */
router.get('/:id/calendar', requireAuth, (req, res) => {
  const d = db.prepare(`${SELECT_DRIVE} WHERE d.id = ?`).get(req.params.id);
  if (!d || (req.user.role === 'student' && !['open', 'closed', 'completed'].includes(d.status))) {
    return res.status(404).json({ error: 'Drive not found.' });
  }
  if (req.user.role === 'recruiter' && !ownsDrive(req.user, d)) {
    return res.status(403).json({ error: 'This drive belongs to another company.' });
  }
  if (!realDate(d.apply_deadline)) return res.status(404).json({ error: 'This drive has no application deadline.' });
  sendCalendar(res, `deadline-${d.id}.ics`, {
    uid: `drive-${d.id}-deadline`,
    title: `Last day to apply: ${d.title}, ${d.company_name}`,
    description: 'Apply on the MESKC Placement Portal before the end of the day.',
    day: d.apply_deadline,
    alarms: [840] // 10 am the day before
  });
});

/* ------------------------------------------------------------------ */
/* POST /api/drives — recruiter creates, goes to the cell for approval */
/* ------------------------------------------------------------------ */
router.post('/', requireAuth, requireRole('recruiter', 'admin'), requireApprovedRecruiter, (req, res) => {
  const body = req.body || {};
  const textError = driveTextError(body, true) || driveRuleError(normalise(body));
  if (textError) return res.status(400).json({ error: textError });

  const company = req.user.role === 'admin' && body.company_id
    ? db.prepare('SELECT * FROM companies WHERE id = ?').get(body.company_id)
    : db.prepare('SELECT * FROM companies WHERE owner_id = ?').get(req.user.id);

  if (!company) return res.status(400).json({ error: 'Set up your company profile first.' });

  const data = normalise(body);
  const cols = ['company_id', 'created_by', ...Object.keys(data), 'status'];
  const vals = [company.id, req.user.id, ...Object.values(data),
    body.submit === false ? 'draft' : 'pending'];

  const info = db.prepare(
    `INSERT INTO drives (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`
  ).run(...vals);

  if (vals[vals.length - 1] === 'pending') {
    notifyRole('admin', 'Drive awaiting approval',
      `${company.name} submitted "${body.title}" for review.`, `#/admin/drives`);
  }

  res.status(201).json({
    drive: db.prepare(`${SELECT_DRIVE} WHERE d.id = ?`).get(info.lastInsertRowid),
    message: 'Drive submitted to the placement cell for approval.'
  });
});

/* ------------------------------------------------------------------ */
/* PUT /api/drives/:id                                                 */
/* ------------------------------------------------------------------ */
router.put('/:id', requireAuth, requireRole('recruiter', 'admin'), (req, res) => {
  const d = db.prepare('SELECT * FROM drives WHERE id = ?').get(req.params.id);
  if (!d) return res.status(404).json({ error: 'Drive not found.' });
  if (!ownsDrive(req.user, d)) return res.status(403).json({ error: 'This drive belongs to another company.' });
  if (['completed'].includes(d.status)) {
    return res.status(400).json({ error: 'A completed drive can no longer be edited.' });
  }
  // Students can see a closed drive, so a recruiter's edit there would reach
  // them without the placement cell's approval (BUG-009).
  if (req.user.role === 'recruiter' && d.status === 'closed') {
    return res.status(400).json({ error: 'A closed drive can no longer be edited. Contact the placement cell if something needs correcting.' });
  }

  const textError = driveTextError(req.body || {}, false) || driveRuleError(normalise(req.body || {}), d);
  if (textError) return res.status(400).json({ error: textError });
  const data = normalise(req.body || {});
  if (!Object.keys(data).length) return res.status(400).json({ error: 'Nothing to save.' });

  const sets = Object.keys(data).map(k => `${k} = ?`);
  sets.push("updated_at = datetime('now')");

  // Editing an approved drive sends it back for re-approval.
  if (req.user.role === 'recruiter' && d.status === 'open') {
    sets.push("status = 'pending'");
  }

  db.prepare(`UPDATE drives SET ${sets.join(', ')} WHERE id = ?`).run(...Object.values(data), d.id);
  try {
    refreshDriveRecommendations(d.id, 'job_updated', `Job requirements updated for "${d.title}".`);
  } catch (e) { console.error('Drive recommendation refresh failed:', e); }
  res.json({
    drive: db.prepare(`${SELECT_DRIVE} WHERE d.id = ?`).get(d.id),
    message: 'Drive updated.'
  });
});

/* ------------------------------------------------------------------ */
/* POST /api/drives/:id/submit  — push a draft to the cell             */
/* POST /api/drives/:id/close   — stop accepting applications          */
/* ------------------------------------------------------------------ */
router.post('/:id/submit', requireAuth, requireRole('recruiter', 'admin'), (req, res) => {
  const d = db.prepare('SELECT * FROM drives WHERE id = ?').get(req.params.id);
  if (!d) return res.status(404).json({ error: 'Drive not found.' });
  if (!ownsDrive(req.user, d)) return res.status(403).json({ error: 'This drive belongs to another company.' });
  if (d.status !== 'draft' && d.status !== 'rejected') {
    return res.status(400).json({ error: 'Only a draft can be submitted.' });
  }
  db.prepare("UPDATE drives SET status = 'pending', reject_reason = NULL WHERE id = ?").run(d.id);
  notifyRole('admin', 'Drive awaiting approval', `"${d.title}" was submitted for review.`, '#/admin/drives');
  res.json({ message: 'Sent to the placement cell for approval.' });
});

router.post('/:id/close', requireAuth, requireRole('recruiter', 'admin'), (req, res) => {
  const d = db.prepare('SELECT * FROM drives WHERE id = ?').get(req.params.id);
  if (!d) return res.status(404).json({ error: 'Drive not found.' });
  if (!ownsDrive(req.user, d)) return res.status(403).json({ error: 'This drive belongs to another company.' });
  // Only a drive that is open (so already approved) can be closed. Closing a
  // draft or pending drive used to publish it to students without approval.
  if (d.status !== 'open') {
    return res.status(400).json({
      error: d.status === 'closed' ? 'Applications for this drive are already closed.' : 'Only an open drive can be closed.'
    });
  }

  db.prepare("UPDATE drives SET status = 'closed', updated_at = datetime('now') WHERE id = ?").run(d.id);
  try {
    refreshDriveRecommendations(d.id, 'job_updated', `Drive "${d.title}" closed.`);
  } catch (e) { console.error('Drive close recommendation cleanup failed:', e); }
  res.json({ message: 'Applications closed.' });
});

/* ------------------------------------------------------------------ */
/* GET /api/drives/:id/applications — the recruiter's candidate list   */
/* ------------------------------------------------------------------ */
router.get('/:id/applications', requireAuth, requireRole('recruiter', 'admin'), (req, res) => {
  const d = db.prepare('SELECT * FROM drives WHERE id = ?').get(req.params.id);
  if (!d) return res.status(404).json({ error: 'Drive not found.' });
  if (!ownsDrive(req.user, d)) return res.status(403).json({ error: 'This drive belongs to another company.' });

  const where = ['a.drive_id = ?'];
  const params = [d.id];
  if (req.query.status) { where.push('a.status = ?'); params.push(req.query.status); }
  if (req.query.q) {
    where.push('(u.name LIKE ? OR s.roll_no LIKE ? OR s.skills LIKE ?)');
    const like = `%${req.query.q}%`;
    params.push(like, like, like);
  }

  const rows = db.prepare(`
    SELECT a.id, a.status, a.current_round, a.cover_note, a.applied_at, a.offer_ctc,
           u.id AS student_id, u.name, u.email, u.phone,
           s.roll_no, s.department, s.programme, s.batch_year, s.cgpa,
           s.tenth_pct, s.twelfth_pct, s.backlogs_active, s.skills,
           s.github, s.linkedin, s.resume_name,
           (SELECT CASE WHEN l.sent_at IS NULL THEN 'draft' ELSE 'sent' END FROM offer_letters l WHERE l.application_id = a.id) AS offer_letter,
           (s.resume_path IS NOT NULL) AS has_resume
    FROM applications a
    JOIN users u    ON u.id = a.student_id
    JOIN students s ON s.user_id = a.student_id
    WHERE ${where.join(' AND ')}
    ORDER BY s.cgpa DESC, a.applied_at ASC`).all(...params);

  res.json({ drive: d, applications: rows, rounds: csv(d.rounds) });
});

module.exports = router;
