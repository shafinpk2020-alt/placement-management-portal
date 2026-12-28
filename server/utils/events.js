'use strict';
/**
 * Rules of the Career Development & Events Center, shared by its routes:
 * who may do what, who may register, the waiting list, check-in codes,
 * attendance and completion. Routes only read input and send answers.
 */
const crypto = require('crypto');
const db = require('../db');
const { JWT_SECRET } = require('../config');
const { hasPermission } = require('./activity');
const { csv } = require('./eligibility');
const { notify, notifyMany } = require('./notify');

const TRACKS = ['seminar', 'workshop', 'webinar', 'internship', 'visit', 'competition', 'career', 'industry'];
const EXTERNAL_TYPES = {
  technical_event: 'Technical event', webinar: 'Industry webinar', hackathon: 'Hackathon',
  conference: 'Conference', internship_awareness: 'Internship awareness session'
};
const CHECKIN_BEFORE_MIN = 30;
const CHECKIN_AFTER_MIN = 15;
const CODE_SECONDS = 60;

/** A failure whose message is fit to show; the error handler sends it as is. */
class EventError extends Error {
  constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; }
}
const refuse = (status, message, extra) => { throw new EventError(status, message, extra); };

/* ------------------------------------------------------------------- time */
const pad = (n) => String(n).padStart(2, '0');
/** Campus wall time as stored: 2026-12-26T14:30. Text in this form sorts by time. */
const local = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const at = (s) => new Date(s);
const shift = (s, minutes) => local(new Date(at(s).getTime() + minutes * 60000));
const readable = (s) => at(s).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const hasStarted = (e) => e.starts_at <= local();
const hasEnded = (e) => e.ends_at <= local();

/* ---------------------------------------------------------------- reading */
const EVENT_SQL = `
  SELECT e.*, c.name AS category_name, c.slug AS category_slug, c.track, c.icon AS category_icon,
         co.name AS company_name, co.logo_url AS company_logo, u.name AS creator_name,
         x.external_type, x.organiser, x.source_url, x.registration_url,
         (SELECT COUNT(*) FROM event_registrations r WHERE r.event_id = e.id AND r.status = 'registered') AS registered,
         (SELECT COUNT(*) FROM event_registrations r WHERE r.event_id = e.id AND r.status = 'waitlisted') AS waitlisted
  FROM events e
  JOIN event_categories c ON c.id = e.category_id
  LEFT JOIN companies co ON co.id = e.company_id
  LEFT JOIN users u ON u.id = e.created_by
  LEFT JOIN external_event_submissions x ON x.event_id = e.id`;
const getEvent = (id) => (Number.isInteger(Number(id)) ? db.prepare(`${EVENT_SQL} WHERE e.id = ?`).get(Number(id)) : null) || null;
const sessionsOf = (eventId) => db.prepare('SELECT id, event_id, title, starts_at, ends_at, venue FROM event_sessions WHERE event_id = ? ORDER BY starts_at, id').all(eventId);
const skillsOf = (eventId) => db.prepare('SELECT skill FROM event_skills WHERE event_id = ? ORDER BY id').all(eventId).map(r => r.skill);
const hoursOf = (sessions) => Math.round(sessions.reduce((sum, s) => sum + (at(s.ends_at) - at(s.starts_at)) / 3600000, 0) * 10) / 10;
const companyOf = (userId) => db.prepare('SELECT id, name FROM companies WHERE owner_id = ?').get(userId) || null;

/* ------------------------------------------------------------ permissions */
/**
 * What this staff member or recruiter may do with an event.
 *   view     open its management page
 *   operate  registrations, attendance, resources, messages, feedback
 *   edit     change it, submit it, publish it after approval, cancel it
 *   issue    issue and revoke certificates, which carry the college's name
 */
