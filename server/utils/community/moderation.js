'use strict';
/**
 * MESKC CONNECT: reports, moderation, channels, moderators and figures.
 *
 * Every decision is written to the portal's staff activity log
 * (officer_activity_logs, entity_type community_*), and the student it is
 * about is told what was decided and why.
 *
 * Reports about private messages and about people are for staff only. They
 * see the words the reporter sent in, never the conversation itself.
 */
const db = require('../../db');
const C = require('./core');
const F = require('./files');
const R = require('./reputation');
const { notice } = require('./notices');
const { disconnect, onlineIds } = require('./hub');
const { logActivity, hasPermission } = require('../activity');

const PAGE = 20;
const STAFF_ONLY = ['message', 'member'];
const say = (reason) => C.text(reason, 'Reason', 300, { required: true, min: 5 });
const short = (s, n = 80) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const nameOf = (id) => db.prepare('SELECT name FROM users WHERE id = ?').pluck().get(id) || 'Former member';

/* ------------------------------------------------------------ reporting */
/** What is being reported: who wrote it and its words, if this person can see it at all. */
function target(a, type, id) {
  if (type === 'post') { const p = require('./posts').read(a, id); return { user: p.author_id, text: [p.title, p.body, p.link_url].filter(Boolean).join('\n') }; }
  if (type === 'comment') { const c = require('./posts').liveComment(a, id); return { user: c.author_id, text: c.body }; }
  if (type === 'project') { const p = require('./projects').detail(a, id); return { user: p.owner.id, text: `${p.title}\n${p.description}` }; }
  if (type === 'message') {
    const Chat = require('./chat');
    const g = Chat.raw(id);
    if (!g || !g.sender_id) throw C.refuse(404, 'That message does not exist.');
    Chat.mine(a, g.conversation_id);
    if (g.deleted_at) throw C.refuse(409, 'That message was deleted.');
    const files = F.filesOf('message_id', [id]).get(id).map(f => f.name);
    return { user: g.sender_id, text: [g.body, files.length && `Files: ${files.join(', ')}`].filter(Boolean).join('\n') };
  }
  const p = C.personById(id);
  if (!p || p.role !== 'student' || !C.member(id)) throw C.refuse(404, 'That student is not in the community.');
  return { user: id, text: `${p.name}\n${C.member(id).headline}`.trim() };
}
const LABEL = { post: 'post', comment: 'comment', project: 'project', message: 'message', member: 'profile' };

function report(a, b) {
  const type = C.oneOf(b.type, Object.keys(LABEL), 'That cannot be reported.');
  const id = C.toId(b.id);
  const reason = C.oneOf(b.reason, Object.keys(C.REPORT_REASONS), 'Choose a reason from the list.');
  const note = C.text(b.note, 'Details', 1000, { required: reason === 'other', min: reason === 'other' ? 10 : 0 });
  const t = target(a, type, id);
  if (t.user === a.id) throw C.refuse(400, 'This is your own.');
  if (db.prepare("SELECT 1 FROM community_reports WHERE reporter_id = ? AND target_type = ? AND target_id = ? AND status = 'open'").get(a.id, type, id)) throw C.refuse(409, 'You already reported this. It is waiting for a moderator.');
  db.prepare('INSERT INTO community_reports (reporter_id, target_type, target_id, target_user_id, reason, note, excerpt) VALUES (?, ?, ?, ?, ?, ?, ?)').run(a.id, type, id, t.user, reason, note, t.text.slice(0, 2000));
  // One line in the bell for everyone who can deal with it, brought up to date while unread.
  const people = db.prepare("SELECT id, role FROM users WHERE status = 'active' AND role IN ('admin','officer')").all().filter(u => u.role === 'admin' || hasPermission(u, C.PERMISSION)).map(u => u.id);
  if (!STAFF_ONLY.includes(type)) people.push(...db.prepare('SELECT user_id FROM community_moderators WHERE user_id <> ?').pluck().all(t.user));
  people.forEach(u => {
    const open = openReports(u, people.includes(u) && !!db.prepare("SELECT 1 FROM users WHERE id = ? AND role <> 'student'").get(u));
    notice(u, 'moderation', { title: `${open} community report${open > 1 ? 's' : ''} to look at`, body: `Latest: ${C.REPORT_REASONS[reason]}, about a ${LABEL[type]}`, link: '#/connect/manage?tab=reports', fold: true });
  });
}
const openReports = (userId, staff) => db.prepare(`SELECT COUNT(*) FROM (SELECT 1 FROM community_reports WHERE status = 'open' ${staff ? '' : "AND target_type NOT IN ('message','member')"} GROUP BY target_type, target_id)`).pluck().get();

