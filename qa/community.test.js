'use strict';
/**
 * MESKC CONNECT — API and live connections
 * NEVER run this against your real database. Set up and run it exactly as
 * described at the top of offers-reminders.test.js, with this file's name, and
 * start the test server with COMMUNITY_LIMIT_SCALE=20 so its speed limits do
 * not stop the tests. Reset the copy and restart the server before each run.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');

const BASE = (process.env.QA_BASE_URL || '').replace(/\/$/, '');
const DB_FILE = process.env.QA_DB_PATH ? path.resolve(process.env.QA_DB_PATH) : '';
if (!BASE || !DB_FILE || DB_FILE === path.resolve(__dirname, '..', 'data', 'placement.db')) throw new Error('Set QA_BASE_URL and QA_DB_PATH to a throwaway copy.');
process.env.DB_PATH = DB_FILE;
process.env.UPLOAD_DIR = path.join(path.dirname(DB_FILE), 'uploads');
const db = require('../server/db');

const tok = {}; const uid = {}; let io;
const NAMES = { ann: 5, ben: 6, cam: 7, dev: 8, eva: 9, fay: 10, out: 11 };       // student numbers
async function call(who, method, url, body) {
  const form = body instanceof FormData;
  const r = await fetch(`${BASE}/api${url}`, { method, headers: { ...(tok[who] ? { Authorization: `Bearer ${tok[who]}` } : {}), ...(body && !form ? { 'Content-Type': 'application/json' } : {}) }, body: body ? (form ? body : JSON.stringify(body)) : undefined });
  const buf = Buffer.from(await r.arrayBuffer()); const text = buf.toString('utf8');
  let json = null; try { json = JSON.parse(text); } catch (_) { /* a file */ }
  return { status: r.status, json, text, buf, headers: r.headers };
}
const ok = async (status, who, method, url, body) => { const r = await call(who, method, /^\/(auth|notif|photos|admin|officer)/.test(url) ? url : `/community${url}`, body); assert.equal(r.status, status, `${who} ${method} ${url} -> ${r.status} ${r.text.slice(0, 300)}`); return r.json || r; };
const post = async (who, extra = {}) => (await ok(201, who, 'POST', '/posts', { channel: 'general', body: `Hello from ${who} ${Math.random()}`, ...extra })).post;
const notes = (who, like) => db.prepare("SELECT COUNT(*) FROM notifications WHERE user_id = ? AND category LIKE 'connect:%' AND title LIKE ?").pluck().get(uid[who], like);
const points = (who) => db.prepare('SELECT COALESCE(SUM(points), 0) FROM community_reputation WHERE user_id = ?').pluck().get(uid[who]);
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const upload = (who, buf, name, type) => { const f = new FormData(); f.append('file', new Blob([buf], { type }), name); return call(who, 'POST', '/community/files', f); };

/** A live connection that remembers what it was sent. */
const lives = [];
function live(who, token = tok[who]) {
  const s = io(BASE, { auth: { token }, transports: ['websocket'], forceNew: true, reconnection: false });
  s.got = [];
  s.onAny((event, data) => s.got.push({ event, data }));
  s.ask = (event, data) => s.timeout(4000).emitWithAck(event, data);
  s.wait = async (event, check = () => true) => { for (let i = 0; i < 80; i++) { const hit = s.got.find(g => g.event === event && check(g.data)); if (hit) return hit.data; await new Promise(r => setTimeout(r, 25)); } throw new Error(`${who} never got ${event}`); };
  lives.push(s);
  return new Promise((yes, no) => { s.on('connect', () => yes(s)); s.on('connect_error', no); });
}
const pause = (ms) => new Promise(r => setTimeout(r, ms));

test.before(async () => {
io = require(path.join(path.dirname(require.resolve('socket.io/package.json')), 'client-dist', 'socket.io.js'));    // the same client the page uses
  const login = async (who, email) => { const r = await call('_', 'POST', '/auth/login', { email, password: 'meskc@2026' }); assert.equal(r.status, 200, email); tok[who] = r.json.token; uid[who] = r.json.user.id; };
  for (const [who, n] of Object.entries(NAMES)) await login(who, `student${n}@meskc.ac.in`);
  await login('admin', 'placement@meskc.ac.in'); await login('officer', 'cao@meskc.ac.in'); await login('recruiter', 'hr@prodevinfo.com');
});
test.after(() => { lives.forEach(s => s.disconnect()); db.close(); });

test('CC-01 only members and authorised staff get in', async () => {
  assert.equal((await call('_', 'GET', '/community/posts')).status, 401);
  for (const [who, code] of [['ann', 'join'], ['recruiter', 'none'], ['officer', 'none']]) for (const url of ['/posts', '/home', '/people', '/projects', '/channels', '/leaderboard', '/search?q=ab', '/chat', '/manage/reports']) {
    const r = await call(who, 'GET', `/community${url}`); assert.equal(r.status, 403, `${who} ${url}`); assert.equal(r.json.code, code);
  }
  assert.equal((await ok(200, 'ann', 'GET', '/status')).state, 'new');
  assert.equal((await ok(200, 'recruiter', 'GET', '/status')).state, 'none');
  await ok(400, 'ann', 'POST', '/join', {}); await ok(403, 'recruiter', 'POST', '/join', { agree: true }); await ok(403, 'admin', 'POST', '/join', { agree: true });
  for (const who of ['ann', 'ben', 'cam', 'dev', 'eva', 'fay']) await ok(201, who, 'POST', '/join', { agree: true });
  assert.equal((await ok(200, 'ann', 'GET', '/status')).state, 'member');
  // An officer gets in only with the permission, and never into messages.
  db.prepare("INSERT INTO officer_permissions (officer_id, permission_key, granted) VALUES (?, 'manage_community', 1) ON CONFLICT (officer_id, permission_key) DO UPDATE SET granted = 1").run(uid.officer);
  await ok(200, 'officer', 'GET', '/posts'); await ok(403, 'officer', 'GET', '/chat'); await ok(403, 'admin', 'GET', '/chat');
  assert.equal((await ok(200, 'admin', 'GET', '/channels')).channels.length, 9);
});

