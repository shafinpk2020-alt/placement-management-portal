'use strict';
/**
 * Footer and information pages (About, Help, FAQs, Contact, Terms, Privacy, Cookies, Accessibility) for visitors and
 * every role: titles, breadcrumbs, dates, every link, search, both themes and four screen sizes.
 *
 * NEVER run this against your real database. Make a copy and start a server on it as described in qa/devops.test.js, then:
 *   $env:QA_BASE_URL="http://localhost:4100"; node qa/info_pages.test.js
 * QA_ROLE=visitor,student limits the readers (give parallel runs their own server). QA_SHOTS=folder saves pictures.
 * Needs Google Chrome or Edge.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const BASE = (process.env.QA_BASE_URL || '').replace(/\/$/, '');
if (!BASE || /:4000\b/.test(BASE)) { console.error('Set QA_BASE_URL to a test copy, never the real portal.'); process.exit(1); }
const ACCOUNTS = { visitor: null, student: 'student1@meskc.ac.in', recruiter: 'hr@prodevinfo.com', officer: 'cao@meskc.ac.in', admin: 'placement@meskc.ac.in' };
const PAGES = {
  '/about': ['About Us', 'College'], '/help': ['Help Center', 'Support'], '/faqs': ['FAQs', 'Support', 'Frequently asked questions'], '/contact': ['Contact Us', 'Support'],
  '/terms': ['Terms & Conditions', 'Legal'], '/privacy': ['Privacy Policy', 'Legal'], '/cookies': ['Cookie Policy', 'Legal'], '/accessibility': ['Accessibility Statement', 'Legal']
};
const LEGAL = ['/terms', '/privacy', '/cookies', '/accessibility'];
const SIZES = [['desktop', 1366, 850], ['tablet', 820, 1100], ['phone', 390, 844], ['small', 320, 640]];
const SHOTS = process.env.QA_SHOTS;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let checks = 0; const problems = [];
const ok = (cond, what) => { checks += 1; if (!cond) problems.push(what); };

async function openTab(port) {
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((yes, no) => { ws.onopen = yes; ws.onerror = no; });
  let n = 0; const wait = new Map(); const errors = [];
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) { const w = wait.get(m.id); wait.delete(m.id); return m.error ? w.no(new Error(m.error.message)) : w.ok(m.result); }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description?.split('\n')[0] || m.params.exceptionDetails.text);
    if (m.method === 'Network.responseReceived' && m.params.response.status >= 400 && m.params.response.url.startsWith(BASE)) errors.push(`${m.params.response.status} ${m.params.response.url.replace(BASE, '')}`);
  };
  const send = (method, params = {}) => new Promise((yes, no) => { wait.set(++n, { ok: yes, no }); ws.send(JSON.stringify({ id: n, method, params })); });
  const run = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
  for (const d of ['Page', 'Runtime', 'Network']) await send(`${d}.enable`);
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  return { send, run, errors };
}
const READY = `new Promise(ok => { let last = '', same = 0, n = 0; const t = setInterval(() => { const p = document.querySelector('#app .page, #app .auth, #app .ac-verify'); const now = p ? location.href + p.innerHTML.length + ':' + p.querySelectorAll('.skel, .loading, .spinner').length : ''; same = now && now === last && now.endsWith(':0') ? same + 1 : 0; last = now; if (same >= 2 || ++n > 100) { clearInterval(t); ok(n <= 100); } }, 50); })`;
/** What a page looks like: names, links, and anything wider than the screen, hidden or too faint to read. */
const LOOK = `(() => {
  const vis = (n) => { const r = n.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const rgb = (s) => (s.match(/[\\d.]+/g) || []).map(Number);
  const over = (a, b) => a.slice(0, 3).map((v, i) => v * (a[3] ?? 1) + b[i] * (1 - (a[3] ?? 1)));
  const lum = (c) => { const [r, g, b] = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
  const behind = (n) => { const stack = []; for (let x = n; x; x = x.parentElement) { const s = getComputedStyle(x); if (/gradient/.test(s.backgroundImage) && x !== document.body && !x.matches('.info-top')) return null; const c = rgb(s.backgroundColor); if (c.length === 3 || c[3] > 0) stack.push(c); if (c.length === 3) break; } let base = rgb(getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim().replace(/^#(..)(..)(..)$/, (_, a, b, c) => [a, b, c].map(h => parseInt(h, 16)).join(' '))); for (const c of stack.reverse()) base = over(c, base); return base; };
  const faint = [];
  document.querySelectorAll('.site-footer *, .info-page *, .info-top *').forEach(n => {
    if (![...n.childNodes].some(t => t.nodeType === 3 && t.textContent.trim()) || !vis(n) || n.closest('.sr-only, svg')) return;
    const b = behind(n); if (!b) return; const s = getComputedStyle(n); const f = over(rgb(s.color), b); const [x, y] = [lum(f), lum(b)].sort((p, q) => q - p); const c = (x + .05) / (y + .05);
    if (c < 4.5) faint.push(n.textContent.trim().slice(0, 30) + ' ' + c.toFixed(2)); });
  const f = document.querySelector('.site-footer'); const W = document.documentElement.clientWidth;
  const wide = [...document.querySelectorAll('.site-footer *, .info-page *, .info-top *')].filter(n => vis(n) && !n.closest('.table-wrap, .sr-only, svg') && (n.getBoundingClientRect().right > W + 1 || n.getBoundingClientRect().left < -1)).slice(0, 3).map(n => n.tagName + '.' + n.className);
  return { title: document.title, h1: [...document.querySelectorAll('h1')].map(h => h.innerText), crumbs: [...document.querySelectorAll('.info-crumbs li')].map(x => x.innerText), top: [...document.querySelectorAll('.crumbs > :not(.sep)')].map(x => x.textContent), side: document.documentElement.scrollWidth > W + 1, wide, faint: [...new Set(faint)].slice(0, 5),
    footer: f && vis(f) ? { links: [...f.querySelectorAll('a')].map(a => [a.innerText, a.getAttribute('href')]), text: f.innerText, now: [...f.querySelectorAll('[aria-current]')].map(a => a.innerText) } : null,
    links: [...document.querySelectorAll('.info-page a')].map(a => a.getAttribute('href')), date: document.querySelector('.info-date')?.innerText || '', dt: document.querySelector('.info-date time')?.getAttribute('datetime') || '', small: matchMedia('(max-width: 720px)').matches ? [...document.querySelectorAll('.site-footer a, .site-footer button, .info-chip')].filter(vis).filter(n => n.getBoundingClientRect().height < 30).map(n => n.innerText).slice(0, 4) : [],
    empty: [...document.querySelectorAll('.info-page p, .info-page li, .info-page td')].filter(n => vis(n) && !n.textContent.trim() && !n.querySelector('svg')).length, odd: /undefined|null|\\[object|NaN/.test(document.querySelector('.info-page')?.innerText || '') }; })()`;

