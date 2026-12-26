'use strict';
const express = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { checkBody, cleanText } = require('../utils/validate');
const { csv } = require('../utils/eligibility');
const { notify } = require('../utils/notify');
const S = require('../utils/interviewSlots');

const router = express.Router();
const staff = [requireAuth, requireRole('recruiter', 'admin')];

const MAX_SLOTS = 60;      // opened in one go
const MAX_DAYS_AHEAD = 365;

const logEvent = (app, actorId, from, to, note) => db.prepare(
  'INSERT INTO application_events (application_id, actor_id, from_status, to_status, note) VALUES (?,?,?,?,?)'
).run(app.id, actorId, from, to, note);

const DRIVE = `SELECT d.*, c.name AS company_name, c.owner_id FROM drives d JOIN companies c ON c.id = d.company_id WHERE d.id = ?`;

/** The drive, when this person may manage it. Otherwise answers the request and gives null. */
function managedDrive(req, res, id) {
  const drive = db.prepare(DRIVE).get(id);
  if (!drive) { res.status(404).json({ error: 'Drive not found.' }); return null; }
  if (req.user.role !== 'admin' && drive.owner_id !== req.user.id) {
    res.status(403).json({ error: 'This drive belongs to another company.' });
    return null;
  }
  return drive;
}
const roundsOf = (drive) => { const r = csv(drive.rounds); return r.length ? r : ['Interview']; };

/* ------------------------------------------------------------------ */
/* GET /drive/:id — the recruiter's view: times, bookings, candidates  */
/* ------------------------------------------------------------------ */
router.get('/drive/:id', staff, (req, res) => {
  const drive = managedDrive(req, res, req.params.id);
  if (!drive) return;

  const now = S.toLocal(new Date());
  const slots = db.prepare('SELECT * FROM interview_slots WHERE drive_id = ? ORDER BY starts_at, id').all(drive.id)
    .map(s => ({
      id: s.id, round_name: s.round_name, starts_at: s.starts_at, duration_min: s.duration_min, capacity: s.capacity,
      mode: s.mode, venue: s.venue, note: s.note, past: s.starts_at <= now, bookings: S.slotBookings.all(s.id)
    }));

  const invites = db.prepare(`SELECT v.application_id, v.round_name FROM interview_slot_invites v
    JOIN applications a ON a.id = v.application_id WHERE a.drive_id = ?`).all(drive.id);
  const set = db.prepare('SELECT DISTINCT round_name FROM interviews WHERE application_id = ?');
  const candidates = db.prepare(`
    SELECT a.id, a.student_id, a.status, a.current_round, u.name, st.roll_no, st.department
    FROM applications a JOIN users u ON u.id = a.student_id JOIN students st ON st.user_id = u.id
    WHERE a.drive_id = ? AND a.status IN (${S.BOOKABLE.map(() => '?').join(',')}) ORDER BY u.name`).all(drive.id, ...S.BOOKABLE)
    .map(c => ({
      ...c,
      invited: invites.filter(v => v.application_id === c.id).map(v => v.round_name),
      arranged: set.all(c.id).map(r => r.round_name)
    }));

  res.json({
    drive: { id: drive.id, title: drive.title, company_name: drive.company_name, status: drive.status },
    rounds: [...new Set([...roundsOf(drive), ...slots.map(s => s.round_name)])],
    slots, candidates, change_hours: S.CHANGE_HOURS
  });
});

/** Adds invitations for candidates of this drive who are still in the running. */
function invite(drive, round, ids, actorId) {
  const add = db.prepare('INSERT OR IGNORE INTO interview_slot_invites (application_id, round_name) VALUES (?, ?)');
  const app = db.prepare('SELECT * FROM applications WHERE id = ? AND drive_id = ?');
  const fresh = [];
  for (const id of new Set(ids.map(Number))) {
    const a = app.get(id, drive.id);
    if (!a || !S.BOOKABLE.includes(a.status)) continue;
    if (add.run(a.id, round).changes) {
      logEvent(a, actorId, a.status, a.status, `Invited to choose a time for ${round}`);
      fresh.push(a);
    }
  }
  return fresh;
}
const tellInvited = (drive, round, apps) => apps.forEach(a => notify(a.student_id, `Choose your time for ${round}`,
  `${drive.company_name} has opened interview times for "${drive.title}". Book the one that suits you before it is taken.`,
  `#/applications/${a.id}`));

