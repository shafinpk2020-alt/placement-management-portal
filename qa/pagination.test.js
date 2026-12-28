'use strict';
/**
 * Server-side pages: page sizes, totals, sorting, filters and permissions of
 * every list that can be asked for in pages.
 *
 * NEVER run this against your real database: it adds accounts. Start a copy as
 * described in qa/api.security.test.js, then:
 *   $env:QA_BASE_URL="http://localhost:4100"; $env:QA_DB_PATH="qa/.tmp/placement.db"; node --test qa/pagination.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const Database = require('better-sqlite3');

const BASE = (process.env.QA_BASE_URL || '').replace(/\/$/, '');
const FILE = process.env.QA_DB_PATH ? path.resolve(process.env.QA_DB_PATH) : '';
if (!BASE || !FILE || /:4000\b/.test(BASE) || /[\\/]data[\\/]placement\.db$/.test(FILE)) {
  test('uses a test copy', () => assert.fail('Set QA_BASE_URL and QA_DB_PATH to a test copy, never the real portal.'));
  return;
}
const db = new Database(FILE);
const tokens = {};
let turn = 0;
const get = async (who, p) => {
  // Admin requests take turns between accounts, to stay under the limit per user.
  const role = who === 'admin' ? `admin${turn++ % 4}` : who;
  const r = await fetch(`${BASE}/api${p}`, { headers: { Authorization: `Bearer ${tokens[role]}` } });
  return { status: r.status, body: await r.json() };
};
/* [role, address, the rows' key, an id for a row, sorts, a filter that finds fewer] */
const LISTS = [
  ['admin', '/admin/users', 'users', r => r.id, ['name', 'role', 'details', 'status', 'joined'], 'role=recruiter'],
  ['admin', '/admin/drives?status=all', 'drives', r => r.id, [], null],
  ['admin', '/admin/officer-activities', 'activities', r => r.id, ['actor', 'action', 'summary', 'when'], null],
  ['admin', '/officer/activities', 'activities', r => r.id, [], null],
  ['admin', '/drives', 'drives', r => r.id, [], 'status=closed'],
  ['student', '/drives', 'drives', r => r.id, [], 'q=engineer'],
  ['admin', '/explorer/visibility/students', 'students', r => r.student_id, ['student', 'department', 'coding', 'projects', 'consent', 'approval'], 'q=student1'],
  ['admin', '/explorer/students', 'students', r => r.id, [], 'q=python'],
  ['admin', '/explorer/students?coding_perf=active', 'students', r => r.id, [], null],
  ['admin', '/explorer/projects', 'projects', r => r.id, [], null],
  ['admin', '/explorer/coding-performance', 'candidates', r => r.student_id, ['rank', 'student', 'department', 'score', 'solved'], null],
  ['recruiter', '/applications/candidates', 'applications', r => r.id, ['candidate', 'drive', 'department', 'cgpa', 'backlogs', 'stage', 'status', 'applied'], 'status=applied'],
  ['admin', '/helpdesk/manage/tickets', 'tickets', r => r.id, ['code', 'subject', 'student', 'priority', 'status', 'assigned', 'updated'], null],
  ['admin', '/assessments/questions', 'questions', r => r.id, [], 'difficulty=Easy'],
  ['admin', '/events/manage', 'events', r => r.id, ['event', 'starts', 'section', 'registered', 'status'], 'status=draft'],
  ['admin', '/events/manage/certificates', 'certificates', r => r.certificate_code, ['student', 'event', 'code', 'issued', 'status'], null],
  ['student', '/events', 'events', r => r.id, [], null],
  ['admin', '/recommendations/admin/matches', 'matches', r => r.id, ['student', 'drive', 'match', 'eligibility', 'applied'], 'min_score=75'],
  ['admin', '/recommendations/admin/history', 'history', r => r.id, ['student', 'drive', 'event', 'score', 'eligibility', 'when'], null],
  ['recruiter', '/recommendations/drives/36/candidates', 'candidates', r => r.student_id, ['candidate', 'match', 'eligibility', 'academics'], 'min_score=75'],
  ['admin', '/mock-interviews/admin/reports', 'reports', r => r.interview_id, ['student', 'department', 'role', 'overall', 'scores', 'completed'], 'difficulty=Advanced'],
  ['admin', '/mock-interviews/admin/questions', 'questions', r => r.id, [], 'difficulty=Beginner'],
  ['admin', '/academy/manage/enrollments', 'enrollments', r => r.id, ['student', 'course', 'status', 'how', 'progress', 'enrolled', 'due', 'active'], 'status=completed'],
  ['admin', '/academy/manage/submissions', 'submissions', r => r.id, [], null],
  ['admin', '/academy/manage/projects', 'projects', r => r.id, [], null],
  ['admin', '/academy/manage/certificate-requests', 'requests', r => r.id, ['student', 'course', 'requested', 'status', 'reviewer'], null],
  ['admin', '/academy/manage/certificates', 'certificates', r => r.certificate_code, ['code', 'student', 'course', 'issued', 'status', 'verified'], null]
];
const add = (p, more) => `${p}${p.includes('?') ? '&' : '?'}${more}`;

