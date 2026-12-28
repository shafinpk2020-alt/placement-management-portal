'use strict';
/* ==========================================================================
   Career Development & Events Center: admins, career guidance officers and
   recruiters. Every route asks utils/events.js accessTo() what this person may
   do with this event; the interface only hides what would be refused here.

   Recruiters see their own company's events only. Of a participant they see
   the name, department and batch, and only when the student agreed to it.
   ========================================================================== */
const express = require('express');
const rateLimit = require('express-rate-limit');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { eventBannerUpload, eventResourceUpload } = require('../middleware/upload');
const { DEPARTMENTS, PUBLIC_BASE_URL, COLLEGE } = require('../config');
const { cleanText, cleanName, cleanUrl, checkBody } = require('../utils/validate');
const { logActivity, hasPermission } = require('../utils/activity');
const { notify, notifyRole } = require('../utils/notify');
const { csvCell } = require('../utils/csvCell');
const { PdfBuilder } = require('../utils/export');
const { toSvg } = require('../utils/qr');
const E = require('../utils/events');
const C = require('../utils/eventCertificate');
const F = require('../utils/eventFiles');
const { readEvent, saveEvent, missingForPublish } = require('../utils/eventForm');
const { eventAnalytics } = require('../utils/eventAnalytics');

const router = express.Router();
const id = (v) => (/^\d{1,12}$/.test(String(v)) ? Number(v) : 0);
const PAGE = 20;
const { readPageOr, orderBy, paging, slicePage } = require('../utils/paginate');
const EVENT_SORTS = { event: 'e.title COLLATE NOCASE', starts: 'e.starts_at', section: 'c.name COLLATE NOCASE', registered: 'registered', status: 'e.status' };
const CERTIFICATE_SORTS = { student: 'c.student_name COLLATE NOCASE', event: 'c.event_title COLLATE NOCASE', code: 'c.certificate_code', issued: 'c.issue_date', status: 'c.status' };

router.use(requireAuth, requireRole('admin', 'officer', 'recruiter'));
router.use((_req, _res, next) => { E.closeFinished(); next(); });
const adminOnly = requireRole('admin');

/** Loads the event and checks one right. Someone who may not even see it gets a 404. */
const need = (...rights) => (req, _res, next) => {
  const event = E.getEvent(id(req.params.id));
  const access = E.accessTo(req.user, event);
  if (!access.view) E.refuse(404, 'Event not found.');
  if (!rights.some(r => access[r])) E.refuse(403, 'You can see this event but not change it.');
  Object.assign(req, { event, access });
  next();
};
const required = (raw, label, max, min = 1) => {
  const r = cleanText(raw, label, max);
  if (r.error) E.refuse(400, r.error);
  if (r.value.length < min) E.refuse(400, min > 1 ? `${label} needs at least ${min} characters.` : `${label} is required.`);
  return r.value;
};
const may = (user, key) => user.role === 'admin' || (user.role === 'officer' && hasPermission(user, key));
/** Runs an uploader. What it refuses (type, size, content) is the sender's mistake, so a 400. */
const upload = (uploader, limit) => (req, res, next) => uploader(req, res, (err) => {
  if (!err) return next();
  if (err.code && !String(err.code).startsWith('LIMIT_')) return next(err);
  return next(new E.EventError(400, err.code === 'LIMIT_FILE_SIZE' ? `The file is too large. The limit is ${limit} MB.` : err.message));
});
const log = (req, action, event, summary, meta) => logActivity(req.user, action, 'event', event.id, summary, meta);

/* ----------------------------------------------------------- shared shapes */
const row = (e) => ({
  id: e.id, title: e.title, summary: e.summary, status: e.status, category: { name: e.category_name, slug: e.category_slug, track: e.track, icon: e.category_icon },
  mode: e.mode, venue: e.venue, starts_at: e.starts_at, ends_at: e.ends_at, reg_deadline: e.reg_deadline, capacity: e.capacity, registered: e.registered, waitlisted: e.waitlisted,
  banner_url: F.bannerUrl(e.banner_file), company_name: e.company_name, creator_name: e.creator_name, created_role: e.created_role, review_note: e.review_note,
  is_external: !!e.is_external, external_type: e.is_external ? E.EXTERNAL_TYPES[e.external_type] : null, registration_mode: e.registration_mode, updated_at: e.updated_at
});
const list = (user, where = '1 = 1', params = [], tail = 'ORDER BY e.starts_at DESC') => {
  const v = E.visibleTo(user);
  return db.prepare(`${E.EVENT_SQL} WHERE ${v.sql} AND ${where} ${tail}`).all(...v.params, ...params);
};

/** Confirmed participants as this person may see them, in registration order. */
function participantRows(req, event, statuses = ['registered']) {
  const rows = db.prepare(`
    SELECT r.id, r.student_id, r.status, r.share_profile, r.created_at, r.promoted_at, r.completed_at, r.queued_at, u.name, u.email, u.phone, s.roll_no, s.department, s.programme, s.batch_year,
      (SELECT COUNT(*) FROM event_attendance a WHERE a.registration_id = r.id AND a.status = 'present') AS present
    FROM event_registrations r JOIN users u ON u.id = r.student_id LEFT JOIN students s ON s.user_id = r.student_id
    WHERE r.event_id = ? AND r.status IN (${statuses.map(() => '?').join(',')}) ORDER BY r.id`).all(event.id, ...statuses);
  return rows.map((r, i) => {
    const base = { id: r.id, status: r.status, registered_at: r.created_at, promoted: !!r.promoted_at, position: E.queuePosition({ ...r, event_id: event.id }), present: r.present, completed: !!r.completed_at };
    if (req.user.role !== 'recruiter') return { ...base, student_id: r.student_id, name: r.name, email: r.email, phone: r.phone, roll_no: r.roll_no, department: r.department, programme: r.programme, batch_year: r.batch_year };
    return r.share_profile
      ? { ...base, shared: true, name: r.name, department: r.department, programme: r.programme, batch_year: r.batch_year }
      : { ...base, shared: false, name: `Participant ${i + 1}` };
  });
}
const registrationOf = (event, regId) => db.prepare('SELECT * FROM event_registrations WHERE id = ? AND event_id = ?').get(id(regId), event.id) || E.refuse(404, 'Registration not found.');
const sessionOf = (event, sid) => db.prepare('SELECT * FROM event_sessions WHERE id = ? AND event_id = ?').get(id(sid), event.id) || E.refuse(404, 'Session not found.');

function sendCsv(res, name, head, rows) {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(`\uFEFF${[head, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n')}`);
}
function startPdf(title, sub) {
  const pdf = new PdfBuilder({ title, author: COLLEGE.name, winAnsi: true });
  pdf.fillRect(0, pdf.height - 82, pdf.width, 82, [0.07, 0.16, 0.36]);
  pdf.drawText('M.E.S Kalladi College (Autonomous) - Career Development & Events Center', pdf.margin, pdf.height - 30, { size: 9, rgb: [0.82, 0.88, 1] });
  pdf.drawText(title.length > 62 ? `${title.slice(0, 60)}..` : title, pdf.margin, pdf.height - 50, { font: 'F2', size: 14, rgb: [1, 1, 1] });
  pdf.drawText(sub, pdf.margin, pdf.height - 67, { size: 8.5, rgb: [0.82, 0.88, 1] });
  pdf.y = pdf.height - 104;
  return pdf;
}
const PDF_BLUE = [0.12, 0.3, 0.68];
function sendPdf(res, name, pdf) {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(pdf.build());
}
const share = (v) => (v === null || v === undefined ? '-' : `${v}%`);

