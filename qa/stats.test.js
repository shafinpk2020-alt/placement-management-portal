'use strict';
/**
 * Dashboard figures against the database. Every number the four dashboards show
 * is counted a second time here with separately written SQL.
 *
 * NEVER run this against your real database: it signs in, and changes a few
 * applications to test the edge cases. Start a copy as described in
 * qa/api.security.test.js, then:
 *   $env:QA_BASE_URL="http://localhost:4100"; $env:QA_DB_PATH="qa/.tmp/placement.db"; node --test qa/stats.test.js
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
const n = (sql, ...p) => db.prepare(sql).pluck().get(...p);
const tokens = {};
const get = async (role, p) => {
  const r = await fetch(`${BASE}/api${p}`, { headers: { Authorization: `Bearer ${tokens[role]}` } });
  return { status: r.status, body: await r.json() };
};
const ok = async (role, p) => { const r = await get(role, p); assert.equal(r.status, 200, `${p}: ${JSON.stringify(r.body)}`); return r.body; };

const ACTIVE = "SELECT u.id FROM users u JOIN students s ON s.user_id = u.id WHERE u.role = 'student' AND u.status = 'active'";
/** Offers: now offered, hired or declined, or an offer or hire in the log that was not undone by the placement cell. */
const OFFERS = (where = '1 = 1') => `
  SELECT COUNT(*) FROM applications a JOIN drives d ON d.id = a.drive_id WHERE ${where} AND (a.status IN ('offered','hired','declined')
    OR EXISTS (SELECT 1 FROM application_events e WHERE e.application_id = a.id AND e.to_status IN ('offered','hired')
      AND NOT EXISTS (SELECT 1 FROM application_events u WHERE u.application_id = a.id AND u.id > e.id AND u.from_status = 'hired' AND u.to_status IN ('applied','shortlisted','in_process'))))`;

test.before(async () => {
  for (const [role, email] of Object.entries({ admin: 'placement@meskc.ac.in', officer: 'cao@meskc.ac.in', recruiter: 'hr@prodevinfo.com', student: 'student1@meskc.ac.in' })) {
    const r = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'meskc@2026' }) });
    tokens[role] = (await r.json()).token;
    assert.ok(tokens[role], `could not sign in as ${email}`);
  }
});

async function checkAdmin() {
  const s = await ok('admin', '/admin/stats');
  const d = await ok('admin', '/insights/placement');
  const students = n(`SELECT COUNT(*) FROM (${ACTIVE})`);
  const placed = n(`SELECT COUNT(*) FROM students WHERE placed = 1 AND user_id IN (${ACTIVE})`);
  const apps = n(`SELECT COUNT(*) FROM applications WHERE student_id IN (${ACTIVE})`);
  const offers = n(OFFERS(`a.student_id IN (${ACTIVE})`));
  assert.equal(s.students, students); assert.equal(d.kpis.students, students);
  assert.equal(s.placed, placed); assert.equal(d.kpis.placed, placed);
  assert.equal(s.placement_rate, Math.round((placed / students) * 1000) / 10); assert.equal(d.kpis.rate, s.placement_rate);
  assert.equal(s.applications, apps); assert.equal(d.kpis.applications, apps);
  assert.equal(s.offers, offers, 'offers on the card'); assert.equal(d.kpis.offers, offers, 'offers in the analytics');
  assert.equal(s.open_drives, n("SELECT COUNT(*) FROM drives WHERE status = 'open'")); assert.equal(d.kpis.open_drives, s.open_drives);
  assert.equal(s.recruiters, n("SELECT COUNT(*) FROM users WHERE role = 'recruiter' AND status = 'active'"));
  assert.equal(d.kpis.companies, n('SELECT COUNT(*) FROM companies'));
  const pay = `FROM students WHERE placed = 1 AND placed_package > 0 AND user_id IN (${ACTIVE})`;
  assert.equal(s.highest_package, n(`SELECT COALESCE(MAX(placed_package), 0) ${pay}`)); assert.equal(d.salary.highest, s.highest_package);
  assert.ok(Math.abs(s.avg_package - n(`SELECT COALESCE(AVG(placed_package), 0) ${pay}`)) < 0.006); assert.equal(d.salary.average, s.avg_package);
  assert.equal(d.salary.count, n(`SELECT COUNT(*) ${pay}`));
  const hiredStudents = n(`SELECT COUNT(DISTINCT student_id) FROM applications WHERE status = 'hired' AND student_id IN (${ACTIVE})`);
  assert.equal(d.kpis.hired, hiredStudents);
  return { s, d, offers, apps, hiredStudents };
}
/** The cards and the charts add up to the same totals. */
function checkCharts(d) {
  const sum = (rows, key) => rows.reduce((t, r) => t + r[key], 0);
  assert.equal(sum(d.by_status, 'value'), d.kpis.applications, 'status chart');
  assert.equal(d.funnel[0].count, d.kpis.applications, 'funnel: applied');
  assert.equal(d.funnel[3].count, d.kpis.offers, 'funnel: offers');
  assert.equal(d.funnel[4].count, d.kpis.hired_applications, 'funnel: hired');
  assert.ok(d.funnel.every((s, i) => !i || s.count <= d.funnel[i - 1].count), 'a funnel never widens');
  assert.equal(sum(d.monthly, 'applications'), d.kpis.applications, 'trend: applications');
  assert.equal(sum(d.monthly, 'offers'), d.kpis.offers, 'trend: offers');
  assert.equal(sum(d.monthly, 'hires'), d.kpis.hired, 'trend: hires');
}

