'use strict';
/**
 * Skill Academy end-to-end suite — MESKC Placement Portal
 * ------------------------------------------------------------------
 * Walks one student through the whole Python course (PY101) against the
 * API: enrolment, locks, lessons, practical checks, quizzes, assignments,
 * final project, final examination, certificate request, officer review,
 * PDF download, public verification and revocation. It also checks
 * permissions for every role and the database's integrity afterwards.
 *
 * NEVER run this against your real database. It creates records and edits
 * timestamps directly in the database file. Use a throwaway copy
 * (PowerShell):
 *
 *   node qa/make-test-copy.js
 *   $env:PORT=4100; $env:DB_PATH="qa/.tmp/placement.db"; $env:UPLOAD_DIR="$PWD\qa\.tmp\uploads"; node server/index.js
 *
 * Then, in a second terminal:
 *
 *   $env:QA_BASE_URL="http://localhost:4100"; $env:QA_DB_PATH="qa/.tmp/placement.db"; node --test qa/academy.test.js
 *
 * Reset the copy (make-test-copy.js) before each run: the walk-through
 * expects the student not to be enrolled yet.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const BASE = (process.env.QA_BASE_URL || '').replace(/\/$/, '');
const DB_FILE = process.env.QA_DB_PATH ? path.resolve(process.env.QA_DB_PATH) : '';
const PW = 'meskc@2026';
const ACCOUNTS = {
  admin: 'placement@meskc.ac.in',
  officer: 'cao@meskc.ac.in',
  rec: 'hr@prodevinfo.com',
  stu: 'student2@meskc.ac.in',
  stu2: 'student3@meskc.ac.in'
};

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

/** Pretend the student opened a lesson a minute ago (minimum reading time). */
const backdateViews = (studentId) => db.prepare("UPDATE course_progress SET first_viewed_at = datetime('now', '-2 minutes') WHERE student_id = ?").run(studentId);

function grant(officerId, key, on = 1) {
  db.prepare(`
    INSERT INTO officer_permissions (officer_id, permission_key, granted, granted_by, updated_at)
    VALUES (?, ?, ?, NULL, datetime('now'))
    ON CONFLICT(officer_id, permission_key) DO UPDATE SET granted = excluded.granted
  `).run(officerId, key, on);
}

/** Answers that pick the correct option (or a wrong one) for an attempt. */
function answersFor(questions, correct) {
  const out = {};
  for (const q of questions) {
    const row = db.prepare('SELECT options_json, correct_index FROM course_quiz_questions WHERE id = ?').get(q.id);
    const right = JSON.parse(row.options_json)[row.correct_index];
    const idx = q.options.indexOf(right);
    out[q.id] = correct ? idx : (idx + 1) % q.options.length;
  }
  return out;
}

const SOLUTIONS = {
  1: 'name = input()\nyear = int(input())\nprint(f"Hello, {name}!")\nprint(f"In 2030 you will be {2030 - year} years old.")\n',
  2: 'scores = [int(x) for x in input().split()]\nprint(f"Scores: {len(scores)}")\nprint(f"Highest: {max(scores)}")\nprint(f"Lowest: {min(scores)}")\nprint(f"Average: {sum(scores)/len(scores):.1f}")\nprint(f"Passed: {len([s for s in scores if s >= 60])}")\n',
  3: [
    'class BankAccount:',
    '    def __init__(self, owner, balance=0):',
    '        self.owner = owner',
    '        self.balance = balance',
    '    def deposit(self, amount):',
    '        self.balance += amount',
    '    def withdraw(self, amount):',
    '        if amount > self.balance:',
    '            print("Insufficient funds")',
    '        else:',
    '            self.balance -= amount',
    '    def __str__(self):',
    '        return f"{self.owner}: Rs. {self.balance}"',
    'account = BankAccount("Asha", 1000)',
    'print(account)',
    'account.deposit(500)',
    'print(account)',
    'account.withdraw(2000)',
    'account.withdraw(200)',
    'print(account)', ''
  ].join('\n'),
  4: [
    'import sys',
    'for line in sys.stdin:',
    '    line = line.strip()',
    '    if not line:',
    '        continue',
    '    a, b = line.split()',
    '    try:',
    '        print(f"{a} / {b} = {float(a) / float(b)}")',
    '    except ZeroDivisionError:',
    '        print(f"{a} / {b} -> cannot divide by zero")',
    '    except ValueError:',
    '        print(f"{a} / {b} -> invalid number")', ''
  ].join('\n'),
  5: [
    'import sys',
    'totals = {}',
    'for line in sys.stdin:',
    '    line = line.strip()',
    '    if not line:',
    '        continue',
    '    name, dept, score = line.split(",")',
    '    t = totals.setdefault(dept, [0, 0])',
    '    t[0] += int(score)',
    '    t[1] += 1',
    'for dept in sorted(totals):',
    '    total, n = totals[dept]',
    '    print(f"{dept}: {total / n:.1f} ({n} student{\'\' if n == 1 else \'s\'})")', ''
  ].join('\n')
};