/* --------------------------------------------------------- start and lists */
router.get('/options', (req, res) => {
  const admin = req.user.role === 'admin';
  const creates = E.canCreate(req.user);
  res.json({
    can: {
      create: creates, review: admin, categories: admin, coordinators: admin, issue: may(req.user, 'issue_event_certificates'),
      analytics: req.user.role === 'recruiter' ? req.user.status === 'active' : may(req.user, 'view_event_analytics')
    },
    categories: db.prepare('SELECT * FROM event_categories ORDER BY is_active DESC, sort_order, id').all(),
    departments: DEPARTMENTS, external_types: E.EXTERNAL_TYPES,
    batches: db.prepare("SELECT DISTINCT s.batch_year AS y FROM students s JOIN users u ON u.id = s.user_id WHERE u.status = 'active' AND s.batch_year IS NOT NULL ORDER BY 1").all().map(r => r.y),
    roles: db.prepare('SELECT DISTINCT role_track FROM career_roadmaps ORDER BY role_track').all().map(r => r.role_track),
    company: req.user.role === 'recruiter' ? E.companyOf(req.user.id) : null,
    companies: admin ? db.prepare('SELECT id, name FROM companies ORDER BY name').all() : [],
    officers: admin ? db.prepare("SELECT u.id, u.name FROM users u JOIN officers o ON o.user_id = u.id WHERE u.status = 'active' AND o.is_active = 1 ORDER BY u.name").all() : [],
    // People already in the portal who can be invited to speak.
    experts: creates && req.user.role !== 'recruiter' ? db.prepare("SELECT u.id, u.name, c.name AS company FROM users u JOIN companies c ON c.owner_id = u.id WHERE u.role = 'recruiter' AND u.status = 'active' ORDER BY c.name").all() : []
  });
});

router.get('/overview', (req, res) => {
  const now = E.local();
  const rows = list(req.user);
  const count = (f) => rows.filter(f).length;
  const mine = (e) => E.accessTo(req.user, e);
  const attention = [];
  for (const e of rows) {
    const a = mine(e);
    if (e.status === 'pending' && req.user.role === 'admin') attention.push({ kind: 'review', event: row(e), text: 'Waiting for your approval' });
    if (['changes_requested', 'rejected'].includes(e.status) && a.edit && e.created_by === req.user.id) attention.push({ kind: 'changes', event: row(e), text: e.status === 'rejected' ? 'Rejected. Read the note' : 'Changes requested' });
    if (e.status === 'approved' && a.edit) attention.push({ kind: 'publish', event: row(e), text: 'Approved and ready to publish' });
    if (e.status === 'completed' && e.certificate_enabled && a.issue) {
      const n = C.certificateRows(e.id).filter(r => r.completed_at && !r.certificate_code && !r.revoked).length;
      if (n) attention.push({ kind: 'certificates', event: row(e), text: `${n} certificate${n === 1 ? '' : 's'} ready to issue` });
    }
  }
  res.json({
    counts: {
      upcoming: count(e => e.status === 'published'), pending: count(e => e.status === 'pending'), drafts: count(e => ['draft', 'changes_requested'].includes(e.status)), completed: count(e => e.status === 'completed'),
      registrations: rows.filter(e => e.status === 'published').reduce((n, e) => n + e.registered, 0), waitlisted: rows.filter(e => e.status === 'published').reduce((n, e) => n + e.waitlisted, 0)
    },
    attention: attention.slice(0, 12),
    upcoming: rows.filter(e => e.status === 'published' && e.ends_at > now).reverse().slice(0, 6).map(row),
    invitations: invitations(req.user.id)
  });
});

