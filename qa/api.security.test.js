'use strict';
/**
 * QA regression suite — MESKC Placement Portal
 * ------------------------------------------------------------------
 * Uses only Node's built-in test runner and fetch (Node 18+), so it needs
 * no new dependencies. Every test asserts the CORRECT behaviour: a failing
 * test is an open bug (IDs match QA_TEST_REPORT.md).
 *
 * NEVER run this against your real database. It creates records.
 * Start a throwaway copy first (PowerShell):
 *
 *   node qa/make-test-copy.js
 *   $env:PORT=4100; $env:DB_PATH="qa/.tmp/placement.db"; $env:UPLOAD_DIR="$PWD\qa\.tmp\uploads"; node server/index.js
 *
 * Then, in a second terminal:
 *
 *   $env:QA_BASE_URL="http://localhost:4100"; $env:QA_DB_PATH="qa/.tmp/placement.db"; node --test qa/api.security.test.js
 *
 * QA_DB_PATH is optional (enables the assessment-timer test).
 * QA_DESTRUCTIVE=1 also runs the test that crashes the server (BUG-003).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const BASE = (process.env.QA_BASE_URL || '').replace(/\/$/, '');
const PW = 'meskc@2026';
const ACCOUNTS = {
  admin: 'placement@meskc.ac.in',
  officer: 'cao@meskc.ac.in',
  rec: 'hr@prodevinfo.com',
  stu: 'student2@meskc.ac.in',
  stu2: 'student3@meskc.ac.in'
};

if (!BASE) {
  test('QA_BASE_URL is set', () => assert.fail('Set QA_BASE_URL to a server running on a TEST COPY of the database.'));
  return;
}
if (/:4000\b/.test(BASE) && !process.env.QA_I_KNOW_THIS_IS_A_COPY) {
  test('refuse default port', () => assert.fail('Port 4000 is the default (real) server. Use a copy on another port, or set QA_I_KNOW_THIS_IS_A_COPY=1.'));
  return;
}

const tokens = {};
async function api(method, p, { body, role, raw, headers = {} } = {}) {
  const h = { ...headers };
  if (role) h.Authorization = 'Bearer ' + tokens[role];
  let payload;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) { h['Content-Type'] = 'application/json'; payload = raw ? body : JSON.stringify(body); }
  const r = await fetch(BASE + '/api' + p, { method, headers: h, body: payload });
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch (_) { /* not json */ }
  return { status: r.status, text, json, headers: r.headers };
}
const uniq = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

test.before(async () => {
  for (const [k, email] of Object.entries(ACCOUNTS)) {
    const r = await api('POST', '/auth/login', { body: { email, password: PW } });
    assert.equal(r.status, 200, `login ${email}: ${r.text}`);
    tokens[k] = r.json.token;
  }
});

/* ---------------- Authentication ---------------- */
test('AUTH-01 wrong password is rejected with 401', async () => {
  const r = await api('POST', '/auth/login', { body: { email: ACCOUNTS.stu, password: 'wrong-password' } });
  assert.equal(r.status, 401);
});

test('AUTH-02 self-registration as admin is refused', async () => {
  const r = await api('POST', '/auth/register', { body: { name: 'QA', email: `qa_${uniq()}@test.local`, password: 'QaPass2026x', role: 'admin' } });
  assert.equal(r.status, 400);
});

test('AUTH-03 duplicate email (different case) is refused', async () => {
  const r = await api('POST', '/auth/register', { body: { name: 'QA', email: ACCOUNTS.stu.toUpperCase(), password: 'QaPass2026x', role: 'student' } });
  assert.equal(r.status, 409);
});

test('BUG-010 non-string login email returns 400, not 500', async () => {
  const r = await api('POST', '/auth/login', { body: { email: { a: 1 }, password: 'x' } });
  assert.equal(r.status, 400, r.text);
});

test('BUG-017 whitespace-only name is refused at registration', async () => {
  const r = await api('POST', '/auth/register', { body: { name: '   ', email: `qa_${uniq()}@test.local`, password: 'QaPass2026x', role: 'student' } });
  assert.equal(r.status, 400, r.text);
});

test('BUG-017 absurdly long name is refused at registration', async () => {
  const r = await api('POST', '/auth/register', { body: { name: 'A'.repeat(5000), email: `qa_${uniq()}@test.local`, password: 'QaPass2026x', role: 'student' } });
  assert.equal(r.status, 400, r.text);
});

