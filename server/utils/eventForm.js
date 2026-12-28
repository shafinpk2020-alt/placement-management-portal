'use strict';
/**
 * Reads and saves the event form: every field is checked here, whoever sends
 * it. A change request holds only the fields being changed; the rest keep
 * their saved values, so one set of rules covers creating and editing.
 */
const db = require('../db');
const { DEPARTMENTS } = require('../config');
const { cleanText, cleanUrl } = require('./validate');
const { canonicalSkill } = require('./recommender');
const { csv } = require('./eligibility');
const E = require('./events');

const TIME_RX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const isTime = (s) => typeof s === 'string' && TIME_RX.test(s) && E.at(s) >= E.at('2000-01-01T00:00') && E.local(E.at(s)) === s;
const bad = (message, field) => E.refuse(400, message, field ? { field } : {});

/** What an event's owner may still change once it was approved. Anything else needs an admin. */
const OPERATIONAL = ['venue', 'meeting_url', 'reg_deadline', 'capacity', 'waitlist_enabled', 'waitlist_limit'];
/** What anyone may still change once the event is over. */
const AFTERWARDS = ['certificate_enabled', 'signatory_name', 'signatory_title'];
const FIELDS = ['category_id', 'title', 'summary', 'description', 'mode', 'venue', 'meeting_url', 'reg_deadline', 'capacity', 'waitlist_enabled', 'waitlist_limit',
  'allowed_departments', 'allowed_batches', 'min_cgpa', 'eligibility_note', 'target_roles', 'registration_mode', 'min_attendance_pct', 'certificate_enabled',
  'signatory_name', 'signatory_title', 'company_id', 'is_external', 'sessions', 'skills', 'external'];

/** The fields this person may send for this event now, or a refusal. */
function editableFields(user, event) {
  if (event.status === 'cancelled') E.refuse(409, 'A cancelled event can no longer be changed.');
  if (event.status === 'completed') return AFTERWARDS;
  if (user.role === 'admin') return FIELDS;
  if (event.status === 'pending') E.refuse(409, 'This event is waiting for review. Withdraw it first to change it.');
  return ['approved', 'published'].includes(event.status) ? OPERATIONAL : FIELDS;
}

const text = (v, label, max, field) => { const r = cleanText(v, label, max); if (r.error) bad(r.error, field); return r.value; };
const url = (v, label, field) => { const r = cleanUrl(v, label, 500); if (r.error) bad(r.error, field); return r.value; };
const whole = (v, label, min, max, field) => {
  const n = v === '' || v === null || v === undefined ? 0 : Number(v);
  if (!Number.isInteger(n) || n < min || n > max) bad(`${label} must be a whole number from ${min} to ${max}.`, field);
  return n;
};
const listOf = (v, label, field) => {
  if (v === undefined || v === null || v === '') return [];
  if (typeof v === 'string') return csv(v);
  if (!Array.isArray(v) || v.some(x => !['string', 'number'].includes(typeof x))) bad(`${label} must be a list.`, field);
  return v.map(x => String(x).trim()).filter(Boolean);
};

function readSessions(raw, event) {
  if (!Array.isArray(raw) || !raw.length) bad('Add at least one session with a start and end time.', 'sessions');
  if (raw.length > 30) bad('An event can have at most 30 sessions.', 'sessions');
  const known = new Map((event ? E.sessionsOf(event.id) : []).map(s => [s.id, s]));
  const out = raw.map((s, i) => {
    const n = raw.length > 1 ? `Session ${i + 1}` : 'The session';
    if (!s || typeof s !== 'object') bad('Each session needs a start and an end.', 'sessions');
    if (!isTime(s.starts_at) || !isTime(s.ends_at)) bad(`${n} needs a start and an end time.`, 'sessions');
    if (s.ends_at <= s.starts_at) bad(`${n} must end after it starts.`, 'sessions');
    if (E.at(s.ends_at) - E.at(s.starts_at) > 72 * 3600000) bad(`${n} is longer than three days. Split it into one session per day.`, 'sessions');
    const old = s.id ? known.get(Number(s.id)) : null;
    if (s.id && !old) bad('One of the sessions does not belong to this event. Reload the page.', 'sessions');
    return { id: old?.id || null, title: text(s.title, 'Session title', 120, 'sessions'), starts_at: s.starts_at, ends_at: s.ends_at, venue: text(s.venue, 'Session venue', 200, 'sessions') };
  }).sort((a, b) => (a.starts_at < b.starts_at ? -1 : 1));
  for (let i = 1; i < out.length; i++) if (out[i].starts_at < out[i - 1].ends_at) bad('Two sessions overlap. Each needs its own time.', 'sessions');
  if (new Set(out.filter(s => s.id).map(s => s.id)).size !== out.filter(s => s.id).length) bad('A session appears twice. Reload the page.', 'sessions');
  return out;
}

