'use strict';
/**
 * Accessibility check of every page of every role, in the light and the dark
 * theme, against the parts of WCAG 2.2 AA a script can judge: names, labels,
 * headings, landmarks, contrast, target size, ARIA references, tables, controls
 * only a mouse can use, visible and unhidden keyboard focus, and reflow at 320 px.
 * It cannot judge whether words make sense: read ACCESSIBILITY_REPORT.md for
 * what was checked by hand.
 *
 * NEVER run this against your real database. Start a copy as described in
 * qa/api.security.test.js, then:
 *   $env:QA_BASE_URL="http://localhost:4100"; $env:QA_DB_PATH="qa/.tmp/placement.db"; node qa/a11y-audit.js
 * QA_ROLE=student,admin limits the roles, QA_PAGES=<pattern> the pages, QA_PART=1/2 takes half of them,
 * QA_JSON=<file> keeps every finding. Text on a gradient is measured on a picture of the page; text on photos is listed as "by-eye", not judged.
 */
const fs = require('fs');
const Database = require('better-sqlite3');
const { openBrowser, signIn, testCopy, sleep } = require('./browser');

const { BASE, FILE } = testCopy();
const PAGES = require('./pages')(new Database(FILE, { readonly: true }));
const EMAIL = { student21: 'student21@meskc.ac.in', student1: 'student1@meskc.ac.in', student2: 'student1@meskc.ac.in', recruiter: 'hr@prodevinfo.com', officer: 'cao@meskc.ac.in', admin: 'placement@meskc.ac.in' };
const [PART, PARTS] = (process.env.QA_PART || '1/1').split('/').map(Number);
const ONLY = new RegExp(process.env.QA_PAGES || '.');
const roles = process.env.QA_ROLE?.split(',');
const STOP_AT = Date.now() + 1000 * Number(process.env.QA_SECONDS || 100);