/** Reports about the same thing are one entry. */
function reports(a, q = {}) {
  const status = C.oneOf(q.status || 'open', ['open', 'actioned', 'dismissed'], 'Choose open, actioned or dismissed.');
  const limit = a.staff ? '' : "AND r.target_type NOT IN ('message','member') AND COALESCE(r.target_user_id, 0) <> @me";
  const page = Math.max(1, C.toId(q.page) || 1);
  const rows = db.prepare(`SELECT r.target_type, r.target_id, MAX(r.target_user_id) AS target_user_id, COUNT(*) AS n, MAX(r.id) AS latest, MIN(r.created_at) AS first_at, MAX(r.created_at) AS last_at, MAX(r.outcome) AS outcome, MAX(r.handled_at) AS handled_at, MAX(r.handled_by) AS handled_by
    FROM community_reports r WHERE r.status = @status ${limit} GROUP BY r.target_type, r.target_id ORDER BY ${status === 'open' ? 'n DESC, latest' : 'handled_at DESC'} LIMIT ${PAGE + 1} OFFSET @skip`).all({ me: a.id, status, skip: (page - 1) * PAGE });
  const all = db.prepare('SELECT r.reason, r.note, r.excerpt, r.created_at, u.name AS reporter FROM community_reports r LEFT JOIN users u ON u.id = r.reporter_id WHERE r.target_type = ? AND r.target_id = ? AND r.status = ? ORDER BY r.id');
  return {
    reports: rows.slice(0, PAGE).map(r => {
      const list = all.all(r.target_type, r.target_id, status);
      const m = r.target_user_id ? C.member(r.target_user_id) : null;
      return {
        type: r.target_type, id: r.target_id, count: r.n, first_at: r.first_at, last_at: r.last_at, person: r.target_user_id ? C.personById(r.target_user_id) : null, warnings: m?.warnings || 0, suspended: !!m?.suspended_at,
        excerpt: list[list.length - 1].excerpt, link: linkOf(r.target_type, r.target_id, r.target_user_id), exists: stands(r.target_type, r.target_id),
        // Who reported it is for staff: a student moderator only needs to know what was said.
        details: list.map(x => ({ reason: C.REPORT_REASONS[x.reason], note: x.note, at: x.created_at, by: a.staff ? x.reporter || 'Former member' : undefined })),
        outcome: r.outcome, handled_at: r.handled_at, handled_by: r.handled_by ? nameOf(r.handled_by) : null
      };
    }), next: rows.length > PAGE ? page + 1 : null, open: openReports(a.id, a.staff)
  };
}
function linkOf(type, id, userId) {
  if (type === 'post') return `#/connect/posts/${id}`;
  if (type === 'comment') { const p = db.prepare('SELECT post_id FROM community_comments WHERE id = ?').pluck().get(id); return p ? `#/connect/posts/${p}` : null; }
  if (type === 'project') return `#/connect/projects/${id}`;
  return userId ? `#/connect/people/${userId}` : null;
}
function stands(type, id) {
  const sql = { post: "SELECT 1 FROM community_posts WHERE id = ? AND status = 'visible'", comment: "SELECT 1 FROM community_comments WHERE id = ? AND status = 'visible'", project: "SELECT 1 FROM community_projects WHERE id = ? AND status = 'visible'", message: 'SELECT 1 FROM community_messages WHERE id = ? AND deleted_at IS NULL', member: 'SELECT 1 FROM community_members WHERE user_id = ? AND left_at IS NULL' }[type];
  return !!db.prepare(sql).get(id);
}
const close = (a, type, id, status, outcome) => {
  const by = db.prepare("SELECT DISTINCT reporter_id FROM community_reports WHERE target_type = ? AND target_id = ? AND status = 'open' AND reporter_id IS NOT NULL").pluck().all(type, id);
  db.prepare("UPDATE community_reports SET status = ?, outcome = ?, handled_by = ?, handled_at = datetime('now') WHERE target_type = ? AND target_id = ? AND status = 'open'").run(status, outcome, a.id, type, id);
  // The reporter hears that it was dealt with, not what happened to the other person.
  by.forEach(u => notice(u, 'moderation', { title: 'Your report was looked at', body: status === 'actioned' ? 'We took action. Thank you for helping to keep the community safe.' : 'We found that it does not break the guidelines. You can still block the student.', link: '#/connect' }));
};
function dismiss(a, type, id, note) {
  C.oneOf(type, Object.keys(LABEL), 'That report does not exist.');
  if (!a.staff && STAFF_ONLY.includes(type)) throw C.refuse(403, 'Only the placement cell can handle this report.');
  if (!db.prepare("SELECT 1 FROM community_reports WHERE target_type = ? AND target_id = ? AND status = 'open'").get(type, id)) throw C.refuse(404, 'There is no open report about this.');
  const why = C.text(note, 'Note', 300);
  close(a, type, id, 'dismissed', why || 'No action needed');
  logActivity(a.user, 'dismiss_community_report', `community_${type}`, id, `Dismissed the reports about a ${LABEL[type]}${why ? `: ${why}` : ''}`);
}