let course;      // { id, ... } from the catalogue
let detail;      // GET /academy/courses/:id
let certCode;

test.before(async () => {
  for (const [k, email] of Object.entries(ACCOUNTS)) {
    const r = await api('POST', '/auth/login', { body: { email, password: PW } });
    assert.equal(r.status, 200, `login ${email}: ${r.text}`);
    tokens[k] = r.json.token;
    users[k] = r.json.user;
  }
  // Start every run with the officer holding no Academy permission.
  db.prepare("DELETE FROM officer_permissions WHERE officer_id = ? AND permission_key LIKE '%academy%'").run(users.officer.id);
});

test.after(() => db.close());

/* ---------------- Access control ---------------- */
test('ACAD-01 Academy routes need a sign-in; verification is public', async () => {
  ok(await api('GET', '/academy/overview'), 401);
  ok(await api('GET', '/academy/manage/overview'), 401);
  const v = await api('GET', '/academy/verify/MESKC-PY101-2026-ABCDEFGHJK');
  assert.equal(v.status, 404);
  assert.equal(v.json.valid, false);
});

test('ACAD-02 roles are kept to their own area', async () => {
  ok(await api('GET', '/academy/overview', { role: 'rec' }), 403);
  ok(await api('GET', '/academy/overview', { role: 'admin' }), 403);
  ok(await api('GET', '/academy/manage/overview', { role: 'stu' }), 403);
  ok(await api('GET', '/academy/manage/overview', { role: 'rec' }), 403);
  ok(await api('GET', '/academy/manage/overview', { role: 'admin' }));
});

test('ACAD-03 an officer has no Academy access until an admin grants it', async () => {
  ok(await api('GET', '/academy/manage/overview', { role: 'officer' }), 403);
  grant(users.officer.id, 'view_academy_reports');
  const r = await api('GET', '/academy/manage/overview', { role: 'officer' });
  ok(r);
  assert.equal(r.json.permissions.view_academy_reports, true);
  assert.equal(r.json.permissions.approve_academy_certificates, false);
  // Reports only: cannot create courses or review work.
  ok(await api('POST', '/academy/manage/courses', { role: 'officer', body: { code: 'XX1', title: 'Nope' } }), 403);
  ok(await api('GET', '/academy/manage/submissions', { role: 'officer' }), 403);
});

