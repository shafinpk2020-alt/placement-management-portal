'use strict';
/**
 * Opens every page for every role at seven screen sizes, and its pop-up forms on
 * a phone, and lists layout problems: page wider than the screen, content cut
 * off or outside the screen, small tap targets, small text, and fields that make
 * an iPhone zoom. Needs Google Chrome or Edge.
 *
 * NEVER run this against your real database: it presses buttons. Make a copy
 * and start a server on it as described in qa/devops.test.js, then:
 *   $env:QA_BASE_URL="http://localhost:4100"; $env:QA_DB_PATH="qa/.tmp/placement.db"; node qa/responsive-audit.js
 * QA_ROLE=student,admin limits the roles, QA_PAGES=<pattern> the pages.
 * It stops after QA_SECONDS and lists what it did not reach; QA_REST=<QA_JSON file> continues there.
 * QA_SHOTS=<folder> saves pictures of those pages instead of measuring them; QA_DARK=1 in the dark theme.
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
const SHOTS = process.env.QA_SHOTS;
const ONLY = new RegExp(process.env.QA_PAGES || '.');
// QA_REST=<result file of an earlier run>: only the pages it had no time for.
const REST = process.env.QA_REST && new Set(JSON.parse(fs.readFileSync(process.env.QA_REST)).filter(f => /not-checked|audit-failed/.test(f.kind)).map(f => f.role + f.page));
// Blur and motion are slow to draw and do not change the layout, so measuring goes without them.
const PLAIN = "const c = document.createElement('style'); c.textContent = '*, *::before, *::after { animation: none !important; transition: none !important; box-shadow: none !important; -webkit-backdrop-filter: none !important; backdrop-filter: none !important; }'; (document.head || document.documentElement).append(c); 1";
const SIZES = [[320, 568], [390, 844], [844, 390], [768, 1024], [1024, 768], [1440, 900], [1920, 1080]];
const db = new Database(DB_FILE, { readonly: true });
const one = (sql, ...p) => { try { return db.prepare(sql).pluck().get(...p); } catch (e) { console.error('  no id:', e.message); return null; } };
const stu = one("SELECT id FROM users WHERE email = 'student1@meskc.ac.in'");
const rec = one("SELECT id FROM users WHERE email = 'hr@prodevinfo.com'");
const id = {
  drive: one('SELECT d.id FROM drives d JOIN companies c ON c.id = d.company_id WHERE c.owner_id = ? ORDER BY (SELECT COUNT(*) FROM applications a WHERE a.drive_id = d.id) DESC', rec),
  app: one('SELECT id FROM applications WHERE student_id = ? ORDER BY id LIMIT 1', stu),
  comp: one("SELECT id FROM coding_competitions WHERE status = 'live'"), problem: one("SELECT id FROM coding_questions WHERE status = 'published'"),
  project: one('SELECT id FROM student_projects WHERE student_id = ?', stu), test: one('SELECT id FROM assessments ORDER BY id'),
  course: one("SELECT id FROM courses WHERE code = 'PY101'"), lesson: one('SELECT id FROM course_lessons ORDER BY id'),
  event: one("SELECT id FROM events WHERE status = 'completed'"), session: one('SELECT id FROM event_sessions WHERE event_id = (SELECT id FROM events WHERE title = ?)', 'QA Two-day Workshop'), ownEvent: one('SELECT id FROM events WHERE company_id IS NOT NULL'), openEvent: one("SELECT id FROM events WHERE status = 'published' ORDER BY id"),
  soft: one('SELECT id FROM ss_courses ORDER BY id'), ticket: one('SELECT id FROM support_tickets ORDER BY id'),
  mock: one("SELECT id FROM mock_interviews WHERE status = 'completed' ORDER BY id"), result: one('SELECT id FROM assessment_results WHERE student_id = ? ORDER BY id', stu)
};
const staff = ['/cms/career', '/cms/assessments', `/cms/assessments/${id.test}`, '/cms/questions', '/cms/reports', `/cms/reports/${id.test}`, '/cms/coding', '/cms/projects', '/cms/visibility', '/cms/mock-interviews',
  '/admin/recommendations', '/cms/academy', '/cms/academy/courses', `/cms/academy/courses/${id.course}`, '/cms/academy/enrollments', '/cms/academy/assessments', '/cms/academy/evaluation', '/cms/academy/certificates', '/cms/academy/reports',
  '/cms/soft-skills', id.soft && `/cms/soft-skills/courses/${id.soft}`, `/cms/soft-skills/students/${stu}`, '/helpdesk-manage', id.ticket && `/helpdesk/${id.ticket}`];
// The Events Center has pages with content only after qa/events.test.js has run on the copy.
const runs = (e) => ['/events', '/events/manage', '/events/analytics', '/events/new', ...(e ? ['', '?tab=registrations', '?tab=attendance', '?tab=certificates', '?tab=materials', '?tab=messages', '?tab=feedback', '?tab=history', '/edit'].map(t => `/events/manage/${e}${t}`) : [])];
const PAGES = {
  public: ['/login', '/register', '/officer/login', '/about', '/help', '/faqs', '/contact', '/terms', '/privacy', '/cookies', '/accessibility', '/verify'],
  student1: ['/', '/drives', `/drives/${id.drive}`, '/recommendations', '/applications', id.app && `/applications/${id.app}`, '/profile', '/career', '/career/resume', '/career/resume-analysis', '/recommendations?tab=skills', '/career/resources', '/career/links', '/career/interviews', '/career/roadmaps',
    '/mock-interviews', '/mock-interviews/history', '/mock-interviews/roadmap', id.mock && `/mock-interviews/report/${id.mock}`, '/assessments', '/assessments/history', `/assessments/${id.test}`, id.result && `/assessments/results/${id.result}`],
  student2: ['/events', '/events/browse', '/events/c/workshops', id.openEvent && `/events/${id.openEvent}`, id.event && `/events/${id.event}`, '/events/registrations', '/events/activities', '/events/certificates', '/events/checkin',
    '/coding', `/coding/problems/${id.problem}`, '/coding/competitions', `/coding/competitions/${id.comp}`, '/coding/leaderboard', '/coding/history', '/projects', '/projects/new', id.project && `/projects/${id.project}`, '/announcements', '/notifications', '/helpdesk',
    '/academy', '/academy/courses', `/academy/courses/${id.course}`, id.lesson && `/academy/learn/${id.lesson}`, '/academy/my-learning', '/academy/assignments', '/academy/exams', '/academy/certificates',
    '/soft-skills', '/soft-skills/speaking', '/soft-skills/interview', '/soft-skills/discussion', '/soft-skills/public-speaking', '/soft-skills/evaluator', '/soft-skills/trainer', '/soft-skills/academy', id.soft && `/soft-skills/academy/${id.soft}`, '/soft-skills/challenges', '/soft-skills/roadmap', '/soft-skills/readiness', '/soft-skills/progress'],
  recruiter: ['/', '/recruiter/new', '/recruiter/drives', '/recruiter/applicants', `/recruiter/drives/${id.drive}`, `/recruiter/drives/${id.drive}/edit`, `/recruiter/drives/${id.drive}/applicants`, `/recruiter/drives/${id.drive}/matches`, '/recruiter/matches', '/recruiter/talent', '/recruiter/talent?tab=projects', '/recruiter/talent?tab=coding', `/recruiter/talent/${stu}`, id.project && `/recruiter/projects/${id.project}`, '/company', '/profile', '/coding/leaderboard', ...runs(id.ownEvent)],
  officer: ['/', ...staff, '/profile', '/events', '/events/certificates', id.event && `/events/manage/${id.event}?tab=certificates`],
  admin: ['/', '/admin/ai', '/admin/drives', '/drives', '/admin/users', '/admin/analytics', '/admin/announcements', '/admin/career-assessment', '/account', '/recruiter/talent', ...runs(id.event), '/events/approvals', '/events/categories', '/events/certificates', id.session && `/events/manage/${id.event}/screen/${id.session}`, ...staff]
};
// MESKC CONNECT: the same list as the accessibility check.
{ const all = require('./pages')(db); PAGES.student21 = all.student21; PAGES.admin.push(...all.admin.filter(p => /^\/connect/.test(p || ''))); }
const EMAIL = { student21: 'student21@meskc.ac.in', student1: 'student1@meskc.ac.in', student2: 'student1@meskc.ac.in', recruiter: 'hr@prodevinfo.com', officer: 'cao@meskc.ac.in', admin: 'placement@meskc.ac.in' };

/* Runs inside the page. */
function measure(phone) {
  const W = innerWidth, out = [];
  const box = document.querySelector('#modal-root .modal') || document.getElementById('app');
  const name = (e) => { const c = typeof e.className === 'string' ? e.className.trim().split(/\s+/).slice(0, 3).join('.') : ''; const t = (e.innerText || e.getAttribute('aria-label') || e.name || '').trim().replace(/\s+/g, ' ').slice(0, 32); return `${e.tagName.toLowerCase()}${c ? `.${c}` : ''}${t ? ` "${t}"` : ''}`; };
  const add = (kind, e, note = '') => out.push([kind, e ? name(e) : '', note]);
  const doc = document.documentElement;
  if (doc.scrollWidth > W + 1) add('page-wider', null, `${doc.scrollWidth} on ${W}`);
  const shown = (e, r, s) => r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && +s.opacity !== 0 && !e.closest('[inert], .sr-only, .visually-hidden');
  for (const e of box.querySelectorAll('*')) {
    if (e.closest('svg') && e.tagName !== 'svg') continue;
    const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    if (!shown(e, r, s)) continue;
    const side = e.closest('.sidebar');
    if (side) { const b = side.getBoundingClientRect(); if (b.right <= 0) continue; }
    // Inside a strip that scrolls sideways, sticking out is fine.
    let p = e.parentElement, scroller = null, clip = false;
    while (p && p !== document.body) { const o = getComputedStyle(p); if (/auto|scroll/.test(o.overflowX) && p.scrollWidth > p.clientWidth + 1) { scroller = p; break; } if (/hidden|clip/.test(o.overflowX)) clip = true; p = p.parentElement; }
    if (!scroller && !clip && (r.right > W + 1 || r.left < -1) && s.position !== 'fixed') add('outside', e, `${Math.round(r.left)}..${Math.round(r.right)}`);
    const leaf = [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim());
    if (leaf && /hidden|clip/.test(s.overflowX) && s.textOverflow !== 'ellipsis' && e.scrollWidth > e.clientWidth + 2) add('text-cut', e, `${e.scrollWidth} in ${e.clientWidth}`);
    if (leaf && phone && s.textOverflow === 'ellipsis' && s.whiteSpace === 'nowrap' && e.scrollWidth > e.clientWidth * 1.35 + 2 && !e.title) add('text-mostly-hidden', e, `${e.scrollWidth} in ${e.clientWidth}`);
    if (leaf && e.scrollWidth > e.clientWidth + 2 && s.overflowX === 'visible' && s.display !== 'inline' && !scroller) add('text-spills', e, `${e.scrollWidth} in ${e.clientWidth}`);
    if (leaf && parseFloat(s.fontSize) < 11) add('tiny-text', e, s.fontSize);
    if (phone && /^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) && !/checkbox|radio|range|file|button|submit|color/.test(e.type) && parseFloat(s.fontSize) < 16) add('ios-zoom', e, s.fontSize);
    if (phone && e.matches('button, a[href], select, summary, input:not([type=hidden]), [role=button]') && !e.disabled) {
      const inText = e.tagName === 'A' && s.display === 'inline' && e.parentElement.innerText.trim().length > e.innerText.trim().length + 3;
      const lab = /checkbox|radio/.test(e.type) ? e.closest('label') : null, b = lab ? lab.getBoundingClientRect() : r;
      if (!inText && (b.height < (e.type === 'checkbox' || e.type === 'radio' ? 24 : 30) || b.width < 24)) add('small-tap', e, `${Math.round(b.width)}x${Math.round(b.height)}`);
    }
    if (phone && leaf && r.width < 34 && r.height > 90 && e.innerText.trim().length > 8) add('squeezed', e, `${Math.round(r.width)}x${Math.round(r.height)}`);
    if (e === scroller || (/auto|scroll/.test(s.overflowX) && e.querySelector(':scope > table') && e.scrollWidth > e.clientWidth + 1 && phone)) add('table-scrolls', e, `${e.scrollWidth} in ${e.clientWidth}`);
  }
  // An ancestor that sticks out makes all its children stick out: keep the outermost.
  return out;
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function openTab(port) {
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let n = 0; const wait = new Map(), errors = [];
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) { const w = wait.get(m.id); wait.delete(m.id); if (!w) return; if (m.error) w.no(new Error(m.error.message)); else w.ok(m.result); }
    // "Leave this page?" and similar boxes would block the tab.
    else if (m.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {});
    else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description?.split('\n')[0] || m.params.exceptionDetails.text);
    else if (m.method === 'Network.responseReceived' && m.params.response.status === 429) errors.push('429 rate limit');
  };
  const send = (method, params = {}) => new Promise((ok, no) => { const at = ++n, late = setTimeout(() => { wait.delete(at); no(new Error(`no answer: ${method}`)); }, 12000); const end = (f) => (v) => { clearTimeout(late); f(v); }; wait.set(at, { ok: end(ok), no: end(no) }); ws.send(JSON.stringify({ id: n, method, params })); });
  const run = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  await send('Page.enable'); await send('Emulation.setFocusEmulationEnabled', { enabled: true }); await send('Runtime.enable'); await send('Network.enable');
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const size = async ([width, height]) => {
    const mobile = width < 1000;
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    await send('Emulation.setTouchEmulationEnabled', { enabled: mobile, maxTouchPoints: mobile ? 5 : 1 });
  };
  const shot = async (file) => fs.writeFileSync(file, Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 60, captureBeyondViewport: false })).data, 'base64'));
  return { send, run, size, shot, errors };
}

