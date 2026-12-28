'use strict';
/**
 * Career Development & Events Center — MESKC Placement Portal
 * NEVER run this against your real database. Set up and run it exactly as
 * described at the top of offers-reminders.test.js, with this file's name.
 * Reset the copy (make-test-copy.js) and restart the server before each run.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');

const BASE = (process.env.QA_BASE_URL || '').replace(/\/$/, '');
const DB_FILE = process.env.QA_DB_PATH ? path.resolve(process.env.QA_DB_PATH) : '';
if (!BASE || !DB_FILE || DB_FILE === path.resolve(__dirname, '..', 'data', 'placement.db')) throw new Error('Set QA_BASE_URL and QA_DB_PATH to a throwaway copy.');
process.env.DB_PATH = DB_FILE;
process.env.UPLOAD_DIR = path.join(path.dirname(DB_FILE), 'uploads');
const db = require('../server/db');
const E = require('../server/utils/events');
const { runReminders } = require('../server/utils/reminders');

const tok = {}; const uid = {};
async function call(who, method, url, body) {
  const form = body instanceof FormData;
  const r = await fetch(`${BASE}/api${url}`, { method, headers: { ...(tok[who] ? { Authorization: `Bearer ${tok[who]}` } : {}), ...(body && !form ? { 'Content-Type': 'application/json' } : {}) }, body: body ? (form ? body : JSON.stringify(body)) : undefined });
  const buf = Buffer.from(await r.arrayBuffer()); const text = buf.toString('utf8');
  let json = null; try { json = JSON.parse(text); } catch (_) { /* a file */ }
  return { status: r.status, json, text, buf, headers: r.headers };
}
const ok = async (status, ...args) => { const r = await call(...args); assert.equal(r.status, status, `${args.slice(0, 3).join(' ')} -> ${r.status} ${r.text.slice(0, 300)}`); return r.json || r; };
const inMin = (m) => E.local(new Date(Date.now() + m * 60000));
const DAY = 1440;
const cat = (slug) => db.prepare('SELECT id FROM event_categories WHERE slug = ?').get(slug).id;
const form = (extra = {}) => ({
  title: 'QA Workshop on SQL', category_id: cat('workshops'), summary: 'Hands-on SQL for beginners.', description: 'Bring a laptop.', mode: 'campus', venue: 'Lab 1',
  sessions: [{ title: 'Day one', starts_at: inMin(3 * DAY), ends_at: inMin(3 * DAY + 120) }], reg_deadline: inMin(2 * DAY), capacity: 0, skills: ['SQL', 'Database design'], ...extra
});
const grant = (key, on = 1) => db.prepare('INSERT INTO officer_permissions (officer_id, permission_key, granted) VALUES (?, ?, ?) ON CONFLICT (officer_id, permission_key) DO UPDATE SET granted = excluded.granted').run(uid.officer, key, on);
const make = async (who, extra) => (await ok(201, who, 'POST', '/events/manage', form(extra))).id;
const live = async (extra) => { const id = await make('admin', extra); await ok(200, 'admin', 'POST', `/events/manage/${id}/publish`, { notify: false }); return id; };
/** Moves an event's sessions in time, as if the days had passed. */
const move = (id, spans) => {
  E.sessionsOf(id).forEach((s, i) => db.prepare('UPDATE event_sessions SET starts_at = ?, ends_at = ? WHERE id = ?').run(inMin(spans[i][0]), inMin(spans[i][1]), s.id));
  db.prepare('UPDATE events SET starts_at = ?, ends_at = ?, reg_deadline = ? WHERE id = ?').run(inMin(spans[0][0]), inMin(spans.at(-1)[1]), inMin(spans[0][0] - 5), id);
};
const notes = (who, like) => db.prepare('SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND title LIKE ?').get(uid[who], like).n;
const regId = (event, who) => db.prepare('SELECT id FROM event_registrations WHERE event_id = ? AND student_id = ?').get(event, uid[who]).id;

test.before(async () => {
  const login = async (who, email) => { const r = await call('_', 'POST', '/auth/login', { email, password: 'meskc@2026' }); assert.equal(r.status, 200, email); tok[who] = r.json.token; uid[who] = r.json.user.id; };
  for (const [w, m] of [['admin', 'placement@meskc.ac.in'], ['officer', 'cao@meskc.ac.in'], ['rec', 'hr@prodevinfo.com'], ['other', 'hiring@southledger.co.in']]) await login(w, m);
  const st = db.prepare("SELECT u.email FROM users u JOIN students s ON s.user_id = u.id WHERE u.status = 'active' AND s.department IS NOT NULL AND u.email LIKE 'student%@meskc.ac.in' ORDER BY u.id LIMIT 5").all();
  for (const [i, s] of st.entries()) await login(`s${i}`, s.email);
});