/* ---------------- Catalogue and enrolment ---------------- */
test('ACAD-10 the Python course is published with five modules', async () => {
  const r = await api('GET', '/academy/courses', { role: 'stu' });
  ok(r);
  course = r.json.courses.find(c => c.code === 'PY101');
  assert.ok(course, 'PY101 is listed');
  assert.equal(course.title, 'Introduction to Python – Beginner to Advanced');
  assert.equal(course.module_count, 5);
  assert.equal(course.enrollment, null);
  const d = await api('GET', `/academy/courses/${course.id}`, { role: 'stu' });
  ok(d);
  assert.deepEqual(d.json.modules.map(m => m.title), [
    'Python Fundamentals', 'Control Structures and Data Collections', 'Functions and Object-Oriented Programming',
    'Advanced Python and Practical Development', 'Professional Python Projects'
  ]);
  for (const m of d.json.modules) {
    assert.ok(m.objectives.length >= 3, 'objectives');
    assert.ok(m.lessons.some(l => l.lesson_type === 'video'), 'video lesson');
    assert.ok(m.lessons.some(l => l.lesson_type === 'practical'), 'practical');
    assert.ok(m.quiz && m.quiz.question_count >= 5, 'quiz');
    assert.equal(m.assignments.length, 1, 'assignment');
  }
  assert.ok(d.json.course.exam, 'final exam');
  assert.equal(d.json.course.exam.pass_pct, 70);
});

test('ACAD-11 enrolment works once; a second enrolment is refused', async () => {
  const r = await api('POST', `/academy/courses/${course.id}/enroll`, { role: 'stu' });
  ok(r, 201);
  const again = await api('POST', `/academy/courses/${course.id}/enroll`, { role: 'stu' });
  ok(again, 409);
  const n = db.prepare('SELECT COUNT(*) n FROM course_enrollments WHERE course_id = ? AND student_id = ?').get(course.id, users.stu.id).n;
  assert.equal(n, 1);
});

test('ACAD-12 admin assignment skips students already enrolled; assigned students cannot leave', async () => {
  const r = await api('POST', `/academy/manage/courses/${course.id}/assign`, { role: 'admin', body: { student_ids: [users.stu.id, users.stu2.id, 999999], due_date: '2027-03-31', note: 'Placement training batch' } });
  ok(r);
  assert.equal(r.json.assigned, 1);
  assert.equal(r.json.skipped, 1);
  assert.equal(r.json.invalid, 1);
  const e = db.prepare('SELECT * FROM course_enrollments WHERE course_id = ? AND student_id = ?').get(course.id, users.stu2.id);
  assert.equal(e.source, 'assigned');
  assert.equal(e.assigned_by, users.admin.id);
  assert.equal(e.due_date, '2027-03-31');
  ok(await api('POST', `/academy/courses/${course.id}/drop`, { role: 'stu2' }), 403);
});

/* ---------------- Learning ---------------- */
test('ACAD-20 later modules and quizzes stay locked; a lesson needs reading time', async () => {
  const d = await api('GET', `/academy/courses/${course.id}`, { role: 'stu' });
  detail = d.json;
  const m2Lesson = detail.modules[1].lessons[0].id;
  ok(await api('GET', `/academy/lessons/${m2Lesson}`, { role: 'stu' }), 403);
  ok(await api('POST', `/academy/quizzes/${detail.modules[0].quiz.id}/start`, { role: 'stu' }), 403);
  ok(await api('POST', `/academy/exams/${detail.course.exam.id}/start`, { role: 'stu' }), 403);
  const first = detail.modules[0].lessons[0].id;
  ok(await api('GET', `/academy/lessons/${first}`, { role: 'stu' }));
  ok(await api('POST', `/academy/lessons/${first}/complete`, { role: 'stu' }), 409);
  // Another student cannot see this student's lesson state through a lesson id: not enrolled = refused.
  const other = await api('GET', `/academy/lessons/${first}`, { role: 'rec' });
  assert.equal(other.status, 403);
});

test('ACAD-21 practical activity: wrong output is refused, right output passes', async () => {
  const lesson = detail.modules[0].lessons.find(l => l.lesson_type === 'practical');
  const g = await api('GET', `/academy/lessons/${lesson.id}`, { role: 'stu' });
  ok(g);
  assert.ok(g.json.lesson.activity.expected_output, 'auto activity shows its target output');
  backdateViews(users.stu.id);
  const wrong = await api('POST', `/academy/lessons/${lesson.id}/activity`, { role: 'stu', body: { mode: 'check', code: 'print("hello")' } });
  ok(wrong);
  if (wrong.json.status === 'runner_unavailable') return; // no Python on this machine: recorded without a check
  assert.equal(wrong.json.passed, false);
  ok(await api('POST', `/academy/lessons/${lesson.id}/complete`, { role: 'stu' }), 409);
  const right = await api('POST', `/academy/lessons/${lesson.id}/activity`, { role: 'stu', body: { mode: 'check', code: SOLUTIONS[1] } });
  ok(right);
  assert.equal(right.json.passed, true, right.json.stdout + right.json.stderr);
});