test.before(async () => {
  const adminHash = db.prepare("SELECT password_hash FROM users WHERE email = 'placement@meskc.ac.in'").pluck().get();
  const admins = [0, 1, 2, 3].map(i => [`admin${i}`, `paging-admin${i}@example.test`]);
  for (const [, email] of admins) db.prepare("INSERT OR IGNORE INTO users (email, password_hash, role, name) VALUES (?, ?, 'admin', 'Paging Admin')").run(email, adminHash);
  for (const [role, email] of Object.entries({ ...Object.fromEntries(admins), recruiter: 'hr@prodevinfo.com', student: 'student1@meskc.ac.in' })) {
    const r = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'meskc@2026' }) });
    tokens[role] = (await r.json()).token;
    assert.ok(tokens[role], `could not sign in as ${email}`);
  }
  // Enough accounts to pass the old limit of 500 rows.
  db.transaction(() => {
    const u = db.prepare("INSERT OR IGNORE INTO users (email, password_hash, role, name) VALUES (?, 'x', 'student', ?)");
    const s = db.prepare('INSERT OR IGNORE INTO students (user_id, roll_no, department) SELECT id, ?, ? FROM users WHERE email = ?');
    for (let i = 0; i < 620; i++) { u.run(`paging${i}@example.test`, `Paging Person ${i % 40}`); s.run(`PG${i}`, i % 3 ? 'Physics' : null, `paging${i}@example.test`); }
    // More than the old limits of 1000 enrolments and 200 interview reports.
    db.exec(`INSERT OR IGNORE INTO course_enrollments (course_id, student_id) SELECT c.id, u.id FROM users u, (SELECT id FROM courses ORDER BY id LIMIT 2) c WHERE u.email LIKE 'paging%@example.test' AND u.role = 'student'`);
    db.exec(`INSERT INTO mock_interviews (student_id, category_name, target_role, expires_at, status, completed_at, difficulty)
      SELECT id, 'QA paging', 'Tester', datetime('now'), 'completed', datetime('now'), 'Beginner' FROM users WHERE email LIKE 'paging%@example.test' AND role = 'student' LIMIT 230`);
  })();
});
test.after(() => { db.prepare("DELETE FROM users WHERE email LIKE 'paging%@example.test'").run(); });

for (const [role, address, key, idOf, sorts, filter] of LISTS) {
  test(`${role} ${address}`, async () => {
    const first = await get(role, add(address, 'page=1&page_size=10'));
    assert.equal(first.status, 200, JSON.stringify(first.body));
    const g = first.body.paging;
    assert.ok(g, 'has page details');
    assert.equal(g.page_size, 10);
    assert.equal(g.pages, Math.max(1, Math.ceil(g.total / 10)));
    assert.equal(first.body[key].length, Math.min(10, g.total));

    // Walking the pages meets every row once, in the usual order and in every sorted one.
    for (const sort of [null, ...sorts]) {
      for (const dir of sort ? ['asc', 'desc'] : ['asc']) {
        const seen = [];
        const size = g.total > 100 ? 100 : 25;
        for (let page = 1; page <= Math.max(1, Math.ceil(g.total / size)); page++) {
          const { status, body } = await get(role, add(address, `page=${page}&page_size=${size}${sort ? `&sort=${sort}&dir=${dir}` : ''}`));
          assert.equal(status, 200, `${sort} ${JSON.stringify(body)}`);
          assert.equal(body.paging.page, page);
          seen.push(...body[key].map(idOf));
          if (sort && g.total > 200 && page >= 3) break;
        }
        assert.equal(new Set(seen).size, seen.length, `${sort || 'usual'} ${dir}: a row came twice`);
        if (!(sort && g.total > 200)) assert.equal(seen.length, g.total, `${sort || 'usual'}: rows missing`);
      }
    }

    const beyond = await get(role, add(address, 'page=99999&page_size=10'));
    assert.equal(beyond.body.paging.page, g.pages, 'past the end is the last page');
    if (filter) {
      const f = await get(role, add(address, `${filter}&page=1&page_size=10`));
      assert.ok(f.body.paging.total < g.total, 'a filter also narrows the total');
    }
    for (const wrong of ['page=0', 'page=-1', 'page=1.5', 'page=abc', 'page=1&page_size=7', 'page=1&page_size=100000', 'page=1&page_size=x']) {
      const r = await get(role, add(address, wrong));
      assert.equal(r.status, 400, wrong);
      assert.ok(r.body.error);
    }
    if (sorts.length) {
      assert.equal((await get(role, add(address, 'page=1&sort=password_hash'))).status, 400);
      assert.equal((await get(role, add(address, "page=1&sort=name'%20--"))).status, 400);
      assert.equal((await get(role, add(address, `page=1&sort=${sorts[0]}&dir=down`))).status, 400);
    }
  });
}

