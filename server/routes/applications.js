'use strict';
const express = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { checkBody, cleanText } = require('../utils/validate');
const { DEFAULT_SIZE, readPageOr, orderBy, paging } = require('../utils/paginate');
const { evaluate, driveOpen, csv } = require('../utils/eligibility');
const { notify } = require('../utils/notify');
const { sendCalendar } = require('../utils/calendar');
const { buildOfferLetterPdf } = require('../utils/offerLetter');
const { APPLICATION_STATUSES } = require('../config');
const slots = require('../utils/interviewSlots');

const router = express.Router();

/** Human wording for each status, reused in notifications. */
const LABEL = {
  applied: 'Applied',
  shortlisted: 'Shortlisted',
  in_process: 'In process',
  offered: 'Offer released',
  hired: 'Hired',
  rejected: 'Not selected',
  withdrawn: 'Withdrawn',
  declined: 'Offer declined'
};

function loadApplication(id) {
  return db.prepare(`
    SELECT a.*, d.title, d.rounds, d.company_id, d.status AS drive_status,
           c.name AS company_name, c.logo_url AS company_logo, c.owner_id
    FROM applications a
    JOIN drives d    ON d.id = a.drive_id
    JOIN companies c ON c.id = d.company_id
    WHERE a.id = ?`).get(id);
}

const loadLetter = (applicationId) => db.prepare('SELECT * FROM offer_letters WHERE application_id = ?').get(applicationId);

function canManage(user, app) {
  return user.role === 'admin' || (user.role === 'recruiter' && app.owner_id === user.id);
}

function logEvent(applicationId, actorId, from, to, note) {
  db.prepare(
    'INSERT INTO application_events (application_id, actor_id, from_status, to_status, note) VALUES (?,?,?,?,?)'
  ).run(applicationId, actorId, from, to, note || null);
}

/**
 * The one place a student becomes "hired" — used by the recruiter's single
 * status change, the bulk action, and the candidate's own accept-offer.
 *
 * Previously each of those three paths set `placed = 1` independently with
 * no check for an EXISTING placement, so two different companies could each
 * successfully hire the same student — whichever call ran last silently
 * overwrote the other's placed_company. This enforces the one-offer policy
 * at the moment of hiring, not only at the moment of applying (the earlier
 * check in eligibility.js only ever stopped NEW applications, never an
 * existing offer already in the pipeline from converting to a hire).
 *
 * It also closes out every other application still active for this
 * student — a recruiter still interviewing someone who has already
 * accepted elsewhere deserves to know immediately, not after they've
 * spent another round on them.
 *
 * Returns { ok: true, closedCount } or { ok: false, error }. Never throws;
 * callers check `.ok` and stop before mutating the application itself.
 */
function markHired(studentId, companyName, offerCtc, actorId, currentAppId) {
  const student = db.prepare('SELECT placed, placed_company FROM students WHERE user_id = ?').get(studentId);
  if (student.placed && student.placed_company !== companyName) {
    return {
      ok: false,
      error: `This candidate already accepted a placement at ${student.placed_company} — they cannot be hired elsewhere under the one-offer policy.`
    };
  }

  db.prepare(`UPDATE students SET placed = 1, placed_company = ?, placed_package = COALESCE(?, placed_package)
              WHERE user_id = ?`).run(companyName, offerCtc ?? null, studentId);

  const others = db.prepare(`
    SELECT a.id, a.status, a.drive_id, d.title, c.owner_id
    FROM applications a
    JOIN drives d    ON d.id = a.drive_id
    JOIN companies c ON c.id = d.company_id
    WHERE a.student_id = ? AND a.id != ? AND a.status IN ('applied','shortlisted','in_process','offered')
  `).all(studentId, currentAppId);

  for (const o of others) {
    db.prepare("UPDATE applications SET status = 'withdrawn', updated_at = datetime('now') WHERE id = ?").run(o.id);
    logEvent(o.id, actorId, o.status, 'withdrawn',
      `Automatically withdrawn — candidate accepted a placement at ${companyName}.`);
    notify(o.owner_id, 'Candidate placed elsewhere',
      `The candidate you were considering for "${o.title}" has accepted an offer at ${companyName}.`,
      `#/recruiter/drives/${o.drive_id}/applicants`);
  }

  return { ok: true, closedCount: others.length };
}

/*
 * Stage rules (BUG-008). Active stages only move forward (skipping a stage is
 * fine), and an active application can be rejected at any point. Hired,
 * rejected, withdrawn and declined are final: a recruiter cannot reopen them.
 * An admin may reopen a hired or rejected application to correct a mistake;
 * undoing a hire recalculates the student's placement.
 */