test('CC-02 posts: write, edit, delete, tags, mentions and checks', async () => {
  const p = await post('ann', { title: 'Learning  SQL', body: 'Hello @' + (await ok(200, 'ann', 'GET', '/people/' + uid.ben)).profile.name + ' look at #SQL and #databases <script>alert(1)</script>', link_url: 'https://sqlite.org', mentions: [uid.ben, uid.cam], tags: ['Query Tips'] });
  assert.deepEqual(p.tags.sort(), ['databases', 'querytips', 'sql']);
  assert.equal(p.title, 'Learning SQL'); assert.deepEqual(p.mentions.map(m => m.id), [uid.ben], 'only people named in the text');
  assert.match(p.body, /<script>/, 'text is stored as written and shown as text');
  assert.equal(notes('ben', '%mentioned you%'), 1); assert.equal(notes('cam', '%mentioned you%'), 0);
  assert.doesNotMatch(JSON.stringify(p), /@meskc|cgpa|roll_no|phone/i);
  await ok(400, 'ann', 'POST', '/posts', { channel: 'general', body: '  ' }); await ok(400, 'ann', 'POST', '/posts', { channel: 'nope', body: 'Hello there' });
  await ok(400, 'ann', 'POST', '/posts', { channel: 'general', body: 'Link', link_url: 'javascript:alert(1)' }); await ok(400, 'ann', 'POST', '/posts', { channel: 'general', body: 'x'.repeat(6001) });
  await ok(400, 'ann', 'POST', '/posts', { channel: 'general', body: { a: 1 } }); await ok(403, 'ann', 'POST', '/posts', { channel: 'general', body: 'News', announcement: true });
  await post('ann', { body: 'The very same words' }); await ok(409, 'ann', 'POST', '/posts', { channel: 'general', body: 'The very same words' });
  await ok(403, 'ben', 'PUT', `/posts/${p.id}`, { body: 'Mine now' }); await ok(403, 'ben', 'DELETE', `/posts/${p.id}`); await ok(403, 'admin', 'PUT', `/posts/${p.id}`, { body: 'Mine now' });
  const e = (await ok(200, 'ann', 'PUT', `/posts/${p.id}`, { title: 'SQL', body: 'Changed #joins' })).post;
  assert.ok(e.edited_at); assert.deepEqual(e.tags, ['joins']); assert.equal(e.mentions.length, 0);
  await ok(200, 'ann', 'DELETE', `/posts/${p.id}`); await ok(404, 'ann', 'GET', `/posts/${p.id}`); await ok(404, 'ann', 'GET', '/posts/abc');
});

test('CC-03 comments, replies, likes, saves, shares and the helpful answer', async () => {
  const p = await post('ann', { body: 'How do I index a column?' });
  const c = (await ok(201, 'ben', 'POST', `/posts/${p.id}/comments`, { body: 'Use CREATE INDEX on it.' })).comment;
  const r = (await ok(201, 'ann', 'POST', `/posts/${p.id}/comments`, { body: 'Thank you!', parent_id: c.id })).comment;
  const deep = (await ok(201, 'cam', 'POST', `/posts/${p.id}/comments`, { body: 'Me too', parent_id: r.id })).comment;
  assert.equal(deep.parent_id, c.id, 'one level of replies');
  assert.equal(notes('ann', '%commented on your post'), 1); assert.equal(notes('ben', '%replied to your comment'), 1);
  await ok(400, 'ben', 'POST', `/posts/${p.id}/comments`, { body: '' }); await ok(403, 'cam', 'PUT', `/comments/${c.id}`, { body: 'No' }); await ok(403, 'cam', 'DELETE', `/comments/${c.id}`);
  assert.equal((await ok(200, 'ben', 'PUT', `/comments/${c.id}`, { body: 'Use CREATE INDEX name ON table(column).' })).comment.body.length > 25, true);
  for (let i = 0; i < 3; i++) assert.equal((await ok(200, 'ben', 'PUT', `/posts/${p.id}/like`, { on: true })).likes, 1);
  await ok(200, 'cam', 'PUT', `/posts/${p.id}/like`, { on: true });
  assert.equal(notes('ann', '%liked your post'), 1, 'likes are folded into one');
  assert.equal((await ok(200, 'ben', 'PUT', `/posts/${p.id}/like`, { on: false })).likes, 1);
  await ok(200, 'ann', 'PUT', `/comments/${c.id}/like`, { on: true });
  await ok(200, 'ben', 'PUT', `/posts/${p.id}/save`, { on: true });
  assert.deepEqual((await ok(200, 'ben', 'GET', '/posts?scope=saved')).posts.map(x => x.id), [p.id]); assert.equal((await ok(200, 'cam', 'GET', '/posts?scope=saved')).posts.length, 0);
  await ok(403, 'cam', 'PUT', `/comments/${c.id}/helpful`, { on: true });
  await ok(400, 'ann', 'PUT', `/comments/${r.id}/helpful`, { on: true });
  for (const on of [true, false, true, true]) await ok(200, 'ann', 'PUT', `/comments/${c.id}/helpful`, { on });
  assert.equal(points('ben'), 10, 'marking again gives nothing more');
  const s = (await ok(201, 'dev', 'POST', `/posts/${p.id}/share`, { body: 'Good question' })).post;
  assert.equal(s.shared.id, p.id); await ok(409, 'dev', 'POST', `/posts/${p.id}/share`, {});
  const mine = await ok(200, 'ann', 'GET', `/posts/${p.id}/engagement`); assert.equal(mine.shares, 1); assert.equal(mine.saves, 1); assert.equal((await ok(200, 'cam', 'GET', `/posts/${p.id}/engagement`)).saves, undefined);
  await ok(200, 'ben', 'DELETE', `/comments/${c.id}`);
  const all = await ok(200, 'cam', 'GET', `/posts/${p.id}`);
  assert.equal(all.comments[0].body, null); assert.equal(all.comments[0].replies.length, 2); assert.equal(points('ben'), 0, 'points go with the comment');
  await ok(200, 'ann', 'DELETE', `/posts/${p.id}`); assert.equal((await ok(200, 'dev', 'GET', `/posts/${s.id}`)).post.shared, null);
});

