'use strict';
/* ==========================================================================
   Career Development & Events Center: students, and the public certificate
   check. Staff and recruiters use routes/eventsManage.js.
   ========================================================================== */
const express = require('express');
const rateLimit = require('express-rate-limit');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { COLLEGE } = require('../config');
const { cleanText, checkBody } = require('../utils/validate');
const { sendCalendar } = require('../utils/calendar');
const { hasPermission } = require('../utils/activity');
const E = require('../utils/events');
const C = require('../utils/eventCertificate');
const { bannerUrl, materialPath } = require('../utils/eventFiles');
const { recommendEvents } = require('../utils/eventRecommend');

const router = express.Router();
const id = (v) => (/^\d{1,12}$/.test(String(v)) ? Number(v) : 0);
const PAGE = 12;
const { readPageOr, slicePage } = require('../utils/paginate');

/* ---------------------------------------------- public certificate check */
router.get('/verify/:code', rateLimit({
  windowMs: 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false, keyGenerator: (req) => `event-verify:${req.ip}`,
  message: { error: 'Too many verification requests. Wait a minute and try again.' }
}), (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  const c = C.findCertificate(req.params.code);
  if (!c) return res.status(404).json({ valid: false, error: 'No certificate has this ID. Check the ID and try again.' });
  C.recordCheck(c, 'public');
  // Only what is printed on the certificate.
  return res.json({
    valid: c.status === 'issued',
    certificate: {
      kind: 'event', certificate_code: c.certificate_code, status: c.status, student_name: c.student_name, event_title: c.event_title,
      category: c.category_name, hours: c.hours, starts_on: c.starts_on, ends_on: c.ends_on, issue_date: c.issue_date, host_name: c.host_name,
      signatory_name: c.signatory_name, signatory_title: c.signatory_title, revoked_at: c.status === 'revoked' ? c.revoked_at : null,
      issuer: `${COLLEGE.name}, ${COLLEGE.place.split(',')[0]}`, programme: 'Career Development & Events Center'
    }
  });
});

router.use(requireAuth);
router.use((_req, _res, next) => { E.closeFinished(); next(); });
const student = requireRole('student');

/* ---------------------------------------------------- shapes for students */
/** The parts of an event anyone who can see it may read. The meeting link is never among them. */
function card(e, user) {
  const reg = user ? E.getRegistration(e.id, user.id) : null;
  return {
    id: e.id, title: e.title, summary: e.summary, category: { name: e.category_name, slug: e.category_slug, track: e.track, icon: e.category_icon },
    mode: e.mode, venue: e.venue, starts_at: e.starts_at, ends_at: e.ends_at, reg_deadline: e.reg_deadline, status: e.status, banner_url: bannerUrl(e.banner_file),
    capacity: e.capacity, registered: e.registered, waitlisted: e.waitlisted, company: e.company_name ? { name: e.company_name, logo_url: e.company_logo } : null,
    external: e.is_external ? { type: E.EXTERNAL_TYPES[e.external_type], organiser: e.organiser, source_url: e.source_url, registration_url: e.registration_mode === 'external' ? e.registration_url || e.source_url : null } : null,
    skills: E.skillsOf(e.id), registration: E.registrationState(e),
    my_status: ['registered', 'waitlisted', 'removed'].includes(reg?.status) ? reg.status : null
  };
}
const studentRow = (userId) => db.prepare('SELECT * FROM students WHERE user_id = ?').get(userId);
const categories = () => db.prepare(`
  SELECT c.id, c.slug, c.name, c.track, c.icon, c.description,
    (SELECT COUNT(*) FROM events e WHERE e.category_id = c.id AND e.status = 'published' AND e.ends_at > ?) AS upcoming
  FROM event_categories c WHERE c.is_active = 1 ORDER BY c.sort_order, c.id`).all(E.local());
const myEvents = (userId, where, params = []) => db.prepare(`${E.EVENT_SQL} JOIN event_registrations mr ON mr.event_id = e.id AND mr.student_id = ? WHERE ${where}`).all(userId, ...params);

/* ------------------------------------------------------------- discovery */
router.get('/overview', student, (req, res) => {
  const now = E.local();
  const next = myEvents(req.user.id, "mr.status IN ('registered','waitlisted') AND e.status = 'published' AND e.ends_at > ? ORDER BY e.starts_at LIMIT 4", [now]);
  const soon = db.prepare(`${E.EVENT_SQL} WHERE e.status = 'published' AND e.ends_at > ? ORDER BY e.starts_at LIMIT 6`).all(now);
  const rec = recommendEvents(req.user.id, 6);
  res.json({
    categories: categories(), next: next.map(e => card(e, req.user)), soon: soon.map(e => card(e, req.user)),
    recommended: rec.items.map(x => ({ ...card(x.event, req.user), match: x.match })), rules: rec.rules, based_on: rec.based_on,
    activity: activityCounts(req.user.id)
  });
});

