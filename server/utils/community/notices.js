'use strict';
/**
 * MESKC CONNECT notifications. They go into the portal's own notifications
 * table, so the bell, its counter and the read marks work as for anything
 * else. Each student chooses which kinds they want.
 *
 * To keep the list short, repeats are folded together: while a notification
 * about the same thing is unread it is brought up to date, not sent again.
 */
const db = require('../../db');
const C = require('./core');
const { toUsers } = require('./hub');

/** kind -> the member's switch that turns it off. Decisions by moderators cannot be turned off. */
const SWITCH = {
  comment: 'notify_comments', like: 'notify_likes', mention: 'notify_mentions', connection: 'notify_connections', project: 'notify_projects',
  message: 'notify_messages', group: 'notify_groups', announcement: 'notify_announcements', moderation: null
};
const insert = db.prepare('INSERT INTO notifications (user_id, title, body, link, category) VALUES (?, ?, ?, ?, ?)');
const unread = db.prepare('SELECT id FROM notifications WHERE user_id = ? AND category = ? AND link = ? AND is_read = 0 ORDER BY id DESC LIMIT 1');
const refresh = db.prepare("UPDATE notifications SET title = ?, body = ?, created_at = datetime('now') WHERE id = ?");
const count = db.prepare('SELECT COUNT(*) FROM notifications WHERE user_id = ? AND is_read = 0').pluck();
const cut = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };

function push(userId) { toUsers([userId], 'notifications', { unread: count.get(userId) }); }

/**
 * notice(userId, 'comment', { title, body, link, from, fold })
 *   from   the person who caused it: never yourself, nor someone blocked
 *   fold   update the unread notification with the same link instead of adding one
 */
function notice(userId, kind, { title, body = '', link, from = null, fold = false }) {
  if (!userId || userId === from) return false;
  const user = db.prepare('SELECT id, role FROM users WHERE id = ?').get(userId);
  if (!user) return false;
  if (user.role === 'student') {
    const m = C.member(userId);
    if (!m || m.left_at) return false;
    if (kind !== 'moderation' && (m.suspended_at || !m[SWITCH[kind]])) return false;
  }
  if (from && C.blocked(userId, from)) return false;
  const category = `connect:${kind}`;
  const same = fold ? unread.get(userId, category, link) : null;
  if (same) refresh.run(cut(title, 160), cut(body, 280), same.id);
  else insert.run(userId, cut(title, 160), cut(body, 280), link, category);
  push(userId);
  return true;
}

/** The person has seen it on the page itself, so the bell need not say so. */
function seen(userId, kinds, link) {
  const done = db.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ? AND link = ? AND is_read = 0 AND category IN (${C.marks(kinds)})`)
    .run(userId, link, ...kinds.map(k => `connect:${k}`)).changes;
  if (done) push(userId);
}

/** One announcement to every active member who wants them. */
function announce({ title, body, link, from }) {
  const ids = db.prepare(`SELECT m.user_id FROM community_members m JOIN users u ON u.id = m.user_id WHERE ${C.ACTIVE} AND m.notify_announcements = 1 AND m.user_id <> ?`).pluck().all(from);
  db.transaction(() => ids.forEach(id => insert.run(id, cut(title, 160), cut(body, 280), link, 'connect:announcement')))();
  ids.forEach(push);
  return ids.length;
}

module.exports = { notice, seen, announce, cut, SWITCH };
