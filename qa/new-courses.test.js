'use strict';
/**
 * End-to-end suite for the courses added through utils/courseSeeder.js.
 * Checks the course content, then walks one student through every lesson,
 * practical, quiz, assignment, the project and the exam, and confirms that the
 * certificate appears only when everything is done.
 *
 * NEVER run this against your real database. Make a copy and start a server on
 * it as described in qa/devops.test.js, then (PowerShell):
 *
 *   $env:QA_BASE_URL="http://localhost:4100"; $env:QA_DB_PATH="qa/.tmp/placement.db"
 *   $env:QA_COURSE="fullstack"; node --test qa/new-courses.test.js
 *   $env:QA_COURSE="cybersecurity"; node --test qa/new-courses.test.js
 *   (also datascience, aiml and digitalmarketing)
 *
 * Each course uses its own student, so the runs can share one copy.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const BASE = (process.env.QA_BASE_URL || '').replace(/\/$/, '');
const DB_FILE = process.env.QA_DB_PATH ? path.resolve(process.env.QA_DB_PATH) : '';
const RUNS = {
  fullstack: { file: 'seed_fullstack.js', student: 'student6@meskc.ac.in', language: 'javascript' },
  cybersecurity: { file: 'seed_cybersecurity.js', student: 'student7@meskc.ac.in', language: 'python' },
  datascience: { file: 'seed_datascience.js', student: 'student8@meskc.ac.in', language: 'python' },
  aiml: { file: 'seed_aiml.js', student: 'student9@meskc.ac.in', language: 'python' },
  digitalmarketing: { file: 'seed_digitalmarketing.js', student: 'student10@meskc.ac.in', language: 'text' } // written worksheets
};
const RUN = RUNS[process.env.QA_COURSE];
if (!BASE || !DB_FILE || !RUN) {
  test('settings', () => assert.fail('Set QA_BASE_URL, QA_DB_PATH and QA_COURSE (fullstack, cybersecurity, datascience, aiml or digitalmarketing).'));
  return;
}
if (/:4000\b/.test(BASE) || /[\\/]data[\\/]placement\.db$/.test(DB_FILE)) {
  test('refuse the real server', () => assert.fail('This suite edits the database. Use a copy on another port.'));
  return;
}

/* Load the seed (it holds the reference solutions) without opening a database. */
const server = path.join(__dirname, '..', 'server');
const seeder = require.resolve(path.join(server, 'utils', 'courseSeeder.js'));
require.cache[seeder] = { id: seeder, filename: seeder, loaded: true, exports: { seedCourse: () => false } };
const SEED = require(path.join(server, RUN.file));

const Database = require(path.join(__dirname, '..', 'node_modules', 'better-sqlite3'));
const db = new Database(DB_FILE);
db.pragma('busy_timeout = 5000');

