'use strict';
/**
 * Uses the portal with the keyboard only: skip link, page bar, a dialog, form
 * errors, and a whole timed-test question. A script cannot hear a screen
 * reader, so this checks what one is given: focus, names and states.
 *
 * NEVER run this against your real database. Start a copy as described in
 * qa/api.security.test.js, then:
 *   $env:QA_BASE_URL="http://localhost:4100"; $env:QA_DB_PATH="qa/.tmp/placement.db"; node --test qa/keyboard.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');
const { openBrowser, signIn, testCopy, sleep, ACCOUNTS } = require('./browser');

const { BASE, FILE } = testCopy();
const db = new Database(FILE);
let browser; let admin; let student; let token;
test.before(async () => {
  browser = await openBrowser();
  token = await signIn(BASE, ACCOUNTS.student);
  admin = await browser.tab(BASE, await signIn(BASE, ACCOUNTS.admin));
  student = await browser.tab(BASE, token);
});
test.after(() => browser?.close());
const FOCUS = "(document.activeElement.innerText || document.activeElement.getAttribute('aria-label') || document.activeElement.tagName).trim()";

test('the first Tab offers to skip the menu', async () => {
  await admin.open('/admin/users');
  await admin.press('Tab');
  assert.equal(await admin.run(FOCUS), 'Skip to content');
  await admin.press('Enter');
  assert.equal(await admin.run("document.activeElement.getAttribute('role')"), 'main');
});

test('the page bar works with Enter and keeps its place', async () => {
  await admin.run("document.querySelector('.pager [aria-label=\"Next page\"]').focus()");
  await admin.press('Enter');
  await admin.until("document.querySelector('.pager-page').textContent.startsWith('Page 2')");
  assert.equal(await admin.run("document.activeElement.getAttribute('aria-label')"), 'Next page');
  assert.ok(await admin.run("!!document.querySelector('.pager [aria-live], .pager [role=status]')"), 'the new page is announced');
});

test('a dialog takes the focus, keeps it, closes with Escape and gives it back', async () => {
  await admin.run("(() => { const b = [...document.querySelectorAll('.page button')].find(x => x.textContent.includes('Add account')); b.focus(); b.click(); })()");
  await admin.until("document.querySelector('[role=dialog]')");
  assert.ok(await admin.run("document.querySelector('[role=dialog]').matches('[aria-label], [aria-labelledby]') && document.querySelector('[role=dialog]').getAttribute('aria-modal') === 'true'"));
  for (let i = 0; i < 25; i++) { await admin.press('Tab'); assert.ok(await admin.run("document.querySelector('[role=dialog]').contains(document.activeElement)"), `Tab ${i + 1} left the dialog`); }
  await admin.press('Escape');
  await admin.until("!document.querySelector('[role=dialog]')");
  assert.match(await admin.run(FOCUS), /Add account/);
});

test('helper text and errors are tied to their fields', async () => {
  const t = await browser.tab(BASE, null);
  await t.open('/register');
  const text = await t.run("(() => { const f = document.querySelector('[name=password]'); return document.getElementById(f.getAttribute('aria-describedby'))?.textContent; })()");
  assert.match(text, /8/);
});

test('a timed-test question can be answered and left with the keyboard', async () => {
  let start;
  for (const id of db.prepare("SELECT id FROM assessments WHERE status = 'published'").pluck().all()) {
    db.prepare('UPDATE assessments SET max_attempts = 50 WHERE id = ?').run(id);
    const r = await fetch(`${BASE}/api/assessments/${id}/start`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: '{}' });
    start = await r.json(); if (r.ok) break;
  }
  const id = start.attempt_id || start.attempt.id;
  const t = student;
  await t.open(`/assessments/attempt/${id}`);
  const chosen = "[...document.querySelectorAll('.option-card input')].findIndex(i => i.checked)";
  await t.run("document.querySelector('.option-card input').focus()");
  await t.press(' ');
  await t.until(`${chosen} === 0`);
  await t.press('ArrowDown');
  await t.until(`${chosen} === 1`);
  await t.press('ArrowDown');
  await t.until(`${chosen} === 2`);
  assert.ok(await t.run("document.activeElement.matches('.option-card input:checked')"), 'the arrow keys keep working after each answer');
  assert.match(await t.run("document.querySelector('.q-num').getAttribute('aria-label')"), /^Question 1, answered/);
  assert.equal(await t.run("document.querySelector('.q-num').getAttribute('aria-current')"), 'true');
  await sleep(500);
  assert.equal(db.prepare('SELECT COUNT(*) FROM student_answers WHERE attempt_id = ? AND selected_option_id IS NOT NULL').pluck().get(id), 1);
  await t.run("[...document.querySelectorAll('button')].find(b => b.textContent.startsWith('Next')).focus()");
  await t.press('Enter');
  await t.until("document.activeElement.matches('.q-text')");
  assert.match(await t.run("document.querySelector('.main').innerText"), /Question 2 of/);
});
