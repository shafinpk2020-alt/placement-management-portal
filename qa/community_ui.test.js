'use strict';
/**
 * MESKC CONNECT in a real browser, as four students, the placement cell, an
 * officer and a recruiter. Everything is done with the buttons on the pages.
 *   QA_BASE_URL=http://localhost:4300 QA_DB_PATH=qa/.tmp/placement.db node qa/community_ui.test.js
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const Database = require('better-sqlite3');
const { openBrowser, signIn, testCopy, sleep, ACCOUNTS } = require('./browser');
const { BASE, FILE } = testCopy();
const db = new Database(FILE);

let chrome; const T = {}; const ID = {}; const TOKEN = {}; const tabs = [];
const mail = (n) => `student${n}@meskc.ac.in`;
/** Small helpers that live in the page: find a control by its words and use it. */
const HELP = `window.q = {
  seen: n => n && n.offsetParent !== null || getComputedStyle(n).position === 'fixed',
  name: n => (n.getAttribute('aria-label') || n.textContent).replace(/\\s+/g, ' ').trim(),
  btn: (t, root = document) => [...root.querySelectorAll('button, a, summary, [role=menuitem], [role=option]')].filter(n => q.seen(n) && (typeof t === 'string' ? q.name(n) === t : t.test(q.name(n)))),
  click: (t, root) => { const n = q.btn(t, root || document)[0]; if (!n) throw new Error('no control: ' + t + ' among ' + q.btn(/./, root || document).map(q.name).join(' | ').slice(0, 600)); n.click(); return true; },
  fill: (sel, v, root = document) => { const n = [...root.querySelectorAll(sel)].filter(q.seen).pop(); if (!n) throw new Error('no field: ' + sel); n.focus(); if (n.type === 'checkbox') { if (n.checked !== v) n.click(); return true; } Object.getOwnPropertyDescriptor(Object.getPrototypeOf(n), 'value').set.call(n, v); if (n.setSelectionRange && n.type !== 'number' && n.tagName !== 'SELECT') { try { n.setSelectionRange(v.length, v.length); } catch (e) {} } n.dispatchEvent(new Event('input', { bubbles: true })); n.dispatchEvent(new Event('change', { bubbles: true })); return true; },
  modal: () => document.querySelector('#modal-root .modal-back:not(.closing) .modal'),
  text: () => document.getElementById('app').innerText
}; true`;
async function person(key, email, opts) {
  TOKEN[key] ??= await signIn(BASE, email);
  const t = await chrome.tab(BASE, TOKEN[key], opts);
  const open = t.open;
  t.open = async (h) => { await open(h); await t.run(HELP); await sleep(120); };
  t.do = (js) => t.run(js.includes('await ') ? `(async () => { ${js} })()` : js);
  t.see = (words, ms) => t.until(`q.text().includes(${JSON.stringify(words)})`, ms);
  t.gone = (words, ms) => t.until(`!q.text().includes(${JSON.stringify(words)})`, ms);
  tabs.push([key, t]);
  return t;
}
const S = (v) => JSON.stringify(v);
const inModal = (t, js) => t.until('q.modal()').then(() => t.run(js));

before(async () => {
  chrome = await openBrowser();
  for (const [k, e] of Object.entries({ a: mail(11), b: mail(12), c: mail(13), d: mail(14), admin: ACCOUNTS.admin })) { ID[k] = db.prepare('SELECT id FROM users WHERE email = ?').pluck().get(e); T[k] = await person(k, e); }
}, { timeout: 60000 });
after(() => { chrome?.close(); db.close(); });

test('CU-01 joining asks for consent first, then opens the community', async () => {
  for (const k of ['a', 'b', 'c', 'd']) {
    await T[k].open('/connect');
    await T[k].see('What other members can see');
    assert.equal(await T[k].run("q.btn('Join MESKC CONNECT')[0].disabled"), true, 'cannot join before agreeing');
    await T[k].do("q.fill('input[name=agree]', true); q.click('Join MESKC CONNECT')");
    await T[k].until("document.querySelector('.cn-start')");
  }
  assert.ok(await T.a.run("[...document.querySelectorAll('.nav .nav-head')].some(n => /MESKC Connect/.test(n.textContent))"), 'the menu has the module');
});