router.get('/', student, (req, res) => {
  const q = cleanText(req.query.q, 'Search', 100).value || '';
  const past = req.query.when === 'past';
  const where = [past ? "e.status = 'completed'" : "e.status = 'published' AND e.ends_at > ?"];
  const params = past ? [] : [E.local()];
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
    where.push(`(e.title LIKE ? ESCAPE '\\' OR e.summary LIKE ? ESCAPE '\\' OR co.name LIKE ? ESCAPE '\\' OR x.organiser LIKE ? ESCAPE '\\' OR EXISTS (SELECT 1 FROM event_skills k WHERE k.event_id = e.id AND k.skill LIKE ? ESCAPE '\\'))`);
    params.push(like, like, like, like, like);
  }
  if (req.query.category) { where.push('c.slug = ?'); params.push(String(req.query.category)); }
  if (['campus', 'online', 'hybrid'].includes(req.query.mode)) { where.push('e.mode = ?'); params.push(req.query.mode); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(req.query.from || '')) { where.push('e.ends_at >= ?'); params.push(req.query.from); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(req.query.to || '')) { where.push('e.starts_at <= ?'); params.push(`${req.query.to}T23:59`); }
  const order = { popular: 'registered DESC, e.starts_at', newest: 'e.published_at DESC, e.id DESC' }[req.query.sort] || (past ? 'e.starts_at DESC' : 'e.starts_at');
  let rows = db.prepare(`${E.EVENT_SQL} WHERE ${where.join(' AND ')} ORDER BY ${order}`).all(...params);
  if (req.query.eligible === 'true') { const s = studentRow(req.user.id); rows = rows.filter(e => E.eligibility(e, s).eligible); }
  const { rows: shown, info } = slicePage(readPageOr({ page: req.query.page, page_size: req.query.page_size }, {}, PAGE), rows);
  res.json({ events: shown.map(e => card(e, req.user)), total: info.total, page: info.page, pages: info.pages, paging: info, categories: categories() });
});

/* ------------------------------------------------------------- my pages */
function activityCounts(userId) {
  const attended = db.prepare(`
    SELECT c.track, COUNT(*) AS n, SUM(r.completed_at IS NOT NULL AND e.status = 'completed') AS completed
    FROM event_registrations r JOIN events e ON e.id = r.event_id JOIN event_categories c ON c.id = e.category_id
    WHERE r.student_id = ? AND r.status = 'registered' AND EXISTS (SELECT 1 FROM event_attendance a WHERE a.registration_id = r.id AND a.status = 'present') GROUP BY c.track`).all(userId);
  const of = (track, key) => attended.filter(a => a.track === track).reduce((n, a) => n + a[key], 0);
  return {
    attended: attended.reduce((n, a) => n + a.n, 0), workshops: of('workshop', 'completed'), competitions: of('competition', 'n'),
    certificates: db.prepare("SELECT COUNT(*) n FROM event_certificates WHERE student_id = ? AND status = 'issued'").get(userId).n,
    skills: E.verifiedSkills(userId).length,
    upcoming: db.prepare("SELECT COUNT(*) n FROM event_registrations r JOIN events e ON e.id = r.event_id WHERE r.student_id = ? AND r.status IN ('registered','waitlisted') AND e.status = 'published' AND e.ends_at > ?").get(userId, E.local()).n
  };
}

/** Published targets, so the progress figure can be checked by anyone. */
const GOALS = [
  ['attended', 'Attend events', 5], ['workshops', 'Complete workshops', 3], ['competitions', 'Take part in a competition', 1],
  ['certificates', 'Earn certificates', 3], ['skills', 'Verify skills', 5]
];

const attendanceOf = (registrationId) => db.prepare("SELECT COUNT(*) n FROM event_attendance WHERE registration_id = ? AND status = 'present'").get(registrationId).n;
function myRow(e, user) {
  const reg = E.getRegistration(e.id, user.id);
  const sessions = E.sessionsOf(e.id);
  return {
    ...card(e, user), my_status: reg.status, registered_at: reg.created_at, position: E.queuePosition(reg),
    sessions: sessions.length, present: attendanceOf(reg.id), needed: E.needed(sessions.length, e.min_attendance_pct), completed: !!reg.completed_at && e.status === 'completed',
    certificate_code: db.prepare("SELECT certificate_code FROM event_certificates WHERE event_id = ? AND student_id = ? AND status = 'issued'").get(e.id, user.id)?.certificate_code || null,
    feedback_given: !!db.prepare('SELECT 1 FROM event_feedback WHERE event_id = ? AND student_id = ?').get(e.id, user.id)
  };
}