function idList(raw) {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.length > 1000 || raw.some(x => !Number.isInteger(Number(x)) || typeof x === 'object')) return null;
  return raw;
}

/* ------------------------------------------------------------------ */
/* POST /drive/:id — open a run of times for one round                 */
/* ------------------------------------------------------------------ */
router.post('/drive/:id', staff, checkBody({
  text: ['round_name', 'date', 'from', 'to', 'mode', 'venue', 'note'], numbers: ['duration_min', 'break_min', 'capacity']
}), (req, res) => {
  const drive = managedDrive(req, res, req.params.id);
  if (!drive) return;
  const b = req.body || {};
  const bad = (error) => res.status(400).json({ error });

  if (!roundsOf(drive).includes(b.round_name)) return bad('Choose one of this drive\'s rounds.');
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(b.date || '');
  const start = day && new Date(+day[1], +day[2] - 1, +day[3]);
  if (!start || start.getMonth() !== +day[2] - 1 || start.getDate() !== +day[3]) return bad('Pick a valid date.');
  const mins = (t) => { const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
  const from = mins(b.from); const to = mins(b.to);
  if (from === null || to === null) return bad('Enter a start and an end time.');
  if (to <= from) return bad('The end time must be after the start time.');

  const whole = (v, fallback) => (v === undefined || v === null || v === '' ? fallback : Number(v));
  const length = whole(b.duration_min, 30); const gap = whole(b.break_min, 0); const capacity = whole(b.capacity, 1);
  if (!Number.isInteger(length) || length < 5 || length > 480) return bad('Each interview must last between 5 and 480 minutes.');
  if (!Number.isInteger(gap) || gap < 0 || gap > 240) return bad('The break must be between 0 and 240 minutes.');
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 200) return bad('Candidates per time must be between 1 and 200.');
  const mode = b.mode || 'campus';
  if (!['campus', 'online', 'office'].includes(mode)) return bad('Mode must be campus, online or office.');
  const venue = cleanText(b.venue, 'Venue', 200); const note = cleanText(b.note, 'Note', 500);
  if (venue.error || note.error) return bad(venue.error || note.error);
  const ids = idList(b.application_ids);
  if (!ids) return bad('The list of candidates is not valid.');

  const times = [];
  for (let t = from; t + length <= to; t += length + gap) times.push(new Date(+day[1], +day[2] - 1, +day[3], 0, t));
  if (!times.length) return bad(`There is no room for a ${length} minute interview between those times.`);
  if (times.length > MAX_SLOTS) return bad(`That makes ${times.length} times. Open at most ${MAX_SLOTS} at once.`);
  if (+times[0] < Date.now() + S.BOOK_HOURS * S.HOUR) return bad('The first time must be at least an hour from now, so candidates can book it.');
  if (+times[0] > Date.now() + MAX_DAYS_AHEAD * 24 * S.HOUR) return bad('Choose a date within the next year.');

  const exists = db.prepare('SELECT 1 FROM interview_slots WHERE drive_id = ? AND round_name = ? AND starts_at = ?');
  const add = db.prepare(`INSERT INTO interview_slots (drive_id, round_name, starts_at, duration_min, capacity, mode, venue, note, created_by)
    VALUES (?,?,?,?,?,?,?,?,?)`);

  const result = db.transaction(() => {
    const fresh = invite(drive, b.round_name, ids, req.user.id);
    // Times nobody can book are a mistake, so there must be someone to choose from them.
    const waiting = db.prepare(`SELECT a.* FROM interview_slot_invites v JOIN applications a ON a.id = v.application_id
      WHERE a.drive_id = ? AND v.round_name = ? AND a.status IN ('applied','shortlisted','in_process')`).all(drive.id, b.round_name)
      .filter(a => !S.bookingOf.get(a.id, b.round_name));
    if (!waiting.length) return { none: true };
    let opened = 0;
    for (const t of times) {
      const at = S.toLocal(t);
      if (exists.get(drive.id, b.round_name, at)) continue;
      add.run(drive.id, b.round_name, at, length, capacity, mode, venue.value || null, note.value || null, req.user.id);
      opened++;
    }
    return { opened, fresh, waiting };
  })();
  if (result.none) return bad('Choose at least one candidate who still needs a time for this round.');
  if (!result.opened) {
    tellInvited(drive, b.round_name, result.fresh);
    return res.status(409).json({ error: 'All of those times are already open for this round.' });
  }
  // Newly invited candidates, and those still without a time, both hear about it.
  tellInvited(drive, b.round_name, result.waiting);

  const skipped = times.length - result.opened;
  res.status(201).json({
    opened: result.opened, skipped, notified: result.waiting.length,
    message: `${result.opened} ${result.opened === 1 ? 'time' : 'times'} opened${skipped ? `, ${skipped} already existed` : ''}. ${result.waiting.length} ${result.waiting.length === 1 ? 'candidate' : 'candidates'} told.`
  });
});

