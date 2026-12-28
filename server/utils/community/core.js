'use strict';
/**
 * MESKC CONNECT: who may do what, and the small pieces every part shares.
 *
 *   Students             take part once they have joined and agreed to the guidelines
 *   Student moderators   members chosen by the placement cell; they remove and
 *                        restore public content and look after channels
 *   Staff                the placement cell, and officers given manage_community.
 *                        They read the public community, post announcements,
 *                        handle every report and suspend members. They have no
 *                        way to open a private conversation.
 *   Recruiters           have no access
 */
const db = require('../../db');
const { hasPermission } = require('../activity');
const { cleanText, cleanUrl } = require('../validate');

const PERMISSION = 'manage_community';
const CATEGORIES = [
  'General Discussion', 'Project Ideas', 'Job & Career', 'Internship Opportunities', 'Academic Discussions',
  'Technology', 'Cybersecurity', 'AI & Machine Learning', 'Achievements', 'Innovation & Startup Ideas'
];
const REPORT_REASONS = {
  spam: 'Spam or advertising', harassment: 'Harassment or bullying', inappropriate: 'Inappropriate content',
  misinformation: 'False or misleading information', impersonation: 'Pretending to be someone else', other: 'Something else'
};

/** An error with a message for the person who made the request. */
const refuse = (status, message, extra) => Object.assign(new Error(message), { status, expose: true, community: true, ...extra });
/** A whole positive id from an address or a request, or 0. */
const toId = (v) => (/^\d{1,12}$/.test(String(v)) ? Number(v) : 0);
const flag = (v) => (v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0);

/** Checked text: throws a clear refusal instead of returning an error. */
function text(raw, label, max, { required = false, min = 0 } = {}) {
  const c = cleanText(raw, label, max);
  if (c.error) throw refuse(400, c.error);
  const value = c.value.replace(/\r\n?/g, '\n').replace(/\n{4,}/g, '\n\n\n');
  if (required && !value) throw refuse(400, `${label} is required.`);
  if (value && value.length < min) throw refuse(400, `${label} must be at least ${min} characters.`);
  return value;
}
function url(raw, label) {
  const c = cleanUrl(raw, label, 500);
  if (c.error) throw refuse(400, c.error);
  return c.value;
}
const oneOf = (v, allowed, message) => { if (!allowed.includes(v)) throw refuse(400, message); return v; };

const memberRow = db.prepare('SELECT * FROM community_members WHERE user_id = ?');
const modRow = db.prepare('SELECT 1 FROM community_moderators WHERE user_id = ?');
const endSuspension = db.prepare("UPDATE community_members SET suspended_at = NULL, suspended_until = NULL, suspended_reason = '', suspended_by = NULL WHERE user_id = ?");
const isPast = db.prepare("SELECT datetime(?) <= datetime('now')").pluck();

/** A member's row, or null when they never joined. A suspension that has run out is lifted here. */
function member(userId) {
  const m = memberRow.get(userId);
  if (m?.suspended_at && m.suspended_until && isPast.get(m.suspended_until)) {
    endSuspension.run(userId);
    return memberRow.get(userId);
  }
  return m || null;
}

/** What this account may do: { id, user, staff, moderator, member, state }. */
function access(user) {
  const staff = user.role === 'admin' || (user.role === 'officer' && hasPermission(user, PERMISSION));
  if (staff) return { id: user.id, user, staff: true, moderator: true, member: null, state: 'staff' };
  if (user.role !== 'student') return { id: user.id, user, staff: false, moderator: false, member: null, state: 'none' };
  const m = member(user.id);
  const state = !m || m.left_at ? 'new' : m.suspended_at ? 'suspended' : 'member';
  return { id: user.id, user, staff: false, moderator: state === 'member' && !!modRow.get(user.id), member: m, state };
}

