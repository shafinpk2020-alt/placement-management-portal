'use strict';
/**
 * In-portal reminders, sent once each:
 *   - a drive closes tomorrow (or today): eligible students who have not applied
 *   - an interview is within 24 hours: the student and the recruiter
 *   - an offer letter's reply date is tomorrow (or today): the student
 *   - an event session starts within 24 hours, and within the hour: its participants
 *
 * Runs at start-up and every few minutes. The reminder_log table remembers what
 * was sent, so a restart never repeats one, while a changed date sends a new one.
 */
const db = require('../db');
const { notify } = require('./notify');
const { evaluate } = require('./eligibility');

const HOUR = 3600 * 1000;
const pad = (n) => String(n).padStart(2, '0');
const localDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const localTime = (d) => `${localDay(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const nextDay = (d) => localDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1));
const clock = (d) => d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });

const claim = db.prepare('INSERT OR IGNORE INTO reminder_log (kind, ref_id, user_id, due) VALUES (?, ?, ?, ?)');

/** Sends the reminder unless this person already had it. Both writes stand or fall together. */
const remindOnce = db.transaction((kind, refId, userId, due, title, body, link) => {
  if (!userId || !claim.run(kind, refId, userId, due).changes) return 0;
  notify(userId, title, body, link);
  return 1;
});

function deadlineReminders(now) {
  const today = localDay(now);
  const drives = db.prepare(`
    SELECT d.*, c.name AS company_name FROM drives d JOIN companies c ON c.id = d.company_id
    WHERE d.status = 'open' AND d.apply_deadline IN (?, ?)`).all(today, nextDay(now));
  if (!drives.length) return 0;

  const students = db.prepare(`
    SELECT s.*, (SELECT COUNT(*) FROM student_projects sp WHERE sp.student_id = s.user_id AND sp.verification_status != 'Rejected') AS project_count
    FROM students s JOIN users u ON u.id = s.user_id WHERE u.status = 'active' AND s.placed = 0`).all();
  const done = db.prepare(`
    SELECT student_id AS id FROM applications WHERE drive_id = ?
    UNION SELECT user_id FROM reminder_log WHERE kind = 'deadline' AND ref_id = ? AND due = ?`);

  let sent = 0;
  for (const d of drives) {
    const skip = new Set(done.all(d.id, d.id, d.apply_deadline).map(r => r.id));
    const when = d.apply_deadline === today ? 'today' : 'tomorrow';
    for (const s of students) {
      if (skip.has(s.user_id) || !evaluate(d, s).eligible) continue;
      sent += remindOnce('deadline', d.id, s.user_id, d.apply_deadline,
        `Closes ${when}: ${d.title}`,
        `${d.company_name} stops taking applications at the end of ${when}. You meet the criteria and have not applied yet.`,
        `#/drives/${d.id}`);
    }
  }
  return sent;
}

function interviewReminders(now) {
  // Booking the same round again replaces the earlier time, so only the latest
  // booking of each round is announced.
  const rows = db.prepare(`
    SELECT i.*, a.student_id, a.drive_id, u.name AS student_name, d.title, c.name AS company_name, c.owner_id
    FROM interviews i
    JOIN applications a ON a.id = i.application_id
    JOIN users u ON u.id = a.student_id
    JOIN drives d ON d.id = a.drive_id
    JOIN companies c ON c.id = d.company_id
    WHERE a.status NOT IN ('hired', 'rejected', 'withdrawn', 'declined')
      AND substr(i.scheduled_at, 1, 10) IN (?, ?)
      AND i.id = (SELECT MAX(x.id) FROM interviews x WHERE x.application_id = i.application_id AND x.round_name = i.round_name)
  `).all(localDay(now), nextDay(now));

  let sent = 0;
  for (const i of rows) {
    const at = new Date(String(i.scheduled_at).replace(' ', 'T'));
    const left = at - now;
    // Booked at short notice: the booking notice is recent, so wait until two hours before.
    const notice = at - new Date(`${i.created_at.replace(' ', 'T')}Z`);
    if (!(left > 0) || left > (notice < 24 * HOUR ? 2 : 24) * HOUR) continue;
    const when = `${localDay(at) === localDay(now) ? 'today' : 'tomorrow'} at ${clock(at)}`;
    const place = i.venue ? ` · ${i.venue}` : i.mode === 'online' ? ' · Online' : '';
    sent += remindOnce('interview', i.id, i.student_id, i.scheduled_at,
      `${i.round_name} ${when}`, `${i.company_name}, "${i.title}"${place}.`, `#/applications/${i.application_id}`);
    sent += remindOnce('interview', i.id, i.owner_id, i.scheduled_at,
      `${i.round_name} ${when}`, `${i.student_name}, "${i.title}"${place}.`, `#/recruiter/drives/${i.drive_id}/applicants`);
  }
  return sent;
}

