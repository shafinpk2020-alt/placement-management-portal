'use strict';
/**
 * Interview conversion, year comparison and the seven PDF and Excel reports.
 * Every figure is counted a second time here with separately written SQL.
 *
 * NEVER run this against your real database: it adds students, changes
 * application dates and, at the end, adds thousands of records. Start a copy as
 * described in qa/api.security.test.js, then:
 *   $env:QA_BASE_URL="http://localhost:4100"; $env:QA_DB_PATH="qa/.tmp/placement.db"; node --test qa/reports.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const Database = require('better-sqlite3');
const { testCopy } = require('./browser');
const Y = require('../server/utils/academicYear');

const { BASE, FILE } = testCopy();
const db = new Database(FILE);
const n = (sql, ...p) => db.prepare(sql).pluck().get(...p);
const KEYS = ['summary', 'students', 'companies', 'applications', 'interviews', 'salary', 'yearly'];
const PASSWORD = 'meskc@2026';
const tokens = {};
const login = async (email) => (await (await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: PASSWORD }) })).json()).token;
const call = (role, p, options = {}) => fetch(`${BASE}/api${p}`, { ...options, headers: { ...(tokens[role] ? { Authorization: `Bearer ${tokens[role]}` } : {}), 'Content-Type': 'application/json' } });
const get = async (p, role = 'admin') => { const r = await call(role, p); const b = await r.json(); assert.equal(r.status, 200, `${p}: ${b.error}`); return b; };
// Downloads use a second admin account, because each account may ask for 30 a minute.
const file = async (key, format, q = '', role = 'admin2') => { const r = await call(role, `/reports/placement/${key}.${format}${q}`); return { status: r.status, headers: r.headers, body: Buffer.from(await r.arrayBuffer()) }; };
const steps = (d) => Object.fromEntries(d.conversion.steps.map(s => [s.key, s]));
const rates = (d) => Object.fromEntries(d.conversion.rates.map(r => [r.key, r]));
const pct = (a, b) => Math.round((a / b) * 1000) / 10;
const ACTIVE = "SELECT id FROM users WHERE role = 'student' AND status = 'active'";
const LIVE = `a.student_id IN (${ACTIVE})`;

/** The files inside a zip, by name. */
function unzip(buf) {
  const out = {};
  let at = buf.readUInt32LE(buf.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1')) + 16);
  while (buf.readUInt32LE(at) === 0x02014b50) {
    const [method, size, nameLen, extra, comment, local] = [buf.readUInt16LE(at + 10), buf.readUInt32LE(at + 20), buf.readUInt16LE(at + 28), buf.readUInt16LE(at + 30), buf.readUInt16LE(at + 32), buf.readUInt32LE(at + 42)];
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + size);
    out[buf.toString('utf8', at + 46, at + 46 + nameLen)] = (method ? zlib.inflateRawSync(raw) : raw).toString('utf8');
    at += 46 + nameLen + extra + comment;
  }
  return out;
}
/** { sheet name: rows of cell values } of a workbook. */
function workbook(buf) {
  const files = unzip(buf);
  const plain = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const names = [...files['xl/workbook.xml'].matchAll(/<sheet name="([^"]+)"/g)].map(m => plain(m[1]));
  return Object.fromEntries(names.map((name, i) => [name, [...files[`xl/worksheets/sheet${i + 1}.xml`].matchAll(/<row [^>]*>(.*?)<\/row>/gs)].map(r =>
    [...r[1].matchAll(/<c r="[A-Z]+\d+"[^>]*?(?:\/>|>(.*?)<\/c>)/gs)].map(c => {
      const v = c[1]?.match(/<v>(.*?)<\/v>/); if (v) return Number(v[1]);
      return plain(c[1]?.match(/<t[^>]*>(.*?)<\/t>/s)?.[1] || '');
    }))]));
}
const rowOf = (sheet, first) => sheet.find(r => r[0] === first);
/** The words of a PDF, in order. */
const pdfText = (buf) => [...buf.toString('latin1').matchAll(/\((.*?(?<!\\))\) Tj/g)].map(m => m[1].replace(/\\([()\\])/g, '$1')).join('\n');

function addStudent(email, created, extra = {}) {
  const id = db.prepare("INSERT INTO users (email, password_hash, role, name, status, created_at) VALUES (?, 'x', 'student', ?, 'active', ?)").run(email, extra.name || email, created).lastInsertRowid;
  db.prepare('INSERT INTO students (user_id, roll_no, department, batch_year, cgpa) VALUES (?, ?, ?, ?, 8)').run(id, `T-${id}`, extra.department || 'Commerce', extra.batch || 2026);
  return id;
}
const apply = (student, drive, at, status = 'applied') => db.prepare('INSERT INTO applications (drive_id, student_id, status, applied_at) VALUES (?, ?, ?, ?)').run(drive, student, status, at).lastInsertRowid;

