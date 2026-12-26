'use strict';
/**
 * Offer letters, calendar files and reminders — MESKC Placement Portal
 * ------------------------------------------------------------------
 * NEVER run this against your real database. Use a throwaway copy
 * (PowerShell):
 *
 *   node qa/make-test-copy.js
 *   $env:PORT=4100; $env:DB_PATH="qa/.tmp/placement.db"; $env:UPLOAD_DIR="$PWD\qa\.tmp\uploads"; node server/index.js
 *
 * Then, in a second terminal:
 *
 *   $env:QA_BASE_URL="http://localhost:4100"; $env:QA_DB_PATH="qa/.tmp/placement.db"; node --test qa/offers-reminders.test.js
 *
 * Reset the copy (make-test-copy.js) before each run.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const BASE = (process.env.QA_BASE_URL || '').replace(/\/$/, '');
const DB_FILE = process.env.QA_DB_PATH ? path.resolve(process.env.QA_DB_PATH) : '';
if (!BASE || !DB_FILE || DB_FILE === path.resolve(__dirname, '..', 'data', 'placement.db')) {
  throw new Error('Set QA_BASE_URL and QA_DB_PATH to a throwaway copy. See the notes at the top of this file.');
}
process.env.DB_PATH = DB_FILE; // before the server modules load
const db = require('../server/db');
const { runReminders } = require('../server/utils/reminders');

const PW = 'meskc@2026';
const tok = {};
async function call(who, method, url, body) {
  const r = await fetch(`${BASE}/api${url}`, {
    method,
    headers: { ...(tok[who] ? { Authorization: `Bearer ${tok[who]}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const buf = Buffer.from(await r.arrayBuffer());
  let json = null;
  try { json = JSON.parse(buf); } catch (_) { /* a file */ }
  return { status: r.status, json, text: buf.toString('latin1'), type: r.headers.get('content-type') || '' };
}
const pad = (n) => String(n).padStart(2, '0');
const at = (days, h = 12, m = 0) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(h, m, 0, 0); return d; };
const day = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const local = (d) => `${day(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const notes = (userId, like) => db.prepare('SELECT * FROM notifications WHERE user_id = ? AND title LIKE ? ORDER BY id').all(userId, like);
const logged = (kind, ref) => db.prepare('SELECT * FROM reminder_log WHERE kind = ? AND ref_id = ?').all(kind, ref);
const cover = 'QA test';

const S = [];
let drive; let recruiterId; const apps = [];

test.before(async () => {
  const login = async (who, email) => {
    const r = await call('_', 'POST', '/auth/login', { email, password: PW });
    assert.equal(r.status, 200, `${email} signs in`);
    tok[who] = r.json.token;
    return r.json.user.id;
  };
  await login('admin', 'placement@meskc.ac.in');
  recruiterId = await login('rec', 'hr@prodevinfo.com');
  await login('other', 'hiring@southledger.co.in');
  const rows = db.prepare(`SELECT u.id, u.email FROM users u JOIN students s ON s.user_id = u.id
    WHERE u.status = 'active' AND s.placed = 0 AND s.cgpa > 0 AND u.email LIKE 'student%@meskc.ac.in' ORDER BY u.id LIMIT 4`).all();
  for (const [i, r] of rows.entries()) { await login(`s${i}`, r.email); S.push(r.id); }

  const made = await call('rec', 'POST', '/drives', {
    title: 'QA Letter Engineer', role_type: 'fulltime', location: 'Kochi', ctc_min: 3, ctc_max: 5, openings: 5, min_cgpa: 0, max_backlogs: 99,
    min_tenth: 0, min_twelfth: 0, rounds: 'Aptitude,HR', apply_deadline: day(at(5)), drive_date: day(at(12)), bond_months: 6
  });
  drive = made.json.drive.id;
  assert.equal((await call('admin', 'PATCH', `/admin/drives/${drive}/approve`)).status, 200);
  for (let i = 0; i < 3; i++) {
    const pdf = new FormData();
    pdf.append('resume', new Blob(['%PDF-1.4\n%%EOF\n'], { type: 'application/pdf' }), 'cv.pdf');
    await fetch(`${BASE}/api/students/me/resume`, { method: 'POST', headers: { Authorization: `Bearer ${tok[`s${i}`]}` }, body: pdf });
    const r = await call(`s${i}`, 'POST', '/applications', { drive_id: drive, cover_note: cover });
    assert.equal(r.status, 201, r.text);
    apps.push(r.json.id);
  }
});

/* ------------------------------------------------------------ reminders */
test('REM-01 a deadline reminder reaches eligible students who have not applied, once', () => {
  runReminders(at(3)); // two days before: too early
  assert.equal(logged('deadline', drive).length, 0);
  runReminders(at(4));
  const got = logged('deadline', drive).map(r => r.user_id);
  assert.ok(got.includes(S[3]), 'a student who has not applied is reminded');
  for (let i = 0; i < 3; i++) assert.ok(!got.includes(S[i]), 'applicants are not reminded');
  const placed = db.prepare('SELECT user_id FROM students WHERE placed = 1').all().map(r => r.user_id);
  assert.ok(!placed.some(id => got.includes(id)), 'placed students are not reminded');
  assert.match(notes(S[3], '%QA Letter Engineer')[0].title, /^Closes tomorrow/);

  runReminders(at(4, 18));
  runReminders(at(5, 9)); // deadline day itself
  assert.equal(logged('deadline', drive).length, got.length, 'never repeated');
  assert.equal(notes(S[3], 'Closes%QA Letter Engineer').length, 1);
});

test('REM-02 a changed deadline is announced again', async () => {
  assert.equal((await call('rec', 'PUT', `/drives/${drive}`, { apply_deadline: day(at(7)) })).status, 200);
  db.prepare("UPDATE drives SET status = 'open' WHERE id = ?").run(drive); // an edit may return it to review
  runReminders(at(6));
  assert.equal(notes(S[3], 'Closes%QA Letter Engineer').length, 2);
});

test('REM-03 an interview reminds the student and the recruiter the day before, once', async () => {
  const when = at(9, 10, 30);
  assert.equal((await call('rec', 'POST', `/applications/${apps[0]}/interview`, { round_name: 'HR', scheduled_at: local(when), mode: 'campus', venue: 'Seminar Hall' })).status, 201);
  runReminders(new Date(when - 25 * 3600e3));
  assert.equal(notes(S[0], 'HR tomorrow%').length, 0, 'not before 24 hours');
  runReminders(new Date(when - 23 * 3600e3));
  runReminders(new Date(when - 2 * 3600e3));
  const [mine] = notes(S[0], 'HR tomorrow%');
  assert.match(mine.title, /10:30/);
  assert.match(mine.body, /Seminar Hall/);
  assert.equal(notes(S[0], 'HR to%').length, 1);
  assert.equal(notes(recruiterId, 'HR tomorrow%').length, 1);
});

test('REM-04 only the latest booking of a round is announced, and never for a closed application', async () => {
  const first = at(10, 9); const second = at(11, 15);
  for (const w of [first, second]) await call('rec', 'POST', `/applications/${apps[1]}/interview`, { round_name: 'Aptitude', scheduled_at: local(w), mode: 'online' });
  runReminders(new Date(first - 5 * 3600e3));
  assert.equal(notes(S[1], 'Aptitude to%').length, 0, 'the replaced time is silent');
  runReminders(new Date(second - 5 * 3600e3));
  assert.equal(notes(S[1], 'Aptitude to%').length, 1);

  const w = at(13, 9);
  await call('rec', 'POST', `/applications/${apps[2]}/interview`, { round_name: 'HR', scheduled_at: local(w), mode: 'online' });
  await call('s2', 'POST', `/applications/${apps[2]}/withdraw`, {});
  runReminders(new Date(w - 3 * 3600e3));
  assert.equal(notes(S[2], 'HR to%').length, 0);
});

test('REM-05 a round booked at short notice is reminded two hours before', async () => {
  const soon = new Date(Date.now() + 20 * 3600e3);
  await call('rec', 'POST', `/applications/${apps[1]}/interview`, { round_name: 'HR', scheduled_at: local(soon), mode: 'campus' });
  runReminders(new Date(soon - 10 * 3600e3));
  assert.equal(notes(S[1], 'HR to%').length, 0);
  runReminders(new Date(soon - 1.5 * 3600e3));
  assert.equal(notes(S[1], 'HR to%').length, 1);
});

/* ------------------------------------------------------------- calendar */
test('CAL-01 interview calendar file: right time, access limited to the two sides', async () => {
  const i = db.prepare('SELECT * FROM interviews WHERE application_id = ?').get(apps[0]);
  const url = `/applications/${apps[0]}/interviews/${i.id}/calendar`;
  const r = await call('s0', 'GET', url);
  assert.equal(r.status, 200);
  assert.match(r.type, /text\/calendar/);
  assert.ok(r.text.includes(`DTSTART;TZID=Asia/Kolkata:${i.scheduled_at.replace(/[-:]/g, '')}00`), r.text);
  assert.match(r.text, /LOCATION:Seminar Hall\r\n/);
  assert.ok(r.text.split('\r\n').every(l => Buffer.byteLength(l) <= 75));
  assert.equal((await call('rec', 'GET', url)).status, 200);
  assert.equal((await call('s1', 'GET', url)).status, 403);
  assert.equal((await call('other', 'GET', url)).status, 403);
  assert.equal((await call('_', 'GET', url)).status, 401);
  assert.equal((await call('s1', 'GET', `/applications/${apps[1]}/interviews/${i.id}/calendar`)).status, 404, 'an interview of another application');
});

test('CAL-02 deadline calendar file is an all-day event', async () => {
  const r = await call('s3', 'GET', `/drives/${drive}/calendar`);
  assert.equal(r.status, 200);
  assert.ok(r.text.includes(`DTSTART;VALUE=DATE:${day(at(7)).replace(/-/g, '')}`));
  assert.ok(r.text.includes(`DTEND;VALUE=DATE:${day(at(8)).replace(/-/g, '')}`));
  assert.equal((await call('other', 'GET', `/drives/${drive}/calendar`)).status, 403);
});

/* --------------------------------------------------------- offer letter */
const LETTER = () => ({
  designation: 'QA Letter Engineer', location: 'Kochi', package_lpa: 4.5, joining_date: day(at(40)), respond_by: day(at(20)),
  terms: 'Probation of six months.\nBring original certificates (all).', signatory_name: 'Anjana Menon', signatory_title: 'HR Manager'
});
const url = () => `/applications/${apps[0]}/offer-letter`;

test('OFR-01 no letter before an offer', async () => {
  assert.equal((await call('rec', 'PUT', url(), { ...LETTER(), send: true })).status, 409);
});

test('OFR-02 a draft is hidden from the student', async () => {
  assert.equal((await call('rec', 'PATCH', `/applications/${apps[0]}/status`, { status: 'offered' })).status, 200);
  const start = await call('rec', 'GET', url());
  assert.equal(start.json.letter, null);
  assert.equal(start.json.defaults.designation, 'QA Letter Engineer');
  const r = await call('rec', 'PUT', url(), { designation: 'QA Letter Engineer' });
  assert.equal(r.status, 200, r.text);
  const draft = await call('rec', 'GET', `${url()}/pdf`);
  assert.ok(draft.text.startsWith('%PDF') && draft.text.includes('DRAFT'));
  assert.equal((await call('s0', 'GET', `${url()}/pdf`)).status, 404);
  assert.equal((await call('s0', 'GET', `/applications/${apps[0]}`)).json.offer_letter, null);
  assert.equal(notes(S[0], '%offer letter%').length, 0);
});

test('OFR-03 sending checks the details', async () => {
  for (const [change, says] of [
    [{ package_lpa: '' }, /package/i], [{ package_lpa: -1 }, /Package/], [{ package_lpa: 'abc' }, /number/], [{ joining_date: '' }, /joining/i],
    [{ joining_date: '2026-02-31' }, /real date/], [{ joining_date: day(at(-2)), respond_by: '' }, /past/], [{ respond_by: day(at(50)) }, /after the joining/],
    [{ signatory_name: ' ' }, /name/], [{ designation: '' }, /position/i], [{ terms: { a: 1 } }, /text/], [{ terms: 'x'.repeat(3001) }, /3000/]
  ]) {
    const r = await call('rec', 'PUT', url(), { ...LETTER(), ...change, send: true });
    assert.equal(r.status, 400, JSON.stringify(change));
    assert.match(r.json.error, says);
  }
  assert.equal(db.prepare('SELECT sent_at FROM offer_letters WHERE application_id = ?').get(apps[0]).sent_at, null);
});

test('OFR-04 only the drive\'s own company can write it', async () => {
  for (const who of ['other', 's0', 's1']) assert.equal((await call(who, 'PUT', url(), { ...LETTER(), send: true })).status, 403, who);
  assert.equal((await call('other', 'GET', url())).status, 403);
  assert.equal((await call('_', 'PUT', url(), LETTER())).status, 401);
});

test('OFR-05 a sent letter reaches the student with matching figures', async () => {
  const r = await call('rec', 'PUT', url(), { ...LETTER(), send: true });
  assert.equal(r.status, 200, r.text);
  assert.match(r.json.letter.ref_no, /^OL-\d{4}-\d{5}$/);
  const seen = (await call('s0', 'GET', `/applications/${apps[0]}`)).json;
  assert.equal(seen.offer_letter.package_lpa, 4.5);
  assert.equal(seen.application.offer_ctc, 4.5);
  const pdf = await call('s0', 'GET', `${url()}/pdf`);
  assert.equal(pdf.type, 'application/pdf');
  for (const part of [r.json.letter.ref_no, 'Rs. 4.5 lakh per annum', '6 months', 'Anjana Menon', 'Probation of six months.', 'certificates \\(all\\)']) assert.ok(pdf.text.includes(part), part);
  assert.ok(!pdf.text.includes('DRAFT'));
  assert.equal(notes(S[0], 'Your offer letter is ready').length, 1);
  for (const who of ['s1', 'other']) assert.equal((await call(who, 'GET', `${url()}/pdf`)).status, 403);
  const list = (await call('rec', 'GET', `/drives/${drive}/applications`)).json.applications;
  assert.equal(list.find(a => a.id === apps[0]).offer_letter, 'sent');
});

test('OFR-06 changes after sending go out as a revision', async () => {
  assert.equal((await call('rec', 'PUT', url(), LETTER())).status, 409, 'no silent change');
  const r = await call('rec', 'PUT', url(), { ...LETTER(), package_lpa: 5, send: true });
  assert.equal(r.json.letter.revision, 2);
  assert.equal(notes(S[0], 'Your offer letter was revised').length, 1);
  assert.equal((await call('s0', 'GET', `/applications/${apps[0]}`)).json.application.offer_ctc, 5);
});

test('REM-06 the student is reminded the day before the reply date, once', () => {
  runReminders(at(18));
  assert.equal(notes(S[0], 'Reply to your offer%').length, 0);
  runReminders(at(19));
  runReminders(at(20, 8));
  assert.equal(notes(S[0], 'Reply to your offer%').length, 1);
});

test('OFR-07 acceptance is printed on the letter, which is then fixed', async () => {
  assert.equal((await call('s0', 'POST', `/applications/${apps[0]}/accept-offer`, {})).status, 200);
  const pdf = await call('s0', 'GET', `${url()}/pdf`);
  assert.match(pdf.text, /Accepted by .* on the placement portal on/);
  assert.equal((await call('rec', 'PUT', url(), { ...LETTER(), send: true })).status, 409);
  assert.equal(db.prepare('SELECT placed_package FROM students WHERE user_id = ?').get(S[0]).placed_package, 5);
});

test('OFR-08 a declined offer says so', async () => {
  await call('rec', 'PATCH', `/applications/${apps[1]}/status`, { status: 'offered' });
  assert.equal((await call('admin', 'PUT', `/applications/${apps[1]}/offer-letter`, { ...LETTER(), send: true })).status, 200, 'the placement cell can also issue');
  await call('s1', 'POST', `/applications/${apps[1]}/decline-offer`, {});
  assert.match((await call('s1', 'GET', `/applications/${apps[1]}/offer-letter/pdf`)).text, /declined by the candidate/);
  assert.equal((await call('rec', 'PUT', `/applications/${apps[1]}/offer-letter`, { ...LETTER(), send: true })).status, 409);
});

test.after(() => {
  assert.equal(db.pragma('foreign_key_check').length, 0);
  db.close();
});
