'use strict';
/**
 * Loses the network, the server, or single answers in a real browser, and checks
 * what the portal says and does: the notice, Retry, loading again by itself,
 * typed text kept, no save reported that did not happen, no request sent twice.
 *
 * NEVER run this against your real database: it saves things. Start a copy as
 * described in qa/api.security.test.js, then:
 *   $env:QA_BASE_URL="http://localhost:4100"; $env:QA_DB_PATH="qa/.tmp/placement.db"; node --test qa/offline.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');
const { openBrowser, signIn, testCopy, sleep, ACCOUNTS } = require('./browser');

const { BASE, FILE } = testCopy();
const db = new Database(FILE);
let browser;
const tokens = {};

/* A tab whose /api requests can be failed, delayed or answered by the test. */
async function tabFor(role) {
  const t = await browser.tab(BASE, tokens[role]);
  t.seen = [];
  t.mode = null;       // (method, path) => null to let it through, 'drop', 'hang', or { status, type, body }
  t.on('Fetch.requestPaused', async ({ requestId, request }) => {
    const path = request.url.replace(BASE, '');
    t.seen.push(`${request.method} ${path}`);
    const act = t.mode?.(request.method, path);
    try {
      if (!act) await t.send('Fetch.continueRequest', { requestId });
      else if (act === 'drop') await t.send('Fetch.failRequest', { requestId, errorReason: 'ConnectionRefused' });
      else if (act.wait) { await sleep(act.wait); await t.send('Fetch.continueRequest', { requestId }); }
      else if (act.status) await t.send('Fetch.fulfillRequest', { requestId, responseCode: act.status, responseHeaders: [{ name: 'Content-Type', value: act.type || 'application/json' }], body: Buffer.from(act.body || '').toString('base64') });
    } catch (_) { /* the page moved on */ }
  });
  await t.send('Fetch.enable', { patterns: [{ urlPattern: '*/api/*' }] });
  t.offline = (offline) => t.send('Network.emulateNetworkConditions', { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  return t;
}
const BAR = "(() => { const b = document.querySelector('.conn-bar'); return b && !b.classList.contains('hidden') ? b.innerText.replace(/\\s+/g, ' ') : ''; })()";
const TOASTS = "[...document.querySelectorAll('.toast')].map(t => t.innerText).join(' | ')";
const RAW = /Failed to fetch|NetworkError|Load failed|AbortError|undefined/;
const allDown = () => 'drop';

test.before(async () => {
  for (const [role, email] of Object.entries(ACCOUNTS)) tokens[role] = await signIn(BASE, email);
  browser = await openBrowser();
});
test.after(() => browser?.close());

test('no network: a notice, plain words, and the page loads by itself afterwards', async () => {
  const t = await tabFor('admin');
  await t.open('/');
  await t.offline(true);
  await t.until(`${BAR}.includes('You are offline')`);
  assert.equal(await t.run("document.querySelector('.conn-bar [role=status]') !== null"), true, 'announced to screen readers');
  await t.run("location.hash = '#/admin/announcements'");
  await t.until("document.querySelector('.load-failed')");
  const text = await t.run("document.querySelector('.main .page').innerText");
  assert.match(text, /offline/i); assert.match(text, /Try again/); assert.doesNotMatch(text, RAW);
  await t.offline(false);
  await t.until("[...document.querySelectorAll('.main h1')].some(h => h.innerText === 'Post announcements')");
  await t.until(`${BAR}.includes('Back online')`);
  await t.until(`${BAR} === ''`, 7000);
});

test('a list that did not load comes back with its filters', async () => {
  const t = await tabFor('admin');
  await t.open('/admin/users');
  await t.offline(true);
  await t.run("(() => { const s = document.querySelector('.filters select[name=role]'); s.value = 'recruiter'; s.dispatchEvent(new Event('change', { bubbles: true })); })()");
  await t.until("document.querySelector('.load-failed')");
  await t.offline(false);
  await t.until("document.querySelectorAll('tbody tr').length > 0");
  const roles = await t.run("[...new Set([...document.querySelectorAll('tbody tr td:nth-child(2)')].map(c => c.innerText.split(/\\s/)[0]))].join()");
  assert.equal(roles, 'Recruiter');
});

test('server down: Retry checks once per press, says when it fails, and recovers', async () => {
  const t = await tabFor('admin');
  await t.open('/admin/announcements');
  t.mode = allDown;
  await t.run("location.hash = '#/admin/users'");
  await t.until(`${BAR}.includes('not answering')`);
  assert.doesNotMatch(await t.run('document.body.innerText'), RAW);
  t.mode = (m, p) => (p === '/api/health' ? { wait: 500 } : 'drop');
  t.seen.length = 0;
  const retry = "[...document.querySelectorAll('.conn-bar button')].find(b => /Retry|Checking/.test(b.textContent))";
  await t.run(`${retry}.click(); ${retry}.click(); ${retry}.click()`);
  await t.until(`${retry}.textContent.includes('Checking…') && ${retry}.classList.contains('is-loading')`, 450);
  await t.until(`${BAR}.includes('Back online')`);
  assert.equal(t.seen.filter(s => s.endsWith('/api/health')).length, 1, 'three presses, one request');
  t.mode = allDown;
  await t.run("location.hash = '#/admin/announcements'");
  await t.until(`${BAR}.includes('not answering')`);
  await t.run(`${retry}.click()`);
  await t.until(`${BAR}.includes('Still no answer')`);
  t.mode = null;
  await t.until("[...document.querySelectorAll('.main h1')].some(h => h.innerText === 'Post announcements')", 15000);
});

test('saving with no connection: not reported as saved, and the words stay', async () => {
  const t = await tabFor('admin');
  await t.open('/admin/announcements');
  const before = db.prepare('SELECT COUNT(*) FROM announcements').pluck().get();
  await t.run("(() => { for (const [n, v] of [['title', 'Offline test notice'], ['body', 'Typed before the line dropped']]) { const f = document.querySelector(`[name=${n}]`); f.value = v; f.dispatchEvent(new Event('input', { bubbles: true })); } document.querySelector('[name=notify_students]').checked = false; })()");
  await t.offline(true);
  await t.until(`${BAR}.includes('offline')`);
  const post = "[...document.querySelectorAll('.main button')].find(b => b.textContent.trim() === 'Post announcement')";
  await t.run(`${post}.click()`);
  await t.until(`${TOASTS}.includes('not saved')`);
  assert.doesNotMatch(await t.run(TOASTS), /posted/i);
  assert.equal(db.prepare('SELECT COUNT(*) FROM announcements').pluck().get(), before);
  await t.offline(false);
  await t.until(`${BAR}.includes('Back online')`);
  await sleep(600);
  assert.equal(await t.run("document.querySelector('[name=title]').value + '|' + document.querySelector('[name=body]').value"), 'Offline test notice|Typed before the line dropped');
  assert.equal(db.prepare('SELECT COUNT(*) FROM announcements').pluck().get(), before, 'never sent behind the reader\'s back');
  t.seen.length = 0;
  await t.run(`${post}.click(); ${post}.click()`);
  await t.until(`${TOASTS}.includes('Announcement posted')`);
  assert.equal(t.seen.filter(s => s === 'POST /api/announcements').length, 1, 'a double click posts once');
  assert.equal(db.prepare('SELECT COUNT(*) FROM announcements').pluck().get(), before + 1);
});

test('timeouts, server faults and refusals each say what happened', async () => {
  const t = await tabFor('student');
  await t.open('/notifications');
  const ask = (call) => t.run(`import('/js/api.js').then(({ api }) => ${call}).then(() => 'worked', e => e.kind + ': ' + e.message)`);
  t.mode = (m, p) => (p.includes('/meta') ? { wait: 1500 } : null);
  assert.match(await ask("api.get('/meta', { limit: 300 })"), /^timeout: .*too long/);
  t.mode = (m, p) => (p.includes('/meta') ? { status: 500, body: '{"error":"The server could not do this."}' } : null);
  assert.equal(await ask("api.get('/meta')"), 'server: The server could not do this.');
  t.mode = (m, p) => (p.includes('/meta') ? { status: 502, type: 'text/html', body: '<h1>Bad gateway</h1>' } : null);
  t.seen.length = 0;
  assert.match(await ask("api.get('/meta')"), /^server: The portal had a problem/);
  assert.equal(t.seen.filter(s => s.includes('/meta')).length, 2, 'loading is tried once more');
  t.mode = (m, p) => (p.includes('/meta') ? { status: 429, type: 'text/plain', body: 'Too many requests, please try again later.' } : null);
  assert.match(await ask("api.get('/meta')"), /^busy: .*Wait a minute/);
  t.mode = null;
  assert.match(await ask("api.get('/no-such-thing')"), /^refused: /);
  t.mode = (m) => (m === 'PUT' ? 'drop' : null);
  t.seen.length = 0;
  assert.match(await ask("api.put('/students/me', {})"), /^network: .*may not have been saved/);
  assert.equal(t.seen.filter(s => s.startsWith('PUT')).length, 1, 'saving is never repeated by itself');
  t.mode = null;
  t.seen.length = 0;
  await ask("Promise.all([api.get('/announcements'), api.get('/announcements'), api.get('/announcements')])");
  assert.equal(t.seen.filter(s => s === 'GET /api/announcements').length, 1, 'the same question is asked once');
});

test('opened with the server down: still signed in, and it starts when the server is back', async () => {
  const t = await tabFor('student');
  t.mode = allDown;
  await t.open('/applications');
  await t.until("document.querySelector('.boot-failed')");
  assert.ok(await t.run("localStorage.getItem('meskc.token')"), 'the sign-in is kept');
  assert.doesNotMatch(await t.run('document.body.innerText'), RAW);
  t.mode = null;
  await t.until("[...document.querySelectorAll('.main h1')].some(h => h.innerText === 'My applications')", 15000);
  // A refused session, on the other hand, does sign out.
  t.mode = (m, p) => (p === '/api/auth/me' ? { status: 401, body: '{"error":"Session ended."}' } : null);
  await t.open('/applications');
  await t.until("!localStorage.getItem('meskc.token')");
});

test('a timed test keeps answers chosen while offline, and hands in when time is up', async () => {
  const student = db.prepare("SELECT id FROM users WHERE email = 'student1@meskc.ac.in'").pluck().get();
  const a = db.prepare("SELECT id FROM assessments WHERE status = 'published' AND is_available = 1 AND (start_at IS NULL OR start_at <= datetime('now')) AND (end_at IS NULL OR end_at >= datetime('now')) ORDER BY id").all();
  let start;
  for (const { id } of a) {
    db.prepare('UPDATE assessments SET max_attempts = 50 WHERE id = ?').run(id);
    const r = await fetch(`${BASE}/api/assessments/${id}/start`, { method: 'POST', headers: { Authorization: `Bearer ${tokens.student}`, 'Content-Type': 'application/json' }, body: '{}' });
    start = await r.json();
    if (r.ok) break;
  }
  const id = start.attempt_id || start.attempt?.id;
  assert.ok(id, JSON.stringify(start).slice(0, 200));
  const t = await tabFor('student');
  await t.open(`/assessments/attempt/${id}`);
  await t.until("document.querySelector('.option-card')");
  t.mode = allDown;
  await t.run("document.querySelectorAll('.option-card')[1].click()");
  await t.until("document.querySelector('.main').innerText.includes('not saved yet')");
  const saved = db.prepare('SELECT COUNT(*) FROM student_answers WHERE attempt_id = ? AND selected_option_id IS NOT NULL');
  const before = saved.pluck().get(id);
  t.mode = null;
  await t.until(`${BAR}.includes('Back online')`, 15000);
  for (let i = 0; i < 40 && saved.pluck().get(id) <= before; i++) await sleep(100);
  assert.equal(saved.pluck().get(id), before + 1, 'the answer was sent again');

  db.prepare("UPDATE assessment_attempts SET expires_at = strftime('%Y-%m-%d %H:%M:%S', 'now', '+3 seconds') WHERE id = ? AND student_id = ?").run(id, student);
  await t.open(`/assessments/attempt/${id}`);
  await t.until("document.querySelector('.option-card')", 2500);
  t.mode = allDown;
  await t.until("document.querySelector('.main').innerText.includes('Not submitted yet')");
  t.mode = null;
  await t.until("location.hash.startsWith('#/assessments/results/')", 15000);
  assert.notEqual(db.prepare('SELECT status FROM assessment_attempts WHERE id = ?').pluck().get(id), 'in_progress');
});