/* ------------------------------------------------------------------ */
/* POST /drive/:id/invites — let more candidates book open times       */
/* ------------------------------------------------------------------ */
router.post('/drive/:id/invites', staff, checkBody({ text: ['round_name'] }), (req, res) => {
  const drive = managedDrive(req, res, req.params.id);
  if (!drive) return;
  const { round_name } = req.body || {};
  const ids = idList(req.body?.application_ids);
  if (!ids || !ids.length) return res.status(400).json({ error: 'Choose at least one candidate.' });
  if (!db.prepare('SELECT 1 FROM interview_slots WHERE drive_id = ? AND round_name = ? AND starts_at > ?').get(drive.id, round_name ?? '', S.toLocal(new Date()))) {
    return res.status(409).json({ error: 'Open some times for this round first.' });
  }
  const fresh = db.transaction(() => invite(drive, round_name, ids, req.user.id))();
  tellInvited(drive, round_name, fresh);
  res.json({ invited: fresh.length, message: `${fresh.length} ${fresh.length === 1 ? 'candidate' : 'candidates'} invited.` });
});

/* ------------------------------------------------------------------ */
/* DELETE /:id — the recruiter closes a time                           */
/* ------------------------------------------------------------------ */
router.delete('/:id', staff, (req, res) => {
  const slot = db.prepare('SELECT * FROM interview_slots WHERE id = ?').get(req.params.id);
  if (!slot) return res.status(404).json({ error: 'That time no longer exists.' });
  const drive = managedDrive(req, res, slot.drive_id);
  if (!drive) return;
  if (S.toDate(slot.starts_at) <= new Date()) return res.status(409).json({ error: 'That time has already started, so it stays on record.' });

  const booked = S.slotBookings.all(slot.id);
  db.transaction(() => {
    db.prepare('DELETE FROM interviews WHERE slot_id = ?').run(slot.id);
    db.prepare('DELETE FROM interview_slots WHERE id = ?').run(slot.id);
    for (const p of booked) logEvent({ id: p.application_id }, req.user.id, p.status, p.status, `${slot.round_name} on ${slot.starts_at} cancelled by the company`);
  })();
  for (const p of booked) {
    notify(p.student_id, `${slot.round_name} time cancelled`,
      `${drive.company_name} cancelled your ${slot.round_name} on ${slot.starts_at}. Open your application to choose another time.`,
      `#/applications/${p.application_id}`);
  }
  res.json({ message: booked.length ? `Time cancelled. ${booked.length} ${booked.length === 1 ? 'candidate' : 'candidates'} told to choose again.` : 'Time removed.' });
});

/* ------------------------------------------------------------------ */
/* Student: book, move or give up a time                               */
/* ------------------------------------------------------------------ */
/** The student's own application to the slot's drive, if they were invited to its round. */
function invited(req, res) {
  const slot = db.prepare('SELECT * FROM interview_slots WHERE id = ?').get(req.params.id);
  if (!slot) { res.status(404).json({ error: 'That time is no longer available. Choose another.' }); return null; }
  const app = db.prepare(`SELECT a.* FROM applications a JOIN interview_slot_invites v ON v.application_id = a.id AND v.round_name = ?
    WHERE a.drive_id = ? AND a.student_id = ?`).get(slot.round_name, slot.drive_id, req.user.id);
  if (!app) { res.status(403).json({ error: 'You have not been invited to book this interview.' }); return null; }
  if (!S.BOOKABLE.includes(app.status)) { res.status(409).json({ error: 'This application is no longer at the interview stage.' }); return null; }
  return { slot, app, drive: db.prepare(DRIVE).get(slot.drive_id) };
}
const tooLate = (startsAt) => S.toDate(startsAt) - Date.now() < S.CHANGE_HOURS * S.HOUR;
const LATE = `A booking can only be changed up to ${S.CHANGE_HOURS} hours before it starts. Contact the placement cell if you cannot attend.`;