async function finishModule(mi, { failQuizFirst = false } = {}) {
  const m = detail.modules[mi];
  for (const l of m.lessons) {
    ok(await api('GET', `/academy/lessons/${l.id}`, { role: 'stu' }));
    if (l.lesson_type === 'practical') {
      const r = await api('POST', `/academy/lessons/${l.id}/activity`, { role: 'stu', body: { mode: 'check', code: SOLUTIONS[mi + 1] } });
      ok(r);
      assert.ok(r.json.passed || r.json.recorded_without_check, `module ${mi + 1} practical: ${r.json.stdout} ${r.json.stderr}`);
    }
  }
  backdateViews(users.stu.id);
  for (const l of m.lessons) ok(await api('POST', `/academy/lessons/${l.id}/complete`, { role: 'stu' }));

  if (failQuizFirst) {
    const s = await api('POST', `/academy/quizzes/${m.quiz.id}/start`, { role: 'stu' });
    ok(s, 201);
    const a = await api('GET', `/academy/attempts/quiz/${s.json.attempt_id}`, { role: 'stu' });
    const sub = await api('POST', `/academy/attempts/quiz/${s.json.attempt_id}/submit`, { role: 'stu', body: { answers: answersFor(a.json.questions, false) } });
    ok(sub);
    assert.equal(sub.json.result.passed, false);
    assert.equal(sub.json.result.percentage, 0);
    assert.equal(sub.json.result.remaining_attempts, 2);
    assert.equal(sub.json.result.answer_key_shown, false, 'no answer key while attempts remain');
    assert.ok(sub.json.result.review.every(r => r.correct_answer === null));
  }
  const s = await api('POST', `/academy/quizzes/${m.quiz.id}/start`, { role: 'stu' });
  ok(s, 201);
  const resumed = await api('POST', `/academy/quizzes/${m.quiz.id}/start`, { role: 'stu' });
  assert.equal(resumed.json.attempt_id, s.json.attempt_id, 'an open attempt is resumed, not duplicated');
  const a = await api('GET', `/academy/attempts/quiz/${s.json.attempt_id}`, { role: 'stu' });
  ok(a);
  assert.equal(a.json.finished, false);
  assert.ok(!('correct_index' in a.json.questions[0]), 'questions are sent without the answer key');
  ok(await api('PUT', `/academy/attempts/quiz/${s.json.attempt_id}/answers`, { role: 'stu', body: { answers: answersFor(a.json.questions, true) } }));
  const sub = await api('POST', `/academy/attempts/quiz/${s.json.attempt_id}/submit`, { role: 'stu', body: {} });
  ok(sub);
  assert.equal(sub.json.result.passed, true);
  assert.equal(sub.json.result.percentage, 100);
  ok(await api('POST', `/academy/quizzes/${m.quiz.id}/start`, { role: 'stu' }), 409);
}

test('ACAD-22 module 1: a failed attempt counts, the key stays hidden, then a pass', async () => {
  await finishModule(0, { failQuizFirst: true });
  const d = await api('GET', `/academy/courses/${course.id}`, { role: 'stu' });
  assert.equal(d.json.modules[0].state.learning_done, true);
  assert.equal(d.json.modules[1].state.locked, false, 'module 2 unlocks');
  assert.equal(d.json.modules[2].state.locked, true, 'module 3 still locked');
});

