'use strict';
// Career roadmaps: the second set, profile matching and the staff department field.
// Run against a server using a copy made by make-test-copy.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const BASE = process.env.QA_BASE_URL;
if (!BASE || !process.env.QA_DB_PATH) throw new Error('Set QA_BASE_URL and QA_DB_PATH to a test copy.');
if (/:4000\b/.test(BASE) || /[\\/]data[\\/]placement\.db$/.test(process.env.QA_DB_PATH)) throw new Error('This suite edits the database. Use a copy on another port.');
process.env.DB_PATH = require('path').resolve(process.env.QA_DB_PATH); // modules below open the copy, never the real database
const db = new (require('better-sqlite3'))(process.env.QA_DB_PATH);
const { ROADMAPS } = require('../server/seed_roadmaps_2');
const { DEPARTMENTS } = require('../server/config');

async function call(token, method, path, body) {
  const r = await fetch(BASE + '/api' + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body && JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
}
const login = async (email) => (await call(null, 'POST', '/auth/login', { email, password: 'meskc@2026' })).body.token;
const setProfile = (id, department, skills) => db.prepare("UPDATE students SET department = ?, skills = ?, interests = '', certifications = '', about = '' WHERE user_id = ?").run(department, skills, id);
let student, officer, id;

test('setup: a student with no projects or resume of their own', async () => {
  id = db.prepare(`SELECT u.id FROM users u WHERE u.role = 'student' AND u.status = 'active' AND u.email LIKE 'student%@meskc.ac.in'
    AND NOT EXISTS (SELECT 1 FROM student_projects p WHERE p.student_id = u.id) AND NOT EXISTS (SELECT 1 FROM resume_records r WHERE r.student_id = u.id)
    AND NOT EXISTS (SELECT 1 FROM coding_leaderboard l WHERE l.student_id = u.id) ORDER BY u.id LIMIT 1`).get().id;
  student = await login(db.prepare('SELECT email FROM users WHERE id = ?').get(id).email);
  officer = await login('cao@meskc.ac.in');
  assert.ok(student && officer);
});

test('every new roadmap is complete and uses real department names', () => {
  for (const r of ROADMAPS) {
    const row = db.prepare('SELECT * FROM career_roadmaps WHERE slug = ?').get(r.slug);
    assert.ok(row, r.slug);
    assert.equal(new Set(r.departments).size, r.departments.length, `${r.slug} repeats a department`);
    for (const d of r.departments) assert.ok(DEPARTMENTS.includes(d), d);
    assert.equal(Number(r.steps.at(-1)[0].split('-')[1]), r.weeks, `${r.slug} weeks`);
    let next = 1;
    for (const s of JSON.parse(row.steps_json)) {
      assert.ok(s.title && s.description && s.skills.length);
      const [from, to] = s.phase.match(/Weeks (\d+)-(\d+)/).slice(1).map(Number);
      assert.equal(from, next, `${r.slug} phases follow on`);
      next = to + 1;
    }
  }
});

test('the best match follows the profile', async () => {
  for (const [dept, skills, want] of [
    ['Commerce', 'Tally, GST, Advanced Excel', 'Accounts and GST Executive'],
    ['Journalism and Mass Communication', 'Content Writing, Editing, Research', 'Content Writer and Journalist'],
    ['Computer Science', 'Linux, Docker, AWS, Git', 'Cloud and DevOps Engineer'],
    ['Statistics', 'Python, Pandas, Machine Learning, Statistics', 'Machine Learning Engineer']
  ]) {
    setProfile(id, dept, skills);
    const { body } = await call(student, 'GET', '/career/roadmaps');
    assert.equal(body.profile_ready, true);
    assert.equal(body.roadmaps[0].role_track, want);
    assert.equal(body.roadmaps[0].match.level, 'strong');
    const scores = body.roadmaps.map(r => r.match.score);
    assert.deepEqual(scores, [...scores].sort((a, b) => b - a));
    assert.ok(scores.every(s => s >= 0 && s <= 100));
  }
});

test('skills are matched as whole words', async () => {
  setProfile(id, 'Commerce', 'Git, Java');
  const { body } = await call(student, 'GET', '/career/roadmaps');
  const by = (role) => body.roadmaps.find(r => r.role_track === role).match.have;
  assert.ok(!by('Digital Marketing Executive').includes('Digital Marketing'));
  assert.ok(!by('Web Developer').some(s => /JavaScript/.test(s)));
  assert.ok(by('Java Developer').includes('Java 17+'));
});

test('an empty profile is not guessed, and staff get no match', async () => {
  setProfile(id, null, '');
  const s = (await call(student, 'GET', '/career/roadmaps')).body;
  assert.equal(s.profile_ready, false);
  assert.ok(s.roadmaps.length >= 16 && s.roadmaps.every(r => !r.match));
  const o = (await call(officer, 'GET', '/career/roadmaps')).body;
  assert.equal(o.profile_ready, false);
  assert.ok(o.roadmaps.every(r => !r.match));
});

test('suggested roadmaps and the dashboard follow the profile too', async () => {
  setProfile(id, 'Commerce', 'Tally, GST, Advanced Excel');
  assert.equal((await call(student, 'GET', '/career/dashboard')).body.roadmaps[0].role_track, 'Accounts and GST Executive');
  const r = await call(student, 'GET', '/recommendations');
  assert.equal(r.status, 200);
  assert.equal(r.body.skill_improvements.recommended_roadmaps[0].role_track, 'Accounts and GST Executive');
});

test('staff can set the departments; unknown names are dropped and other edits keep them', async () => {
  const made = await call(officer, 'POST', '/career/roadmaps', { title: 'QA map', role_track: 'QA', status: 'draft', departments: ['Botany', 'Nowhere', 'Botany'], steps: [] });
  assert.equal(made.status, 201);
  assert.equal(made.body.roadmap.departments, 'Botany');
  const url = `/career/roadmaps/${made.body.id}`;
  assert.equal((await call(officer, 'PUT', url, { title: 'QA map 2' })).body.roadmap.departments, 'Botany');
  assert.equal((await call(officer, 'PUT', url, { departments: [] })).body.roadmap.departments, '');
  assert.notEqual((await call(officer, 'PUT', url, { departments: { a: 1 } })).status, 500);
  assert.equal((await call(student, 'PUT', url, { departments: ['Botany'] })).status, 403);
  assert.equal((await call(officer, 'DELETE', url)).status, 200);
});

test('job matching compares whole words, not letters inside other words', () => {
  const { skillFamilyMatch, hasWords } = require('../server/utils/recommender');
  for (const [a, b] of [['git', 'digital marketing'], ['java', 'javascript']]) {
    assert.ok(skillFamilyMatch(a, b) < 0.7 && skillFamilyMatch(b, a) < 0.7, `${a} and ${b}`);
  }
  for (const [a, b] of [['git', 'git'], ['sql', 'mysql'], ['mysql', 'sql'], ['react', 'react native'], ['rest api', 'rest apis'], ['cpp', 'cpp']]) {
    assert.ok(skillFamilyMatch(a, b) >= 0.8 && skillFamilyMatch(b, a) >= 0.8, `${a} and ${b}`);
  }
  assert.ok(hasWords('used git, docker', 'git') && hasWords('c++ and java', 'c++') && !hasWords('digital skills', 'git'));
});