test.before(async () => {
  for (const [role, email] of Object.entries({ admin: 'placement@meskc.ac.in', admin2: 'officer@meskc.ac.in', officer: 'cao@meskc.ac.in', recruiter: 'hr@prodevinfo.com', student: 'student1@meskc.ac.in' })) {
    tokens[role] = await login(email); assert.ok(tokens[role], `could not sign in as ${email}`);
  }
});

test('academic year: 1 June to 31 May, by the Indian calendar day', () => {
  assert.equal(Y.yearOf('2026-05-31'), '2025-26'); assert.equal(Y.yearOf('2026-06-01'), '2026-27');
  assert.equal(Y.yearOf('2099-12-01'), '2099-00');
  assert.deepEqual(Y.academicYear('2026-27'), { label: '2026-27', start_year: 2026, from: '2026-06-01', to: '2027-05-31' });
  for (const bad of ['2026-28', '2026', '26-27', '', null]) assert.equal(Y.academicYear(bad), null);
  assert.equal(Y.localDay('2026-05-31 18:29:59'), '2026-05-31'); assert.equal(Y.localDay('2026-05-31 18:30:00'), '2026-06-01');
  assert.equal(Y.localDay(null), null); assert.equal(Y.localDay('soon'), null);
  assert.equal(Y.yearBefore('2028-02-29'), '2027-02-28'); assert.equal(Y.isDay('2026-02-30'), false);
});

async function checkConversion(q, where) {
  const d = await get(`/insights/placement${q}`);
  const s = steps(d); const r = rates(d);
  const c = (more = '1 = 1') => n(`SELECT COUNT(*) FROM applications a JOIN drives d ON d.id = a.drive_id JOIN students s ON s.user_id = a.student_id WHERE ${LIVE} AND ${where} AND ${more}`);
  const ever = (list) => `(a.status IN (${list}) OR EXISTS (SELECT 1 FROM application_events e WHERE e.application_id = a.id AND e.to_status IN (${list})))`;
  const INVITED = '(a.id IN (SELECT application_id FROM interviews) OR a.id IN (SELECT application_id FROM interview_slot_invites))';
  const all = c(); const invited = c(INVITED); const offered = c(ever("'offered','hired','declined'")); const hired = c("a.status = 'hired'");
  assert.equal(s.applications.count, all, 'applications');
  assert.equal(s.shortlisted.count, c(ever("'shortlisted','in_process','offered','hired','declined'")), 'shortlisted');
  assert.equal(s.invited.count, invited, 'invited');
  assert.equal(s.released.count, offered, 'offers'); assert.equal(s.selected.count, offered);
  assert.equal(s.accepted.count, hired, 'accepted');
  assert.equal(s.hired.count, n(`SELECT COUNT(DISTINCT a.student_id) FROM applications a JOIN drives d ON d.id = a.drive_id JOIN students s ON s.user_id = a.student_id WHERE ${LIVE} AND ${where} AND a.status = 'hired'`), 'hired students');
  assert.equal(r.application_to_interview.value, all ? pct(invited, all) : null);
  assert.equal(r.acceptance.value, offered ? pct(hired, offered) : null);
  assert.equal(s.attended.count, null, 'attendance is never a number'); assert.equal(s.attended.students, null);
  for (const k of ['attendance', 'interview_to_selection']) { assert.equal(r[k].value, null); assert.equal(r[k].recorded, false); }
  return d;
}
test('conversion: every step and rate, with and without filters', async () => {
  await checkConversion('', '1 = 1');
  const company = n("SELECT d.company_id FROM applications a JOIN drives d ON d.id = a.drive_id WHERE a.status = 'hired' LIMIT 1");
  const job = n('SELECT drive_id FROM interviews i JOIN applications a ON a.id = i.application_id LIMIT 1');
  await checkConversion(`?company=${company}`, `d.company_id = ${company}`);
  await checkConversion(`?job=${job}`, `a.drive_id = ${job}`);
  await checkConversion('?department=Computer%20Science', "s.department = 'Computer Science'");
  await checkConversion('?from=2026-11-01&to=2026-12-31', "date(a.applied_at, '+330 minutes') BETWEEN '2026-11-01' AND '2026-12-31'");
  await checkConversion('?academic_year=2026-27', "date(a.applied_at, '+330 minutes') BETWEEN '2026-06-01' AND '2027-05-31'");
});