test('BUG-001 token signed with the built-in default secret is rejected', async () => {
  let jwt;
  try { jwt = require(path.join(__dirname, '..', 'node_modules', 'jsonwebtoken')); } catch (_) { return; }
  const forged = jwt.sign({ id: 1, role: 'admin' }, 'meskc-placement-dev-secret-change-me');
  const r = await fetch(BASE + '/api/admin/stats', { headers: { Authorization: 'Bearer ' + forged } });
  assert.equal(r.status, 401, 'Server accepted a token forged with the public default JWT secret.');
});

test('BUG-012 token stops working after logout', async () => {
  const login = await api('POST', '/auth/login', { body: { email: ACCOUNTS.stu2, password: PW } });
  const t = login.json.token;
  await fetch(BASE + '/api/auth/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + t } });
  const r = await fetch(BASE + '/api/auth/me', { headers: { Authorization: 'Bearer ' + t } });
  assert.equal(r.status, 401, 'Token still valid after logout.');
});

/* ---------------- Role-based access ---------------- */
test('RBAC-01 protected routes need a token', async () => {
  for (const p of ['/admin/stats', '/students/me', '/drives', '/helpdesk/my-tickets', '/officer/dashboard', '/coding/questions']) {
    const r = await api('GET', p);
    assert.equal(r.status, 401, p);
  }
});

test('RBAC-02 student cannot reach admin or officer APIs', async () => {
  for (const p of ['/admin/stats', '/admin/users', '/officer/dashboard', '/assessments/questions', '/helpdesk/manage/tickets']) {
    const r = await api('GET', p, { role: 'stu' });
    assert.equal(r.status, 403, p);
  }
});

test('RBAC-03 recruiter cannot open another company\'s drive applicants', async () => {
  const r = await api('GET', '/drives/2/applications', { role: 'rec' });
  assert.equal(r.status, 403);
});

test('BUG-005 officer without manage_helpdesk is refused', async () => {
  const me = await api('GET', '/auth/me', { role: 'officer' });
  if (me.json.permissions?.manage_helpdesk) return; // permission actually granted: nothing to test
  const r = await api('GET', '/helpdesk/manage/tickets', { role: 'officer' });
  assert.equal(r.status, 403, 'Officer reached help-desk management without the permission.');
});

/* ---------------- Business rules ---------------- */
test('BUG-007 student cannot store Class 10 marks above 100%', async () => {
  const before = (await api('GET', '/students/me', { role: 'stu' })).json.student.tenth_pct;
  const r = await api('PUT', '/students/me', { role: 'stu', body: { tenth_pct: 150 } });
  if (r.status === 200) await api('PUT', '/students/me', { role: 'stu', body: { tenth_pct: before } });
  assert.equal(r.status, 400, 'tenth_pct=150 was accepted.');
});

test('BUG-008 a rejected application cannot jump straight to "offered"', async () => {
  const list = await api('GET', '/drives/1/applications', { role: 'rec' });
  const apps = list.json.applications || list.json.applicants || [];
  const rejected = apps.find(a => a.status === 'rejected');
  if (!rejected) return;
  const r = await api('PATCH', `/applications/${rejected.id}/status`, { role: 'rec', body: { status: 'offered' } });
  if (r.status === 200) await api('PATCH', `/applications/${rejected.id}/status`, { role: 'rec', body: { status: 'rejected' } });
  assert.notEqual(r.status, 200, 'rejected -> offered was allowed.');
});

test('BUG-009 closing an unapproved drive must not publish it to students', async () => {
  const c = await api('POST', '/drives', { role: 'rec', body: { title: 'QA unapproved ' + uniq() } });
  assert.equal(c.status, 201, c.text);
  const id = c.json.drive.id;
  await api('POST', `/drives/${id}/close`, { role: 'rec' });
  const r = await api('GET', `/drives/${id}`, { role: 'stu' });
  assert.equal(r.status, 404, 'Student can read a drive the placement cell never approved.');
});

test('BUG-014 drive with impossible criteria is refused', async () => {
  const r = await api('POST', '/drives', { role: 'rec', body: { title: 'QA invalid ' + uniq(), min_cgpa: 15, ctc_min: 10, ctc_max: 2, openings: -3 } });
  assert.equal(r.status, 400, r.text.slice(0, 120));
});

test('BUG-004 late assessment submission is not graded', { skip: !process.env.QA_DB_PATH && 'set QA_DB_PATH to enable' }, async () => {
  const Database = require(path.join(__dirname, '..', 'node_modules', 'better-sqlite3'));
  const db = new Database(path.resolve(process.env.QA_DB_PATH));
  const start = await api('POST', '/assessments/2/start', { role: 'stu2' });
  if (start.status !== 201 && start.status !== 200) return; // attempts used up
  const att = start.json.attempt.id;
  const answers = {};
  for (const q of start.json.questions) {
    const c = db.prepare('SELECT id FROM question_options WHERE question_id = ? AND is_correct = 1').get(q.id);
    if (c) answers[q.id] = c.id;
  }
  db.prepare("UPDATE assessment_attempts SET expires_at = datetime('now','-1 hour') WHERE id = ?").run(att);
  db.close();
  const r = await api('POST', `/assessments/attempts/${att}/submit`, { role: 'stu2', body: { answers } });
  assert.ok(!(r.json?.result?.percentage > 0), `Submitted 1 hour late and still scored ${r.json?.result?.percentage}%.`);
});

/* ---------------- Privacy / data exposure ---------------- */
test('BUG-015 coding leaderboard does not expose CGPA to students', async () => {
  const r = await api('GET', '/coding/leaderboard', { role: 'stu' });
  assert.equal(r.status, 200);
  assert.ok(!/"cgpa"/.test(r.text), 'Leaderboard returns every student\'s CGPA.');
});

test('BUG-016 mock interview cannot be built from an unapproved drive', async () => {
  const c = await api('POST', '/drives', { role: 'rec', body: { title: 'QA secret ' + uniq(), description: 'CONFIDENTIAL-QA' } });
  const r = await api('POST', '/mock-interviews/start', { role: 'stu', body: { mode: 'company', drive_id: c.json.drive.id } });
  assert.ok(!/CONFIDENTIAL-QA/.test(r.text), 'Pending drive details leaked through mock interview.');
});

/* ---------------- Uploads & sandbox ---------------- */
test('UPL-01 profile photo with non-image content is refused', async () => {
  const fd = new FormData();
  fd.append('photo', new Blob(['not an image'], { type: 'image/jpeg' }), 'x.jpg');
  const r = await api('POST', '/photos/me', { role: 'stu', body: fd });
  assert.equal(r.status, 400);
});

test('BUG-011 resume with non-PDF content is refused', async () => {
  const fd = new FormData();
  fd.append('resume', new Blob(['<html><script>alert(1)</script></html>'], { type: 'application/pdf' }), 'resume.pdf');
  const r = await api('POST', '/students/me/resume', { role: 'stu', body: fd });
  assert.equal(r.status, 400, 'HTML file renamed to .pdf was accepted as a resume.');
});

test('BUG-002 coding sandbox does not expose the host process', async () => {
  // Read-only probe: only checks whether `process` is reachable. Runs nothing.
  const code = "let ok='blocked';try{const P=this.constructor.constructor('return process')();ok=typeof P.pid==='number'?'ESCAPED':'blocked'}catch(e){}console.log(ok)";
  const r = await api('POST', '/coding/questions/1/run', { role: 'stu', body: { language: 'javascript', source_code: code } });
  assert.ok(!/ESCAPED/.test(r.text), 'Student code reached the real Node.js process.');
});

/* ---------------- Headers ---------------- */
test('SEC-01 security headers are present', async () => {
  const r = await fetch(BASE + '/');
  assert.ok(r.headers.get('content-security-policy'));
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(r.headers.get('x-frame-options'));
});

/* ---------------- Resilience (destructive: crashes a vulnerable server) ---------------- */
test('BUG-003 server survives a malformed competition_id', { skip: !process.env.QA_DESTRUCTIVE && 'set QA_DESTRUCTIVE=1 (kills a vulnerable server)' }, async () => {
  try {
    await api('POST', '/coding/questions/1/submit', { role: 'stu', body: { language: 'python', source_code: 'print(1)', competition_id: true } });
  } catch (_) { /* connection reset */ }
  await new Promise(r => setTimeout(r, 1500));
  const h = await fetch(BASE + '/api/health').then(r => r.status).catch(() => 0);
  assert.equal(h, 200, 'Server process died.');
});