/* Runs inside the page. `structure` is false on the second theme, where only colours differ. */
function look(structure) {
  const out = [];
  const seen = (e) => { if (!e.getClientRects().length || e.closest('[inert]')) return false; const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none'; };
  const label = (e) => { const c = typeof e.className === 'string' ? e.className.trim().split(/\s+/).filter(Boolean).slice(0, 3).join('.') : ''; const t = (e.innerText || e.getAttribute('aria-label') || e.name || '').trim().replace(/\s+/g, ' ').slice(0, 40); return `${e.tagName.toLowerCase()}${c ? `.${c}` : ''}${t ? ` "${t}"` : ''}`; };
  const add = (kind, e, note = '') => out.push([kind, e ? label(e) : '', String(note)]);
  const all = [...document.body.querySelectorAll('*')].filter(seen);

  /* --- contrast (1.4.3) --- */
  const rgba = (c) => { const m = c.match(/[\d.]+%?/g); if (!m || !/^rgb/.test(c)) return null; return [+m[0], +m[1], +m[2], m[3] === undefined ? 1 : +m[3]]; };
  const over = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const lum = (c) => { const f = c.slice(0, 3).map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; };
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const parse = (c) => rgba(c) || (() => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; })();
  const split = (t) => t.split(/,(?![^(]*\))(?=(?:[^()]*\([^()]*(?:\([^()]*\)[^()]*)*\))*[^()]*$)/).map(x => x.trim());
  /* The colours of a gradient that are really on show: a stop before 0% or after 100% counts as the mix at the edge. */
  const shades = (g) => {
    const list = [...g.matchAll(/((?:rgba?|color|oklab|oklch)\([^()]*\))(?:\s+(-?[\d.]+)%)?/g)].map(m => ({ c: parse(m[1]), at: m[2] === undefined ? null : +m[2] }));
    if (!list.length) return [[0, 0, 0, 0]];
    list.forEach((x, i) => { if (x.at === null) x.at = i ? (i === list.length - 1 ? 100 : 100 * i / (list.length - 1)) : 0; });
    const at = (v) => { const j = list.findIndex(x => x.at >= v); if (j < 0) return list[list.length - 1].c; if (!j) return list[0].c; const [m, n] = [list[j - 1], list[j]], k = (v - m.at) / ((n.at - m.at) || 1); return m.c.map((x, i) => x + (n.c[i] - x) * k); };
    return [at(0), ...list.filter(x => x.at > 0 && x.at < 100).map(x => x.c), at(100)];
  };
  for (const e of all) {
    if (e.closest('.ring')) { add('by-eye', e, 'score ring: the box of the words touches the ring, the words do not'); continue; }
    if (e.closest('.brand, .sf-logo')) continue;      // the logo: WCAG 1.4.3 leaves logotypes out
    if (e.closest('svg, [aria-hidden="true"], .sr-only, :disabled, [aria-disabled="true"], option')) continue;
    if (![...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())) continue;
    const s = getComputedStyle(e);
    if (parseFloat(s.fontSize) < 1) continue;
    // From the text outwards to the first solid colour. A gradient counts with each of its colours: the worst one decides.
    const layers = []; let p = e, solid = false, picture = false, faded = 1;
    while (p) {
      const q = getComputedStyle(p); faded *= +q.opacity;
      if (!solid) {
        if (/url\(/.test(q.backgroundImage)) picture = true;
        const sizes = split(q.backgroundSize);
        split(q.backgroundImage).forEach((g, i) => {
          if (solid || !g.includes('gradient(') || /^([0-4]px|0%)|\s([0-4]px|0%)/.test(sizes[i % sizes.length])) return;   // thin ones are underlines
          const stops = shades(g);
          layers.push(stops);
          if (stops.every(x => x[3] === 1)) solid = true;
        });
        const c = parse(q.backgroundColor);
        if (!solid && c[3] > 0) { layers.push([c]); if (c[3] === 1) solid = true; }
      }
      p = p.parentElement;
    }
    if (faded === 0) continue;
    if (picture || s.webkitTextFillColor === 'rgba(0, 0, 0, 0)' || s.backgroundClip === 'text') { add('by-eye', e, 'text on a picture'); continue; }
    let backs = [document.documentElement.dataset.theme === 'dark' ? [10, 15, 28, 1] : [255, 255, 255, 1]];
    for (const colours of layers.reverse()) { backs = backs.flatMap(x => colours.map(c => over(c, x))).sort((x, y) => lum(x) - lum(y)); backs = [backs[0], backs[backs.length - 1]]; }
    const ink = parse(s.color);
    const ratio = Math.min(...backs.map(bg => { const [x, y] = [lum(over([ink[0], ink[1], ink[2], ink[3] * faded], bg)), lum(bg)].sort((m, n) => n - m); return (x + .05) / (y + .05); }));
    const px = parseFloat(s.fontSize), big = px >= 24 || (px >= 18.66 && +s.fontWeight >= 700);
    if (ratio >= (big ? 3 : 4.5) - .005) continue;
    if (layers.every(c => c.length === 1)) { add('contrast', e, `${ratio.toFixed(2)}:1 at ${Math.round(px)}px`); continue; }
    // On a gradient the worst shade may be nowhere near the words: this one is measured on a picture of the page.
    const box = document.createRange(); box.selectNodeContents([...e.childNodes].find(n => n.nodeType === 3 && n.data.trim()));
    const at = box.getBoundingClientRect();
    // Scrolled out of its own box, such as the lower half of the menu: nothing to see there.
    let cut = false;
    for (let q = e.parentElement; q; q = q.parentElement) if (getComputedStyle(q).overflowY !== 'visible' && q !== document.body && q !== document.documentElement) { const b = q.getBoundingClientRect(); if (at.top < b.top - 1 || at.bottom > b.bottom + 1 || at.left < b.left - 1 || at.right > b.right + 1) cut = true; }
    if (cut) continue;
    out.push(['measure', label(e), JSON.stringify({ x: at.x + scrollX, y: at.y + scrollY, w: at.width, h: at.height, ink: [ink[0], ink[1], ink[2], ink[3] * faded], need: big ? 3 : 4.5, px: Math.round(px) })]);
  }
  if (!structure) return out;

  /* --- names (4.1.2, 1.1.1, 3.3.2) --- */
  const words = (e) => { let t = ''; const walk = (n) => { if (n.nodeType === 3) t += n.data; else if (n.nodeType === 1) { if (n.getAttribute('aria-hidden') === 'true') return; if (n.getAttribute('aria-label')) { t += ` ${n.getAttribute('aria-label')} `; return; } if (n.tagName === 'IMG') t += ` ${n.alt} `; n.childNodes.forEach(walk); } }; walk(e); return t.trim(); };
  const named = (e) => {
    const by = (e.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean).map(i => document.getElementById(i)?.textContent || '').join(' ').trim();
    if (by || (e.getAttribute('aria-label') || '').trim()) return true;
    if (e.labels?.length && [...e.labels].some(l => l.textContent.trim())) return true;
    return !!(/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) ? (/submit|button|reset/.test(e.type) && e.value) || e.title : words(e) || e.title);
  };
  const FOCUS = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [tabindex]:not([tabindex="-1"])';
  const controls = all.filter(e => e.matches(`${FOCUS}, [role=button], [role=tab], [role=checkbox], [role=switch], [role=slider], [role=progressbar], [role=meter], [role=dialog]`));
  for (const e of controls) if (!named(e)) add('no-name', e, e.type || e.getAttribute('role') || '');
  for (const e of all) if (e.tagName === 'IMG' && !e.hasAttribute('alt')) add('img-alt', e, e.getAttribute('src'));
  for (const e of all) if (e.matches('[role=img]') && !named(e)) add('no-name', e, 'role=img');
  /* Two buttons on one page with the same words but another purpose are for a person to judge. */

  /* --- structure (1.3.1, 2.4.6, 2.4.1) --- */
  const ids = {}; document.querySelectorAll('[id]').forEach(e => { ids[e.id] = (ids[e.id] || 0) + 1; });
  for (const [i, n] of Object.entries(ids)) if (n > 1) add('duplicate-id', null, `${i} x${n}`);
  const heads = all.filter(e => /^H[1-6]$/.test(e.tagName));
  const main = document.querySelectorAll('main, [role=main]');
  if (main.length !== 1) add('main-landmark', null, `${main.length} found`);
  const h1 = heads.filter(h => h.tagName === 'H1');
  if (h1.length !== 1) add('h1-count', h1[1] || null, `${h1.length} found`);
  let last = 0;
  for (const h of heads) { const n = +(h.getAttribute('aria-level') || h.tagName[1]); if (last && n > last + 1) add('heading-skip', h, `h${last} then h${n}`); if (!h.textContent.trim()) add('heading-empty', h); last = n; }
  for (const e of all.filter(x => x.tagName === 'TABLE')) {
    const ths = [...e.querySelectorAll('th')];
    if (!ths.length) add('table-no-headings', e);
    ths.filter(t => !words(t) && !t.querySelector('input, button')).forEach(() => add('table-empty-heading', e));
  }
  if (!document.documentElement.lang) add('no-lang', null);
  if (!document.title.trim()) add('no-title', null);

  /* --- ARIA (4.1.2) --- */
  for (const e of all) {
    for (const a of ['aria-labelledby', 'aria-describedby', 'aria-controls', 'aria-owns', 'aria-activedescendant']) {
      for (const i of (e.getAttribute(a) || '').split(/\s+/).filter(Boolean)) if (!document.getElementById(i)) add('aria-reference', e, `${a}=${i}`);
    }
    const role = e.getAttribute('role');
    if (role === 'tab' && !e.hasAttribute('aria-selected')) add('aria-state', e, 'tab without aria-selected');
    if (role === 'tab' && !e.closest('[role=tablist]')) add('aria-parent', e, 'tab outside a tablist');
    if (['checkbox', 'switch', 'radio'].includes(role) && e.tagName !== 'INPUT' && !e.hasAttribute('aria-checked')) add('aria-state', e, `${role} without aria-checked`);
    if (role === 'slider' && !e.hasAttribute('aria-valuenow')) add('aria-state', e, 'slider without a value');
    if (e.matches(FOCUS) && e.closest('[aria-hidden="true"]')) add('hidden-but-focusable', e);
    if (+e.getAttribute('tabindex') > 0) add('tabindex-order', e);
    if (e.matches('a[href], button') && e.querySelector('a[href], button, input, select, textarea')) add('nested-control', e);
  }
  const chosen = all.filter(e => e.matches('.tabs button, .seg button'));
  for (const e of chosen) if (!['aria-selected', 'aria-pressed', 'aria-current'].some(a => e.hasAttribute(a))) add('state-by-colour', e, 'which one is chosen is shown by colour only');

  /* --- forms (1.3.5, 3.3.2) --- */
  if (/login|register|profile|account/.test(location.hash)) for (const e of all) if (e.tagName === 'INPUT' && /^(email|password|tel)$/.test(e.type) && !e.autocomplete) add('autocomplete', e, e.name || e.type);
  for (const e of all) if (e.tagName === 'FIELDSET' && !e.querySelector(':scope > legend') && !named(e)) add('fieldset-no-legend', e);

  /* --- target size (2.5.8), with its exceptions for text links and for spacing --- */
  const boxes = controls.filter(e => !e.matches('[role=progressbar], [role=meter], [role=dialog]')).map(e => { const lab = /checkbox|radio/.test(e.type) ? e.closest('label') || e.labels?.[0] : null; return [e, (lab || e).getBoundingClientRect()]; }).filter(([, r]) => r.width > 0);
  for (const [e, r] of boxes) {
    if (r.width >= 24 && r.height >= 24) continue;
    if (e.closest('.sr-only') || e.matches('.sr-only') || r.width <= 1) continue;
    if (e.tagName === 'A' && getComputedStyle(e).display === 'inline') continue;
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    const near = boxes.find(([o, b]) => o !== e && !o.contains(e) && !e.contains(o) && (() => { const dx = Math.max(b.left - x, 0, x - b.right), dy = Math.max(b.top - y, 0, y - b.bottom); return Math.hypot(dx, dy) < 12; })());
    if (near) add('target-size', e, `${Math.round(r.width)}x${Math.round(r.height)}, close to ${label(near[0])}`);
  }
  return out;
}