function readSkills(raw) {
  const skills = new Map();
  for (const s of listOf(raw, 'Skills', 'skills')) {
    const skill = text(s, 'A skill', 60, 'skills');
    const canonical = canonicalSkill(skill);
    if (canonical && !skills.has(canonical)) skills.set(canonical, skill);
  }
  if (skills.size > 15) bad('Choose at most 15 skills.', 'skills');
  return [...skills].map(([canonical, skill]) => ({ canonical, skill }));
}

/** Checks the form and returns { row, sessions, skills, external } ready to save. */
function readEvent(body, user, event = null) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) bad('Send the event details.');
  if (event) {
    const allowed = editableFields(user, event);
    const blocked = Object.keys(body).filter(k => FIELDS.includes(k) && !allowed.includes(k));
    if (blocked.length) E.refuse(409, event.status === 'completed' ? 'The event is over, so only its certificate details can be changed.' : 'This event is approved. Only the venue, meeting link, deadline and places can be changed. Ask an admin for anything else.', { fields: blocked });
  }
  const pick = (key, fallback) => (body[key] !== undefined ? body[key] : event ? event[key] : fallback);
  const row = {};
  row.title = text(pick('title', ''), 'Title', 150, 'title').replace(/\s+/g, ' ');
  if (row.title.length < 5) bad('Give the event a title of at least 5 characters.', 'title');
  row.category_id = Number(pick('category_id', 0));
  const category = Number.isInteger(row.category_id) && db.prepare('SELECT * FROM event_categories WHERE id = ?').get(row.category_id);
  if (!category || (!category.is_active && category.id !== event?.category_id)) bad('Choose a category.', 'category_id');
  row.summary = text(pick('summary', ''), 'Short summary', 300, 'summary');
  row.description = text(pick('description', ''), 'Description', 8000, 'description');
  row.mode = pick('mode', 'campus');
  if (!['campus', 'online', 'hybrid'].includes(row.mode)) bad('Choose on campus, online or hybrid.', 'mode');
  row.venue = text(pick('venue', ''), 'Venue', 200, 'venue');
  row.meeting_url = url(pick('meeting_url', ''), 'Meeting link', 'meeting_url');
  row.capacity = whole(pick('capacity', 0), 'Places', 0, 100000, 'capacity');
  if (event && row.capacity && row.capacity < event.registered) bad(`${event.registered} students already have a place, so there cannot be fewer places than that.`, 'capacity');
  row.waitlist_enabled = pick('waitlist_enabled', true) ? 1 : 0;
  row.waitlist_limit = whole(pick('waitlist_limit', 0), 'Waiting list size', 0, 100000, 'waitlist_limit');
  const departments = [...new Set(listOf(pick('allowed_departments', ''), 'Departments', 'allowed_departments'))];
  if (departments.some(d => !DEPARTMENTS.includes(d))) bad('Choose departments from the list.', 'allowed_departments');
  row.allowed_departments = departments.join(',');
  const batches = [...new Set(listOf(pick('allowed_batches', ''), 'Batches', 'allowed_batches'))];
  if (batches.some(b => !/^20\d{2}$/.test(b))) bad('A batch is a year, such as 2027.', 'allowed_batches');
  row.allowed_batches = batches.sort().join(',');
  row.min_cgpa = Number(pick('min_cgpa', 0) || 0);
  if (!(row.min_cgpa >= 0 && row.min_cgpa <= 10)) bad('CGPA must be between 0 and 10.', 'min_cgpa');
  row.eligibility_note = text(pick('eligibility_note', ''), 'Eligibility note', 500, 'eligibility_note');
  row.target_roles = [...new Set(listOf(pick('target_roles', ''), 'Job roles', 'target_roles').map(r => text(r, 'A job role', 60, 'target_roles')))].slice(0, 10).join(',');
  row.min_attendance_pct = whole(pick('min_attendance_pct', 75), 'Attendance needed', 1, 100, 'min_attendance_pct');
  row.signatory_name = text(pick('signatory_name', ''), 'Signatory name', 100, 'signatory_name');
  row.signatory_title = text(pick('signatory_title', ''), 'Signatory title', 100, 'signatory_title');

  row.is_external = pick('is_external', false) ? 1 : 0;
  row.registration_mode = row.is_external ? pick('registration_mode', 'portal') : 'portal';
  if (!['portal', 'external'].includes(row.registration_mode)) bad('Choose where students register.', 'registration_mode');
  // Without registrations here there is no attendance here, and so no certificate.
  row.certificate_enabled = row.registration_mode === 'portal' && pick('certificate_enabled', true) ? 1 : 0;
  if (event && row.registration_mode !== event.registration_mode && event.registered + event.waitlisted) bad('Students have already registered here, so registration cannot move to another website.', 'registration_mode');

  // A company's events are always its own; only an admin names a host company for others.
  if (user.role === 'recruiter') row.company_id = E.companyOf(user.id).id;
  else if (user.role === 'admin') {
    row.company_id = Number(pick('company_id', null)) || null;
    if (row.company_id && !db.prepare('SELECT 1 FROM companies WHERE id = ?').get(row.company_id)) bad('Choose a company from the list.', 'company_id');
  } else row.company_id = event?.company_id || null;

  let external = null;
  if (row.is_external) {
    const x = body.external && typeof body.external === 'object' ? body.external : event || {};
    external = {
      external_type: x.external_type, organiser: text(x.organiser, 'Organiser', 150, 'organiser'),
      source_url: url(x.source_url, 'Event page', 'source_url'), registration_url: url(x.registration_url, 'Registration page', 'registration_url')
    };
    if (!Object.hasOwn(E.EXTERNAL_TYPES, external.external_type || '')) bad('Choose the type of external event.', 'external_type');
    if (external.organiser.length < 2) bad('Enter who organises this event.', 'organiser');
    if (!external.source_url) bad('Enter the address of the event\'s own page, so it can be checked.', 'source_url');
  }

  const sessions = body.sessions !== undefined || !event ? readSessions(body.sessions, event) : null;
  const span = sessions || (event ? E.sessionsOf(event.id) : []);
  row.starts_at = span[0].starts_at;
  row.ends_at = span[span.length - 1].ends_at;
  // Moving the start earlier takes an untouched deadline with it.
  row.reg_deadline = pick('reg_deadline', row.starts_at) || row.starts_at;
  if (!isTime(row.reg_deadline)) bad('Enter the registration deadline as a date and time.', 'reg_deadline');
  if (row.reg_deadline > row.starts_at) {
    if (body.reg_deadline) bad('Registration must close before the event starts.', 'reg_deadline');
    row.reg_deadline = row.starts_at;
  }
  if (event?.status === 'published' && sessions) {
    const old = new Map(E.sessionsOf(event.id).map(s => [s.id, s]));
    if (sessions.some(s => { const o = old.get(s.id); return (!o || o.starts_at !== s.starts_at) && s.starts_at <= E.local(); })) bad('A session cannot be moved into the past.', 'sessions');
  }
  return { row, sessions, skills: body.skills !== undefined || !event ? readSkills(body.skills) : null, external };
}

