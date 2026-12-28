'use strict';
/**
 * The page bar under the long lists, used with a real browser in every role:
 * page sizes, all four buttons, sorting, filters kept while paging, ticked rows.
 *
 * NEVER run this against your real database: it adds accounts. Start a copy as
 * described in qa/api.security.test.js, then:
 *   $env:QA_BASE_URL="http://localhost:4100"; $env:QA_DB_PATH="qa/.tmp/placement.db"; node --test qa/paging_ui.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');
const { openBrowser, signIn, testCopy, ACCOUNTS } = require('./browser');

const { BASE, FILE } = testCopy();
const db = new Database(FILE);
let browser;
const tabs = {};

test.before(async () => {
  const u = db.prepare("INSERT OR IGNORE INTO users (email, password_hash, role, name) VALUES (?, 'x', 'student', ?)");
  const s = db.prepare("INSERT OR IGNORE INTO students (user_id, roll_no, department) SELECT id, ?, 'Physics' FROM users WHERE email = ?");
  db.transaction(() => { for (let i = 0; i < 60; i++) { u.run(`uipage${i}@example.test`, `Uipage Person ${String(i).padStart(2, '0')}`); s.run(`UP${i}`, `uipage${i}@example.test`); } })();
  browser = await openBrowser();
  await Promise.all(Object.entries(ACCOUNTS).map(async ([role, email]) => { tabs[role] = await browser.tab(BASE, await signIn(BASE, email)); }));
});
test.after(() => { browser?.close(); db.prepare("DELETE FROM users WHERE email LIKE 'uipage%'").run(); });

/* The state of the first page bar on the page, and of the list above it. */
const STATE = `(() => { const p = document.querySelector('.pager:not(.hidden)'); if (!p) return null; const host = p.previousElementSibling;
  return { range: p.querySelector('.pager-range').textContent, page: p.querySelector('.pager-page').textContent, size: p.querySelector('select').value, busy: !!document.querySelector('.is-busy'),
    first: (host.querySelector('tbody tr:not(.off-page)') || host.querySelector('.card') || host).innerText.slice(0, 80), rows: host.querySelectorAll('tbody tr:not(.off-page)').length,
    off: [...p.querySelectorAll('button')].map(b => b.getAttribute('aria-disabled') === 'true') }; })()`;
const press = (label) => `document.querySelector('.pager:not(.hidden) [aria-label="${label}"]').click()`;
const pick = (sel, value) => `(() => { const s = document.querySelector(${JSON.stringify(sel)}); s.value = ${JSON.stringify(value)}; s.dispatchEvent(new Event(s.type === 'search' ? 'input' : 'change', { bubbles: true })); })()`;

test('accounts: sizes, every button, sorting and filters work together', async () => {
  const t = tabs.admin;
  await t.open('/admin/users');
  let s = await t.run(STATE);
  assert.match(s.range, /^1–25 of \d+$/);
  assert.equal(s.size, '25'); assert.equal(s.rows, 25);
  assert.deepEqual(s.off, [true, true, false, false]);
  await t.run(pick('.pager:not(.hidden) select', '10'));
  await t.until(`(${STATE})?.range.startsWith('1–10 of')`);
  assert.equal((await t.run(STATE)).rows, 10);

  await t.run(pick('.filters select[name=role]', 'student'));
  await t.run(pick('.filters input[type=search]', 'Uipage'));
  await t.until(`(${STATE})?.range === '1–10 of 60'`);
  await t.run(press('Next page'));
  await t.until(`(${STATE})?.range === '11–20 of 60'`);
  s = await t.run(STATE);
  assert.equal(s.page, 'Page 2 of 6');
  assert.equal(await t.run("document.querySelector('.filters input[type=search]').value + '|' + document.querySelector('.filters select[name=role]').value"), 'Uipage|student', 'filters stay as they were');
  assert.match(s.first, /Uipage/);

  await t.run("[...document.querySelectorAll('th button')].find(b => b.textContent.trim() === 'Name').click()");
  await t.until(`(${STATE})?.first.includes('Uipage Person 00')`);
  assert.equal(await t.run("document.querySelector('th[aria-sort]').getAttribute('aria-sort')"), 'ascending');
  await t.run(press('Last page'));
  await t.until(`(${STATE})?.range === '51–60 of 60'`);
  s = await t.run(STATE);
  assert.match(s.first, /Uipage Person 50/, 'the order holds across pages');
  assert.deepEqual(s.off, [false, false, true, true]);
  await t.run("[...document.querySelectorAll('th button')].find(b => b.textContent.trim() === 'Name').click()");
  await t.until(`(${STATE})?.first.includes('Uipage Person 59')`);
  assert.match((await t.run(STATE)).range, /^1–10/, 'a new order starts at page 1');

  await t.run(press('Next page')); await t.until(`(${STATE})?.page.startsWith('Page 2')`);
  await t.run(press('Previous page')); await t.until(`(${STATE})?.page.startsWith('Page 1')`);
  await t.run(press('Previous page'));                       // at the start: nothing happens
  assert.match((await t.run(STATE)).page, /^Page 1/);
  await t.run(press('Next page')); await t.until(`(${STATE})?.page.startsWith('Page 2')`);
  await t.run(pick('.filters select[name=role]', ''));
  await t.until(`(${STATE})?.page.startsWith('Page 1')`);   // a new filter starts at page 1
  await t.run(pick('.filters input[type=search]', 'nobody has this name'));
  await t.until("document.querySelector('.page .empty')");
  assert.equal(await t.run(STATE), null, 'no page bar under an empty list');
});