test('EV-01 every route needs a sign-in and the right role', async () => {
  for (const u of ['/events', '/events/overview', '/events/me/registrations', '/events/manage', '/events/manage/overview', '/events/manage/analytics']) assert.equal((await call('_', 'GET', u)).status, 401, u);
  for (const u of ['/events/manage', '/events/manage/overview', '/events/manage/approvals', '/events/manage/analytics', '/events/manage/certificates']) assert.equal((await call('s0', 'GET', u)).status, 403, u);
  for (const u of ['/events/manage/approvals', '/events/manage/categories', '/events/manage/certificates']) assert.equal((await call('rec', 'GET', u)).status, 403, u);
  for (const u of ['/events', '/events/overview', '/events/me/activities']) assert.equal((await call('admin', 'GET', u)).status, 403, u);
  assert.equal((await call('s0', 'POST', '/events/manage', form())).status, 403);
});

test('EV-02 an officer can do nothing until permission is granted', async () => {
  for (const k of ['manage_events', 'issue_event_certificates', 'view_event_analytics']) grant(k, 0);
  assert.equal((await call('officer', 'POST', '/events/manage', form())).status, 403);
  assert.equal((await call('officer', 'GET', '/events/manage/analytics')).status, 403);
  assert.equal((await call('officer', 'GET', '/events/manage/certificates')).status, 403);
  assert.deepEqual((await ok(200, 'officer', 'GET', '/events/manage')).events, []);
  grant('manage_events');
});

test('EV-03 bad input is refused with 400', async () => {
  const S = (a, b, x = {}) => [{ starts_at: a, ends_at: b, ...x }];
  for (const extra of [{ title: 'ab' }, { title: { a: 1 } }, { category_id: 9999 }, { category_id: 'x' }, { mode: 'moon' }, { sessions: [] }, { sessions: 'x' }, { sessions: [null] }, { sessions: S('2027-02-30T10:00', '2027-02-30T11:00') },
    { sessions: S(inMin(500), inMin(400)) }, { sessions: [...S(inMin(500), inMin(600)), ...S(inMin(550), inMin(700))] }, { capacity: -1 }, { capacity: 1.5 }, { capacity: 'many' }, { min_cgpa: 11 }, { allowed_departments: ['Magic'] }, { allowed_batches: ['x'] },
    { meeting_url: 'javascript:alert(1)' }, { min_attendance_pct: 0 }, { min_attendance_pct: 101 }, { reg_deadline: inMin(9 * DAY) }, { reg_deadline: 'soon' }, { is_external: true }, { company_id: 99999 }, { skills: Array.from({ length: 16 }, (_, i) => `Skill${i}`) }, { summary: 'x'.repeat(301) }]) {
    const r = await call('admin', 'POST', '/events/manage', form(extra)); assert.equal(r.status, 400, `${JSON.stringify(extra).slice(0, 80)} -> ${r.status} ${r.text}`);
  }
  for (const u of ['/events/abc', '/events/99999', '/events/me/nope']) assert.equal((await call('s0', 'GET', u)).status, 404, u);
});

let flow;
test('EV-04 approval workflow: draft, submit, changes, approve, publish', async () => {
  flow = await make('officer', { title: 'QA Approval Seminar', category_id: cat('seminars') });
  assert.equal((await call('s0', 'GET', `/events/${flow}`)).status, 404, 'students never see a draft');
  assert.equal((await call('officer', 'POST', `/events/manage/${flow}/publish`)).status, 409, 'not without approval');
  assert.equal((await call('officer', 'POST', `/events/manage/${flow}/review`, { decision: 'approve' })).status, 403);
  const before = notes('admin', 'Event to approve%');
  await ok(200, 'officer', 'POST', `/events/manage/${flow}/submit`);
  assert.equal(notes('admin', 'Event to approve%'), before + 1);
  assert.equal((await call('officer', 'PUT', `/events/manage/${flow}`, { title: 'Sneaky change' })).status, 409, 'locked during review');
  assert.equal((await call('admin', 'POST', `/events/manage/${flow}/review`, { decision: 'changes' })).status, 400, 'needs a note');
  await ok(200, 'admin', 'POST', `/events/manage/${flow}/review`, { decision: 'changes', note: 'Add the agenda please.' });
  assert.equal(notes('officer', 'Changes requested%'), 1);
  await ok(200, 'officer', 'PUT', `/events/manage/${flow}`, { description: 'Agenda: one, two.' });
  await ok(200, 'officer', 'POST', `/events/manage/${flow}/submit`);
  await ok(200, 'admin', 'POST', `/events/manage/${flow}/review`, { decision: 'approve' });
  assert.equal((await call('s0', 'GET', `/events/${flow}`)).status, 404, 'approved is not yet published');
  assert.equal((await call('officer', 'PUT', `/events/manage/${flow}`, { title: 'Something else entirely' })).status, 409, 'approved content is fixed');
  await ok(200, 'officer', 'PUT', `/events/manage/${flow}`, { venue: 'Seminar hall' });
  const p = await ok(200, 'officer', 'POST', `/events/manage/${flow}/publish`);
  assert.match(p.message, /notified/);
  assert.ok(notes('s0', 'New: QA Approval%') === 1);
  await ok(200, 's0', 'GET', `/events/${flow}`);
  const steps = (await ok(200, 'officer', 'GET', `/events/manage/${flow}`)).history.map(h => h.action).reverse();
  assert.deepEqual(steps, ['created', 'submitted', 'changes_requested', 'submitted', 'approved', 'published']);
});