function saveSessions(eventId, sessions, title) {
  const old = E.sessionsOf(eventId);
  const marked = new Set(db.prepare('SELECT DISTINCT a.session_id AS id FROM event_attendance a JOIN event_sessions s ON s.id = a.session_id WHERE s.event_id = ?').all(eventId).map(r => r.id));
  for (const o of old) {
    const now = sessions.find(s => s.id === o.id);
    if (marked.has(o.id) && (!now || now.starts_at !== o.starts_at || now.ends_at !== o.ends_at)) E.refuse(409, `Attendance is already recorded for "${o.title}", so it cannot be moved or removed.`, { field: 'sessions' });
    if (!now) db.prepare('DELETE FROM event_sessions WHERE id = ?').run(o.id);
  }
  sessions.forEach((s, i) => {
    const name = s.title || (sessions.length > 1 ? `Session ${i + 1}` : title);
    if (s.id) db.prepare('UPDATE event_sessions SET title = ?, starts_at = ?, ends_at = ?, venue = ? WHERE id = ?').run(name, s.starts_at, s.ends_at, s.venue, s.id);
    else db.prepare('INSERT INTO event_sessions (event_id, title, starts_at, ends_at, venue, qr_secret) VALUES (?, ?, ?, ?, ?, ?)').run(eventId, name, s.starts_at, s.ends_at, s.venue, E.newSecret());
  });
}

