'use strict';
/**
 * Hovers and clicks every figure card (.kpi) of every role with a real mouse in
 * a headless browser. Each card must highlight its icon, lead to a page or a
 * section, and cause no failed API call or script error.
 *
 * NEVER run this against your real database. Make a copy and start a server on
 * it as described in qa/devops.test.js (run qa/events.test.js first for event data), then:
 *   $env:QA_BASE_URL="http://localhost:4100"; $env:QA_DB_PATH="qa/.tmp/placement.db"; node qa/cards.test.js
 * QA_ROLE=student,admin limits the roles, QA_PART=1/3 takes a third of the pages (give each part its own server:
 * the API allows 300 requests a minute per user). QA_WIDTH=390 checks a phone. Needs Google Chrome or Edge.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const Database = require('better-sqlite3');

const BASE = (process.env.QA_BASE_URL || '').replace(/\/$/, '');
const DB_FILE = process.env.QA_DB_PATH ? path.resolve(process.env.QA_DB_PATH) : '';
if (!BASE || !DB_FILE || /:4000\b/.test(BASE) || /[\\/]data[\\/]placement\.db$/.test(DB_FILE)) {
  console.error('Set QA_BASE_URL and QA_DB_PATH to a test copy, never the real portal.'); process.exit(1);
}
const [PART, PARTS] = (process.env.QA_PART || '1/1').split('/').map(Number);
const WIDTH = Number(process.env.QA_WIDTH || 1366);
const db = new Database(DB_FILE, { readonly: true });
const one = (sql, ...p) => db.prepare(sql).pluck().get(...p);
const stu = one("SELECT id FROM users WHERE email = 'student1@meskc.ac.in'");
const course = one("SELECT id FROM courses WHERE code = 'PY101'");
const event = one("SELECT id FROM events WHERE status = 'completed'");
const own = one('SELECT id FROM events WHERE company_id IS NOT NULL');
const staff = ['/cms/academy', `/cms/academy/courses/${course}?tab=learners`, '/cms/academy/assessments', '/cms/academy/certificates?tab=issued', '/cms/academy/reports', `/cms/academy/reports?course_id=${course}`,
  '/cms/soft-skills', `/cms/soft-skills/students/${stu}`, '/events', '/events/analytics', '/events/certificates', event && `/events/manage/${event}`];
const ROLES = {
  student: ['student1@meskc.ac.in', ['/', '/academy', '/academy/certificates', '/events', '/events/activities', '/soft-skills', '/soft-skills/interview', '/soft-skills/challenges', '/soft-skills/progress']],
  recruiter: ['hr@prodevinfo.com', ['/', '/events', '/events/analytics', own && `/events/manage/${own}`]],
  officer: ['cao@meskc.ac.in', ['/', ...staff]],
  admin: ['placement@meskc.ac.in', ['/', '/admin/ai', '/admin/analytics', '/officer/dashboard', ...staff]]
};
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function openTab(port) {
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let n = 0; const wait = new Map(); const errors = [];
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) { const w = wait.get(m.id); wait.delete(m.id); return m.error ? w.no(new Error(m.error.message)) : w.ok(m.result); }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description?.split('\n')[0] || m.params.exceptionDetails.text);
    if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) errors.push(`${m.params.response.status} ${m.params.response.url.replace(BASE, '')}`);
  };
  const send = (method, params = {}) => new Promise((ok, no) => { wait.set(++n, { ok, no }); ws.send(JSON.stringify({ id: n, method, params })); });
  const run = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
  for (const d of ['Page', 'Runtime', 'Network']) await send(`${d}.enable`);
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: 900, deviceScaleFactor: 1, mobile: false });
  return { send, run, errors };
}
const READY = `new Promise(ok => { let last = '', same = 0, n = 0; const t = setInterval(() => { const a = document.getElementById('app'); const now = a ? a.innerHTML.length + ':' + document.querySelectorAll('.skel, .loading, .spinner').length : ''; same = now === last && document.querySelector('#app .page') && now.length > 5 && !/:[1-9]/.test(now) ? same + 1 : 0; last = now; if (same >= 5 || ++n > 120) { clearInterval(t); ok(); } }, 50); })`;

(async () => {
  const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(fs.existsSync);
  if (!exe) throw new Error('Google Chrome or Edge is needed.');
  const chrome = spawn(exe, ['--headless=new', '--disable-gpu', '--remote-debugging-port=0', '--no-first-run', `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), 'cards-'))}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  let cards = 0; const bad = [];
  try {
    const port = await new Promise((ok, no) => { let s = ''; chrome.stderr.on('data', d => { s += d; const m = s.match(/127\.0\.0\.1:(\d+)/); if (m) ok(m[1]); }); setTimeout(() => no(new Error('The browser did not start.')), 15000); });
    const only = process.env.QA_ROLE?.split(',');
    const tab = await openTab(port);
    for (const [role, [email, pages]] of Object.entries(ROLES).filter(([r]) => !only || only.includes(r))) {
      const { token } = await (await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'meskc@2026' }) })).json();
      if (!token) throw new Error(`Could not sign in as ${email}`);
      await tab.send('Page.navigate', { url: `${BASE}/favicon.svg` }); await sleep(300);
      await tab.run(`localStorage.setItem('meskc.token', ${JSON.stringify(token)})`);
      await tab.send('Page.navigate', { url: `${BASE}/#/profile` });
      await sleep(400); await tab.run(READY);
      const visit = async (page) => {
        await tab.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2 });
        await tab.run(`document.querySelectorAll('.kpi-target').forEach(t => t.classList.remove('kpi-target')); if (location.hash !== ${JSON.stringify('#' + page)}) location.hash = ${JSON.stringify(page)}; 1`);
        await sleep(120); await tab.run(READY);
      };
      for (const page of pages.filter(Boolean).filter((_, i) => i % PARTS === PART - 1)) {
        tab.errors.length = 0;
        await visit(page);
        let n = 0; // on a busy computer a page can take a moment to begin drawing
        for (let t = 0; t < 4 && !n; t++) { if (t) { await sleep(400); await tab.run(READY); } n = await tab.run("document.querySelectorAll('.kpi').length"); }
        console.log(`${role} ${page}: ${n} cards`);
        const fail = (label, why) => { bad.push(`${role} ${page} [${label}] ${why}`); };
        if (!n) {
          // An officer without the permission is refused; a student without certificates has no figures.
          if (role !== 'officer' && page !== '/academy/certificates') fail('-', 'no cards on this page');
          continue;
        }
        for (const e of tab.errors) fail('page', e);
        for (let i = 0; i < n; i++) {
          if (i) await visit(page);
          tab.errors.length = 0; cards++;
          const c = await tab.run(`(() => { const k = document.querySelectorAll('.kpi')[${i}]; k.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = k.getBoundingClientRect(); return { label: k.querySelector('.k').textContent, tag: k.tagName, x: r.x + r.width / 2, y: r.y + r.height / 2, idle: getComputedStyle(k.querySelector('.kpi-ico')).backgroundColor, hash: location.hash, href: k.getAttribute('href') }; })()`);
          if (c.tag === 'DIV') { fail(c.label, 'is not clickable'); continue; }
          await tab.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: c.x, y: c.y });
          await sleep(450);
          const lit = await tab.run(`(() => { const k = document.querySelectorAll('.kpi')[${i}]; const s = getComputedStyle(k.querySelector('.kpi-ico')); return [s.backgroundColor, s.color, getComputedStyle(k).cursor].join('|'); })()`);
          if (!/^rgb\(8, 102, 255\)\|rgb\(255, 255, 255\)\|pointer$/.test(lit)) fail(c.label, `icon not highlighted: ${c.idle} -> ${lit}`);
          for (const type of ['mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, x: c.x, y: c.y, button: 'left', clickCount: 1 });
          await sleep(350); await tab.run(READY);
          const after = await tab.run(`(() => { const t = document.querySelector('.kpi-target'); const r = t?.getBoundingClientRect(); return { hash: location.hash, title: document.querySelector('.page h1')?.innerText || document.querySelector('h1, h2')?.innerText || '', target: t ? (t.querySelector('h2, h3')?.textContent || t.id || t.className) : null, seen: r ? r.top < innerHeight - 40 && r.bottom > 60 : false }; })()`);
          if (process.env.QA_SHOW) console.log(`   ${c.label} -> ${after.hash !== c.hash ? `${after.hash} "${after.title}"` : `section "${after.target}"`}`);
          if (after.hash === c.hash && !after.target) fail(c.label, 'click did nothing');
          if (after.target && !after.seen) fail(c.label, `section "${after.target}" is off screen`);
          if (after.hash !== c.hash && (/not found|went wrong|could not|no access|not available/i.test(after.title) || !after.title)) fail(c.label, `opened a failed page: ${after.title}`);
          for (const e of tab.errors) fail(c.label, e);
          await sleep(200); // stays under the API's per-user request limit
        }
      }
    }
  } finally { chrome.kill(); }
  console.log(`\n${cards} cards pressed, ${bad.length} problem${bad.length === 1 ? '' : 's'}`);
  bad.forEach(b => console.log(`  ${b}`));
  process.exitCode = bad.length ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