function accessTo(user, event) {
  const none = { view: false, operate: false, edit: false, issue: false };
  if (!user || !event) return none;
  if (user.role === 'admin') return { view: true, operate: true, edit: true, issue: true };
  if (user.role === 'recruiter') {
    const own = user.status === 'active' && !!event.company_id && companyOf(user.id)?.id === event.company_id;
    // A company may run any event it hosts, and change only those it created.
    return own ? { view: true, operate: true, edit: event.created_by === user.id, issue: false } : none;
  }
  if (user.role !== 'officer') return none;
  const manages = hasPermission(user, 'manage_events');
  const coordinates = !!db.prepare('SELECT 1 FROM event_coordinators WHERE event_id = ? AND user_id = ?').get(event.id, user.id);
  const mine = event.created_by === user.id;
  const operate = coordinates || (manages && mine);
  const issue = hasPermission(user, 'issue_event_certificates');
  return { view: operate || manages || issue || hasPermission(user, 'view_event_analytics'), operate, edit: manages && (mine || coordinates), issue };
}

/** May this person create events at all? */
const canCreate = (user) => user.role === 'admin' || (user.role === 'officer' && hasPermission(user, 'manage_events'))
  || (user.role === 'recruiter' && user.status === 'active' && !!companyOf(user.id));

/** SQL that keeps a list to the events this person may open. */
function visibleTo(user) {
  if (user.role === 'admin') return { sql: '1 = 1', params: [] };
  if (user.role === 'recruiter') return { sql: 'e.company_id = ?', params: [user.status === 'active' ? companyOf(user.id)?.id || 0 : 0] };
  if (['manage_events', 'issue_event_certificates', 'view_event_analytics'].some(k => hasPermission(user, k))) return { sql: '1 = 1', params: [] };
  return { sql: 'e.id IN (SELECT event_id FROM event_coordinators WHERE user_id = ?)', params: [user.id] };
}

/* ------------------------------------------------------------ eligibility */
/** One line per rule, so the student sees why and not only yes or no. */
function eligibility(event, student) {
  const checks = [];
  const departments = csv(event.allowed_departments);
  const batches = csv(event.allowed_batches);
  if (departments.length) checks.push({ label: 'Department', ok: departments.includes(student?.department), detail: departments.length > 3 ? `Open to ${departments.length} departments` : `Open to ${departments.join(', ')}` });
  if (batches.length) checks.push({ label: 'Batch', ok: batches.includes(String(student?.batch_year)), detail: `Open to batch ${batches.join(', ')}` });
  if (Number(event.min_cgpa) > 0) checks.push({ label: 'CGPA', ok: Number(student?.cgpa || 0) >= Number(event.min_cgpa), detail: `Needs ${Number(event.min_cgpa).toFixed(2)}, you have ${Number(student?.cgpa || 0).toFixed(2)}` });
  return { eligible: checks.every(c => c.ok), checks };
}

/** Is registration open, and would the next person get a place? */
function registrationState(event) {
  const left = event.capacity ? Math.max(0, event.capacity - event.registered) : null;
  const closed = (reason) => ({ open: false, reason, places_left: left });
  if (event.registration_mode === 'external') return closed('Registration is on the organiser\'s website.');
  if (event.status === 'cancelled') return closed('This event was cancelled.');
  if (event.status === 'completed' || hasEnded(event)) return closed('This event has finished.');
  if (event.status !== 'published') return closed('This event is not open for registration.');
  if (local() >= event.reg_deadline) return closed('Registration has closed.');
  if (left === null || left > 0) return { open: true, waitlist: false, places_left: left };
  const room = event.waitlist_enabled && (!event.waitlist_limit || event.waitlisted < event.waitlist_limit);
  return room ? { open: true, waitlist: true, places_left: 0 } : closed('All places are taken.');
}

/* ----------------------------------------------------------- registration */
const link = (id) => `#/events/${id}`;
const getRegistration = (eventId, studentId) => db.prepare('SELECT * FROM event_registrations WHERE event_id = ? AND student_id = ?').get(eventId, studentId) || null;