/* ------------------------------------------------------------ decisions */
/** Nobody moderates staff or, among student moderators, another moderator. */
function mayJudge(a, userId) {
  if (userId === a.id) throw C.refuse(400, 'You cannot moderate your own content.');
  const p = C.personById(userId);
  if (!a.staff && (p?.role !== 'student' || p.moderator)) throw C.refuse(403, 'Only the placement cell can moderate this person.');
}
const TABLE = { post: ['community_posts', 'author_id'], comment: ['community_comments', 'author_id'], project: ['community_projects', 'owner_id'] };
function item(type, id) {
  if (!TABLE[type]) throw C.refuse(400, 'That cannot be moderated.');
  const [table, owner] = TABLE[type];
  const r = db.prepare(`SELECT *, ${owner} AS person FROM ${table} WHERE id = ?`).get(id);
  if (!r) throw C.refuse(404, `That ${LABEL[type]} does not exist.`);
  return r;
}
function remove(a, type, id, reason) {
  const r = item(type, id);
  mayJudge(a, r.person);
  if (r.status !== 'visible') throw C.refuse(409, `This ${LABEL[type]} is already removed.`);
  const why = say(reason);
  db.transaction(() => {
    if (type === 'post') db.prepare("UPDATE community_posts SET status = 'removed', removed_reason = ?, removed_by = ?, removed_at = datetime('now'), is_pinned = 0 WHERE id = ?").run(why, a.id, id);
    else db.prepare(`UPDATE ${TABLE[type][0]} SET status = 'removed', removed_reason = ? WHERE id = ?`).run(why, id);
    R.revoke(type, id);
    close(a, type, id, 'actioned', `Removed: ${why}`);
  })();
  logActivity(a.user, 'remove_community_content', `community_${type}`, id, `Removed a ${LABEL[type]} by ${nameOf(r.person)}. Reason: ${why}`, { user_id: r.person });
  notice(r.person, 'moderation', { title: `Your ${LABEL[type]} was removed`, body: `Reason: ${why}`, link: linkOf(type, id) || '#/connect' });
}
function restore(a, type, id) {
  const r = item(type, id);
  mayJudge(a, r.person);
  if (r.status !== 'removed') throw C.refuse(409, `This ${LABEL[type]} is not removed.`);
  db.prepare(`UPDATE ${TABLE[type][0]} SET status = 'visible', removed_reason = '' WHERE id = ?`).run(id);
  if (type === 'post') { db.prepare('UPDATE community_posts SET removed_by = NULL, removed_at = NULL WHERE id = ?').run(id); R.checkPost(id); }
  logActivity(a.user, 'restore_community_content', `community_${type}`, id, `Put back a ${LABEL[type]} by ${nameOf(r.person)}`, { user_id: r.person });
  notice(r.person, 'moderation', { title: `Your ${LABEL[type]} is back`, body: 'We looked at it again and put it back.', link: linkOf(type, id) || '#/connect' });
}
/** Deletes a removed post for good, with its files and comments. Staff only. */
function erase(a, id) {
  const r = item('post', id);
  if (r.status !== 'removed') throw C.refuse(409, 'Remove the post first.');
  db.transaction(() => { F.discard('post_id', id); db.prepare('DELETE FROM community_posts WHERE id = ?').run(id); })();
  logActivity(a.user, 'delete_community_post', 'community_post', id, `Deleted a removed post by ${nameOf(r.person)} for good`, { user_id: r.person });
}
function setPost(a, id, b) {
  const r = item('post', id);
  if (r.status !== 'visible') throw C.refuse(409, 'This post is removed.');
  for (const [key, column, on, off] of [['pinned', 'is_pinned', 'Pinned', 'Unpinned'], ['locked', 'comments_locked', 'Closed the comments of', 'Opened the comments of']]) {
    if (b[key] === undefined) continue;
    const v = C.flag(b[key]);
    if (v === r[column]) continue;
    if (key === 'pinned' && v && db.prepare("SELECT COUNT(*) FROM community_posts WHERE is_pinned = 1 AND status = 'visible'").pluck().get() >= 5) throw C.refuse(409, 'Five posts are pinned already. Unpin one first.');
    db.prepare(`UPDATE community_posts SET ${column} = ? WHERE id = ?`).run(v, id);
    logActivity(a.user, `${key}_community_post`, 'community_post', id, `${v ? on : off} a post by ${nameOf(r.person)}`);
  }
}

