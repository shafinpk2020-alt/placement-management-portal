'use strict';
const db = require('../db');

const insert = db.prepare(
  'INSERT INTO notifications (user_id, title, body, link) VALUES (?, ?, ?, ?)'
);

function notify(userId, title, body, link = null) {
  if (!userId) return;
  insert.run(userId, title, body, link);
}

/** Fan a notification out to every user matching a role. */
function notifyRole(role, title, body, link = null) {
  const rows = db.prepare('SELECT id FROM users WHERE role = ? AND status = ?').all(role, 'active');
  const tx = db.transaction(() => rows.forEach(r => insert.run(r.id, title, body, link)));
  tx();
  return rows.length;
}

/** Notify a specific set of user ids. */
function notifyMany(ids, title, body, link = null) {
  const tx = db.transaction(() => ids.forEach(id => insert.run(id, title, body, link)));
  tx();
}

module.exports = { notify, notifyRole, notifyMany };
