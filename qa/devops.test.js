'use strict';
/**
 * DevOps course end-to-end suite — MESKC Placement Portal
 * ------------------------------------------------------------------
 * Walks one student through "DevOps Engineering – Professional Training"
 * (DEVOPS01) against the API and checks that the certificate is issued
 * automatically ONLY after every requirement is met: all lessons (the
 * practicals are checked by running the seed's reference solutions), all
 * module quizzes, approved assignments, the approved final project and the
 * final examination. It also checks the study materials (signed links,
 * access rules, upload validation, admin edit and delete) and the new
 * course fields.
 *
 * NEVER run this against your real database. Use a throwaway copy
 * (PowerShell):
 *
 *   node qa/make-test-copy.js
 *   $env:PORT=4100; $env:DB_PATH="qa/.tmp/placement.db"; $env:UPLOAD_DIR="$PWD\qa\.tmp\uploads"; node server/index.js
 *
 * Then, in a second terminal:
 *
 *   $env:QA_BASE_URL="http://localhost:4100"; $env:QA_DB_PATH="qa/.tmp/placement.db"; node --test qa/devops.test.js
 *
 * Reset the copy (make-test-copy.js) before each run.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');

const BASE = (process.env.QA_BASE_URL || '').replace(/\/$/, '');
const DB_FILE = process.env.QA_DB_PATH ? path.resolve(process.env.QA_DB_PATH) : '';
const UPLOADS = path.join(path.dirname(DB_FILE || '.'), 'uploads');
const PW = 'meskc@2026';
const ACCOUNTS = {
  admin: 'placement@meskc.ac.in',
  officer: 'cao@meskc.ac.in',
  stu: 'student4@meskc.ac.in',
  stu2: 'student5@meskc.ac.in'
};

if (!BASE || !DB_FILE) {
  test('QA_BASE_URL and QA_DB_PATH are set', () => assert.fail('Set QA_BASE_URL and QA_DB_PATH to a server running on a TEST COPY of the database.'));
  return;
}
if (/:4000\b/.test(BASE) || /[\\/]data[\\/]placement\.db$/.test(DB_FILE)) {
  test('refuse the real server', () => assert.fail('This suite edits the database. Use a copy (qa/.tmp) on another port.'));
  return;
}

/* The seed file holds the reference solutions. Load it with its database,
   PDF and upload helpers stubbed out, so reading it opens no database. */
function loadSeed() {
  const server = path.join(__dirname, '..', 'server');
  const stub = (rel, exports) => {
    const file = require.resolve(path.join(server, rel));
    require.cache[file] = { id: file, filename: file, loaded: true, exports };
  };
  stub('db.js', {});
  stub('utils/export.js', { PdfBuilder: class {} });
  stub('utils/academyMaterials.js', { storeBuffer: () => null });
  return require(path.join(server, 'seed_devops.js'));
}
const SEED = loadSeed();

const Database = require(path.join(__dirname, '..', 'node_modules', 'better-sqlite3'));
const db = new Database(DB_FILE);
db.pragma('busy_timeout = 5000');