test('EV-05 a rejected event stays hidden; withdraw returns it to draft; incomplete events cannot go out', async () => {
  const a = await make('officer', { title: 'QA Rejected event' });
  await ok(200, 'officer', 'POST', `/events/manage/${a}/submit`);
  await ok(200, 'officer', 'POST', `/events/manage/${a}/withdraw`);
  await ok(200, 'officer', 'POST', `/events/manage/${a}/submit`);
  await ok(200, 'admin', 'POST', `/events/manage/${a}/review`, { decision: 'reject', note: 'Not suitable.' });
  assert.equal((await call('s0', 'GET', `/events/${a}`)).status, 404);
  await ok(200, 'officer', 'DELETE', `/events/manage/${a}`);
  const b = await make('admin', { title: 'QA Incomplete', summary: '', venue: '' });
  const r = await call('admin', 'POST', `/events/manage/${b}/publish`); assert.equal(r.status, 409); assert.equal(r.json.missing.length, 2);
});

test('EV-06 recruiters: own company only, always reviewed, never another company', async () => {
  const id = await make('rec', { title: 'QA Company Webinar', category_id: cat('webinars'), mode: 'online', venue: '', meeting_url: 'https://meet.example/qa', company_id: 1 });
  assert.equal(db.prepare('SELECT company_id FROM events WHERE id = ?').get(id).company_id, E.companyOf(uid.rec).id, 'the host is always their own company');
  assert.equal((await call('rec', 'POST', `/events/manage/${id}/publish`)).status, 409);
  for (const [m, u, b] of [['GET', ''], ['PUT', '', { venue: 'x' }], ['DELETE', ''], ['GET', '/registrations'], ['GET', '/registrations.csv'], ['GET', '/attendance'], ['POST', '/submit'], ['GET', '/report.pdf'], ['GET', '/feedback']]) {
    assert.equal((await call('other', m, `/events/manage/${id}${u}`, b)).status, 404, `${m} ${u}`);
    assert.equal((await call('rec', m, `/events/manage/${flow}${u}`, b)).status, 404, `college event ${m} ${u}`);
  }
  await ok(200, 'rec', 'POST', `/events/manage/${id}/submit`);
  await ok(200, 'admin', 'POST', `/events/manage/${id}/review`, { decision: 'approve', publish: true, notify: false });
  // Privacy: one student agrees to share, one does not.
  await ok(201, 's0', 'POST', `/events/${id}/register`, { share_profile: true });
  await ok(201, 's1', 'POST', `/events/${id}/register`, {});
  const seen = (await ok(200, 'rec', 'GET', `/events/manage/${id}/registrations`)).registrations;
  const names = [0, 1].map(i => db.prepare('SELECT u.name, u.email, s.roll_no FROM users u JOIN students s ON s.user_id = u.id WHERE u.id = ?').get(uid[`s${i}`]));
  assert.equal(seen[0].name, names[0].name); assert.equal(seen[1].name, 'Participant 2');
  for (const u of ['/registrations', '/registrations.csv', '/attendance', '/attendance/log']) {
    const t = (await call('rec', 'GET', `/events/manage/${id}${u}`)).text;
    for (const secret of [names[1].name, names[0].email, names[1].email, names[0].roll_no, names[1].roll_no, 'student_id', 'cgpa', 'phone']) assert.ok(!t.includes(String(secret)), `${u} leaks ${secret}`);
  }
  assert.equal((await call('rec', 'GET', `/events/manage/${id}/certificates`)).status, 403);
  assert.equal((await call('rec', 'POST', `/events/manage/${id}/certificates`, {})).status, 403);
  // The meeting link is for confirmed participants.
  assert.equal((await ok(200, 's0', 'GET', `/events/${id}`)).event.meeting_url, 'https://meet.example/qa');
  const out = await call('s2', 'GET', `/events/${id}`); assert.ok(!out.text.includes('meet.example')); assert.equal(out.json.event.has_meeting, true);
  assert.ok(!(await call('s2', 'GET', '/events')).text.includes('meet.example'));
});