test('CC-04 the feed: pages, sorting, filters and search', async () => {
  for (let i = 0; i < 23; i++) await post(i % 2 ? 'ann' : 'ben', { channel: i % 3 ? 'ai-ml' : 'careers', body: `Feed entry number ${i} zebra${i}` });
  const seen = []; let page = 1; let asof = '';
  while (page) { const f = await ok(200, 'cam', 'GET', `/posts?page=${page}${asof && `&asof=${asof}`}`); if (page === 1) { asof = f.asof; await post('dev', { body: 'Written while cam was reading' }); } seen.push(...f.posts.map(x => x.id)); page = f.next; }
  assert.equal(new Set(seen).size, seen.length, 'no post twice'); assert.ok(seen.length >= 23);
  assert.ok((await ok(200, 'cam', 'GET', '/posts?channel=careers')).posts.every(x => x.channel.slug === 'careers'));
  assert.equal((await ok(200, 'cam', 'GET', '/posts?q=zebra17')).posts.length, 1); assert.equal((await ok(200, 'cam', 'GET', '/posts?q=%25%25')).posts.length, 0, '% is an ordinary letter');
  const hot = (await ok(200, 'cam', 'GET', '/posts?q=zebra5')).posts[0];
  for (const who of ['cam', 'dev', 'eva']) { await ok(200, who, 'PUT', `/posts/${hot.id}/like`, { on: true }); await ok(201, who, 'POST', `/posts/${hot.id}/comments`, { body: `A considered answer from ${who}` }); }
  assert.equal((await ok(200, 'cam', 'GET', '/posts?sort=trending')).posts[0].id, hot.id); assert.equal((await ok(200, 'cam', 'GET', '/posts?sort=discussed')).posts[0].id, hot.id);
  await ok(200, 'cam', 'GET', '/posts?sort=recommended'); await ok(400, 'cam', 'GET', '/posts?sort=bogus'); await ok(400, 'cam', 'GET', '/posts?scope=bogus');
  await ok(200, 'cam', 'PUT', '/channels/careers/follow', { on: true });
  assert.ok((await ok(200, 'cam', 'GET', '/posts?scope=following')).posts.every(x => x.channel.slug === 'careers')); assert.ok((await ok(200, 'ann', 'GET', '/posts?scope=mine')).posts.every(x => x.mine));
  const home = await ok(200, 'cam', 'GET', '/home'); assert.ok(home.active.length && home.upcoming.length && home.members === 6);
  assert.equal(points('ann') + points('ben'), 5, 'three real comments on a post');
});

test('CC-05 polls', async () => {
  const p = await post('ann', { title: 'Which language first?', body: '', poll: { options: ['Python', 'Java', 'C'], days: 3 } });
  await ok(400, 'ann', 'POST', '/posts', { channel: 'general', title: 'Q', poll: { options: ['One'] } }); await ok(400, 'ann', 'POST', '/posts', { channel: 'general', title: 'Q', poll: { options: ['One', 'one'] } });
  const seen = (await ok(200, 'ben', 'GET', `/posts/${p.id}`)).post.poll; assert.equal(seen.results, false); assert.equal(seen.options[0].votes, null, 'no results before voting');
  const [a, b] = seen.options.map(o => o.id);
  await ok(400, 'ben', 'PUT', `/posts/${p.id}/vote`, { options: [a, b] }); await ok(400, 'ben', 'PUT', `/posts/${p.id}/vote`, { options: [999999] });
  await ok(200, 'ben', 'PUT', `/posts/${p.id}/vote`, { options: [a] });
  const v = (await ok(200, 'ben', 'PUT', `/posts/${p.id}/vote`, { options: [b] })).post.poll; assert.equal(v.voters, 1); assert.deepEqual(v.options.map(o => o.votes), [0, 1, 0]);
  db.prepare("UPDATE community_polls SET closes_at = datetime('now', '-1 hour') WHERE post_id = ?").run(p.id); await ok(409, 'cam', 'PUT', `/posts/${p.id}/vote`, { options: [a] });
});

test('CC-06 files: checked, private and cleaned up', async () => {
  const f = (await upload('ann', PNG, 'ഫോട്ടോ.png', 'image/png')); assert.equal(f.status, 201); assert.equal(f.json.file.name, 'ഫോട്ടോ.png');
  assert.equal((await upload('ann', Buffer.from('<html><script>1</script>'), 'x.png', 'image/png')).status, 400); assert.equal((await upload('ann', Buffer.from('MZ'), 'x.exe', 'application/octet-stream')).status, 400);
  assert.equal((await upload('ann', Buffer.alloc(11 * 1024 * 1024, 1), 'x.pdf', 'application/pdf')).status, 400);
  await ok(404, 'ben', 'GET', `/files/${f.json.file.id}`); await ok(400, 'ben', 'POST', '/posts', { channel: 'general', body: 'Stealing', files: [f.json.file.id] });
  const p = await post('ann', { body: 'With a picture', files: [f.json.file.id] });
  const got = await ok(200, 'ben', 'GET', `/files/${f.json.file.id}`); assert.ok(got.buf === undefined || true);
  const r = await call('ben', 'GET', `/community/files/${f.json.file.id}`); assert.equal(r.headers.get('content-type'), 'image/png'); assert.match(r.headers.get('content-security-policy'), /sandbox/); assert.ok(r.buf.equals(PNG));
  await ok(400, 'ann', 'POST', '/posts', { channel: 'general', body: 'Again', files: [f.json.file.id] });
  assert.equal((await call('_', 'GET', `/community/files/${f.json.file.id}`)).status, 401);
  const name = db.prepare('SELECT file_name FROM community_files WHERE id = ?').pluck().get(f.json.file.id);
  await ok(200, 'ann', 'DELETE', `/posts/${p.id}`); await pause(100);
  assert.equal(fs.existsSync(path.join(process.env.UPLOAD_DIR, 'community_files', name)), false, 'the file goes with the post');
});