const STAGE_ORDER = ['applied', 'shortlisted', 'in_process', 'offered', 'hired'];
const FINAL = ['hired', 'rejected', 'withdrawn', 'declined'];

function transitionError(user, from, to) {
  if (from === to) return null; // same stage: a note or round update
  if (FINAL.includes(from)) {
    const adminFix = user.role === 'admin' && (from === 'hired' || from === 'rejected') && !['withdrawn', 'declined'].includes(to);
    if (adminFix) return null;
    return `This application is already ${LABEL[from] || from} and can no longer be moved${user.role === 'admin' ? '' : '. Ask the placement cell if this is a mistake'}.`;
  }
  if (to === 'rejected') return null;
  if (STAGE_ORDER.indexOf(to) < STAGE_ORDER.indexOf(from)) {
    return `An application cannot move back from ${LABEL[from] || from} to ${LABEL[to] || to}.`;
  }
  return null;
}

/**
 * After a hire is undone: the student is placed only if another application
 * of theirs is still hired.
 */
function recomputePlacement(studentId) {
  const hire = db.prepare(`
    SELECT c.name AS company_name, a.offer_ctc
    FROM applications a JOIN drives d ON d.id = a.drive_id JOIN companies c ON c.id = d.company_id
    WHERE a.student_id = ? AND a.status = 'hired'
    ORDER BY a.updated_at DESC LIMIT 1
  `).get(studentId);
  if (hire) {
    db.prepare('UPDATE students SET placed = 1, placed_company = ?, placed_package = COALESCE(?, placed_package) WHERE user_id = ?')
      .run(hire.company_name, hire.offer_ctc ?? null, studentId);
  } else {
    db.prepare('UPDATE students SET placed = 0, placed_company = NULL, placed_package = NULL WHERE user_id = ?').run(studentId);
  }
}

/* ------------------------------------------------------------------ */
/* POST /api/applications — student applies                            */
/* ------------------------------------------------------------------ */
router.post('/', requireAuth, requireRole('student'), checkBody({ text: ['cover_note'], numbers: ['drive_id'] }), (req, res) => {
  const { drive_id, cover_note } = req.body || {};
  if (!drive_id) return res.status(400).json({ error: 'Choose a drive to apply to.' });

  const drive = db.prepare(`
    SELECT d.*, c.name AS company_name, c.owner_id
    FROM drives d JOIN companies c ON c.id = d.company_id WHERE d.id = ?`).get(drive_id);
  if (!drive) return res.status(404).json({ error: 'Drive not found.' });

  const win = driveOpen(drive);
  if (!win.open) return res.status(400).json({ error: win.reason });

  const dup = db.prepare('SELECT id FROM applications WHERE drive_id = ? AND student_id = ?')
    .get(drive_id, req.user.id);
  if (dup) return res.status(409).json({ error: 'You have already applied to this drive.' });

  const student = db.prepare(`
    SELECT s.*, (SELECT COUNT(*) FROM student_projects sp WHERE sp.student_id = s.user_id AND sp.verification_status != 'Rejected') AS project_count
    FROM students s WHERE s.user_id = ?
  `).get(req.user.id);
  const check = evaluate(drive, student);
  if (!check.eligible) {
    const failed = check.checks.filter(c => !c.ok).map(c => c.label).join(', ');
    return res.status(400).json({
      error: `You do not meet the criteria for this drive (${failed}).`,
      checks: check.checks
    });
  }

  const rounds = csv(drive.rounds);
  const info = db.prepare(
    'INSERT INTO applications (drive_id, student_id, cover_note, current_round) VALUES (?,?,?,?)'
  ).run(drive_id, req.user.id, cover_note || null, rounds[0] || null);

  logEvent(info.lastInsertRowid, req.user.id, null, 'applied', 'Application submitted');

  notify(drive.owner_id, 'New application',
    `${req.user.name} applied to "${drive.title}".`, `#/recruiter/drives/${drive.id}/applicants`);
  notify(req.user.id, 'Application submitted',
    `Your application to ${drive.company_name} for "${drive.title}" is in.`, '#/applications');

  res.status(201).json({ id: info.lastInsertRowid, message: 'Application submitted.' });
});