test('CU-02 a post with a poll, a link and code in it: written, voted, liked, saved, commented', async () => {
  const { a, b } = T;
  await a.open('/connect');
  await b.open('/connect');
  await a.do(`q.click('Start a discussion'); q.fill('[name=title]', 'UI question about loops'); q.fill('textarea[name=body]', 'How do I stop early? #uitest <img src=x onerror="window.hacked=1"> <b>bold</b>'); q.click('Link'); q.fill('[name=link_url]', 'https://github.com/example/loops'); q.click('Poll');`);
  await a.do("const o = [...document.querySelectorAll('[name=option]')]; o[0].value = 'break'; o[1].value = 'return'; q.click('Post')");
  await a.see('UI question about loops');
  await b.until("!document.querySelector('.cn-fresh').classList.contains('hidden')", 6000);
  await b.do("q.click('New posts')");
  await b.see('UI question about loops');
  assert.equal(await b.run('window.hacked || document.querySelectorAll(".cn-post img[src=x], .cn-text b").length'), 0, 'typed HTML stays text');
  assert.ok(await b.run(`q.text().includes('<b>bold</b>')`));
  const post = "[...document.querySelectorAll('.cn-post')].find(n => n.innerText.includes('UI question about loops'))";
  await b.do(`${post}.querySelector('.cn-choice input').click(); q.click('Vote', ${post})`);
  await b.see('1 vote');
  await b.do(`q.click('Like', ${post})`);
  await b.until(`${post}.querySelector('.cn-act.is-on')`);
  await b.do(`q.click('Save', ${post})`);
  await b.do(`q.click(/^Comments/, ${post})`);
  await b.until(`${post}.querySelector('.cn-write textarea')`);
  await b.do(`q.fill('.cn-write textarea', 'Use break inside the loop.', ${post}); q.click('Comment', ${post})`);
  await b.until(`${post}.querySelector('.cn-comment')`);
  await a.open('/connect/discussions');
  await a.do("q.click('UI question about loops')");
  await a.see('Use break inside the loop.');
  await a.do("q.click('Mark as helpful')");
  await a.see('Helpful answer');
  await a.do("q.click('Reply')");
  await a.do(`q.fill('.cn-comment .cn-write textarea', 'Thanks, that works'); q.click('Reply', document.querySelector('.cn-comment .cn-write'))`);
  await a.see('Thanks, that works');
  await a.do("q.click('More actions for this post')"); await a.do("q.click('Edit')");
  await a.until("document.querySelector('.cn-composer textarea')");
  await a.do("q.fill('[name=title]', 'UI question about loops, solved'); q.click('Save', document.querySelector('.cn-composer'))");
  await a.see('Edited');
  await b.open('/connect/saved');
  await b.see('UI question about loops, solved');
  assert.equal(db.prepare("SELECT COUNT(*) FROM community_posts WHERE title = 'UI question about loops, solved'").pluck().get(), 1);
});

test('CU-03 filters, tags, channels, following and search', async () => {
  const { b } = T;
  await b.open('/connect?tag=uitest');
  await b.see('UI question about loops'); await b.see('Posts with #uitest');
  await b.do("q.click('Trending')"); await b.until("/sort=trending/.test(location.hash) && document.querySelector('.cn-post')"); await b.run(HELP);
  await b.open('/connect/channels');
  await b.do("q.click('Follow Cybersecurity')");
  await b.until("q.btn('Follow Cybersecurity')[0].textContent === 'Following'");
  await b.do("q.click('Cybersecurity')");
  await b.until("/channels\\/cybersecurity/.test(location.hash) && document.querySelector('.cn-start')");
  await b.do("q.fill('.cn-search input', 'loops'); document.querySelector('.cn-search').requestSubmit()");
  await b.see('Results for "loops"'); await b.see('UI question about loops');
});