/** Creates (no event given) or updates. Returns { id, notified }. */
const saveEvent = db.transaction((form, user, event = null) => {
  const { row, sessions, skills, external } = form;
  const keys = Object.keys(row);
  let id = event?.id;
  const before = event && JSON.stringify([E.sessionsOf(id), event.venue, event.mode, event.meeting_url]);
  if (event) {
    db.prepare(`UPDATE events SET ${keys.map(k => `${k} = @${k}`).join(', ')}, updated_at = datetime('now') WHERE id = @id`).run({ ...row, id });
  } else {
    id = Number(db.prepare(`INSERT INTO events (${keys.join(', ')}, created_by, created_role) VALUES (${keys.map(k => `@${k}`).join(', ')}, @created_by, @created_role)`)
      .run({ ...row, created_by: user.id, created_role: user.role }).lastInsertRowid);
    E.setStatus({ id, status: null }, 'draft', 'created', user);
  }
  if (sessions) saveSessions(id, sessions, row.title);
  if (skills) {
    db.prepare('DELETE FROM event_skills WHERE event_id = ?').run(id);
    for (const s of skills) db.prepare('INSERT INTO event_skills (event_id, skill, canonical) VALUES (?, ?, ?)').run(id, s.skill, s.canonical);
  }
  if (external) {
    db.prepare(`INSERT INTO external_event_submissions (event_id, external_type, organiser, source_url, registration_url, submitted_by) VALUES (@id, @external_type, @organiser, @source_url, @registration_url, @by)
      ON CONFLICT (event_id) DO UPDATE SET external_type = excluded.external_type, organiser = excluded.organiser, source_url = excluded.source_url, registration_url = excluded.registration_url`).run({ ...external, id, by: user.id });
  } else if (!row.is_external) db.prepare('DELETE FROM external_event_submissions WHERE event_id = ?').run(id);
  if (!event) return { id, notified: 0 };

  E.recomputeCompletion(id);
  E.promoteWaitlist(id);
  const after = E.getEvent(id);
  let notified = 0;
  if (event.status === 'published' && before !== JSON.stringify([E.sessionsOf(id), after.venue, after.mode, after.meeting_url])) {
    notified = E.broadcast(after, E.participants(id, ['registered', 'waitlisted']), {
      kind: 'update', title: `Changed: ${after.title}`, body: `The time, place or meeting link has changed. It now starts on ${E.readable(after.starts_at)}. Open the event for the details.`, sentBy: user.id
    });
  }
  return { id, notified };
});

/** What still has to be filled in before an event can go for review or be published. */
function missingForPublish(event) {
  const missing = [];
  if (!event.summary) missing.push('Write a short summary.');
  if (event.starts_at <= E.local()) missing.push('Choose a start time in the future.');
  if (event.registration_mode === 'portal' && event.reg_deadline <= E.local()) missing.push('Choose a registration deadline in the future.');
  if (event.mode !== 'online' && !event.venue && E.sessionsOf(event.id).some(s => !s.venue)) missing.push('Enter the venue.');
  if (event.mode === 'online' && event.registration_mode === 'portal' && !event.meeting_url) missing.push('Enter the meeting link.');
  return missing;
}

module.exports = { readEvent, saveEvent, missingForPublish, OPERATIONAL, FIELDS, AFTERWARDS };