router.get('/me/registrations', student, (req, res) => {
  const rows = myEvents(req.user.id, "e.status IN ('published','completed','cancelled') ORDER BY e.starts_at DESC").map(e => myRow(e, req.user));
  const live = (r) => r.status === 'published' && ['registered', 'waitlisted'].includes(r.my_status);
  res.json({ upcoming: rows.filter(live).reverse(), past: rows.filter(r => !live(r)) });
});

router.get('/me/activities', student, (req, res) => {
  const counts = activityCounts(req.user.id);
  const goals = GOALS.map(([key, label, target]) => ({ key, label, target, value: counts[key], pct: Math.min(100, Math.round((counts[key] / target) * 100)) }));
  const s = studentRow(req.user.id);
  const verified = E.verifiedSkills(req.user.id);
  const history = myEvents(req.user.id, "mr.status = 'registered' AND e.status = 'completed' ORDER BY e.starts_at DESC").map(e => myRow(e, req.user));
  const upcoming = myEvents(req.user.id, "mr.status IN ('registered','waitlisted') AND e.status = 'published' ORDER BY e.starts_at").map(e => myRow(e, req.user));
  res.json({
    counts, goals, progress: Math.round(goals.reduce((n, g) => n + g.pct, 0) / goals.length), history, upcoming, verified_skills: verified,
    self_reported: String(s?.skills || '').split(/[,;\n]+/).map(x => x.trim()).filter(Boolean),
    goal_settings: { target_role: s?.target_role || '', interests: s?.interests || '' },
    roles: db.prepare("SELECT DISTINCT role_track FROM career_roadmaps WHERE status = 'published' AND is_visible = 1 ORDER BY role_track").all().map(r => r.role_track)
  });
});

router.put('/me/goals', student, checkBody({ text: ['target_role', 'interests'] }), (req, res) => {
  const role = cleanText(req.body.target_role, 'Target job', 100);
  const interests = cleanText(req.body.interests, 'Interests', 1000);
  if (role.error || interests.error) return res.status(400).json({ error: role.error || interests.error });
  db.prepare("UPDATE students SET target_role = ?, interests = ?, updated_at = datetime('now') WHERE user_id = ?").run(role.value, interests.value, req.user.id);
  return res.json({ message: 'Career goals saved. Your recommendations now use them.' });
});

router.get('/me/certificates', student, (req, res) => {
  const certificates = db.prepare('SELECT certificate_code, event_id, event_title, category_name, starts_on, ends_on, hours, issue_date, status, revoke_reason FROM event_certificates WHERE student_id = ? ORDER BY issue_date DESC, id DESC').all(req.user.id);
  const waiting = myEvents(req.user.id, "mr.completed_at IS NOT NULL AND mr.status = 'registered' AND e.status = 'completed' AND e.certificate_enabled = 1 AND NOT EXISTS (SELECT 1 FROM event_certificates x WHERE x.event_id = e.id AND x.student_id = mr.student_id) ORDER BY e.ends_at DESC")
    .map(e => ({ id: e.id, title: e.title, ends_at: e.ends_at }));
  res.json({ certificates, waiting, counts: activityCounts(req.user.id) });
});

/* ------------------------------------------------- certificates: the files */
function certificateFor(req) {
  const c = C.findCertificate(req.params.code);
  const staff = req.user.role === 'admin' || (req.user.role === 'officer' && hasPermission(req.user, 'issue_event_certificates'));
  if (!c || !(staff || (req.user.role === 'student' && c.student_id === req.user.id))) E.refuse(404, 'Certificate not found.');
  return c;
}
router.get('/certificates/:code/pdf', (req, res) => {
  const c = certificateFor(req);
  if (c.status !== 'issued') return res.status(409).json({ error: 'This certificate was revoked and can no longer be downloaded.' });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${c.certificate_code}.pdf"`);
  res.setHeader('Cache-Control', 'no-store');
  return res.send(C.certificatePdf(c, C.verifyUrl(req, c.certificate_code)));
});
router.get('/certificates/:code/preview.svg', (req, res) => {
  const c = certificateFor(req);
  res.setHeader('Content-Type', 'image/svg+xml');
  res.setHeader('Cache-Control', 'no-store');
  res.send(C.certificateSvg(c, C.verifyUrl(req, c.certificate_code)));
});