/* -------------------------------------------------------------- members */
function joined(userId) {
  const m = C.member(userId);
  if (!m) throw C.refuse(404, 'That student is not in the community.');
  return m;
}
function warn(a, userId, b) {
  joined(userId);
  const why = say(b.reason);
  db.transaction(() => {
    db.prepare('UPDATE community_members SET warnings = warnings + 1 WHERE user_id = ?').run(userId);
    if (b.type) close(a, C.oneOf(b.type, Object.keys(LABEL), 'That report does not exist.'), C.toId(b.id), 'actioned', `Warned: ${why}`);
  })();
  logActivity(a.user, 'warn_community_member', 'community_member', userId, `Warned ${nameOf(userId)}. Reason: ${why}`);
  notice(userId, 'moderation', { title: 'A warning about MESKC CONNECT', body: `Reason: ${why}`, link: '#/connect/settings' });
}
function suspend(a, userId, b) {
  const m = joined(userId);
  if (m.suspended_at) throw C.refuse(409, 'This student is already suspended.');
  const why = say(b.reason);
  const days = b.days === undefined || b.days === '' || b.days === null ? 0 : Number(b.days);
  if (!Number.isInteger(days) || days < 0 || days > 365) throw C.refuse(400, 'Choose 1 to 365 days, or leave it open.');
  db.transaction(() => {
    db.prepare(`UPDATE community_members SET suspended_at = datetime('now'), suspended_until = ${days ? "datetime('now', @plus)" : 'NULL'}, suspended_reason = @why, suspended_by = @by WHERE user_id = @id`).run({ why, by: a.id, id: userId, ...(days ? { plus: `+${days} days` } : {}) });
    db.prepare('DELETE FROM community_moderators WHERE user_id = ?').run(userId);
    if (b.type) close(a, C.oneOf(b.type, Object.keys(LABEL), 'That report does not exist.'), C.toId(b.id), 'actioned', `Suspended: ${why}`);
  })();
  disconnect(userId, 'suspended');
  logActivity(a.user, 'suspend_community_member', 'community_member', userId, `Suspended ${nameOf(userId)} from MESKC CONNECT ${days ? `for ${days} day${days > 1 ? 's' : ''}` : 'until further notice'}. Reason: ${why}`);
  notice(userId, 'moderation', { title: 'Your access to MESKC CONNECT is suspended', body: `${days ? `For ${days} day${days > 1 ? 's' : ''}` : 'Until further notice'}. Reason: ${why}. The rest of the portal works as before.`, link: '#/connect' });
}
function reinstate(a, userId) {
  if (!joined(userId).suspended_at) throw C.refuse(409, 'This student is not suspended.');
  db.prepare("UPDATE community_members SET suspended_at = NULL, suspended_until = NULL, suspended_reason = '', suspended_by = NULL WHERE user_id = ?").run(userId);
  logActivity(a.user, 'reinstate_community_member', 'community_member', userId, `Ended the suspension of ${nameOf(userId)}`);
  notice(userId, 'moderation', { title: 'Welcome back to MESKC CONNECT', body: 'Your suspension has ended.', link: '#/connect' });
}
function members(a, q = {}) {
  const where = ['1 = 1'];
  const args = {};
  const NOW = `(m.suspended_at IS NOT NULL AND (m.suspended_until IS NULL OR datetime(m.suspended_until) > datetime('now')))`;
  const view = q.view || 'all';
  if (view === 'suspended') where.push(NOW);
  else if (view === 'reported') where.push('EXISTS (SELECT 1 FROM community_reports r WHERE r.target_user_id = u.id)');
  else if (view === 'moderators') where.push('EXISTS (SELECT 1 FROM community_moderators d WHERE d.user_id = u.id)');
  else if (view === 'left') where.push('m.left_at IS NOT NULL');
  else if (view !== 'all') throw C.refuse(400, 'That list does not exist.');
  if (q.q) { where.push("(u.name LIKE @q ESCAPE '\\' OR s.department LIKE @q ESCAPE '\\')"); args.q = C.like(String(q.q).trim()); }
  const page = Math.max(1, C.toId(q.page) || 1);
  const from = `FROM community_members m JOIN users u ON u.id = m.user_id LEFT JOIN students s ON s.user_id = u.id WHERE ${where.join(' AND ')}`;
  const rows = db.prepare(`SELECT ${C.PERSON}, m.joined_at, m.left_at, m.last_seen_at, m.warnings, ${NOW} AS suspended, m.suspended_until, m.suspended_reason,
      (SELECT COUNT(*) FROM community_posts p WHERE p.author_id = u.id) AS posts, (SELECT COUNT(*) FROM community_comments c WHERE c.author_id = u.id AND c.status <> 'deleted') AS comments,
      (SELECT COUNT(DISTINCT r.reporter_id) FROM community_reports r WHERE r.target_user_id = u.id) AS reporters, (SELECT COUNT(*) FROM community_reports r WHERE r.target_user_id = u.id AND r.status = 'actioned') AS actioned
    ${from} ORDER BY ${view === 'reported' ? 'reporters DESC, ' : ''}u.name COLLATE NOCASE LIMIT ${PAGE} OFFSET @skip`).all({ ...args, skip: (page - 1) * PAGE });
  const total = db.prepare(`SELECT COUNT(*) ${from}`).pluck().get(args);
  return { members: rows.map(r => ({ person: C.person(r), joined_at: r.joined_at, left_at: r.left_at, last_seen_at: r.last_seen_at, warnings: r.warnings, suspended: !!r.suspended, suspended_until: r.suspended_until, suspended_reason: r.suspended_reason, posts: r.posts, comments: r.comments, reporters: r.reporters, actioned: r.actioned })), total, next: total > page * PAGE ? page + 1 : null };
}
function setModerator(a, userId, on) {
  if (a.user.role !== 'admin') throw C.refuse(403, 'Only the placement cell can choose moderators.');
  if (on && !C.activeMember(userId)) throw C.refuse(409, 'Only an active member can be a moderator.');
  const done = on ? db.prepare('INSERT OR IGNORE INTO community_moderators (user_id, appointed_by) VALUES (?, ?)').run(userId, a.id) : db.prepare('DELETE FROM community_moderators WHERE user_id = ?').run(userId);
  if (!done.changes) return;
  logActivity(a.user, on ? 'add_community_moderator' : 'remove_community_moderator', 'community_member', userId, `${on ? 'Made' : 'Removed'} ${nameOf(userId)} ${on ? 'a community moderator' : 'as community moderator'}`);
  notice(userId, 'moderation', on ? { title: 'You are now a moderator of MESKC CONNECT', body: 'You can remove posts, comments and projects that break the guidelines, and look after channels.', link: '#/connect/manage' }
    : { title: 'You are no longer a moderator of MESKC CONNECT', body: 'Thank you for your help.', link: '#/connect' });
}

