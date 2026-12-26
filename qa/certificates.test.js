'use strict';
/**
 * Certificate system suite — MESKC Skill Academy
 * ------------------------------------------------------------------
 * Builds a small, real course through the staff API (one module, one
 * reading lesson, no quiz, project or exam), walks students through it and
 * checks the certificate system end to end:
 *
 *   - eligibility is decided by the server; early requests are refused
 *   - approval issues one certificate with the right name, student ID,
 *     course, dates, signatories and design, and a unique, well-formed ID
 *   - the PDF, preview image and QR all carry that certificate's own ID and
 *     verification address; a second download returns the same file
 *   - only the owner and Academy staff can open the PDF or preview
 *   - public verification shows Valid, then Revoked, and nothing private
 *   - automatic issue: on completion, and for students who had already
 *     completed when it is switched on; never again after a revocation
 *   - staff search (name, student ID, certificate ID), filters, record
 *     check, templates and signatory settings, sample previews
 *
 * NEVER run this against your real database. Use the throwaway copy
 * (PowerShell):
 *
 *   node qa/make-test-copy.js
 *   $env:PORT=4100; $env:DB_PATH="qa/.tmp/placement.db"; $env:UPLOAD_DIR="$PWD\qa\.tmp\uploads"; node server/index.js
 *
 * Then, in a second terminal:
 *
 *   $env:QA_BASE_URL="http://localhost:4100"; $env:QA_DB_PATH="qa/.tmp/placement.db"; node --test qa/certificates.test.js
 *
 * It uses student4 to student6 and a course with a fresh code each run, so
 * it can run before or after qa/academy.test.js without a reset.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const BASE = (process.env.QA_BASE_URL || '').replace(/\/$/, '');
const DB_FILE = process.env.QA_DB_PATH ? path.resolve(process.env.QA_DB_PATH) : '';
const PW = 'meskc@2026';
const ACCOUNTS = {
  admin: 'placement@meskc.ac.in',
  rec: 'hr@prodevinfo.com',
  a: 'student4@meskc.ac.in', // completes, requests, approved, later revoked
  b: 'student5@meskc.ac.in', // completes after automatic issue is switched on
  c: 'student6@meskc.ac.in'  // completes before it is switched on
};
const CODE_RX = /^MESKC-[A-Z0-9]{2,8}-\d{4}-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{10}$/;

if (!BASE || !DB_FILE) {
  test('QA_BASE_URL and QA_DB_PATH are set', () => assert.fail('Set QA_BASE_URL and QA_DB_PATH to a server running on a TEST COPY of the database.'));
  return;
}
if (/:4000\b/.test(BASE) || /[\\/]data[\\/]placement\.db$/.test(DB_FILE)) {
  test('refuse the real server', () => assert.fail('This suite edits the database. Use a copy (qa/.tmp) on another port.'));
  return;
}

const Database = require(path.join(__dirname, '..', 'node_modules', 'better-sqlite3'));
const db = new Database(DB_FILE);
db.pragma('busy_timeout = 5000');

const tokens = {};
const users = {};
async function api(method, p, { body, role } = {}) {
  const h = {};
  if (role) h.Authorization = 'Bearer ' + tokens[role];
  let payload;
  if (body !== undefined) { h['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  const r = await fetch(BASE + '/api' + p, { method, headers: h, body: payload });
  const buf = Buffer.from(await r.arrayBuffer());
  const text = buf.toString('utf8');
  let json = null; try { json = JSON.parse(text); } catch (_) { /* not json */ }
  return { status: r.status, text, json, buf, headers: r.headers };
}
const ok = (r, code = 200) => assert.equal(r.status, code, `${r.status}: ${r.text.slice(0, 300)}`);

const CODE = 'QC' + Math.floor(Math.random() * 1e6).toString().padStart(6, '0');
let course;   // { id, lessonId }
let certA;    // student a's certificate code
let certC;    // student c's certificate code

/** Opens the lesson, waits out the minimum reading time (backdated), completes it. */
async function finishCourse(role) {
  ok(await api('POST', `/academy/courses/${course.id}/enroll`, { role }), 201);
  ok(await api('GET', `/academy/lessons/${course.lessonId}`, { role }));
  db.prepare("UPDATE course_progress SET first_viewed_at = datetime('now', '-2 minutes') WHERE student_id = ? AND lesson_id = ?").run(users[role].id, course.lessonId);
  ok(await api('POST', `/academy/lessons/${course.lessonId}/complete`, { role }));
}
const certRow = (code) => db.prepare('SELECT * FROM certificates WHERE certificate_code = ?').get(code);
const issuedFor = (role) => db.prepare("SELECT * FROM certificates WHERE course_id = ? AND student_id = ? ORDER BY id").all(course.id, users[role].id);