const READY = `new Promise(ok => { let last = '', same = 0, n = 0; const t = setInterval(() => { const now = document.getElementById('app').innerHTML.length + ':' + document.querySelectorAll('.skel, .loading, .spinner').length; same = now === last && !/:[1-9]/.test(now) && now.length > 4 && !document.querySelector('#app .auth-form .inner.center.muted') ? same + 1 : 0; last = now; if (same >= 4 || ++n > 100) { clearInterval(t); ok(n); } }, 50); })`;
// Tables turn into cards when their frame changes size, which needs two drawn frames.
const SETTLE = `new Promise(ok => { const t = setTimeout(ok, 250); let n = 0; const f = () => (++n > 2 ? (clearTimeout(t), ok()) : requestAnimationFrame(f)); requestAnimationFrame(f); })`;
const STOP_AT = Date.now() + 1000 * Number(process.env.QA_SECONDS || 300);
const PRESS = /^(\+ ?)?(new|add|edit|create|preview|upload|schedule|invite|import|enrol|assign|review|evaluate|apply|send|change|post)\b/i;

async function audit(port, role, pages, tokens, found) {
  const tab = await openTab(port);
  await tab.size(SIZES[1]);
  await tab.send('Page.navigate', { url: `${BASE}/favicon.svg` }); await sleep(250);
  if (tokens[role]) await tab.run(`localStorage.setItem('meskc.token', ${JSON.stringify(tokens[role])})`);
  if (process.env.QA_DARK) await tab.run("localStorage.setItem('meskc.theme', 'dark')");
  for (const page of pages.filter(Boolean)) {
    if (Date.now() > STOP_AT) { found.push({ role, page, size: '-', kind: 'not-checked', what: 'time ran out', more: '' }); continue; }
    const began = Date.now();
    const note = (size, list) => list.forEach(([kind, what, more]) => found.push({ role, page, size, kind, what, more }));
    try {
      tab.errors.length = 0;
      await tab.size(SIZES[1]);
      await tab.send('Page.navigate', { url: 'about:blank' });
      await tab.send('Page.navigate', { url: `${BASE}/#${page}` });
      await sleep(150);
      if (!SHOTS) await tab.run(PLAIN);
      await tab.run(READY);
      const title = await tab.run("document.querySelector('h1, h2')?.innerText || ''");
      if (/not found|went wrong|could not|no access|not available/i.test(title)) note('-', [['page-failed', title, '']]);
      if (SHOTS) {
        for (const s of SIZES.slice(1, 5)) { await tab.size(s); await sleep(250); await tab.shot(path.join(SHOTS, `${role}${page.replace(/[^a-z0-9]+/gi, '_')}-${s[0]}.jpg`)); }
        continue;
      }
      for (const s of SIZES) {
        await tab.size(s); await tab.run(SETTLE);
        note(s.join('x'), await tab.run(`(${measure})(${s[0] < 1000})`));
      }
      // Pop-up forms, on a phone.
      if (role !== 'public') {
        await tab.size(SIZES[1]);
        const labels = await tab.run(`[...new Set([...document.querySelectorAll('.main button:not(:disabled)')].filter(b => b.offsetParent).map(b => b.innerText.trim()))].filter(t => ${PRESS}.test(t)).slice(0, 3)`);
        for (const label of labels) {
          const opened = await tab.run(`(async () => { [...document.querySelectorAll('.main button')].find(b => b.innerText.trim() === ${JSON.stringify(label)})?.click(); for (let i = 0; i < 12; i++) { await new Promise(r => setTimeout(r, 70)); if (document.querySelector('#modal-root .modal')) return true; } return false; })()`);
          if (opened) {
            await sleep(120);
            for (const s of [SIZES[0], SIZES[1], SIZES[2]]) { await tab.size(s); await tab.run(SETTLE); note(`${s.join('x')} pop-up "${label.slice(0, 24)}"`, await tab.run(`(${measure})(true)`)); }
            await tab.size(SIZES[1]);
          }
          await tab.run("document.getElementById('modal-root').replaceChildren(); document.body.classList.remove('modal-open'); document.querySelectorAll('[inert]').forEach(e => { e.inert = false; }); 1");
          if (await tab.run('location.hash') !== `#${page}`) break;
        }
      }
      for (const e of new Set(tab.errors)) if (!/reading 'innerHTML'/.test(e)) note('-', [['script-error', e.slice(0, 160), '']]);
    } catch (e) { note('-', [['audit-failed', e.message.slice(0, 160), '']]); }
    if (process.env.QA_TIMES) console.log(`${role}${page} ${Date.now() - began}ms`);
  }
}