/* -------------------------------------------------------- all the posts */
function posts(a, q = {}) {
  const P = require('./posts');
  const where = ['1 = 1'];
  const args = { me: a.id };
  if (q.status) { where.push('p.status = @status'); args.status = C.oneOf(q.status, ['visible', 'removed'], 'Choose visible or removed.'); }
  if (q.channel) { where.push('ch.slug = @channel'); args.channel = String(q.channel); }
  if (q.kind === 'reported') where.push("EXISTS (SELECT 1 FROM community_reports r WHERE r.target_type = 'post' AND r.target_id = p.id)");
  if (q.kind === 'announcements') where.push('p.is_announcement = 1');
  if (q.kind === 'pinned') where.push('p.is_pinned = 1');
  if (q.q) { where.push("(p.title LIKE @q ESCAPE '\\' OR p.body LIKE @q ESCAPE '\\' OR u.name LIKE @q ESCAPE '\\')"); args.q = C.like(String(q.q).trim()); }
  const page = Math.max(1, C.toId(q.page) || 1);
  const cond = where.join(' AND ');
  const rows = db.prepare(`${P.SELECT} WHERE ${cond} ORDER BY p.id DESC LIMIT ${PAGE} OFFSET @skip`).all({ ...args, skip: (page - 1) * PAGE });
  const total = db.prepare(`SELECT COUNT(*) FROM community_posts p JOIN community_channels ch ON ch.id = p.channel_id JOIN users u ON u.id = p.author_id WHERE ${cond}`).pluck().get(args);
  const reported = db.prepare("SELECT COUNT(*) FROM community_reports WHERE target_type = 'post' AND target_id = ?").pluck();
  return { posts: P.hydrate(a, rows).map(p => ({ ...p, reports: reported.get(p.id) })), total, next: total > page * PAGE ? page + 1 : null };
}