test('ACAD-23 a student cannot read or answer another student\'s attempt', async () => {
  const row = db.prepare('SELECT id FROM course_quiz_attempts WHERE student_id = ? LIMIT 1').get(users.stu.id);
  ok(await api('GET', `/academy/attempts/quiz/${row.id}`, { role: 'stu2' }), 404);
  ok(await api('POST', `/academy/attempts/quiz/${row.id}/submit`, { role: 'stu2', body: {} }), 404);
});

test('ACAD-24 modules 2 to 5', async () => {
  for (const mi of [1, 2, 3, 4]) await finishModule(mi);
  const d = await api('GET', `/academy/courses/${course.id}`, { role: 'stu' });
  assert.equal(d.json.state.all_learning_done, true);
  assert.equal(d.json.state.completed, false, 'assignments, project and exam still outstanding');
});

/* ---------------- Certificate before completion ---------------- */
test('ACAD-30 the server refuses a certificate request before every requirement is met', async () => {
  const r = await api('POST', `/academy/courses/${course.id}/certificate-request`, { role: 'stu', body: { progress_pct: 100, eligible: true } });
  ok(r, 409);
  const byKey = Object.fromEntries(r.json.checks.map(c => [c.key, c.met]));
  assert.equal(byKey.modules, true);
  assert.equal(byKey.quizzes, true);
  assert.equal(byKey.assignments, false);
  assert.equal(byKey.project, false);
  assert.equal(byKey.exam, false);
});

/* ---------------- Assignments ---------------- */
test('ACAD-40 assignments: submit, permission-checked review, revision, approval', async () => {
  const list = await api('GET', '/academy/assignments', { role: 'stu' });
  ok(list);
  const mine = list.json.assignments.filter(a => a.course_id === course.id);
  assert.equal(mine.length, 5);
  ok(await api('POST', `/academy/assignments/${mine[0].id}/submit`, { role: 'stu', body: { code: '' } }), 400);
  for (const a of mine) {
    const body = a.submission_type === 'text_link'
      ? { content_text: 'A tested utility module with six unittest cases.', link_url: 'https://github.com/example/utils' }
      : { code: 'print("assignment work")\n# more code\n' };
    ok(await api('POST', `/academy/assignments/${a.id}/submit`, { role: 'stu', body }), 201);
  }
  const subs = db.prepare('SELECT s.id, a.title FROM assignment_submissions s JOIN course_assignments a ON a.id = s.assignment_id WHERE s.student_id = ? ORDER BY a.sort_order, a.module_id').all(users.stu.id);
  assert.equal(subs.length, 5);

  // The officer can only report so far.
  ok(await api('POST', `/academy/manage/submissions/${subs[0].id}/review`, { role: 'officer', body: { decision: 'approved', marks: 9 } }), 403);
  grant(users.officer.id, 'evaluate_academy_assignments');
  ok(await api('POST', `/academy/manage/submissions/${subs[0].id}/review`, { role: 'officer', body: { decision: 'revision_required', feedback: 'short' } }), 400);
  ok(await api('POST', `/academy/manage/submissions/${subs[0].id}/review`, { role: 'officer', body: { decision: 'approved', marks: 3 } }), 400);
  ok(await api('POST', `/academy/manage/submissions/${subs[0].id}/review`, { role: 'officer', body: { decision: 'approved', marks: 11 } }), 400);
  ok(await api('POST', `/academy/manage/submissions/${subs[0].id}/review`, { role: 'officer', body: { decision: 'revision_required', feedback: 'Add comments and handle invalid input.' } }));
  ok(await api('POST', `/academy/manage/submissions/${subs[0].id}/review`, { role: 'officer', body: { decision: 'approved', marks: 9 } }), 409);

  // Resubmission creates version 2, which is then approved.
  const a0 = mine.find(a => a.title === subs[0].title);
  ok(await api('POST', `/academy/assignments/${a0.id}/submit`, { role: 'stu', body: { code: 'print("improved")\n# with comments\n' } }), 201);
  const v2 = db.prepare('SELECT id, version FROM assignment_submissions WHERE assignment_id = ? AND student_id = ? ORDER BY version DESC LIMIT 1').get(a0.id, users.stu.id);
  assert.equal(v2.version, 2);
  ok(await api('POST', `/academy/manage/submissions/${subs[0].id}/review`, { role: 'officer', body: { decision: 'approved', marks: 9 } }), 409);
  ok(await api('POST', `/academy/manage/submissions/${v2.id}/review`, { role: 'officer', body: { decision: 'approved', marks: 9, feedback: 'Well done.' } }));
  for (const s of subs.slice(1)) {
    ok(await api('POST', `/academy/manage/submissions/${s.id}/review`, { role: 'officer', body: { decision: 'approved', marks: 8 } }));
  }
  ok(await api('POST', `/academy/assignments/${a0.id}/submit`, { role: 'stu', body: { code: 'print(1)  # again' } }), 409);
});