test('CU-04 a picture and a document go up with a post and open again', async () => {
  const { a, b } = T;
  await a.open('/connect');
  await a.do("q.click('Start a discussion'); q.fill('textarea[name=body]', 'Picture and notes from the lab')");
  await a.do(`const c = document.createElement('canvas'); c.width = 60; c.height = 40; const x = c.getContext('2d'); x.fillStyle = 'teal'; x.fillRect(0, 0, 60, 40); const blob = await new Promise(r => c.toBlob(r, 'image/png')); const d = new DataTransfer(); d.items.add(new File([blob], 'lab.png', { type: 'image/png' })); d.items.add(new File(['Lab notes'], 'notes.txt', { type: 'text/plain' })); const i = document.querySelector('.cn-composer input[type=file]'); i.files = d.files; i.dispatchEvent(new Event('change'));`);
  await a.until("document.querySelectorAll('.cn-tray-item').length === 2 && !document.querySelector('.cn-tray-item progress')");
  await a.do("q.click('Post')");
  await a.until("document.querySelector('.cn-post .cn-pic.ready')");
  await b.open('/connect');
  await b.until("document.querySelector('.cn-post .cn-pic.ready img').naturalWidth === 60");
  assert.ok(await b.run("q.btn('Download notes.txt').length === 1"));
  await b.do("q.click('Open picture lab.png')");
  await b.until("q.modal()?.querySelector('img').naturalWidth === 60"); await b.do("q.click('Close', q.modal())");
});

test('CU-05 a project from idea to finished: request, accept, update, hand over nothing, complete, showcase', async () => {
  const { a, b } = T;
  await a.open('/connect/projects/new');
  await a.do(`q.fill('[name=title]', 'UI greenhouse monitor'); q.fill('[name=summary]', 'Watch the college greenhouse from anywhere'); q.fill('[name=description]', 'Sensors send the temperature and a page shows it. Help with the page is needed.'); q.fill('[name=category]', document.querySelector('[name=category]').options[1].value); q.fill('[name=skills]', 'Python, HTML'); q.fill('[name=team_size]', '3'); q.click('Publish project')`);
  await a.until("/connect\\/projects\\/\\d+$/.test(location.hash)"); await a.see('UI greenhouse monitor');
  const pid = Number((await a.run('location.hash')).match(/(\d+)$/)[1]);
  await b.open('/connect/projects?view=joinable'); await b.see('UI greenhouse monitor');
  await b.do("q.click('Ask to join UI greenhouse monitor')");
  await inModal(b, "q.fill('textarea', 'I can write the HTML page for it.', q.modal()); q.click('Send request', q.modal())");
  await b.see('Request sent');
  assert.equal(await b.run("q.btn('Ask to join UI greenhouse monitor').length"), 0, 'no second request');
  await a.open(`/connect/projects/${pid}`); await a.see('I can write the HTML page for it.');
  await a.do("q.click(/^Accept/)"); await inModal(a, "q.fill('textarea', 'Welcome', q.modal()); q.click('Accept', q.modal())");
  await a.see('2 of 3 in the team');
  await b.open(`/connect/projects/${pid}`); await b.see('You are in the team');
  await b.do("q.click('Post an update')"); await inModal(b, "q.fill('textarea', 'The page shows live values.', q.modal()); q.fill('[name=progress]', '60', q.modal()); q.click('Post update', q.modal())");
  await b.see('60% done');
  await a.open(`/connect/projects/${pid}`);
  await a.do("q.click('Mark as completed')"); await inModal(a, "q.fill('textarea', 'It runs in the greenhouse and warns when it is too hot.', q.modal()); q.click('Complete project', q.modal())");
  await a.see('It runs in the greenhouse');
  await a.do("q.click('Add to my showcase')"); await inModal(a, "q.fill('textarea', 'I built the sensors and the server part.', q.modal()); q.click('Add to showcase', q.modal())");
  await a.see('In your Project showcase');
  const row = db.prepare("SELECT verification_status FROM student_projects WHERE title = 'UI greenhouse monitor'").get();
  assert.ok(row && row.verification_status !== 'verified', 'an officer still has to verify it');
});