test('conversion: nothing to divide by is null, not 0%', async () => {
  const d = await get('/insights/placement?from=2020-01-01&to=2020-02-01');
  assert.equal(steps(d).applications.count, 0);
  for (const r of d.conversion.rates) assert.equal(r.value, null, r.key);
  const x = workbook((await file('summary', 'xlsx', '?from=2020-01-01&to=2020-02-01')).body);
  assert.equal(rowOf(x.Summary, 'Offer acceptance')[1], '—');
});

test('one student hired twice is one placed student, and nobody can apply twice', async () => {
  const twice = n(`SELECT COUNT(*) FROM (SELECT student_id FROM applications a WHERE status = 'hired' AND ${LIVE} GROUP BY student_id HAVING COUNT(*) > 1)`);
  const s = steps(await get('/insights/placement'));
  assert.ok(twice >= 1); assert.ok(s.accepted.count > s.hired.count);
  const a = db.prepare('SELECT drive_id, student_id FROM applications LIMIT 1').get();
  assert.throws(() => apply(a.student_id, a.drive_id, '2026-08-08 00:00:00'), /UNIQUE/);
});

test('filters are checked on the server', async () => {
  for (const q of ['academic_year=2026-28', 'from=2026-02-30', 'to=yesterday', 'from=2026-12-01&to=2026-01-01', 'academic_year=2026-27&from=2026-07-01', 'company=1%20OR%201=1', 'job=-3', 'year=20267', 'status=maybe', 'records=some', 'company=1&company=2']) {
    for (const p of [`/insights/placement?${q}`, `/reports/placement/summary.xlsx?${q}`]) { const r = await call('admin', p); assert.equal(r.status, 400, p); assert.ok((await r.json()).error); }
  }
  assert.equal((await call('admin', '/insights/placement?company=99999')).status, 404);
  assert.equal((await call('admin', '/insights/compare?academic_year=2098-99')).status, 400);
});

test('who may download: admins, and officers only once granted', async () => {
  for (const [role, code] of [['nobody', 401], ['student', 403], ['recruiter', 403], ['officer', 403]]) {
    for (const p of ['/reports/placement', '/reports/placement/students.xlsx', '/reports/placement/summary.pdf']) assert.equal((await call(role, p)).status, code, `${role} ${p}`);
  }
  for (const role of ['student', 'recruiter']) assert.equal((await call(role, '/insights/compare')).status, 403);
  const officer = n("SELECT id FROM users WHERE email = 'cao@meskc.ac.in'");
  const grant = db.prepare("INSERT OR REPLACE INTO officer_permissions (officer_id, permission_key, granted) VALUES (?, 'view_placement_reports', ?)");
  grant.run(officer, 1); assert.equal((await file('students', 'xlsx', '', 'officer')).status, 200);
  grant.run(officer, 0); assert.equal((await file('students', 'xlsx', '', 'officer')).status, 403);
  // A new officer gets it only when it is ticked, whichever way the account is made.
  for (const [email, permissions, want] of [['new1@test.local', undefined, 0], ['new2@test.local', { manage_events: true }, 0], ['new3@test.local', { view_placement_reports: true }, 1]]) {
    const r = await call('admin', '/admin/officers', { method: 'POST', body: JSON.stringify({ name: 'New Officer', email, password: 'Str0ng!pass9', employee_id: email, designation: 'Officer', department: 'Commerce', permissions }) });
    assert.ok(r.ok, JSON.stringify(await r.clone().json()));
    assert.equal(n("SELECT COALESCE(MAX(granted), 0) FROM officer_permissions WHERE permission_key = 'view_placement_reports' AND officer_id = (SELECT id FROM users WHERE email = ?)", email), want, email);
  }
  for (const p of ['nothing.pdf', 'summary.csv', 'constructor.pdf', 'summary.toString', '..%2Fsummary.pdf']) assert.equal((await call('admin', `/reports/placement/${p}`)).status, 404, p);
  assert.equal((await call('admin', '/reports/placement/summary.pdf?colour=red')).status, 400);
});