(async () => {
  const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(fs.existsSync);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-info-'));
  const chrome = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
  try {
    let port; for (let i = 0; i < 100 && !port; i++) { await sleep(100); try { port = fs.readFileSync(path.join(dir, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch { /* starting */ } }
    for (const role of (process.env.QA_ROLE || Object.keys(ACCOUNTS).join(',')).split(',')) await reader(await openTab(port), role);
  } finally { chrome.kill(); await sleep(400); try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* still closing */ } }
  console.log(`${process.env.QA_ROLE || 'all'}: ${checks} checks, ${problems.length} problems`);
  problems.forEach(p => console.log(' -', p));
  process.exit(problems.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

async function reader(tab, role) {
  const size = ([, width, height]) => tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const go = async (to) => { await tab.run(`location.hash = ${JSON.stringify(`#${to}`)}; 0`); await sleep(120); return tab.run(READY); };
  const shot = async (name) => { if (!SHOTS) return; const { data } = await tab.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOTS, `info-${role}-${name}.png`), Buffer.from(data, 'base64')); };
  const at = (what) => `${role} ${what}`;
  await size(SIZES[0]);
  await tab.send('Page.navigate', { url: BASE }); await sleep(600); await tab.run(READY);
  if (ACCOUNTS[role]) {
    const r = await fetch(`${BASE}/api/auth/${role === 'officer' ? 'officer-login' : 'login'}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: ACCOUNTS[role], password: 'meskc@2026' }) });
    const { token } = await r.json(); if (!token) throw new Error(`${role} could not sign in`);
    await tab.run(`localStorage.setItem('meskc.token', ${JSON.stringify(token)}); location.reload(); 0`); await sleep(800); await tab.run(READY);
  }
  const links = new Set();

  // The footer on the first screen.
  let v = await tab.run(LOOK);
  ok(v.footer, at('first screen has no footer'));
  for (const [to, [label]] of Object.entries(PAGES)) ok(v.footer?.links.some(([t, h]) => t === label && h.endsWith(`#${to}`)), at(`footer misses ${label}`));
  ok(v.footer?.text.includes(`© ${new Date().getFullYear()} M.E.S Kalladi College`), at('copyright line'));
  if (role !== 'visitor') { for (const t of ['info@meskc.ac.in', '04924 222 377', 'Mannarkkad']) ok(v.footer.text.includes(t), at(`footer contact ${t}`)); ok(v.footer.links.some(([t]) => t === 'Help desk') === (role !== 'recruiter'), at('help desk link')); }
  v.footer?.links.forEach(([, h]) => links.add(h));

  // Every page, in both themes and at every size.
  for (const to of [...Object.keys(PAGES), role === 'visitor' ? '/login' : '/']) {
    ok(await go(to), at(`${to}: did not finish loading`));
    for (const theme of ['light', 'dark']) {
      await tab.run(`localStorage.setItem('meskc.theme', '${theme}'); document.documentElement.dataset.theme = '${theme}'; 0`);
      for (const s of SIZES) {
        const name = at(`${to} ${theme} ${s[0]}`);
        await size(s); await tab.run('window.scrollTo(0, 0); 0'); await sleep(60);
        v = await tab.run(LOOK);
        ok(!v.side && !v.wide.length, `${name}: wider than the screen ${v.wide}`);
        ok(!v.faint.length, `${name}: faint text ${v.faint}`);
        ok(!v.small.length, `${name}: small targets ${v.small}`);
        ok(v.footer, `${name}: no footer`);
        if ((s[0] === 'desktop' || s[0] === 'phone') && ['/', '/login', '/about', '/privacy', '/contact', '/faqs', '/help'].includes(to)) {
          await shot(`${to.slice(1) || 'home'}-${theme}-${s[0]}-top`);
          if (['/', '/privacy', '/login'].includes(to)) { await tab.run('window.scrollTo(0, 1e6); 0'); await sleep(150); await shot(`${to.slice(1) || 'home'}-${theme}-${s[0]}-end`); }
        }
        if (s[0] === 'phone' && role !== 'visitor') {
          await tab.run('window.scrollTo(0, 1e6); 0'); await sleep(40);
          const clear = await tab.run(`(() => { const t = document.querySelector('.tabbar').getBoundingClientRect().top; const b = document.querySelector('.sf-bottom').getBoundingClientRect(); const c = document.querySelector('.cb-fab')?.getBoundingClientRect(); const u = document.querySelector('.sf-up').getBoundingClientRect(); return b.bottom <= t && (!c || !c.width || u.right <= c.left || u.bottom <= c.top || u.top >= c.bottom); })()`);
          ok(clear, `${name}: footer hidden behind the bottom bar or the assistant`);
        }
        const p = PAGES[to]; if (!p) continue;
        ok(v.title === `${p[0]} · MESKC Placement Portal`, `${name}: title "${v.title}"`);
        ok(v.h1.length === 1 && v.h1[0] === (p[2] || p[0]), `${name}: heading ${v.h1}`);
        ok((role === 'visitor' ? v.crumbs.join('/') === `Home/${p[1]}/${p[0]}` : v.top.join('/') === `${p[1]}/${p[0]}`), `${name}: breadcrumb ${v.crumbs} ${v.top}`);
        ok(v.footer?.now.includes(p[0]), `${name}: footer does not mark this page`);
        ok(!v.empty && !v.odd, `${name}: empty or broken text`);
        if (LEGAL.includes(to)) ok(/^Last updated \d{1,2} \w+ 20\d\d$/.test(v.date.replace(/\s+/g, ' ').trim()) && /^20\d\d-\d\d-\d\d$/.test(v.dt), `${name}: date "${v.date}"`);
        if (theme === 'light' && s[0] === 'desktop') v.links.forEach(h => links.add(h));
      }
    }
  }
  await tab.run(`localStorage.setItem('meskc.theme', 'light'); document.documentElement.dataset.theme = 'light'; 0`); await size(SIZES[0]);

  // Links: every internal one opens a real page this reader may see.
  for (const h of links) {
    if (/^(https:|mailto:|tel:)/.test(h)) { ok(/meskc\.ac\.in|google\.com\/maps|^tel:\+91\d{10,}$/.test(h), at(`outside link ${h}`)); continue; }
    ok(await go(h.replace(/^\/?#/, '')), at(`link ${h} did not load`));
    const r = await tab.run(`({ t: document.querySelector('#app').innerText, h: location.hash, a: !!document.querySelector('.auth') })`);
    ok(!/That page does not exist|Not available for your account/.test(r.t), at(`dead link ${h}`));
    if (role === 'visitor' && !/login|register|^\/?#\/$/.test(h)) ok(!r.a, at(`link ${h} asks a visitor to sign in`));
  }
  // Leave the public certificate page, whose address is not the portal's own.
  await tab.send('Page.navigate', { url: `${BASE}/verify/MESKC-TEST-2026-XXXXXXXXXX` }); await sleep(600); await tab.run(READY);
  await tab.run(`document.querySelector('.site-footer a[href$="#/privacy"]').click()`); await sleep(700); await tab.run(READY);
  ok(await tab.run(`document.querySelector('h1').innerText`) === 'Privacy Policy', at('privacy link on the certificate page'));

  // Search, topics, contents, back to top.
  await go('/faqs');
  const type = (q) => tab.run(`(() => { const b = document.querySelector('.info-search input'); b.value = ${JSON.stringify(q)}; b.dispatchEvent(new Event('input', { bubbles: true })); return { n: document.querySelectorAll('.info-faq').length, t: document.querySelector('.info-page').innerText, h: location.hash }; })()`);
  const all = await tab.run(`document.querySelectorAll('.info-faq').length`); ok(all > 25, at(`only ${all} questions`));
  let r = await type('backlogs'); ok(r.n > 0 && r.n < all && r.h === '#/faqs?q=backlogs', at(`search backlogs ${r.n} ${r.h}`));
  r = await type('zzqx'); ok(r.n === 0 && /Nothing found/.test(r.t), at('search with no result'));
  await go('/faqs?topic=offers'); r = await tab.run(`({ n: document.querySelectorAll('.info-faq').length, p: document.querySelector('.info-chip[aria-pressed=true]').innerText, l: document.querySelectorAll('.info-group').length })`);
  ok(r.n > 0 && r.l === 1 && r.p === 'Interviews and offers', at('topic link'));
  await tab.run(`document.querySelector('.info-faq summary').click()`); ok(await tab.run(`document.querySelector('.info-faq').open && document.querySelector('.info-faq > div').getBoundingClientRect().height > 10`), at('question does not open'));
  await go('/help'); r = await type('password'); ok(r.n > 0 && r.n <= 5, at('help search'));
  await go('/privacy'); await tab.run(`document.querySelector('.info-toc a[data-s=keep]').click()`); await sleep(200);
  r = await tab.run(`({ y: document.getElementById('s-keep').getBoundingClientRect().top, h: location.hash, c: document.querySelector('.info-toc a[aria-current]')?.dataset.s })`);
  ok(r.y >= 50 && r.y < 200 && r.h === '#/privacy?s=keep' && r.c === 'keep', at(`contents link ${JSON.stringify(r)}`));
  await go('/cookies'); await go('/privacy?s=others'); await sleep(200);
  ok(Math.abs(await tab.run(`document.getElementById('s-others').getBoundingClientRect().top`) - 80) < 100, at('link to a section'));
  await tab.run(`document.querySelector('.sf-up').click()`); await sleep(100); ok(await tab.run("scrollY === 0 && !document.querySelector('.info-toc a[aria-current]')"), at('back to top'));
  if (role === 'student') {   // timed tests and live interviews: nothing should lead away by accident
    for (const to of ['/assessments/attempt/999999', '/mock-interviews/session/999999']) { await go(to); ok(await tab.run(`!document.querySelector('.site-footer, .tabbar')`), at(`${to} has a footer`)); }
  }
  const bad = tab.errors.filter(e => !/^404 \/api\/academy\/verify|999999/.test(e)); ok(!bad.length, at(`errors ${[...new Set(bad)].slice(0, 4)}`));
}