/** Members and staff may read the public community. */
function requireReader(user) {
  const a = access(user);
  if (a.state === 'member' || a.staff) return a;
  if (a.state === 'suspended') {
    const until = a.member.suspended_until ? ` until ${a.member.suspended_until.slice(0, 10)}` : '';
    throw refuse(403, `Your access to MESKC CONNECT is suspended${until}. Reason: ${a.member.suspended_reason || 'not given'}`, { code: 'suspended' });
  }
  if (a.state === 'new') throw refuse(403, 'Join MESKC CONNECT first.', { code: 'join' });
  throw refuse(403, 'MESKC CONNECT is for students and the staff who look after it.', { code: 'none' });
}
function requireMember(user) {
  const a = requireReader(user);
  if (!a.member) throw refuse(403, 'This part of MESKC CONNECT is for students.', { code: 'none' });
  return a;
}
function requireModerator(user) {
  const a = requireReader(user);
  if (!a.moderator) throw refuse(403, 'Only moderators can do this.');
  return a;
}
function requireStaff(user) {
  const a = requireReader(user);
  if (!a.staff) throw refuse(403, 'Only the placement cell and authorised officers can do this.');
  return a;
}

/** True when this student is in the community now, so others may find and message them. */
const activeMember = (id) => {
  const m = member(id);
  return !!m && !m.left_at && !m.suspended_at && !!db.prepare("SELECT 1 FROM users WHERE id = ? AND status = 'active' AND role = 'student'").get(id);
};
/** The same test in SQL, for a community_members row called m joined to a users row called u. */
const ACTIVE = "(m.left_at IS NULL AND (m.suspended_at IS NULL OR (m.suspended_until IS NOT NULL AND datetime(m.suspended_until) <= datetime('now'))) AND u.status = 'active' AND u.role = 'student')";

const blockedPair = db.prepare('SELECT blocker_id FROM community_blocks WHERE (blocker_id = @a AND blocked_id = @b) OR (blocker_id = @b AND blocked_id = @a)');
/** Has either person blocked the other? */
const blocked = (a, b) => !!blockedPair.get({ a, b });
/** SQL that is true when the person in `column` and @me have not blocked each other. */
const notBlocked = (column) => `NOT EXISTS (SELECT 1 FROM community_blocks b WHERE (b.blocker_id = @me AND b.blocked_id = ${column}) OR (b.blocker_id = ${column} AND b.blocked_id = @me))`;

const pairRow = db.prepare('SELECT * FROM community_connections WHERE low_id = ? AND high_id = ?');
const connection = (a, b) => pairRow.get(Math.min(a, b), Math.max(a, b)) || null;
const connected = (a, b) => connection(a, b)?.status === 'accepted';
const connectionIds = (id) => db.prepare(`
  SELECT CASE WHEN low_id = @id THEN high_id ELSE low_id END FROM community_connections WHERE status = 'accepted' AND @id IN (low_id, high_id)`).pluck().all({ id });

/** How a person is shown beside what they wrote. Never the email, phone, marks or roll number. */
const PERSON = `u.id AS person_id, u.name AS person_name, u.role AS person_role, s.department AS person_department, s.batch_year AS person_batch,
  EXISTS (SELECT 1 FROM community_moderators md WHERE md.user_id = u.id) AS person_mod`;
const person = (r) => ({
  id: r.person_id, name: r.person_name, role: r.person_role,
  department: r.person_role === 'student' ? r.person_department || '' : r.person_role === 'admin' ? 'Placement cell' : 'Career guidance officer',
  batch: r.person_role === 'student' ? r.person_batch || null : null, moderator: !!r.person_mod
});
const personById = (id) => {
  const r = db.prepare(`SELECT ${PERSON} FROM users u LEFT JOIN students s ON s.user_id = u.id WHERE u.id = ?`).get(id);
  return r ? person(r) : null;
};
const marks = (list) => list.map(() => '?').join(',');
/** Text for a LIKE search, with its special characters made ordinary. Use with ESCAPE '\'. */
const like = (q) => `%${String(q).replace(/[\\%_]/g, '\\$&')}%`;

module.exports = {
  PERMISSION, CATEGORIES, REPORT_REASONS, ACTIVE, PERSON, refuse, toId, flag, text, url, oneOf, member, access, activeMember,
  requireReader, requireMember, requireModerator, requireStaff, blocked, notBlocked, connection, connected, connectionIds, person, personById, marks, like
};