test('all seven reports, in both formats', async () => {
  const people = db.prepare("SELECT u.email, u.phone FROM users u WHERE u.role = 'student'").all();
  for (const key of KEYS) {
    const pdf = await file(key, 'pdf');
    assert.equal(pdf.status, 200, key); assert.match(pdf.headers.get('content-type'), /pdf/); assert.equal(pdf.headers.get('cache-control'), 'no-store');
    const text = pdfText(pdf.body);
    const pages = Number(pdf.body.toString('latin1').match(/\/Count (\d+)/)[1]);
    assert.ok(pdf.body.subarray(0, 5).equals(Buffer.from('%PDF-'))); assert.ok(text.includes(`Page ${pages} of ${pages}`));
    for (const w of ['M.E.S Kalladi College (Autonomous)', 'Generated on:', 'Contains demonstration data']) assert.ok(text.includes(w), `${key}: ${w}`);
    const xlsx = await file(key, 'xlsx');
    assert.equal(xlsx.status, 200, key); assert.match(xlsx.headers.get('content-disposition'), new RegExp(`meskc-placement-${key}-\\d{4}-\\d\\d-\\d\\d\\.xlsx`));
    const book = workbook(xlsx.body);
    assert.ok(Object.keys(book).length >= 2, `${key}: sheets`);
    const words = `${text}\n${JSON.stringify(book)}`;
    for (const p of people) { assert.ok(!words.includes(p.email), `${key}: an email address`); if (p.phone) assert.ok(!words.includes(p.phone), `${key}: a phone number`); }
    if (key !== 'students') for (const r of db.prepare("SELECT roll_no FROM students WHERE roll_no <> ''").pluck().all()) assert.ok(!words.includes(r), `${key}: a roll number`);
  }
  assert.ok(n("SELECT COUNT(*) FROM officer_activity_logs WHERE action = 'placement_report_exported'") >= 14, 'each download is logged');
});

test('Excel holds real numbers, percentages and dates that match the database', async () => {
  const book = workbook((await file('summary', 'xlsx')).body);
  const students = n(`SELECT COUNT(*) FROM (${ACTIVE})`); const placed = n(`SELECT COUNT(*) FROM students WHERE placed = 1 AND user_id IN (${ACTIVE})`);
  assert.equal(rowOf(book.Summary, 'Students')[1], students);
  assert.ok(Math.abs(rowOf(book.Summary, 'Placement rate')[1] - pct(placed, students) / 100) < 1e-9);
  assert.deepEqual(rowOf(book.Departments, 'Total').slice(0, 3), ['Total', students, placed]);
  assert.deepEqual(rowOf(book['Interview funnel'], 'Interview attended').slice(1), ['Not recorded', 'Not recorded', 'Not recorded']);
  assert.equal(rowOf(book.Summary, 'Generated on')[1], Math.round(Date.parse(`${Y.today()}T00:00:00Z`) / 864e5) + 25569);
  const list = workbook((await file('students', 'xlsx', '?department=Computer%20Science')).body).Students;
  const total = rowOf(list, 'Total'); const head = list.findIndex(r => r[0] === 'Name');
  assert.equal(list.indexOf(total) - head - 1, n(`SELECT COUNT(*) FROM students WHERE department = 'Computer Science' AND user_id IN (${ACTIVE})`));
  assert.ok(list.slice(head + 1, list.indexOf(total)).every(r => r[2] === 'Computer Science'));
  const pay = workbook((await file('salary', 'xlsx')).body);
  assert.equal(rowOf(pay.Bands, 'Total')[1], n(`SELECT COUNT(*) FROM students WHERE placed = 1 AND placed_package > 0 AND user_id IN (${ACTIVE})`));
});