/* ------------------------------------------------------------------ */
/* GET /api/applications/candidates — candidates, one page at a time   */
/*   ?drive=12&status=shortlisted,in_process&q=react                   */
/*   &page=1&page_size=25&sort=cgpa&dir=desc                           */
/* A recruiter only ever sees their own company's drives.              */
/* ------------------------------------------------------------------ */
// NOTE: this must stay ABOVE /:id, or Express reads "candidates" as an id.
const CANDIDATE_SORTS = {
  candidate: 'u.name COLLATE NOCASE', drive: 'd.title COLLATE NOCASE', department: 's.department COLLATE NOCASE', cgpa: 's.cgpa',
  backlogs: 's.backlogs_active', stage: 'a.current_round COLLATE NOCASE', applied: 'a.applied_at',
  status: "CASE a.status WHEN 'applied' THEN 1 WHEN 'shortlisted' THEN 2 WHEN 'in_process' THEN 3 WHEN 'offered' THEN 4 WHEN 'hired' THEN 5 WHEN 'declined' THEN 6 WHEN 'rejected' THEN 7 ELSE 8 END"
};
router.get('/candidates', requireAuth, requireRole('recruiter', 'admin'), (req, res) => {
  const p = readPageOr(req.query, CANDIDATE_SORTS, DEFAULT_SIZE);
  const where = ['1 = 1'];
  const params = [];
  if (req.user.role === 'recruiter') { where.push('c.owner_id = ?'); params.push(req.user.id); }

  let drive = null;
  if (req.query.drive !== undefined) {
    drive = db.prepare('SELECT d.id, d.title, d.rounds, c.owner_id FROM drives d JOIN companies c ON c.id = d.company_id WHERE d.id = ?').get(Number(req.query.drive) || 0);
    if (!drive) return res.status(404).json({ error: 'Drive not found.' });
    if (!canManage(req.user, drive)) return res.status(403).json({ error: 'This drive belongs to another company.' });
    where.push('d.id = ?');
    params.push(drive.id);
  }
  if (req.query.status) {
    const wanted = String(req.query.status).split(',');
    if (wanted.some(x => !APPLICATION_STATUSES.includes(x))) return res.status(400).json({ error: 'Unknown status.' });
    where.push(`a.status IN (${wanted.map(() => '?').join(',')})`);
    params.push(...wanted);
  }
  const q = cleanText(req.query.q, 'Search', 100);
  if (q.error) return res.status(400).json({ error: q.error });
  if (q.value) {
    const like = `%${q.value.replace(/[\\%_]/g, '\\$&')}%`;
    where.push("(u.name LIKE ? ESCAPE '\\' OR s.roll_no LIKE ? ESCAPE '\\' OR s.skills LIKE ? ESCAPE '\\')");
    params.push(like, like, like);
  }

  const from = `FROM applications a
    JOIN drives d ON d.id = a.drive_id JOIN companies c ON c.id = d.company_id
    JOIN users u ON u.id = a.student_id JOIN students s ON s.user_id = a.student_id
    WHERE ${where.join(' AND ')}`;
  const count = db.prepare(`SELECT COUNT(*) AS total, COUNT(DISTINCT a.student_id) AS people ${from}`).get(...params);
  const { limit, offset, info } = paging(p, count.total);
  const rows = db.prepare(`
    SELECT a.id, a.status, a.current_round, a.cover_note, a.applied_at, a.offer_ctc,
           u.id AS student_id, u.name, u.email, u.phone,
           s.roll_no, s.department, s.programme, s.batch_year, s.cgpa,
           s.tenth_pct, s.twelfth_pct, s.backlogs_active, s.skills, s.github, s.linkedin, s.resume_name,
           (SELECT CASE WHEN l.sent_at IS NULL THEN 'draft' ELSE 'sent' END FROM offer_letters l WHERE l.application_id = a.id) AS offer_letter,
           (s.resume_path IS NOT NULL) AS has_resume, d.id AS drive_id, d.title AS drive_title, d.rounds
    ${from}
    ORDER BY ${orderBy(p, CANDIDATE_SORTS, drive ? 's.cgpa DESC, a.applied_at ASC, a.id' : 'a.applied_at DESC, a.id DESC')}
    LIMIT ? OFFSET ?`).all(...params, limit, offset);

  res.json({
    applications: rows.map(({ drive_id, drive_title, ...a }) => ({ ...a, rounds: csv(a.rounds), drive: { id: drive_id, title: drive_title } })),
    rounds: drive ? csv(drive.rounds) : [],
    people: count.people,
    paging: info
  });
});