test('EV-07 places, waiting list, duplicates and cancelling', async () => {
  const id = await live({ title: 'QA Small Workshop', capacity: 1, waitlist_limit: 2 });
  assert.equal((await ok(201, 's0', 'POST', `/events/${id}/register`)).status, 'registered');
  assert.equal((await call('s0', 'POST', `/events/${id}/register`)).status, 409, 'no duplicate');
  // Three at once for two waiting places.
  const all = await Promise.all(['s1', 's2', 's3'].map(s => call(s, 'POST', `/events/${id}/register`)));
  assert.deepEqual(all.map(r => r.status).sort(), [201, 201, 409]);
  const e = E.getEvent(id); assert.equal(e.registered, 1); assert.equal(e.waitlisted, 2);
  const first = db.prepare("SELECT student_id FROM event_registrations WHERE event_id = ? AND status = 'waitlisted' ORDER BY queued_at, id").get(id).student_id;
  const who = Object.keys(uid).find(k => uid[k] === first);
  await ok(200, 's0', 'DELETE', `/events/${id}/register`);
  assert.equal(E.getRegistration(id, first).status, 'registered', 'the first in line moves up');
  assert.equal(notes(who, 'You have a place: QA Small%'), 1);
  assert.equal((await call('admin', 'PUT', `/events/manage/${id}`, { capacity: 0 })).status, 200);
  assert.equal(E.getEvent(id).waitlisted, 0, 'more places empty the waiting list');
  await ok(200, 'admin', 'POST', `/events/manage/${id}/registrations/${regId(id, who)}`, { action: 'remove' });
  assert.equal((await call(who, 'POST', `/events/${id}/register`)).status, 403, 'a removed student cannot slip back in');
  await ok(200, 'admin', 'POST', `/events/manage/${id}/registrations/${regId(id, who)}`, { action: 'confirm' });
  assert.equal((await call('admin', 'PUT', `/events/manage/${id}`, { capacity: 1 })).status, 400, 'not below those registered');
  assert.equal((await call('admin', 'DELETE', `/events/manage/${id}`)).status, 409);
  await ok(200, 'admin', 'POST', `/events/manage/${id}/cancel`, { reason: 'Trainer is unwell.' });
  assert.equal(notes(who, 'Cancelled: QA Small%'), 1);
  assert.equal((await call('s4', 'POST', `/events/${id}/register`)).status, 404);
});

test('EV-08 eligibility and deadlines are enforced by the server', async () => {
  const dept = db.prepare('SELECT department FROM students WHERE user_id = ?').get(uid.s0).department;
  const otherDept = dept === 'Hindi' ? 'Arabic' : 'Hindi';
  const id = await live({ title: 'QA Restricted', allowed_departments: [otherDept] });
  const r = await call('s0', 'POST', `/events/${id}/register`); assert.equal(r.status, 403); assert.equal(r.json.checks[0].ok, false);
  assert.ok(!(await ok(200, 's0', 'GET', '/events?q=QA+Restricted&eligible=true')).total);
  const late = await live({ title: 'QA Closed' });
  db.prepare('UPDATE events SET reg_deadline = ? WHERE id = ?').run(inMin(-5), late);
  assert.equal((await call('s0', 'POST', `/events/${late}/register`)).status, 409);
});

let ws;
test('EV-09 check-in: signed, short-lived, registered students only, once', async () => {
  ws = await live({ title: 'QA Two-day Workshop', sessions: [{ title: 'Day one', starts_at: inMin(3 * DAY), ends_at: inMin(3 * DAY + 60) }, { title: 'Day two', starts_at: inMin(4 * DAY), ends_at: inMin(4 * DAY + 60) }], min_attendance_pct: 100 });
  for (const s of ['s0', 's1', 's2']) await ok(201, s, 'POST', `/events/${ws}/register`);
  const [d1, d2] = E.sessionsOf(ws);
  const closed = await ok(200, 'admin', 'GET', `/events/manage/${ws}/sessions/${d1.id}/code`); assert.equal(closed.open, false); assert.equal(closed.code, undefined);
  move(ws, [[-10, 50], [DAY, DAY + 60]]);
  const c = await ok(200, 'admin', 'GET', `/events/manage/${ws}/sessions/${d1.id}/code`); assert.equal(c.open, true); assert.match(c.qr, /<svg/);
  assert.equal((await call('s0', 'GET', `/events/manage/${ws}/sessions/${d1.id}/code`)).status, 403, 'students cannot fetch the code');
  assert.ok(!(await call('admin', 'GET', `/events/manage/${ws}`)).text.includes('qr_secret'));
  const full = db.prepare('SELECT * FROM event_sessions WHERE id = ?').get(d1.id);
  const { token } = E.currentCode(full);
  for (const bad of ['1.2.3', `${token.slice(0, -2)}xx`, token.replace(`${d1.id}.`, `${d2.id}.`), `${d1.id}.${Number(token.split('.')[1]) - 5}.${token.split('.')[2]}`]) assert.equal((await call('s0', 'POST', '/events/checkin', { token: bad })).status, 400, bad);
  assert.equal((await call('s3', 'POST', '/events/checkin', { token })).status, 403, 'not registered');
  assert.equal((await call('admin', 'POST', '/events/checkin', { token })).status, 403);
  await ok(201, 's0', 'POST', '/events/checkin', { token });
  assert.equal((await call('s0', 'POST', '/events/checkin', { token })).status, 409, 'once only');
  await ok(201, 's1', 'POST', '/events/checkin', { event_id: ws, code: c.code.toLowerCase() });
  assert.equal((await call('s0', 'DELETE', `/events/${ws}/register`)).status, 409, 'not after checking in');
  const next = E.currentCode(db.prepare('SELECT * FROM event_sessions WHERE id = ?').get(d2.id));
  assert.equal((await call('s1', 'POST', '/events/checkin', { token: next.token })).status, 409, 'tomorrow\'s session is not open');
  await ok(200, 'admin', 'POST', `/events/manage/${ws}/sessions/${d1.id}/reset`);
  assert.equal((await call('s2', 'POST', '/events/checkin', { token })).status, 400, 'a replaced code is dead');
});