test('admin: cards, analytics and charts match the database', async () => {
  const { d } = await checkAdmin();
  checkCharts(d);
  const sum = (rows, key) => rows.reduce((t, r) => t + r[key], 0);
  for (const rows of [d.by_department, d.by_year]) { assert.equal(sum(rows, 'total'), d.kpis.students); assert.equal(sum(rows, 'placed'), d.kpis.placed); }
  assert.equal(sum(d.by_company, 'offers'), d.kpis.offers);
  assert.equal(sum(d.by_company, 'applications'), d.kpis.applications);
  assert.ok(!Number.isNaN(Date.parse(d.generated_at)));
});

test('admin: filters narrow every figure the same way', async () => {
  const all = await ok('admin', '/insights/placement');
  for (const dep of all.options.departments) {
    const d = await ok('admin', `/insights/placement?department=${encodeURIComponent(dep)}`);
    assert.equal(d.kpis.students, n(`SELECT COUNT(*) FROM students WHERE department = ? AND user_id IN (${ACTIVE})`, dep));
    assert.equal(d.kpis.applications, n(`SELECT COUNT(*) FROM applications a JOIN students s ON s.user_id = a.student_id WHERE s.department = ? AND a.student_id IN (${ACTIVE})`, dep));
    checkCharts(d);
  }
  const none = await ok('admin', '/insights/placement?year=1999');
  assert.deepEqual([none.kpis.students, none.kpis.rate, none.salary.count, none.funnel[0].count], [0, 0, 0, 0], 'nothing found is zero, not an error');
});

test('demonstration records are counted, labelled and separable', async () => {
  const all = await ok('admin', '/insights/placement');
  const real = await ok('admin', '/insights/placement?records=real');
  const demo = await ok('admin', '/insights/placement?records=demo');
  assert.equal(all.data_quality.students.demo, n(`SELECT COUNT(*) FROM users WHERE is_demo = 1 AND id IN (${ACTIVE})`));
  assert.equal(real.kpis.students, all.data_quality.students.real);
  assert.equal(real.data_quality.has_demo, false);
  assert.equal(real.kpis.students + demo.kpis.students, all.kpis.students);
  assert.equal(real.kpis.applications + demo.kpis.applications, all.kpis.applications);
  checkCharts(real); checkCharts(demo);
});

test('recruiter: only the own company, no student counted twice', async () => {
  const company = n("SELECT c.id FROM companies c JOIN users u ON u.id = c.owner_id WHERE u.email = 'hr@prodevinfo.com'");
  const d = await ok('recruiter', '/insights/recruiter');
  const me = await ok('recruiter', '/company/me');
  const from = 'FROM applications a JOIN drives d ON d.id = a.drive_id WHERE d.company_id = ?';
  assert.equal(d.kpis.applications, n(`SELECT COUNT(*) ${from}`, company)); assert.equal(me.stats.applicants, d.kpis.applications);
  assert.equal(d.kpis.applicants, n(`SELECT COUNT(DISTINCT a.student_id) ${from}`, company));
  assert.equal(d.kpis.shortlisted, n(`SELECT COUNT(*) ${from} AND a.status IN ('shortlisted','in_process')`, company));
  assert.equal(d.kpis.offered, n(`SELECT COUNT(*) ${from} AND a.status = 'offered'`, company));
  assert.equal(d.kpis.hired, n(`SELECT COUNT(DISTINCT a.student_id) ${from} AND a.status = 'hired'`, company)); assert.equal(me.stats.hired, d.kpis.hired);
  assert.equal(d.kpis.offers, n(OFFERS('d.company_id = ?'), company));
  assert.equal(d.kpis.drives, n('SELECT COUNT(*) FROM drives WHERE company_id = ?', company)); assert.equal(me.stats.drives, d.kpis.drives);
  checkCharts(d);
  const other = n('SELECT id FROM drives WHERE company_id != ?', company);
  assert.equal((await get('recruiter', `/insights/recruiter?drive=${other}`)).status, 403);
});