/* ------------------------------------------------------------------ */
/* GET /api/applications/:id — full record + timeline                  */
/* ------------------------------------------------------------------ */
router.get('/:id', requireAuth, (req, res) => {
  const app = loadApplication(req.params.id);
  if (!app) return res.status(404).json({ error: 'Application not found.' });

  const isOwner = req.user.id === app.student_id;
  if (!isOwner && !canManage(req.user, app)) {
    return res.status(403).json({ error: 'You cannot view this application.' });
  }

  const events = db.prepare(`
    SELECT e.*, u.name AS actor_name FROM application_events e
    LEFT JOIN users u ON u.id = e.actor_id
    WHERE e.application_id = ? ORDER BY e.created_at ASC, e.id ASC`).all(app.id);

  const interviews = db.prepare(
    'SELECT * FROM interviews WHERE application_id = ? ORDER BY scheduled_at ASC'
  ).all(app.id);

  const candidate = db.prepare(`
    SELECT u.name, u.email, u.phone, s.* FROM users u
    JOIN students s ON s.user_id = u.id WHERE u.id = ?`).get(app.student_id);

  delete candidate.resume_path;

  // A draft letter is the company's own until it is sent.
  const letter = loadLetter(app.id);
  const offer_letter = letter && (letter.sent_at || !isOwner) ? letter : null;

  res.json({
    application: app, offer_letter, events, interviews, rounds: csv(app.rounds), candidate,
    slot_rounds: isOwner ? slots.roundsForStudent(app) : []
  });
});