(async () => {
  const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(fs.existsSync);
  if (!exe) throw new Error('Google Chrome or Edge is needed.');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'audit-'));
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const chrome = spawn(exe, ['--headless=new', '--disable-gpu', '--disable-backgrounding-occluded-windows', '--remote-debugging-port=0', '--no-first-run', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', `--user-data-dir=${home}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  for (const e of ['SIGTERM', 'SIGINT']) process.on(e, () => { chrome.kill(); process.exit(1); });
  try {
    const port = await new Promise((ok, no) => { let s = ''; chrome.stderr.on('data', d => { s += d; const m = s.match(/127\.0\.0\.1:(\d+)/); if (m) ok(m[1]); }); setTimeout(() => no(new Error('The browser did not start.')), 15000); });
    const only = process.env.QA_ROLE?.split(',');
    const jobs = Object.entries(PAGES).filter(([r]) => !only || only.some(o => r.startsWith(o)));
    const byEmail = {}, tokens = {}, found = [];
    for (const [r] of jobs) if (EMAIL[r]) tokens[r] = byEmail[EMAIL[r]] ||= (await (await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: EMAIL[r], password: 'meskc@2026' }) })).json()).token;
    // Tabs of one browser share the sign-in, so each role runs under its own address.
    const t0 = Date.now();
    const groups = {};
    for (const j of jobs) (groups[EMAIL[j[0]] || ''] ||= []).push(j);
    await runGroups(port, groups, tokens, found);
    report(found, (Date.now() - t0) / 1000, jobs.reduce((n, j) => n + j[1].filter(Boolean).length, 0));
  } finally { chrome.kill(); }
})().catch(e => { console.error(e); process.exit(1); });