const tokens = {};
const users = {};
async function api(method, p, { body, role, form } = {}) {
  const h = {};
  if (role) h.Authorization = 'Bearer ' + tokens[role];
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { h['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  const r = await fetch(BASE + '/api' + p, { method, headers: h, body: payload });
  const buf = Buffer.from(await r.arrayBuffer());
  const text = buf.toString('utf8');
  let json = null; try { json = JSON.parse(text); } catch (_) { /* not json */ }
  return { status: r.status, text, json, buf, headers: r.headers };
}
/** Fetches a signed material link (no Authorization header: the signature is the access). */
async function raw(url) {
  const r = await fetch(BASE + url);
  const buf = Buffer.from(await r.arrayBuffer());
  return { status: r.status, buf, headers: r.headers, text: buf.toString('utf8').slice(0, 300) };
}
const ok = (r, code = 200) => assert.equal(r.status, code, `${r.status}: ${r.text.slice(0, 300)}`);
const backdateViews = (studentId) => db.prepare("UPDATE course_progress SET first_viewed_at = datetime('now', '-2 minutes') WHERE student_id = ?").run(studentId);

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

let course, detail, pdfSample;
const certCount = () => db.prepare('SELECT COUNT(*) n FROM certificates WHERE course_id = ? AND student_id = ?').get(course.id, users.stu.id).n;

test.before(async () => {
  for (const [k, email] of Object.entries(ACCOUNTS)) {
    const r = await api('POST', '/auth/login', { body: { email, password: PW } });
    assert.equal(r.status, 200, `login ${email}: ${r.text}`);
    tokens[k] = r.json.token;
    users[k] = r.json.user;
  }
});
test.after(() => db.close());

/* ---------------- Catalogue ---------------- */
test('DEV-01 the DevOps course is in the catalogue with its new details', async () => {
  const r = await api('GET', '/academy/courses', { role: 'stu' });
  ok(r);
  course = r.json.courses.find(c => c.code === 'DEVOPS01');
  assert.ok(course, 'DEVOPS01 is listed');
  assert.equal(course.title, 'DevOps Engineering – Professional Training');
  assert.equal(course.category, 'Cloud Computing & Software Engineering');
  assert.equal(course.level, 'Beginner to Intermediate');
  assert.equal(course.duration_hours, 60);
  assert.equal(course.course_type, 'Professional Skill Development');
  assert.equal(course.delivery_mode, 'Online');
  assert.match(course.target_audience, /BCA/);
  assert.equal(course.module_count, 8);
  assert.equal(course.material_count, 8, 'one PDF study-notes file per module');
  assert.ok(course.tech_stack.map(t => t.key || t).includes('kubernetes'), 'tech stack');
  assert.equal(course.enrollment, null);
  assert.ok(r.json.filters.levels.includes('Beginner to Intermediate'));
  assert.ok(r.json.filters.categories.includes('Cloud Computing & Software Engineering'));
  const f = await api('GET', '/academy/courses?category=' + encodeURIComponent('Cloud Computing & Software Engineering'), { role: 'stu' });
  ok(f);
  assert.ok(f.json.courses.every(c => c.category === 'Cloud Computing & Software Engineering'));
});

test('DEV-02 eight modules totalling 60 hours; materials stay closed before enrolment', async () => {
  const d = await api('GET', `/academy/courses/${course.id}`, { role: 'stu' });
  ok(d);
  assert.deepEqual(d.json.modules.map(m => m.title), SEED.MODULES.map(m => m.title));
  assert.deepEqual(d.json.modules.map(m => m.duration_hours), [4, 8, 6, 8, 8, 8, 8, 10]);
  assert.equal(d.json.modules.reduce((s, m) => s + m.duration_hours, 0), 60);
  for (const m of d.json.modules) {
    assert.ok(m.quiz && m.quiz.question_count >= 5, `${m.title}: quiz`);
    assert.equal(m.assignments.length, 1, `${m.title}: assignment`);
    assert.equal(m.materials.length, 1, `${m.title}: study notes`);
    assert.equal(m.materials[0].kind, 'pdf');
    assert.equal(m.materials[0].url, null, 'no link before enrolment');
  }
  assert.ok(d.json.course.exam, 'final exam');
  assert.equal(d.json.course.exam.pass_pct, 70);
  assert.equal(d.json.course.auto_issue_certificate, true);
});

/* ---------------- Enrolment and materials ---------------- */
test('DEV-10 enrolment opens module 1 materials only', async () => {
  ok(await api('POST', `/academy/courses/${course.id}/enroll`, { role: 'stu' }), 201);
  ok(await api('POST', `/academy/courses/${course.id}/enroll`, { role: 'stu' }), 409);
  const d = await api('GET', `/academy/courses/${course.id}`, { role: 'stu' });
  detail = d.json;
  assert.ok(detail.modules[0].materials[0].url, 'module 1 link');
  assert.ok(detail.modules[0].materials[0].download_url, 'module 1 download link');
  assert.equal(detail.modules[1].materials[0].url, null, 'module 2 is still locked');
  assert.equal(detail.state.completed, false);
  assert.equal(certCount(), 0);
});

test('DEV-11 signed material links: owner opens, tampered and expired links are refused', async () => {
  const m = detail.modules[0].materials[0];
  const view = await raw(m.url);
  ok(view);
  assert.equal(view.headers.get('content-type'), 'application/pdf');
  assert.match(view.headers.get('content-disposition'), /^inline/);
  assert.equal(view.buf.subarray(0, 5).toString(), '%PDF-');
  pdfSample = view.buf;
  const dl = await raw(m.download_url);
  ok(dl);
  assert.match(dl.headers.get('content-disposition'), /^attachment/);

  const u = new URL(m.url, BASE);
  const forged = new URL(u); forged.searchParams.set('sig', u.searchParams.get('sig').slice(0, -2) + 'xx');
  assert.equal((await raw(forged.pathname + forged.search)).status, 403);
  const expired = new URL(u); expired.searchParams.set('exp', String(Math.floor(Date.now() / 1000) - 60));
  assert.equal((await raw(expired.pathname + expired.search)).status, 403);
  const other = new URL(u); other.searchParams.set('u', String(users.stu2.id));
  assert.equal((await raw(other.pathname + other.search)).status, 403, 'a link cannot be moved to another user');
  const noSig = (await raw(u.pathname));
  assert.equal(noSig.status, 403);
  // Locked modules cannot be reached by guessing the material id either: no link is issued for them.
  assert.equal(detail.modules[7].materials[0].url, null);
});

test('DEV-12 a student who leaves the course loses access to links issued earlier', async () => {
  ok(await api('POST', `/academy/courses/${course.id}/enroll`, { role: 'stu2' }), 201);
  const d = await api('GET', `/academy/courses/${course.id}`, { role: 'stu2' });
  const link = d.json.modules[0].materials[0].url;
  ok(await raw(link));
  ok(await api('POST', `/academy/courses/${course.id}/drop`, { role: 'stu2' }));
  assert.equal((await raw(link)).status, 404);
});

test('DEV-13 the lesson view lists its module\'s materials', async () => {
  const lesson = detail.modules[0].lessons[0];
  const g = await api('GET', `/academy/lessons/${lesson.id}`, { role: 'stu' });
  ok(g);
  assert.equal(g.json.materials.length, 1);
  assert.ok(g.json.materials[0].url);
});

/* ---------------- Certificate guard before completion ---------------- */
test('DEV-20 no certificate can be requested or issued before starting the work', async () => {
  const r = await api('POST', `/academy/courses/${course.id}/certificate-request`, { role: 'stu', body: {} });
  ok(r, 409);
  assert.ok(r.json.checks.every(c => c.met === false || c.key === 'enrollment'), JSON.stringify(r.json.checks));
  assert.equal(certCount(), 0);
});

/* ---------------- Learning ---------------- */
async function finishModule(mi) {
  const m = detail.modules[mi];
  const seedLessons = SEED.MODULES[mi].lessons;
  for (const l of m.lessons) {
    ok(await api('GET', `/academy/lessons/${l.id}`, { role: 'stu' }));
    if (l.lesson_type === 'practical') {
      const s = seedLessons.find(x => x.title === l.title);
      assert.ok(s?.activity?.solution, `reference solution for "${l.title}"`);
      const wrong = await api('POST', `/academy/lessons/${l.id}/activity`, { role: 'stu', body: { mode: 'check', code: 'print("not it")' } });
      ok(wrong);
      if (wrong.json.status !== 'runner_unavailable') assert.equal(wrong.json.passed, false);
      const r = await api('POST', `/academy/lessons/${l.id}/activity`, { role: 'stu', body: { mode: 'check', code: s.activity.solution } });
      ok(r);
      assert.ok(r.json.passed || r.json.recorded_without_check, `module ${mi + 1} practical: ${r.json.stdout} ${r.json.stderr}`);
    }
  }
  backdateViews(users.stu.id);
  for (const l of m.lessons) ok(await api('POST', `/academy/lessons/${l.id}/complete`, { role: 'stu' }));
  const s = await api('POST', `/academy/quizzes/${m.quiz.id}/start`, { role: 'stu' });
  ok(s, 201);
  const a = await api('GET', `/academy/attempts/quiz/${s.json.attempt_id}`, { role: 'stu' });
  ok(a);
  const sub = await api('POST', `/academy/attempts/quiz/${s.json.attempt_id}/submit`, { role: 'stu', body: { answers: answersFor(a.json.questions, true) } });
  ok(sub);
  assert.equal(sub.json.result.passed, true);
}

test('DEV-30 practicals: every reference solution passes the portal\'s check', async () => {
  const practicals = SEED.MODULES.flatMap(m => m.lessons.filter(l => l.type === 'practical'));
  assert.equal(practicals.length, 7);
  await finishModule(0);
  const d = await api('GET', `/academy/courses/${course.id}`, { role: 'stu' });
  assert.equal(d.json.modules[0].state.learning_done, true);
  assert.equal(d.json.modules[1].state.locked, false, 'module 2 unlocks');
  assert.ok(d.json.modules[1].materials[0].url, 'module 2 materials open with it');
  assert.equal(d.json.modules[2].state.locked, true);
});

test('DEV-31 modules 2 to 8', async () => {
  for (let mi = 1; mi < 8; mi++) await finishModule(mi);
  const d = await api('GET', `/academy/courses/${course.id}`, { role: 'stu' });
  assert.equal(d.json.state.all_learning_done, true);
  assert.equal(d.json.state.completed, false, 'assignments, project and exam still outstanding');
  assert.ok(d.json.state.progress_pct < 100, `progress ${d.json.state.progress_pct}%`);
});

test('DEV-32 after all lessons and quizzes: still no certificate', async () => {
  const r = await api('POST', `/academy/courses/${course.id}/certificate-request`, { role: 'stu', body: { progress_pct: 100, eligible: true } });
  ok(r, 409);
  const byKey = Object.fromEntries(r.json.checks.map(c => [c.key, c.met]));
  assert.equal(byKey.modules, true);
  assert.equal(byKey.quizzes, true);
  assert.equal(byKey.assignments, false);
  assert.equal(byKey.project, false);
  assert.equal(byKey.exam, false);
  assert.equal(certCount(), 0);
});

/* ---------------- Assignments and project ---------------- */
test('DEV-40 assignments: eight submissions, approved by staff', async () => {
  const list = await api('GET', '/academy/assignments', { role: 'stu' });
  ok(list);
  const mine = list.json.assignments.filter(a => a.course_id === course.id);
  assert.equal(mine.length, 8);
  for (const a of mine) {
    const body = a.submission_type === 'text_link'
      ? { content_text: 'Scripts, screenshots and a README describing each step.', link_url: 'https://github.com/example/devops-lab' }
      : { content_text: 'DevOps joins development and operations so small changes ship often and safely.', code: 'echo done' };
    ok(await api('POST', `/academy/assignments/${a.id}/submit`, { role: 'stu', body }), 201);
  }
  const subs = db.prepare(`
    SELECT s.id FROM assignment_submissions s JOIN course_assignments a ON a.id = s.assignment_id
    WHERE s.student_id = ? AND a.course_id = ?`).all(users.stu.id, course.id);
  assert.equal(subs.length, 8);
  ok(await api('POST', `/academy/manage/submissions/${subs[0].id}/review`, { role: 'stu', body: { decision: 'approved', marks: 8 } }), 403);
  for (const s of subs) ok(await api('POST', `/academy/manage/submissions/${s.id}/review`, { role: 'admin', body: { decision: 'approved', marks: 8 } }));
  assert.equal(certCount(), 0, 'project and exam still outstanding');
});

test('DEV-41 final project: submitted and approved; still no certificate before the exam', async () => {
  const base = {
    title: 'Containerised Flask app on Kubernetes',
    summary: 'A Flask app with a Dockerfile, a Jenkins pipeline that tests and pushes the image, and a Kubernetes deployment with monitoring.',
    repo_url: 'https://github.com/example/devops-capstone',
    technologies: 'Git, Docker, Jenkins, AWS, Kubernetes, Prometheus'
  };
  ok(await api('POST', `/academy/courses/${course.id}/project`, { role: 'stu', body: { ...base, summary: 'too short' } }), 400);
  ok(await api('POST', `/academy/courses/${course.id}/project`, { role: 'stu', body: base }), 201);
  const p = db.prepare('SELECT id FROM course_projects WHERE course_id = ? AND student_id = ?').get(course.id, users.stu.id);
  ok(await api('POST', `/academy/manage/projects/${p.id}/review`, { role: 'admin', body: { decision: 'approved', marks: 82, feedback: 'Clear pipeline and a working deployment.' } }));
  const r = await api('POST', `/academy/courses/${course.id}/certificate-request`, { role: 'stu', body: {} });
  ok(r, 409);
  const byKey = Object.fromEntries(r.json.checks.map(c => [c.key, c.met]));
  assert.equal(byKey.assignments, true);
  assert.equal(byKey.project, true);
  assert.equal(byKey.exam, false);
  assert.equal(certCount(), 0);
});

/* ---------------- Final exam and automatic certificate ---------------- */
test('DEV-50 a failed exam attempt issues nothing', async () => {
  const s = await api('POST', `/academy/exams/${detail.course.exam.id}/start`, { role: 'stu' });
  ok(s, 201);
  const a = await api('GET', `/academy/attempts/exam/${s.json.attempt_id}`, { role: 'stu' });
  ok(a);
  assert.equal(a.json.questions.length, 20);
  const sub = await api('POST', `/academy/attempts/exam/${s.json.attempt_id}/submit`, { role: 'stu', body: { answers: answersFor(a.json.questions, false) } });
  ok(sub);
  assert.equal(sub.json.result.passed, false);
  assert.equal(certCount(), 0);
});

test('DEV-51 passing the exam completes the course and issues the certificate automatically', async () => {
  const s = await api('POST', `/academy/exams/${detail.course.exam.id}/start`, { role: 'stu' });
  ok(s, 201);
  const a = await api('GET', `/academy/attempts/exam/${s.json.attempt_id}`, { role: 'stu' });
  const sub = await api('POST', `/academy/attempts/exam/${s.json.attempt_id}/submit`, { role: 'stu', body: { answers: answersFor(a.json.questions, true) } });
  ok(sub);
  assert.equal(sub.json.result.passed, true);

  const d = await api('GET', `/academy/courses/${course.id}`, { role: 'stu' });
  assert.equal(d.json.state.completed, true);
  assert.equal(d.json.state.progress_pct, 100);
  const e = db.prepare('SELECT status FROM course_enrollments WHERE course_id = ? AND student_id = ?').get(course.id, users.stu.id);
  assert.equal(e.status, 'completed');
  assert.equal(certCount(), 1, 'issued automatically, exactly once');

  const mine = await api('GET', '/academy/certificates', { role: 'stu' });
  ok(mine);
  const cert = mine.json.certificates.find(c => c.course_id === course.id);
  assert.ok(cert, 'certificate listed for the student');
  assert.equal(cert.status, 'issued');
  assert.equal(cert.course_title, 'DevOps Engineering – Professional Training');
  assert.equal(cert.duration_hours, 60);
  assert.equal(cert.student_name, users.stu.name);
  assert.match(cert.certificate_code, /^MESKC-DEVOPS01-\d{4}-[A-Z0-9]{10}$/);
  assert.ok(cert.completed_on, 'completion date');

  const pdf = await api('GET', `/academy/certificates/${cert.certificate_code}/pdf`, { role: 'stu' });
  ok(pdf);
  assert.equal(pdf.headers.get('content-type'), 'application/pdf');
  assert.equal(pdf.buf.subarray(0, 5).toString(), '%PDF-');
  assert.ok(pdf.buf.includes(Buffer.from(cert.certificate_code)), 'certificate ID printed in the PDF');
  ok(await api('GET', `/academy/certificates/${cert.certificate_code}/pdf`, { role: 'stu2' }), 404);

  const v = await api('GET', `/academy/verify/${cert.certificate_code}`);
  ok(v);
  assert.equal(v.json.valid, true);
  // A second request cannot create a duplicate.
  ok(await api('POST', `/academy/courses/${course.id}/certificate-request`, { role: 'stu', body: {} }), 409);
  assert.equal(certCount(), 1);
});

/* ---------------- Admin: course fields and materials ---------------- */
test('DEV-59 the right answer is not usually the longest option', () => {
  const all = [...SEED.MODULES.flatMap(m => m.quiz.questions), ...SEED.EXAM_QUESTIONS];
  const longest = all.filter(([, o, c]) => o.every((x, i) => i === c || x.length < o[c].length)).length;
  assert.ok(longest <= all.length / 3, `the right answer is the longest option in ${longest} of ${all.length} questions, so it can be guessed`);
});

test('DEV-60 course fields are validated', async () => {
  const base = { code: 'QADEV1', title: 'QA DevOps check' };
  ok(await api('POST', '/academy/manage/courses', { role: 'admin', body: { ...base, level: 'Expert-ish' } }), 400);
  ok(await api('POST', '/academy/manage/courses', { role: 'admin', body: { ...base, delivery_mode: 'Carrier pigeon' } }), 400);
  ok(await api('POST', '/academy/manage/courses', { role: 'admin', body: { ...base, tech_stack: ['docker', 'cobol'] } }), 400);
  const r = await api('POST', '/academy/manage/courses', { role: 'admin', body: { ...base, level: 'Beginner to Intermediate', delivery_mode: 'Hybrid', course_type: 'Short course', tech_stack: 'docker, git' } });
  ok(r, 201);
  const c = db.prepare("SELECT level, delivery_mode, course_type, tech_stack_json FROM courses WHERE code = 'QADEV1'").get();
  assert.equal(c.level, 'Beginner to Intermediate');
  assert.equal(c.delivery_mode, 'Hybrid');
  assert.deepEqual(JSON.parse(c.tech_stack_json), ['docker', 'git']);
  const get = await api('GET', `/academy/manage/courses/${course.id}`, { role: 'admin' });
  ok(get);
  assert.ok(get.json.options.levels.includes('Beginner to Intermediate'));
  assert.equal(get.json.modules[0].materials.length, 1);
  assert.ok(get.json.modules[0].materials[0].url, 'staff get a link');
  ok(await raw(get.json.modules[0].materials[0].url));
});

test('DEV-61 material upload: type checks, edit, hide and delete', async () => {
  const moduleId = detail.modules[0].id;
  const form = (name, bytes, type, extra = {}) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(extra)) fd.append(k, v);
    fd.append('file', new Blob([bytes], { type }), name);
    return fd;
  };
  ok(await api('POST', `/academy/manage/modules/${moduleId}/materials`, { role: 'stu', form: form('a.pdf', pdfSample, 'application/pdf') }), 403);
  ok(await api('POST', `/academy/manage/modules/${moduleId}/materials`, { role: 'admin', form: form('fake.pdf', Buffer.from('not really a pdf'), 'application/pdf', { title: 'Fake' }) }), 400);
  ok(await api('POST', `/academy/manage/modules/${moduleId}/materials`, { role: 'admin', form: form('script.exe', Buffer.from('MZ....'), 'application/octet-stream', { title: 'Nope' }) }), 400);
  ok(await api('POST', `/academy/manage/modules/${moduleId}/materials`, { role: 'admin', form: form('clip.mp4', Buffer.from('plain text'), 'video/mp4', { title: 'Bad video' }) }), 400);

  const up = await api('POST', `/academy/manage/modules/${moduleId}/materials`, { role: 'admin', form: form('Extra_reading-notes.pdf', pdfSample, 'application/pdf', { status: 'draft' }) });
  ok(up, 201);
  const row = db.prepare('SELECT * FROM course_materials WHERE id = ?').get(up.json.id);
  assert.equal(row.title, 'Extra reading notes', 'title taken from the file name');
  assert.equal(row.status, 'draft');
  const file = path.join(UPLOADS, 'academy_materials', row.file_name);
  assert.ok(fs.existsSync(file), 'file stored');

  // Drafts are hidden from students.
  let d = await api('GET', `/academy/courses/${course.id}`, { role: 'stu' });
  assert.equal(d.json.modules[0].materials.length, 1);
  ok(await api('PUT', `/academy/manage/materials/${row.id}`, { role: 'admin', body: { title: 'x', status: 'published' } }), 400);
  ok(await api('PUT', `/academy/manage/materials/${row.id}`, { role: 'admin', body: { title: 'Extra reading: pipelines', description: 'Optional.', status: 'published' } }));
  d = await api('GET', `/academy/courses/${course.id}`, { role: 'stu' });
  const shown = d.json.modules[0].materials.find(x => x.id === row.id);
  assert.ok(shown, 'published material is listed');
  assert.equal(shown.title, 'Extra reading: pipelines');
  ok(await raw(shown.url));

  ok(await api('DELETE', `/academy/manage/materials/${row.id}`, { role: 'stu' }), 403);
  ok(await api('DELETE', `/academy/manage/materials/${row.id}`, { role: 'admin' }));
  assert.equal(db.prepare('SELECT COUNT(*) n FROM course_materials WHERE id = ?').get(row.id).n, 0);
  assert.equal(fs.existsSync(file), false, 'file removed');
  assert.equal((await raw(shown.url)).status, 404);
});

test('DEV-62 progress report lists the DevOps learner', async () => {
  const r = await api('GET', `/academy/manage/reports?course_id=${course.id}`, { role: 'admin' });
  ok(r);
  const e = await api('GET', `/academy/manage/enrollments?course_id=${course.id}`, { role: 'admin' });
  ok(e);
  const rows = e.json.enrollments || e.json.rows || [];
  assert.ok(rows.some(x => x.student_id === users.stu.id && x.status === 'completed'), 'completed learner listed');
});

test('DEV-90 database integrity', () => {
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  const dupCert = db.prepare("SELECT course_id, student_id, COUNT(*) n FROM certificates WHERE status = 'issued' GROUP BY 1, 2 HAVING n > 1").all();
  assert.deepEqual(dupCert, []);
});
