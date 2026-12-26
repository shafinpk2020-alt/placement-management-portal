#!/usr/bin/env node
/* ==========================================================================
   DEMO DATA: complete PY101 for Student 1 (student1@meskc.ac.in) for a
   college project presentation. Reversible with revert.js.

   What it does, in order:
   1. Backs up the database (SQLite online backup, safe while the server runs)
      and snapshots Student 1's existing Academy rows into a manifest.
   2. Walks the course through the portal's own HTTP APIs on the running
      server, exactly as a student and the placement cell would: opens every
      lesson (respecting the 10-second reading minimum), runs the practicals
      on the server's code runner, takes each module quiz, submits the five
      assignments and the final project (placement cell approves them), takes
      the final examination, requests the certificate and the placement cell
      approves it. Progress, marks and completion are all computed by the
      server; nothing is written straight into progress or result columns.
   3. Marks the one new certificate as a demonstration (certificates.is_demo)
      and rebuilds its PDF, which then carries a DEMONSTRATION watermark,
      ribbon and footer. Demo certificates are hidden from recruiters.
   4. Records every new row id in the manifest and checks that no other
      student's Academy records and no course content changed.

   Usage (with the portal running on port 4000):
     node scripts/demo-student1/apply.js
   Environment: DEMO_BASE_URL (default http://localhost:4000),
                DEMO_PASSWORD (default: the README demo password).
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..', '..');
const Database = require(path.join(ROOT, 'node_modules', 'better-sqlite3'));
const { DB_PATH, UPLOAD_DIR, COLLEGE, PUBLIC_BASE_URL } = require(path.join(ROOT, 'server', 'config'));
const { buildCertificatePdf } = require(path.join(ROOT, 'server', 'utils', 'certificatePdf'));

const BASE = (process.env.DEMO_BASE_URL || 'http://localhost:4000').replace(/\/$/, '');
const PASSWORD = process.env.DEMO_PASSWORD || 'meskc@2026';
const STUDENT_EMAIL = 'student1@meskc.ac.in';
const REVIEWER_EMAIL = 'placement@meskc.ac.in';
const COURSE_CODE = 'PY101';
const OUT_DIR = process.env.DEMO_OUT_DIR ? path.resolve(process.env.DEMO_OUT_DIR) : path.join(ROOT, 'data', 'demo-student1');
const MANIFEST = path.join(OUT_DIR, 'manifest.json');
const CERT_DIR = path.join(UPLOAD_DIR, 'academy_certificates');
const DEMO_NOTE = 'Demonstration data prepared for the college project presentation.';

/* ---------------------------------------------------------------- helpers */
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log(...a);
function fail(msg) { console.error(`\nSTOPPED: ${msg}`); process.exit(1); }

