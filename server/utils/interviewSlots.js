'use strict';
/**
 * Interview slots: a recruiter opens times for one round of a drive and invites
 * candidates, and each candidate books one time.
 *
 * A booking IS a row in `interviews` with slot_id set, so reminders, calendar
 * files, dashboards and CareerBot treat it like any other scheduled round.
 * Times are the college's local time as 'YYYY-MM-DDTHH:MM', as everywhere else.
 */
const db = require('../db');

const MINUTE = 60000;
const HOUR = 60 * MINUTE;
/** A slot can be booked until this long before it starts. */
const BOOK_HOURS = 1;
/** A booking can be moved or cancelled by the student until this long before it starts. */
const CHANGE_HOURS = 12;
/** Rounds scheduled by hand have no length, so they are taken to last this long. */
const DEFAULT_MINUTES = 60;

/** Candidates who may be invited and may book. */
const BOOKABLE = ['applied', 'shortlisted', 'in_process'];
/** Someone who has left the process no longer takes up a place. */
const ACTIVE_SQL = "a.status IN ('applied','shortlisted','in_process','offered')";

const pad = (n) => String(n).padStart(2, '0');
const toLocal = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const toDate = (s) => new Date(String(s).replace(' ', 'T'));
const clock = (d) => d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });

const slotBookings = db.prepare(`
  SELECT i.id AS interview_id, i.application_id, a.student_id, a.status, u.name
  FROM interviews i JOIN applications a ON a.id = i.application_id JOIN users u ON u.id = a.student_id
  WHERE i.slot_id = ? AND ${ACTIVE_SQL} ORDER BY i.id`);
const takenCount = db.prepare(`
  SELECT COUNT(*) AS n FROM interviews i JOIN applications a ON a.id = i.application_id
  WHERE i.slot_id = ? AND ${ACTIVE_SQL}`);
const taken = (slotId) => takenCount.get(slotId).n;

const bookingOf = db.prepare(`
  SELECT i.id AS interview_id, s.* FROM interviews i JOIN interview_slots s ON s.id = i.slot_id
  WHERE i.application_id = ? AND i.round_name = ? ORDER BY i.id DESC LIMIT 1`);

const upcomingSlots = db.prepare(`
  SELECT * FROM interview_slots WHERE drive_id = ? AND round_name = ? AND starts_at > ? ORDER BY starts_at, id`);

/** The student's current interviews. A round booked again counts once, at its latest time. */
const studentInterviews = db.prepare(`
  SELECT i.application_id, i.round_name, i.scheduled_at, s.duration_min
  FROM interviews i JOIN applications a ON a.id = i.application_id
  LEFT JOIN interview_slots s ON s.id = i.slot_id
  WHERE a.student_id = ? AND ${ACTIVE_SQL} AND i.scheduled_at IS NOT NULL
    AND i.id = (SELECT MAX(x.id) FROM interviews x WHERE x.application_id = i.application_id AND x.round_name = i.round_name)`);

/**
 * Times this student is already busy, leaving out one round of one application
 * (the one being booked, since booking it again replaces its time).
 */
function busyTimes(studentId, exceptApplicationId, exceptRound) {
  return studentInterviews.all(studentId)
    .filter(i => !(i.application_id === exceptApplicationId && i.round_name === exceptRound))
    .map(i => {
      const from = toDate(i.scheduled_at);
      return { from, to: new Date(+from + (i.duration_min || DEFAULT_MINUTES) * MINUTE) };
    })
    .filter(b => !Number.isNaN(+b.from));
}
function clashWith(busy, startsAt, minutes) {
  const from = +toDate(startsAt);
  const to = from + (minutes || DEFAULT_MINUTES) * MINUTE;
  return busy.find(b => from < +b.to && to > +b.from) || null;
}

/** What one student sees for their application: every round they were asked to book. */
function roundsForStudent(app, now = new Date()) {
  if (!BOOKABLE.includes(app.status)) return [];
  const invites = db.prepare('SELECT round_name FROM interview_slot_invites WHERE application_id = ? ORDER BY created_at, rowid').all(app.id);
  const cutoff = toLocal(new Date(+now + BOOK_HOURS * HOUR));
  const out = [];
  for (const { round_name } of invites) {
    const b = bookingOf.get(app.id, round_name);
    if (b && toDate(b.starts_at) <= now) continue; // that round has begun or is over
    const canChange = !b || toDate(b.starts_at) - now >= CHANGE_HOURS * HOUR;
    const busy = busyTimes(app.student_id, app.id, round_name);
    out.push({
      round_name,
      change_hours: CHANGE_HOURS,
      booking: b ? {
        slot_id: b.id, interview_id: b.interview_id, starts_at: b.starts_at, duration_min: b.duration_min,
        mode: b.mode, venue: b.venue, note: b.note, can_change: canChange
      } : null,
      slots: canChange ? upcomingSlots.all(app.drive_id, round_name, cutoff).map(s => ({
        id: s.id, starts_at: s.starts_at, duration_min: s.duration_min, mode: s.mode,
        // A meeting link is only for the person who booked the time.
        venue: s.mode === 'online' ? null : s.venue,
        places_left: Math.max(0, s.capacity - taken(s.id)),
        clash: !!clashWith(busy, s.starts_at, s.duration_min)
      })) : []
    });
  }
  return out;
}

/** Rounds this student still has to book, for the dashboard. Only those with a time they could take. */
function waitingForStudent(studentId) {
  const apps = db.prepare(`
    SELECT DISTINCT a.*, d.title, c.name AS company_name
    FROM applications a JOIN interview_slot_invites v ON v.application_id = a.id
    JOIN drives d ON d.id = a.drive_id JOIN companies c ON c.id = d.company_id
    WHERE a.student_id = ?`).all(studentId);
  return apps.flatMap(a => roundsForStudent(a)
    .filter(r => !r.booking && r.slots.some(s => s.places_left && !s.clash))
    .map(r => ({ application_id: a.id, round_name: r.round_name, company_name: a.company_name, title: a.title,
      open: r.slots.filter(s => s.places_left && !s.clash).length })));
}

/**
 * The recruiter set this round's time by hand, so the candidate no longer
 * chooses one, and any place they had booked is given back.
 */
function dropBooking(applicationId, roundName) {
  db.prepare('DELETE FROM interviews WHERE application_id = ? AND round_name = ? AND slot_id IS NOT NULL AND scheduled_at > ?')
    .run(applicationId, roundName, toLocal(new Date()));
  db.prepare('DELETE FROM interview_slot_invites WHERE application_id = ? AND round_name = ?').run(applicationId, roundName);
}

module.exports = {
  BOOK_HOURS, CHANGE_HOURS, BOOKABLE, HOUR, MINUTE, toLocal, toDate, clock,
  slotBookings, taken, bookingOf, busyTimes, clashWith, roundsForStudent, waitingForStudent, dropBooking
};