test('EV-10 corrections need a reason and are logged', async () => {
  const [d1] = E.sessionsOf(ws); const reg = regId(ws, 's1'); const url = `/events/manage/${ws}/sessions/${d1.id}/attendance`;
  assert.equal((await call('admin', 'PUT', url, { registration_id: reg, status: 'absent' })).status, 400);
  await ok(200, 'admin', 'PUT', url, { registration_id: reg, status: 'absent', reason: 'Left at once.' });
  await ok(200, 'admin', 'PUT', url, { registration_id: reg, status: 'present', reason: 'Came back later.' });
  await ok(200, 'admin', 'PUT', url, { registration_id: regId(ws, 's2'), status: 'absent' });
  assert.equal((await call('officer', 'PUT', url, { registration_id: reg, status: 'absent', reason: 'Not mine to change.' })).status, 403);
  assert.equal((await call('admin', 'PUT', url, { registration_id: 999999, status: 'present' })).status, 404);
  const { log } = await ok(200, 'admin', 'GET', `/events/manage/${ws}/attendance/log`);
  assert.equal(log.length, 5); assert.equal(log[1].reason, 'Came back later.'); assert.equal(log.at(-1).by, 'Self check-in');
});

test('EV-11 completion, certificates, verification and revoking', async () => {
  const [, d2] = E.sessionsOf(ws);
  assert.equal((await call('admin', 'POST', `/events/manage/${ws}/certificates`, { signatory_name: 'Dr A Test', signatory_title: 'Principal' })).status, 409, 'not before the end');
  move(ws, [[-DAY, -DAY + 60], [-20, 40]]);
  await ok(201, 's0', 'POST', '/events/checkin', { token: E.currentCode(db.prepare('SELECT * FROM event_sessions WHERE id = ?').get(d2.id)).token });
  move(ws, [[-DAY, -DAY + 60], [-90, -30]]);
  assert.equal((await ok(200, 's0', 'GET', `/events/${ws}`)).event.status, 'completed', 'closes by itself');
  assert.equal(notes('s0', 'How was QA Two-day%'), 1); assert.equal(notes('s2', 'How was QA Two-day%'), 0);
  assert.equal((await call('admin', 'POST', `/events/manage/${ws}/certificates`, {})).status, 400, 'needs a signatory');
  assert.equal((await call('admin', 'POST', `/events/manage/${ws}/certificates`, { student_ids: [uid.s1], signatory_name: 'Dr A Test', signatory_title: 'Principal' })).status, 409, 'one of two sessions is not enough');
  assert.equal((await call('officer', 'POST', `/events/manage/${ws}/certificates`, {})).status, 403, 'needs the permission');
  assert.equal((await ok(201, 'admin', 'POST', `/events/manage/${ws}/certificates`, { signatory_name: 'Dr A Test', signatory_title: 'Principal' })).issued, 1);
  assert.equal((await call('admin', 'POST', `/events/manage/${ws}/certificates`, {})).status, 409, 'no duplicates');
  const [c] = (await ok(200, 's0', 'GET', '/events/me/certificates')).certificates; assert.match(c.certificate_code, /^MEVT-\d{4}-/);
  const pdf = await call('s0', 'GET', `/events/certificates/${c.certificate_code}/pdf`); assert.equal(pdf.buf.subarray(0, 5).toString(), '%PDF-');
  fs.writeFileSync(path.join(path.dirname(DB_FILE), 'event-certificate.pdf'), pdf.buf);
  for (const w of ['s1', 'rec', 'officer']) assert.equal((await call(w, 'GET', `/events/certificates/${c.certificate_code}/pdf`)).status, 404, w);
  const v = await ok(200, '_', 'GET', `/events/verify/${c.certificate_code.toLowerCase()}`); assert.equal(v.valid, true); assert.ok(!JSON.stringify(v).includes('student_id') && !JSON.stringify(v).includes('roll'));
  assert.equal((await call('_', 'GET', '/events/verify/MEVT-2026-AAAAAAAAAA')).status, 404);
  // Skills are verified only for the one who completed it.
  const act = await ok(200, 's0', 'GET', '/events/me/activities'); assert.deepEqual(act.verified_skills.map(s => s.skill).sort(), ['Database design', 'SQL']); assert.equal(act.counts.workshops, 1); assert.equal(act.counts.certificates, 1);
  assert.equal((await ok(200, 's1', 'GET', '/events/me/activities')).verified_skills.length, 0);
  // Correcting the attendance later flags the certificate.
  await ok(200, 'admin', 'PUT', `/events/manage/${ws}/sessions/${d2.id}/attendance`, { registration_id: regId(ws, 's0'), status: 'absent', reason: 'Signed for a friend.' });
  assert.ok((await ok(200, 'admin', 'GET', `/events/manage/certificates?q=${c.certificate_code}`)).certificates[0].warning);
  assert.equal((await call('admin', 'POST', `/events/manage/certificates/${c.certificate_code}/revoke`, {})).status, 400);
  await ok(200, 'admin', 'POST', `/events/manage/certificates/${c.certificate_code}/revoke`, { reason: 'Attendance was wrong.' });
  assert.equal((await ok(200, '_', 'GET', `/events/verify/${c.certificate_code}`)).valid, false);
  assert.equal((await call('s0', 'GET', `/events/certificates/${c.certificate_code}/pdf`)).status, 409);
  await ok(200, 'admin', 'PUT', `/events/manage/${ws}/sessions/${d2.id}/attendance`, { registration_id: regId(ws, 's0'), status: 'present', reason: 'Checked with the trainer.' });
  assert.equal((await call('admin', 'POST', `/events/manage/${ws}/certificates`, {})).status, 409, 'a revoked one is not replaced by accident');
  await ok(201, 'admin', 'POST', `/events/manage/${ws}/certificates`, { student_ids: [uid.s0] });
  assert.equal((await ok(200, 'admin', 'GET', `/events/manage/certificates/check/${c.certificate_code}`)).checks.length, 3);
});