/* Things with a click listener that the keyboard cannot reach (2.1.1). Needs the console's getEventListeners. */
const MOUSE_ONLY = `[...document.body.querySelectorAll('*')].filter(e => e.getClientRects().length && !e.closest('[inert]') && getEventListeners(e).click && !e.matches('a[href], button, input, select, textarea, summary, label, .modal-back, .scrim, [tabindex]') && !e.closest('a[href], button') && !e.querySelector('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])')).map(e => ['mouse-only', e.tagName.toLowerCase() + '.' + (typeof e.className === 'string' ? e.className.trim().split(/\\s+/).join('.') : '') + ' "' + (e.innerText || '').trim().slice(0, 40) + '"', ''])`;

/* The element with focus: does it show it, and can it be seen (2.4.7, 2.4.11)? */
const FOCUSED = `(() => { const e = document.activeElement; if (!e || e === document.body) return null;
  const shown = e.matches('input[type=radio].sr-only, input[type=checkbox].sr-only, input[type=file]') ? (e.labels?.[0] || e) : e;
  const snap = (n) => { const s = getComputedStyle(n); return [s.outlineStyle === 'none' ? '' : s.outlineWidth + s.outlineColor, s.boxShadow, s.borderColor, s.backgroundColor, s.color, s.textDecorationLine].join('|'); };
  const targets = [shown, shown.closest('.option-card, .field, .card, label') || shown];
  const on = targets.map(snap); const ring = getComputedStyle(shown).outlineStyle !== 'none' && parseFloat(getComputedStyle(shown).outlineWidth) >= 1;
  e.blur(); const off = targets.map(snap); e.focus({ preventScroll: true });
  const r = shown.getBoundingClientRect(); const pts = [[.5, .5], [.1, .5], [.9, .5], [.5, .15], [.5, .85]].map(([a, b]) => [r.x + r.width * a, r.y + r.height * b]).filter(([x, y]) => x >= 0 && y >= 0 && x < innerWidth && y < innerHeight);
  const hit = pts.some(([x, y]) => { const t = document.elementFromPoint(x, y); return t && (shown.contains(t) || t.contains(shown)); });
  const name = e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\\s+/).slice(0, 3).join('.') : '') + ' "' + (e.innerText || e.getAttribute('aria-label') || e.name || '').trim().replace(/\\s+/g, ' ').slice(0, 40) + '"';
  window.__stops = (window.__stops || 0) + 1; const again = e.__seen; e.__seen = true;
  return { name, visible: ring || on.join() !== off.join(), hit, again: !!again }; })()`;