test('CU-06 connecting, and a live conversation: delivery, typing, read marks, reply, reaction, delete', async () => {
  const { a, b } = T;
  await b.open(`/connect/people/${ID.a}`);
  await b.do("q.click(/^Connect:/)"); await b.until("q.btn(/^Withdraw/).length");
  await a.open('/connect/people?view=requests');
  await a.until("q.btn(/^Accept:/).length"); await a.do("q.click(/^Accept:/)"); await a.see('Connected');
  await a.open(`/connect/people/${ID.b}`); await a.do("q.click('Message')");
  await a.until("/messages\\/\\d+/.test(location.hash) && document.querySelector('.cn-send textarea')");
  const chat = (await a.run('location.hash')).match(/(\d+)/)[1];
  await b.open('/connect');                              // online, but somewhere else
  await a.until("document.querySelector('.cn-pane-title .cn-sub').textContent === 'Online'");
  const write = (t, words) => t.do(`q.fill('.cn-send textarea', ${S(words)}); document.querySelector('.cn-send').requestSubmit()`);
  await write(a, 'Hello from the live chat 😀');
  await a.until("document.querySelector('.cn-msg.mine .cn-tick').title === 'Sent'");
  await b.until("[...document.querySelectorAll('[data-connect-unread]')].some(n => n.textContent === '1' && !n.classList.contains('hidden'))");
  await b.open(`/connect/messages/${chat}`); await b.see('Hello from the live chat');
  await a.until("document.querySelector('.cn-msg.mine .cn-tick').title === 'Read'");
  await b.do("q.fill('.cn-send textarea', 'I am typing')");
  await a.until("document.querySelector('.cn-pane-title .cn-sub').textContent === 'Typing…'");
  await b.do("q.click('Reply', document.querySelector('.cn-msg'))");
  await write(b, 'Hi! This is an answer.');
  await a.until("[...document.querySelectorAll('.cn-msg')].some(n => n.innerText.includes('This is an answer') && n.querySelector('.cn-quote'))", 3000);
  await a.do("const m = [...document.querySelectorAll('.cn-msg')].pop(); q.click('React', m); q.click('React with 🎉', m)");
  await b.until("[...document.querySelectorAll('.cn-reactions button')].some(n => n.textContent === '🎉 1')", 3000);
  await b.do("q.click('Message options', [...document.querySelectorAll('.cn-msg.mine')].pop())"); await b.do("q.click('Delete')"); await inModal(b, "q.click('Delete', q.modal())");
  await a.see('Message deleted', 3000);
  assert.equal(db.prepare('SELECT COUNT(*) FROM community_messages WHERE conversation_id = ?').pluck().get(chat), 2);
});

test('CU-07 a message written without a live connection still arrives, once', async () => {
  const { a, b } = T;
  await a.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  await a.do("q.fill('.cn-send textarea', 'Sent while offline'); document.querySelector('.cn-send').requestSubmit()");
  await a.until("document.querySelector('.cn-failed')", 15000);
  await a.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await sleep(400);
  // Either it goes out by itself once the connection is back, or the button sends it.
  await a.run("q.btn('Try again')[0]?.click(); true");
  await a.until("!document.querySelector('.cn-failed') && [...document.querySelectorAll('.cn-msg.mine .cn-tick')].pop().title !== 'Sending'", 12000);
  await b.until("[...document.querySelectorAll('.cn-msg')].filter(n => n.innerText.includes('Sent while offline')).length === 1", 12000);
  assert.equal(db.prepare("SELECT COUNT(*) FROM community_messages WHERE body = 'Sent while offline'").pluck().get(), 1);
});