function offerReminders(now) {
  const today = localDay(now);
  const rows = db.prepare(`
    SELECT l.application_id, l.respond_by, l.company_name, l.designation, a.student_id
    FROM offer_letters l JOIN applications a ON a.id = l.application_id
    WHERE a.status = 'offered' AND l.sent_at IS NOT NULL AND l.respond_by IN (?, ?)`).all(today, nextDay(now));
  let sent = 0;
  for (const o of rows) {
    const when = o.respond_by === today ? 'today' : 'tomorrow';
    sent += remindOnce('offer', o.application_id, o.student_id, o.respond_by,
      `Reply to your offer by ${when}`, `${o.company_name} asked for your answer on "${o.designation}" by the end of ${when}.`,
      `#/applications/${o.application_id}`);
  }
  return sent;
}

/** The day before, and the hour before, each session: everyone with a confirmed place. */
function eventReminders(now) {
  const soon = localTime(new Date(now.getTime() + 24 * HOUR));
  const sessions = db.prepare(`
    SELECT s.id, s.title AS session, s.starts_at, COALESCE(NULLIF(s.venue, ''), e.venue) AS venue, e.id AS event_id, e.title, e.mode
    FROM event_sessions s JOIN events e ON e.id = s.event_id
    WHERE e.status = 'published' AND s.starts_at > ? AND s.starts_at <= ?`).all(localTime(now), soon);
  const people = db.prepare("SELECT student_id AS id, COALESCE(promoted_at, created_at) AS since FROM event_registrations WHERE event_id = ? AND status = 'registered'");
  let sent = 0;
  for (const s of sessions) {
    const at = new Date(s.starts_at);
    const left = at - now;
    const when = `${localDay(at) === localDay(now) ? 'today' : 'tomorrow'} at ${clock(at)}`;
    const name = s.session === s.title ? s.title : `${s.title}: ${s.session}`;
    const place = s.mode === 'online' ? 'Online. Open the event for the meeting link.' : s.venue ? `${s.venue}.` : 'Open the event for the details.';
    for (const p of people.all(s.event_id)) {
      if (left <= HOUR) sent += remindOnce('event-hour', s.id, p.id, s.starts_at, `Starting soon: ${name}`, `It starts ${when}. ${place}`, `#/events/${s.event_id}`);
      // Someone who registered at short notice was just told the time.
      else if (at - new Date(`${p.since.replace(' ', 'T')}Z`) >= 24 * HOUR) sent += remindOnce('event-day', s.id, p.id, s.starts_at, `Reminder: ${name}`, `It starts ${when}. ${place}`, `#/events/${s.event_id}`);
    }
  }
  return sent;
}

function runReminders(now = new Date()) {
  let sent = 0;
  for (const job of [deadlineReminders, interviewReminders, offerReminders, eventReminders]) {
    // One failing kind must not hold back the others.
    try { sent += job(now); } catch (e) { console.error('Reminders:', job.name, e); }
  }
  if (sent) console.log(`  Sent ${sent} reminder(s).`);
  return sent;
}

function startReminders() {
  runReminders();
  setInterval(() => runReminders(), 5 * 60 * 1000).unref();
}

module.exports = { runReminders, startReminders };