/* Runs inside the page: the lowest contrast between each text colour and the pixels behind its words. */
async function measure(png, items) {
  const bytes = Uint8Array.from(atob(png), c => c.charCodeAt(0));
  const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
  const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height;
  const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0);
  const lum = (c) => { const f = c.slice(0, 3).map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; };
  return items.map(({ x, y, w, h, ink }) => {
    const [X, Y, W, H] = [Math.max(0, Math.floor(x)), Math.max(0, Math.floor(y)), Math.ceil(w), Math.ceil(h)];
    if (!W || !H || X + W > cv.width || Y + H > cv.height) return null;
    const d = g.getImageData(X, Y, W, H).data; let worst = 21;
    for (let i = 0; i < d.length; i += 4 * 3) {
      const bg = [d[i], d[i + 1], d[i + 2]], fg = bg.map((v, k) => ink[k] * ink[3] + v * (1 - ink[3]));
      const [a, b] = [lum(fg), lum(bg)].sort((m, n) => n - m); worst = Math.min(worst, (a + .05) / (b + .05));
    }
    return worst;
  });
}
async function settle(tab, rows) {
  const open = rows.filter(r => r[0] === 'measure');
  if (!open.length) return rows;
  const items = open.map(r => JSON.parse(r[2]));
  await tab.run("(() => { const c = document.createElement('style'); c.id = 'qa-blank'; c.textContent = '* { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; } svg, img { visibility: hidden !important; }'; document.head.append(c); })()");
  const png = (await tab.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })).data;
  const got = await tab.run(`(${measure})(${JSON.stringify(png)}, ${JSON.stringify(items)})`);
  await tab.run("document.getElementById('qa-blank').remove()");
  const bad = open.map((r, i) => (got[i] === null ? ['by-eye', r[1], 'outside the picture'] : got[i] < items[i].need - .005 ? ['contrast', r[1], `${got[i].toFixed(2)}:1 at ${items[i].px}px, measured`] : null)).filter(Boolean);
  return [...rows.filter(r => r[0] !== 'measure'), ...bad];
}