test('EV-12 feedback only from those who attended', async () => {
  assert.equal((await call('s2', 'PUT', `/events/${ws}/feedback`, { rating: 5 })).status, 403);
  assert.equal((await call('s0', 'PUT', `/events/${ws}/feedback`, { rating: 6 })).status, 400);
  await ok(200, 's0', 'PUT', `/events/${ws}/feedback`, { rating: 3, comment: 'Fine' });
  await ok(200, 's0', 'PUT', `/events/${ws}/feedback`, { rating: 5, content: 4, recommend: true, comment: 'Very useful' });
  await ok(200, 's1', 'PUT', `/events/${ws}/feedback`, { rating: 4 });
  const f = await ok(200, 'admin', 'GET', `/events/manage/${ws}/feedback`); assert.equal(f.responses, 2); assert.equal(f.rating, 4.5); assert.equal(f.recommend_pct, 100); assert.ok(!JSON.stringify(f).includes('student'));
});

test('EV-13 materials: who may open what, and only real files', async () => {
  const id = await live({ title: 'QA Materials' }); await ok(201, 's0', 'POST', `/events/${id}/register`);
  const up = (name, type, data, extra = {}) => { const f = new FormData(); f.append('title', 'Slides'); for (const [k, v] of Object.entries(extra)) f.append(k, v); f.append('file', new Blob([data], { type }), name); return f; };
  await ok(201, 'admin', 'POST', `/events/manage/${id}/resources`, up('notes.pdf', 'application/pdf', '%PDF-1.4\nreal\n%%EOF\n'));
  assert.equal((await call('admin', 'POST', `/events/manage/${id}/resources`, up('x.pdf', 'application/pdf', 'MZ not a pdf'))).status, 400);
  assert.equal((await call('admin', 'POST', `/events/manage/${id}/resources`, up('x.exe', 'application/octet-stream', 'MZ'))).status, 400);
  assert.equal((await call('s0', 'POST', `/events/manage/${id}/resources`, up('notes.pdf', 'application/pdf', '%PDF-1.4'))).status, 403);
  await ok(201, 'admin', 'POST', `/events/manage/${id}/resources`, { title: 'After party', url: 'https://example.com/a', audience: 'attended' });
  assert.equal((await call('admin', 'POST', `/events/manage/${id}/resources`, { title: 'Bad', url: 'javascript:alert(1)' })).status, 400);
  const mine = (await ok(200, 's0', 'GET', `/events/${id}`)).resources; assert.equal(mine[0].locked, undefined); assert.equal(mine[1].locked, true); assert.equal(mine[1].url, undefined);
  assert.equal((await call('s0', 'GET', `/events/resources/${mine[0].id}/file`)).status, 200);
  for (const w of ['s1', 'rec', 'other']) assert.equal((await call(w, 'GET', `/events/resources/${mine[0].id}/file`)).status, 404, w);
  assert.equal((await call('s0', 'GET', `/events/sessions/${E.sessionsOf(id)[0].id}/calendar`)).status, 200);
});