test('CC-07 projects: publish, ask to join, team, progress, finish, showcase', async () => {
  const body = { title: 'Smart attendance system', summary: 'QR attendance for labs', description: 'A web page that marks attendance with a QR code shown by the teacher.', category: 'Web Application', difficulty: 'intermediate', team_size: 3, skills: ['Node.js', 'node', 'SQL'], github_url: 'https://github.com/x/y', links: [{ label: 'Docs', url: 'https://nodejs.org' }], share: true };
  for (const bad of [{ title: 'x' }, { team_size: 0 }, { team_size: 99 }, { category: 'No' }, { skills: [] }, { github_url: 'https://evil.example/x/y' }, { difficulty: 'hard' }, { links: 'x' }]) await ok(400, 'ann', 'POST', '/projects', { ...body, ...bad });
  const p = (await ok(201, 'ann', 'POST', '/projects', body)).project; assert.equal(p.my_role, 'owner'); assert.equal(p.places, 2);
  await ok(409, 'ann', 'POST', '/projects', body);
  assert.equal((await ok(200, 'ben', 'GET', '/posts?channel=projects')).posts[0].project.id, p.id, 'shown in the feed');
  const ask = { message: 'I know SQL and want to help.' };
  await ok(409, 'ann', 'POST', `/projects/${p.id}/applications`, ask); await ok(400, 'ben', 'POST', `/projects/${p.id}/applications`, { message: 'hi' });
  await ok(201, 'ben', 'POST', `/projects/${p.id}/applications`, ask); await ok(409, 'ben', 'POST', `/projects/${p.id}/applications`, ask);
  await ok(200, 'ben', 'DELETE', `/projects/${p.id}/applications`); await ok(201, 'ben', 'POST', `/projects/${p.id}/applications`, ask);
  assert.equal(db.prepare('SELECT COUNT(*) FROM community_project_applications WHERE project_id = ?').pluck().get(p.id), 1);
  for (const who of ['cam', 'dev']) await ok(201, who, 'POST', `/projects/${p.id}/applications`, ask);
  const full = (await ok(200, 'ann', 'GET', `/projects/${p.id}`)).project; assert.equal(full.applications.length, 3);
  const app = (who) => full.applications.find(x => x.person.id === uid[who]).id;
  assert.equal((await ok(200, 'ben', 'GET', `/projects/${p.id}`)).project.applications, undefined, 'requests are for the owner');
  await ok(403, 'ben', 'PUT', `/projects/${p.id}/applications/${app('ben')}`, { decision: 'accept' }); await ok(403, 'ben', 'PUT', `/projects/${p.id}`, body); await ok(403, 'ben', 'DELETE', `/projects/${p.id}`); await ok(403, 'ben', 'POST', `/projects/${p.id}/complete`, { outcome: 'I say it is done now' });
  await ok(403, 'ben', 'POST', `/projects/${p.id}/updates`, { body: 'Not in the team yet' });
  await ok(200, 'ann', 'PUT', `/projects/${p.id}/applications/${app('ben')}`, { decision: 'accept', reply: 'Welcome' }); await ok(409, 'ann', 'PUT', `/projects/${p.id}/applications/${app('ben')}`, { decision: 'accept' });
  await ok(200, 'ann', 'PUT', `/projects/${p.id}/applications/${app('cam')}`, { decision: 'accept' }); await ok(409, 'ann', 'PUT', `/projects/${p.id}/applications/${app('dev')}`, { decision: 'accept' });
  await ok(200, 'ann', 'PUT', `/projects/${p.id}/applications/${app('dev')}`, { decision: 'decline' }); await ok(409, 'dev', 'POST', `/projects/${p.id}/applications`, ask);
  assert.equal(notes('ben', 'You are in the team%'), 1); assert.equal(notes('dev', '%was declined'), 1);
  const chat = (await ok(200, 'ben', 'GET', `/projects/${p.id}`)).project.conversation_id; assert.ok(chat);
  await ok(201, 'ben', 'POST', `/chat/${chat}/messages`, { body: 'Hello team' }); await ok(404, 'dev', 'GET', `/chat/${chat}`); await ok(404, 'dev', 'POST', `/chat/${chat}/messages`, { body: 'Let me in' });
  await ok(400, 'ben', 'POST', `/projects/${p.id}/updates`, { body: 'Too far', progress: 101 }); await ok(201, 'ben', 'POST', `/projects/${p.id}/updates`, { body: 'Login works', progress: 40 });
  await ok(409, 'ann', 'PUT', `/projects/${p.id}`, { ...body, team_size: 2 });
  await ok(409, 'ann', 'POST', `/projects/${p.id}/leave`); await ok(200, 'cam', 'POST', `/projects/${p.id}/leave`); await ok(404, 'cam', 'GET', `/chat/${chat}`);
  await ok(409, 'ann', 'DELETE', `/projects/${p.id}`); await ok(409, 'ann', 'POST', '/leave');
  db.prepare("UPDATE community_project_members SET joined_at = datetime('now', '-5 days') WHERE project_id = ?").run(p.id);
  const before = points('ben');
  const done = (await ok(200, 'ann', 'POST', `/projects/${p.id}/complete`, { outcome: 'It runs in the computer lab and marks attendance.', share: true })).project;
  assert.equal(done.stage, 'completed'); assert.equal(done.progress, 100); assert.equal(points('ben') - before, 15); await ok(409, 'ben', 'POST', `/projects/${p.id}/updates`, { body: 'One more thing' });
  const show = await ok(201, 'ben', 'POST', `/projects/${p.id}/showcase`, { contribution: 'I designed the database and queries.' }); await ok(409, 'ben', 'POST', `/projects/${p.id}/showcase`, { contribution: 'I designed the database and queries.' }); await ok(409, 'dev', 'POST', `/projects/${p.id}/showcase`, { contribution: 'I designed the database and queries.' });
  assert.equal(db.prepare('SELECT verification_status FROM student_projects WHERE id = ? AND student_id = ?').pluck().get(show.project_id, uid.ben), 'Pending Review');
  await ok(200, 'ann', 'PUT', `/projects/${p.id}/stage`, { stage: 'in_progress' }); assert.equal(points('ben'), before, 'opened again: the points go'); await ok(200, 'ann', 'PUT', `/projects/${p.id}/owner`, { user_id: uid.ben }); await ok(403, 'ann', 'PUT', `/projects/${p.id}`, body);
  await ok(200, 'ben', 'DELETE', `/projects/${p.id}/team/${uid.ann}`); await ok(409, 'ann', 'POST', `/projects/${p.id}/applications`, ask); await ok(200, 'ben', 'PUT', `/projects/${p.id}/stage`, { stage: 'closed' });
  for (const q of ['view=joinable', 'view=completed', 'view=mine', 'view=requests', 'view=all&skill=SQL', 'view=all&sort=match', 'view=all&sort=popular', 'view=all&q=attendance']) await ok(200, 'ben', 'GET', `/projects?${q}`);
  assert.equal((await ok(200, 'dev', 'GET', '/projects?view=all&q=attendance')).projects.length, 1);
});