const register = db.transaction((eventId, user, shareProfile) => {
  const event = getEvent(eventId);
  if (!event || event.status !== 'published') refuse(404, 'This event is not open for registration.');
  const student = db.prepare('SELECT * FROM students WHERE user_id = ?').get(user.id);
  const existing = getRegistration(event.id, user.id);
  if (existing?.status === 'registered') refuse(409, 'You are already registered for this event.');
  if (existing?.status === 'waitlisted') refuse(409, 'You are already on the waiting list.');
  if (existing?.status === 'removed') refuse(403, 'The organiser removed your registration. Contact them to be added again.');
  const state = registrationState(event);
  if (!state.open) refuse(409, state.reason);
  const { eligible, checks } = eligibility(event, student);
  if (!eligible) refuse(403, 'You do not meet the requirements of this event.', { checks });

  const status = state.waitlist ? 'waitlisted' : 'registered';
  // Joining again after cancelling starts at the end of the queue.
  db.prepare(`
    INSERT INTO event_registrations (event_id, student_id, status, share_profile) VALUES (?, ?, ?, ?)
    ON CONFLICT (event_id, student_id) DO UPDATE SET status = excluded.status, share_profile = excluded.share_profile,
      queued_at = strftime('%Y-%m-%d %H:%M:%f','now'), promoted_at = NULL, cancelled_at = NULL, updated_at = datetime('now')
  `).run(event.id, user.id, status, shareProfile && event.company_id ? 1 : 0);
  recomputeCompletion(event.id);
  notify(user.id, status === 'registered' ? `Registered: ${event.title}` : `Waiting list: ${event.title}`,
    status === 'registered' ? `Your place is confirmed. It starts on ${readable(event.starts_at)}.` : 'All places are taken. You get a place automatically if one opens, and a notification when that happens.', link(event.id));
  return status;
});

const queuePosition = (reg) => (reg?.status === 'waitlisted'
  ? db.prepare("SELECT COUNT(*) n FROM event_registrations WHERE event_id = ? AND status = 'waitlisted' AND (queued_at < ? OR (queued_at = ? AND id <= ?))").get(reg.event_id, reg.queued_at, reg.queued_at, reg.id).n
  : null);