const tokens = {};
let student, course, detail;
async function api(method, p, { body, role } = {}) {
  const headers = role ? { Authorization: 'Bearer ' + tokens[role] } : {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const r = await fetch(BASE + '/api' + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const buf = Buffer.from(await r.arrayBuffer());
  const text = buf.toString('utf8');
  let json = null; try { json = JSON.parse(text); } catch (_) { /* not json */ }
  return { status: r.status, text, json, buf };
}
const ok = (r, code = 200) => assert.equal(r.status, code, `${r.status}: ${r.text.slice(0, 300)}`);
const certCount = () => db.prepare('SELECT COUNT(*) n FROM certificates WHERE course_id = ? AND student_id = ?').get(course.id, student.id).n;
function answersFor(questions, correct) {
  const out = {};
  for (const q of questions) {
    const row = db.prepare('SELECT options_json, correct_index FROM course_quiz_questions WHERE id = ?').get(q.id);
    const idx = q.options.indexOf(JSON.parse(row.options_json)[row.correct_index]);
    out[q.id] = correct ? idx : (idx + 1) % q.options.length;
  }
  return out;
}
const load = async () => (await api('GET', `/academy/courses/${course.id}`, { role: 'stu' })).json;

test.before(async () => {
  for (const [role, email] of [['admin', 'placement@meskc.ac.in'], ['stu', RUN.student]]) {
    const r = await api('POST', '/auth/login', { body: { email, password: 'meskc@2026' } });
    ok(r);
    tokens[role] = r.json.token;
    if (role === 'stu') student = r.json.user;
  }
});
test.after(() => db.close());

test('content: questions, hours and practicals are well formed', () => {
  assert.equal(SEED.MODULES.length, 8);
  assert.equal(SEED.MODULES.reduce((s, m) => s + m.hours, 0), SEED.COURSE.hours);
  assert.ok(SEED.COURSE.tech.length <= 10);
  assert.equal(SEED.EXAM_QUESTIONS.length, 30);
  const all = [...SEED.MODULES.flatMap(m => m.quiz.questions), ...SEED.EXAM_QUESTIONS];
  for (const [text, options, correct, why] of all) {
    assert.equal(options.length, 4, text);
    assert.equal(new Set(options).size, 4, `repeated option: ${text}`);
    assert.ok(Number.isInteger(correct) && correct >= 0 && correct < 4, text);
    assert.ok(why, text);
  }
  assert.equal(new Set(all.map(q => q[0])).size, all.length, 'no question is repeated');
  const longest = all.filter(([, o, c]) => o.every((x, i) => i === c || x.length < o[c].length)).length;
  assert.ok(longest <= all.length / 3, `the right answer is the longest option in ${longest} of ${all.length} questions, so it can be guessed`);
  for (const m of SEED.MODULES) {
    assert.equal(m.lessons.filter(l => l.type === 'practical').length, 1, m.title);
    for (const l of m.lessons) {
      if (l.type === 'video') assert.match(l.video, /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/, l.title);
      if (l.activity) assert.equal(l.activity.language, RUN.language, l.title);
    }
  }
});

test('catalogue: course details, icons and one PDF per module', async () => {
  const r = await api('GET', '/academy/courses', { role: 'stu' });
  ok(r);
  course = r.json.courses.find(c => c.code === SEED.CODE);
  assert.ok(course, 'listed');
  assert.equal(course.title, SEED.COURSE.title);
  assert.equal(course.duration_hours, 60);
  assert.equal(course.module_count, 8);
  assert.equal(course.material_count, 8);
  assert.deepEqual(course.tech_stack.map(t => t.key || t), SEED.COURSE.tech, 'every technology is known to the server');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM courses WHERE code = ?').get(SEED.CODE).n, 1);
});

test('enrolment opens module 1 with its study notes', async () => {
  ok(await api('POST', `/academy/courses/${course.id}/enroll`, { role: 'stu' }), 201);
  detail = await load();
  assert.equal(detail.modules[1].state.locked, true);
  const pdf = await fetch(BASE + detail.modules[0].materials[0].url);
  assert.equal(pdf.status, 200);
  assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
  assert.equal(certCount(), 0);
});

for (let mi = 0; mi < 8; mi++) {
  test(`module ${mi + 1}: lessons, practical and quiz`, async () => {
    const m = detail.modules[mi];
    for (const l of m.lessons) {
      ok(await api('GET', `/academy/lessons/${l.id}`, { role: 'stu' }));
      if (l.lesson_type !== 'practical') continue;
      const a = SEED.MODULES[mi].lessons.find(x => x.title === l.title).activity;
      if (a.language === 'text') {
        const send = (mode, code) => api('POST', `/academy/lessons/${l.id}/activity`, { role: 'stu', body: { mode, code } });
        if (mi === 0) { // once is enough: the route has a limit per minute
          ok(await send('submit', a.starter), 400); // an untouched worksheet is refused
          ok(await send('run', 'text'), 400); // written work is never run as a program
        }
        ok(await send('submit', `${a.starter}\nMy completed answers.`));
        continue;
      }
      const wrong = await api('POST', `/academy/lessons/${l.id}/activity`, { role: 'stu', body: { mode: 'check', code: a.starter } });
      ok(wrong);
      assert.equal(wrong.json.passed, false, 'the starter code alone does not pass');
      const r = await api('POST', `/academy/lessons/${l.id}/activity`, { role: 'stu', body: { mode: 'check', code: a.solution } });
      ok(r);
      assert.equal(r.json.passed, true, `${r.json.status}\n${r.json.stdout}\n${r.json.stderr}`);
    }
    db.prepare("UPDATE course_progress SET first_viewed_at = datetime('now', '-2 minutes') WHERE student_id = ?").run(student.id);
    for (const l of m.lessons) ok(await api('POST', `/academy/lessons/${l.id}/complete`, { role: 'stu' }));
    const s = await api('POST', `/academy/quizzes/${m.quiz.id}/start`, { role: 'stu' });
    ok(s, 201);
    const at = await api('GET', `/academy/attempts/quiz/${s.json.attempt_id}`, { role: 'stu' });
    const sub = await api('POST', `/academy/attempts/quiz/${s.json.attempt_id}/submit`, { role: 'stu', body: { answers: answersFor(at.json.questions, true) } });
    ok(sub);
    assert.equal(sub.json.result.passed, true);
  });
}

test('no certificate before the assignments, project and exam', async () => {
  const d = await load();
  assert.equal(d.state.all_learning_done, true);
  assert.equal(d.state.completed, false);
  ok(await api('POST', `/academy/courses/${course.id}/certificate-request`, { role: 'stu', body: {} }), 409);
  assert.equal(certCount(), 0);
});

test('assignments and project are submitted and approved', async () => {
  const list = (await api('GET', '/academy/assignments', { role: 'stu' })).json.assignments.filter(a => a.course_id === course.id);
  assert.equal(list.length, 8);
  for (const a of list) {
    const body = { content_text: 'A complete answer with every step explained and the results shown.' };
    if (a.submission_type === 'text_link') body.link_url = 'https://github.com/example/work';
    ok(await api('POST', `/academy/assignments/${a.id}/submit`, { role: 'stu', body }), 201);
  }
  const subs = db.prepare('SELECT s.id FROM assignment_submissions s JOIN course_assignments a ON a.id = s.assignment_id WHERE s.student_id = ? AND a.course_id = ?').all(student.id, course.id);
  for (const s of subs) ok(await api('POST', `/academy/manage/submissions/${s.id}/review`, { role: 'admin', body: { decision: 'approved', marks: 8 } }));
  ok(await api('POST', `/academy/courses/${course.id}/project`, { role: 'stu', body: {
    title: 'Final course project', summary: 'A complete project that covers every requirement in the brief, with a report, a repository and a demo video.',
    repo_url: 'https://github.com/example/final', technologies: 'Several'
  } }), 201);
  const p = db.prepare('SELECT id FROM course_projects WHERE course_id = ? AND student_id = ?').get(course.id, student.id);
  ok(await api('POST', `/academy/manage/projects/${p.id}/review`, { role: 'admin', body: { decision: 'approved', marks: 80, feedback: 'Good and complete work.' } }));
  assert.equal(certCount(), 0);
});

test('a failed exam issues nothing; a passed one issues the certificate', async () => {
  for (const correct of [false, true]) {
    const s = await api('POST', `/academy/exams/${detail.course.exam.id}/start`, { role: 'stu' });
    ok(s, 201);
    const a = await api('GET', `/academy/attempts/exam/${s.json.attempt_id}`, { role: 'stu' });
    assert.equal(a.json.questions.length, 20);
    const sub = await api('POST', `/academy/attempts/exam/${s.json.attempt_id}/submit`, { role: 'stu', body: { answers: answersFor(a.json.questions, correct) } });
    ok(sub);
    assert.equal(sub.json.result.passed, correct);
    assert.equal(certCount(), correct ? 1 : 0);
  }
  const cert = (await api('GET', '/academy/certificates', { role: 'stu' })).json.certificates.find(c => c.course_id === course.id);
  assert.equal(cert.course_title, SEED.COURSE.title);
  assert.equal(cert.duration_hours, 60);
  const pdf = await api('GET', `/academy/certificates/${cert.certificate_code}/pdf`, { role: 'stu' });
  ok(pdf);
  assert.equal(pdf.buf.subarray(0, 5).toString(), '%PDF-');
  assert.equal((await api('GET', `/academy/verify/${cert.certificate_code}`)).json.valid, true);
});

test('database integrity', () => {
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
});
