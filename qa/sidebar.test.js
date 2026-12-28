'use strict';
/**
 * Side menu: every module opens and closes, every page in it opens and is the one
 * marked, on a computer, a tablet (icons only, panel beside the icon) and a phone.
 *
 * NEVER run this against your real database. Make a copy and start a server on it
 * as described in qa/devops.test.js, then:
 *   $env:QA_BASE_URL="http://localhost:4100"; $env:QA_DB_PATH="qa/.tmp/placement.db"; node qa/sidebar.test.js
 * QA_ROLE=student,admin limits the roles, QA_PART=1/2 takes half of the pages (give each run its own server: the
 * API allows 300 requests a minute per user). QA_SHOTS=folder saves pictures. Needs Google Chrome or Edge.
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
const db = new Database(DB_FILE, { readonly: true });
const one = (sql) => db.prepare(sql).pluck().get();
const event = one("SELECT id FROM events WHERE status = 'published'");
const course = one("SELECT id FROM courses WHERE code = 'PY101'");
const ssCourse = one('SELECT id FROM ss_courses');
const problem = one('SELECT id FROM coding_questions');
const test = one("SELECT id FROM assessments WHERE status = 'published'");
const category = one('SELECT category_id FROM assessments ORDER BY id LIMIT 1');
const student = one("SELECT id FROM users WHERE email = 'student1@meskc.ac.in'");

/* Pages that are not in the menu, and the entry each must mark. */
const staffInner = { [`/cms/academy/courses/${course}`]: 'Courses and content', [`/cms/soft-skills/courses/${ssCourse}`]: 'Soft skills courses', [`/cms/soft-skills/students/${student}`]: 'Student progress', '/cms/career': 'Career resources', '/cms/coding': 'Coding questions', '/cms/soft-skills': 'Skills analytics', '/cms/career?tab=links&new=1': 'Learning links', [`/coding/problems/${problem}`]: 'Coding questions', '/coding/competitions': 'Coding competitions', '/events/new': 'All events', [`/events/manage/${event}`]: 'All events' };
const ROLES = {
  student: ['student1@meskc.ac.in', { '/events/browse': 'Events Center', [`/events/${event}`]: 'Events Center', [`/academy/courses/${course}`]: 'Browse courses', [`/soft-skills/academy/${ssCourse}`]: 'Soft skills courses', [`/coding/problems/${problem}`]: 'Practice problems', [`/assessments/${test}`]: 'All assessments', [`/assessments?category_id=${category}`]: 'All assessments', '/mock-interviews/history': 'AI mock interview', '/projects/new': 'Project showcase', '/recommendations?tab=history': 'Smart matches', '/career/roadmaps?show=match': 'Career roadmaps' }],
  recruiter: ['hr@prodevinfo.com', { '/recruiter/drives': 'My drives', '/recruiter/applicants': 'My drives', '/events/new': 'Our events', [`/recruiter/talent/${student}`]: 'Student talent' }],
  officer: ['cao@meskc.ac.in', staffInner],
  admin: ['placement@meskc.ac.in', { ...staffInner, '/recruiter/talent?tab=coding': 'Talent explorer', '/events/categories': 'Events Center' }]
};
const LIMITED = process.env.QA_LIMITED === '1';   // an officer with few permissions: only the menu itself is checked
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
  // Windows may have animations switched off, which would hide the movement checked here.
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  return { send, run, errors };
}
const READY = `new Promise(ok => { let last = '', same = 0, n = 0; const t = setInterval(() => { const p = document.querySelector('#app .page'); const now = p ? p.innerHTML.length + ':' + p.querySelectorAll('.skel, .loading, .spinner').length : ''; same = now && now === last && now.endsWith(':0') ? same + 1 : 0; last = now; if (same >= 2 || ++n > 100) { clearInterval(t); ok(n <= 100); } }, 60); })`;
/** What the menu shows now. */
const MENU = `(() => { const side = document.getElementById('sidebar'); const lit = [...side.querySelectorAll('.nav a.active')]; const a = lit[0]; const sub = a?.closest('.nav-sub'); const nav = side.querySelector('.nav').getBoundingClientRect(); const r = a?.getBoundingClientRect();
  return { lit: lit.length, label: a?.querySelector('.label').textContent, href: a?.getAttribute('href'), current: a?.getAttribute('aria-current'), inside: !!sub, open: sub ? sub.classList.contains('open') && !sub.inert && sub.previousElementSibling.getAttribute('aria-expanded') : null, seen: !!r && r.height > 0 && r.top >= nav.top - 1 && r.bottom <= nav.bottom + 1, title: document.querySelector('.page h1')?.innerText || '', notice: document.querySelector('.page > .notice-error')?.innerText || '' }; })()`;