test.before(async () => {
  for (const [role, email] of Object.entries(ACCOUNTS)) {
    const r = await api('POST', '/auth/login', { body: { email, password: PW } });
    assert.equal(r.status, 200, `login ${email}: ${r.text}`);
    tokens[role] = r.json.token;
    users[role] = db.prepare('SELECT u.id, u.name, s.roll_no FROM users u LEFT JOIN students s ON s.user_id = u.id WHERE u.email = ?').get(email);
  }
});
test.after(() => db.close());

test('CERT-01 staff build a course with a coordinator and the classic design', async () => {
  const c = await api('POST', '/academy/manage/courses', {
    role: 'admin',
    body: {
      code: CODE, title: 'Certificate QA Course', subtitle: 'A short course for the certificate tests',
      description: 'One reading lesson. Used by qa/certificates.test.js.', level: 'Beginner', duration_hours: 6,
      require_all_modules: true, require_quizzes: false, require_assignments: false, require_project: false, require_final_exam: false,
      certificate_enabled: true, signatory_name: 'Principal', signatory_title: 'M.E.S Kalladi College (Autonomous), Mannarkkad',
      coordinator_name: 'Dr. QA Coordinator', coordinator_title: 'Coordinator, MESKC Skill Academy', certificate_template: 'classic'
    }
  });
  ok(c, 201);
  course = { id: c.json.id };
  const m = await api('POST', `/academy/manage/courses/${course.id}/modules`, { role: 'admin', body: { title: 'Getting started', summary: 'The only module.' } });
  ok(m, 201);
  const l = await api('POST', `/academy/manage/modules/${m.json.id}/lessons`, { role: 'admin', body: { title: 'Read me', lesson_type: 'reading', content: 'Some notes to read.', duration_minutes: 5 } });
  ok(l, 201);
  course.lessonId = l.json.id;
  ok(await api('PATCH', `/academy/manage/courses/${course.id}/status`, { role: 'admin', body: { status: 'published' } }));
  const row = db.prepare('SELECT certificate_template, coordinator_name, auto_issue_certificate FROM courses WHERE id = ?').get(course.id);
  assert.deepEqual(row, { certificate_template: 'classic', coordinator_name: 'Dr. QA Coordinator', auto_issue_certificate: 0 });
  // An unknown design is refused.
  ok(await api('PUT', `/academy/manage/courses/${course.id}/certificate-settings`, { role: 'admin', body: { certificate_template: 'nope' } }), 400);
});

test('CERT-10 eligibility: no certificate before every requirement is met', async () => {
  ok(await api('POST', `/academy/courses/${course.id}/certificate-request`, { role: 'a', body: {} }), 403); // not enrolled
  ok(await api('POST', `/academy/courses/${course.id}/enroll`, { role: 'a' }), 201);
  const early = await api('POST', `/academy/courses/${course.id}/certificate-request`, { role: 'a', body: { eligible: true, progress_pct: 100 } });
  ok(early, 409);
  assert.ok(Array.isArray(early.json.checks), 'the refusal lists what is missing');
  ok(await api('GET', `/academy/lessons/${course.lessonId}`, { role: 'a' }));
  ok(await api('POST', `/academy/lessons/${course.lessonId}/complete`, { role: 'a' }), 409); // minimum reading time
  assert.equal(issuedFor('a').length, 0);
});

