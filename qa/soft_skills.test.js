'use strict';
// Soft Skills Center: scoring, tests, conversations, roadmap, staff side and permissions.
// Run against a server using a copy made by make-test-copy.js, started without an AI key:
//   QA_BASE_URL=http://localhost:4100 QA_DB_PATH=qa/.tmp/placement.db node --test qa/soft_skills.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const BASE = process.env.QA_BASE_URL;
if (!BASE || !process.env.QA_DB_PATH) throw new Error('Set QA_BASE_URL and QA_DB_PATH to a test copy.');
if (/:4000\b/.test(BASE) || /[\\/]data[\\/]placement\.db$/.test(process.env.QA_DB_PATH)) throw new Error('This suite edits the database. Use a copy on another port.');
const db = new (require('better-sqlite3'))(process.env.QA_DB_PATH);

const tokens = {};
async function call(who, method, path, body, tries = 0) {
  const r = await fetch(`${BASE}/api${path}`, { method, headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: `Bearer ${tokens[who]}` } : {}) }, body: body && JSON.stringify(body) });
  if (r.status === 429 && tries < 14) { await new Promise(ok => { setTimeout(ok, 5000); }); return call(who, method, path, body, tries + 1); }
  const type = r.headers.get('content-type') || '';
  return { status: r.status, type, body: type.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()) };
}
const ss = (who, method, path, body) => call(who, method, `/soft-skills${path}`, body);
const GOOD = 'In my final year I led a team of four students on a library app project. Halfway through, two members stopped attending because of exams, and we were a week behind. First, I called everyone together and asked what each person could finish. Then I divided the remaining tasks into small daily targets and took over the database work myself. As a result, we submitted the project two days early and scored the highest marks in our class. I learned that a short honest conversation solves most problems.';
const OFF = 'The monsoon season brings heavy rainfall to the coast between June and September, and paddy depends on it because rice grows in water. However, flooding can damage houses and roads, so relief camps open every August.';
const users = { me: 'student15@meskc.ac.in', other: 'student2@meskc.ac.in', third: 'student3@meskc.ac.in', officer: 'cao@meskc.ac.in' };
let ids = {};
const KEYS = ['manage_soft_skills', 'assign_soft_skills', 'view_soft_skills_reports'];
const grant = (...keys) => { db.prepare(`DELETE FROM officer_permissions WHERE officer_id = ? AND permission_key IN (${KEYS.map(() => '?')})`).run(ids.officer, ...KEYS); keys.forEach(k => db.prepare('INSERT INTO officer_permissions (officer_id, permission_key, granted) VALUES (?, ?, 1)').run(ids.officer, k)); };
/** The rate limit is 30 marked requests a minute per student; call() waits it out. */
const interview = () => db.prepare("SELECT id, title FROM ss_content WHERE kind = 'interview' AND title = 'Taking the lead'").get();

test('setup: sign in and clear this suite\'s students', async () => {
  for (const [k, email] of Object.entries(users)) {
    tokens[k] = (await call(null, 'POST', '/auth/login', { email, password: 'meskc@2026' })).body.token;
    assert.ok(tokens[k], email);
    ids[k] = db.prepare('SELECT id FROM users WHERE email = ?').get(email).id;
  }
  db.exec('DELETE FROM ss_sessions; DELETE FROM ss_lesson_progress; DELETE FROM ss_plans; DELETE FROM ss_summaries; DELETE FROM ss_assignments;');
});

test('a new student sees no scores at all', async () => {
  const { body } = await ss('me', 'GET', '/overview');
  assert.equal(body.profile.overall, null);
  assert.equal(body.profile.verified.score, null);
  assert.ok(body.profile.dimensions.every(d => d.score === null));
  assert.equal(body.profile.heatmap.reduce((n, d) => n + d.count, 0), 0);
  assert.equal(body.challenges.items.length, 3);
  assert.equal(body.profile.recent.length, 0);
  assert.equal((await ss('me', 'GET', '/report.pdf')).status, 409);
  assert.equal((await ss('me', 'POST', '/summary', {})).status, 409);
});

