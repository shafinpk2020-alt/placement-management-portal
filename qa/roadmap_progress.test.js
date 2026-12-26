'use strict';
// Following a career roadmap: start, tick phases, stop, and the links on each phase.
// Run against a server using a copy made by make-test-copy.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const BASE = process.env.QA_BASE_URL;
if (!BASE || !process.env.QA_DB_PATH) throw new Error('Set QA_BASE_URL and QA_DB_PATH to a test copy.');
if (/:4000\b/.test(BASE) || /[\\/]data[\\/]placement\.db$/.test(process.env.QA_DB_PATH)) throw new Error('This suite edits the database. Use a copy on another port.');
const db = new (require('better-sqlite3'))(process.env.QA_DB_PATH);

async function call(token, method, path, body) {
  const r = await fetch(BASE + '/api' + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body && JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
}
const login = async (email) => (await call(null, 'POST', '/auth/login', { email, password: 'meskc@2026' })).body.token;
let me, other, officer, rm;
const mine = async (t = me) => (await call(t, 'GET', '/career/roadmaps')).body.roadmaps.find(r => r.id === rm.id);
const url = () => `/career/roadmaps/${rm.id}/progress`;

test('setup', async () => {
  [me, other, officer] = [await login('student15@meskc.ac.in'), await login('student2@meskc.ac.in'), await login('cao@meskc.ac.in')];
  db.exec('DELETE FROM roadmap_progress');
  rm = (await call(me, 'GET', '/career/roadmaps')).body.roadmaps.find(r => r.steps.length === 4);
  assert.equal(rm.progress, null);
});

test('a phase cannot be ticked before the roadmap is started', async () => {
  assert.equal((await call(me, 'PUT', url(), { phase: 0, done: true })).status, 409);
});

test('start, tick, untick and finish; only this student sees it', async () => {
  const s = await call(me, 'POST', url());
  assert.deepEqual([s.status, s.body.progress.done, s.body.progress.total], [200, [], 4]);
  assert.deepEqual((await call(me, 'PUT', url(), { phase: 2, title: rm.steps[2].title, done: true })).body.progress.done, [2]);
  await call(me, 'POST', url()); // starting again keeps the ticks
  assert.deepEqual((await mine()).progress.done, [2]);
  assert.deepEqual((await call(me, 'GET', '/career/dashboard')).body.roadmaps.find(r => r.id === rm.id).progress.done, [2]);
  assert.equal((await mine(other)).progress, null);
  assert.deepEqual((await call(me, 'PUT', url(), { phase: 2, done: false })).body.progress.done, []);
  let last;
  for (const phase of [0, 1, 2, 3]) last = await call(me, 'PUT', url(), { phase, done: true });
  assert.equal(last.body.progress.finished, true);
});

test('ticks stay on the right phase when staff reorder or add phases', async () => {
  await call(me, 'PUT', url(), { phase: 3, done: false });
  const steps = [{ phase: 'New', title: 'Extra phase', description: '', skills: [] }, ...[...rm.steps].reverse().map(({ links, ...s }) => s)];
  assert.equal((await call(officer, 'PUT', `/career/roadmaps/${rm.id}`, { steps })).status, 200);
  const now = await mine();
  assert.deepEqual(now.progress.done.map(i => now.steps[i].title).sort(), rm.steps.slice(0, 3).map(s => s.title).sort());
  assert.equal((await call(me, 'PUT', url(), { phase: 0, title: rm.steps[0].title, done: true })).status, 409); // the page was out of date
});

test('bad requests are refused', async () => {
  for (const body of [{}, { phase: 99, done: true }, { phase: -1, done: true }, { phase: '0', done: true }, { phase: 0, done: 'yes' }, { phase: 0.5, done: true }]) {
    assert.equal((await call(me, 'PUT', url(), body)).status, 400, JSON.stringify(body));
  }
  assert.equal((await call(officer, 'POST', url())).status, 403);
  assert.equal((await call(null, 'POST', url())).status, 401);
  assert.equal((await call(me, 'POST', '/career/roadmaps/999999/progress')).status, 404);
  db.prepare("UPDATE career_roadmaps SET status = 'draft' WHERE id = ?").run(rm.id);
  assert.equal((await call(me, 'POST', url())).status, 404);
  db.prepare("UPDATE career_roadmaps SET status = 'published' WHERE id = ?").run(rm.id);
});

test('stop following clears it', async () => {
  assert.equal((await call(me, 'DELETE', url())).status, 200);
  assert.equal((await mine()).progress, null);
});

test('every phase link opens something real, and staff do not get them', async () => {
  const { roadmaps } = (await call(me, 'GET', '/career/roadmaps')).body;
  const hrefs = new Set(roadmaps.flatMap(r => r.steps.flatMap(s => s.links.map(l => l.href))));
  assert.ok(hrefs.size >= 6);
  for (const h of hrefs) {
    const path = h.slice(1).replace('/coding/problems/', '/coding/questions/');
    assert.equal((await call(me, 'GET', path)).status, 200, h);
  }
  const python = roadmaps.find(r => r.role_track === 'Python Developer').steps[0].links.map(l => l.title).join();
  assert.match(python, /Introduction to Python/);
  assert.equal((await call(officer, 'GET', '/career/roadmaps')).body.roadmaps[0].steps.at(-1).links, undefined);
});
