'use strict';
/**
 * Fills MESKC CONNECT with demo content from 26 of the demonstration students.
 *
 * Everything goes through the community's own functions, in order of time, with
 * the clock of this database connection set to each moment. So points, limits,
 * notifications and permissions are the ones a real student would get.
 *
 * A backup and a list of everything added are kept in data/demo-community, for
 * revert.js. DB_PATH and UPLOAD_DIR decide which portal is filled.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Database = require('better-sqlite3');
const db = require('../../server/db');
const C = require('../../server/utils/community/core');
const P = require('../../server/utils/community/posts');
const J = require('../../server/utils/community/projects');
const Chat = require('../../server/utils/community/chat');
const D = require('../../server/utils/community/discover');
const F = require('../../server/utils/community/files');
const { COMMUNITY_FILES_DIR } = require('../../server/middleware/upload');
const POSTS = require('./posts');
const PROJECTS = require('./projects');
const CHATS = require('./chats');
const PEOPLE = require('./people');

const DIR = path.join(path.dirname(db.name), 'demo-community');
const LIST = path.join(DIR, 'manifest.json');
// Tables whose new rows are found again by their number.
const NUMBERED = ['community_projects', 'community_posts', 'community_comments', 'community_conversations', 'community_messages', 'community_files', 'community_likes', 'community_reputation', 'community_project_applications', 'community_project_updates', 'notifications'];

/* ---------------------------------------------------------------- clock */
const plain = new Database(':memory:');
const asked = new Map();
let clock = null;
for (const f of ['datetime', 'date', 'strftime']) {
  db.function(f, { varargs: true }, (...a) => {
    const key = `${f}${a.length}`;
    if (!asked.has(key)) asked.set(key, plain.prepare(`SELECT ${f}(${a.map(() => '?').join(', ')})`).pluck());
    return asked.get(key).get(...a.map(x => (clock && x === 'now' ? clock : x)));
  });
}
const NOW = Date.now();
const MIN = 60000;
const IST = 330 * MIN;
// "Day 0" is today, or yesterday when today's last demo message would still lie ahead.
const today = Math.floor((NOW + IST) / 86400000) * 86400000 - IST;
const base = NOW - today > 19 * 60 * MIN ? today : today - 86400000;
const at = (day, time) => { const [h, m] = time.split(':').map(Number); return base - day * 86400000 + (h * 60 + m) * MIN; };
const stamp = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');

/** The same choices every time, so a rehearsal shows what the portal will get. */
let seed = 20261228;
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (from, n) => from.map(x => [random(), x]).sort((x, y) => x[0] - y[0]).slice(0, n).map(x => x[1]);

/* ------------------------------------------------------------------ plan */
const numbers = Object.keys(PEOPLE.headlines).map(Number);
const users = new Map(numbers.map(n => [n, db.prepare("SELECT * FROM users WHERE email = ? AND role = 'student' AND status = 'active' AND is_demo = 1").get(`student${n}@meskc.ac.in`)]));
const who = (n) => C.access(users.get(n));
const uid = (n) => users.get(n).id;
const named = (text) => ({ body: text.replace(/@\{(\d+)\}/g, (_, n) => `@${users.get(Number(n)).name}`), mentions: [...text.matchAll(/@\{(\d+)\}/g)].map(m => uid(Number(m[1]))) });
const steps = [];
const step = (ms, run) => steps.push({ ms: Math.min(ms, NOW - 2 * MIN - (steps.length % 50) * 1000), n: steps.length, run });
const ids = { post: {}, project: {}, comment: {}, line: {}, chat: {} };
const copied = [];

/** What the upload page does with a file, for a file from ./files. */
function upload(n, name) {
  const source = path.join(__dirname, 'files', name);
  const filename = `cm-${crypto.randomBytes(16).toString('hex')}${path.extname(name)}`;
  const target = path.join(COMMUNITY_FILES_DIR, filename);
  fs.copyFileSync(source, target);
  copied.push(target);
  return F.keep(uid(n), { filename, path: target, originalname: name, size: fs.statSync(source).size }).id;
}

