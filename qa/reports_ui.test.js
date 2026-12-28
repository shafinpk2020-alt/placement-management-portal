'use strict';
/**
 * The Analytics page in a real browser: filters, the interview funnel, the year
 * comparison and the report dialog, for an admin and an officer.
 *
 * NEVER run this against your real database. Start a copy as described in
 * qa/api.security.test.js, then:
 *   $env:QA_BASE_URL="http://localhost:4100"; $env:QA_DB_PATH="qa/.tmp/placement.db"; node --test qa/reports_ui.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');
const { openBrowser, signIn, testCopy, sleep, ACCOUNTS } = require('./browser');

const { BASE, FILE } = testCopy();
const db = new Database(FILE);
let browser;
const HELP = `
  window.__card = (t) => [...document.querySelectorAll('.card h3')].find(h => h.textContent === t)?.closest('.card');
  window.__press = (t) => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === t)?.click();
  window.__pick = (n, v) => { const s = document.querySelector('.filter-bar [name=' + n + ']'); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); };
  window.__files = [];
  if (!window.__real) { window.__real = window.fetch; window.fetch = async (...a) => { const r = await window.__real(...a); if (String(a[0]).includes('/reports/')) { const b = await r.clone().arrayBuffer(); window.__files.push([String(a[0]), r.status, b.byteLength]); } return r; }; }
  1`;
const settle = async (t) => { for (let i = 0; i < 40; i += 1) { await sleep(150); if (!await t.run("!!document.querySelector('.busy')")) return; } };
test.before(async () => { browser = await openBrowser(); });
test.after(() => browser?.close());

test('admin: funnel, filters and downloads', async () => {
  const t = await browser.tab(BASE, await signIn(BASE, ACCOUNTS.admin));
  await t.size(1360, 900); await t.open('/admin/analytics'); await t.run(HELP);
  assert.match(await t.run("__card('Interview conversion').textContent"), /Interview attended\s*Not recorded/);
  assert.match(await t.run("__card('Year comparison').textContent"), /Registered students/);
  // Every step of the funnel explains itself on focus.
  assert.equal(await t.run("[...__card('Interview conversion').querySelectorAll('.funnel-row')].every(r => r.tabIndex === 0 && r.getAttribute('aria-label'))"), true);

  const company = db.prepare("SELECT c.id, c.name FROM companies c JOIN drives d ON d.company_id = c.id JOIN applications a ON a.drive_id = d.id GROUP BY c.id ORDER BY COUNT(*) DESC").get();
  await t.run(`__pick('company', '${company.id}')`); await settle(t);
  const jobs = await t.run("[...document.querySelector('.filter-bar [name=job]').options].slice(1).map(o => o.textContent)");
  assert.ok(jobs.length && jobs.every(j => j.endsWith(company.name)), 'jobs follow the company');
  await t.run("__pick('job', document.querySelector('.filter-bar [name=job]').options[1].value)"); await settle(t);
  assert.match(await t.run('location.hash'), /job=\d+/);
  await t.run("__pick('academic_year', '2026-27')"); await settle(t);
  await t.run("__pick('from', '2026-08-01')"); await settle(t);
  assert.equal(await t.run("document.querySelector('.filter-bar [name=academic_year]').value"), '', 'dates replace the academic year');
  await t.run("__pick('to', '2026-07-01')"); await settle(t);
  assert.equal(await t.run("document.querySelector('.filter-bar [name=to]').value"), '', 'an impossible range is put back');
  assert.match(await t.run("document.getElementById('toasts').textContent"), /after the/);

  await t.run("__press('PDF and Excel reports')"); await sleep(300);
  assert.equal(await t.run("document.querySelector('.modal [name=company]').value"), String(company.id), 'the dialog starts with the filters of the page');
  await t.run("document.querySelector('.modal [value=students]').click()");
  assert.match(await t.run("document.querySelector('.modal').textContent"), /names students/);
  for (const [button, format] of [['PDF', 'pdf'], ['Excel', 'xlsx']]) {
    await t.run(`__press('${button}')`);
    for (let i = 0; i < 40 && await t.run(`!__files.some(f => f[0].includes('.${format}'))`); i += 1) await sleep(150);
    const [url, status, size] = await t.run(`__files.find(f => f[0].includes('.${format}'))`);
    assert.equal(status, 200); assert.ok(size > 1500); assert.match(url, new RegExp(`students\\.${format}\\?.*company=${company.id}`));
    await sleep(300);
  }
  await t.open('/admin/analytics?company=99999'); await sleep(300);
  assert.ok(await t.run("!!document.querySelector('.kpis')"), 'an out-of-date address still shows the page');
  assert.deepEqual(t.errors, []);
});

test('officer: the button appears only once the permission is granted', async () => {
  const id = db.prepare("SELECT id FROM users WHERE email = 'cao@meskc.ac.in'").pluck().get();
  const has = "[...document.querySelectorAll('button')].some(b => b.textContent === 'Placement reports')";
  const a = await browser.tab(BASE, await signIn(BASE, ACCOUNTS.officer)); await a.open('/'); await sleep(400);
  assert.equal(await a.run(has), false);
  db.prepare("INSERT OR REPLACE INTO officer_permissions (officer_id, permission_key, granted) VALUES (?, 'view_placement_reports', 1)").run(id);
  const b = await browser.tab(BASE, await signIn(BASE, ACCOUNTS.officer)); await b.open('/'); await sleep(400); await b.run(HELP);
  assert.equal(await b.run(has), true);
  await b.run("__press('Placement reports')"); await sleep(300); await b.run("__press('PDF')");
  for (let i = 0; i < 40 && await b.run('!__files.length'); i += 1) await sleep(150);
  assert.equal(await b.run('__files[0][1]'), 200);
  assert.deepEqual([...a.errors, ...b.errors], []);
});