(async () => {
  const browser = await openBrowser();
  const found = [];
  let pages = 0;
  let stops = 0;
  try {
    const jobs = Object.entries(PAGES).filter(([r]) => !roles || roles.some(o => r.startsWith(o)));
    await Promise.all(jobs.map(async ([role, list]) => {
      const tab = await browser.tab(BASE, EMAIL[role] ? await signIn(BASE, EMAIL[role]) : null);
      const mine = list.filter(p => p && ONLY.test(role + p)).filter((_, i) => i % PARTS === PART - 1);
      for (const page of mine) {
        const note = (theme, rows) => rows.forEach(([kind, what, more]) => found.push({ role, page, theme, kind, what, more }));
        if (Date.now() > STOP_AT) { note('-', [['not-checked', '', 'time ran out']]); continue; }
        try {
          tab.errors.length = 0;
          await tab.open(page);
          pages++;
          await tab.run("(() => { const c = document.createElement('style'); c.textContent = '*, *::before, *::after { animation: none !important; transition: none !important; }'; document.head.append(c); window.scrollTo(0, 0); })()");
          await sleep(60);
          note('light', await settle(tab, await tab.run(`(${look})(true)`)));
          const m = await tab.send('Runtime.evaluate', { expression: MOUSE_ONLY, includeCommandLineAPI: true, returnByValue: true });
          note('light', m.result.value || []);
          await tab.run("document.documentElement.dataset.theme = 'dark'"); await sleep(40);
          note('dark', await settle(tab, await tab.run(`(${look})(false)`)));
          await tab.run("document.documentElement.dataset.theme = 'light'");
          // Down the page with the Tab key. The menu is the same everywhere, so it is walked on the first page only.
          if (page !== mine[0]) await tab.run("document.querySelector('[role=main], .auth-form')?.focus?.()");
          for (let i = 0; i < (page === mine[0] ? 60 : 14); i++) {
            await tab.press('Tab');
            let f = await tab.run(FOCUSED);
            if (f && !f.hit && !f.again) { await sleep(350); f = { ...await tab.run(FOCUSED), again: false }; }      // still scrolling to it
            if (!f || f.again) break;
            stops++;
            if (!f.visible) note('light', [['focus-invisible', f.name, '']]);
            if (!f.hit) note('light', [['focus-hidden', f.name, 'covered by something else']]);
          }
          await tab.size(320, 640); await sleep(120);
          let w = 999;
          for (let i = 0; i < 12 && w > 321; i++) { if (i) await sleep(150); w = await tab.run('document.documentElement.scrollWidth'); }   // charts redraw after a resize
          if (w > 321) note('-', [['reflow-320', '', `${w} px wide`]]);
          await tab.size(1366, 900);
          for (const e of new Set(tab.errors)) note('-', [['script-error', e.slice(0, 140), '']]);
        } catch (e) { note('-', [['audit-failed', e.message.slice(0, 160), '']]); await tab.size(1366, 900).catch(() => {}); }
      }
    }));
  } finally { browser.close(); }
  if (process.env.QA_JSON) fs.writeFileSync(process.env.QA_JSON, JSON.stringify({ pages, stops, found }));
  console.log(`${pages} pages, ${stops} keyboard stops`);
  const kinds = {};
  for (const f of found) (kinds[f.kind] ||= []).push(f);
  for (const [kind, list] of Object.entries(kinds).sort()) {
    const same = new Map();
    for (const f of list) { const key = f.what.replace(/".*"/, '').replace(/\d+/g, '#') + (kind === 'contrast' ? f.theme : ''); const g = same.get(key) || { ...f, n: 0, pages: new Set() }; g.n++; g.pages.add(`${f.role}${f.page}`); same.set(key, g); }
    console.log(`\n${kind}: ${list.length} (${same.size} different)`);
    if (kind === 'by-eye' && !process.env.QA_ALL) continue;
    [...same.values()].sort((a, b) => b.pages.size - a.pages.size).slice(0, Number(process.env.QA_TOP || 14)).forEach(g => console.log(`  ${g.what} [${g.more}] ${g.theme} x${g.n}, ${g.pages.size} pages: ${[...g.pages].slice(0, 2).join(' ')}`));
  }
  process.exitCode = found.some(f => f.kind !== 'by-eye') ? 1 : 0;
})().catch(e => { console.error(e); process.exit(2); });