/* ------------------------------------------------------------------ */
/* PATCH /api/applications/bulk/status — act on many candidates        */
/* ------------------------------------------------------------------ */
// NOTE: this must stay ABOVE the /:id/status route below — otherwise
// Express matches "bulk" as the :id parameter.
router.patch('/bulk/status', requireAuth, requireRole('recruiter', 'admin'), (req, res) => {
  const { ids, status, note } = req.body || {};
  if (!Array.isArray(ids) || !ids.length) return res.status(400).json({ error: 'Select at least one candidate.' });
  if (!APPLICATION_STATUSES.includes(status) || status === 'withdrawn' || status === 'declined') {
    return res.status(400).json({ error: 'Unknown status.' });
  }

  let changed = 0;
  let blocked = 0;
  let invalid = 0;
  for (const id of ids) {
    const app = loadApplication(id);
    if (!app || !canManage(req.user, app)) continue;
    if (app.status === status) continue;
    if (transitionError(req.user, app.status, status)) { invalid++; continue; }

    if (status === 'hired') {
      const check = markHired(app.student_id, app.company_name, null, req.user.id, app.id);
      if (!check.ok) { blocked++; continue; }
    }

    db.prepare("UPDATE applications SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, id);
    if (app.status === 'hired') recomputePlacement(app.student_id);
    logEvent(id, req.user.id, app.status, status, note);
    notify(app.student_id, `${app.company_name}: ${LABEL[status]}`,
      note || `Your application for "${app.title}" moved to ${LABEL[status]}.`, `#/applications/${id}`);
    changed++;
  }

  let message = `${changed} ${changed === 1 ? 'candidate' : 'candidates'} moved to ${LABEL[status]}.`;
  if (blocked) message += ` ${blocked} skipped — already placed elsewhere.`;
  if (invalid) message += ` ${invalid} skipped — their application cannot move to ${LABEL[status]} from its current stage.`;
  res.json({ message, changed, blocked, invalid });
});

/* ------------------------------------------------------------------ */
/* PATCH /api/applications/:id/status — recruiter/admin moves a stage  */
/* ------------------------------------------------------------------ */
router.patch('/:id/status', requireAuth, requireRole('recruiter', 'admin'), (req, res) => {
  const app = loadApplication(req.params.id);
  if (!app) return res.status(404).json({ error: 'Application not found.' });
  if (!canManage(req.user, app)) return res.status(403).json({ error: 'This drive belongs to another company.' });

  const { status, note, round, offer_ctc } = req.body || {};
  if (!APPLICATION_STATUSES.includes(status)) {
    return res.status(400).json({ error: 'Unknown status.' });
  }
  if (status === 'withdrawn' || status === 'declined') {
    return res.status(400).json({ error: 'Only the candidate can withdraw or decline an application.' });
  }
  const stageError = transitionError(req.user, app.status, status);
  if (stageError) return res.status(409).json({ error: stageError });
  // The offer package is a number in LPA (BUG-032).
  if (offer_ctc !== undefined && offer_ctc !== null && offer_ctc !== '') {
    const n = Number(offer_ctc);
    if (typeof offer_ctc === 'boolean' || !Number.isFinite(n) || n < 0 || n > 1000) {
      return res.status(400).json({ error: 'Offer package must be a number in LPA, between 0 and 1000.' });
    }
  }
  if (note !== undefined && note !== null && (typeof note !== 'string' || note.length > 2000)) {
    return res.status(400).json({ error: 'Keep the note to 2000 characters of text.' });
  }
  if (round !== undefined && round !== null && (typeof round !== 'string' || round.length > 100)) {
    return res.status(400).json({ error: 'Round name must be text of 100 characters or fewer.' });
  }

  // Check the one-offer policy BEFORE touching the application, so a
  // rejected hire attempt leaves nothing half-changed.
  if (status === 'hired') {
    const check = markHired(app.student_id, app.company_name, offer_ctc, req.user.id, app.id);
    if (!check.ok) return res.status(409).json({ error: check.error });

    db.prepare(`UPDATE applications
                SET status = ?, current_round = COALESCE(?, current_round),
                    offer_ctc = COALESCE(?, offer_ctc), updated_at = datetime('now')
                WHERE id = ?`)
      .run(status, round || null, offer_ctc === '' || offer_ctc == null ? null : Number(offer_ctc), app.id);
    logEvent(app.id, req.user.id, app.status, status, note);

    notify(app.student_id, `${app.company_name}: ${LABEL[status]}`,
      note || `Your application for "${app.title}" moved to ${LABEL[status]}.`, `#/applications/${app.id}`);
    return res.json({
      message: check.closedCount
        ? `Moved to ${LABEL[status]}. ${check.closedCount} other pending application${check.closedCount === 1 ? '' : 's'} closed automatically.`
        : `Moved to ${LABEL[status]}.`
    });
  }

  db.transaction(() => {
    db.prepare(`UPDATE applications
                SET status = ?, current_round = COALESCE(?, current_round),
                    offer_ctc = COALESCE(?, offer_ctc), updated_at = datetime('now')
                WHERE id = ?`)
      .run(status, round || null, offer_ctc === '' || offer_ctc == null ? null : Number(offer_ctc), app.id);
    // An admin undoing a hire: the placement follows the real hires.
    if (app.status === 'hired' && status !== 'hired') recomputePlacement(app.student_id);

    logEvent(app.id, req.user.id, app.status, status, note);
  })();

  notify(app.student_id, `${app.company_name}: ${LABEL[status]}`,
    note || `Your application for "${app.title}" moved to ${LABEL[status]}.`,
    `#/applications/${app.id}`);

  res.json({ message: `Moved to ${LABEL[status]}.` });
});

/* ------------------------------------------------------------------ */
/* POST /api/applications/:id/interview — schedule a round             */
/* ------------------------------------------------------------------ */
router.post('/:id/interview', requireAuth, requireRole('recruiter', 'admin'), (req, res) => {
  const app = loadApplication(req.params.id);
  if (!app) return res.status(404).json({ error: 'Application not found.' });
  if (!canManage(req.user, app)) return res.status(403).json({ error: 'This drive belongs to another company.' });

  if (FINAL.includes(app.status)) {
    return res.status(409).json({ error: `This application is already ${LABEL[app.status] || app.status}; no more rounds can be scheduled.` });
  }
  const { round_name, scheduled_at, mode, venue, note } = req.body || {};
  if (!round_name || !scheduled_at) {
    return res.status(400).json({ error: 'Pick a round and a date & time.' });
  }
  // A real date and time, as the form's date picker sends it (BUG-032).
  if (typeof round_name !== 'string' || round_name.trim().length > 100) {
    return res.status(400).json({ error: 'Round name must be text of 100 characters or fewer.' });
  }
  const whenMatch = typeof scheduled_at === 'string' && /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(:\d{2})?$/.exec(scheduled_at);
  const whenDate = whenMatch && new Date(+whenMatch[1], +whenMatch[2] - 1, +whenMatch[3], +whenMatch[4], +whenMatch[5]);
  if (!whenDate || whenDate.getMonth() !== +whenMatch[2] - 1 || whenDate.getDate() !== +whenMatch[3] || +whenMatch[4] > 23 || +whenMatch[5] > 59) {
    return res.status(400).json({ error: 'Pick a valid date and time for the round.' });
  }
  if (whenDate.getTime() < Date.now() - 24 * 3600 * 1000) {
    return res.status(400).json({ error: 'The round cannot be scheduled in the past.' });
  }
  if (mode !== undefined && mode !== null && mode !== '' && !['campus', 'online', 'office'].includes(mode)) {
    return res.status(400).json({ error: 'Mode must be campus, online or office.' });
  }
  for (const [v, label, max] of [[venue, 'Venue', 200], [note, 'Note', 2000]]) {
    if (v !== undefined && v !== null && (typeof v !== 'string' || v.length > max)) {
      return res.status(400).json({ error: `${label} must be text of ${max} characters or fewer.` });
    }
  }

  // Two companies cannot have the same candidate at the same time.
  const clash = slots.clashWith(slots.busyTimes(app.student_id, app.id, round_name), scheduled_at);
  if (clash) {
    return res.status(409).json({ error: `This candidate already has an interview from ${slots.clock(clash.from)} to ${slots.clock(clash.to)} that day. Choose another time.` });
  }

  slots.dropBooking(app.id, round_name);
  db.prepare(
    'INSERT INTO interviews (application_id, round_name, scheduled_at, mode, venue, note) VALUES (?,?,?,?,?,?)'
  ).run(app.id, round_name, scheduled_at, mode || 'campus', venue || null, note || null);

  db.prepare("UPDATE applications SET current_round = ?, status = CASE WHEN status = 'applied' THEN 'in_process' ELSE status END, updated_at = datetime('now') WHERE id = ?")
    .run(round_name, app.id);

  logEvent(app.id, req.user.id, app.status, app.status, `${round_name} scheduled for ${scheduled_at}`);

  notify(app.student_id, `${round_name} scheduled`,
    `${app.company_name} scheduled your ${round_name} on ${scheduled_at}${venue ? ' · ' + venue : ''}.`,
    `#/applications/${app.id}`);

  res.status(201).json({ message: `${round_name} scheduled.` });
});

/* ------------------------------------------------------------------ */
/* POST /api/applications/:id/accept-offer — candidate accepts          */
/* ------------------------------------------------------------------ */
router.post('/:id/accept-offer', requireAuth, requireRole('student'), (req, res) => {
  const app = loadApplication(req.params.id);
  if (!app) return res.status(404).json({ error: 'Application not found.' });
  if (app.student_id !== req.user.id) return res.status(403).json({ error: 'This is not your application.' });
  if (app.status !== 'offered') {
    return res.status(400).json({ error: 'There is no pending offer on this application to accept.' });
  }

  // Covers the edge case where the student holds two live offers at once
  // and has already accepted the other one in a separate tab or request.
  const check = markHired(app.student_id, app.company_name, app.offer_ctc, req.user.id, app.id);
  if (!check.ok) return res.status(409).json({ error: check.error });

  db.prepare("UPDATE applications SET status = 'hired', updated_at = datetime('now') WHERE id = ?").run(app.id);
  logEvent(app.id, req.user.id, app.status, 'hired', 'Offer accepted by candidate');

  notify(app.owner_id, 'Offer accepted',
    `${req.user.name} accepted the offer for "${app.title}".`,
    `#/recruiter/drives/${app.drive_id}/applicants`);

  res.json({ message: 'Offer accepted — congratulations!' });
});

/* ------------------------------------------------------------------ */
/* POST /api/applications/:id/decline-offer — candidate declines        */
/* ------------------------------------------------------------------ */
router.post('/:id/decline-offer', requireAuth, requireRole('student'), (req, res) => {
  const app = loadApplication(req.params.id);
  if (!app) return res.status(404).json({ error: 'Application not found.' });
  if (app.student_id !== req.user.id) return res.status(403).json({ error: 'This is not your application.' });
  if (app.status !== 'offered') {
    return res.status(400).json({ error: 'There is no pending offer on this application to decline.' });
  }

  db.prepare("UPDATE applications SET status = 'declined', updated_at = datetime('now') WHERE id = ?").run(app.id);
  logEvent(app.id, req.user.id, app.status, 'declined', req.body?.reason || 'Offer declined by candidate');
  // Declining never sets placed=1 — the student stays free to keep
  // applying to other drives under the one-offer policy.

  notify(app.owner_id, 'Offer declined',
    `${req.user.name} declined the offer for "${app.title}".`,
    `#/recruiter/drives/${app.drive_id}/applicants`);

  res.json({ message: 'Offer declined.' });
});

/* ------------------------------------------------------------------ */
/* POST /api/applications/:id/withdraw — student pulls out             */
/* ------------------------------------------------------------------ */
router.post('/:id/withdraw', requireAuth, requireRole('student'), (req, res) => {
  const app = loadApplication(req.params.id);
  if (!app) return res.status(404).json({ error: 'Application not found.' });
  if (app.student_id !== req.user.id) return res.status(403).json({ error: 'This is not your application.' });
  if (['hired', 'withdrawn', 'offered', 'declined'].includes(app.status)) {
    return res.status(400).json({
      error: app.status === 'offered'
        ? 'This application has a pending offer — accept or decline it instead of withdrawing.'
        : 'This application can no longer be withdrawn.'
    });
  }

  db.prepare("UPDATE applications SET status = 'withdrawn', updated_at = datetime('now') WHERE id = ?").run(app.id);
  logEvent(app.id, req.user.id, app.status, 'withdrawn', req.body?.reason || 'Withdrawn by candidate');

  notify(app.owner_id, 'Application withdrawn',
    `${req.user.name} withdrew from "${app.title}".`, `#/recruiter/drives/${app.drive_id}/applicants`);

  res.json({ message: 'Application withdrawn.' });
});

/* ------------------------------------------------------------------ */
/* GET /api/applications/:id/interviews/:iid/calendar                  */
/* ------------------------------------------------------------------ */
router.get('/:id/interviews/:iid/calendar', requireAuth, (req, res) => {
  const app = loadApplication(req.params.id);
  if (!app) return res.status(404).json({ error: 'Application not found.' });
  const isOwner = req.user.id === app.student_id;
  if (!isOwner && !canManage(req.user, app)) return res.status(403).json({ error: 'You cannot view this application.' });
  const i = db.prepare('SELECT * FROM interviews WHERE id = ? AND application_id = ?').get(req.params.iid, app.id);
  if (!i || !i.scheduled_at) return res.status(404).json({ error: 'Interview not found.' });

  const student = db.prepare('SELECT name FROM users WHERE id = ?').get(app.student_id);
  sendCalendar(res, `interview-${i.id}.ics`, {
    uid: `interview-${i.id}`,
    title: `${i.round_name}: ${isOwner ? app.company_name : student.name}`,
    description: [app.title, i.note].filter(Boolean).join('\n'),
    location: i.venue || (i.mode === 'online' ? 'Online' : ''),
    start: i.scheduled_at,
    alarms: [1440, 60]
  });
});

/* ------------------------------------------------------------------ */
/* Offer letter: the company writes it, the student downloads it       */
/* ------------------------------------------------------------------ */
const LETTER_FIELDS = checkBody({
  text: ['designation', 'location', 'joining_date', 'respond_by', 'terms', 'signatory_name', 'signatory_title'],
  numbers: ['package_lpa', 'stipend_month']
});

const localToday = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;

/** The cleaned letter details, or { error }. Sending needs every essential filled in. */
function letterDetails(b, app, sending) {
  const v = {};
  for (const [key, label, max] of [['designation', 'Position', 150], ['location', 'Location', 200], ['terms', 'Terms', 3000],
    ['signatory_name', 'Signatory name', 100], ['signatory_title', 'Signatory title', 100]]) {
    v[key] = String(b[key] ?? '').trim();
    if (v[key].length > max) return { error: `${label} must be ${max} characters or fewer.` };
  }
  if (!v.designation) return { error: 'Enter the position.' };
  for (const [key, label, max] of [['package_lpa', 'Package', 1000], ['stipend_month', 'Monthly stipend', 10000000]]) {
    v[key] = b[key] === undefined || b[key] === null || b[key] === '' ? null : Number(b[key]);
    if (v[key] !== null && (v[key] <= 0 || v[key] > max)) return { error: `${label} must be more than 0 and at most ${max.toLocaleString('en-IN')}.` };
  }
  for (const [key, label] of [['joining_date', 'Joining date'], ['respond_by', 'Reply date']]) {
    v[key] = b[key] || null;
    if (v[key] && !isDay(v[key])) return { error: `${label} must be a real date.` };
  }
  if (v.joining_date && v.respond_by && v.respond_by > v.joining_date) return { error: 'The reply date cannot be after the joining date.' };
  if (!sending) return { v };
  if (!v.package_lpa && !v.stipend_month) return { error: 'Enter the package or the monthly stipend.' };
  if (!v.joining_date) return { error: 'Enter the joining date.' };
  if (!v.signatory_name) return { error: 'Enter the name of the person issuing the letter.' };
  if (app.status === 'offered') {
    if (v.joining_date < localToday()) return { error: 'The joining date cannot be in the past.' };
    if (v.respond_by && v.respond_by < localToday()) return { error: 'The reply date cannot be in the past.' };
  }
  return { v };
}

function managedOffer(req, res) {
  const app = loadApplication(req.params.id);
  if (!app) { res.status(404).json({ error: 'Application not found.' }); return null; }
  if (!canManage(req.user, app)) { res.status(403).json({ error: 'This drive belongs to another company.' }); return null; }
  return app;
}

/* GET — the saved letter, or starting values taken from the drive */
router.get('/:id/offer-letter', requireAuth, requireRole('recruiter', 'admin'), (req, res) => {
  const app = managedOffer(req, res);
  if (!app) return;
  const d = db.prepare('SELECT d.location, d.role_type, d.stipend, d.ctc_min, d.ctc_max, c.contact_person FROM drives d JOIN companies c ON c.id = d.company_id WHERE d.id = ?').get(app.drive_id);
  res.json({
    letter: loadLetter(app.id) || null,
    defaults: {
      designation: app.title, location: d.location || '', package_lpa: app.offer_ctc || '',
      stipend_month: d.role_type === 'fulltime' ? '' : d.stipend || '', signatory_name: d.contact_person || ''
    },
    drive: { role_type: d.role_type, ctc_min: d.ctc_min, ctc_max: d.ctc_max }
  });
});

/* PUT — save a draft, or send it with { send: true } */
router.put('/:id/offer-letter', requireAuth, requireRole('recruiter', 'admin'), LETTER_FIELDS, (req, res) => {
  const app = managedOffer(req, res);
  if (!app) return;
  const old = loadLetter(app.id);
  const send = req.body?.send === true;
  if (!['offered', 'hired'].includes(app.status)) {
    return res.status(409).json({ error: 'Release the offer first. A letter can be written once the candidate has an offer.' });
  }
  if (app.status === 'hired' && old?.sent_at) {
    return res.status(409).json({ error: 'This candidate is already hired, so the letter they were sent can no longer be changed.' });
  }
  if (old?.sent_at && !send) {
    return res.status(409).json({ error: 'This letter is already with the candidate. Send the changes as a revised letter.' });
  }
  const { v, error } = letterDetails(req.body || {}, app, send);
  if (error) return res.status(400).json({ error });

  const drive = db.prepare('SELECT role_type, bond_months FROM drives WHERE id = ?').get(app.drive_id);
  const student = db.prepare('SELECT u.name, s.roll_no, s.department FROM users u JOIN students s ON s.user_id = u.id WHERE u.id = ?').get(app.student_id);
  const today = localToday();
  const revised = !!old?.sent_at;

  db.transaction(() => {
    db.prepare(`
      INSERT OR REPLACE INTO offer_letters (
        application_id, ref_no, letter_date, company_name, student_name, student_roll_no, student_department,
        designation, role_type, location, package_lpa, stipend_month, joining_date, respond_by, bond_months,
        terms, signatory_name, signatory_title, revision, sent_at, created_by, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${send ? "datetime('now')" : 'NULL'}, ?, datetime('now'))`)
      .run(app.id, old?.ref_no || `OL-${today.slice(0, 4)}-${String(app.id).padStart(5, '0')}`, today,
        app.company_name, student.name, student.roll_no, student.department,
        v.designation, drive.role_type, v.location, v.package_lpa, v.stipend_month, v.joining_date, v.respond_by, drive.bond_months || 0,
        v.terms, v.signatory_name, v.signatory_title, revised ? old.revision + 1 : 1, req.user.id);
    if (!send) return;
    // The offer shown on the student's page always matches the letter.
    if (app.status === 'offered' && v.package_lpa) db.prepare('UPDATE applications SET offer_ctc = ? WHERE id = ?').run(v.package_lpa, app.id);
    logEvent(app.id, req.user.id, app.status, app.status, revised ? 'Revised offer letter sent' : 'Offer letter sent');
    notify(app.student_id, revised ? 'Your offer letter was revised' : 'Your offer letter is ready',
      `${app.company_name} sent ${revised ? 'a revised' : 'your'} offer letter for "${app.title}".`, `#/applications/${app.id}`);
  })();
  res.json({ letter: loadLetter(app.id), message: send ? (revised ? 'Revised letter sent to the candidate.' : 'Offer letter sent to the candidate.') : 'Draft saved. The candidate cannot see it yet.' });
});

/* GET — the letter as a PDF */
router.get('/:id/offer-letter/pdf', requireAuth, (req, res) => {
  const app = loadApplication(req.params.id);
  if (!app) return res.status(404).json({ error: 'Application not found.' });
  const manages = canManage(req.user, app);
  if (!manages && req.user.id !== app.student_id) return res.status(403).json({ error: 'You cannot view this application.' });
  const letter = loadLetter(app.id);
  if (!letter || (!letter.sent_at && !manages)) return res.status(404).json({ error: 'There is no offer letter for this application yet.' });

  const company = db.prepare('SELECT hq, website FROM companies WHERE id = ?').get(app.company_id);
  const accepted = db.prepare(`SELECT date(created_at, 'localtime') AS day FROM application_events
    WHERE application_id = ? AND actor_id = ? AND to_status = 'hired' ORDER BY id DESC LIMIT 1`).get(app.id, app.student_id);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="offer-letter-${letter.ref_no}.pdf"`);
  res.send(buildOfferLetterPdf(letter, company, { status: app.status, accepted_on: accepted?.day }));
});

module.exports = router;