test('student: only the own applications', async () => {
  const id = n("SELECT id FROM users WHERE email = 'student1@meskc.ac.in'");
  const s = await ok('student', '/students/me/stats');
  const d = await ok('student', '/insights/student');
  assert.equal(s.applied, n('SELECT COUNT(*) FROM applications WHERE student_id = ?', id)); assert.equal(d.kpis.applications, s.applied);
  assert.equal(s.shortlisted, n("SELECT COUNT(*) FROM applications WHERE student_id = ? AND status IN ('shortlisted','in_process')", id));
  assert.equal(s.offers, n(OFFERS('a.student_id = ?'), id)); assert.equal(d.kpis.offers, s.offers);
  assert.equal(s.open_drives, n("SELECT COUNT(*) FROM drives WHERE status = 'open'"));
});

test('officer: assessments and content match the database', async () => {
  const d = await ok('officer', '/officer/dashboard');
  assert.equal(d.total_students, n(`SELECT COUNT(*) FROM (${ACTIVE})`));
  assert.equal(d.performance_stats.evaluated, n('SELECT COUNT(*) FROM assessment_results'));
  const avg = n('SELECT AVG(percentage) FROM assessment_results') || 0;
  assert.ok(Math.abs(d.performance_stats.average_percentage - avg) <= 0.051);
  assert.equal(d.performance_stats.pass_rate, Math.round((n('SELECT AVG(passed = 1) FROM assessment_results') || 0) * 100));
  assert.equal(d.total_active_assessments, n("SELECT COUNT(*) FROM assessments WHERE status = 'published' AND is_available = 1"));
  assert.equal(d.project_stats.pending, n("SELECT COUNT(*) FROM student_projects WHERE verification_status IN ('Pending Review','Under Review')"));
  const b = d.breakdown;
  assert.equal(d.total_published_learning_materials, b.published_resources + b.published_links + b.published_guides + b.published_roadmaps);
});

test('each role sees only its own dashboard figures', async () => {
  for (const [role, p] of [['student', '/admin/stats'], ['recruiter', '/admin/stats'], ['officer', '/admin/stats'], ['student', '/insights/placement'], ['recruiter', '/insights/placement'], ['student', '/insights/recruiter'], ['admin', '/insights/recruiter'], ['recruiter', '/officer/dashboard'], ['student', '/officer/dashboard']]) {
    assert.equal((await get(role, p)).status, 403, `${role} ${p}`);
  }
  assert.equal((await fetch(`${BASE}/api/insights/placement`)).status, 401);
});

test('suspended students, declined and withdrawn offers, undone hires and blank departments', async () => {
  const set = (sql, ...p) => db.prepare(sql).run(...p);
  const log = (id, from, to) => set("INSERT INTO application_events (application_id, from_status, to_status) VALUES (?,?,?)", id, from, to);
  const before = await checkAdmin();
  const changed = [];
  const pick = (status) => {
    const a = db.prepare(`SELECT a.* FROM applications a WHERE a.status = ? AND a.student_id IN (${ACTIVE}) AND a.id NOT IN (${changed.map(c => c.id).join(',') || 0}) ORDER BY a.id`).get(status);
    changed.push(a); return a;
  };
  const events = n('SELECT MAX(id) FROM application_events');
  const person = db.prepare("SELECT s.* FROM students s JOIN users u ON u.id = s.user_id WHERE s.placed = 1 AND u.status = 'active' AND u.id != (SELECT id FROM users WHERE email = 'student1@meskc.ac.in')").get();
  try {
    const declined = pick('offered');
    set("UPDATE applications SET status = 'declined' WHERE id = ?", declined.id); log(declined.id, 'offered', 'declined');
    assert.equal((await checkAdmin()).offers, before.offers, 'a declined offer is still an offer made');

    const undone = pick('hired');
    log(undone.id, 'offered', 'hired'); log(undone.id, 'hired', 'shortlisted');
    set("UPDATE applications SET status = 'shortlisted' WHERE id = ?", undone.id);
    const u = await checkAdmin();
    assert.equal(u.offers, before.offers - 1, 'an undone hire is no longer an offer');
    checkCharts(u.d);

    set("UPDATE users SET status = 'suspended' WHERE id = ?", person.user_id);
    const x = await checkAdmin();
    assert.equal(x.s.placed, before.s.placed - 1, 'a suspended student leaves both sides of the rate');
    assert.equal(x.s.students, before.s.students - 1);
    checkCharts(x.d);
    set("UPDATE users SET status = 'active' WHERE id = ?", person.user_id);

    set("UPDATE students SET department = '  ', placed_package = NULL WHERE user_id = ?", person.user_id);
    const y = await checkAdmin();
    assert.ok(y.d.by_department.some(r => r.label === 'Not set'), 'a blank department is "Not set"');
  } finally {
    set("UPDATE users SET status = 'active' WHERE id = ?", person.user_id);
    set('UPDATE students SET department = ?, placed_package = ? WHERE user_id = ?', person.department, person.placed_package, person.user_id);
    for (const c of changed) set('UPDATE applications SET status = ? WHERE id = ?', c.status, c.id);
    set('DELETE FROM application_events WHERE id > ?', events);
  }
  assert.equal((await checkAdmin()).offers, before.offers, 'the copy is back as it was');
});
