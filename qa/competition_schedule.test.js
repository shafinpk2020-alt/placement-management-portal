'use strict';
/**
 * Automatic opening and closing of coding competitions.
 * NEVER run this against your real database: see qa/competitions.test.js for
 * how to make a copy and which settings to use.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const BASE = (process.env.QA_BASE_URL || '').replace(/\/$/, '');
const DB_FILE = process.env.QA_DB_PATH ? path.resolve(process.env.QA_DB_PATH) : '';
if (!BASE || !DB_FILE) { test('settings', () => assert.fail('Set QA_BASE_URL and QA_DB_PATH.')); return; }
if (/:4000\b/.test(BASE) || /[\\/]data[\\/]placement\.db$/.test(DB_FILE)) {
  test('refuse the real server', () => assert.fail('This suite edits the database. Use a copy on another port.'));
  return;
}
process.env.DB_PATH = DB_FILE;
const db = require('../server/db');

const pad = (n) => String(n).padStart(2, '0');
/** Local time in the format of the staff form, this many minutes from now. */
const at = (min, seconds = false) => {
  const d = new Date(Date.now() + min * 60000);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}${seconds ? `:${pad(d.getSeconds())}` : ''}`;
};
const tokens = {};
async function call(who, method, url, body) {
  if (!tokens[who]) {
    const r = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: `${who}@meskc.ac.in`, password: 'meskc@2026' }) });
    tokens[who] = (await r.json()).token;
  }
  const r = await fetch(`${BASE}/api${url}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens[who]}` }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => null) };
}
const secret = db.prepare("SELECT id FROM coding_questions WHERE title = 'Edit Distance'").get().id;
let n = 0;
const create = async (status, start_at, end_at) => {
  const r = await call('cao', 'POST', '/coding/competitions', { title: `Schedule ${++n}`, status, start_at, end_at, duration_minutes: 60, question_ids: [secret] });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body.id;
};
const set = (id, f) => db.prepare(`UPDATE coding_competitions SET ${Object.keys(f).map(k => `${k} = ?`).join(', ')} WHERE id = ?`).run(...Object.values(f), id);
const raw = (id) => db.prepare('SELECT status FROM coding_competitions WHERE id = ?').get(id).status;
const seen = async (id) => (await call('student30', 'GET', `/coding/competitions/${id}`)).body.competition?.status;
const submit = (id) => call('student30', 'POST', `/coding/questions/${secret}/submit`, { language: 'python', source_code: 'print(1)', competition_id: id });

test('a contest opens at its start, unlocks its problems, and refuses code after its end', async () => {
  const id = await create('upcoming', at(60), at(120));
  assert.equal(await seen(id), 'upcoming');
  assert.equal((await submit(id)).status, 403);
  set(id, { start_at: at(-1) });
  // Submitting is the first request after the start time: it must work.
  assert.equal((await submit(id)).status, 201);
  assert.equal(raw(id), 'live');
  assert.equal((await call('student30', 'GET', `/coding/competitions/${id}`)).body.questions.length, 1);
  set(id, { end_at: at(0, true) });
  assert.equal((await submit(id)).status, 400);
  assert.equal(raw(id), 'ended');
  assert.equal((await call('student30', 'POST', `/coding/competitions/${id}/join`, {})).status, 400);
});

test('drafts, finished contests, published results and empty or odd times are left alone', async () => {
  const past = { start_at: at(-120), end_at: at(-60) };
  const draft = await create('draft', null, null); set(draft, past);
  const done = await create('upcoming', null, null); set(done, { ...past, status: 'results_published', results_published: 1 });
  const ended = await create('ended', at(-60), at(60));
  const noTimes = await create('upcoming', null, null);
  const openLive = await create('live', at(-60), null);
  const odd = await create('upcoming', null, null); set(odd, { start_at: 'soon', end_at: 'later' });
  const missed = await create('upcoming', null, null); set(missed, past);
  await call('student30', 'GET', '/coding/competitions');
  assert.deepEqual([draft, done, ended, noTimes, openLive, odd, missed].map(raw),
    ['draft', 'results_published', 'ended', 'upcoming', 'live', 'upcoming', 'ended']);
});

test('staff can open early and end early, and are told when the times cannot work', async () => {
  const id = await create('upcoming', at(60), at(120));
  const put = (body) => call('cao', 'PUT', `/coding/competitions/${id}`, body);
  assert.equal((await put({ status: 'live' })).status, 200);
  assert.equal(await seen(id), 'live');
  assert.equal((await put({ status: 'ended' })).status, 200);
  assert.equal(await seen(id), 'ended');
  const late = await put({ status: 'live', start_at: at(-60), end_at: at(-5) });
  assert.equal(late.status, 400); assert.match(late.body.error, /already passed/);
  const wrong = await put({ start_at: at(90), end_at: at(30) });
  assert.equal(wrong.status, 400); assert.match(wrong.body.error, /after the start/);
  assert.equal((await put({ status: 'live', start_at: at(-60), end_at: at(30) })).status, 200, 'reopening with a later end works');
  assert.equal(await seen(id), 'live');
});

test('the timer opens a contest with nobody using the portal', async () => {
  const id = await create('upcoming', at(60), at(120));
  set(id, { start_at: at(-1) });
  for (let i = 0; i < 65 && raw(id) !== 'live'; i++) await new Promise(r => setTimeout(r, 1000));
  assert.equal(raw(id), 'live');
});

test('the old CodeSprint is closed and the added contests keep the right status', () => {
  const s = Object.fromEntries(db.prepare('SELECT title, status FROM coding_competitions').all().map(r => [r.title, r.status]));
  assert.equal(s['MESKC Campus CodeSprint 2026'], 'ended');
  assert.equal(s['Beginner Code Sprint'], 'live');
  assert.equal(s['Strings and Logic Cup'], 'upcoming');
});