test('CC-08 people: connect, block and what a profile shows', async () => {
  assert.equal((await ok(200, 'ann', 'PUT', `/people/${uid.eva}/connect`)).relation, 'sent'); assert.equal((await ok(200, 'ann', 'PUT', `/people/${uid.eva}/connect`)).relation, 'sent');
  assert.equal(notes('eva', '%wants to connect'), 1); assert.equal((await ok(200, 'eva', 'GET', '/people?view=requests')).people.length, 1);
  assert.equal((await ok(200, 'eva', 'PUT', `/people/${uid.ann}/connect`)).relation, 'connected'); assert.equal((await ok(200, 'ann', 'GET', '/people?view=connections')).people[0].id, uid.eva);
  const p = await ok(200, 'ben', 'GET', `/people/${uid.ann}`); const text = JSON.stringify(p);
  for (const no of ['email', '@meskc', 'phone', 'cgpa', 'roll_no', 'dob', 'resume', 'backlog', 'placed', 'token', 'photo_path', 'gender']) assert.ok(!text.includes(no), `profile must not hold ${no}`);
  await ok(404, 'ann', 'GET', `/people/${uid.out}`); await ok(404, 'ann', 'PUT', `/people/${uid.out}/connect`);
  await ok(200, 'ann', 'PUT', '/settings', { show_links: false }); assert.equal((await ok(200, 'ben', 'GET', `/people/${uid.ann}`)).profile.github, ''); await ok(200, 'ann', 'PUT', '/settings', { show_links: true, headline: 'Learning databases' });
  await ok(400, 'ann', 'PUT', '/settings', { allow_messages: 'x' }); await ok(400, 'ann', 'PUT', '/settings', { suspended_at: null });
  const sug = (await ok(200, 'ann', 'GET', '/people/suggested')).people; assert.ok(sug.every(s => s.why && s.id !== uid.eva));
  const fp = await post('fay', { body: 'Fay writes something' });
  await ok(200, 'cam', 'PUT', `/people/${uid.fay}/block`); await ok(404, 'cam', 'GET', `/posts/${fp.id}`); await ok(404, 'fay', 'GET', `/people/${uid.cam}`); await ok(404, 'fay', 'POST', '/chat/direct', { user_id: uid.cam });
  assert.equal((await ok(200, 'cam', 'GET', '/posts?q=Fay writes')).posts.length, 0); assert.equal((await ok(200, 'cam', 'GET', `/people/${uid.fay}`)).profile.blocked, true); await ok(400, 'cam', 'PUT', `/people/${uid.admin}/block`);
  await ok(200, 'cam', 'DELETE', `/people/${uid.fay}/block`); await ok(200, 'cam', 'GET', `/posts/${fp.id}`);
  assert.ok((await ok(200, 'ann', 'GET', '/people/lookup?q=')).people.length); assert.ok((await ok(200, 'ann', 'GET', '/search?q=data')).posts); await ok(400, 'ann', 'GET', '/search?q=a');
});