test('EV-14 external events are always reviewed first', async () => {
  const external = { external_type: 'hackathon', organiser: 'Kerala Startup Mission', source_url: 'https://example.org/hack', registration_url: 'https://example.org/join' };
  const id = await make('admin', { title: 'QA External Hackathon', category_id: cat('competitions'), is_external: true, registration_mode: 'external', external });
  assert.equal((await call('admin', 'POST', `/events/manage/${id}/publish`)).status, 409);
  await ok(200, 'admin', 'POST', `/events/manage/${id}/submit`);
  await ok(200, 'admin', 'POST', `/events/manage/${id}/review`, { decision: 'approve', publish: true, notify: false });
  const e = await ok(200, 's0', 'GET', `/events/${id}`); assert.equal(e.event.external.registration_url, 'https://example.org/join'); assert.equal(e.event.certificate_enabled, false);
  assert.equal((await call('s0', 'POST', `/events/${id}/register`)).status, 409);
});

test('EV-15 coordinators get attendance rights for their event only', async () => {
  grant('manage_events', 0);
  const id = await live({ title: 'QA Coordinated' });
  assert.equal((await call('officer', 'GET', `/events/manage/${id}`)).status, 404);
  assert.equal((await call('admin', 'PUT', `/events/manage/${id}/coordinators`, { user_ids: [uid.s0] })).status, 400);
  await ok(200, 'admin', 'PUT', `/events/manage/${id}/coordinators`, { user_ids: [uid.officer] });
  await ok(200, 'officer', 'GET', `/events/manage/${id}/registrations`);
  assert.equal((await call('officer', 'PUT', `/events/manage/${id}`, { venue: 'x' })).status, 403);
  assert.equal((await call('officer', 'GET', `/events/manage/${flow}/attendance`)).status, 404, 'an event they made is closed once the permission is taken away');
});

test('EV-16 speakers with an account answer for themselves', async () => {
  const id = await live({ title: 'QA Expert Talk' });
  await ok(201, 'admin', 'POST', `/events/manage/${id}/speakers`, { user_id: uid.rec, title: 'HR lead' });
  assert.equal((await call('admin', 'POST', `/events/manage/${id}/speakers`, { user_id: uid.rec })).status, 409);
  assert.equal((await ok(200, 's0', 'GET', `/events/${id}`)).speakers.length, 0, 'not shown before they accept');
  const inv = (await ok(200, 'rec', 'GET', '/events/manage/overview')).invitations.find(i => i.event_id === id);
  assert.equal((await call('other', 'POST', `/events/manage/invitations/${inv.id}/respond`, { answer: 'confirmed' })).status, 404);
  await ok(200, 'rec', 'POST', `/events/manage/invitations/${inv.id}/respond`, { answer: 'confirmed' });
  assert.equal((await ok(200, 's0', 'GET', `/events/${id}`)).speakers.length, 1);
});

test('EV-17 categories: add, rename, hide, delete rules', async () => {
  const { id } = await ok(201, 'admin', 'POST', '/events/manage/categories', { name: 'QA Alumni Talks', track: 'seminar', icon: 'users' });
  assert.equal((await call('admin', 'POST', '/events/manage/categories', { name: 'qa alumni talks', track: 'seminar' })).status, 409);
  assert.equal((await call('admin', 'POST', '/events/manage/categories', { name: 'Bad', track: 'nope' })).status, 400);
  await ok(200, 'admin', 'PUT', `/events/manage/categories/${id}`, { name: 'QA Alumni', is_active: false });
  assert.ok(!(await ok(200, 's0', 'GET', '/events')).categories.some(c => c.id === id));
  await ok(200, 'admin', 'DELETE', `/events/manage/categories/${id}`);
  assert.equal((await call('admin', 'DELETE', `/events/manage/categories/${cat('seminars')}`)).status, 409);
});