const tokens = {};
async function api(method, p, { body, as } = {}) {
  const h = {};
  if (as) h.Authorization = 'Bearer ' + tokens[as];
  let payload;
  if (body !== undefined) { h['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  const r = await fetch(BASE + '/api' + p, { method, headers: h, body: payload });
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch (_) { /* not json */ }
  return { status: r.status, json, text };
}
async function must(method, p, opts, expect = [200, 201]) {
  const r = await api(method, p, opts);
  if (!expect.includes(r.status)) fail(`${method} ${p} returned ${r.status}: ${r.text.slice(0, 300)}`);
  return r.json;
}

// Practical solutions (the same ones the QA suite uses), keyed by module number.
const SOLUTIONS = {
  1: 'name = input()\nyear = int(input())\nprint(f"Hello, {name}!")\nprint(f"In 2030 you will be {2030 - year} years old.")\n',
  2: 'scores = [int(x) for x in input().split()]\nprint(f"Scores: {len(scores)}")\nprint(f"Highest: {max(scores)}")\nprint(f"Lowest: {min(scores)}")\nprint(f"Average: {sum(scores)/len(scores):.1f}")\nprint(f"Passed: {len([s for s in scores if s >= 60])}")\n',
  3: ['class BankAccount:', '    def __init__(self, owner, balance=0):', '        self.owner = owner', '        self.balance = balance',
    '    def deposit(self, amount):', '        self.balance += amount', '    def withdraw(self, amount):', '        if amount > self.balance:',
    '            print("Insufficient funds")', '        else:', '            self.balance -= amount', '    def __str__(self):',
    '        return f"{self.owner}: Rs. {self.balance}"', 'account = BankAccount("Asha", 1000)', 'print(account)', 'account.deposit(500)',
    'print(account)', 'account.withdraw(2000)', 'account.withdraw(200)', 'print(account)', ''].join('\n'),
  4: ['import sys', 'for line in sys.stdin:', '    line = line.strip()', '    if not line:', '        continue', '    a, b = line.split()', '    try:',
    '        print(f"{a} / {b} = {float(a) / float(b)}")', '    except ZeroDivisionError:', '        print(f"{a} / {b} -> cannot divide by zero")',
    '    except ValueError:', '        print(f"{a} / {b} -> invalid number")', ''].join('\n'),
  5: ['import sys', 'totals = {}', 'for line in sys.stdin:', '    line = line.strip()', '    if not line:', '        continue',
    '    name, dept, score = line.split(",")', '    t = totals.setdefault(dept, [0, 0])', '    t[0] += int(score)', '    t[1] += 1',
    'for dept in sorted(totals):', '    total, n = totals[dept]', '    print(f"{dept}: {total / n:.1f} ({n} student{\'\' if n == 1 else \'s\'})")', ''].join('\n')
};

// Tables touched by a student's Academy journey, and how to find a row's student.
const STUDENT_TABLES = {
  course_enrollments: 'SELECT * FROM course_enrollments WHERE student_id {op} ? ORDER BY id',
  course_progress: 'SELECT * FROM course_progress WHERE student_id {op} ? ORDER BY id',
  module_progress: 'SELECT m.* FROM module_progress m JOIN course_enrollments e ON e.id = m.enrollment_id WHERE e.student_id {op} ? ORDER BY m.id',
  course_quiz_attempts: 'SELECT * FROM course_quiz_attempts WHERE student_id {op} ? ORDER BY id',
  course_exam_attempts: 'SELECT * FROM course_exam_attempts WHERE student_id {op} ? ORDER BY id',
  course_attempt_grants: 'SELECT * FROM course_attempt_grants WHERE student_id {op} ? ORDER BY id',
  assignment_submissions: 'SELECT * FROM assignment_submissions WHERE student_id {op} ? ORDER BY id',
  assignment_reviews: 'SELECT r.* FROM assignment_reviews r JOIN assignment_submissions s ON s.id = r.submission_id WHERE s.student_id {op} ? ORDER BY r.id',
  course_projects: 'SELECT * FROM course_projects WHERE student_id {op} ? ORDER BY id',
  course_project_reviews: 'SELECT r.* FROM course_project_reviews r JOIN course_projects p ON p.id = r.project_id WHERE p.student_id {op} ? ORDER BY r.id',
  certificate_requests: 'SELECT * FROM certificate_requests WHERE student_id {op} ? ORDER BY id',
  certificates: 'SELECT * FROM certificates WHERE student_id {op} ? ORDER BY id',
  course_activity_logs: 'SELECT * FROM course_activity_logs WHERE student_id {op} ? ORDER BY id'
};
const CONTENT_TABLES = ['courses', 'course_modules', 'course_lessons', 'course_quizzes', 'course_final_exams', 'course_quiz_questions', 'course_assignments'];

const sha = (v) => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
function fingerprint(db, studentId) {
  const others = {};
  for (const [t, q] of Object.entries(STUDENT_TABLES)) {
    // Ignore columns a certificate check updates on its own (verification counter).
    const rows = db.prepare(q.replace('{op}', '<>')).all(studentId)
      .map(r => (t === 'certificates' ? { ...r, verification_count: 0, last_verified_at: null } : r));
    others[t] = { rows: rows.length, sha256: sha(rows) };
  }
  const content = {};
  for (const t of CONTENT_TABLES) {
    const rows = db.prepare(`SELECT * FROM ${t} ORDER BY id`).all();
    content[t] = { rows: rows.length, sha256: sha(rows) };
  }
  const people = db.prepare('SELECT u.*, s.* FROM users u LEFT JOIN students s ON s.user_id = u.id ORDER BY u.id').all()
    .map(r => ({ ...r, last_login_at: undefined, updated_at: undefined, token_version: undefined }));
  return { other_students: others, course_content: content, users_and_students: { rows: people.length, sha256: sha(people) } };
}
const maxId = (db, t) => db.prepare(`SELECT COALESCE(MAX(id), 0) AS n FROM ${t}`).get().n;

/** Picks the right option for each question (by its text, since options are shuffled), except `wrong` of them. */
function answersFor(db, questions, wrong = 0) {
  const out = {};
  questions.forEach((q, i) => {
    const row = db.prepare('SELECT options_json, correct_index FROM course_quiz_questions WHERE id = ?').get(q.id);
    const idx = q.options.indexOf(JSON.parse(row.options_json)[row.correct_index]);
    out[q.id] = i < wrong ? (idx + 1) % q.options.length : idx;
  });
  return out;
}

/* ------------------------------------------------------------------- main */
(async () => {
  if (fs.existsSync(MANIFEST)) fail(`demo data was already applied (${path.relative(ROOT, MANIFEST)}). Run revert.js first to apply it again.`);
  const health = await fetch(BASE + '/api/health').then(r => r.ok).catch(() => false);
  if (!health) fail(`the portal is not answering at ${BASE}. Start it with "npm start" first.`);

  const db = new Database(DB_PATH);
  db.pragma('busy_timeout = 10000');
  db.pragma('foreign_keys = ON');

  const student = db.prepare("SELECT id, name, email FROM users WHERE email = ? AND role = 'student'").get(STUDENT_EMAIL);
  if (!student) fail(`no student account ${STUDENT_EMAIL}`);
  const course = db.prepare('SELECT * FROM courses WHERE code = ?').get(COURSE_CODE);
  if (!course) fail(`course ${COURSE_CODE} not found`);
  if (db.prepare("SELECT 1 FROM certificates WHERE student_id = ? AND course_id = ? AND status = 'issued'").get(student.id, course.id)) {
    fail('this student already holds an issued certificate for the course.');
  }

  /* 1. Backup and snapshot ------------------------------------------------ */
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFile = path.join(OUT_DIR, `placement-before-demo-${stamp}.db`);
  log(`Backing up the database to ${path.relative(ROOT, backupFile)} ...`);
  await db.backup(backupFile);

  // The demonstration flag (also added by server/db.js on start).
  if (!db.prepare('PRAGMA table_info(certificates)').all().some(c => c.name === 'is_demo')) {
    db.exec('ALTER TABLE certificates ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0');
    log('Added certificates.is_demo column.');
  }

  const snapshot = {};
  for (const [t, q] of Object.entries(STUDENT_TABLES)) snapshot[t] = db.prepare(q.replace('{op}', '=')).all(student.id);
  const idsBefore = {};
  for (const t of [...Object.keys(STUDENT_TABLES), 'notifications', 'officer_activity_logs']) idsBefore[t] = maxId(db, t);
  const before = fingerprint(db, student.id);
  const startedAt = new Date().toISOString();

  /* 2. The journey, through the portal's APIs ----------------------------- */
  for (const [as, email] of [['stu', STUDENT_EMAIL], ['staff', REVIEWER_EMAIL]]) {
    const r = await api('POST', '/auth/login', { body: { email, password: PASSWORD } });
    if (r.status !== 200) fail(`could not sign in as ${email}: ${r.text.slice(0, 200)}`);
    tokens[as] = r.json.token;
  }
  log(`Signed in as ${student.name} (${STUDENT_EMAIL}) and as the placement cell reviewer.`);

  let detail = await must('GET', `/academy/courses/${course.id}`, { as: 'stu' });
  if (!detail.course.enrollment) {
    await must('POST', `/academy/courses/${course.id}/enroll`, { as: 'stu' });
    detail = await must('GET', `/academy/courses/${course.id}`, { as: 'stu' });
  }

  for (let mi = 0; mi < detail.modules.length; mi++) {
    const m = detail.modules[mi];
    log(`\nModule ${mi + 1}: ${m.title}`);
    const pending = [];
    for (const l of m.lessons) {
      const g = await must('GET', `/academy/lessons/${l.id}`, { as: 'stu' });
      if (g.lesson.activity && g.lesson.activity.check !== 'none' && g.progress?.activity_passed !== 1) {
        const body = g.lesson.activity.check === 'submit'
          ? { mode: 'submit', code: SOLUTIONS[mi + 1] }
          : { mode: 'check', code: SOLUTIONS[mi + 1] };
        const r = await must('POST', `/academy/lessons/${l.id}/activity`, { as: 'stu', body });
        if (body.mode === 'check' && !r.passed && !r.recorded_without_check) fail(`practical "${l.title}" did not pass: ${r.stdout} ${r.stderr}`);
        log(`  practical "${l.title}": ${r.passed ? 'passed on the code runner' : r.recorded_without_check ? 'recorded (runner unavailable)' : 'submitted'}`);
      }
      if (g.progress?.status !== 'completed') pending.push(l);
    }
    if (pending.length) {
      log(`  reading time: waiting 11 s before completing ${pending.length} lesson(s)`);
      await sleep(11000);
      for (const l of pending) await must('POST', `/academy/lessons/${l.id}/complete`, { as: 'stu' });
    }
    log(`  ${m.lessons.length} lessons completed`);

    if (m.quiz) {
      const s = await must('POST', `/academy/quizzes/${m.quiz.id}/start`, { as: 'stu' });
      const a = await must('GET', `/academy/attempts/quiz/${s.attempt_id}`, { as: 'stu' });
      const sub = await must('POST', `/academy/attempts/quiz/${s.attempt_id}/submit`, { as: 'stu', body: { answers: answersFor(db, a.questions, 1) } });
      if (!sub.result.passed) fail(`quiz "${m.quiz.title}" not passed (${sub.result.percentage}%)`);
      log(`  quiz "${m.quiz.title}": ${sub.result.score}/${sub.result.max_score} (${sub.result.percentage}%), passed`);
    }
    detail = await must('GET', `/academy/courses/${course.id}`, { as: 'stu' });
  }

  // Assignments: student submits, the placement cell approves.
  log('\nAssignments');
  const list = (await must('GET', '/academy/assignments', { as: 'stu' })).assignments.filter(a => a.course_id === course.id);
  const marks = [9, 8, 9, 8, 9];
  for (const [i, a] of list.entries()) {
    if (a.status === 'approved') continue;
    const body = a.submission_type === 'text_link'
      ? { content_text: `${DEMO_NOTE} A tested utility module with unit tests, documented and packaged.`, link_url: 'https://example.com/meskc-demo/python-utilities' }
      : { code: `# ${DEMO_NOTE}\n${SOLUTIONS[Math.min(5, i + 1)]}` };
    const s = await must('POST', `/academy/assignments/${a.id}/submit`, { as: 'stu', body });
    const m = Math.min(a.max_marks, marks[i] ?? a.max_marks);
    await must('POST', `/academy/manage/submissions/${s.submission_id}/review`, { as: 'staff', body: { decision: 'approved', marks: m, feedback: `Demonstration review: approved for the project presentation.` } });
    log(`  "${a.title}": submitted and approved, ${m}/${a.max_marks}`);
  }

  // Final project.
  if (detail.course.requirements?.project) {
    await must('POST', `/academy/courses/${course.id}/project`, {
      as: 'stu',
      body: {
        title: detail.course.project_brief?.title || 'Student Records Manager',
        summary: `${DEMO_NOTE} A command-line student records manager with classes, CSV storage, input validation, summary reports and unittest coverage.`,
        repo_url: 'https://example.com/meskc-demo/student-records-manager',
        technologies: 'Python, csv, json, unittest'
      }
    });
    const p = db.prepare('SELECT id FROM course_projects WHERE course_id = ? AND student_id = ?').get(course.id, student.id);
    const max = detail.course.project_brief?.max_marks || 100;
    const pm = Math.min(max, Math.round(max * 0.86));
    await must('POST', `/academy/manage/projects/${p.id}/review`, { as: 'staff', body: { decision: 'approved', marks: pm, feedback: 'Demonstration review: approved for the project presentation.' } });
    log(`\nFinal project: submitted and approved, ${pm}/${max}`);
  }

  // Final examination: 17 of 20 right.
  if (detail.course.exam) {
    const s = await must('POST', `/academy/exams/${detail.course.exam.id}/start`, { as: 'stu' });
    const a = await must('GET', `/academy/attempts/exam/${s.attempt_id}`, { as: 'stu' });
    const wrong = Math.floor(a.questions.length * 0.15);
    const sub = await must('POST', `/academy/attempts/exam/${s.attempt_id}/submit`, { as: 'stu', body: { answers: answersFor(db, a.questions, wrong) } });
    if (!sub.result.passed) fail(`final examination not passed (${sub.result.percentage}%)`);
    log(`Final examination: ${sub.result.score}/${sub.result.max_score} (${sub.result.percentage}%), passed`);
  }

  detail = await must('GET', `/academy/courses/${course.id}`, { as: 'stu' });
  if (!detail.state.completed) fail(`the server does not count the course as completed: ${JSON.stringify(detail.state.checks)}`);
  log(`\nServer reports the course completed: progress ${detail.state.progress_pct}%`);

  // Certificate: request, then approval by the placement cell.
  const req = await must('POST', `/academy/courses/${course.id}/certificate-request`, { as: 'stu', body: { note: DEMO_NOTE } });
  const ap = await must('POST', `/academy/manage/certificate-requests/${req.request_id}/approve`, { as: 'staff' });
  const code = ap.certificate_code;
  log(`Certificate approved: ${code}`);

  /* 3. Mark it as a demonstration and rebuild the PDF --------------------- */
  db.prepare('UPDATE certificates SET is_demo = 1 WHERE certificate_code = ? AND student_id = ?').run(code, student.id);
  const cert = db.prepare('SELECT * FROM certificates WHERE certificate_code = ?').get(code);
  const enrolment = db.prepare('SELECT completed_at FROM course_enrollments WHERE id = ?').get(cert.enrollment_id);
  const verifyUrl = `${PUBLIC_BASE_URL || BASE}/verify/${code}`;
  const pdf = buildCertificatePdf({ ...cert, completed_at: enrolment?.completed_at || null }, COLLEGE, verifyUrl);
  fs.mkdirSync(CERT_DIR, { recursive: true });
  fs.writeFileSync(path.join(CERT_DIR, `${code}.pdf`), pdf);
  db.prepare('UPDATE certificates SET pdf_path = ?, pdf_sha256 = ? WHERE id = ?')
    .run(`${code}.pdf`, crypto.createHash('sha256').update(pdf).digest('hex'), cert.id);
  log('Certificate marked as a demonstration and its PDF rebuilt with the DEMONSTRATION marking.');

  /* 4. Record what changed and check nothing else did --------------------- */
  const created = {};
  for (const [t, q] of Object.entries(STUDENT_TABLES)) {
    created[t] = db.prepare(q.replace('{op}', '=')).all(student.id).filter(r => r.id > idsBefore[t]).map(r => r.id);
  }
  created.notifications = db.prepare("SELECT id FROM notifications WHERE id > ? AND (link LIKE '#/academy%' OR link LIKE '#/cms/academy%')").all(idsBefore.notifications).map(r => r.id);
  created.officer_activity_logs = db.prepare("SELECT id FROM officer_activity_logs WHERE id > ? AND action LIKE 'academy%'").all(idsBefore.officer_activity_logs).map(r => r.id);
  const updated = {
    course_enrollments: snapshot.course_enrollments.map(r => r.id),
    course_progress: snapshot.course_progress.map(r => r.id),
    module_progress: snapshot.module_progress.map(r => r.id)
  };

  const after = fingerprint(db, student.id);
  const unchanged = JSON.stringify(before) === JSON.stringify(after);
  const manifest = {
    purpose: 'Demonstration data for the college project presentation. Reverse with: node scripts/demo-student1/revert.js',
    applied_at: startedAt,
    finished_at: new Date().toISOString(),
    server: BASE,
    database: DB_PATH,
    backup_file: backupFile,
    student: { user_id: student.id, email: student.email, name: student.name },
    course: { id: course.id, code: course.code, title: course.title },
    certificate: { code, id: cert.id, pdf: path.join(CERT_DIR, `${code}.pdf`), verify_url: verifyUrl },
    rows_created: created,
    rows_updated: updated,
    snapshot_before: snapshot,
    integrity: { other_students_and_course_content_unchanged: unchanged, before, after }
  };
  fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2));
  db.close();

  log('\nRows created:');
  for (const [t, ids] of Object.entries(created)) if (ids.length) log(`  ${t}: ${ids.length} (ids ${ids[0]}–${ids[ids.length - 1]})`);
  log('Rows updated (Student 1 only):');
  for (const [t, ids] of Object.entries(updated)) log(`  ${t}: ids ${ids.join(', ')}`);
  log(`\nOther students' records, course content and user accounts unchanged: ${unchanged ? 'YES' : 'NO, see the manifest'}`);
  log(`Manifest: ${path.relative(ROOT, MANIFEST)}`);
  if (!unchanged) process.exitCode = 2;
})().catch(e => fail(e.stack || e.message));