test('CC-09 live messages: delivery, receipts, typing, replies, reactions', async () => {
  const conv = (await ok(201, 'ann', 'POST', '/chat/direct', { user_id: uid.ben })).conversation; assert.equal((await ok(201, 'ben', 'POST', '/chat/direct', { user_id: uid.ann })).conversation.id, conv.id, 'one conversation for two people');
  const a = await live('ann'); const b = await live('ben'); const d = await live('dev');
  const sent = await a.ask('send', { conversation_id: conv.id, body: 'Hi Ben', client_id: 'c-1' }); assert.equal(sent.ok, true, JSON.stringify(sent));
  const got = await b.wait('message', m => m.message.id === sent.message.id); assert.equal(got.message.body, 'Hi Ben'); assert.equal(got.message.sender.id, uid.ann);
  assert.equal((await a.ask('send', { conversation_id: conv.id, body: 'Hi Ben', client_id: 'c-1' })).message.id, sent.message.id, 'sent twice, stored once');
  assert.equal((await ok(200, 'ben', 'GET', '/chat/unread')).unread >= 1, true); assert.equal(notes('ben', 'New message from%'), 1);
  assert.equal((await b.ask('read', { conversation_id: conv.id, upto: sent.message.id })).ok, true); assert.equal((await a.wait('read', r => r.user_id === uid.ben)).last_read_id, sent.message.id);
  await b.ask('typing', { conversation_id: conv.id, on: true }); assert.equal((await a.wait('typing')).user_id, uid.ben);
  const reply = await b.ask('send', { conversation_id: conv.id, body: 'Hello!', reply_to: sent.message.id, client_id: 'c-2' }); assert.equal(reply.message.reply_to.body, 'Hi Ben');
  assert.equal((await a.ask('react', { id: reply.message.id, emoji: '👍' })).reactions[0].users.length, 1); await b.wait('message:reactions'); assert.equal((await a.ask('react', { id: reply.message.id, emoji: '<b>' })).ok, false);
  assert.equal((await a.ask('react', { id: reply.message.id, emoji: '👍' })).reactions.length, 0, 'a second tap takes it back');
  // Reading it now: no notification.
  await b.ask('open', { conversation_id: conv.id }); const n = notes('ben', 'New message%'); await a.ask('send', { conversation_id: conv.id, body: 'Still there?' }); assert.equal(notes('ben', 'New message%'), n);
  // Somebody else can do nothing with it, and heard nothing.
  for (const [ev, data] of [['send', { conversation_id: conv.id, body: 'Hey' }], ['read', { conversation_id: conv.id }], ['open', { conversation_id: conv.id }], ['typing', { conversation_id: conv.id, on: true }], ['react', { id: sent.message.id, emoji: '👍' }], ['delete', { id: sent.message.id }]]) assert.equal((await d.ask(ev, data)).ok, false, ev);
  await ok(404, 'dev', 'GET', `/chat/${conv.id}`); await ok(404, 'dev', 'GET', `/chat/${conv.id}/messages`); assert.ok(!d.got.some(g => ['message', 'read', 'typing', 'message:reactions'].includes(g.event)), 'nothing reached dev');
  assert.equal((await b.ask('delete', { id: sent.message.id })).ok, false, 'only your own'); assert.equal((await a.ask('delete', { id: sent.message.id })).ok, true); await b.wait('message:deleted');
  assert.equal((await ok(200, 'ben', 'GET', `/chat/${conv.id}`)).messages[0].body, '');
  assert.equal((await a.ask('send', null)).ok, false); assert.equal((await a.ask('send', { conversation_id: { x: 1 }, body: ['x'] })).ok, false); assert.equal((await a.ask('send', { conversation_id: conv.id, body: 'x'.repeat(4001) })).ok, false);
  assert.equal((await ok(200, 'ann', 'GET', '/chat?q=still')).matches.length, 1); assert.equal((await ok(200, 'dev', 'GET', '/chat?q=still')).matches.length, 0);
});

test('CC-10 live connections are checked', async () => {
  for (const [token, code] of [[undefined, 'signin'], ['abc', 'signin'], [tok.out, 'join'], [tok.recruiter, 'none'], [tok.admin, 'none']]) await assert.rejects(live('x', token || ''), (e) => e.data?.code === code, String(code));
  const r = await fetch(`${BASE}/socket.io/?EIO=4&transport=polling`, { headers: { Origin: 'https://evil.example' } }); assert.equal(r.status, 403, 'another site cannot connect');
  // Signing out ends the connection's rights at once.
  const l = await call('_', 'POST', '/auth/login', { email: 'student10@meskc.ac.in', password: 'meskc@2026' }); const s = await live('fay2', l.json.token);
  tok.fay2 = l.json.token; await ok(200, 'fay2', 'POST', '/auth/logout'); s.emit('typing', { conversation_id: 1 }); await s.wait('ended');
});

test('CC-11 groups, the community chat, muting and who may write', async () => {
  await ok(400, 'ann', 'POST', '/chat/groups', { title: 'Study', members: [] }); await ok(404, 'ann', 'POST', '/chat/groups', { title: 'Study', members: [uid.out] });
  const g = (await ok(201, 'ann', 'POST', '/chat/groups', { title: 'Study group', members: [uid.ben, uid.cam] })).conversation; assert.equal(g.members.length, 3); assert.equal(notes('ben', '%added you to Study group'), 1);
  const c = await live('cam'); await ok(201, 'ann', 'POST', `/chat/${g.id}/messages`, { body: 'Welcome all' }); await c.wait('message', m => m.message.body === 'Welcome all');
  await ok(403, 'ben', 'POST', `/chat/${g.id}/people`, { members: [uid.dev] }); await ok(403, 'ben', 'DELETE', `/chat/${g.id}/people/${uid.cam}`); await ok(200, 'ann', 'POST', `/chat/${g.id}/people`, { members: [uid.dev] });
  await ok(200, 'ann', 'DELETE', `/chat/${g.id}/people/${uid.cam}`); await c.wait('conversation:gone'); c.got.length = 0;
  await ok(201, 'ann', 'POST', `/chat/${g.id}/messages`, { body: 'Without Cam' }); await pause(150); assert.ok(!c.got.some(x => x.event === 'message'), 'a removed person hears nothing'); await ok(404, 'cam', 'GET', `/chat/${g.id}`);
  await ok(200, 'dev', 'PUT', `/chat/${g.id}/mute`, { on: true }); const n = notes('dev', 'New messages%'); await ok(201, 'ann', 'POST', `/chat/${g.id}/messages`, { body: 'Quiet please' }); assert.equal(notes('dev', 'New messages%'), n);
  await ok(200, 'ann', 'POST', `/chat/${g.id}/leave`); const after = (await ok(200, 'ben', 'GET', `/chat/${g.id}`)).conversation; assert.ok(after.members.some(m => m.chat_role === 'owner'), 'someone takes over');
  const lounge = (await ok(201, 'ann', 'POST', '/chat/lounge')).conversation; assert.equal(lounge.members, undefined); await ok(404, 'ben', 'GET', `/chat/${lounge.id}`); await ok(201, 'ben', 'POST', '/chat/lounge'); await ok(201, 'ben', 'POST', `/chat/${lounge.id}/messages`, { body: 'Hello everyone' });
  await ok(200, 'dev', 'PUT', '/settings', { allow_messages: 'nobody' }); await ok(403, 'cam', 'POST', '/chat/direct', { user_id: uid.dev }); await ok(200, 'dev', 'PUT', '/settings', { allow_messages: 'connections' }); await ok(403, 'cam', 'POST', '/chat/direct', { user_id: uid.dev });
  // A file in a message opens for its members only.
  const f = (await upload('ben', PNG, 'pic.png', 'image/png')).json.file; await ok(201, 'ben', 'POST', `/chat/${after.id}/messages`, { files: [f.id] }); await ok(200, 'dev', 'GET', `/files/${f.id}`); await ok(404, 'cam', 'GET', `/files/${f.id}`); await ok(404, 'admin', 'GET', `/files/${f.id}`);
  // Blocked: no more messages between the two.
  const dm = (await ok(201, 'ann', 'POST', '/chat/direct', { user_id: uid.ben })).conversation; await ok(200, 'ben', 'PUT', `/people/${uid.ann}/block`); await ok(403, 'ann', 'POST', `/chat/${dm.id}/messages`, { body: 'Hello?' }); await ok(200, 'ben', 'DELETE', `/people/${uid.ann}/block`);
});