test('too short, gibberish and copied answers are refused, not scored', async () => {
  const q = interview();
  const prompt = db.prepare('SELECT prompt FROM ss_content WHERE id = ?').get(q.id).prompt;
  for (const text of ['I am good.', '', 'asdf qwer zxcv poiu lkjh mnbv asdf rewq tyui ghjk vbnm cvbn dfgh erty wert sdfg xcvb uiop hjkl bnm fgh', `${prompt} ${prompt} ${prompt}`, 'good job '.repeat(40)]) {
    const r = await ss('third', 'POST', '/practice/interview', { content_id: q.id, text });
    assert.equal(r.status, 422, text.slice(0, 30));
  }
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM ss_sessions WHERE student_id = ?').get(ids.third).n, 0);
});

test('a relevant answer beats an off-topic one, and scores are marked as estimated', async () => {
  const q = interview();
  const good = (await ss('me', 'POST', '/practice/interview', { content_id: q.id, text: GOOD, elapsed: 90 })).body.session;
  const off = (await ss('me', 'POST', '/practice/interview', { content_id: q.id, text: OFF })).body.session;
  assert.ok(good.est_score >= 70, String(good.est_score));
  assert.ok(off.est_score < 50, String(off.est_score));
  assert.equal(good.verified_score, null);
  assert.equal(good.evaluator, 'rubric');
  assert.equal(good.scores.find(s => s.key === 'fluency').score, null, 'typing cannot show fluency');
  assert.ok(good.sample.length > 50);
});

test('spoken answers get a fluency score from the real pace, and impossible paces get none', async () => {
  const id = db.prepare("SELECT id FROM ss_content WHERE kind = 'public_speaking' LIMIT 1").get().id;
  const n = GOOD.split(' ').length;
  const f = (s) => s.scores.find(x => x.key === 'fluency').score;
  const ok = (await ss('me', 'POST', '/practice/public_speaking', { content_id: id, text: GOOD, mode: 'voice', seconds: 40, spoken_words: n })).body.session;
  assert.ok(f(ok) >= 80, String(f(ok)));
  const slow = (await ss('me', 'POST', '/practice/public_speaking', { content_id: id, text: GOOD, mode: 'voice', seconds: 110, spoken_words: n })).body.session;
  assert.ok(f(slow) < f(ok));
  const fake = (await ss('me', 'POST', '/practice/public_speaking', { content_id: id, text: GOOD, mode: 'voice', seconds: 6, spoken_words: n })).body.session;
  assert.equal(f(fake), null);
});

test('the overall score appears after three scored practices and equals the skill averages', async () => {
  const { profile: p } = (await ss('me', 'GET', '/progress')).body;
  const have = p.dimensions.filter(d => d.score !== null).map(d => d.score);
  assert.equal(p.overall, Math.round(have.reduce((a, b) => a + b, 0) / have.length));
  assert.equal(p.scored_count, 5);
  assert.equal(p.streak.current, 1);
  assert.equal(p.verified.score, null);
  assert.equal((await ss('me', 'POST', '/summary', {})).body.summary.source, 'rubric');
});

test('common mistakes are found and corrected; clean text is left alone', async () => {
  const bad = (await ss('me', 'POST', '/practice/evaluator', { format: 'email', text: 'Dear sir, Myself Rahul. I am having 2 years experience and one of my friend didn\'t went to the interview because he don\'t like it. I want to discuss about the job. Please reply. Thank you, Rahul' })).body.session;
  const pairs = bad.feedback.corrections.map(c => `${c.wrong}>${c.right}`).join('|');
  for (const want of ['Myself>I am', 'I am having 2>I have 2', 'one of my friend>one of my friends', "didn't went>didn't go", "he don't>he doesn't", 'discuss about>discuss']) assert.ok(pairs.includes(want), want);
  assert.match(bad.feedback.corrected_text, /I am Rahul\. I have 2 years/);
  const clean = (await ss('me', 'POST', '/practice/evaluator', { format: 'other', text: GOOD })).body.session;
  assert.equal(clean.feedback.corrections.length, 0);
  assert.equal(clean.scores.find(s => s.key === 'content').score, null, 'relevance is not guessed without a task');
  assert.ok(bad.scores.find(s => s.key === 'grammar').score < 50);
});