test('CU-08 a group: created, renamed, people removed at once; search finds words', async () => {
  const { a, b, c } = T;
  await a.open('/connect/messages');
  await a.do("q.click('New group')"); await a.until('q.modal()');
  const name = (k) => db.prepare('SELECT name FROM users WHERE id = ?').pluck().get(ID[k]);
  for (const k of ['b', 'c']) { await a.do(`q.fill('[name=person]', ${S(name(k))}, q.modal())`); await a.until(`[...q.modal().querySelectorAll('.cn-pick .cn-person')].some(n => n.innerText.includes(${S(name(k))}))`); await a.do(`[...q.modal().querySelectorAll('.cn-pick .cn-person')].find(n => n.innerText.includes(${S(name(k))})).click()`); }
  await a.do("q.fill('[name=title]', 'UI study group', q.modal()); q.click('Create group', q.modal())");
  await a.until("document.querySelector('.cn-pane-title h1')?.textContent === 'UI study group'");
  const gid = (await a.run('location.hash')).match(/(\d+)/)[1];
  await a.do("q.fill('.cn-send textarea', 'Zebra is the secret word'); document.querySelector('.cn-send').requestSubmit()");
  await c.open(`/connect/messages/${gid}`); await c.see('Zebra is the secret word');
  await a.do("q.click('Conversation options')"); await a.do("q.click('Members')"); await a.until('q.modal()');
  await a.do(`q.click('Remove ${name('c')}', q.modal())`);
  await c.see('You are no longer in this conversation', 4000);
  await a.do("document.querySelector('#modal-root .modal-x')?.click()");
  await b.open('/connect/messages'); await b.do("q.fill('[name=chat_q]', 'zebra')");
  await b.until("[...document.querySelectorAll('.cn-list .cn-item')].some(n => n.innerText.includes('Zebra is the secret'))");
  await b.do("[...document.querySelectorAll('.cn-list .cn-item')].find(n => n.innerText.includes('Zebra is the secret')).click()");
  await b.until("document.querySelector('.cn-msg.is-found')");
});

test('CU-09 notifications, settings, blocking', async () => {
  const { a, b, d } = T;
  await a.open('/notifications'); await a.see('MESKC', 4000).catch(() => {});
  assert.ok(await a.run("[...document.querySelectorAll('.page a, .page button, .page li, .page [onclick], .page div')].some(n => /commented|wants to join|asked to join|connection/i.test(n.textContent))"), 'community notices are in the portal\'s list');
  await b.open('/connect/settings');
  await b.do("q.fill('[name=notify_messages]', false)"); await b.until("document.querySelector('.toasts, #toast-root')?.textContent.includes('Saved')").catch(() => {});
  assert.equal(db.prepare('SELECT notify_messages FROM community_members WHERE user_id = ?').pluck().get(ID.b), 0);
  await d.open(`/connect/people/${ID.a}`);
  await d.do("q.click('More actions for this profile')"); await d.do("q.click('Block')"); await inModal(d, "q.click('Block', q.modal())");
  await d.see('You blocked');
  await d.open('/connect'); assert.ok(!(await d.run("q.text().includes('UI question about loops')")), 'no posts of a blocked person');
  await d.open('/connect/settings'); await d.do("q.click(/^Unblock/)"); await d.see('You have blocked nobody.');
});