/* ------------------------------------------------------------- channels */
const ICONS = ['users', 'briefcase', 'rocket', 'shield', 'brain', 'cap', 'target', 'lightbulb', 'trophy', 'chat', 'code', 'book', 'calendar', 'chart', 'globe'];
function channelFields(b) {
  return {
    name: C.text(b.name, 'Name', 50, { required: true, min: 3 }).replace(/\s+/g, ' '), description: C.text(b.description, 'Description', 200), category: C.oneOf(b.category, C.CATEGORIES, 'Choose a category from the list.'),
    icon: C.oneOf(b.icon || 'chat', ICONS, 'Choose an icon from the list.'), post_policy: C.oneOf(b.post_policy || 'everyone', ['everyone', 'moderators'], 'Choose who can post.')
  };
}
const taken = (name, id = 0) => { if (db.prepare('SELECT 1 FROM community_channels WHERE name = ? AND id <> ?').get(name, id)) throw C.refuse(409, 'A channel with this name exists already.'); };
function createChannel(a, b) {
  const f = channelFields(b);
  taken(f.name);
  const base = f.name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'channel';
  let slug = base;
  for (let i = 2; db.prepare('SELECT 1 FROM community_channels WHERE slug = ?').get(slug); i++) slug = `${base}-${i}`;
  const id = db.prepare('INSERT INTO community_channels (slug, name, category, icon, description, post_policy, sort_order, created_by) VALUES (@slug, @name, @category, @icon, @description, @post_policy, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM community_channels), @by)').run({ ...f, slug, by: a.id }).lastInsertRowid;
  logActivity(a.user, 'create_community_channel', 'community_channel', id, `Created the channel ${f.name}`);
  return slug;
}
const channel = (id) => { const c = db.prepare('SELECT * FROM community_channels WHERE id = ?').get(id); if (!c) throw C.refuse(404, 'That channel does not exist.'); return c; };
function editChannel(a, id, b) {
  const c = channel(id);
  const f = channelFields({ ...c, ...b });
  taken(f.name, id);
  const is_active = b.is_active === undefined ? c.is_active : C.flag(b.is_active);
  if (!is_active && c.is_active && db.prepare('SELECT COUNT(*) FROM community_channels WHERE is_active = 1').pluck().get() < 2) throw C.refuse(409, 'At least one channel must stay open.');
  db.prepare("UPDATE community_channels SET name = @name, description = @description, category = @category, icon = @icon, post_policy = @post_policy, is_active = @is_active, updated_at = datetime('now') WHERE id = @id").run({ ...f, is_active, id });
  logActivity(a.user, 'update_community_channel', 'community_channel', id, is_active === c.is_active ? `Changed the channel ${f.name}` : `${is_active ? 'Opened' : 'Closed'} the channel ${f.name}`);
}
function moveChannel(a, id, dir) {
  channel(id);
  const ids = db.prepare('SELECT id FROM community_channels ORDER BY sort_order, id').pluck().all();
  const i = ids.indexOf(id);
  const j = i + (C.oneOf(dir, ['up', 'down'], 'Choose up or down.') === 'up' ? -1 : 1);
  if (j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  db.transaction(() => ids.forEach((v, n) => db.prepare('UPDATE community_channels SET sort_order = ? WHERE id = ?').run(n + 1, v)))();
}
function deleteChannel(a, id) {
  const c = channel(id);
  if (db.prepare('SELECT 1 FROM community_posts WHERE channel_id = ?').get(id)) throw C.refuse(409, 'This channel has posts, so it cannot be deleted. Close it instead: nobody sees it then, and its posts are kept.');
  if (db.prepare('SELECT COUNT(*) FROM community_channels WHERE is_active = 1 AND id <> ?').pluck().get(id) < 1) throw C.refuse(409, 'At least one channel must stay open.');
  db.prepare('DELETE FROM community_channels WHERE id = ?').run(id);
  logActivity(a.user, 'delete_community_channel', 'community_channel', id, `Deleted the empty channel ${c.name}`);
}

/* -------------------------------------------------------------- figures */
function analytics(a, q = {}) {
  const days = { 7: 7, 30: 30, 90: 90 }[q.days] || 30;
  const since = `datetime('now', '-${days} days')`;
  const n = (sql) => db.prepare(sql).pluck().get();
  const day = (table, who, where = '1 = 1') => new Map(db.prepare(`SELECT date(created_at, '+330 minutes') AS d, COUNT(*) AS n FROM ${table} WHERE created_at > datetime('now', '-${days + 1} days') AND ${where} GROUP BY d`).all().map(r => [r.d, r.n]));
  const p = day('community_posts'), c = day('community_comments', '', "status <> 'deleted'"), g = day('community_messages', '', 'sender_id IS NOT NULL');
  const now = Date.now() + 330 * 60000;
  const trend = Array.from({ length: days }, (_, i) => { const d = new Date(now - (days - 1 - i) * 86400000).toISOString().slice(0, 10); return { day: d, posts: p.get(d) || 0, comments: c.get(d) || 0, messages: g.get(d) || 0 }; });
  const busy = `SELECT COUNT(DISTINCT u) FROM (SELECT author_id AS u FROM community_posts WHERE created_at > ${since} UNION SELECT author_id FROM community_comments WHERE created_at > ${since} UNION SELECT user_id FROM community_likes WHERE created_at > ${since} UNION SELECT sender_id FROM community_messages WHERE created_at > ${since} AND sender_id IS NOT NULL) JOIN users ON users.id = u AND users.role = 'student'`;
  return {
    days, trend, online: onlineIds().length,
    totals: {
      members: n(`SELECT COUNT(*) FROM community_members m JOIN users u ON u.id = m.user_id WHERE ${C.ACTIVE}`), students: n("SELECT COUNT(*) FROM users WHERE role = 'student' AND status = 'active'"),
      active: n(busy), new_members: n(`SELECT COUNT(*) FROM community_members WHERE joined_at > ${since}`), posts: n(`SELECT COUNT(*) FROM community_posts WHERE status = 'visible' AND created_at > ${since}`),
      comments: n(`SELECT COUNT(*) FROM community_comments WHERE status = 'visible' AND created_at > ${since}`), likes: n(`SELECT COUNT(*) FROM community_likes WHERE created_at > ${since}`),
      messages: n(`SELECT COUNT(*) FROM community_messages WHERE sender_id IS NOT NULL AND created_at > ${since}`), projects: n("SELECT COUNT(*) FROM community_projects WHERE status = 'visible'"),
      projects_done: n("SELECT COUNT(*) FROM community_projects WHERE status = 'visible' AND stage = 'completed'"), in_teams: n('SELECT COUNT(*) FROM community_project_members WHERE left_at IS NULL AND role = \'member\''),
      open_reports: openReports(a.id, a.staff), suspended: members(a, { view: 'suspended' }).total, removed: n(`SELECT COUNT(*) FROM community_posts WHERE status = 'removed'`)
    },
    channels: db.prepare(`SELECT ch.name, ch.slug, COUNT(p.id) AS posts FROM community_channels ch LEFT JOIN community_posts p ON p.channel_id = ch.id AND p.status = 'visible' AND p.created_at > ${since} GROUP BY ch.id ORDER BY posts DESC, ch.sort_order`).all(),
    top: db.prepare(`SELECT p.id, COALESCE(NULLIF(p.title, ''), substr(p.body, 1, 80)) AS title, u.name AS author, (SELECT COUNT(*) FROM community_likes l WHERE l.post_id = p.id) AS likes, (SELECT COUNT(*) FROM community_comments x WHERE x.post_id = p.id AND x.status = 'visible') AS comments, (SELECT COUNT(*) FROM community_post_views v WHERE v.post_id = p.id) AS views
      FROM community_posts p JOIN users u ON u.id = p.author_id WHERE p.status = 'visible' AND p.created_at > ${since} ORDER BY likes + 2 * comments DESC, views DESC, p.id DESC LIMIT 5`).all()
  };
}
function log(a, q = {}) {
  const page = Math.max(1, C.toId(q.page) || 1);
  const rows = db.prepare(`SELECT l.id, l.action, l.entity_type, l.entity_id, l.summary, l.created_at, l.actor_role, u.name AS actor FROM officer_activity_logs l LEFT JOIN users u ON u.id = l.actor_id
    WHERE l.entity_type LIKE 'community_%' ORDER BY l.id DESC LIMIT ${PAGE + 1} OFFSET ?`).all((page - 1) * PAGE);
  return { entries: rows.slice(0, PAGE), next: rows.length > PAGE ? page + 1 : null };
}

module.exports = {
  report, reports, dismiss, remove, restore, erase, setPost, warn, suspend, reinstate, members, setModerator, posts, createChannel, editChannel, moveChannel, deleteChannel, analytics, log, openReports, ICONS, short
};