/* ---------------- Final project ---------------- */
test('ACAD-50 final project: validation, showcase ownership, review', async () => {
  const base = { title: 'Student Records Manager', summary: 'A command-line app with classes, CSV storage, validation, reports and unittest coverage.', repo_url: 'https://github.com/example/records', technologies: 'Python, csv, unittest' };
  ok(await api('POST', `/academy/courses/${course.id}/project`, { role: 'stu', body: { ...base, summary: 'too short' } }), 400);
  ok(await api('POST', `/academy/courses/${course.id}/project`, { role: 'stu', body: { ...base, repo_url: 'javascript:alert(1)' } }), 400);
  const someoneElses = db.prepare('SELECT id FROM student_projects WHERE student_id <> ? LIMIT 1').get(users.stu.id);
  if (someoneElses) ok(await api('POST', `/academy/courses/${course.id}/project`, { role: 'stu', body: { ...base, showcase_project_id: someoneElses.id } }), 400);
  ok(await api('POST', `/academy/courses/${course.id}/project`, { role: 'stu', body: base }), 201);
  const p = db.prepare('SELECT id FROM course_projects WHERE course_id = ? AND student_id = ?').get(course.id, users.stu.id);
  ok(await api('POST', `/academy/manage/projects/${p.id}/review`, { role: 'officer', body: { decision: 'approved', marks: 40 } }), 400);
  ok(await api('POST', `/academy/manage/projects/${p.id}/review`, { role: 'officer', body: { decision: 'approved', marks: 82, feedback: 'Clean structure and good tests.' } }));
});

/* ---------------- Final examination ---------------- */
test('ACAD-60 final exam: expired attempt is graded on saved answers; a pass is final', async () => {
  const examId = detail.course.exam.id;
  const s1 = await api('POST', `/academy/exams/${examId}/start`, { role: 'stu' });
  ok(s1, 201);
  const a1 = await api('GET', `/academy/attempts/exam/${s1.json.attempt_id}`, { role: 'stu' });
  ok(a1);
  assert.equal(a1.json.questions.length, 20, '20 of the 25 questions per attempt');
  ok(await api('PUT', `/academy/attempts/exam/${s1.json.attempt_id}/answers`, { role: 'stu', body: { answers: answersFor(a1.json.questions, false) } }));
  // Time runs out (past the grace period).
  db.prepare("UPDATE course_exam_attempts SET expires_at = datetime('now', '-5 minutes') WHERE id = ?").run(s1.json.attempt_id);
  ok(await api('PUT', `/academy/attempts/exam/${s1.json.attempt_id}/answers`, { role: 'stu', body: { answers: answersFor(a1.json.questions, true) } }), 409);
  const late = await api('POST', `/academy/attempts/exam/${s1.json.attempt_id}/submit`, { role: 'stu', body: { answers: answersFor(a1.json.questions, true) } });
  ok(late);
  assert.equal(late.json.result.status, 'expired');
  assert.equal(late.json.result.passed, false, 'answers sent after time ran out are ignored');
  assert.equal(late.json.result.review, null, 'the exam never reveals its answer key');

  const s2 = await api('POST', `/academy/exams/${examId}/start`, { role: 'stu' });
  ok(s2, 201);
  const a2 = await api('GET', `/academy/attempts/exam/${s2.json.attempt_id}`, { role: 'stu' });
  const answers = answersFor(a2.json.questions, true);
  // Get 15 of 20 right: 75%, above the 70% pass mark.
  const wrong = answersFor(a2.json.questions.slice(0, 5), false);
  const sub = await api('POST', `/academy/attempts/exam/${s2.json.attempt_id}/submit`, { role: 'stu', body: { answers: { ...answers, ...wrong, 999999: 0 } } });
  ok(sub);
  assert.equal(sub.json.result.percentage, 75);
  assert.equal(sub.json.result.passed, true);
  ok(await api('POST', `/academy/exams/${examId}/start`, { role: 'stu' }), 403);
});