function planPeople() {
  numbers.forEach((n, i) => {
    const ms = at(11, `${8 + Math.floor(i / 3)}:${String((i * 17) % 60).padStart(2, '0')}`);
    step(ms, () => {
      if (!C.member(uid(n))) db.prepare('INSERT INTO community_members (user_id) VALUES (?)').run(uid(n));
      db.prepare("UPDATE community_members SET headline = ? WHERE user_id = ? AND headline = ''").run(PEOPLE.headlines[n], uid(n));
      for (const slug of ['general', ...(PEOPLE.follows[n] || [])]) D.follow(who(n), slug, true);
    });
  });
  const taken = new Set(db.prepare("SELECT low_id || ':' || high_id FROM community_connections").pluck().all());
  const free = ([a, b]) => !taken.has([uid(a), uid(b)].sort((x, y) => x - y).join(':'));       // what people did themselves stays
  PEOPLE.connected.filter(free).forEach(([a, b], i) => {
    const ms = at(10 - (i % 8), '16:30') + i * 11 * MIN;
    step(ms, () => D.connect(who(a), uid(b)));
    step(ms + (40 + (i % 5) * 60) * MIN, () => D.connect(who(b), uid(a)));
  });
  PEOPLE.waiting.filter(free).forEach(([a, b], i) => step(at(i % 2, '14:10') + i * 25 * MIN, () => D.connect(who(a), uid(b))));
}

function planPosts() {
  for (const p of POSTS) {
    const ms = at(p.day, p.t);
    step(ms, () => {
      ids.post[p.k] = p.share ? P.share(who(p.by), ids.post[p.share], { channel: p.ch, body: p.body })
        : P.create(who(p.by), { channel: p.ch, title: p.title, tags: p.tags, link_url: p.link, ...named(p.body), files: p.files?.map(f => upload(p.by, f)),
          poll: p.poll && { options: p.poll.options, days: p.poll.days, multiple: !!p.poll.multiple } });
    });
    const talk = (p.comments || []).map(c => c[0]);
    const others = numbers.filter(n => n !== p.by);
    const saved = p.saved || [];
    const readers = [...new Set([...talk, ...saved, ...pick(others, Math.min(others.length, (p.likes || 0) + 5))])].filter(n => n !== p.by);
    const spread = Math.min(1200 * MIN, NOW - ms - 5 * MIN);
    readers.forEach(n => step(ms + (0.01 + 0.9 * random()) * spread, () => P.opened(who(n), ids.post[p.k])));
    readers.slice(0, p.likes).forEach(n => step(ms + (0.02 + 0.95 * random()) * spread, () => P.setLike(who(n), 'post_id', ids.post[p.k], true)));
    [...new Set([...saved, ...pick(readers.filter(n => n !== 1 && n !== 2), p.saves || 0)])].forEach(n => step(ms + (0.05 + 0.9 * random()) * spread, () => P.setSaved(who(n), ids.post[p.k], true)));
    (p.comments || []).forEach(([n, after, text, o], i) => {
      const said = ms + after * MIN;
      const key = `${p.k}:${i}`;
      step(said, () => { ids.comment[key] = P.comment(who(n), ids.post[p.k], { ...named(text), parent_id: o.re === undefined ? undefined : ids.comment[`${p.k}:${o.re}`] }).id; });
      pick(numbers.filter(x => x !== n), o.likes || 0).forEach(x => step(said + (5 + random() * 400) * MIN, () => P.setLike(who(x), 'comment_id', ids.comment[key], true)));
      if (o.helpful) step(said + 45 * MIN, () => P.setHelpful(who(p.by), ids.comment[key], true));
    });
    if (p.poll) {
      const votes = new Map();
      const order = pick(others.filter(n => n !== 1), others.length);
      let next = 0;
      for (const [answer, count] of Object.entries(p.poll.votes)) for (let i = 0; i < count; i++) {
        const n = p.poll.multiple ? pick(others.filter(x => !(votes.get(x) || []).includes(Number(answer))), 1)[0] : order[next++];
        if (n !== undefined) votes.set(n, [...(votes.get(n) || []), Number(answer)]);
      }
      votes.forEach((answers, n) => step(ms + (0.03 + 0.9 * random()) * spread, () => {
        const options = db.prepare('SELECT id FROM community_poll_options WHERE post_id = ? ORDER BY sort_order').pluck().all(ids.post[p.k]);
        P.vote(who(n), ids.post[p.k], answers.map(x => options[x]));
      }));
    }
  }
}