(async () => {
  const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(fs.existsSync);
  if (!exe) throw new Error('Google Chrome or Edge is needed.');
  const chrome = spawn(exe, ['--headless=new', '--disable-gpu', '--remote-debugging-port=0', '--no-first-run', `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), 'menu-'))}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  let checks = 0; const bad = [];
  try {
    const port = await new Promise((ok, no) => { let s = ''; chrome.stderr.on('data', d => { s += d; const m = s.match(/127\.0\.0\.1:(\d+)/); if (m) ok(m[1]); }); setTimeout(() => no(new Error('The browser did not start.')), 15000); });
    const only = process.env.QA_ROLE?.split(',');
    const tab = await openTab(port);
    const size = (width, height, mobile = false) => tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    const shot = async (name) => { if (process.env.QA_SHOTS) fs.writeFileSync(path.join(process.env.QA_SHOTS, `${name}.png`), Buffer.from((await tab.send('Page.captureScreenshot')).data, 'base64')); };
    const key = async (k, code) => { for (const type of ['keyDown', 'keyUp']) await tab.send('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: code, ...(k === 'Enter' && type === 'keyDown' ? { text: '\r' } : {}) }); };
    /** Presses the middle of a part of the page with a real mouse; false when something covers it. */
    const press = async (find) => {
      const p = await tab.run(`(() => { const n = ${find}; if (!n) return null; n.scrollIntoView({ block: 'nearest', behavior: 'instant' }); const r = n.getBoundingClientRect(); const x = r.x + r.width / 2, y = r.y + r.height / 2; return { x, y, top: n.contains(document.elementFromPoint(x, y)) }; })()`);
      if (!p || !p.top) return false;
      await tab.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y });
      for (const type of ['mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 1 });
      return true;
    };
    for (const [role, [email, inner]] of Object.entries(ROLES).filter(([r]) => !only || only.includes(r))) {
      const say = (where, ok, why) => { checks++; if (!ok) bad.push(`${role} [${where}] ${why}`); };
      const { token } = await (await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'meskc@2026' }) })).json();
      if (!token) throw new Error(`Could not sign in as ${email}`);
      await size(1366, 800);
      await tab.send('Page.navigate', { url: `${BASE}/favicon.svg` }); await sleep(300);
      await tab.run(`localStorage.setItem('meskc.token', ${JSON.stringify(token)})`);
      await tab.send('Page.navigate', { url: `${BASE}/#/notifications` });
      await sleep(500); await tab.run(READY); await sleep(900);
      const goTo = async (page) => { await tab.run(`location.hash = ${JSON.stringify(page)}; 1`); await sleep(100); await tab.run(READY); };

      const menu = await tab.run(`[...document.querySelectorAll('#sidebar .nav a')].map(a => ({ href: a.getAttribute('href'), label: a.querySelector('.label').textContent, fold: a.closest('.nav-sub')?.id || null }))`);
      const folds = await tab.run(`[...document.querySelectorAll('.nav-head')].map(h => ({ id: h.getAttribute('aria-controls'), label: h.innerText.trim() }))`);
      if (process.env.QA_SHOW || LIMITED) for (const f of folds) console.log(`${role} ${f.label}: ${menu.filter(m => m.fold === f.id).map(m => m.label).join(', ')}`);
      for (const k of ['href', 'label']) { const all = menu.map(m => m[k]); say('menu', new Set(all).size === all.length, `the same ${k} twice: ${all.filter((v, i) => all.indexOf(v) !== i)}`); }
      say('menu', folds.length > 0, 'no modules');

      /* 1. Each module opens on a press, and closes on the next. */
      const head = (f) => `document.querySelector('[aria-controls="${f.id}"]')`;
      const state = (f) => tab.run(`(() => { const h = ${head(f)}, l = document.getElementById('${f.id}'); const n = h.closest('.nav'); return { exp: h.getAttribute('aria-expanded'), h: Math.round(l.getBoundingClientRect().height), inert: l.inert, turn: getComputedStyle(h.querySelector('.nav-chev')).rotate, wide: n.scrollWidth > n.clientWidth }; })()`);
      if (PART === 1) {
        for (const f of folds) {
          let s = await state(f); say(f.label, s.exp === 'false' && s.h === 0 && s.inert, `not closed at first ${JSON.stringify(s)}`);
          say(f.label, await press(head(f)), 'the heading cannot be pressed'); await sleep(90);
          const mid = (await state(f)).h; await sleep(600);
          s = await state(f); say(f.label, s.exp === 'true' && s.h > 30 && !s.inert && s.turn === '180deg' && !s.wide, `did not open ${JSON.stringify(s)}`);
          say(f.label, mid > 0 && mid < s.h, `opened without moving (${mid} of ${s.h}px)`);
          say(f.label, await tab.run(`location.hash`) === '#/notifications', 'the press left the page');
          await press(head(f)); await sleep(350);
          s = await state(f); say(f.label, s.exp === 'false' && s.h === 0 && s.inert, `did not close ${JSON.stringify(s)}`);
        }
        // Keyboard: Enter opens, Tab goes to the first page.
        await tab.run(`${head(folds[0])}.focus(); 1`); await key('Enter', 13); await sleep(300); await key('Tab', 9);
        say(folds[0].label, await tab.run(`!!document.activeElement.closest('#${folds[0].id}')`), 'Enter then Tab does not reach the first page');
        // Everything open: the last entry can still be reached, nothing sticks out.
        for (const f of folds.slice(1)) await tab.run(`${head(f)}.click(); 1`);
        await sleep(400);
        await shot(`${role}-all-open`);
        const last = await tab.run(`(() => { const n = document.querySelector('.nav'); n.scrollTop = 1e6; const r = [...n.querySelectorAll('a')].pop().getBoundingClientRect(), b = n.getBoundingClientRect(); return { ok: r.bottom <= b.bottom + 1 && r.top >= b.top, scrolls: n.scrollHeight > n.clientHeight, wide: n.scrollWidth > n.clientWidth }; })()`);
        say('scroll', last.ok && last.scrolls && !last.wide, `with every module open ${JSON.stringify(last)}`);
        for (const f of folds) await tab.run(`${head(f)}.click(); 1`);
        await sleep(300);
      }

      /* 2. Every page in the menu, by mouse. */
      const failed = /not found|does not exist|went wrong|could not|no access|not available/i;
      for (const m of LIMITED ? menu : menu.filter((_, i) => i % PARTS === PART - 1)) {
        tab.errors.length = 0;
        const link = `[...document.querySelectorAll('#sidebar .nav a')].find(a => a.getAttribute('href') === ${JSON.stringify(m.href)})`;
        if (m.fold && !await tab.run(`document.getElementById('${m.fold}').classList.contains('open')`)) { await press(`document.querySelector('[aria-controls="${m.fold}"]')`); await sleep(300); }
        let hit = false; // the list may still be moving on a busy computer
        for (let t = 0; t < 5 && !(hit = await press(link)); t++) await sleep(300);
        if (!hit) { say(m.label, false, 'cannot be pressed'); await goTo(m.href); }
        await sleep(120); await tab.run(READY);
        let s = await tab.run(`({ ...${MENU}, hash: location.hash })`);
        if (!s.title) { await sleep(500); await tab.run(READY); s = await tab.run(`({ ...${MENU}, hash: location.hash })`); }
        say(m.label, s.hash === m.href, `went to ${s.hash}, not ${m.href}`);
        say(m.label, s.lit === 1 && s.href === m.href && s.current === 'page', `marks ${s.lit} entries, first "${s.label}"`);
        say(m.label, !m.fold || s.open === 'true', 'its module is closed');
        say(m.label, s.seen, 'the marked entry is out of sight');
        say(m.label, s.title && !failed.test(s.title) && !s.notice, `page "${s.title}" ${s.notice}`);
        for (const e of tab.errors) say(m.label, false, e);
        if (process.env.QA_SHOW) console.log(`   ${m.label} -> ${s.hash} "${s.title}"`);
        await sleep(150);
      }

      /* 3. Pages reached from elsewhere open their module, even one closed by hand. */
      if (!LIMITED && PART === PARTS) for (const [page, label] of Object.entries(inner)) {
        tab.errors.length = 0;
        await goTo('/notifications'); await goTo(page);
        const s = await tab.run(MENU);
        say(page, s.lit === 1 && s.label === label && (!s.inside || s.open === 'true') && s.seen, `should mark "${label}": ${JSON.stringify(s)}`);
        for (const e of tab.errors) say(page, false, e);
      }

      /* Tabs and filters inside a page move the mark in the menu too. */
      const TABS = { student: [['/recommendations', 1, 'Skill gap analysis'], ['/recommendations?tab=skills', 0, 'Smart matches']], admin: [['/cms/career', 3, 'Career roadmaps'], ['/cms/coding', 2, 'Student submissions'], ['/cms/soft-skills', 4, 'Soft skills courses']] };
      if (PART === PARTS) for (const [page, n, label] of TABS[role] || []) {
        await goTo(page); await press(`document.querySelectorAll('.page .subnav > *')[${n}]`); await sleep(200); await tab.run(READY);
        const s = await tab.run(`({ ...${MENU}, tab: document.querySelectorAll('.page .subnav > *')[${n}].className })`);
        say(`${page} tab ${n}`, s.label === label && /active/.test(s.tab), `should mark "${label}": ${JSON.stringify(s)}`);
      }
      if (role === 'student' && PART === PARTS) {
        const shown = async (page) => { await goTo(page); return tab.run(`[...document.querySelectorAll('.page article h3 a')].map(a => a.getAttribute('href'))`); };
        const all = await shown('/assessments'); const kinds = [];
        for (const g of ['aptitude', 'technical', 'programming']) { const l = await shown(`/assessments?group=${g}`); say(g, l.length > 0, 'no tests of this kind'); kinds.push(...l); }
        say('kinds', all.length > 0 && all.length === kinds.length && new Set(kinds).size === all.length, `${all.length} tests, but ${kinds.length} in the three kinds`);
        await goTo('/assessments'); await tab.run(`(() => { const c = document.querySelector('select[name=category_id]'); c.value = 'programming'; c.dispatchEvent(new Event('change', { bubbles: true })); })()`); await sleep(200); await tab.run(READY);
        const s = await tab.run(MENU); say('filter', s.label === 'Programming assessments', `marks "${s.label}"`);
      }

      if (PART === 1) {
        const f = folds.at(-1); const kids = menu.filter(m => m.fold === f.id); const kid = kids[1] || kids[0];
        /* 4. Closed by hand on its own page: stays closed until another of its pages opens. */
        await goTo(kid.href); await press(head(f)); await sleep(350);
        say(f.label, (await state(f)).h === 0 && await tab.run(`${head(f)}.classList.contains('holds-active')`), 'closed by hand, its heading does not show that the page is inside');
        await shot(`${role}-closed-active`);
        if (kids[2]) { await goTo(kids[2].href); say(f.label, (await state(f)).exp === 'true', 'did not open again for another of its pages'); }
        await shot(`${role}-desktop`);

        /* 5. Tablet: a panel beside the icon. */
        await size(900, 700); await sleep(200); await goTo('/notifications');
        say('tablet', await tab.run(`document.documentElement.classList.contains('menu-slim')`), 'the menu is not slim');
        for (const g of folds) {
          say(`tablet ${g.label}`, await press(head(g)), 'icon cannot be pressed'); await sleep(250);
          const p = await tab.run(`(() => { const n = document.querySelector('.nav-fly'); if (!n) return null; const r = n.getBoundingClientRect(); return { n: n.querySelectorAll('a').length, in: r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth, top: n.contains(document.elementFromPoint(r.x + r.width / 2, r.y + 20)), focus: n.contains(document.activeElement), many: document.querySelectorAll('.nav-fly').length }; })()`);
          say(`tablet ${g.label}`, p && p.n === menu.filter(m => m.fold === g.id).length && p.in && p.top && p.focus && p.many === 1, `panel ${JSON.stringify(p)}`);
        }
        await shot(`${role}-tablet`);
        await key('Escape', 27);
        say('tablet', await tab.run(`!document.querySelector('.nav-fly') && document.activeElement.classList.contains('nav-head')`), 'Escape does not close the panel and return');
        await press(head(f)); await sleep(200); await press(`[...document.querySelectorAll('.nav-fly a')].find(a => a.getAttribute('href') === ${JSON.stringify(kid.href)})`); await sleep(120); await tab.run(READY);
        say('tablet', await tab.run('location.hash') === kid.href && await tab.run(`!document.querySelector('.nav-fly')`), 'a page in the panel does not open');
        await press(`document.querySelector('.hamburger')`); await sleep(350);
        say('tablet', (await state(f)).exp === 'true' && (await state(f)).h > 30, 'the full menu does not show the open module');
        await key('Escape', 27);

        /* 6. Phone: the menu slides in and works the same. */
        await size(390, 760, true); await sleep(250); await goTo('/notifications');
        await press(`document.querySelector('.tabbar button')`); await sleep(400);
        say('phone', await press(head(f)), 'the heading cannot be pressed'); await sleep(700);
        const h = await tab.run(`Math.min(${head(f)}.offsetHeight, document.querySelector('#${f.id} a').offsetHeight)`);
        say('phone', h >= 44, `targets are ${h}px high`);
        await shot(`${role}-phone`);
        say('phone', await press(`document.querySelector('#${f.id} a[href="${kid.href}"]')`), 'a page cannot be pressed'); await sleep(200); await tab.run(READY);
        say('phone', await tab.run('location.hash') === kid.href && await tab.run(`!document.body.classList.contains('menu-open')`), 'the page did not open, or the menu stayed');
        say('phone', await tab.run('document.documentElement.scrollWidth <= innerWidth'), 'the page scrolls sideways');
      }
    }
  } finally { chrome.kill(); }
  console.log(`${process.env.QA_ROLE || 'all roles'} ${process.env.QA_PART || ''}: ${checks} checks, ${bad.length} problem${bad.length === 1 ? '' : 's'}`);
  bad.forEach(b => console.log(`  ${b}`));
  process.exitCode = bad.length ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