test('sorting is right across pages, with missing values last', async () => {
  const names = [];
  for (let page = 1; page <= 3; page++) names.push(...(await get('admin', `/admin/users?role=recruiter&page=${page}&page_size=10&sort=name`)).body.users.map(u => u.name.toLowerCase()));
  assert.deepEqual(names.slice(0, 6), [...new Set(names)].sort().slice(0, 6));
  const d = (await get('admin', '/explorer/visibility/students?q=paging&page=7&page_size=100&sort=department')).body.students;
  assert.equal(d.at(-1).department, null);
});

test('lists that used to stop at a fixed number now reach every record', async () => {
  const count = (sql) => db.prepare(sql).pluck().get();
  const total = async (p) => (await get('admin', add(p, 'page=1&page_size=100'))).body.paging.total;
  const enrolled = count('SELECT COUNT(*) FROM course_enrollments');
  const interviews = count("SELECT COUNT(*) FROM mock_interviews WHERE status IN ('completed','timed_out')");
  const matches = count("SELECT COUNT(*) FROM job_recommendations j JOIN drives d ON d.id = j.drive_id JOIN users u ON u.id = j.student_id JOIN students s ON s.user_id = u.id WHERE d.status = 'open' AND u.status = 'active'");
  assert.ok(enrolled > 1000 && interviews > 200 && matches > 400, 'enough records to pass the old limits');
  assert.equal(await total('/academy/manage/enrollments'), enrolled);
  assert.equal(await total('/mock-interviews/admin/reports'), interviews);
  assert.equal(await total('/recommendations/admin/matches'), matches);
  assert.equal(await total('/recommendations/admin/history'), count('SELECT COUNT(*) FROM recommendation_history'));
  const last = (await get('admin', '/academy/manage/enrollments?page=9999&page_size=100')).body;
  assert.equal(last.paging.to, enrolled);
  assert.ok(last.enrollments.length > 0);
});

test('the added lists keep their permissions', async () => {
  for (const p of ['/recommendations/admin/matches', '/recommendations/admin/history', '/mock-interviews/admin/reports', '/academy/manage/enrollments', '/academy/manage/certificates']) {
    for (const role of ['student', 'recruiter']) assert.equal((await get(role, `${p}?page=1`)).status, 403, `${role} ${p}`);
  }
  assert.equal((await get('student', '/recommendations/drives/36/candidates?page=1')).status, 403);
});

test('without page numbers the answers are as before', async () => {
  assert.equal((await get('admin', '/recommendations/admin/matches')).body.matches.length, 150);
  assert.equal((await get('admin', '/academy/manage/enrollments')).body.enrollments.length, 1000);
  const u = await get('admin', '/admin/users');
  assert.equal(u.body.users.length, 500);
  assert.equal(u.body.paging, undefined);
  const e = await get('admin', '/events/manage');
  assert.equal(e.body.paging.page_size, 20);
});

test('candidates: a recruiter cannot reach another company, search text is literal', async () => {
  const own = db.prepare("SELECT c.id FROM companies c JOIN users u ON u.id = c.owner_id WHERE u.email = 'hr@prodevinfo.com'").pluck().get();
  const other = db.prepare('SELECT id FROM drives WHERE company_id != ?').pluck().get(own);
  assert.equal((await get('recruiter', `/applications/candidates?drive=${other}`)).status, 403);
  assert.equal((await get('recruiter', '/applications/candidates?drive=999999')).status, 404);
  assert.equal((await get('student', '/applications/candidates')).status, 403);
  assert.equal((await get('recruiter', '/applications/candidates?status=nonsense')).status, 400);
  assert.equal((await get('recruiter', '/applications/candidates?q=%25')).body.paging.total, 0);
  const all = (await get('recruiter', '/applications/candidates?page_size=100')).body;
  assert.equal(all.paging.total, db.prepare('SELECT COUNT(*) FROM applications a JOIN drives d ON d.id = a.drive_id WHERE d.company_id = ?').pluck().get(own));
  assert.equal((await fetch(`${BASE}/api/applications/candidates`)).status, 401);
});