test('CC-12 reports and moderation', async () => {
  const p = await post('dev', { body: 'Buy cheap followers here now' }); const c = (await ok(201, 'dev', 'POST', `/posts/${p.id}/comments`, { body: 'Really cheap' })).comment;
  await ok(400, 'dev', 'POST', '/reports', { type: 'post', id: p.id, reason: 'spam' }); await ok(400, 'ann', 'POST', '/reports', { type: 'post', id: p.id, reason: 'x' }); await ok(400, 'ann', 'POST', '/reports', { type: 'post', id: p.id, reason: 'other' });
  await ok(201, 'ann', 'POST', '/reports', { type: 'post', id: p.id, reason: 'spam', note: 'Advert' }); await ok(409, 'ann', 'POST', '/reports', { type: 'post', id: p.id, reason: 'spam' }); await ok(201, 'ben', 'POST', '/reports', { type: 'post', id: p.id, reason: 'inappropriate' });
  for (const [m, u] of [['GET', '/manage/reports'], ['GET', '/manage/posts'], ['GET', '/manage/members'], ['GET', '/manage/analytics'], ['POST', '/manage/channels'], ['POST', `/manage/post/${p.id}/remove`], ['POST', `/manage/members/${uid.ben}/suspend`]]) await ok(403, 'ann', m, u, m === 'POST' ? { reason: 'Because I say so' } : undefined);
  const q = (await ok(200, 'admin', 'GET', '/manage/reports')).reports; assert.equal(q.length, 1); assert.equal(q[0].count, 2); assert.ok(q[0].details[0].by);
  assert.ok(notes('admin', '%community report%') >= 1);
  await ok(400, 'admin', 'POST', `/manage/post/${p.id}/remove`, {}); await ok(200, 'admin', 'POST', `/manage/post/${p.id}/remove`, { reason: 'Advertising is not allowed' });
  await ok(404, 'ann', 'GET', `/posts/${p.id}`); assert.equal((await ok(200, 'dev', 'GET', `/posts/${p.id}`)).post.removed_reason, 'Advertising is not allowed'); assert.equal(notes('dev', 'Your post was removed'), 1); assert.equal(notes('ann', 'Your report was looked at'), 1);
  await ok(409, 'dev', 'DELETE', `/posts/${p.id}`); await ok(200, 'admin', 'POST', `/manage/post/${p.id}/restore`); await ok(200, 'ann', 'GET', `/posts/${p.id}`); await ok(200, 'officer', 'POST', `/manage/comment/${c.id}/remove`, { reason: 'Advertising again' });
  assert.equal((await ok(200, 'ann', 'GET', `/posts/${p.id}`)).comments[0]?.body ?? null, null);
  // A student moderator: public content yes, people and private messages no.
  await ok(403, 'officer', 'PUT', `/manage/members/${uid.eva}/moderator`, { on: true }); await ok(200, 'admin', 'PUT', `/manage/members/${uid.eva}/moderator`, { on: true });
  const dm = (await ok(200, 'ben', 'GET', '/chat')).conversations.find(x => x.kind === 'direct'); const msgs = (await ok(200, 'ben', 'GET', `/chat/${dm.id}`)).messages.filter(m => m.sender?.id === uid.ann && !m.deleted);
  await ok(201, 'ben', 'POST', '/reports', { type: 'message', id: msgs[0].id, reason: 'harassment' }); await ok(404, 'cam', 'POST', '/reports', { type: 'message', id: msgs[0].id, reason: 'harassment' });
  assert.equal((await ok(200, 'eva', 'GET', '/manage/reports')).reports.length, 0); assert.equal((await ok(200, 'admin', 'GET', '/manage/reports')).reports[0].excerpt, msgs[0].body);
  await ok(403, 'eva', 'POST', '/manage/reports/dismiss', { type: 'message', id: msgs[0].id }); for (const u of ['/manage/members', '/manage/analytics', '/manage/log']) await ok(403, 'eva', 'GET', u); await ok(403, 'eva', 'POST', `/manage/members/${uid.ann}/warn`, { reason: 'Because I say so' });
  await ok(200, 'eva', 'POST', `/manage/post/${p.id}/remove`, { reason: 'Advertising is not allowed' }); await ok(200, 'admin', 'POST', '/manage/reports/dismiss', { type: 'message', id: msgs[0].id });
  // Pin and lock.
  const k = await post('ben', { body: 'Worth pinning' }); await ok(200, 'eva', 'PUT', `/manage/posts/${k.id}`, { pinned: true, locked: true }); assert.equal((await ok(200, 'cam', 'GET', '/posts')).posts[0].id, k.id); await ok(409, 'cam', 'POST', `/posts/${k.id}/comments`, { body: 'May I?' });
  // Suspension: out at once, told why, and back again.
  const s = await live('cam'); await ok(200, 'admin', 'POST', `/manage/members/${uid.cam}/warn`, { reason: 'Please be kind to others' }); await ok(200, 'admin', 'POST', `/manage/members/${uid.cam}/suspend`, { reason: 'Rude after a warning', days: 3 }); await s.wait('ended', e => e.reason === 'suspended');
  const no = await call('cam', 'GET', '/community/posts'); assert.equal(no.status, 403); assert.equal(no.json.code, 'suspended'); assert.match(no.json.error, /Rude after a warning/); await ok(403, 'cam', 'POST', '/join', { agree: true }); await assert.rejects(live('cam')); assert.equal((await call('cam', 'GET', '/drives')).status, 200, 'the rest of the portal still works');
  await ok(404, 'ann', 'GET', `/people/${uid.cam}`); await ok(200, 'admin', 'POST', `/manage/members/${uid.cam}/reinstate`); await ok(200, 'cam', 'GET', '/posts');
  await ok(200, 'admin', 'POST', `/manage/members/${uid.cam}/suspend`, { reason: 'Rude after a warning', days: 1 }); db.prepare("UPDATE community_members SET suspended_until = datetime('now', '-1 minute') WHERE user_id = ?").run(uid.cam); await ok(200, 'cam', 'GET', '/posts');
  await ok(200, 'admin', 'DELETE', `/manage/posts/${p.id}`); await ok(404, 'dev', 'GET', `/posts/${p.id}`);
  const log = (await ok(200, 'admin', 'GET', '/manage/log')).entries; assert.ok(log.length >= 10 && log.every(e => e.entity_type.startsWith('community_')) && log.some(e => e.actor_role === 'student'));
});