function planProjects() {
  for (const p of PROJECTS) {
    step(at(p.day, p.t), () => {
      ids.project[p.k] = J.create(who(p.by), { title: p.title, summary: p.summary, description: p.description, category: p.category, difficulty: p.difficulty, team_size: p.team_size, skills: p.skills,
        links: (p.links || []).map(([label, url]) => ({ label, url })), files: p.files?.map(f => upload(p.by, f)), share: p.share });
    });
    for (const [n, day, t, message, answer, reply] of p.asks) {
      step(at(day, t), () => J.apply(who(n), ids.project[p.k], { message }));
      if (answer) step(at(day, t) + 25 * MIN, () => {
        const request = db.prepare('SELECT id FROM community_project_applications WHERE project_id = ? AND student_id = ?').pluck().get(ids.project[p.k], uid(n));
        J.decide(who(p.by), ids.project[p.k], request, { decision: answer, reply });
      });
    }
    for (const [n, day, t, body, progress] of p.updates) step(at(day, t), () => J.update(who(n), ids.project[p.k], { body, progress }));
    if (p.done) step(at(p.done[0], p.done[1]), () => J.complete(who(p.by), ids.project[p.k], { outcome: p.done[2], share: true }));
    // Likes on the project's post in the feed.
    if (p.share) pick(numbers.filter(n => n !== p.by), 5 + Math.floor(random() * 8)).forEach(n => step(at(p.day, p.t) + (10 + random() * 900) * MIN, () => {
      const post = db.prepare('SELECT id FROM community_posts WHERE project_id = ? ORDER BY id LIMIT 1').pluck().get(ids.project[p.k]);
      P.opened(who(n), post);
      P.setLike(who(n), 'post_id', post, true);
    }));
  }
}

function planChats() {
  CHATS.forEach((c, v) => {
    const open = () => {
      if (ids.chat[v]) return;
      if (c.lounge) { ids.chat[v] = db.prepare("SELECT id FROM community_conversations WHERE kind = 'community' ORDER BY id LIMIT 1").pluck().get(); c.people.forEach(n => Chat.joinLounge(who(n))); }
      else if (c.project) ids.chat[v] = db.prepare('SELECT id FROM community_conversations WHERE project_id = ?').pluck().get(ids.project[c.project]);
      else if (c.group) ids.chat[v] = Chat.createGroup(who(c.by), { title: c.group, members: c.people.map(uid) });
      else ids.chat[v] = Chat.direct(who(c.lines[0][0]), uid(c.people.find(n => n !== c.lines[0][0])));
    };
    if (c.group) step(at(c.day, c.t), open);
    if (c.lounge) step(at(10, '10:00'), open);
    const inside = () => (c.lounge ? c.people : db.prepare('SELECT user_id FROM community_conversation_members WHERE conversation_id = ? AND left_at IS NULL').pluck().all(ids.chat[v]).map(id => numbers.find(n => uid(n) === id)));
    c.lines.forEach(([n, day, t, body, o], i) => {
      step(at(day, t), () => {
        open();
        ids.line[`${v}:${i}`] = Chat.send(who(n), ids.chat[v], { body, reply_to: o.re === undefined ? undefined : ids.line[`${v}:${o.re}`] }).id;
        // Read by everybody, except the last line by those who have not looked yet.
        const late = i >= c.lines.length - (c.unread.length ? 2 : 0) ? c.unread : [];
        inside().filter(x => x !== n && !late.includes(x)).forEach(x => Chat.read(who(x), ids.chat[v]));
      });
      Object.entries(o.react || {}).forEach(([emoji, list]) => list.forEach((x, k) => step(at(day, t) + (k + 1) * MIN, () => Chat.react(who(x), ids.line[`${v}:${i}`], emoji))));
    });
  });
}