test('CU-10 reporting and moderation: removal with a reason, suspension at once, and back', async () => {
  const { a, c, admin } = T;
  await a.open('/connect'); await a.do("q.click('Start a discussion'); q.fill('textarea[name=body]', 'Buy cheap watches at my shop today'); q.click('Post')"); await a.see('Buy cheap watches');
  await c.open('/connect'); await c.see('Buy cheap watches');
  const post = "[...document.querySelectorAll('.cn-post')].find(n => n.innerText.includes('Buy cheap watches'))";
  await c.do(`q.click('More actions for this post', ${post})`); await c.do("q.click('Report')"); await inModal(c, "q.fill('[name=reason]', 'spam', q.modal()); q.click('Send report', q.modal())");
  await c.until('!q.modal()');
  await admin.open('/connect/manage?tab=reports'); await admin.see('Buy cheap watches');
  const report = "[...document.querySelectorAll('.cn-report')].find(n => n.innerText.includes('Buy cheap watches'))";
  await admin.do(`q.click('Remove post', ${report})`); await inModal(admin, "q.fill('textarea', 'Advertising is not allowed.', q.modal()); q.click('Remove post', q.modal())");
  await admin.gone('Buy cheap watches');
  const pid = db.prepare("SELECT id FROM community_posts WHERE body LIKE 'Buy cheap%'").pluck().get();
  await a.open(`/connect/posts/${pid}`); await a.see('Reason: Advertising is not allowed.');
  await c.open(`/connect/posts/${pid}`); assert.ok(!(await c.run("q.text().includes('Buy cheap watches')")));
  await a.open('/connect');
  await admin.open(`/connect/manage?tab=members&q=${encodeURIComponent(db.prepare('SELECT name FROM users WHERE id = ?').pluck().get(ID.a))}`);
  await admin.until("q.btn(/^Actions for/).length"); await admin.do("q.click(/^Actions for/)"); await admin.do("q.click('Suspend')");
  await inModal(admin, "q.fill('textarea', 'Repeated advertising.', q.modal()); q.click('Suspend', q.modal())"); await admin.see('Suspended until');
  await a.see('Your access is suspended', 5000); await a.see('Repeated advertising.');
  await admin.do("q.click(/^Actions for/)"); await admin.do("q.click('End suspension')"); await admin.gone('Suspended until');
  await a.open('/connect'); await a.until("document.querySelector('.cn-start')");
  await admin.open('/connect/manage?tab=log'); await admin.see('Repeated advertising.');
  await admin.open('/connect/manage?tab=activity'); await admin.see('Activity per day'); await admin.until("document.querySelector('.chart-card svg')");
  await admin.open('/connect/manage?tab=channels');
  await admin.do("q.click('New channel')"); await inModal(admin, "q.fill('[name=name]', 'UI test channel', q.modal()); q.click('Create channel', q.modal())"); await admin.see('UI test channel');
  await admin.open('/connect/messages/1'); await admin.see('Messages are private');
});

test('CU-11 recruiters and officers without permission are kept out', async () => {
  const r = await person('recruiter', ACCOUNTS.recruiter); await r.open('/connect');
  assert.ok(!(await r.run("q.text().includes('Start a discussion') || [...document.querySelectorAll('.nav .nav-head')].some(n => /MESKC Connect/.test(n.textContent))")));
  const o = await person('officer', ACCOUNTS.officer);
  const id = db.prepare('SELECT id FROM users WHERE email = ?').pluck().get(ACCOUNTS.officer);
  await o.open('/connect'); await o.see('Not available for your account');
  const row = db.prepare("SELECT name FROM sqlite_master WHERE name = 'officer_permissions'").get();
  assert.ok(row);
  const admin = TOKEN.admin; const list = await (await fetch(`${BASE}/api/admin/officers`, { headers: { Authorization: `Bearer ${admin}` } })).json();
  const mine = (list.officers || list).find(x => x.id === id);
  const saved = await fetch(`${BASE}/api/admin/officers/${id}`, { method: 'PUT', headers: { Authorization: `Bearer ${admin}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ permissions: { ...mine.permissions, manage_community: true } }) });
  assert.equal(saved.status, 200, await saved.text());
  await o.open('/connect/manage'); await o.see('Audit log');
  assert.ok(await o.run("[...document.querySelectorAll('.nav .nav-head')].some(n => /MESKC Connect/.test(n.textContent))"), 'the officer has the menu');
});

test('CU-12 no page threw an error', () => {
  const all = tabs.flatMap(([k, t]) => t.errors.map(e => `${k}: ${e}`));
  assert.deepEqual(all, []);
});