test('marked tests: no answers leak, marks follow the key, and time runs out', async () => {
  const { id } = (await ss('me', 'POST', '/tests', { area: 'grammar', count: 5 })).body;
  const open = (await ss('me', 'GET', `/sessions/${id}`)).body.session;
  assert.equal(open.questions.length, 5);
  assert.ok(!/"answer"|explanation|correct"/.test(JSON.stringify(open.questions)));
  const answers = {};
  open.questions.forEach((x, i) => {
    const row = db.prepare('SELECT options_json, answer_index FROM ss_questions WHERE id = ?').get(x.id);
    const right = x.options.indexOf(JSON.parse(row.options_json)[row.answer_index]);
    answers[x.id] = i < 4 ? right : (right + 1) % 4;
  });
  const done = (await ss('me', 'POST', `/sessions/${id}/submit`, { answers })).body.session;
  assert.equal(done.verified_score, 80);
  assert.equal(done.est_score, null);
  assert.equal(done.evaluator, 'answer_key');
  assert.equal(done.questions.filter(x => x.correct).length, 4);
  assert.equal((await ss('me', 'POST', `/sessions/${id}/submit`, { answers: {} })).body.session.verified_score, 80, 'a second submit changes nothing');
  const late = (await ss('me', 'POST', '/tests', { area: 'vocabulary', count: 5 })).body.id;
  db.prepare("UPDATE ss_sessions SET started_at = datetime('now', '-20 minutes') WHERE id = ?").run(late);
  const out = (await ss('me', 'POST', `/sessions/${late}/submit`, { answers: {} })).body.session;
  assert.deepEqual([out.status, out.verified_score], ['expired', null]);
  const { profile } = (await ss('me', 'GET', '/progress')).body;
  assert.deepEqual(profile.verified, { score: 80, tests: 1 });
});

test('speaking coach asks every question and marks only the student', async () => {
  const c = db.prepare("SELECT id FROM ss_content WHERE kind = 'speaking' ORDER BY id LIMIT 1").get().id;
  const { id } = (await ss('third', 'POST', '/conversations', { kind: 'speaking', content_id: c })).body;
  assert.equal((await ss('third', 'POST', `/sessions/${id}/finish`)).status, 422);
  assert.equal((await ss('third', 'POST', `/sessions/${id}/turns`, { text: 'ok' })).status, 422);
  let s;
  for (let i = 0; i < 5; i += 1) s = (await ss('third', 'POST', `/sessions/${id}/turns`, { text: 'I am studying commerce at this college because I enjoy accounting and I want to help small shops manage their money.' })).body.session;
  assert.equal(s.turns.filter(t => !t.is_student).length, 6);
  assert.equal((await ss('third', 'POST', `/sessions/${id}/turns`, { text: 'one more sentence here please' })).status, 409);
  const f = (await ss('third', 'POST', `/sessions/${id}/finish`)).body.session;
  assert.equal(f.status, 'completed');
  assert.equal(f.word_count, 5 * 21);
  assert.equal((await ss('third', 'DELETE', `/sessions/${id}`)).status, 409);
});

test('group discussion: others reply with new points, and teamwork is marked', async () => {
  const c = db.prepare("SELECT id FROM ss_content WHERE kind = 'gd' ORDER BY id LIMIT 1").get().id;
  const { id } = (await ss('other', 'POST', '/conversations', { kind: 'gd', content_id: c })).body;
  let s;
  for (const text of ['I agree with Priya, because online lessons help students in villages. For example, my cousin learned coding from home.', 'Rahul has made a good point. However, colleges can lend tablets, so what do you think about that?', 'Building on that, teachers need training too.', 'I understand the concern about laboratories, so a mixed plan would work better.', 'To sum up, we agreed that online learning helps many people, but practical work needs a classroom.']) s = (await ss('other', 'POST', `/sessions/${id}/turns`, { text })).body.session;
  const lines = s.turns.filter(t => !t.is_student).map(t => t.text);
  assert.equal(new Set(lines).size, lines.length, 'nobody repeats a line');
  assert.match(lines.join(' '), /sum up/);
  const f = (await ss('other', 'POST', `/sessions/${id}/finish`)).body.session;
  assert.ok(f.scores.find(x => x.key === 'teamwork').score >= 70);
});

test('a conversation that is too short is closed without a score', async () => {
  const c = db.prepare("SELECT id FROM ss_content WHERE kind = 'speaking' ORDER BY id LIMIT 1").get().id;
  const { id } = (await ss('other', 'POST', '/conversations', { kind: 'speaking', content_id: c })).body;
  await ss('other', 'POST', `/sessions/${id}/turns`, { text: 'My name is Anu.' });
  const f = (await ss('other', 'POST', `/sessions/${id}/finish`)).body.session;
  assert.equal(f.est_score, null);
  assert.match(f.feedback.reason, /too little/);
});

test('readiness keeps the marked and estimated parts apart', async () => {
  const { id } = (await ss('other', 'POST', '/readiness')).body;
  const s = (await ss('other', 'GET', `/sessions/${id}`)).body.session;
  assert.deepEqual([s.questions.length, s.open.length], [10, 3]);
  const answers = Object.fromEntries(s.questions.map(x => { const r = db.prepare('SELECT options_json, answer_index FROM ss_questions WHERE id = ?').get(x.id); return [x.id, x.options.indexOf(JSON.parse(r.options_json)[r.answer_index])]; }));
  const responses = { [s.open[0].id]: { text: GOOD }, [s.open[1].id]: { text: 'no' } };
  const f = (await ss('other', 'POST', `/sessions/${id}/submit`, { answers, responses })).body.session;
  assert.equal(f.verified_score, 100);
  assert.ok(f.est_score > 0 && f.est_score < 40, String(f.est_score));
  assert.equal(f.band.key, 'practise', 'a perfect test cannot hide weak answers');
  assert.equal(f.feedback.responses.filter(r => r.score === 0).length, 2);
});

test('daily challenges are the same for everyone and count once', async () => {
  const a = (await ss('third', 'GET', '/challenges')).body.items;
  const b = (await ss('other', 'GET', '/challenges')).body.items;
  assert.deepEqual(a.map(x => x.id), b.map(x => x.id));
  const not = db.prepare("SELECT id FROM ss_content WHERE kind = 'challenge' AND id NOT IN (SELECT content_id FROM ss_daily) LIMIT 1").get().id;
  assert.equal((await ss('third', 'POST', '/practice/challenge', { content_id: not, text: GOOD })).status, 409);
  assert.equal((await ss('third', 'POST', '/practice/challenge', { content_id: a[0].id, text: GOOD })).status, 201);
  assert.equal((await ss('third', 'GET', '/challenges')).body.items.filter(x => x.done).length, 1);
});

test('question generator works without an AI key, and its questions can be answered', async () => {
  const r = (await ss('other', 'POST', '/interview/questions', { role: 'Accounts trainee', type: 'Mixed' })).body;
  assert.deepEqual([r.source, r.questions.length], ['bank', 5]);
  const own = r.questions.find(x => x.template !== undefined);
  assert.match(own.question, /Accounts trainee/);
  assert.equal((await ss('other', 'POST', '/practice/interview', { template: own.template, role: own.role, text: GOOD })).status, 201);
  assert.equal((await ss('other', 'POST', '/interview/questions', { role: '' })).status, 400);
});

test('roadmap follows the student\'s weak areas and ticks itself from real work', async () => {
  assert.equal((await ss('me', 'POST', '/roadmap', { goal: 'nonsense' })).status, 400);
  const { plan } = (await ss('me', 'POST', '/roadmap', { goal: 'placement' })).body;
  assert.deepEqual([...new Set(plan.steps.map(s => s.week))], [1, 2, 3, 4]);
  db.prepare("UPDATE ss_plans SET created_at = datetime('now', '+1 minute') WHERE student_id = ?").run(ids.me);
  assert.equal((await ss('me', 'GET', '/roadmap')).body.plan.finished, 0);
  db.prepare("UPDATE ss_plans SET created_at = datetime('now', '-1 day') WHERE student_id = ?").run(ids.me);
  const now = (await ss('me', 'GET', '/roadmap')).body.plan;
  assert.ok(now.finished > 0 && now.finished < now.total);
});

test('courses: every starter course is complete and its answer key is right', async () => {
  grant('manage_soft_skills');
  const sets = [...require('../server/seed_soft_skills_content').COURSES, ...require('../server/seed_soft_skills_courses2')];
  const { courses } = (await ss('officer', 'GET', '/manage/courses')).body;
  for (const want of sets) {
    const row = courses.find(c => c.title === want.title);
    assert.ok(row && row.status === 'published', want.title);
    const got = (await ss('officer', 'GET', `/manage/courses/${row.id}`)).body;
    assert.equal(got.course.icon, want.icon);
    assert.deepEqual(got.lessons.map(l => l.title), want.lessons.map(l => l[0]));
    assert.equal(got.questions.length, want.questions.length);
    for (const q of want.questions) {
      const saved = got.questions.find(x => x.question === q[2]);
      assert.equal(new Set(q[3].map(o => o.toLowerCase())).size, 4, q[2]);
      assert.equal(saved.options[saved.answer_index], q[3][0], q[2]);
    }
  }
  grant();
});

test('courses: the test opens after the lessons, and passing finishes the course', async () => {
  const c = (await ss('me', 'GET', '/courses')).body.courses[0];
  assert.equal((await ss('me', 'POST', '/tests', { course_id: c.id })).status, 409);
  const { lessons } = (await ss('me', 'GET', `/courses/${c.id}`)).body;
  for (const l of lessons) assert.equal((await ss('me', 'POST', `/lessons/${l.id}/complete`)).status, 200);
  const { id } = (await ss('me', 'POST', '/tests', { course_id: c.id })).body;
  const s = (await ss('me', 'GET', `/sessions/${id}`)).body.session;
  const answers = Object.fromEntries(s.questions.map(x => { const r = db.prepare('SELECT options_json, answer_index FROM ss_questions WHERE id = ?').get(x.id); return [x.id, x.options.indexOf(JSON.parse(r.options_json)[r.answer_index])]; }));
  assert.equal((await ss('me', 'POST', `/sessions/${id}/submit`, { answers })).body.session.passed, true);
  assert.equal((await ss('me', 'GET', '/courses')).body.courses[0].completed, true);
});

test('the report is a PDF', async () => {
  const r = await ss('me', 'GET', '/report.pdf');
  assert.equal(r.status, 200);
  assert.equal(r.body.subarray(0, 5).toString(), '%PDF-');
});

test('students cannot see each other\'s work or the staff area; staff cannot practise', async () => {
  const theirs = db.prepare('SELECT id FROM ss_sessions WHERE student_id = ? LIMIT 1').get(ids.me).id;
  assert.equal((await ss('other', 'GET', `/sessions/${theirs}`)).status, 404);
  assert.equal((await ss('other', 'DELETE', `/sessions/${theirs}`)).status, 404);
  assert.equal((await ss('me', 'GET', '/manage/overview')).status, 403);
  assert.equal((await ss('officer', 'GET', '/overview')).status, 403);
  assert.equal((await ss(null, 'GET', '/overview')).status, 401);
});

test('each officer permission opens only its own part', async () => {
  grant();
  const routes = { manage_soft_skills: ['/manage/courses', '/manage/questions', '/manage/resources', '/manage/content?kind=gd'], assign_soft_skills: ['/manage/assignments'], view_soft_skills_reports: ['/manage/students', '/manage/report.pdf', '/manage/report.xlsx', `/manage/students/${ids.me}`] };
  for (const r of ['/manage/overview', ...Object.values(routes).flat()]) assert.equal((await ss('officer', 'GET', r)).status, 403, r);
  for (const key of KEYS) {
    grant(key);
    for (const [k, list] of Object.entries(routes)) for (const r of list) assert.equal((await ss('officer', 'GET', r)).status, k === key ? 200 : 403, `${key} ${r}`);
  }
  const { body } = await ss('officer', 'GET', '/manage/overview');
  assert.ok(body.analytics.practised >= 2);
  const view = JSON.stringify((await ss('officer', 'GET', `/manage/students/${ids.me}`)).body);
  assert.ok(!/library app|Myself|friend didn/.test(view), 'staff never receive a student\'s own words');
});

test('assigned training notifies students and counts only work done afterwards', async () => {
  grant(...KEYS);
  const bad = [{ title: '', kind: 'gd' }, { title: 'x', kind: 'nope' }, { title: 'x', kind: 'gd', times: 0.5 }, { title: 'x', kind: 'gd', min_score: 200 }, { title: 'x', kind: 'gd', due_date: '2020-01-01' }, { title: 'x', kind: 'course' }];
  for (const b of bad) assert.equal((await ss('officer', 'POST', '/manage/assignments', b)).status, 400, JSON.stringify(b));
  assert.equal((await ss('officer', 'POST', '/manage/assignments', { title: 'x', kind: 'gd', department: 'No such' })).status, 422);
  const { id } = (await ss('officer', 'POST', '/manage/assignments', { title: 'Two questions', kind: 'interview', times: 1, min_score: 60, student_ids: [ids.me] })).body;
  assert.equal(db.prepare('SELECT title FROM notifications WHERE user_id = ? ORDER BY id DESC').get(ids.me).title, 'Soft skills training: Two questions');
  const mine = async () => (await ss('me', 'GET', '/overview')).body.assignments.find(a => a.id === id);
  db.prepare("UPDATE ss_assignments SET created_at = datetime('now', '+1 second') WHERE id = ?").run(id);
  assert.equal((await mine()).finished, false);
  await new Promise(r => { setTimeout(r, 2100); });
  await ss('me', 'POST', '/practice/interview', { content_id: interview().id, text: OFF });
  assert.equal((await mine()).finished, false, 'below the minimum score');
  await ss('me', 'POST', '/practice/interview', { content_id: interview().id, text: GOOD });
  assert.equal((await mine()).finished, true);
  assert.equal((await ss('officer', 'GET', `/manage/assignments/${id}`)).body.students[0].finished, true);
  assert.equal((await ss('officer', 'DELETE', `/manage/assignments/${id}`)).status, 200);
});

test('staff can build a course, and used questions keep past results correct', async () => {
  const c = (await ss('officer', 'POST', '/manage/courses', { title: 'QA course', skill: 'Testing', level: 'Beginner' })).body.id;
  assert.equal((await ss('officer', 'POST', '/manage/courses', { title: 'qa COURSE', skill: 'x' })).status, 409);
  assert.equal((await ss('officer', 'PUT', `/manage/courses/${c}`, { status: 'published' })).status, 422);
  const l1 = (await ss('officer', 'POST', `/manage/courses/${c}/lessons`, { title: 'One', body: 'Text' })).body.id;
  const l2 = (await ss('officer', 'POST', `/manage/courses/${c}/lessons`, { title: 'Two', body: 'Text' })).body.id;
  await ss('officer', 'POST', `/manage/lessons/${l2}/move`, { direction: 'up' });
  assert.deepEqual((await ss('officer', 'GET', `/manage/courses/${c}`)).body.lessons.map(x => x.id), [l2, l1]);
  for (const b of [{ options: ['a'], answer_index: 0 }, { options: ['a', 'A'], answer_index: 0 }, { options: ['a', 'b'], answer_index: 2 }, { options: ['a', 'b'] }]) assert.equal((await ss('officer', 'POST', '/manage/questions', { course_id: c, topic: 't', question: 'q', ...b })).status, 400);
  assert.equal((await ss('officer', 'POST', '/manage/questions', { course_id: c, topic: 't', question: 'q', options: ['a', 'b'], answer_index: 1 })).status, 201);
  assert.equal((await ss('officer', 'PUT', `/manage/courses/${c}`, { status: 'published' })).status, 200);
  assert.ok((await ss('me', 'GET', '/courses')).body.courses.some(x => x.id === c));
  assert.equal((await ss('officer', 'DELETE', `/manage/courses/${c}`)).status, 200);
  const used = db.prepare('SELECT x.* FROM ss_questions x JOIN ss_test_answers a ON a.question_id = x.id LIMIT 1').get();
  assert.equal((await ss('officer', 'PUT', `/manage/questions/${used.id}`, { answer_index: (used.answer_index + 1) % 4 })).status, 409);
  assert.equal((await ss('officer', 'DELETE', `/manage/questions/${used.id}`)).status, 409);
  assert.equal((await ss('officer', 'PUT', `/manage/questions/${used.id}`, { explanation: 'Clearer now.' })).status, 200);
});

test('resources and topics: validation, publishing and links', async () => {
  assert.equal((await ss('officer', 'POST', '/manage/resources', { title: 'R', skill: 'S', url: 'javascript:alert(1)' })).status, 400);
  assert.equal((await ss('officer', 'POST', '/manage/resources', { title: 'R', skill: 'S' })).status, 400);
  const r = (await ss('officer', 'POST', '/manage/resources', { title: 'QA resource', skill: 'S', body: 'Hello' })).body.id;
  assert.equal((await ss('me', 'GET', `/resources/${r}`)).status, 404, 'drafts are hidden');
  await ss('officer', 'PUT', `/manage/resources/${r}`, { status: 'published' });
  assert.equal((await ss('me', 'GET', `/resources/${r}`)).body.resource.body, 'Hello');
  await ss('officer', 'DELETE', `/manage/resources/${r}`);
  assert.equal((await ss('officer', 'POST', '/manage/content', { kind: 'gd', title: 'T', prompt: 'P', pro: 'one', con: 'two' })).status, 400);
  const t = (await ss('officer', 'POST', '/manage/content', { kind: 'speaking', title: 'QA talk', prompt: 'P', questions: 'a?\nb?\nc?' })).body.id;
  const list = (await ss('me', 'GET', '/content/speaking')).body.items;
  assert.equal(list.find(x => x.id === t).turns, 3);
  await ss('officer', 'PUT', `/manage/content/${t}`, { is_active: false });
  assert.equal((await ss('me', 'POST', '/conversations', { kind: 'speaking', content_id: t })).status, 404);
  assert.equal((await ss('officer', 'DELETE', `/manage/content/${t}`)).status, 200);
});

test('wrong types give a clear 400, never a crash', async () => {
  for (const [m, p, b] of [['POST', '/practice/interview', { text: {} }], ['POST', '/practice/interview', { text: 'x', seconds: 'abc' }], ['POST', '/tests', { area: 'maths' }], ['POST', '/conversations', { kind: 'chat' }], ['POST', '/tests', { area: 'grammar', topic: ['x'] }]]) {
    assert.equal((await ss('other', m, p, b)).status, 400, JSON.stringify(b));
  }
  assert.equal((await ss('officer', 'POST', '/manage/courses', { title: {} })).status, 400);
  assert.equal((await ss('other', 'GET', '/sessions/abc')).status, 404);
  grant();
});