/* ---------------- Certificate workflow ---------------- */
test('ACAD-70 request, rejection with feedback, approval, no duplicates', async () => {
  const d = await api('GET', `/academy/courses/${course.id}`, { role: 'stu' });
  assert.equal(d.json.state.completed, true);
  assert.equal(d.json.state.progress_pct, 100);
  const enrollment = db.prepare('SELECT status FROM course_enrollments WHERE course_id = ? AND student_id = ?').get(course.id, users.stu.id);
  assert.equal(enrollment.status, 'completed');

  const r1 = await api('POST', `/academy/courses/${course.id}/certificate-request`, { role: 'stu', body: { note: 'Thank you' } });
  ok(r1, 201);
  ok(await api('POST', `/academy/courses/${course.id}/certificate-request`, { role: 'stu', body: {} }), 409);
  const rid = r1.json.request_id;

  ok(await api('POST', `/academy/manage/certificate-requests/${rid}/approve`, { role: 'stu' }), 403);
  ok(await api('POST', `/academy/manage/certificate-requests/${rid}/approve`, { role: 'officer' }), 403);
  grant(users.officer.id, 'approve_academy_certificates');
  ok(await api('POST', `/academy/manage/certificate-requests/${rid}/reject`, { role: 'officer', body: { feedback: 'no' } }), 400);
  ok(await api('POST', `/academy/manage/certificate-requests/${rid}/reject`, { role: 'officer', body: { feedback: 'Please correct the spelling of your name in your profile first.' } }));
  const rej = db.prepare('SELECT status, officer_feedback FROM certificate_requests WHERE id = ?').get(rid);
  assert.equal(rej.status, 'rejected');
  assert.match(rej.officer_feedback, /spelling/);
  ok(await api('POST', `/academy/manage/certificate-requests/${rid}/approve`, { role: 'officer' }), 409);

  const r2 = await api('POST', `/academy/courses/${course.id}/certificate-request`, { role: 'stu', body: {} });
  ok(r2, 201);
  const ap = await api('POST', `/academy/manage/certificate-requests/${r2.json.request_id}/approve`, { role: 'officer' });
  ok(ap);
  certCode = ap.json.certificate_code;
  assert.match(certCode, /^MESKC-PY101-\d{4}-[A-Z0-9]{10}$/);
  ok(await api('POST', `/academy/manage/certificate-requests/${r2.json.request_id}/approve`, { role: 'officer' }), 409);
  ok(await api('POST', `/academy/courses/${course.id}/certificate-request`, { role: 'stu', body: {} }), 409);
  const n = db.prepare("SELECT COUNT(*) n FROM certificates WHERE course_id = ? AND student_id = ? AND status = 'issued'").get(course.id, users.stu.id).n;
  assert.equal(n, 1);
  const cert = db.prepare('SELECT * FROM certificates WHERE certificate_code = ?').get(certCode);
  assert.equal(cert.approved_by, users.officer.id);
  assert.ok(cert.pdf_sha256, 'PDF stored with its hash');
  const audit = db.prepare("SELECT COUNT(*) n FROM course_activity_logs WHERE action IN ('academy_certificate_rejected','academy_certificate_issued') AND student_id = ?").get(users.stu.id).n;
  assert.equal(audit, 2);
});