test('the page size is remembered on the next list', async () => {
  await tabs.admin.open('/admin/career-assessment');
  const s = await tabs.admin.run(STATE);
  if (s) assert.equal(s.size, '10');
});

test('a slow answer to an old search never replaces a newer one', async () => {
  const t = tabs.admin;
  await t.open('/admin/users');
  await t.run(`(() => { const real = window.fetch; window.fetch = async (u, o) => { const r = await real(u, o); if (String(u).includes('role=recruiter')) await new Promise(x => setTimeout(x, 900)); return r; }; })()`);
  await t.run(pick('.filters select[name=role]', 'recruiter'));
  await t.run(pick('.filters select[name=role]', 'officer'));
  await t.run('new Promise(r => setTimeout(r, 1300))');
  const roles = await t.run("[...new Set([...document.querySelectorAll('tbody tr td:nth-child(2)')].map(c => c.innerText.trim()))].join()");
  assert.equal(roles, 'Officer');
});

const LISTS = [
  ['admin', '/admin/drives?status=all'], ['admin', '/cms/visibility'], ['admin', '/helpdesk-manage'], ['admin', '/cms/questions'], ['admin', '/events/manage'], ['admin', '/events/certificates'], ['admin', '/drives'],
  ['student', '/drives'], ['student', '/applications'], ['student', '/events/browse'], ['officer', '/recruiter/talent'], ['officer', '/cms/reports'],
  ['recruiter', '/recruiter/applicants'], ['recruiter', '/recruiter/talent'], ['recruiter', '/recruiter/talent?tab=projects'], ['recruiter', '/recruiter/talent?tab=coding'], ['recruiter', '/events/manage'],
  ['admin', '/admin/recommendations'], ['admin', '/admin/recommendations?tab=history'], ['admin', '/cms/mock-interviews?tab=reports'], ['admin', '/cms/mock-interviews?tab=questions'], ['admin', '/cms/academy/enrollments'],
  ['admin', '/cms/academy/evaluation?status=all'], ['admin', '/cms/academy/evaluation?tab=projects&status=all'], ['admin', '/cms/academy/certificates?status=all'], ['admin', '/cms/academy/certificates?tab=issued'], ['recruiter', '/recruiter/matches']
];
for (const role of Object.keys(ACCOUNTS)) {
  test(`${role}: every list page loads, and pages where it is long`, async () => {
    const t = tabs[role];
    for (const [, page] of LISTS.filter(l => l[0] === role)) {
      t.errors.length = 0;
      await t.open(page);
      await t.run("localStorage.setItem('meskc.pageSize', '10')");
      await t.open(page);
      const text = await t.run("document.querySelector('.main .page').innerText");
      assert.doesNotMatch(text, page === "/cms/questions" ? /undefined|\[object|Failed to fetch/ : /undefined|\[object|NaN|Failed to fetch/, page);
      assert.equal(await t.run("document.querySelectorAll('.load-failed, .notice-error').length"), 0, `${page}: ${text.slice(0, 200)}`);
      const s = await t.run(STATE);
      console.log(`  ${role} ${page}: ${s ? `${s.range}, ${s.page}` : 'one page'}`);
      if (s && /^1–10 of/.test(s.range) && !/ of 1$/.test(s.page)) {
        await t.run(press('Next page'));
        await t.until(`(${STATE})?.page.startsWith('Page 2')`);
        await t.ready();
        const next = await t.run(STATE);
        assert.match(next.range, /^11–/, page);
        assert.notEqual(next.first, s.first, `${page}: page 2 shows other rows`);
      }
      assert.deepEqual(t.errors, [], page);
    }
  });
}

test('candidates: "select all" takes this page only, and says what is elsewhere', async () => {
  const t = tabs.recruiter;
  await t.open('/recruiter/applicants');
  const s = await t.run(STATE);
  assert.ok(s, 'the recruiter has more than ten applications');
  await t.run("document.querySelector('thead input').click()");
  assert.equal(await t.run("document.querySelector('strong[role=status]').textContent"), '10 selected');
  await t.run(press('Next page'));
  await t.until(`(${STATE})?.page.startsWith('Page 2')`);
  await t.ready();
  assert.equal(await t.run("document.querySelector('strong[role=status]').textContent"), '10 selected, 10 not on this page');
  assert.equal(await t.run("document.querySelectorAll('tbody input:checked').length"), 0);
  await t.run(press('Previous page'));
  await t.until(`(${STATE})?.page.startsWith('Page 1')`);
  await t.ready();
  assert.equal(await t.run("document.querySelectorAll('tbody input:checked').length"), 10, 'the ticks are still there');
});