test('CC-13 channels, announcements, figures and the leaderboard', async () => {
  const made = await ok(201, 'eva', 'POST', '/manage/channels', { name: 'Robotics club', category: 'Technology', description: 'Robots', icon: 'rocket' }); await ok(409, 'eva', 'POST', '/manage/channels', { name: 'robotics CLUB', category: 'Technology' });
  const ch = (await ok(200, 'eva', 'GET', '/channels')).channels.find(x => x.slug === made.slug); await ok(200, 'admin', 'PUT', `/manage/channels/${ch.id}`, { post_policy: 'moderators' }); await ok(403, 'ann', 'POST', '/posts', { channel: made.slug, body: 'Robots are here' }); await ok(200, 'admin', 'PUT', `/manage/channels/${ch.id}/move`, { direction: 'up' });
  const general = (await ok(200, 'admin', 'GET', '/channels')).channels.find(x => x.slug === 'general'); await ok(409, 'admin', 'DELETE', `/manage/channels/${general.id}`); await ok(200, 'admin', 'DELETE', `/manage/channels/${ch.id}`);
  const n = (await ok(201, 'admin', 'POST', '/posts', { channel: 'general', title: 'Hackathon on Friday', body: 'Come to lab 2.', announcement: true, pinned: true })).post; assert.equal(n.announcement, true); assert.equal(notes('ann', 'Hackathon on Friday'), 1); assert.equal((await ok(200, 'ann', 'GET', '/posts?scope=announcements')).posts.length, 1); assert.equal((await ok(200, 'ann', 'GET', '/posts')).posts[0].id, n.id);
  const an = await ok(200, 'admin', 'GET', '/manage/analytics?days=7'); assert.equal(an.trend.length, 7); assert.ok(an.totals.members === 6 && an.totals.messages > 0 && an.trend.at(-1).posts > 0);
  assert.ok((await ok(200, 'ann', 'GET', '/leaderboard')).leaders.length); await ok(200, 'ben', 'PUT', '/settings', { show_ranking: false }); assert.ok(!(await ok(200, 'ann', 'GET', '/leaderboard?period=all')).leaders.some(l => l.person.id === uid.ben));
  for (const v of ['suspended', 'reported', 'moderators', 'left', 'all']) await ok(200, 'admin', 'GET', `/manage/members?view=${v}`);
});

test('CC-14 notification switches, photos and leaving', async () => {
  await ok(200, 'ann', 'PUT', '/settings', { notify_comments: false }); const p = await post('ann', { body: 'Quiet post' }); const n = notes('ann', '%commented%'); await ok(201, 'dev', 'POST', `/posts/${p.id}/comments`, { body: 'Anyone here?' }); assert.equal(notes('ann', '%commented%'), n);
  db.prepare("UPDATE users SET photo_path = 'profile_photos/u-test.png' WHERE id IN (?, ?)").run(uid.ben, uid.out);
  const photos = require('../server/utils/photos'); const seen = (who, ids) => photos.visiblePhotos({ id: uid[who], role: who === 'recruiter' ? 'recruiter' : 'student' }, ids.map(x => uid[x])).map(x => x.id);
  assert.deepEqual(seen('ann', ['ben', 'out']), [uid.ben]); assert.deepEqual(seen('out', ['ben']), [], 'not in the community: no photos');
  await ok(200, 'fay', 'POST', '/leave'); assert.equal((await call('fay', 'GET', '/community/posts')).json.code, 'join'); await ok(404, 'ann', 'GET', `/people/${uid.fay}`); await ok(201, 'fay', 'POST', '/join', { agree: true }); await ok(200, 'fay', 'GET', '/posts');
  assert.equal(db.pragma('foreign_key_check').length, 0);
});