/** Each account gets a separate browser context, so sign-ins do not mix. */
async function runGroups(port, groups, tokens, found) {
  const v = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  const ws = new WebSocket(v.webSocketDebuggerUrl); await new Promise(ok => { ws.onopen = ok; });
  let n = 0; const wait = new Map();
  ws.onmessage = ({ data }) => { const m = JSON.parse(data); wait.get(m.id)?.(m.result); };
  const send = (method, params) => new Promise(ok => { wait.set(++n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
  const realFetch = global.fetch;
  const context = new (require('async_hooks').AsyncLocalStorage)();
  global.fetch = async (url, o) => {
    if (!String(url).includes('/json/new')) return realFetch(url, o);
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId: context.getStore(), newWindow: true });
    return { json: async () => ({ webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/page/${targetId}` }) };
  };
  await Promise.all(Object.values(groups).map(async (jobs) => {
    const { browserContextId } = await send('Target.createBrowserContext', {});
    const parts = jobs.flatMap(([role, pages]) => { const list = pages.filter(p => p && ONLY.test(role + p) && (!REST || REST.has(role + p))), half = Math.ceil(list.length / 2); return list.length > 12 && !process.env.QA_ONE_TAB ? [[role, list.slice(0, half)], [role, list.slice(half)]] : [[role, list]]; });
    await context.run(browserContextId, () => Promise.all(parts.map(([role, pages]) => audit(port, role, pages, tokens, found))));
  }));
  global.fetch = realFetch; ws.close();
}

function report(found, seconds, pages) {
  if (process.env.QA_JSON) fs.writeFileSync(process.env.QA_JSON, JSON.stringify(found));
  const kinds = {};
  for (const f of found) (kinds[f.kind] ||= []).push(f);
  console.log(`${pages} pages in ${Math.round(seconds)}s`);
  for (const [kind, list] of Object.entries(kinds)) {
    const same = new Map();
    for (const f of list) { const key = f.what.replace(/\d+/g, '#'); const g = same.get(key) || { ...f, n: 0, sizes: new Set(), pages: new Set() }; g.n++; g.sizes.add(f.size.split('x')[0] + (f.size.includes('pop') ? 'p' : '')); g.pages.add(`${f.role}${f.page}`); same.set(key, g); }
    console.log(`\n${kind}: ${list.length} (${same.size} different)`);
    [...same.values()].sort((a, b) => b.pages.size - a.pages.size).slice(0, Number(process.env.QA_TOP || 25)).forEach(g => console.log(`  ${g.what} [${g.more}] sizes ${[...g.sizes].join(',')} pages ${g.pages.size}: ${[...g.pages].slice(0, 3).join(' ')}`));
  }
}