/** Gives free places to the waiting list, first come first served. Stops once the event starts. */
function promoteWaitlist(eventId) {
  const event = getEvent(eventId);
  if (!event || event.status !== 'published' || hasStarted(event) || !event.waitlisted) return 0;
  const free = event.capacity ? event.capacity - event.registered : event.waitlisted;
  if (free <= 0) return 0;
  const next = db.prepare("SELECT id, student_id FROM event_registrations WHERE event_id = ? AND status = 'waitlisted' ORDER BY queued_at, id LIMIT ?").all(eventId, free);
  for (const r of next) {
    db.prepare("UPDATE event_registrations SET status = 'registered', promoted_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(r.id);
    notify(r.student_id, `You have a place: ${event.title}`, `A place opened and you moved up from the waiting list. It starts on ${readable(event.starts_at)}.`, link(event.id));
  }
  return next.length;
}

const cancelRegistration = db.transaction((eventId, user) => {
  const event = getEvent(eventId);
  const reg = event && getRegistration(event.id, user.id);
  if (!reg || !['registered', 'waitlisted'].includes(reg.status)) refuse(404, 'You are not registered for this event.');
  if (hasStarted(event)) refuse(409, 'The event has started, so the registration can no longer be cancelled.');
  if (db.prepare("SELECT 1 FROM event_attendance WHERE registration_id = ? AND status = 'present'").get(reg.id)) refuse(409, 'You have already checked in to this event.');
  db.prepare("UPDATE event_registrations SET status = 'cancelled', cancelled_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(reg.id);
  return promoteWaitlist(event.id);
});

/** Staff: 'confirm' a waiting or removed student, or 'remove' one. */
const changeRegistration = db.transaction((event, reg, action) => {
  if (['cancelled', 'completed'].includes(event.status)) refuse(409, 'Registrations can no longer be changed for this event.');
  if (action === 'remove') {
    if (!['registered', 'waitlisted'].includes(reg.status)) refuse(409, 'This student is not registered.');
    if (db.prepare("SELECT 1 FROM event_attendance WHERE registration_id = ? AND status = 'present'").get(reg.id)) refuse(409, 'This student has already checked in. Correct the attendance first.');
    db.prepare("UPDATE event_registrations SET status = 'removed', cancelled_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(reg.id);
    notify(reg.student_id, `Registration removed: ${event.title}`, 'The organiser removed your registration. Contact the placement cell if you think this is a mistake.', link(event.id));
    promoteWaitlist(event.id);
    return 'Student removed.';
  }
  if (!['waitlisted', 'removed'].includes(reg.status)) refuse(409, reg.status === 'cancelled' ? 'This student cancelled. They can register again themselves.' : 'This student already has a place.');
  if (event.capacity && event.registered >= event.capacity) refuse(409, 'The event is full. Raise the number of places first.');
  db.prepare("UPDATE event_registrations SET status = 'registered', promoted_at = datetime('now'), cancelled_at = NULL, updated_at = datetime('now') WHERE id = ?").run(reg.id);
  notify(reg.student_id, `You have a place: ${event.title}`, `The organiser confirmed your place. It starts on ${readable(event.starts_at)}.`, link(event.id));
  return 'Place confirmed.';
});

/* ------------------------------------------------- attendance, completion */
const needed = (sessions, pct) => Math.max(1, Math.ceil((sessions * pct) / 100));

/** Works out who has met the attendance requirement. Run after any change to attendance, sessions or the rule. */
function recomputeCompletion(eventId) {
  const event = db.prepare('SELECT min_attendance_pct FROM events WHERE id = ?').get(eventId);
  const total = db.prepare('SELECT COUNT(*) n FROM event_sessions WHERE event_id = ?').get(eventId).n;
  db.prepare(`
    UPDATE event_registrations SET completed_at = CASE
      WHEN status = 'registered' AND (SELECT COUNT(*) FROM event_attendance a WHERE a.registration_id = event_registrations.id AND a.status = 'present') >= ?
      THEN COALESCE(completed_at, datetime('now')) ELSE NULL END
    WHERE event_id = ?`).run(needed(total, event.min_attendance_pct), eventId);
}

const logAttendance = db.prepare(`
  INSERT INTO event_attendance_log (event_id, session_id, student_id, actor_id, actor_role, method, from_status, to_status, reason)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);

function saveAttendance({ event, session, reg, status, method, actor, reason = '' }) {
  const before = db.prepare('SELECT * FROM event_attendance WHERE session_id = ? AND registration_id = ?').get(session.id, reg.id);
  db.prepare(`
    INSERT INTO event_attendance (session_id, registration_id, status, method, checked_in_at, marked_by) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (session_id, registration_id) DO UPDATE SET status = excluded.status, method = excluded.method,
      checked_in_at = excluded.checked_in_at, marked_by = excluded.marked_by, updated_at = datetime('now')
  `).run(session.id, reg.id, status, method, status === 'present' ? local() : null, method === 'manual' ? actor.id : null);
  logAttendance.run(event.id, session.id, reg.student_id, actor.id, actor.role, method, before?.status || null, status, reason);
  recomputeCompletion(event.id);
}

/** The person running the event marks one student. A change to a saved mark, or a mark after the session, needs a reason. */
const markAttendance = db.transaction((event, session, reg, status, actor, reason) => {
  if (!['published', 'completed'].includes(event.status)) refuse(409, 'Attendance can be marked once the event is published.');
  if (reg.status !== 'registered') refuse(409, 'Only students with a confirmed place can be marked.');
  if (local() < shift(session.starts_at, -CHECKIN_BEFORE_MIN)) refuse(409, `Attendance for this session opens at ${readable(shift(session.starts_at, -CHECKIN_BEFORE_MIN))}.`);
  const before = db.prepare('SELECT status FROM event_attendance WHERE session_id = ? AND registration_id = ?').get(session.id, reg.id);
  if (before?.status === status) return false;
  const late = local() > shift(session.ends_at, CHECKIN_AFTER_MIN);
  if ((before || late) && reason.length < 5) refuse(400, before ? 'Give a reason for changing this record (at least 5 characters).' : 'The session is over. Give a reason for marking it now (at least 5 characters).', { needs_reason: true });
  saveAttendance({ event, session, reg, status, method: 'manual', actor, reason });
  return true;
});

/* ---------------------------------------------------------- check-in codes
   The screen at the venue shows a QR code and a six-letter code that change
   every minute, so a photo sent to a friend is soon useless. Both are signed
   with the session's own secret and work for that session only. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const windowNow = () => Math.floor(Date.now() / 1000 / CODE_SECONDS);
const sign = (session, window, kind) => crypto.createHmac('sha256', JWT_SECRET).update(`event-${kind}|${session.id}|${session.qr_secret}|${window}`).digest();
const tokenFor = (session, window) => `${session.id}.${window}.${sign(session, window, 'qr').toString('base64url').slice(0, 24)}`;
const codeFor = (session, window) => [...sign(session, window, 'code').subarray(0, 6)].map(b => ALPHABET[b % ALPHABET.length]).join('');
const same = (a, b) => { const x = Buffer.from(String(a)); const y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const newSecret = () => crypto.randomBytes(24).toString('hex');

const checkinWindow = (s) => {
  const from = shift(s.starts_at, -CHECKIN_BEFORE_MIN);
  const until = shift(s.ends_at, CHECKIN_AFTER_MIN);
  const now = local();
  return { from, until, open: now >= from && now <= until };
};

function currentCode(session) {
  const w = windowNow();
  return { token: tokenFor(session, w), code: codeFor(session, w), expires_in: CODE_SECONDS - (Math.floor(Date.now() / 1000) % CODE_SECONDS) };
}

/** Student check-in with a scanned token, or with the typed code for one event. */
const checkIn = db.transaction((user, { token, eventId, code }) => {
  const EXPIRED = 'That code has expired or is not valid. Scan the one on the screen now.';
  const recent = [windowNow(), windowNow() - 1];
  let session;
  if (token) {
    const [sid, w] = String(token).split('.');
    session = /^\d{1,12}$/.test(sid) ? db.prepare('SELECT * FROM event_sessions WHERE id = ?').get(Number(sid)) : null;
    if (!session || !recent.includes(Number(w)) || !same(token, tokenFor(session, Number(w)))) refuse(400, EXPIRED);
  } else {
    const typed = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    session = db.prepare('SELECT * FROM event_sessions WHERE event_id = ?').all(Number(eventId) || 0)
      .find(s => checkinWindow(s).open && recent.some(w => same(typed, codeFor(s, w))));
    if (!session) refuse(400, EXPIRED);
  }
  const event = getEvent(session.event_id);
  if (!['published', 'completed'].includes(event.status)) refuse(409, 'This event is not running.');
  const reg = getRegistration(event.id, user.id);
  if (reg?.status !== 'registered') refuse(403, reg?.status === 'waitlisted' ? 'You are on the waiting list, so you cannot check in yet. Speak to the coordinator.' : 'You are not registered for this event.');
  const w = checkinWindow(session);
  if (!w.open) refuse(409, `Check-in for this session is open from ${readable(w.from)} to ${readable(w.until)}.`);
  const before = db.prepare('SELECT * FROM event_attendance WHERE session_id = ? AND registration_id = ?').get(session.id, reg.id);
  if (before?.status === 'present') refuse(409, `You already checked in at ${readable(before.checked_in_at)}.`, { event_id: event.id, already: true });
  if (before) refuse(409, 'The coordinator marked you absent for this session. Speak to them to correct it.');
  saveAttendance({ event, session, reg, status: 'present', method: token ? 'qr' : 'code', actor: user });
  return { event, session };
});

/* ------------------------------------------------------------- lifecycle */
const logStep = db.prepare('INSERT INTO event_approvals (event_id, action, from_status, to_status, actor_id, actor_role, note) VALUES (?, ?, ?, ?, ?, ?, ?)');
/** Moves an event to a new status and records the step. */
function setStatus(event, status, action, actor, note = '') {
  db.prepare(`UPDATE events SET status = ?, updated_at = datetime('now')${status === 'published' ? ", published_at = COALESCE(published_at, datetime('now'))" : ''}${status === 'completed' ? ", completed_at = datetime('now')" : ''} WHERE id = ?`).run(status, event.id);
  logStep.run(event.id, action, event.status, status, actor?.id || null, actor?.role || 'system', note);
}

const participants = (eventId, statuses = ['registered']) => db.prepare(`SELECT student_id AS id FROM event_registrations WHERE event_id = ? AND status IN (${statuses.map(() => '?').join(',')})`).all(eventId, ...statuses).map(r => r.id);
/** The people to tell about an event's administration: its creator and coordinators. */
const organisers = (event) => [...new Set([event.created_by, ...db.prepare('SELECT user_id AS id FROM event_coordinators WHERE event_id = ?').all(event.id).map(r => r.id)].filter(Boolean))];

/** Tells people about an event and keeps one record of the message. */
function broadcast(event, ids, { kind, title, body, sentBy = null, to = link(event.id) }) {
  if (ids.length) notifyMany(ids, title, body, to);
  db.prepare('INSERT INTO event_notifications (event_id, kind, title, body, recipients, sent_by) VALUES (?, ?, ?, ?, ?, ?)').run(event.id, kind, title, body, ids.length, sentBy);
  return ids.length;
}

/** Closes finished events. Cheap when there is nothing to do, so it also runs before each request. */
const closeFinished = db.transaction(() => {
  const due = db.prepare("SELECT id FROM events WHERE status = 'published' AND ends_at <= ?").all(local());
  for (const { id } of due) {
    const event = getEvent(id);
    setStatus(event, 'completed', 'completed', null);
    const attended = db.prepare(`SELECT DISTINCT r.student_id AS id FROM event_registrations r JOIN event_attendance a ON a.registration_id = r.id AND a.status = 'present'
      WHERE r.event_id = ? AND r.status = 'registered'`).all(id).map(r => r.id);
    if (attended.length) broadcast(event, attended, { kind: 'feedback', title: `How was ${event.title}?`, body: 'Thank you for attending. Your feedback takes a minute and helps the organisers.' });
    notifyMany(organisers(event), `Finished: ${event.title}`, event.registration_mode === 'external' ? 'This event has ended.' : 'Check the attendance. Certificates can now be issued to those who met the requirement.', `#/events/manage/${id}`);
  }
  return due.length;
});
function startEventLifecycle() {
  const run = () => { try { closeFinished(); } catch (e) { console.error('Events lifecycle:', e); } };
  run();
  setInterval(run, 60 * 1000).unref();
}

/* ------------------------------------------------------- verified skills */
/** Skills a student has shown by completing events, newest first. Self-reported skills are never mixed in. */
function verifiedSkills(studentId) {
  const rows = db.prepare(`
    SELECT s.skill, s.canonical, e.id AS event_id, e.title, c.name AS category, substr(e.ends_at, 1, 10) AS on_date
    FROM event_registrations r JOIN events e ON e.id = r.event_id JOIN event_categories c ON c.id = e.category_id JOIN event_skills s ON s.event_id = e.id
    WHERE r.student_id = ? AND r.status = 'registered' AND r.completed_at IS NOT NULL AND e.status = 'completed'
    ORDER BY e.ends_at DESC, s.id`).all(studentId);
  const out = new Map();
  for (const r of rows) {
    if (!out.has(r.canonical)) out.set(r.canonical, { skill: r.skill, canonical: r.canonical, last_on: r.on_date, events: [] });
    out.get(r.canonical).events.push({ id: r.event_id, title: r.title, category: r.category, on_date: r.on_date });
  }
  return [...out.values()];
}

module.exports = {
  TRACKS, EXTERNAL_TYPES, EventError, refuse, EVENT_SQL,
  local, at, shift, readable, hasStarted, hasEnded,
  getEvent, sessionsOf, skillsOf, hoursOf, companyOf, accessTo, canCreate, visibleTo,
  eligibility, registrationState, getRegistration, register, queuePosition, promoteWaitlist, cancelRegistration, changeRegistration,
  needed, recomputeCompletion, markAttendance, newSecret, checkinWindow, currentCode, checkIn,
  setStatus, participants, organisers, broadcast, closeFinished, startEventLifecycle, verifiedSkills, link
};
