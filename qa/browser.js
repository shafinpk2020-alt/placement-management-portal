'use strict';
/**
 * A headless Chrome or Edge for the browser tests, driven over its own debugging
 * port, so no package is needed. Each tab has its own sign-in.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

/** Refuses to run against the real portal. */
function testCopy() {
  const base = (process.env.QA_BASE_URL || '').replace(/\/$/, '');
  const file = process.env.QA_DB_PATH ? path.resolve(process.env.QA_DB_PATH) : '';
  if (!base || !file || /:4000\b/.test(base) || /[\\/]data[\\/]placement\.db$/.test(file)) {
    console.error('Set QA_BASE_URL and QA_DB_PATH to a test copy, never the real portal.');
    process.exit(1);
  }
  return { BASE: base, FILE: file };
}

async function socket(url) {
  const ws = new WebSocket(url);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let n = 0;
  const wait = new Map();
  const on = new Map();
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (!m.id) { (on.get(m.method) || []).forEach(fn => fn(m.params)); return; }
    const w = wait.get(m.id);
    wait.delete(m.id);
    if (!w) return;
    clearTimeout(w.late);
    if (m.error) w.no(new Error(m.error.message)); else w.ok(m.result);
  };
  return {
    send: (method, params = {}) => new Promise((ok, no) => {
      const id = ++n;
      wait.set(id, { ok, no, late: setTimeout(() => { wait.delete(id); no(new Error(`no answer: ${method}`)); }, 25000) });
      ws.send(JSON.stringify({ id, method, params }));
    }),
    on: (method, fn) => on.set(method, [...(on.get(method) || []), fn])
  };
}

async function openBrowser() {
  const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(fs.existsSync);
  if (!exe) throw new Error('Google Chrome or Edge is needed.');
  const chrome = spawn(exe, ['--headless=new', '--disable-gpu', '--remote-debugging-port=0', '--no-first-run', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), 'portal-qa-'))}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const port = await new Promise((ok, no) => {
    let s = '';
    chrome.stderr.on('data', d => { s += d; const m = s.match(/127\.0\.0\.1:(\d+)/); if (m) ok(m[1]); });
    setTimeout(() => no(new Error('The browser did not start.')), 15000);
  });
  const root = await socket((await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()).webSocketDebuggerUrl);

  async function tab(base, token, { width = 1366, height = 900, dark = false } = {}) {
    const { browserContextId } = await root.send('Target.createBrowserContext');
    const { targetId } = await root.send('Target.createTarget', { url: 'about:blank', browserContextId, newWindow: true });
    const { send, on } = await socket(`ws://127.0.0.1:${port}/devtools/page/${targetId}`);
    const errors = [];
    const run = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    on('Runtime.exceptionThrown', p => errors.push(p.exceptionDetails.exception?.description?.split('\n')[0] || p.exceptionDetails.text));
    on('Page.javascriptDialogOpening', () => send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {}));
    for (const d of ['Page', 'Runtime', 'Network']) await send(`${d}.enable`);
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    const size = (w, h) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 700 });
    await size(width, height);
    await send('Page.navigate', { url: `${base}/favicon.svg` });
    await sleep(250);
    if (token) await run(`localStorage.setItem('meskc.token', ${JSON.stringify(token)})`);
    if (dark) await run("localStorage.setItem('meskc.theme', 'dark')");
    const until = async (test, ms = 8000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) { try { const v = await run(test); if (v) return v; } catch (_) { /* the page is changing */ } await sleep(60); }
      const seen = await run("(document.getElementById('app')?.innerText || '').slice(0, 300)").catch(() => '');
      throw new Error(`never happened: ${test}\non the page: ${seen}`);
    };
    return {
      send, on, run, size, until, errors,
      /** Opens a page and waits until it has finished drawing. */
      async open(hash) {
        await send('Page.navigate', { url: 'about:blank' });
        await send('Page.navigate', { url: `${base}/#${hash}` });
        await run(READY);
      },
      ready: () => run(READY),
      async press(key, { shift = false } = {}) {
        const codes = { Tab: 9, Enter: 13, Escape: 27, ' ': 32, ArrowDown: 40, ArrowRight: 39 };
        const p = { key, code: key === ' ' ? 'Space' : key, windowsVirtualKeyCode: codes[key], modifiers: shift ? 8 : 0 };
        await send('Input.dispatchKeyEvent', { type: 'keyDown', ...p, ...(key === 'Enter' ? { text: '\r' } : key === ' ' ? { text: ' ' } : {}) });
        await send('Input.dispatchKeyEvent', { type: 'keyUp', ...p });
      },
      shot: async (file) => fs.writeFileSync(file, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'))
    };
  }
  return { tab, close: () => chrome.kill() };
}
const READY = `new Promise(ok => { let last = '', same = 0, n = 0; const t = setInterval(() => { const a = document.getElementById('app'); const now = a ? a.innerHTML.length + ':' + document.querySelectorAll('.skel, .loading, .is-busy').length : ''; same = now === last && now.length > 5 && !/:[1-9]/.test(now) && !document.querySelector('#app .auth-form .inner.center.muted') ? same + 1 : 0; last = now; if (same >= 4 || ++n > 120) { clearInterval(t); ok(n); } }, 50); })`;

async function signIn(base, email, password = 'meskc@2026') {
  const r = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
  const { token } = await r.json();
  if (!token) throw new Error(`Could not sign in as ${email}`);
  return token;
}
const ACCOUNTS = { student: 'student1@meskc.ac.in', recruiter: 'hr@prodevinfo.com', officer: 'cao@meskc.ac.in', admin: 'placement@meskc.ac.in' };

module.exports = { openBrowser, signIn, testCopy, sleep, ACCOUNTS };