/* --------------------------------------------------------------- check-in */
const checkinLimiter = rateLimit({
  windowMs: 60 * 1000, max: 12, standardHeaders: true, legacyHeaders: false, keyGenerator: (req) => `checkin:${req.user.id}`,
  message: { error: 'Too many check-in attempts. Wait a minute and try again.' }
});
router.post('/checkin', student, checkinLimiter, checkBody({ text: ['token', 'code'], numbers: ['event_id'] }), (req, res) => {
  const { token, code, event_id: eventId } = req.body || {};
  if (!token && !code) return res.status(400).json({ error: 'Scan the QR code, or type the code on the screen.' });
  const { event, session } = E.checkIn(req.user, { token, code, eventId });
  return res.status(201).json({ message: `You are checked in to ${session.title}.`, event: { id: event.id, title: event.title }, session: { id: session.id, title: session.title } });
});

/* ------------------------------------------------------------ one event */
/** The event as this student may see it, or a 404. Drafts are never revealed. */
function openEvent(req) {
  const e = E.getEvent(id(req.params.id));
  const reg = e && E.getRegistration(e.id, req.user.id);
  if (!e || !(['published', 'completed'].includes(e.status) || (e.status === 'cancelled' && reg))) E.refuse(404, 'Event not found.');
  return { e, reg };
}
const canRead = (audience, reg) => audience === 'everyone' || (reg?.status === 'registered' && (audience === 'registered' || attendanceOf(reg.id) > 0));

router.get('/:id(\\d+)', student, (req, res) => {
  const { e, reg } = openEvent(req);
  const sessions = E.sessionsOf(e.id);
  const mine = reg?.status === 'registered';
  const marks = reg ? new Map(db.prepare('SELECT session_id, status, checked_in_at FROM event_attendance WHERE registration_id = ?').all(reg.id).map(a => [a.session_id, a])) : new Map();
  const fb = db.prepare('SELECT COUNT(*) AS n, AVG(rating) AS avg FROM event_feedback WHERE event_id = ?').get(e.id);
  const { eligible, checks } = E.eligibility(e, studentRow(req.user.id));
  // Another event of theirs at the same hour is a warning, never a block.
  const clash = reg && reg.status !== 'cancelled' ? null : db.prepare(`
    SELECT o.id, o.title FROM event_sessions s JOIN event_registrations r ON r.event_id = s.event_id AND r.student_id = ? AND r.status = 'registered'
    JOIN events o ON o.id = s.event_id AND o.status = 'published' JOIN event_sessions m ON m.event_id = ? AND m.starts_at < s.ends_at AND s.starts_at < m.ends_at WHERE o.id != ? LIMIT 1`).get(req.user.id, e.id, e.id) || null;
  res.json({
    event: {
      ...card(e, req.user), description: e.description, eligibility_note: e.eligibility_note, certificate_enabled: !!e.certificate_enabled, hours: E.hoursOf(sessions),
      min_attendance_pct: e.min_attendance_pct, needed: E.needed(sessions.length, e.min_attendance_pct), review_note: e.status === 'cancelled' ? e.review_note : '',
      meeting_url: mine && e.status === 'published' ? e.meeting_url : '', has_meeting: !!e.meeting_url
    },
    sessions: sessions.map(s => ({ ...s, checkin: E.checkinWindow(s), attendance: marks.get(s.id)?.status || null, checked_in_at: marks.get(s.id)?.checked_in_at || null })),
    speakers: db.prepare("SELECT name, title, organisation, bio FROM event_speakers WHERE event_id = ? AND status = 'confirmed' ORDER BY id").all(e.id),
    resources: db.prepare('SELECT id, title, kind, url, original_name, file_size, audience FROM event_resources WHERE event_id = ? ORDER BY id').all(e.id)
      .map(r => (canRead(r.audience, reg) ? r : { id: r.id, title: r.title, kind: r.kind, audience: r.audience, locked: true })),
    eligibility: { eligible, checks }, clash,
    registration: reg ? { ...myRow(e, req.user), share_profile: !!reg.share_profile } : null,
    feedback: {
      count: fb.n, average: fb.avg ? Math.round(fb.avg * 10) / 10 : null,
      // Comments stay hidden until there are enough that nobody can tell who wrote one.
      comments: fb.n >= 3 ? db.prepare("SELECT rating, comment FROM event_feedback WHERE event_id = ? AND comment != '' ORDER BY id DESC LIMIT 6").all(e.id) : [],
      mine: db.prepare('SELECT rating, content, speaker, organisation, recommend, comment FROM event_feedback WHERE event_id = ? AND student_id = ?').get(e.id, req.user.id) || null,
      open: e.status === 'completed' && !!reg && attendanceOf(reg.id) > 0
    }
  });
});