router.post('/:id/book', requireAuth, requireRole('student'), (req, res) => {
  const found = invited(req, res);
  if (!found) return;
  const { slot, app, drive } = found;
  const conflict = (error) => ({ error });

  // Checked and written in one step, so the last place cannot go to two people.
  const out = db.transaction(() => {
    const old = S.bookingOf.get(app.id, slot.round_name);
    if (old?.id === slot.id) return conflict('You have already booked this time.');
    if (old && tooLate(old.starts_at)) return conflict(LATE);
    if (S.toDate(slot.starts_at) - Date.now() < S.BOOK_HOURS * S.HOUR) return conflict('This time is too close to book now. Choose a later one.');
    if (S.taken(slot.id) >= slot.capacity) return conflict('Someone has just taken that time. Choose another.');
    const clash = S.clashWith(S.busyTimes(req.user.id, app.id, slot.round_name), slot.starts_at, slot.duration_min);
    if (clash) return conflict(`You have another interview from ${S.clock(clash.from)} to ${S.clock(clash.to)} that day. Choose a different time.`);

    // The new time replaces whatever was still to come for this round.
    db.prepare("DELETE FROM interviews WHERE application_id = ? AND round_name = ? AND (slot_id IS NOT NULL OR replace(scheduled_at, ' ', 'T') > ?)")
      .run(app.id, slot.round_name, S.toLocal(new Date()));
    const id = db.prepare('INSERT INTO interviews (application_id, round_name, scheduled_at, mode, venue, note, slot_id) VALUES (?,?,?,?,?,?,?)')
      .run(app.id, slot.round_name, slot.starts_at, slot.mode, slot.venue, slot.note, slot.id).lastInsertRowid;
    const status = app.status === 'applied' ? 'in_process' : app.status;
    db.prepare("UPDATE applications SET current_round = ?, status = ?, updated_at = datetime('now') WHERE id = ?").run(slot.round_name, status, app.id);
    logEvent(app, req.user.id, app.status, status, `${slot.round_name} ${old ? 'moved to' : 'booked for'} ${slot.starts_at}`);
    return { id, moved: !!old };
  }).immediate();
  if (out.error) return res.status(409).json({ error: out.error });

  notify(drive.owner_id, out.moved ? 'Interview time changed' : 'Interview time booked',
    `${req.user.name} ${out.moved ? 'moved' : 'booked'} ${slot.round_name} ${out.moved ? 'to' : 'for'} ${slot.starts_at}, "${drive.title}".`,
    `#/recruiter/drives/${drive.id}/slots`);
  res.status(201).json({ interview_id: out.id, message: out.moved ? 'Your interview has been moved.' : 'Your interview is booked.' });
});

router.delete('/:id/booking', requireAuth, requireRole('student'), (req, res) => {
  const found = invited(req, res);
  if (!found) return;
  const { slot, app, drive } = found;
  const old = S.bookingOf.get(app.id, slot.round_name);
  if (old?.id !== slot.id) return res.status(404).json({ error: 'You have not booked this time.' });
  if (tooLate(old.starts_at)) return res.status(409).json({ error: LATE });

  db.transaction(() => {
    db.prepare('DELETE FROM interviews WHERE id = ?').run(old.interview_id);
    logEvent(app, req.user.id, app.status, app.status, `${slot.round_name} on ${slot.starts_at} given up by the candidate`);
  })();
  notify(drive.owner_id, 'Interview time given up',
    `${req.user.name} gave up ${slot.round_name} on ${slot.starts_at}, "${drive.title}". The place is open again.`,
    `#/recruiter/drives/${drive.id}/slots`);
  res.json({ message: 'Your booking is cancelled. Choose another time when you are ready.' });
});

module.exports = router;