test('ACAD-71 only the owner and authorised staff can download the PDF', async () => {
  const own = await api('GET', `/academy/certificates/${certCode}/pdf`, { role: 'stu' });
  ok(own);
  assert.equal(own.headers.get('content-type'), 'application/pdf');
  assert.equal(own.buf.subarray(0, 5).toString(), '%PDF-');
  assert.ok(own.buf.includes(Buffer.from(certCode)), 'certificate ID printed in the PDF');
  ok(await api('GET', `/academy/certificates/${certCode}/pdf`, { role: 'stu2' }), 404);
  ok(await api('GET', `/academy/certificates/${certCode}/pdf`, { role: 'rec' }), 404);
  ok(await api('GET', `/academy/certificates/${certCode}/pdf`, { role: 'admin' }));
  const qr = await api('GET', `/academy/certificates/${certCode}/qr`, { role: 'stu' });
  ok(qr);
  assert.match(qr.json.svg, /^<svg/);
  assert.ok(qr.json.url.endsWith(`/verify/${certCode}`));
});

test('ACAD-72 public verification shows only what is printed on the certificate', async () => {
  const v = await api('GET', `/academy/verify/${certCode.toLowerCase()}`);
  ok(v);
  assert.equal(v.json.valid, true);
  assert.equal(v.json.certificate.course_title, 'Introduction to Python – Beginner to Advanced');
  assert.equal(v.json.certificate.student_name, users.stu.name);
  const leaked = JSON.stringify(v.json);
  for (const s of [users.stu.email, 'roll_no', 'department', 'email', 'final_exam_pct', 'student_id', 'phone']) {
    assert.ok(!leaked.includes(s), `verification response must not include ${s}`);
  }
});

test('ACAD-73 revocation: verification shows revoked and download stops', async () => {
  const cert = db.prepare('SELECT id FROM certificates WHERE certificate_code = ?').get(certCode);
  ok(await api('POST', `/academy/manage/certificates/${cert.id}/revoke`, { role: 'officer', body: { reason: 'short' } }), 400);
  ok(await api('POST', `/academy/manage/certificates/${cert.id}/revoke`, { role: 'officer', body: { reason: 'Issued in error during QA testing.' } }));
  const v = await api('GET', `/academy/verify/${certCode}`);
  assert.equal(v.json.valid, false);
  assert.equal(v.json.certificate.status, 'revoked');
  ok(await api('GET', `/academy/certificates/${certCode}/pdf`, { role: 'stu' }), 409);
});

/* ---------------- Reports and integrity ---------------- */
test('ACAD-80 reports and export for report viewers only', async () => {
  const r = await api('GET', '/academy/manage/reports', { role: 'officer' });
  ok(r);
  assert.ok(r.json.summary.enrolled >= 2);
  const x = await api('GET', '/academy/manage/reports.xlsx', { role: 'officer' });
  ok(x);
  assert.equal(x.buf.subarray(0, 2).toString(), 'PK');
  db.prepare("UPDATE officer_permissions SET granted = 0 WHERE officer_id = ? AND permission_key = 'view_academy_reports'").run(users.officer.id);
  ok(await api('GET', '/academy/manage/reports', { role: 'officer' }), 403);
});

test('ACAD-90 database integrity after the walk-through', () => {
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  const dupEnroll = db.prepare('SELECT course_id, student_id, COUNT(*) n FROM course_enrollments GROUP BY 1, 2 HAVING n > 1').all();
  assert.deepEqual(dupEnroll, []);
  const dupCert = db.prepare("SELECT course_id, student_id, COUNT(*) n FROM certificates WHERE status = 'issued' GROUP BY 1, 2 HAVING n > 1").all();
  assert.deepEqual(dupCert, []);
  // The placement ledger and one-offer policy are untouched by the Academy.
  const placementTables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger' AND sql LIKE '%course_%'").all();
  assert.deepEqual(placementTables, []);
});