router.post('/:id(\\d+)/register', student, (req, res) => {
  const status = E.register(id(req.params.id), req.user, req.body?.share_profile === true);
  res.status(201).json({ status, message: status === 'registered' ? 'You are registered.' : 'You are on the waiting list. You get a place automatically if one opens.' });
});
router.delete('/:id(\\d+)/register', student, (req, res) => {
  E.cancelRegistration(id(req.params.id), req.user);
  res.json({ message: 'Your registration is cancelled.' });
});

router.put('/:id(\\d+)/feedback', student, checkBody({ text: ['comment'], numbers: ['rating', 'content', 'speaker', 'organisation'] }), (req, res) => {
  const { e, reg } = openEvent(req);
  if (e.status !== 'completed') return res.status(409).json({ error: 'Feedback opens when the event has finished.' });
  if (!reg || !attendanceOf(reg.id)) return res.status(403).json({ error: 'Only students who attended can give feedback.' });
  const score = (key, required) => {
    const v = req.body[key];
    if (!required && (v === undefined || v === null || v === '')) return null;
    return Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 5 ? Number(v) : undefined;
  };
  const marks = ['rating', 'content', 'speaker', 'organisation'].map((k, i) => score(k, i === 0));
  if (marks.includes(undefined)) return res.status(400).json({ error: 'Ratings must be from 1 to 5 stars.' });
  const comment = cleanText(req.body.comment, 'Your review', 1500);
  if (comment.error) return res.status(400).json({ error: comment.error });
  const recommend = typeof req.body.recommend === 'boolean' ? Number(req.body.recommend) : null;
  db.prepare(`
    INSERT INTO event_feedback (event_id, student_id, rating, content, speaker, organisation, recommend, comment) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (event_id, student_id) DO UPDATE SET rating = excluded.rating, content = excluded.content, speaker = excluded.speaker,
      organisation = excluded.organisation, recommend = excluded.recommend, comment = excluded.comment, updated_at = datetime('now')`).run(e.id, req.user.id, ...marks, recommend, comment.value);
  return res.json({ message: 'Thank you. Your feedback is saved.' });
});

router.get('/sessions/:id(\\d+)/calendar', student, (req, res) => {
  const s = db.prepare('SELECT * FROM event_sessions WHERE id = ?').get(id(req.params.id));
  if (!s) return res.status(404).json({ error: 'Session not found.' });
  const { e, reg } = openEvent({ params: { id: s.event_id }, user: req.user });
  return sendCalendar(res, 'event.ics', {
    uid: `event-${e.id}-${s.id}`, title: s.title === e.title ? e.title : `${e.title}: ${s.title}`, description: e.summary,
    location: s.venue || e.venue || (reg?.status === 'registered' ? e.meeting_url : '') || 'Online', start: s.starts_at, minutes: Math.round((E.at(s.ends_at) - E.at(s.starts_at)) / 60000), alarms: [60]
  });
});

/** A learning material: the student needs the right to it, staff need the right to the event. */
router.get('/resources/:id(\\d+)/file', (req, res) => {
  const r = db.prepare("SELECT * FROM event_resources WHERE id = ? AND kind = 'file'").get(id(req.params.id));
  const e = r && E.getEvent(r.event_id);
  const allowed = e && (req.user.role === 'student'
    ? ['published', 'completed'].includes(e.status) && canRead(r.audience, E.getRegistration(e.id, req.user.id))
    : E.accessTo(req.user, e).view);
  if (!allowed) return res.status(404).json({ error: 'File not found.' });
  const name = String(r.original_name || 'material').replace(/[^\w .()-]+/g, '_').slice(-100);
  res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  return res.sendFile(materialPath(r.file_name), { cacheControl: false }, (err) => {
    if (err && !res.headersSent) res.status(410).json({ error: 'The file is missing on the server. Ask the organiser to upload it again.' });
  });
});

/* An EventError carries its own message; anything else goes to the portal's handler. */
router.use((err, _req, res, next) => (err instanceof E.EventError ? res.status(err.status).json({ error: err.message, ...err.extra }) : next(err)));

module.exports = router;