test('year comparison: no history is "not recorded", then real history with equal periods', async () => {
  const before = await get('/insights/compare');
  assert.equal(before.previous.recorded, false);
  for (const m of before.metrics) { assert.equal(m.previous, null, m.key); assert.equal(m.difference, null); assert.equal(m.growth, null); }

  const today = Y.today(); const running = Y.yearOf(today); const last = Y.previousYear(running); const cut = Y.yearBefore(today);
  const next = new Date(Date.parse(`${cut}T00:00:00Z`) + 864e5).toISOString().slice(0, 10);
  const drive = n("SELECT id FROM drives WHERE status = 'open' LIMIT 1"); const other = n("SELECT id FROM drives WHERE status = 'open' AND id <> ? LIMIT 1", drive);
  const start = new Date(Date.parse(`${last.from}T00:00:00Z`) - 330 * 60000); // midnight in India
  const utc = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
  const a = addStudent('hist1@test.local', utc(start.getTime()));
  const b = addStudent('hist2@test.local', `${cut} 06:00:00`);
  apply(a, drive, utc(start.getTime()));            // the first second of last year
  apply(b, drive, `${cut} 06:00:00`);               // the last day counted
  apply(b, other, `${next} 06:00:00`);              // one day after the cut: left out while this year runs
  const c = await get('/insights/compare');
  const m = Object.fromEntries(c.metrics.map(x => [x.key, x]));
  assert.equal(c.previous.recorded, true); assert.equal(c.previous.to, c.incomplete ? cut : last.to); assert.equal(c.current.to, today);
  assert.equal(m.students.previous, 2); assert.equal(m.applications.previous, c.incomplete ? 2 : 3);
  assert.equal(m.applications.difference, m.applications.current - m.applications.previous);
  assert.equal(m.applications.growth, pct(m.applications.current - m.applications.previous, m.applications.previous));
  assert.equal(m.placed.previous, 0); assert.equal(m.placed.growth, null, 'no growth from zero');
  assert.equal(m.average_package.previous, null, 'nobody placed is not an average of zero'); assert.equal(m.eligible.previous, null);
  // The whole of last year, now that it is chosen, is not cut.
  const whole = await get(`/insights/compare?academic_year=${last.label}`);
  assert.equal(whole.incomplete, false); assert.equal(whole.metrics.find(x => x.key === 'applications').current, 3); assert.equal(whole.previous.recorded, false);
  const page = await get(`/insights/placement?academic_year=${last.label}`);
  assert.equal(steps(page).applications.count, 3); assert.equal(page.kpis.students, 2);
  assert.equal(rowOf(workbook((await file('yearly', 'xlsx')).body)['All years'], last.label)[2], 3);
  // One second earlier is the year before.
  db.prepare('UPDATE applications SET applied_at = ? WHERE student_id = ?').run(utc(start.getTime() - 1000), a);
  assert.equal(steps(await get(`/insights/placement?academic_year=${last.label}`)).applications.count, 2);
});

test('missing values and awkward names do not break a report', async () => {
  const id = addStudent('odd@test.local', '2026-08-10 05:00:00', { name: '=HYPERLINK("http://x")<b>&\u0001 (Zoë) \\' });
  db.prepare("UPDATE students SET department = NULL, batch_year = NULL, cgpa = NULL, roll_no = NULL, placed = 1, placed_company = NULL, placed_package = NULL WHERE user_id = ?").run(id);
  const row = workbook((await file('students', 'xlsx')).body).Students.find(r => String(r[0]).startsWith('=HYPERLINK'));
  assert.equal(row[0], '=HYPERLINK("http://x")<b>& (Zoë) \\'); assert.equal(row[5], 'Not recorded'); assert.equal(row[10], 'Not recorded');
  db.prepare("UPDATE users SET name = 'Zoë — “Ann”' WHERE id = ?").run(addStudent('dash@test.local', '2026-08-10 05:00:00'));
  const pdf = await file('students', 'pdf');
  assert.equal(pdf.status, 200); assert.ok(pdfText(pdf.body).includes('Zo\xeb \x97 \x93Ann\x94'), 'accents, dashes and quotes survive');
  const d = await get('/insights/placement?academic_year=2026-27');
  assert.ok(d.undated_placed >= 1, 'a placement without a date is reported, not guessed');
});

test('thousands of records: quick, and a PDF that would be too long is refused', async () => {
  const drives = db.prepare("SELECT id FROM drives WHERE status = 'open'").pluck().all();
  db.transaction(() => { for (let i = 0; i < 6000; i += 1) { const id = addStudent(`bulk${i}@test.local`, '2026-09-01 05:00:00'); for (let k = 0; k < 4; k += 1) apply(id, drives[(i + k) % drives.length], '2026-09-02 05:00:00', ['applied', 'shortlisted', 'offered'][(i + k) % 3]); } })();
  const timed = async (what, fn) => { const t = Date.now(); const r = await fn(); const ms = Date.now() - t; console.log(`  ${what}: ${ms} ms`); assert.ok(ms < 5000, `${what} took ${ms} ms`); return r; };
  await timed('analytics', () => get('/insights/placement')); await timed('comparison', () => get('/insights/compare'));
  const x = await timed('student report, Excel', () => file('students', 'xlsx')); assert.equal(x.status, 200);
  assert.ok(workbook(x.body).Students.length > 6000);
  const p = await file('students', 'pdf'); assert.equal(p.status, 413); assert.match(JSON.parse(p.body).error, /Choose Excel/);
  assert.equal((await timed('summary, PDF', () => file('summary', 'pdf'))).status, 200);
});

test('one account cannot ask for reports without end', async () => {
  let r; for (let i = 0; i < 31; i += 1) r = await call('admin', '/reports/placement/nothing.pdf');
  assert.equal(r.status, 429); assert.match((await r.json()).error, /Wait a minute/);
});