/* ------------------------------------------------------------------- run */
(async () => {
  if (fs.existsSync(LIST)) throw new Error('The demo community is already there.');
  const missing = numbers.filter(n => !users.get(n));
  if (missing.length) throw new Error(`These demo students are missing or suspended: ${missing.map(n => `student${n}`).join(', ')}`);
  fs.mkdirSync(DIR, { recursive: true });
  await db.backup(path.join(DIR, `placement-before-${new Date().toISOString().replace(/[:.]/g, '-')}.db`));
  planPeople(); planPosts(); planProjects(); planChats();
  steps.sort((x, y) => x.ms - y.ms || x.n - y.n);

  const top = (t) => db.prepare(`SELECT COALESCE(MAX(id), 0) FROM ${t}`).pluck().get();
  const record = db.transaction(() => {
    const before = Object.fromEntries(NUMBERED.map(t => [t, top(t)]));
    const members = db.prepare('SELECT user_id, joined_at, headline, last_seen_at FROM community_members').all();
    const pairs = new Set(db.prepare("SELECT low_id || ':' || high_id FROM community_connections").pluck().all());
    const follows = new Set(db.prepare("SELECT channel_id || ':' || user_id FROM community_memberships").pluck().all());
    const lounge = new Set(db.prepare("SELECT cm.user_id FROM community_conversation_members cm JOIN community_conversations v ON v.id = cm.conversation_id WHERE v.kind = 'community'").pluck().all());
    const loungeLast = db.prepare("SELECT id, last_message_at FROM community_conversations WHERE kind = 'community' ORDER BY id LIMIT 1").get();

    for (const s of steps) { clock = stamp(s.ms); s.run(); }
    clock = null;

    // Members since the first demo day; what each of them last did decides when they were last seen.
    const first = stamp(at(11, '08:30'));
    db.prepare(`UPDATE community_members SET joined_at = ? WHERE joined_at > ? AND user_id IN (${numbers.map(() => '?').join(', ')})`).run(first, first, ...numbers.map(uid));
    // Those who were here before keep their real one.
    numbers.filter(n => !members.some(m => m.user_id === uid(n))).forEach((n, i) => db.prepare('UPDATE community_members SET last_seen_at = ? WHERE user_id = ? AND (last_seen_at IS NULL OR last_seen_at < ?)').run(stamp(NOW - (12 + i * 41) * MIN), uid(n), stamp(NOW - (12 + i * 41) * MIN)));
    // Older notices have been read; the last ones are still new in the bell.
    db.prepare("UPDATE notifications SET is_read = 1 WHERE id > ? AND created_at < ?").run(before.notifications, stamp(NOW - 9 * 60 * MIN));

    const added = Object.fromEntries(NUMBERED.map(t => [t, db.prepare(`SELECT id FROM ${t} WHERE id > ?`).pluck().all(before[t])]));
    return {
      added_at: new Date().toISOString(), added,
      members_before: members.filter(m => numbers.some(n => uid(n) === m.user_id)),
      members_added: numbers.map(uid).filter(id => !members.some(m => m.user_id === id)),
      connections: db.prepare("SELECT low_id || ':' || high_id FROM community_connections").pluck().all().filter(k => !pairs.has(k)),
      follows: db.prepare("SELECT channel_id || ':' || user_id FROM community_memberships").pluck().all().filter(k => !follows.has(k)),
      lounge: { id: loungeLast.id, last_message_at: loungeLast.last_message_at, members: db.prepare('SELECT user_id FROM community_conversation_members WHERE conversation_id = ?').pluck().all(loungeLast.id).filter(id => !lounge.has(id)) },
      files: copied.map(f => path.basename(f))
    };
  }).immediate();
  fs.writeFileSync(LIST, JSON.stringify(record, null, 1));
  for (const [t, list] of Object.entries(record.added)) console.log(String(list.length).padStart(5), t);
  console.log(String(record.members_added.length).padStart(5), 'new members,', record.connections.length, 'connections');
})().catch((e) => { copied.forEach(f => fs.rmSync(f, { force: true })); console.error(e.community ? `${e.message}` : e); process.exitCode = 1; }).finally(() => db.close());