test('CERT-11 approval issues one certificate with the student\'s own details', async () => {
  db.prepare("UPDATE course_progress SET first_viewed_at = datetime('now', '-2 minutes') WHERE student_id = ? AND lesson_id = ?").run(users.a.id, course.lessonId);
  ok(await api('POST', `/academy/lessons/${course.lessonId}/complete`, { role: 'a' }));
  assert.equal(issuedFor('a').length, 0, 'not automatic: an officer approves it');
  const r = await api('POST', `/academy/courses/${course.id}/certificate-request`, { role: 'a', body: { note: 'QA' } });
  ok(r, 201);
  ok(await api('POST', `/academy/manage/certificate-requests/${r.json.request_id}/approve`, { role: 'rec' }), 403);
  ok(await api('POST', `/academy/manage/certificate-requests/${r.json.request_id}/approve`, { role: 'a' }), 403);
  const ap = await api('POST', `/academy/manage/certificate-requests/${r.json.request_id}/approve`, { role: 'admin' });
  ok(ap);
  certA = ap.json.certificate_code;
  assert.match(certA, CODE_RX);
  assert.ok(certA.startsWith(`MESKC-${CODE}-`));
  ok(await api('POST', `/academy/manage/certificate-requests/${r.json.request_id}/approve`, { role: 'admin' }), 409);
  ok(await api('POST', `/academy/courses/${course.id}/certificate-request`, { role: 'a', body: {} }), 409);

  const c = certRow(certA);
  assert.equal(c.status, 'issued');
  assert.equal(c.student_name, users.a.name);
  assert.equal(c.student_roll_no, users.a.roll_no);
  assert.equal(c.course_title, 'Certificate QA Course');
  assert.equal(c.course_level, 'Beginner');
  assert.equal(c.duration_hours, 6);
  assert.equal(c.coordinator_name, 'Dr. QA Coordinator');
  assert.equal(c.signatory_name, 'Principal');
  assert.equal(c.template_key, 'classic');
  assert.match(c.completed_on || '', /^\d{4}-\d{2}-\d{2}$/);
  assert.match(c.started_on || '', /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(issuedFor('a').length, 1);
  const mine = await api('GET', '/academy/certificates', { role: 'a' });
  ok(mine);
  const listed = mine.json.certificates.find(x => x.certificate_code === certA);
  assert.ok(listed, 'shown in the student\'s certificates');
  assert.equal(listed.student_roll_no, users.a.roll_no);
  const ov = await api('GET', '/academy/overview', { role: 'a' });
  ok(ov);
  assert.ok(ov.json.certificates.some(x => x.certificate_code === certA), 'shown on the dashboard summary');
});

test('CERT-12 the PDF, preview and QR carry this certificate\'s ID and verification address', async () => {
  const pdf = await api('GET', `/academy/certificates/${certA}/pdf`, { role: 'a' });
  ok(pdf);
  assert.match(pdf.headers.get('content-type'), /application\/pdf/);
  assert.equal(pdf.buf.subarray(0, 5).toString(), '%PDF-');
  assert.ok(pdf.buf.length > 15000, 'a full certificate, not an empty page');
  const latin = pdf.buf.toString('latin1');
  assert.ok(latin.includes(certA), 'certificate ID printed');
  assert.ok(latin.includes(`/verify/${certA}`), 'its own verification address printed');
  assert.ok(latin.includes(`STUDENT ID ${users.a.roll_no}`), 'student ID printed');
  assert.ok(latin.includes('Dr. QA Coordinator'), 'coordinator printed');
  assert.ok(/MediaBox \[0 0 841\.89 595\.28\]/.test(latin) || /MediaBox\s*\[0 0 842 595\]/.test(latin), 'A4 landscape');
  const row = certRow(certA);
  assert.ok(row.pdf_sha256 && row.pdf_design, 'stored with its fingerprint and design version');
  const again = await api('GET', `/academy/certificates/${certA}/pdf`, { role: 'a' });
  assert.ok(again.buf.equals(pdf.buf), 'the same file on every download');

  const svg = await api('GET', `/academy/certificates/${certA}/preview.svg`, { role: 'a' });
  ok(svg);
  assert.match(svg.headers.get('content-type'), /image\/svg\+xml/);
  assert.ok(svg.text.includes(certA) && svg.text.includes(users.a.name.replace(/&/g, '&amp;')));
  assert.ok(!/<script|onload=|foreignObject/i.test(svg.text), 'the preview holds no script');

  const qr = await api('GET', `/academy/certificates/${certA}/qr`, { role: 'a' });
  ok(qr);
  assert.ok(qr.buf.length > 100);
});

test('CERT-13 only the owner and Academy staff can open a certificate', async () => {
  for (const p of [`/academy/certificates/${certA}/pdf`, `/academy/certificates/${certA}/preview.svg`]) {
    ok(await api('GET', p, { role: 'b' }), 404);
    ok(await api('GET', p, { role: 'rec' }), 404);
    ok(await api('GET', p), 401);
    ok(await api('GET', p, { role: 'admin' }));
  }
  ok(await api('GET', '/academy/manage/certificates', { role: 'a' }), 403);
  ok(await api('GET', '/academy/manage/certificates', { role: 'rec' }), 403);
  ok(await api('GET', '/academy/manage/certificate-templates', { role: 'a' }), 403);
  ok(await api('PUT', `/academy/manage/courses/${course.id}/certificate-settings`, { role: 'a', body: { auto_issue_certificate: true } }), 403);
  ok(await api('PUT', `/academy/manage/courses/${course.id}/certificate-settings`, { role: 'rec', body: { auto_issue_certificate: true } }), 403);
  const id = certRow(certA).id;
  ok(await api('GET', `/academy/manage/certificates/${id}/check`, { role: 'a' }), 403);
  ok(await api('POST', `/academy/manage/certificates/${id}/revoke`, { role: 'a', body: { reason: 'Trying to revoke my own certificate.' } }), 403);
});

test('CERT-14 public verification: valid, printed details only, never cached', async () => {
  const v = await api('GET', `/academy/verify/${certA.toLowerCase()}`);
  ok(v);
  assert.equal(v.json.valid, true);
  assert.equal(v.headers.get('cache-control'), 'no-store');
  const x = v.json.certificate;
  assert.equal(x.certificate_code, certA);
  assert.equal(x.student_name, users.a.name);
  assert.equal(x.course_title, 'Certificate QA Course');
  assert.equal(x.completed_on, certRow(certA).completed_on);
  assert.ok(x.issuer && /Kalladi/.test(x.issuer));
  for (const k of ['student_id', 'email', 'phone', 'student_roll_no', 'pdf_path', 'pdf_sha256', 'approved_by']) assert.ok(!(k in x), `does not reveal ${k}`);
  ok(await api('GET', '/academy/verify/MESKC-ZZ99-2026-AAAAAAAAAA'), 404);
  ok(await api('GET', '/academy/verify/not-a-code'), 404);
});

test('CERT-20 switching automatic issue on issues to students who already completed', async () => {
  await finishCourse('c');
  assert.equal(issuedFor('c').length, 0, 'nothing yet: the course still needs approval');
  const r = await api('PUT', `/academy/manage/courses/${course.id}/certificate-settings`, { role: 'admin', body: { auto_issue_certificate: true } });
  ok(r);
  assert.match(r.json.message, /1 certificate/i);
  const list = issuedFor('c');
  assert.equal(list.length, 1);
  certC = list[0].certificate_code;
  assert.match(certC, CODE_RX);
  assert.equal(list[0].approved_by_name, 'Issued automatically');
  assert.equal(issuedFor('a').length, 1, 'no second certificate for a student who has one');
  const req = db.prepare('SELECT status, certificate_id FROM certificate_requests WHERE course_id = ? AND student_id = ?').all(course.id, users.c.id);
  assert.deepEqual(req.map(x => [x.status, x.certificate_id]), [['approved', list[0].id]], 'recorded as an approved request');
});

test('CERT-21 with automatic issue on, completing the course issues the certificate', async () => {
  await finishCourse('b');
  const list = issuedFor('b');
  assert.equal(list.length, 1);
  assert.equal(list[0].status, 'issued');
  assert.equal(list[0].student_roll_no, users.b.roll_no);
  const log = db.prepare("SELECT details_json FROM course_activity_logs WHERE action = 'academy_certificate_issued' AND student_id = ? ORDER BY id DESC").get(users.b.id);
  assert.ok(log && /"automatic":true/.test(log.details_json || ''), 'logged as automatic');
  const note = db.prepare("SELECT 1 FROM notifications WHERE user_id = ? AND title LIKE '%certificate is ready%'").get(users.b.id);
  assert.ok(note, 'the student is notified');
  // The PDF is drawn on first download.
  const pdf = await api('GET', `/academy/certificates/${list[0].certificate_code}/pdf`, { role: 'b' });
  ok(pdf);
  assert.ok(pdf.buf.toString('latin1').includes(list[0].certificate_code));
});

test('CERT-22 every certificate ID is unique and well formed', () => {
  const codes = db.prepare('SELECT certificate_code FROM certificates').all().map(r => r.certificate_code);
  assert.equal(new Set(codes).size, codes.length);
  for (const c of codes.filter(c => c.includes(`-${CODE}-`))) assert.match(c, CODE_RX);
  const dup = db.prepare("SELECT course_id, student_id, COUNT(*) n FROM certificates WHERE status = 'issued' GROUP BY 1, 2 HAVING n > 1").all();
  assert.deepEqual(dup, []);
});

test('CERT-30 staff search by name, student ID and certificate ID; filters; record check', async () => {
  const byRoll = await api('GET', `/academy/manage/certificates?q=${encodeURIComponent(users.a.roll_no)}`, { role: 'admin' });
  ok(byRoll);
  assert.ok(byRoll.json.certificates.some(x => x.certificate_code === certA));
  const byName = await api('GET', `/academy/manage/certificates?q=${encodeURIComponent(users.a.name.split(' ')[0])}`, { role: 'admin' });
  assert.ok(byName.json.certificates.some(x => x.certificate_code === certA));
  const byCode = await api('GET', `/academy/manage/certificates?q=${certA.slice(-10)}`, { role: 'admin' });
  assert.deepEqual(byCode.json.certificates.map(x => x.certificate_code), [certA]);
  const wild = await api('GET', '/academy/manage/certificates?q=%25', { role: 'admin' });
  assert.equal(wild.json.certificates.length, 0, '% is searched as text, not a wildcard');
  const inCourse = await api('GET', `/academy/manage/certificates?course_id=${course.id}`, { role: 'admin' });
  assert.equal(inCourse.json.certificates.length, 3);
  assert.ok(inCourse.json.totals.total >= 3);
  const check = await api('GET', `/academy/manage/certificates/${certRow(certA).id}/check`, { role: 'admin' });
  ok(check);
  assert.equal(check.json.ok, true, JSON.stringify(check.json.checks));
  assert.equal(check.json.verify_path, `/verify/${certA}`);
  const t = await api('GET', '/academy/manage/certificate-templates', { role: 'admin' });
  ok(t);
  assert.deepEqual(t.json.templates.map(x => x.key).sort(), ['academic', 'classic']);
  const mineCourse = t.json.courses.find(x => x.id === course.id);
  assert.equal(mineCourse.issued, 3);
});

test('CERT-31 sample previews never show a real student', async () => {
  const svg = await api('GET', `/academy/manage/courses/${course.id}/certificate-preview.svg?template=academic&coordinator_name=${encodeURIComponent('Dr. Preview Only')}`, { role: 'admin' });
  ok(svg);
  assert.ok(svg.text.includes('SAMPLE') && svg.text.includes('Dr. Preview Only'));
  for (const s of ['a', 'b', 'c']) assert.ok(!svg.text.includes(users[s].name), 'no real name');
  assert.equal(db.prepare('SELECT coordinator_name FROM courses WHERE id = ?').get(course.id).coordinator_name, 'Dr. QA Coordinator', 'a preview saves nothing');
  const pdf = await api('GET', `/academy/manage/courses/${course.id}/certificate-preview.pdf`, { role: 'admin' });
  ok(pdf);
  assert.equal(pdf.buf.subarray(0, 5).toString(), '%PDF-');
  ok(await api('GET', `/academy/manage/courses/${course.id}/certificate-preview.svg`, { role: 'a' }), 403);
});

test('CERT-40 revocation: verification says revoked, downloads stop, no automatic reissue', async () => {
  const id = certRow(certC).id;
  ok(await api('POST', `/academy/manage/certificates/${id}/revoke`, { role: 'admin', body: { reason: 'Revoked during certificate QA testing.' } }));
  const v = await api('GET', `/academy/verify/${certC}`);
  ok(v);
  assert.equal(v.json.valid, false);
  assert.equal(v.json.certificate.status, 'revoked');
  ok(await api('GET', `/academy/certificates/${certC}/pdf`, { role: 'c' }), 409);
  const svg = await api('GET', `/academy/certificates/${certC}/preview.svg`, { role: 'c' });
  ok(svg);
  assert.ok(svg.text.includes('REVOKED'), 'the preview is marked revoked');
  // Opening the course again (which runs the automatic check) must not issue a new one.
  ok(await api('GET', `/academy/courses/${course.id}`, { role: 'c' }));
  ok(await api('POST', `/academy/courses/${course.id}/certificate-request`, { role: 'c', body: {} }), 409);
  const all = issuedFor('c');
  assert.deepEqual(all.map(x => x.status), ['revoked']);
  const check = await api('GET', `/academy/manage/certificates/${id}/check`, { role: 'admin' });
  assert.ok(check.json.checks.some(x => /Status/.test(x.label) && /Revoked/.test(x.detail)));
});

test('CERT-90 tidy up: archive the QA course', async () => {
  ok(await api('PATCH', `/academy/manage/courses/${course.id}/status`, { role: 'admin', body: { status: 'archived' } }));
});
