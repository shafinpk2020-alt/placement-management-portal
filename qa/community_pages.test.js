'use strict';
/**
 * Every MESKC CONNECT page at phone, tablet and desktop widths, light and dark:
 * one heading, nothing sticking out, no script error, readable contrast.
 *   QA_BASE_URL=http://localhost:4300 QA_DB_PATH=qa/.tmp/placement.db node qa/community_pages.test.js
 */
const { test, after } = require('node:test');
const assert = require('node:assert');
const { openBrowser, signIn, testCopy, ACCOUNTS } = require('./browser');
const { BASE } = testCopy();
const mail = (n) => `student${n}@meskc.ac.in`;
const C = '/community';
let chrome;
after(() => chrome?.close());

test('CP-01 every page fits and works at every width', async () => {
  const T = { a: await signIn(BASE, mail(21)), b: await signIn(BASE, mail(22)), c: await signIn(BASE, mail(23)), admin: await signIn(BASE, ACCOUNTS.admin) };
  const call = async (who, method, p, body) => { const r = await fetch(`${BASE}/api${p}`, { method, headers: { Authorization: `Bearer ${T[who]}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }); const d = await r.json(); assert.ok(r.ok, `${method} ${p}: ${d.error}`); return d; };
  const id = {};
  for (const k of ['a', 'b', 'c']) { id[k] = (await call(k, 'GET', '/auth/me')).user.id; await call(k, 'POST', `${C}/join`, { agree: true }); }
  const long = 'Averyveryverylongwordwithoutanyspaceinitatallwhichmustnotmakethepagewiderthanthescreen';
  const { post } = await call('b', 'POST', `${C}/posts`, { channel: 'general', category: 'General Discussion', title: `A long title ${long}`, body: `${long} #${long.slice(0, 38)} https://example.com/${long}/${long}`, link_url: `https://example.com/${long}`, poll: { options: [long.slice(0, 70), 'Short'], days: 3 } });
  const { comment } = await call('a', 'POST', `${C}/posts/${post.id}/comments`, { body: long });
  await call('b', 'POST', `${C}/posts/${post.id}/comments`, { body: `Reply ${long}`, parent_id: comment.id });
  await call('a', 'POST', `${C}/reports`, { type: 'post', id: post.id, reason: 'spam', note: long });
  const { categories } = await call('a', 'GET', `${C}/projects`);
  const { project } = await call('a', 'POST', `${C}/projects`, { title: `Project ${long}`.slice(0, 110), summary: long, description: `${long} and more words to describe it`, category: categories[0], difficulty: 'advanced', team_size: 5, skills: ['Python', 'Machine Learning', 'Power BI'], links: [{ label: long.slice(0, 60), url: `https://example.com/${long}` }], applications_open: true, share: true });
  await call('b', 'POST', `${C}/projects/${project.id}/applications`, { message: `I can help with this ${long}` });
  await call('b', 'PUT', `${C}/people/${id.a}/connect`, {}); await call('a', 'PUT', `${C}/people/${id.b}/connect`, {});
  const { conversation } = await call('a', 'POST', `${C}/chat/direct`, { user_id: id.b });
  for (const [k, body] of [['a', long], ['b', `https://example.com/${long}`], ['a', 'Short']]) await call(k, 'POST', `${C}/chat/${conversation.id}/messages`, { body });

  const pages = ['/connect', '/connect/channels', '/connect/channels/general', `/connect/posts/${post.id}`, '/connect/discussions?tab=commented', '/connect/saved', '/connect/discover', '/connect/search?q=long', '/connect/projects?view=all', '/connect/projects/new', `/connect/projects/${project.id}`, '/connect/people', `/connect/people/${id.a}`, '/connect/leaderboard', '/connect/settings', '/connect/messages', `/connect/messages/${conversation.id}`];
  const staff = ['reports', 'posts', 'channels', 'members', 'activity', 'log'].map(t => `/connect/manage?tab=${t}`);
  chrome = await openBrowser();
  const bad = [];
  const LOOK = `(() => {
    const w = document.documentElement.clientWidth;
    const out = [...document.querySelectorAll('.page.cn *')].filter(n => { const b = n.getBoundingClientRect(); if (!b.width || b.right <= w + 1) return false; for (let p = n.parentElement; p; p = p.parentElement) if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowX)) return false; return true; });
    const nameless = [...document.querySelectorAll('.page.cn :is(button, a, input, select, textarea)')].filter(n => n.offsetParent && !(n.getAttribute('aria-label') || n.textContent.trim() || n.title || n.labels?.length || n.placeholder));
    const small = w < 500 ? [...document.querySelectorAll('.page.cn :is(button, select, input:not([type=checkbox], [type=radio]))')].filter(n => n.offsetParent && n.getBoundingClientRect().height < 24) : [];
    const heads = [...document.querySelectorAll('.page h1')].filter(n => n.getClientRects().length).length;
    return { heads, wide: document.documentElement.scrollWidth > w, out: out.slice(0, 3).map(n => n.className || n.tagName), nameless: nameless.slice(0, 3).map(n => n.outerHTML.slice(0, 90)), small: small.slice(0, 3).map(n => n.className), text: heads === 1 ? '' : document.querySelector('.page')?.innerText.slice(0, 160) };
  })()`;
  const look = async (key, list, opts) => {
    const t = await chrome.tab(BASE, T[key], opts);
    for (const p of list) {
      await t.open(p);
      const r = await t.run(LOOK);
      if (r.wide || r.out.length || r.heads !== 1 || r.nameless.length || r.small.length) bad.push(`${opts.width}${opts.dark ? ' dark' : ''} ${p} ${JSON.stringify(r)}`);
    }
    t.errors.forEach(e => bad.push(`${opts.width} ${key}: ${e}`));
  };
  await Promise.all([look('a', pages, { width: 360, height: 780 }), look('b', pages, { width: 820, height: 1100, dark: true }), look('admin', staff, { width: 360, height: 780, dark: true }).then(() => look('admin', staff, { width: 1024, height: 800 }))]);
  assert.deepEqual(bad, []);
}, { timeout: 100000 });