router.get('/', (req, res) => {
  const where = ['1 = 1'];
  const params = [];
  const status = String(req.query.status || '');
  if (['draft', 'pending', 'changes_requested', 'rejected', 'approved', 'published', 'cancelled', 'completed'].includes(status)) { where.push('e.status = ?'); params.push(status); }
  if (req.query.category) { where.push('c.slug = ?'); params.push(String(req.query.category)); }
  if (req.query.external === 'true') where.push('e.is_external = 1');
  if (req.query.mine === 'true') { where.push('(e.created_by = ? OR e.id IN (SELECT event_id FROM event_coordinators WHERE user_id = ?))'); params.push(req.user.id, req.user.id); }
  const q = cleanText(req.query.q, 'Search', 100).value;
  if (q) { const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`; where.push("(e.title LIKE ? ESCAPE '\\' OR co.name LIKE ? ESCAPE '\\' OR x.organiser LIKE ? ESCAPE '\\')"); params.push(like, like, like); }
  const p = readPageOr(req.query, EVENT_SORTS, PAGE);
  const sorts = { ...EVENT_SORTS, registered: '(SELECT COUNT(*) FROM event_registrations o WHERE o.event_id = e.id AND o.status = \'registered\')' };
  const rows = list(req.user, where.join(' AND '), params, `ORDER BY ${orderBy(p, sorts, status === 'published' ? 'e.starts_at, e.id' : 'e.updated_at DESC, e.id DESC')}`);
  const { rows: shown, info } = slicePage(p, rows);
  res.json({ events: shown.map(row), total: info.total, page: info.page, pages: info.pages, paging: info });
});

/* ------------------------------------------------------------- approvals */
router.get('/approvals', adminOnly, (req, res) => {
  const waiting = list(req.user, "e.status = 'pending'", [], 'ORDER BY e.updated_at').map(e => ({ ...row(e), source_url: e.source_url, organiser: e.organiser, missing: missingForPublish(e) }));
  const recent = db.prepare(`SELECT a.action, a.note, a.created_at, u.name AS actor, e.id AS event_id, e.title FROM event_approvals a JOIN events e ON e.id = a.event_id LEFT JOIN users u ON u.id = a.actor_id
    WHERE a.action IN ('approved','changes_requested','rejected') ORDER BY a.id DESC LIMIT 15`).all();
  res.json({ waiting, recent });
});

/* ------------------------------------------------------------ categories */
const ICONS = ['calendar', 'megaphone', 'settings', 'video', 'briefcase', 'building', 'trophy', 'trend', 'handshake', 'award', 'users', 'globe', 'star', 'layers'];
function readCategory(body) {
  const name = cleanName(body.name, 'Category name');
  if (name.error || name.value.length > 60) E.refuse(400, name.error || 'Category name must be 60 characters or fewer.');
  if (!E.TRACKS.includes(body.track)) E.refuse(400, 'Choose the kind of event this category holds.');
  if (body.icon && !ICONS.includes(body.icon)) E.refuse(400, 'Choose an icon from the list.');
  const description = cleanText(body.description, 'Description', 300);
  if (description.error) E.refuse(400, description.error);
  return { name: name.value, track: body.track, icon: body.icon || 'calendar', description: description.value, is_active: body.is_active === false ? 0 : 1 };
}
const uniqueName = (name, own = 0) => { if (db.prepare('SELECT 1 FROM event_categories WHERE name = ? AND id != ?').get(name, own)) E.refuse(409, 'There is already a category with this name.'); };
router.get('/categories', adminOnly, (_req, res) => res.json({
  icons: ICONS, categories: db.prepare('SELECT c.*, (SELECT COUNT(*) FROM events e WHERE e.category_id = c.id) AS events FROM event_categories c ORDER BY c.sort_order, c.id').all()
}));
router.post('/categories', adminOnly, checkBody({ text: ['name', 'description', 'track', 'icon'] }), (req, res) => {
  const c = readCategory(req.body);
  uniqueName(c.name);
  const base = c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'category';
  let slug = base;
  for (let n = 2; db.prepare('SELECT 1 FROM event_categories WHERE slug = ?').get(slug); n++) slug = `${base}-${n}`;
  const info = db.prepare('INSERT INTO event_categories (slug, name, track, icon, description, is_active, sort_order, created_by) VALUES (?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM event_categories), ?)')
    .run(slug, c.name, c.track, c.icon, c.description, c.is_active, req.user.id);
  logActivity(req.user, 'create', 'event_category', info.lastInsertRowid, `Added event category "${c.name}"`);
  res.status(201).json({ id: info.lastInsertRowid, message: 'Category added.' });
});
router.put('/categories/:id', adminOnly, checkBody({ text: ['name', 'description', 'track', 'icon'] }), (req, res) => {
  const old = db.prepare('SELECT * FROM event_categories WHERE id = ?').get(id(req.params.id));
  if (!old) return res.status(404).json({ error: 'Category not found.' });
  const c = readCategory({ ...old, is_active: !!old.is_active, ...req.body });
  // The built-in sections keep their kind: the menu and the statistics rely on it.
  if (old.is_builtin) c.track = old.track;
  uniqueName(c.name, old.id);
  db.prepare("UPDATE event_categories SET name = ?, track = ?, icon = ?, description = ?, is_active = ?, updated_at = datetime('now') WHERE id = ?").run(c.name, c.track, c.icon, c.description, c.is_active, old.id);
  logActivity(req.user, 'update', 'event_category', old.id, `Updated event category "${c.name}"`);
  return res.json({ message: 'Category saved.' });
});
router.delete('/categories/:id', adminOnly, (req, res) => {
  const c = db.prepare('SELECT * FROM event_categories WHERE id = ?').get(id(req.params.id));
  if (!c) return res.status(404).json({ error: 'Category not found.' });
  if (c.is_builtin) return res.status(409).json({ error: 'A built-in section cannot be deleted. Hide it instead.' });
  if (db.prepare('SELECT 1 FROM events WHERE category_id = ?').get(c.id)) return res.status(409).json({ error: 'Events use this category. Hide it instead.' });
  db.prepare('DELETE FROM event_categories WHERE id = ?').run(c.id);
  logActivity(req.user, 'delete', 'event_category', c.id, `Deleted event category "${c.name}"`);
  return res.json({ message: 'Category deleted.' });
});

/* ------------------------------------------------- invitations to speak */
const invitations = (userId) => db.prepare(`
  SELECT p.id, p.status, p.name, e.id AS event_id, e.title, e.summary, e.starts_at, e.mode, e.venue, u.name AS invited_by FROM event_speakers p JOIN events e ON e.id = p.event_id LEFT JOIN users u ON u.id = p.invited_by
  WHERE p.user_id = ? AND e.status NOT IN ('cancelled','completed','rejected') ORDER BY e.starts_at`).all(userId);
router.post('/invitations/:id/respond', checkBody({ choices: { answer: ['confirmed', 'declined'] } }), (req, res) => {
  const p = db.prepare('SELECT * FROM event_speakers WHERE id = ? AND user_id = ?').get(id(req.params.id), req.user.id);
  const e = p && E.getEvent(p.event_id);
  if (!e || ['cancelled', 'completed', 'rejected'].includes(e.status)) return res.status(404).json({ error: 'Invitation not found.' });
  if (!req.body.answer) return res.status(400).json({ error: 'Accept or decline the invitation.' });
  db.prepare('UPDATE event_speakers SET status = ? WHERE id = ?').run(req.body.answer, p.id);
  for (const uid of E.organisers(e)) notify(uid, `${p.name} ${req.body.answer === 'confirmed' ? 'accepted' : 'declined'}: ${e.title}`, 'The invitation to speak was answered.', `#/events/manage/${e.id}`);
  return res.json({ message: req.body.answer === 'confirmed' ? 'You accepted the invitation.' : 'You declined the invitation.' });
});

/* ------------------------------------------------- certificates, all events */
const mayIssue = (req, res, next) => (may(req.user, 'issue_event_certificates') ? next() : res.status(403).json({ error: 'You do not have permission to manage event certificates.' }));
/** Does the attendance behind an issued certificate still hold? */
const stillEarned = (c) => !!db.prepare("SELECT 1 FROM event_registrations WHERE event_id = ? AND student_id = ? AND status = 'registered' AND completed_at IS NOT NULL").get(c.event_id, c.student_id);
router.get('/certificates', mayIssue, (req, res) => {
  const where = ['1 = 1'];
  const params = [];
  if (['issued', 'revoked'].includes(req.query.status)) { where.push('status = ?'); params.push(req.query.status); }
  const q = cleanText(req.query.q, 'Search', 100).value;
  if (q) { const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`; where.push("(student_name LIKE ? ESCAPE '\\' OR event_title LIKE ? ESCAPE '\\' OR certificate_code LIKE ? ESCAPE '\\' OR student_roll_no LIKE ? ESCAPE '\\')"); params.push(like, like, like, like); }
  const total = db.prepare(`SELECT COUNT(*) n FROM event_certificates WHERE ${where.join(' AND ')}`).get(...params).n;
  const p = readPageOr(req.query, CERTIFICATE_SORTS, PAGE);
  const { limit, offset, info } = paging(p, total);
  const rows = db.prepare(`SELECT c.*, (SELECT COUNT(*) FROM certificate_verifications v WHERE v.certificate_id = c.id) AS checks FROM event_certificates c WHERE ${where.join(' AND ')} ORDER BY ${orderBy(p, CERTIFICATE_SORTS, 'c.id DESC')} LIMIT ? OFFSET ?`).all(...params, limit, offset);
  res.json({
    certificates: rows.map(c => ({ ...c, warning: c.status === 'issued' && c.event_id && c.student_id && !stillEarned(c) ? 'The attendance no longer meets the requirement.' : null })), total, page: info.page, pages: info.pages, paging: info,
    counts: db.prepare("SELECT COALESCE(SUM(status = 'issued'), 0) AS issued, COALESCE(SUM(status = 'revoked'), 0) AS revoked, (SELECT COUNT(*) FROM certificate_verifications) AS checks FROM event_certificates").get()
  });
});
router.get('/certificates/check/:code', mayIssue, (req, res) => {
  const c = C.findCertificate(req.params.code);
  if (!c) return res.status(404).json({ error: 'No certificate has this ID.' });
  C.recordCheck(c, 'staff', req.user.id);
  return res.json({ certificate: c, still_earned: c.event_id && c.student_id ? stillEarned(c) : null, checks: db.prepare('SELECT v.result, v.source, v.created_at, u.name AS checked_by FROM certificate_verifications v LEFT JOIN users u ON u.id = v.checked_by WHERE v.certificate_id = ? ORDER BY v.id DESC LIMIT 20').all(c.id) });
});
router.post('/certificates/:code/revoke', mayIssue, checkBody({ text: ['reason'] }), (req, res) => {
  const c = C.findCertificate(req.params.code);
  if (!c) return res.status(404).json({ error: 'No certificate has this ID.' });
  if (c.status !== 'issued') return res.status(409).json({ error: 'This certificate is already revoked.' });
  const reason = required(req.body.reason, 'The reason', 300, 5);
  C.revoke(c, req.user, reason);
  logActivity(req.user, 'revoke', 'event_certificate', c.id, `Revoked certificate ${c.certificate_code} of ${c.student_name}`, { reason });
  return res.json({ message: 'Certificate revoked. The public check now shows it as not valid.' });
});

/* -------------------------------------------------------------- analytics */
function analyticsFor(req) {
  if (!(req.user.role === 'recruiter' ? req.user.status === 'active' : may(req.user, 'view_event_analytics'))) E.refuse(403, 'You do not have permission to see event analytics.');
  const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : null);
  const f = { from: day(req.query.from), to: day(req.query.to), category_id: id(req.query.category_id) || null, department: DEPARTMENTS.includes(req.query.department) ? req.query.department : null };
  return { f, data: eventAnalytics(req.user, f) };
}
const filterLine = (f) => [f.from && `from ${f.from}`, f.to && `to ${f.to}`, f.category_id && db.prepare('SELECT name FROM event_categories WHERE id = ?').get(f.category_id)?.name, f.department].filter(Boolean).join(', ') || 'All events, all departments';
router.get('/analytics', (req, res) => res.json(analyticsFor(req).data));
router.get('/analytics.csv', (req, res) => {
  const { f, data: d } = analyticsFor(req);
  const t = d.totals;
  const block = (title, head, rows) => [[''], [title], head, ...rows];
  sendCsv(res, `event-analytics-${E.local().slice(0, 10)}.csv`, ['Event analytics', filterLine(f)], [
    ['Events conducted', t.conducted], ['Upcoming events', t.upcoming], ['Registrations', t.registrations], ['Students taking part', t.students],
    ['Attended (finished events)', t.attended], ['Attendance rate %', t.attendance_pct ?? ''], ['Completed', t.completed], ['Certificates issued', t.certificates],
    ...block('By category', ['Category', 'Events', 'Registrations', 'Attended', 'Attendance %', 'Completed', 'Certificates'], d.categories.map(c => [c.category, c.events, c.registrations, c.attended, c.attendance_pct ?? '', c.completed, c.certificates])),
    ...block('By department', ['Department', 'Students taking part', 'Active students', 'Registrations', 'Attended', 'Attendance %', 'Certificates'], d.departments.map(c => [c.department, c.students, c.strength, c.registrations, c.attended, c.attendance_pct ?? '', c.certificates])),
    ...block('By month', ['Month', 'Registrations', 'Attended', 'Certificates'], d.months.map(m => [m.month, m.registrations, m.attended, m.certificates])),
    ...block('Workshop completion', ['Event', 'Registered', 'Attended', 'Completed', 'Completion %'], d.workshops.map(w => [w.title, w.registrations, w.attended, w.completed, w.completion_pct ?? '']))
  ]);
});
router.get('/analytics.pdf', (req, res) => {
  const { f, data: d } = analyticsFor(req);
  const t = d.totals;
  const pdf = startPdf('Participation report', `${filterLine(f)}  |  Made on ${E.readable(E.local())}`);
  pdf.addSectionTitle('Summary', PDF_BLUE);
  pdf.addTable(['Measure', 'Value'], [
    ['Events conducted', t.conducted], ['Upcoming events', t.upcoming], ['Registrations', t.registrations], ['Students taking part', t.students],
    ['Attended (finished events)', `${t.attended} of ${t.due}`], ['Attendance rate', share(t.attendance_pct)], ['Completed', t.completed], ['Certificates issued', t.certificates],
    ['Average rating', d.satisfaction.rating ? `${d.satisfaction.rating} of 5 from ${d.satisfaction.responses} answers` : 'No feedback yet']
  ], [260, 247]);
  const table = (title, head, rows, widths) => { pdf.addSectionTitle(title, PDF_BLUE); if (rows.length) pdf.addTable(head, rows, widths); else pdf.addParagraph('Nothing recorded yet.'); };
  table('By category', ['Category', 'Events', 'Registered', 'Attended', 'Rate', 'Certificates'], d.categories.map(c => [c.category, c.events, c.registrations, c.attended, share(c.attendance_pct), c.certificates]), [187, 56, 66, 66, 60, 72]);
  table('By department', ['Department', 'Students', 'Active', 'Registered', 'Attended', 'Rate'], d.departments.map(c => [c.department, c.students, c.strength, c.registrations, c.attended, share(c.attendance_pct)]), [187, 60, 60, 70, 70, 60]);
  table('Workshop completion', ['Event', 'Registered', 'Completed', 'Rate'], d.workshops.map(w => [w.title, w.registrations, w.completed, share(w.completion_pct)]), [297, 70, 70, 70]);
  pdf.addParagraph('Attendance and completion rates count finished events only.', { size: 8, leading: 11 });
  sendPdf(res, `event-analytics-${E.local().slice(0, 10)}.pdf`, pdf);
});

/* --------------------------------------------------------- one event: core */
router.post('/', (req, res) => {
  if (!E.canCreate(req.user)) E.refuse(403, req.user.role === 'recruiter' ? 'Your company must be approved before you can create events.' : 'You do not have permission to create events.');
  const { id: eventId } = saveEvent(readEvent(req.body, req.user), req.user);
  log(req, 'create', { id: eventId }, `Created event "${E.getEvent(eventId).title}"`);
  res.status(201).json({ id: eventId, message: 'Draft saved.' });
});

router.get('/:id(\\d+)', need('view'), (req, res) => {
  const { event: e, access } = req;
  const { banner_file, ...safe } = e;
  const people = access.operate || access.issue;
  const fb = db.prepare('SELECT COUNT(*) AS n, AVG(rating) AS avg FROM event_feedback WHERE event_id = ?').get(e.id);
  const now = E.local();
  res.json({
    event: { ...safe, banner_url: F.bannerUrl(banner_file), external_label: e.is_external ? E.EXTERNAL_TYPES[e.external_type] : null, skills: E.skillsOf(e.id), started: E.hasStarted(e) },
    access, missing: ['draft', 'changes_requested', 'rejected', 'pending', 'approved'].includes(e.status) ? missingForPublish(e) : [],
    actions: {
      submit: access.edit && ['draft', 'changes_requested', 'rejected'].includes(e.status) && (req.user.role !== 'admin' || !!e.is_external),
      withdraw: access.edit && e.status === 'pending' && (e.created_by === req.user.id || req.user.role === 'admin'),
      review: req.user.role === 'admin' && e.status === 'pending',
      publish: access.edit && (e.status === 'approved' || (req.user.role === 'admin' && !e.is_external && ['draft', 'changes_requested', 'rejected'].includes(e.status))),
      cancel: access.edit && ['approved', 'published'].includes(e.status),
      delete: canDelete(req.user, e, access), edit: access.edit && e.status !== 'cancelled' && (req.user.role === 'admin' || e.status !== 'pending')
    },
    sessions: E.sessionsOf(e.id).map(s => ({
      ...s, checkin: E.checkinWindow(s), over: s.ends_at <= now,
      present: db.prepare("SELECT COUNT(*) n FROM event_attendance WHERE session_id = ? AND status = 'present'").get(s.id).n
    })),
    speakers: db.prepare('SELECT id, user_id, name, title, organisation, bio, status FROM event_speakers WHERE event_id = ? ORDER BY id').all(e.id),
    coordinators: db.prepare('SELECT u.id, u.name FROM event_coordinators c JOIN users u ON u.id = c.user_id WHERE c.event_id = ? ORDER BY u.name').all(e.id),
    resources: db.prepare('SELECT id, title, kind, url, original_name, file_size, audience, created_at FROM event_resources WHERE event_id = ? ORDER BY id').all(e.id),
    history: db.prepare('SELECT a.action, a.to_status, a.note, a.actor_role, a.created_at, u.name AS actor FROM event_approvals a LEFT JOIN users u ON u.id = a.actor_id WHERE a.event_id = ? ORDER BY a.id DESC').all(e.id),
    messages: people ? db.prepare('SELECT n.kind, n.title, n.body, n.recipients, n.created_at, u.name AS sent_by FROM event_notifications n LEFT JOIN users u ON u.id = n.sent_by WHERE n.event_id = ? ORDER BY n.id DESC LIMIT 30').all(e.id) : [],
    stats: {
      attended: db.prepare("SELECT COUNT(DISTINCT a.registration_id) n FROM event_attendance a JOIN event_registrations r ON r.id = a.registration_id WHERE r.event_id = ? AND r.status = 'registered' AND a.status = 'present'").get(e.id).n,
      completed: db.prepare("SELECT COUNT(*) n FROM event_registrations WHERE event_id = ? AND status = 'registered' AND completed_at IS NOT NULL").get(e.id).n,
      certificates: db.prepare("SELECT COUNT(*) n FROM event_certificates WHERE event_id = ? AND status = 'issued'").get(e.id).n,
      feedback: fb.n, rating: fb.avg ? Math.round(fb.avg * 10) / 10 : null, needed: E.needed(E.sessionsOf(e.id).length, e.min_attendance_pct)
    }
  });
});

router.put('/:id(\\d+)', need('edit'), (req, res) => {
  const { notified } = saveEvent(readEvent(req.body, req.user, req.event), req.user, req.event);
  log(req, 'update', req.event, `Updated event "${req.event.title}"`, { fields: Object.keys(req.body) });
  res.json({ message: notified ? `Saved. ${notified} student${notified === 1 ? ' was' : 's were'} told about the change.` : 'Saved.' });
});

function canDelete(user, e, access) {
  if (!access.edit) return false;
  if (['draft', 'changes_requested', 'rejected'].includes(e.status)) return true;
  return user.role === 'admin' && !db.prepare('SELECT 1 FROM event_registrations WHERE event_id = ?').get(e.id);
}
router.delete('/:id(\\d+)', need('edit'), (req, res) => {
  const e = req.event;
  if (!canDelete(req.user, e, req.access)) return res.status(409).json({ error: 'Students have registered or the event was approved, so it cannot be deleted. Cancel it instead.' });
  const files = db.prepare('SELECT file_name FROM event_resources WHERE event_id = ? AND file_name IS NOT NULL').all(e.id);
  db.prepare('DELETE FROM events WHERE id = ?').run(e.id);
  files.forEach(f => F.deleteMaterial(f.file_name));
  F.deleteBanner(e.banner_file);
  log(req, 'delete', e, `Deleted event "${e.title}"`);
  return res.json({ message: 'Event deleted.' });
});

router.post('/:id(\\d+)/banner', need('edit'), upload(eventBannerUpload, 5), (req, res) => {
  if (['cancelled', 'completed'].includes(req.event.status)) return res.status(409).json({ error: 'The event is over, so its banner can no longer change.' });
  if (!req.file) return res.status(400).json({ error: 'Choose a picture.' });
  const saved = F.saveBanner(req.file.buffer);
  if (saved.error) return res.status(400).json({ error: saved.error });
  db.prepare("UPDATE events SET banner_file = ?, updated_at = datetime('now') WHERE id = ?").run(saved.name, req.event.id);
  F.deleteBanner(req.event.banner_file);
  return res.json({ banner_url: F.bannerUrl(saved.name), message: 'Banner saved.' });
});
router.delete('/:id(\\d+)/banner', need('edit'), (req, res) => {
  db.prepare("UPDATE events SET banner_file = NULL, updated_at = datetime('now') WHERE id = ?").run(req.event.id);
  F.deleteBanner(req.event.banner_file);
  res.json({ message: 'Banner removed.' });
});

/* ---------------------------------------------------------------- workflow */
const checkReady = (e) => { const missing = missingForPublish(e); if (missing.length) E.refuse(409, `Before this can go ahead: ${missing.join(' ')}`, { missing }); };

/** Publishes, and tells every eligible student unless asked not to. */
function publish(event, user, tell) {
  checkReady(event);
  E.setStatus(event, 'published', 'published', user);
  if (!tell) return 0;
  const students = db.prepare("SELECT s.* FROM students s JOIN users u ON u.id = s.user_id WHERE u.status = 'active'").all();
  return E.broadcast(event, students.filter(s => E.eligibility(event, s).eligible).map(s => s.user_id), {
    kind: 'published', title: `New: ${event.title}`, body: `${event.category_name}. Starts on ${E.readable(event.starts_at)}. ${event.registration_mode === 'external' ? 'Registration is on the organiser\'s website.' : `Register by ${E.readable(event.reg_deadline)}.`}`, sentBy: user.id
  });
}
const told = (n) => (n ? `Published. ${n} eligible student${n === 1 ? ' was' : 's were'} notified.` : 'Published.');

router.post('/:id(\\d+)/submit', need('edit'), (req, res) => {
  const e = req.event;
  if (!['draft', 'changes_requested', 'rejected'].includes(e.status)) return res.status(409).json({ error: 'This event was already submitted.' });
  checkReady(e);
  E.setStatus(e, 'pending', 'submitted', req.user);
  notifyRole('admin', `Event to approve: ${e.title}`, `${req.user.name}${e.company_name ? ` (${e.company_name})` : ''} sent ${e.is_external ? 'an external event' : 'an event'} for approval.`, `#/events/manage/${e.id}`);
  log(req, 'submit', e, `Submitted event "${e.title}" for approval`);
  return res.json({ message: 'Sent to the admin for approval.' });
});
router.post('/:id(\\d+)/withdraw', need('edit'), (req, res) => {
  const e = req.event;
  if (e.status !== 'pending') return res.status(409).json({ error: 'This event is not waiting for review.' });
  if (e.created_by !== req.user.id && req.user.role !== 'admin') return res.status(403).json({ error: 'Only the person who created this event can withdraw it.' });
  E.setStatus(e, 'draft', 'withdrawn', req.user);
  return res.json({ message: 'Withdrawn. You can edit the event again.' });
});
router.post('/:id(\\d+)/review', adminOnly, need('edit'), checkBody({ text: ['note'], choices: { decision: ['approve', 'changes', 'reject'] } }), (req, res) => {
  const e = req.event;
  const { decision } = req.body;
  if (!decision) return res.status(400).json({ error: 'Choose a decision.' });
  if (e.status !== 'pending') return res.status(409).json({ error: 'This event is not waiting for review.' });
  const note = decision === 'approve' ? cleanText(req.body.note, 'The note', 1000).value || '' : required(req.body.note, 'The note', 1000, 5);
  let message = 'Decision saved.';
  db.transaction(() => {
    if (decision === 'approve') checkReady(e);
    const [status, action] = { approve: ['approved', 'approved'], changes: ['changes_requested', 'changes_requested'], reject: ['rejected', 'rejected'] }[decision];
    E.setStatus(e, status, action, req.user, note);
    db.prepare('UPDATE events SET review_note = ? WHERE id = ?').run(note, e.id);
    db.prepare("UPDATE external_event_submissions SET reviewed_by = ?, reviewed_at = datetime('now') WHERE event_id = ?").run(req.user.id, e.id);
    if (decision === 'approve') message = req.body.publish === true ? `Approved. ${told(publish(E.getEvent(e.id), req.user, req.body.notify !== false))}` : 'Approved. The organiser can publish it.';
    if (e.created_by !== req.user.id) {
      const [title, body] = { approve: ['Approved', req.body.publish === true ? 'It is published and students can see it.' : 'You can publish it now.'], changes: ['Changes requested', 'Change what the note asks for and send it again.'], reject: ['Not approved', 'Read the note for the reason.'] }[decision];
      notify(e.created_by, `${title}: ${e.title}`, `${body}${note ? ` Note: ${note}` : ''}`, `#/events/manage/${e.id}`);
    }
  })();
  log(req, decision, e, `Reviewed event "${e.title}": ${decision}`, { note });
  return res.json({ message });
});
router.post('/:id(\\d+)/publish', need('edit'), (req, res) => {
  const e = req.event;
  const direct = req.user.role === 'admin' && ['draft', 'changes_requested', 'rejected'].includes(e.status);
  if (direct && e.is_external) return res.status(409).json({ error: 'External events must be reviewed first. Submit it, then approve it.' });
  if (e.status !== 'approved' && !direct) return res.status(409).json({ error: e.status === 'published' ? 'This event is already published.' : 'An admin has to approve this event before it can be published.' });
  const n = db.transaction(() => publish(e, req.user, req.body?.notify !== false))();
  log(req, 'publish', e, `Published event "${e.title}"`);
  return res.json({ message: told(n) });
});
router.post('/:id(\\d+)/cancel', need('edit'), checkBody({ text: ['reason'] }), (req, res) => {
  const e = req.event;
  if (!['approved', 'published'].includes(e.status)) return res.status(409).json({ error: 'Only an approved or published event can be cancelled.' });
  const reason = required(req.body.reason, 'The reason', 500, 5);
  const n = db.transaction(() => {
    E.setStatus(e, 'cancelled', 'cancelled', req.user, reason);
    db.prepare('UPDATE events SET review_note = ? WHERE id = ?').run(reason, e.id);
    return E.broadcast(e, E.participants(e.id, ['registered', 'waitlisted']), { kind: 'cancelled', title: `Cancelled: ${e.title}`, body: `Reason: ${reason}`, sentBy: req.user.id });
  })();
  log(req, 'cancel', e, `Cancelled event "${e.title}"`, { reason });
  return res.json({ message: n ? `Cancelled. ${n} student${n === 1 ? ' was' : 's were'} told.` : 'Cancelled.' });
});

/* ------------------------------------------------- people running the event */
router.put('/:id(\\d+)/coordinators', adminOnly, need('edit'), (req, res) => {
  const ids = Array.isArray(req.body?.user_ids) ? [...new Set(req.body.user_ids.map(Number))] : null;
  if (!ids || ids.length > 20) return res.status(400).json({ error: 'Choose up to 20 coordinators.' });
  const active = db.prepare("SELECT 1 FROM users u JOIN officers o ON o.user_id = u.id WHERE u.id = ? AND u.status = 'active' AND o.is_active = 1");
  if (ids.some(u => !Number.isInteger(u) || !active.get(u))) return res.status(400).json({ error: 'Coordinators must be active officers.' });
  const old = db.prepare('SELECT user_id AS id FROM event_coordinators WHERE event_id = ?').all(req.event.id).map(r => r.id);
  db.transaction(() => {
    db.prepare('DELETE FROM event_coordinators WHERE event_id = ?').run(req.event.id);
    for (const u of ids) {
      db.prepare('INSERT INTO event_coordinators (event_id, user_id, assigned_by) VALUES (?, ?, ?)').run(req.event.id, u, req.user.id);
      if (!old.includes(u)) notify(u, `You coordinate: ${req.event.title}`, `You can manage registrations and attendance. It starts on ${E.readable(req.event.starts_at)}.`, `#/events/manage/${req.event.id}`);
    }
  })();
  log(req, 'assign', req.event, `Set ${ids.length} coordinator(s) for "${req.event.title}"`);
  return res.json({ message: 'Coordinators saved.' });
});

router.post('/:id(\\d+)/speakers', need('operate'), checkBody({ text: ['name', 'title', 'organisation', 'bio'], numbers: ['user_id'] }), (req, res) => {
  const e = req.event;
  if (['cancelled', 'completed'].includes(e.status)) return res.status(409).json({ error: 'Speakers can no longer be changed.' });
  if (db.prepare('SELECT COUNT(*) n FROM event_speakers WHERE event_id = ?').get(e.id).n >= 30) return res.status(409).json({ error: 'An event can have at most 30 speakers.' });
  let who = { user_id: null, name: '', organisation: '' };
  if (req.body.user_id) {
    if (req.user.role === 'recruiter') return res.status(403).json({ error: 'Add your speakers by name.' });
    const r = db.prepare("SELECT u.id, u.name, c.name AS company FROM users u JOIN companies c ON c.owner_id = u.id WHERE u.id = ? AND u.role = 'recruiter' AND u.status = 'active'").get(Number(req.body.user_id));
    if (!r) return res.status(400).json({ error: 'Choose an expert from the list.' });
    if (db.prepare('SELECT 1 FROM event_speakers WHERE event_id = ? AND user_id = ?').get(e.id, r.id)) return res.status(409).json({ error: 'This expert was already invited.' });
    who = { user_id: r.id, name: r.name, organisation: r.company };
  } else {
    const n = cleanName(req.body.name, 'Speaker name');
    if (n.error) return res.status(400).json({ error: n.error });
    who.name = n.value;
    who.organisation = cleanText(req.body.organisation, 'Organisation', 150).value ?? E.refuse(400, 'Organisation must be 150 characters or fewer.');
  }
  const title = cleanText(req.body.title, 'Job title', 100);
  const bio = cleanText(req.body.bio, 'About the speaker', 800);
  if (title.error || bio.error) return res.status(400).json({ error: title.error || bio.error });
  // Someone with an account answers for themselves; for anyone else staff record the answer.
  const status = who.user_id ? 'invited' : req.body.confirmed === true ? 'confirmed' : 'invited';
  db.prepare('INSERT INTO event_speakers (event_id, user_id, name, title, organisation, bio, status, invited_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(e.id, who.user_id, who.name, title.value, who.organisation, bio.value, status, req.user.id);
  if (who.user_id) notify(who.user_id, `Invitation to speak: ${e.title}`, `${req.user.name} invites you to speak on ${E.readable(e.starts_at)}. Accept or decline in the Events Center.`, '#/events');
  return res.status(201).json({ message: who.user_id ? 'Invitation sent.' : 'Speaker added.' });
});
router.patch('/:id(\\d+)/speakers/:sid', need('operate'), checkBody({ choices: { status: ['invited', 'confirmed', 'declined'] } }), (req, res) => {
  const p = db.prepare('SELECT * FROM event_speakers WHERE id = ? AND event_id = ?').get(id(req.params.sid), req.event.id);
  if (!p) return res.status(404).json({ error: 'Speaker not found.' });
  if (p.user_id) return res.status(409).json({ error: 'This person answers the invitation from their own account.' });
  if (!req.body.status) return res.status(400).json({ error: 'Choose a status.' });
  db.prepare('UPDATE event_speakers SET status = ? WHERE id = ?').run(req.body.status, p.id);
  return res.json({ message: 'Speaker updated.' });
});
router.delete('/:id(\\d+)/speakers/:sid', need('operate'), (req, res) => {
  const p = db.prepare('SELECT * FROM event_speakers WHERE id = ? AND event_id = ?').get(id(req.params.sid), req.event.id);
  if (!p) return res.status(404).json({ error: 'Speaker not found.' });
  db.prepare('DELETE FROM event_speakers WHERE id = ?').run(p.id);
  if (p.user_id && p.status !== 'declined' && !['cancelled', 'completed'].includes(req.event.status)) notify(p.user_id, `Invitation withdrawn: ${req.event.title}`, 'The organiser removed you from the list of speakers.', '#/events');
  return res.json({ message: 'Speaker removed.' });
});

/* --------------------------------------------------------------- materials */
router.post('/:id(\\d+)/resources', need('operate'), upload(eventResourceUpload, 20), (req, res) => {
  const drop = (status, error) => { if (req.file) F.deleteMaterial(req.file.filename); return res.status(status).json({ error }); };
  const body = req.body || {};
  if (req.event.status === 'cancelled') return drop(409, 'This event was cancelled.');
  if (db.prepare('SELECT COUNT(*) n FROM event_resources WHERE event_id = ?').get(req.event.id).n >= 40) return drop(409, 'An event can have at most 40 materials.');
  const title = cleanText(body.title, 'Title', 150);
  const link = cleanUrl(body.url, 'Link', 500);
  if (title.error || link.error) return drop(400, title.error || link.error);
  if (!title.value) return drop(400, 'Give the material a title.');
  if (!req.file === !link.value) return drop(400, 'Choose a file or enter a link.');
  const audience = body.audience || 'registered';
  if (!['everyone', 'registered', 'attended'].includes(audience)) return drop(400, 'Choose who can open it.');
  const f = req.file;
  db.prepare('INSERT INTO event_resources (event_id, title, kind, url, file_name, original_name, file_size, audience, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(req.event.id, title.value, f ? 'file' : 'link', link.value, f?.filename || null, f ? f.originalname.slice(-150) : null, f?.size || null, audience, req.user.id);
  return res.status(201).json({ message: 'Material added.' });
});
router.delete('/:id(\\d+)/resources/:rid', need('operate'), (req, res) => {
  const r = db.prepare('SELECT * FROM event_resources WHERE id = ? AND event_id = ?').get(id(req.params.rid), req.event.id);
  if (!r) return res.status(404).json({ error: 'Material not found.' });
  db.prepare('DELETE FROM event_resources WHERE id = ?').run(r.id);
  F.deleteMaterial(r.file_name);
  return res.json({ message: 'Material removed.' });
});

/* ----------------------------------------------------------- registrations */
const ALL = ['registered', 'waitlisted', 'cancelled', 'removed'];
router.get('/:id(\\d+)/registrations', need('operate'), (req, res) => res.json({ registrations: participantRows(req, req.event, ALL) }));
router.post('/:id(\\d+)/registrations/:rid', need('operate'), checkBody({ choices: { action: ['confirm', 'remove'] } }), (req, res) => {
  if (!req.body.action) return res.status(400).json({ error: 'Choose what to do.' });
  const reg = registrationOf(req.event, req.params.rid);
  const message = E.changeRegistration(req.event, reg, req.body.action);
  E.recomputeCompletion(req.event.id);
  log(req, `registration_${req.body.action}`, req.event, `${req.body.action === 'remove' ? 'Removed' : 'Confirmed'} a registration for "${req.event.title}"`, { registration_id: reg.id });
  return res.json({ message });
});
const fileName = (e, ext) => `event-${e.id}-${e.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}.${ext}`;
router.get('/:id(\\d+)/registrations.csv', need('operate'), (req, res) => {
  const total = E.sessionsOf(req.event.id).length;
  const recruiter = req.user.role === 'recruiter';
  const head = recruiter ? ['Name', 'Department', 'Programme', 'Batch', 'Status', 'Sessions attended', 'Completed'] : ['Name', 'Roll no', 'Department', 'Programme', 'Batch', 'Email', 'Status', 'Registered at (UTC)', 'Sessions attended', 'Completed'];
  sendCsv(res, fileName(req.event, 'csv'), head, participantRows(req, req.event, ALL).map(r => {
    const end = [`${r.present} of ${total}`, r.completed ? 'Yes' : 'No'];
    return recruiter ? [r.name, r.department, r.programme, r.batch_year, r.status, ...end] : [r.name, r.roll_no, r.department, r.programme, r.batch_year, r.email, r.status, r.registered_at, ...end];
  }));
  log(req, 'export', req.event, `Exported registrations of "${req.event.title}"`);
});

/* -------------------------------------------------------------- attendance */
router.get('/:id(\\d+)/sessions/:sid/code', need('operate'), (req, res) => {
  const s = sessionOf(req.event, req.params.sid);
  const w = E.checkinWindow(s);
  const present = db.prepare("SELECT COUNT(*) n FROM event_attendance WHERE session_id = ? AND status = 'present'").get(s.id).n;
  const base = { session: { id: s.id, title: s.title, starts_at: s.starts_at, ends_at: s.ends_at }, event: { id: req.event.id, title: req.event.title }, window: w, present, registered: req.event.registered };
  res.setHeader('Cache-Control', 'no-store');
  if (req.event.status === 'cancelled' || !['published', 'completed'].includes(req.event.status) || !w.open) return res.json({ ...base, open: false });
  const c = E.currentCode(s);
  const url = `${PUBLIC_BASE_URL || `${req.protocol}://${req.get('host')}`}/#/events/checkin/${c.token}`;
  return res.json({ ...base, open: true, code: c.code, expires_in: c.expires_in, qr: toSvg(url, { title: 'Check-in code' }) });
});
router.post('/:id(\\d+)/sessions/:sid/reset', need('operate'), (req, res) => {
  const s = sessionOf(req.event, req.params.sid);
  db.prepare('UPDATE event_sessions SET qr_secret = ? WHERE id = ?').run(E.newSecret(), s.id);
  log(req, 'reset_code', req.event, `Replaced the check-in code of "${s.title}"`);
  res.json({ message: 'New code made. The old one no longer works.' });
});
router.get('/:id(\\d+)/attendance', need('operate'), (req, res) => {
  const people = participantRows(req, req.event);
  const marks = db.prepare('SELECT a.registration_id, a.session_id, a.status, a.method, a.checked_in_at FROM event_attendance a JOIN event_sessions s ON s.id = a.session_id WHERE s.event_id = ?').all(req.event.id);
  const by = new Map(people.map(p => [p.id, {}]));
  for (const m of marks) if (by.has(m.registration_id)) by.get(m.registration_id)[m.session_id] = { status: m.status, method: m.method, at: m.checked_in_at };
  const sessions = E.sessionsOf(req.event.id);
  res.json({ sessions: sessions.map(s => ({ ...s, checkin: E.checkinWindow(s) })), needed: E.needed(sessions.length, req.event.min_attendance_pct), people: people.map(p => ({ ...p, marks: by.get(p.id) })) });
});
router.put('/:id(\\d+)/sessions/:sid/attendance', need('operate'), checkBody({ numbers: ['registration_id'], text: ['reason'], choices: { status: ['present', 'absent'] } }), (req, res) => {
  if (!req.body.status) return res.status(400).json({ error: 'Choose present or absent.' });
  const reason = cleanText(req.body.reason, 'The reason', 300);
  if (reason.error) return res.status(400).json({ error: reason.error });
  const changed = E.markAttendance(req.event, sessionOf(req.event, req.params.sid), registrationOf(req.event, req.body.registration_id), req.body.status, req.user, reason.value);
  return res.json({ changed, message: changed ? 'Attendance saved.' : 'Nothing changed.' });
});
router.get('/:id(\\d+)/attendance/log', need('operate'), (req, res) => {
  const names = new Map(participantRows(req, req.event, ALL).map(p => [p.id, p.name]));
  const regs = new Map(db.prepare('SELECT id, student_id FROM event_registrations WHERE event_id = ?').all(req.event.id).map(r => [r.student_id, r.id]));
  const rows = db.prepare('SELECT l.*, s.title AS session, u.name AS actor FROM event_attendance_log l LEFT JOIN event_sessions s ON s.id = l.session_id LEFT JOIN users u ON u.id = l.actor_id WHERE l.event_id = ? ORDER BY l.id DESC LIMIT 300').all(req.event.id);
  res.json({ log: rows.map(l => ({ id: l.id, at: l.created_at, session: l.session || 'Removed session', student: names.get(regs.get(l.student_id)) || 'Former participant', by: l.actor_id === l.student_id ? 'Self check-in' : l.actor || 'Former user', method: l.method, from: l.from_status, to: l.to_status, reason: l.reason })) });
});

/* ------------------------------------------------------ messages, feedback */
const messageLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 15, standardHeaders: true, legacyHeaders: false, keyGenerator: (req) => `event-message:${req.user.id}`, message: { error: 'You have sent many messages this hour. Try again later.' } });
router.post('/:id(\\d+)/messages', need('operate'), messageLimiter, checkBody({ text: ['title', 'body'], choices: { audience: ['registered', 'waitlisted', 'attended'] } }), (req, res) => {
  const e = req.event;
  if (!['published', 'completed'].includes(e.status)) return res.status(409).json({ error: 'Messages can be sent once the event is published.' });
  const title = required(req.body.title, 'The title', 120, 3);
  const body = required(req.body.body, 'The message', 1000, 5);
  const ids = req.body.audience === 'attended'
    ? db.prepare("SELECT DISTINCT r.student_id AS id FROM event_registrations r JOIN event_attendance a ON a.registration_id = r.id AND a.status = 'present' WHERE r.event_id = ? AND r.status = 'registered'").all(e.id).map(r => r.id)
    : E.participants(e.id, [req.body.audience || 'registered']);
  if (!ids.length) return res.status(409).json({ error: 'There is nobody in this group yet.' });
  E.broadcast(e, ids, { kind: 'message', title: `${e.title}: ${title}`, body, sentBy: req.user.id });
  log(req, 'message', e, `Messaged ${ids.length} participant(s) of "${e.title}"`);
  return res.status(201).json({ message: `Sent to ${ids.length} student${ids.length === 1 ? '' : 's'}.` });
});
function feedbackReport(e) {
  const one = (v) => (v === null ? null : Math.round(v * 10) / 10);
  const s = db.prepare('SELECT COUNT(*) AS responses, AVG(rating) AS rating, AVG(content) AS content, AVG(speaker) AS speaker, AVG(organisation) AS organisation, AVG(recommend) * 100 AS recommend FROM event_feedback WHERE event_id = ?').get(e.id);
  const attended = db.prepare("SELECT COUNT(DISTINCT a.registration_id) n FROM event_attendance a JOIN event_registrations r ON r.id = a.registration_id WHERE r.event_id = ? AND r.status = 'registered' AND a.status = 'present'").get(e.id).n;
  return {
    responses: s.responses, attended, rating: one(s.rating), content: one(s.content), speaker: one(s.speaker), organisation: one(s.organisation), recommend_pct: s.recommend === null ? null : Math.round(s.recommend),
    spread: [5, 4, 3, 2, 1].map(n => ({ rating: n, count: db.prepare('SELECT COUNT(*) n FROM event_feedback WHERE event_id = ? AND rating = ?').get(e.id, n).n })),
    comments: db.prepare("SELECT rating, comment, substr(updated_at, 1, 10) AS on_date FROM event_feedback WHERE event_id = ? AND comment != '' ORDER BY id DESC LIMIT 200").all(e.id)
  };
}
router.get('/:id(\\d+)/feedback', need('operate'), (req, res) => res.json(feedbackReport(req.event)));

/* ------------------------------------------------ certificates of one event */
const staffOnly = requireRole('admin', 'officer');
router.get('/:id(\\d+)/certificates', staffOnly, need('issue', 'operate'), (req, res) => {
  const total = E.sessionsOf(req.event.id).length;
  res.json({ total_sessions: total, needed: E.needed(total, req.event.min_attendance_pct), signatory_name: req.event.signatory_name, signatory_title: req.event.signatory_title, enabled: !!req.event.certificate_enabled, status: req.event.status, rows: C.certificateRows(req.event.id) });
});
router.post('/:id(\\d+)/certificates', staffOnly, need('issue'), checkBody({ text: ['signatory_name', 'signatory_title'] }), (req, res) => {
  const { student_ids: ids } = req.body;
  if (ids !== undefined && (!Array.isArray(ids) || !ids.length || ids.some(x => !Number.isInteger(x)))) return res.status(400).json({ error: 'Choose the students to issue to.' });
  const name = cleanText(req.body.signatory_name, 'Signatory name', 100);
  const title = cleanText(req.body.signatory_title, 'Signatory title', 100);
  if (name.error || title.error) return res.status(400).json({ error: name.error || title.error });
  const n = C.issue(req.event, req.user, ids || null, { name: name.value, title: title.value });
  log(req, 'issue_certificates', req.event, `Issued ${n} certificate(s) for "${req.event.title}"`);
  return res.status(201).json({ issued: n, message: `${n} certificate${n === 1 ? '' : 's'} issued.` });
});

/* --------------------------------------------------------- report of an event */
router.get('/:id(\\d+)/report.pdf', need('operate'), (req, res) => {
  const e = req.event;
  const people = participantRows(req, e);
  const sessions = E.sessionsOf(e.id);
  const fb = feedbackReport(e);
  const pdf = startPdf(e.title, `${e.category_name}  |  ${E.readable(e.starts_at)} to ${E.readable(e.ends_at)}`);
  pdf.addSectionTitle('Summary', PDF_BLUE);
  pdf.addTable(['Measure', 'Value'], [
    ['Status', e.status], ['Place', e.venue || (e.mode === 'online' ? 'Online' : '-')], ['Host', e.company_name || e.organiser || COLLEGE.name], ['Registered', e.registered], ['On the waiting list', e.waitlisted],
    ['Attended at least one session', fb.attended], ['Met the attendance requirement', people.filter(p => p.completed).length],
    ['Certificates issued', db.prepare("SELECT COUNT(*) n FROM event_certificates WHERE event_id = ? AND status = 'issued'").get(e.id).n],
    ['Average rating', fb.rating ? `${fb.rating} of 5 from ${fb.responses} answers` : 'No feedback yet']
  ], [220, 287]);
  pdf.addSectionTitle('Participants', PDF_BLUE);
  if (people.length) pdf.addTable(['Name', 'Roll no', 'Department', 'Sessions', 'Completed'], people.map(p => [p.name, p.roll_no || '-', p.department || '-', `${p.present} of ${sessions.length}`, p.completed ? 'Yes' : 'No']), [160, 90, 137, 60, 60]);
  else pdf.addParagraph('Nobody registered.');
  sendPdf(res, fileName(e, 'pdf'), pdf);
  log(req, 'export', e, `Exported the report of "${e.title}"`);
});

/* An EventError carries its own message; anything else goes to the portal's handler. */
router.use((err, _req, res, next) => (err instanceof E.EventError ? res.status(err.status).json({ error: err.message, ...err.extra }) : next(err)));

module.exports = router;