test('EV-18 search, filters, recommendations and goals', async () => {
  const r = await ok(200, 's0', 'GET', '/events?q=approval&category=seminars&mode=campus&sort=popular'); assert.equal(r.total, 1);
  assert.equal((await ok(200, 's0', 'GET', '/events?q=%25')).total, 0, 'a wildcard is only a character');
  await ok(200, 's0', 'PUT', '/events/me/goals', { target_role: 'Data Analyst', interests: 'SQL, analytics' });
  const o = await ok(200, 's0', 'GET', '/events/overview'); assert.ok(o.rules.length >= 5); assert.equal(o.based_on.target_role, 'Data Analyst'); assert.ok(o.based_on.missing.length);
  for (const x of o.recommended) { assert.ok(x.match.reasons.length); assert.ok(x.registration.open || x.external); assert.equal(x.my_status, null); }
  assert.equal((await call('s0', 'PUT', '/events/me/goals', { target_role: 'x'.repeat(200) })).status, 400);
});

test('EV-19 reminders go once per session', async () => {
  const id = await live({ title: 'QA Reminder' }); await ok(201, 's0', 'POST', `/events/${id}/register`);
  move(id, [[45, 100]]); runReminders(); runReminders(); assert.equal(notes('s0', 'Starting soon: QA Reminder%'), 1);
  const b = await live({ title: 'QA Dayahead' }); await ok(201, 's0', 'POST', `/events/${b}/register`);
  db.prepare("UPDATE event_registrations SET created_at = datetime('now','-5 days') WHERE event_id = ?").run(b);
  move(b, [[1200, 1300]]); runReminders(); runReminders(); assert.equal(notes('s0', 'Reminder: QA Dayahead%'), 1);
});

test('EV-20 analytics match the records and respect the viewer', async () => {
  const a = await ok(200, 'admin', 'GET', '/events/manage/analytics');
  const n = (sql) => db.prepare(sql).get().n;
  assert.equal(a.totals.conducted, n("SELECT COUNT(*) n FROM events WHERE status = 'completed'"));
  assert.equal(a.totals.registrations, n("SELECT COUNT(*) n FROM event_registrations r JOIN events e ON e.id = r.event_id WHERE r.status = 'registered' AND e.status IN ('published','completed')"));
  assert.equal(a.totals.attended, 2); assert.equal(a.totals.due, 3); assert.equal(a.totals.attendance_pct, 66.7); assert.equal(a.totals.certificates, 1);
  assert.equal(a.satisfaction.rating, 4.5); assert.equal(a.workshops[0].completion_pct, 33.3);
  assert.equal(a.departments.reduce((s, d) => s + d.registrations, 0), a.totals.registrations);
  const r = await ok(200, 'rec', 'GET', '/events/manage/analytics'); assert.equal(r.totals.registrations, 2); assert.equal(r.totals.events, 1);
  for (const [u, sig] of [['analytics.csv', '\uFEFF"Event'], ['analytics.pdf', '%PDF-'], [`${ws}/report.pdf`, '%PDF-'], [`${ws}/registrations.csv`, '\uFEFF"Name']]) {
    const f = await call('admin', 'GET', `/events/manage/${u}`); assert.equal(f.status, 200, u); assert.ok(f.text.startsWith(sig), u);
    if (u.endsWith('pdf')) fs.writeFileSync(path.join(path.dirname(DB_FILE), u.replace('/', '-')), f.buf);
  }
});

test('EV-21 changing a published event tells the participants; past sessions stay put', async () => {
  const id = await live({ title: 'QA Moved' }); await ok(201, 's0', 'POST', `/events/${id}/register`);
  const [s] = E.sessionsOf(id);
  await ok(200, 'admin', 'PUT', `/events/manage/${id}`, { sessions: [{ id: s.id, title: s.title, starts_at: inMin(5 * DAY), ends_at: inMin(5 * DAY + 60) }] });
  assert.equal(notes('s0', 'Changed: QA Moved%'), 1);
  await ok(200, 'admin', 'PUT', `/events/manage/${id}`, { description: 'Only words.' }); assert.equal(notes('s0', 'Changed: QA Moved%'), 1);
  assert.equal((await call('admin', 'PUT', `/events/manage/${id}`, { sessions: [{ id: s.id, starts_at: inMin(-600), ends_at: inMin(-500) }] })).status, 400);
  assert.equal((await call('admin', 'PUT', `/events/manage/${id}`, { sessions: [{ id: E.sessionsOf(ws)[0].id, starts_at: inMin(600), ends_at: inMin(700) }] })).status, 400, 'another event\'s session');
  assert.equal((await call('admin', 'PUT', `/events/manage/${ws}`, { title: 'Rewrite history' })).status, 409);
});

test('EV-22 deleting an account still works and keeps the certificate record', () => {
  assert.equal(db.pragma('foreign_key_check').length, 0);
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM users WHERE id = ?').run(uid.s0);
    assert.ok(db.prepare('SELECT 1 FROM event_certificates WHERE student_id IS NULL').get());
  } finally { db.exec('ROLLBACK'); }
});
