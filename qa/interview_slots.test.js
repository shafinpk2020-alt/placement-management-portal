'use strict';
/**
 * Interview slot booking — MESKC Placement Portal
 * NEVER run this against your real database. Set up and run it exactly as
 * described at the top of offers-reminders.test.js, with this file's name.
 * Reset the copy (make-test-copy.js) before each run.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const BASE = (process.env.QA_BASE_URL || '').replace(/\/$/, '');
const DB_FILE = process.env.QA_DB_PATH ? path.resolve(process.env.QA_DB_PATH) : '';
if (!BASE || !DB_FILE || DB_FILE === path.resolve(__dirname, '..', 'data', 'placement.db')) {
  throw new Error('Set QA_BASE_URL and QA_DB_PATH to a throwaway copy.');
}
process.env.DB_PATH = DB_FILE;
const db = require('../server/db');
const { runReminders } = require('../server/utils/reminders');

const tok = {};
async function call(who, method, url, body) {
  const r = await fetch(`${BASE}/api${url}`, {
    method, headers: { ...(tok[who] ? { Authorization: `Bearer ${tok[who]}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch (_) { /* a file */ }
  return { status: r.status, json, text };
}
const pad = (n) => String(n).padStart(2, '0');
const at = (days, h = 12, m = 0) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(h, m, 0, 0); return d; };
const day = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const local = (d) => `${day(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const notes = (user, like) => db.prepare('SELECT * FROM notifications WHERE user_id = ? AND title LIKE ?').all(user, like);
// The copy may already hold real slots and bookings.
const INVITES_BEFORE = db.prepare('SELECT COUNT(*) n FROM interview_slot_invites').get().n;
const rows = (app, round) => db.prepare('SELECT * FROM interviews WHERE application_id = ? AND round_name = ?').all(app, round);

const S = []; const A = []; const B = []; let driveA; let driveB; let recId; let BOOKED_BEFORE;
const open = (who, drive, extra) => call(who, 'POST', `/interview-slots/drive/${drive}`,
  { round_name: 'HR', date: day(at(6)), from: '10:00', to: '11:30', duration_min: 30, capacity: 1, mode: 'online', venue: 'https://meet.example/abc', ...extra });
const view = async (who, drive) => (await call(who, 'GET', `/interview-slots/drive/${drive}`)).json;
const mine = async (i, app) => (await call(`s${i}`, 'GET', `/applications/${app}`)).json.slot_rounds;
const slotAt = async (who, drive, time, round = 'HR') => (await view(who, drive)).slots.find(s => s.round_name === round && s.starts_at.endsWith(time));

test.before(async () => {
  const login = async (who, email) => {
    const r = await call('_', 'POST', '/auth/login', { email, password: 'meskc@2026' });
    assert.equal(r.status, 200, email); tok[who] = r.json.token; return r.json.user.id;
  };
  await login('admin', 'placement@meskc.ac.in');
  recId = await login('rec', 'hr@prodevinfo.com');
  BOOKED_BEFORE = notes(recId, 'Interview time booked').length;
  await login('other', 'hiring@southledger.co.in');
  const people = db.prepare(`SELECT u.id, u.email FROM users u JOIN students s ON s.user_id = u.id
    WHERE u.status = 'active' AND s.placed = 0 AND s.cgpa > 0 AND u.email LIKE 'student%@meskc.ac.in' ORDER BY u.id LIMIT 4`).all();
  for (const [i, p] of people.entries()) {
    await login(`s${i}`, p.email); S.push(p.id);
    const f = new FormData(); f.append('resume', new Blob(['%PDF-1.4\n%%EOF\n'], { type: 'application/pdf' }), 'cv.pdf');
    await fetch(`${BASE}/api/students/me/resume`, { method: 'POST', headers: { Authorization: `Bearer ${tok[`s${i}`]}` }, body: f });
  }
  const post = async (who) => {
    const r = await call(who, 'POST', '/drives', { title: 'QA Slots', role_type: 'fulltime', location: 'Kochi', ctc_min: 3, ctc_max: 5, openings: 5,
      min_cgpa: 0, max_backlogs: 99, min_tenth: 0, min_twelfth: 0, rounds: 'Aptitude,HR', apply_deadline: day(at(5)), drive_date: day(at(12)) });
    assert.equal(r.status, 201, r.text);
    await call('admin', 'PATCH', `/admin/drives/${r.json.drive.id}/approve`);
    return r.json.drive.id;
  };
  driveA = await post('rec'); driveB = await post('other');
  for (let i = 0; i < 4; i++) for (const [d, list] of [[driveA, A], [driveB, B]]) {
    const r = await call(`s${i}`, 'POST', '/applications', { drive_id: d }); assert.equal(r.status, 201, r.text); list.push(r.json.id);
  }
});

test('SLOT-01 bad input and strangers are refused', async () => {
  for (const extra of [{ round_name: 'Nope' }, { date: '2027-02-30' }, { date: day(at(-1)) }, { from: '12:00' }, { to: '10:10' }, { duration_min: 2 },
    { duration_min: 'x' }, { capacity: 0 }, { capacity: 1.5 }, { mode: 'moon' }, { venue: 'x'.repeat(201) }, { application_ids: 'all' }, { application_ids: [{}] },
    { from: '00:00', to: '23:59', duration_min: 5 }]) {
    const r = await open('rec', driveA, { application_ids: [A[0]], ...extra });
    assert.equal(r.status, 400, `${JSON.stringify(extra)} ${r.text}`);
  }
  assert.equal((await open('rec', driveA, {})).status, 400, 'nobody to book');
  assert.equal((await open('rec', driveA, { application_ids: [B[0]] })).status, 400, 'another drive\'s candidate');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM interview_slot_invites').get().n, INVITES_BEFORE, 'nothing is left behind');
  assert.equal((await open('other', driveA, { application_ids: [A[0]] })).status, 403);
  assert.equal((await open('s0', driveA, { application_ids: [A[0]] })).status, 403);
  assert.equal((await call('other', 'GET', `/interview-slots/drive/${driveA}`)).status, 403);
  assert.equal((await call('_', 'GET', `/interview-slots/drive/${driveA}`)).status, 401);
  assert.equal((await call('rec', 'GET', '/interview-slots/drive/999999')).status, 404);
});

test('SLOT-02 opening times invites and tells only the chosen candidates', async () => {
  const r = await open('rec', driveA, { application_ids: [A[0], A[1]] });
  assert.equal(r.status, 201, r.text); assert.equal(r.json.opened, 3); assert.equal(r.json.notified, 2);
  assert.equal(notes(S[0], 'Choose your time for HR').length, 1);
  assert.equal(notes(S[2], 'Choose your time for HR').length, 0);
  assert.equal((await mine(2, A[2])).length, 0);
  const [round] = await mine(0, A[0]);
  assert.equal(round.slots.length, 3); assert.equal(round.slots[0].venue, null, 'the meeting link is hidden until booked');
  assert.equal((await open('rec', driveA, { application_ids: [A[0]] })).status, 409, 'same times again');
  const ins = await call('s0', 'GET', '/insights/student');
  assert.ok(ins.json.slot_invites.some(v => v.application_id === A[0] && v.open === 3));
});

test('SLOT-03 booking fills the place, feeds the interview list and calendar', async () => {
  const s = await slotAt('rec', driveA, '10:00');
  assert.equal((await call('s2', 'POST', `/interview-slots/${s.id}/book`, {})).status, 403, 'not invited');
  assert.equal((await call('rec', 'POST', `/interview-slots/${s.id}/book`, {})).status, 403);
  const r = await call('s0', 'POST', `/interview-slots/${s.id}/book`, {});
  assert.equal(r.status, 201, r.text);
  assert.equal((await call('s0', 'POST', `/interview-slots/${s.id}/book`, {})).status, 409);
  assert.equal((await call('s1', 'POST', `/interview-slots/${s.id}/book`, {})).status, 409, 'full');
  assert.equal(notes(recId, 'Interview time booked').length, BOOKED_BEFORE + 1);
  const d = (await call('s0', 'GET', `/applications/${A[0]}`)).json;
  assert.equal(d.application.status, 'in_process'); assert.equal(d.application.current_round, 'HR');
  assert.equal(d.interviews.length, 1); assert.equal(d.slot_rounds[0].booking.venue, 'https://meet.example/abc');
  assert.match((await call('s0', 'GET', `/applications/${A[0]}/interviews/${r.json.interview_id}/calendar`)).text, /BEGIN:VEVENT/);
  assert.equal((await call('s0', 'GET', '/insights/student')).json.slot_invites.length, 0);
  assert.equal((await slotAt('rec', driveA, '10:00')).bookings[0].student_id, S[0]);
  runReminders(new Date(at(6, 10) - 20 * 3600e3));
  assert.equal(notes(S[0], 'HR tomorrow%').length, 1);
});

test('SLOT-04 two people reaching for the last place: exactly one gets it', async () => {
  await open('rec', driveA, { from: '15:00', to: '15:30', application_ids: [A[2], A[3]] });
  const s = await slotAt('rec', driveA, '15:00');
  const got = await Promise.all([1, 2, 3].map(i => call(`s${i}`, 'POST', `/interview-slots/${s.id}/book`, {})));
  assert.deepEqual(got.map(r => r.status).sort(), [201, 409, 409]);
});

test('SLOT-05 clashes across companies are blocked, touching times are not', async () => {
  assert.equal((await open('other', driveB, { from: '09:40', to: '11:40', duration_min: 20, application_ids: [B[0]] })).status, 201);
  const flags = Object.fromEntries((await mine(0, B[0]))[0].slots.map(s => [s.starts_at.slice(11), s.clash]));
  assert.deepEqual(flags, { '09:40': false, '10:00': true, '10:20': true, '10:40': false, '11:00': false, '11:20': false });
  const hit = await call('s0', 'POST', `/interview-slots/${(await slotAt('other', driveB, '10:20')).id}/book`, {});
  assert.equal(hit.status, 409); assert.match(hit.json.error, /10:00.*10:30/);
  assert.ok(!/prodev/i.test(hit.text), 'the other company is not named');
  assert.equal((await call('s0', 'POST', `/interview-slots/${(await slotAt('other', driveB, '10:40')).id}/book`, {})).status, 201);
  const manual = await call('other', 'POST', `/applications/${B[0]}/interview`, { round_name: 'Aptitude', scheduled_at: local(at(6, 10, 15)), mode: 'online' });
  assert.equal(manual.status, 409, 'scheduling by hand respects bookings too');
});

test('SLOT-06 a booking cannot be moved onto another company\'s interview', async () => {
  await open('rec', driveA, { from: '10:45', to: '11:15' });
  const s = await slotAt('rec', driveA, '10:45'); // s0 has 10:40 to 11:00 with the other company
  assert.equal((await call('s0', 'POST', `/interview-slots/${s.id}/book`, {})).status, 409);
  assert.equal(rows(A[0], 'HR').length, 1, 'the old booking is kept');
});

test('SLOT-07 a moved booking keeps one interview only', async () => {
  const b = await slotAt('other', driveB, '10:40');
  assert.equal((await call('s0', 'DELETE', `/interview-slots/${b.id}/booking`)).status, 200);
  assert.equal((await call('s0', 'DELETE', `/interview-slots/${b.id}/booking`)).status, 404);
  const r = await call('s0', 'POST', `/interview-slots/${(await slotAt('rec', driveA, '11:00')).id}/book`, {});
  assert.equal(r.status, 201, r.text); assert.match(r.json.message, /moved/);
  assert.equal(rows(A[0], 'HR').length, 1);
  assert.equal((await slotAt('rec', driveA, '10:00')).bookings.length, 0);
  assert.equal(notes(recId, 'Interview time changed').length, 1);
});

test('SLOT-08 the company cancels a time: the student is told and can choose again', async () => {
  const s = await slotAt('rec', driveA, '11:00');
  assert.equal((await call('other', 'DELETE', `/interview-slots/${s.id}`)).status, 403);
  assert.equal((await call('s0', 'DELETE', `/interview-slots/${s.id}`)).status, 403);
  assert.equal((await call('rec', 'DELETE', `/interview-slots/${s.id}`)).status, 200);
  assert.equal(rows(A[0], 'HR').length, 0);
  assert.equal(notes(S[0], 'HR time cancelled').length, 1);
  assert.equal((await mine(0, A[0]))[0].booking, null);
});

test('SLOT-09 withdrawing gives the place back', async () => {
  const s = await slotAt('rec', driveA, '10:00');
  assert.equal((await call('s0', 'POST', `/interview-slots/${s.id}/book`, {})).status, 201);
  await call('s0', 'POST', `/applications/${A[0]}/withdraw`, {});
  assert.equal((await slotAt('rec', driveA, '10:00')).bookings.length, 0);
  assert.equal((await call('s0', 'POST', `/interview-slots/${s.id}/book`, {})).status, 409);
  const free = [];
  for (const i of [1, 2, 3]) if (!rows(A[i], 'HR').length) free.push(i);
  assert.equal((await call(`s${free[0]}`, 'POST', `/interview-slots/${s.id}/book`, {})).status, 201);
});

test('SLOT-10 inside 12 hours a booking is fixed, and a started round is over', async () => {
  assert.equal((await open('rec', driveA, { round_name: 'Aptitude', from: '16:00', to: '17:00', application_ids: [A[3]] })).status, 201);
  const [one, two] = (await view('rec', driveA)).slots.filter(s => s.round_name === 'Aptitude');
  assert.equal((await call('s3', 'POST', `/interview-slots/${one.id}/book`, {})).status, 201);
  const set = (hours) => { const w = local(new Date(Date.now() + hours * 3600e3));
    db.prepare('UPDATE interview_slots SET starts_at = ? WHERE id = ?').run(w, one.id); db.prepare('UPDATE interviews SET scheduled_at = ? WHERE slot_id = ?').run(w, one.id); };
  set(5);
  assert.equal((await call('s3', 'POST', `/interview-slots/${two.id}/book`, {})).status, 409);
  assert.equal((await call('s3', 'DELETE', `/interview-slots/${one.id}/booking`)).status, 409);
  assert.equal((await mine(3, A[3])).find(r => r.round_name === 'Aptitude').booking.can_change, false);
  set(-1);
  assert.ok(!(await mine(3, A[3])).some(r => r.round_name === 'Aptitude'));
  assert.equal((await call('rec', 'DELETE', `/interview-slots/${one.id}`)).status, 409, 'a past time stays on record');
});

test('SLOT-11 a round scheduled by hand replaces the booking and the invitation', async () => {
  const booked = [1, 2, 3].find(i => rows(A[i], 'HR').length);
  const r = await call('rec', 'POST', `/applications/${A[booked]}/interview`, { round_name: 'HR', scheduled_at: local(at(8, 9)), mode: 'campus' });
  assert.equal(r.status, 201, r.text);
  assert.equal(rows(A[booked], 'HR').length, 1); assert.equal(rows(A[booked], 'HR')[0].slot_id, null);
  assert.ok(!(await mine(booked, A[booked])).some(x => x.round_name === 'HR'));
});

test('SLOT-12 group rounds and later invitations', async () => {
  assert.equal((await open('other', driveB, { round_name: 'Aptitude', date: day(at(9)), from: '10:00', to: '11:00', duration_min: 60, capacity: 2, application_ids: [B[1], B[2]] })).status, 201);
  const inv = await call('other', 'POST', `/interview-slots/drive/${driveB}/invites`, { round_name: 'Aptitude', application_ids: [B[3], B[3], A[1]] });
  assert.equal(inv.json.invited, 1);
  assert.equal((await call('other', 'POST', `/interview-slots/drive/${driveB}/invites`, { round_name: 'Nope', application_ids: [B[3]] })).status, 409);
  const s = await slotAt('other', driveB, '10:00', 'Aptitude');
  const got = await Promise.all([1, 2, 3].map(i => call(`s${i}`, 'POST', `/interview-slots/${s.id}/book`, {})));
  assert.deepEqual(got.map(r => r.status).sort(), [201, 201, 409]);
});
